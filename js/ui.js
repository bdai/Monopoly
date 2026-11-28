/*
 * Interface: setup screen, board rendering, modals and the bot loop.
 * All game changes go through EE.Engine.dispatch; this file only draws state
 * and turns clicks into actions.
 */
(function () {
  'use strict';

  const { Board: B, Engine: E, AI } = window.EE;
  const THEMES = window.EE.themes || {};
  const { SPACES } = B;

  const SAVE_KEY = 'estate-empire-save-v1';
  const COLORS = ['#e4572e', '#2e86de', '#17a589', '#f4b400', '#8e44ad', '#e67e22', '#d81b60', '#546e7a'];
  const BOT_NAMES = ['Ada', 'Bao', 'Chidi', 'Dara', 'Elif', 'Farid', 'Gia', 'Hugo'];
  const SPEEDS = { slow: 1400, normal: 650, fast: 200 };
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } },
  };

  const app = {
    view: 'setup',
    s: null,
    theme: null,
    modal: null,
    botTimer: null,
    anim: null, // set while a roll is being animated; app.s then holds a display copy
    speed: store.get('ee-speed') || 'normal',
    setup: {
      themeId: Object.keys(THEMES)[0],
      players: [
        { name: 'Player 1', isBot: false },
        { name: BOT_NAMES[0], isBot: true },
        { name: BOT_NAMES[1], isBot: true },
      ],
    },
  };

  const root = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastRoot = document.getElementById('toasts');

  /* ---------- formatting ---------- */

  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => `${app.theme.currency}${Number(n).toLocaleString()}`;
  const spaceName = (pos) => app.theme.spaces[pos].name;
  const cardText = (id) => (app.theme.cards && app.theme.cards[id]) || B.CARD_BY_ID[id].text;
  const word = (k) => (app.theme.words && app.theme.words[k]) || k;

  function playerTag(idx) {
    const p = app.s.players[idx];
    return `<span class="ptag" style="--pc:${p.color}">${p.token} ${esc(p.name)}</span>`;
  }

  /** Resolve engine/theme placeholders into HTML. */
  function fmt(text) {
    return String(text)
      .replace(/\{card:(\w+)\}/g, (_, id) => cardText(id))
      .replace(/\{(p|s|\$|deck):([\w-]+)\}/g, (_, k, v) => {
        if (k === 'p') return playerTag(Number(v));
        if (k === 's') return `<b>${esc(spaceName(Number(v)))}</b>`;
        if (k === '$') return `<b class="money">${money(Number(v))}</b>`;
        return `<b>${esc(app.theme.decks[v].name)}</b>`;
      });
  }

  function textOn(hex) {
    const h = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    return 0.299 * r + 0.587 * g + 0.114 * b > 0.62 ? '#14222b' : '#ffffff';
  }

  function spaceColor(pos) {
    const sp = SPACES[pos];
    if (sp.type === 'property') return app.theme.groups[sp.group].color;
    if (sp.type === 'railroad') return '#37474f';
    if (sp.type === 'utility') return '#607d8b';
    if (sp.type === 'chance' || sp.type === 'chest') return app.theme.decks[sp.type].color;
    return app.theme.style.accent;
  }

  /* ---------- persistence ---------- */

  function save() {
    if (app.s) store.set(SAVE_KEY, JSON.stringify(app.s));
  }

  function loadSaved() {
    const raw = store.get(SAVE_KEY);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw);
      return s && s.version === 1 && THEMES[s.themeId] ? s : null;
    } catch (e) {
      return null;
    }
  }

  /* ---------- actions ---------- */

  function act(action) {
    if (app.anim) return false;
    const r = perform(action, false);
    if (!r.ok) toast(r.error);
    return r.ok;
  }

  /** Dispatch an action, then either redraw or play the roll animation. */
  function perform(action, fromBot) {
    const animate = action.type === 'roll' && !reducedMotion();
    const before = animate ? JSON.parse(JSON.stringify(app.s)) : null;
    const r = E.dispatch(app.s, action);
    if (!r.ok) return r;
    save();
    if (animate) playRoll(before, fromBot);
    else render();
    return r;
  }

  /* ---------- roll animation ---------- */

  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TIMING = {
    slow: { dice: 1100, step: 260, pause: 500 },
    normal: { dice: 850, step: 170, pause: 350 },
    fast: { dice: 450, step: 70, pause: 150 },
  };

  /**
   * Show the dice tumbling onto the board, then walk the token one space at
   * a time (backwards for "go back" cards, a straight jump to detention).
   * While it runs, app.s is a copy of the state from before the roll, so the
   * results (rent, cards, log) only appear once the token has arrived.
   */
  async function playRoll(before, fromBot) {
    const real = app.s;
    const t = TIMING[fromBot ? app.speed : app.speed === 'slow' ? 'slow' : 'normal'];
    const view = before;
    app.s = view;
    app.anim = { phase: 'dice', mover: view.current, hop: null };
    render();
    try {
      await rollDice(real.dice, t.dice);
      view.dice = real.dice;
      app.anim.phase = 'move';
      for (const m of real.moves || []) {
        const p = view.players[m.player];
        app.anim.hop = m.player;
        if (m.kind === 'jump') {
          p.pos = m.to;
          p.inJail = true;
          render();
          await sleep(t.step * 3);
        } else {
          const dir = m.kind === 'back' ? -1 : 1;
          while (p.pos !== m.to) {
            p.pos = (p.pos + dir + 40) % 40;
            render();
            await sleep(t.step);
          }
        }
        await sleep(t.pause);
      }
    } finally {
      app.s = real;
      app.anim = null;
      render();
    }
  }

  function rollDice(final, ms) {
    const el = root.querySelector('.dice');
    if (!el) return Promise.resolve();
    el.classList.remove('idle');
    el.innerHTML = final.map(() => dieHTML(1 + Math.floor(Math.random() * 6))).join('');
    el.style.setProperty('--roll-ms', `${ms}ms`);
    el.classList.add('rolling');
    const dice = [...el.children];
    const timer = setInterval(() => {
      dice.forEach((d) => { d.innerHTML = pipsHTML(1 + Math.floor(Math.random() * 6)); });
    }, 70);
    return sleep(ms * 0.8).then(() => {
      clearInterval(timer);
      dice.forEach((d, k) => { d.innerHTML = pipsHTML(final[k]); });
      return sleep(ms * 0.2 + 120);
    });
  }

  function toast(text) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = text;
    toastRoot.appendChild(el);
    setTimeout(() => el.classList.add('out'), 2800);
    setTimeout(() => el.remove(), 3300);
  }

  function scheduleBot() {
    clearTimeout(app.botTimer);
    if (app.view !== 'game' || !app.s || app.anim) return;
    const actor = E.getActor(app.s);
    if (actor === null || !app.s.players[actor].isBot) return;
    app.botTimer = setTimeout(() => {
      const a = AI.decide(app.s);
      if (!a) return;
      if (a.type === 'respondTrade') {
        toast(`${esc(app.s.players[a.player].name)} ${a.accept ? 'accepted' : 'rejected'} the trade.`);
      }
      const r = perform(a, true);
      if (!r.ok) console.warn('Bot action rejected', a, r.error);
    }, SPEEDS[app.speed]);
  }

  /* ---------- top-level render ---------- */

  function render() {
    if (app.view === 'setup') renderSetup();
    else renderGame();
    renderModal();
    scheduleBot();
  }

  /* ---------- setup screen ---------- */

  function renderSetup() {
    const st = app.setup;
    const theme = THEMES[st.themeId];
    const saved = loadSaved();
    const themeCards = Object.values(THEMES).map((t) => `
      <button class="theme-card ${t.id === st.themeId ? 'selected' : ''}" data-act="setup-theme" data-id="${t.id}">
        <span class="theme-emblem">${t.emblem}</span>
        <span class="theme-title">${esc(t.name)}</span>
        <span class="theme-desc">${esc(t.description)}</span>
        <span class="theme-swatches">${B.GROUP_ORDER.map((g) => `<i style="background:${t.groups[g].color}"></i>`).join('')}</span>
      </button>`).join('');

    const rows = st.players.map((p, i) => `
      <div class="setup-row" style="--pc:${COLORS[i]}">
        <span class="setup-dot"></span>
        <select data-change="setup-token" data-i="${i}" aria-label="Token">
          ${theme.tokens.map((t, k) => `<option value="${k}" ${tokenIndex(i) === k ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <input data-change="setup-name" data-i="${i}" value="${esc(p.name)}" maxlength="16" aria-label="Player name" />
        <div class="seg">
          <button class="${!p.isBot ? 'on' : ''}" data-act="setup-kind" data-i="${i}" data-bot="0">Human</button>
          <button class="${p.isBot ? 'on' : ''}" data-act="setup-kind" data-i="${i}" data-bot="1">Bot</button>
        </div>
        <button class="icon-btn" data-act="setup-remove" data-i="${i}" ${st.players.length <= 2 ? 'disabled' : ''} title="Remove player">✕</button>
      </div>`).join('');

    root.innerHTML = `
      <div class="setup" style="--accent:${theme.style.accent}">
        <header class="setup-head">
          <h1>Estate Empire</h1>
          <p>The classic property-trading board game — buy, build, trade and bankrupt your rivals. Pick a board style and players.</p>
        </header>
        ${saved ? `<div class="resume"><span>You have a game in progress (${esc(THEMES[saved.themeId].name)}, turn ${saved.turn}).</span><button class="primary" data-act="resume">Resume game</button></div>` : ''}
        <section>
          <h2>Board style</h2>
          <div class="themes">${themeCards}
            <div class="theme-card soon"><span class="theme-emblem">✨</span><span class="theme-title">More styles soon</span><span class="theme-desc">Cities, planets, foods… each style is one file in js/themes/.</span></div>
          </div>
        </section>
        <section>
          <h2>Players <small>${st.players.length} of 8</small></h2>
          <div class="setup-players">${rows}</div>
          <button class="ghost" data-act="setup-add" ${st.players.length >= 8 ? 'disabled' : ''}>+ Add player</button>
        </section>
        <button class="primary big" data-act="setup-start">Start game</button>
      </div>`;
  }

  function tokenIndex(i) {
    const p = app.setup.players[i];
    return p.token !== undefined ? p.token : i % THEMES[app.setup.themeId].tokens.length;
  }

  function startGame() {
    const st = app.setup;
    const theme = THEMES[st.themeId];
    const players = st.players.map((p, i) => ({
      name: (p.name || '').trim() || `Player ${i + 1}`,
      isBot: p.isBot,
      token: theme.tokens[tokenIndex(i)],
      color: COLORS[i],
    }));
    app.s = E.createGame({ themeId: theme.id, players });
    app.theme = theme;
    app.view = 'game';
    app.modal = null;
    save();
    render();
  }

  /* ---------- board ---------- */

  function gridPos(i) {
    if (i <= 10) return [11, 11 - i];
    if (i <= 20) return [11 - (i - 10), 1];
    if (i <= 30) return [1, 1 + (i - 20)];
    return [1 + (i - 30), 11];
  }

  function sideOf(i) {
    if (i % 10 === 0) return 'corner';
    if (i < 10) return 'bottom';
    if (i < 20) return 'left';
    if (i < 30) return 'top';
    return 'right';
  }

  function buildingsHTML(houses) {
    if (houses === 5) return '<i class="hotel" title="Hotel"></i>';
    return Array.from({ length: houses }, () => '<i class="house" title="House"></i>').join('');
  }

  function cellHTML(i) {
    const s = app.s;
    const sp = SPACES[i];
    const t = app.theme.spaces[i];
    const side = sideOf(i);
    const [r, c] = gridPos(i);
    const pr = s.props[i];
    const owner = pr && pr.owner !== null ? s.players[pr.owner] : null;
    const band = sp.type === 'property'
      ? `<div class="band" style="background:${app.theme.groups[sp.group].color}">${buildingsHTML(pr.houses)}</div>`
      : '';
    let sub = '';
    if (sp.price) sub = money(sp.price);
    else if (sp.type === 'tax') sub = `Pay ${money(sp.amount)}`;
    else if (side === 'corner' && t.note) sub = fmt(t.note);
    const tokens = s.players
      .map((p, k) => (p.bankrupt || p.pos !== i ? '' : `<span class="token ${p.inJail ? 'jailed' : ''} ${app.anim && app.anim.hop === k ? 'hop' : ''}" style="--pc:${p.color}" title="${esc(p.name)}">${p.token}</span>`))
      .join('');
    const classes = ['cell', `side-${side}`, `t-${sp.type}`];
    if (pr && pr.mortgaged) classes.push('mortgaged');
    if (s.lastLanded === i && !app.anim) classes.push('landed');
    return `
      <div class="${classes.join(' ')}" style="grid-row:${r};grid-column:${c}" data-act="deed" data-pos="${i}" title="${esc(t.name)}">
        ${band}
        <div class="cell-body">
          <span class="icon">${t.icon}</span>
          <span class="name">${esc(t.name)}</span>
          ${sub ? `<span class="sub">${sub}</span>` : ''}
        </div>
        ${owner ? `<span class="owner" style="background:${owner.color}" title="Owned by ${esc(owner.name)}"></span>` : ''}
        ${pr && pr.mortgaged ? '<span class="mort">M</span>' : ''}
        <div class="tokens">${tokens}</div>
      </div>`;
  }

  const pipsHTML = (n) => Array.from({ length: 9 }, (_, k) => `<i class="${PIPS[n].includes(k) ? 'pip' : ''}"></i>`).join('');
  const dieHTML = (n) => `<div class="die">${pipsHTML(n)}</div>`;

  function diceHTML(d) {
    if (!d) return '<div class="dice idle"><div class="die"></div><div class="die"></div></div>';
    return `<div class="dice">${d.map(dieHTML).join('')}</div>`;
  }

  function cardHTML(lc) {
    const deck = app.theme.decks[lc.deck];
    return `
      <div class="game-card" style="--dc:${deck.color}">
        <div class="game-card-head">${deck.icon} ${esc(deck.name)}</div>
        <div class="game-card-body">${fmt(cardText(lc.id))}</div>
      </div>`;
  }

  function miniDeed(pos) {
    const sp = SPACES[pos];
    const t = app.theme.spaces[pos];
    const col = spaceColor(pos);
    return `
      <button class="mini-deed" data-act="deed" data-pos="${pos}" style="--dc:${col};--dt:${textOn(col)}">
        <span class="mini-deed-head">${t.icon} ${esc(t.name)}</span>
        <span class="mini-deed-body">${groupLabel(pos)} · ${money(sp.price)} · <u>details</u></span>
      </button>`;
  }

  function groupLabel(pos) {
    const sp = SPACES[pos];
    if (sp.type === 'property') return esc(app.theme.groups[sp.group].name);
    return esc(word(sp.type)).replace(/^./, (c) => c.toUpperCase());
  }

  function centerHTML() {
    const s = app.s;
    const ctx = E.getContext(s);
    const actorIdx = E.getActor(s);
    const actor = actorIdx !== null ? s.players[actorIdx] : null;
    const human = actor && !actor.isBot;
    const cur = s.players[s.current];
    const parts = [];

    parts.push(`<div class="center-brand"><span class="emblem">${app.theme.emblem}</span><span>${esc(app.theme.name)}</span></div>`);

    if (ctx === 'gameOver') {
      parts.push(`<div class="winner">🏆 ${playerTag(s.winner)} wins!</div>
        <p>Final worth ${money(E.netWorth(s, s.winner))} after ${s.turn} turns.</p>
        <button class="primary" data-act="newGame">Play again</button>`);
      return parts.join('');
    }

    parts.push(`<div class="turn-line">${playerTag(s.current)}<span class="muted">turn ${s.turn}</span></div>`);
    parts.push(diceHTML(s.dice));

    if (app.anim) {
      parts.push(`<div class="panel"><p class="thinking">${app.anim.phase === 'dice' ? '🎲 Rolling…' : `${playerTag(app.anim.mover)} is moving…`}</p></div>`);
      return parts.join('');
    }

    let panel = '';
    const secondary = human && (ctx === 'preRoll' || ctx === 'postRoll')
      ? `<div class="row"><button class="ghost" data-act="trade">🤝 Trade</button><button class="ghost" data-act="manage">🏗️ Build / mortgage</button></div>`
      : '';

    switch (ctx) {
      case 'preRoll':
        if (cur.inJail) {
          panel = `<p>${playerTag(s.current)} is in ${fmt(`{s:${B.RULES.jailPos}}`)} — attempt ${cur.jailTurns + 1} of ${B.RULES.maxJailTurns}.</p>`;
          if (human) {
            panel += `<div class="row">
              <button class="primary" data-act="roll">🎲 Roll for doubles</button>
              <button data-act="payJailFine" ${cur.cash < B.RULES.jailFine ? 'disabled' : ''}>Pay ${money(B.RULES.jailFine)}</button>
              ${cur.jailCards.length ? '<button data-act="useJailCard">🎫 Use card</button>' : ''}
            </div>`;
          }
        } else if (human) {
          panel = `<button class="primary big" data-act="roll">🎲 ${s.extraRoll ? 'Doubles — roll again' : 'Roll dice'}</button>`;
        }
        break;

      case 'buy': {
        const pos = s.pendingBuy;
        const price = SPACES[pos].price;
        panel = `<p>${fmt(`{s:${pos}}`)} is for sale.</p>${miniDeed(pos)}`;
        if (aboutOf(pos) && aboutOf(pos).fact) panel += `<p class="hint">💡 ${esc(aboutOf(pos).fact)}</p>`;
        if (human) {
          panel += `<div class="row">
            <button class="primary" data-act="buy" ${cur.cash < price ? 'disabled' : ''}>Buy for ${money(price)}</button>
            <button data-act="declineBuy">Auction it</button>
          </div>`;
          if (cur.cash < price) panel += '<p class="hint">Not enough cash. Mortgage or sell buildings to raise it, or send it to auction.</p><div class="row"><button class="ghost" data-act="manage">🏗️ Raise cash</button></div>';
        }
        break;
      }

      case 'postRoll':
        if (human) panel = `<button class="primary big" data-act="endTurn">End turn ➜</button>`;
        break;

      case 'auction': {
        const a = s.auction;
        panel = `<p class="label">Auction</p>${miniDeed(a.pos)}
          <p>${a.highBidder !== null ? `Highest bid ${fmt(`{$:${a.high}}`)} by ${playerTag(a.highBidder)}` : 'No bids yet'}</p>
          <p class="muted small">Still bidding: ${a.bidders.map(playerTag).join(' ')}</p>`;
        if (human) {
          const min = a.high + 1;
          panel += `<p>${playerTag(actorIdx)}, your bid (cash ${money(actor.cash)}):</p>
            <div class="row">
              ${[1, 10, 50, 100].map((inc) => `<button data-act="bidQuick" data-inc="${inc}" ${a.high + inc > actor.cash ? 'disabled' : ''}>+${inc}</button>`).join('')}
            </div>
            <div class="row">
              <input id="bid-amount" type="number" min="${min}" max="${actor.cash}" value="${Math.min(actor.cash, a.high + 10)}" />
              <button class="primary" data-act="bid" ${min > actor.cash ? 'disabled' : ''}>Bid</button>
              <button data-act="passBid">Drop out</button>
            </div>`;
        }
        break;
      }

      case 'trade': {
        const t = s.trade;
        panel = `<p class="label">Trade offer</p>
          <div class="trade-summary">
            <div><b>${playerTag(t.from)} gives</b>${tradeSideList(t.give)}</div>
            <div><b>${playerTag(t.to)} gives</b>${tradeSideList(t.get)}</div>
          </div>`;
        if (human) {
          panel += `<p>${playerTag(t.to)}, do you accept?</p>
            <div class="row"><button class="primary" data-act="acceptTrade">Accept</button><button data-act="rejectTrade">Reject</button></div>`;
        }
        break;
      }

      case 'debt': {
        const d = s.debts[0];
        const owe = d.creditor === null ? 'the bank' : playerTag(d.creditor);
        const liq = E.liquidationValue(s, d.debtor);
        panel = `<p class="label danger">Payment due</p>
          <p>${playerTag(d.debtor)} owes ${owe} ${fmt(`{$:${d.amount}}`)} but has ${money(actor.cash)}.</p>`;
        if (human) {
          panel += liq >= d.amount
            ? `<p class="hint">Sell buildings or mortgage property to raise ${money(d.amount - actor.cash)}. The debt is paid automatically once you have enough.</p>
               <div class="row"><button class="primary" data-act="manage">🏗️ Raise cash</button></div>`
            : `<p class="hint">Even selling everything only raises ${money(liq)}. You are bankrupt.</p>
               <div class="row"><button class="danger-btn" data-act="declareBankruptcy">Declare bankruptcy</button></div>`;
        }
        break;
      }
    }

    if (!human) parts.push(`<p class="thinking">🤖 ${playerTag(actorIdx)} is thinking…</p>`);
    parts.push(`<div class="panel">${panel}</div>`);
    parts.push(secondary);
    if (s.lastCard && s.lastCard.turn === s.turn) parts.push(cardHTML(s.lastCard));
    return parts.join('');
  }

  function tradeSideList(part) {
    const items = [];
    part.props.forEach((pos) => items.push(`<li><span class="dot" style="background:${spaceColor(pos)}"></span>${app.theme.spaces[pos].icon} ${esc(spaceName(pos))}${app.s.props[pos].mortgaged ? ' <em>(mortgaged)</em>' : ''}</li>`));
    if (part.cash) items.push(`<li>💵 ${money(part.cash)}</li>`);
    part.cards.forEach(() => items.push('<li>🎫 Get-out-of-jail card</li>'));
    return `<ul class="plain">${items.join('') || '<li class="muted">nothing</li>'}</ul>`;
  }

  function playersHTML() {
    const s = app.s;
    return s.players.map((p) => {
      const owned = E.ownedBy(s, p.id).sort((a, b) => a - b);
      const chips = owned.map((pos) => {
        const pr = s.props[pos];
        const col = spaceColor(pos);
        return `<button class="chip ${pr.mortgaged ? 'm' : ''}" style="--cc:${col}" data-act="deed" data-pos="${pos}" title="${esc(spaceName(pos))}${pr.mortgaged ? ' (mortgaged)' : ''}">
          ${app.theme.spaces[pos].icon}${pr.houses ? `<sup>${pr.houses === 5 ? 'H' : pr.houses}</sup>` : ''}</button>`;
      }).join('');
      const meta = [];
      if (p.inJail) meta.push('🚧 detained');
      if (p.jailCards.length) meta.push(`🎫×${p.jailCards.length}`);
      if (!p.bankrupt) meta.push(`worth ${money(E.netWorth(s, p.id))}`);
      return `
        <div class="player ${p.id === s.current && s.phase !== 'gameOver' ? 'current' : ''} ${p.bankrupt ? 'out' : ''}" style="--pc:${p.color}"
             data-act="player" data-i="${p.id}" role="button" tabindex="0" title="See everything ${esc(p.name)} owns">
          <div class="player-head">
            <span class="ptoken">${p.token}</span>
            <span class="pname">${esc(p.name)}</span>
            ${p.isBot ? '<span class="tag">BOT</span>' : ''}
            <span class="pcash">${p.bankrupt ? 'Bankrupt' : money(p.cash)}</span>
          </div>
          <div class="pmeta">${meta.join(' · ')}</div>
          ${chips ? `<div class="chips">${chips}</div>` : ''}
        </div>`;
    }).join('');
  }

  function renderGame() {
    const s = app.s;
    const st = app.theme.style;
    const cells = SPACES.map((_, i) => cellHTML(i)).join('');
    const logItems = s.log.slice(-120).reverse().map((l) => `<li>${fmt(l.text)}</li>`).join('');
    root.innerHTML = `
      <div class="game" style="--table:${st.table};--board-bg:${st.board};--cell:${st.cell};--center:${st.center};--ink:${st.ink};--accent:${st.accent}">
        <main class="board-wrap">
          <div class="board ${app.anim ? 'animating' : ''}">${cells}<section class="center">${centerHTML()}</section></div>
        </main>
        <aside class="side">
          <div class="side-head">
            <span class="brand">Estate Empire</span>
            <button class="ghost small" data-act="rules">Rules</button>
            <button class="ghost small" data-act="menu">Menu</button>
          </div>
          <div class="players">${playersHTML()}</div>
          <div class="bankline">
            <span title="Houses / hotels left in the bank">Bank: ${app.theme.houseIcon} ${s.bank.houses} · ${app.theme.hotelIcon} ${s.bank.hotels}</span>
            <label>Bots
              <select data-change="speed">
                ${Object.keys(SPEEDS).map((k) => `<option value="${k}" ${app.speed === k ? 'selected' : ''}>${k}</option>`).join('')}
              </select>
            </label>
          </div>
          <ol class="log">${logItems}</ol>
        </aside>
      </div>`;
  }

  /* ---------- modals ---------- */

  function renderModal() {
    const m = app.modal;
    if (!m || (app.view !== 'game' && m.type !== 'rules')) {
      modalRoot.innerHTML = '';
      return;
    }
    let body = '';
    if (m.type === 'deed') body = deedModal(m.pos);
    else if (m.type === 'manage') body = manageModal();
    else if (m.type === 'trade') body = tradeModal(m);
    else if (m.type === 'rules') body = rulesModal();
    else if (m.type === 'menu') body = menuModal();
    else if (m.type === 'player') body = playerModal(m.idx);
    if (!body) {
      app.modal = null;
      modalRoot.innerHTML = '';
      return;
    }
    const extra = m.type === 'deed' && aboutOf(m.pos) ? ' with-info' : '';
    modalRoot.innerHTML = `<div class="backdrop" data-act="backdrop"><div class="modal ${m.type}-modal${extra}" role="dialog">${body}</div></div>`;
  }

  /** Buttons to build / sell / mortgage, for the player who may manage right now. */
  function manageButtons(pos) {
    const s = app.s;
    const actorIdx = E.getActor(s);
    if (actorIdx === null || s.players[actorIdx].isBot || !E.canManage(s, actorIdx)) return '';
    const pr = s.props[pos];
    if (!pr || pr.owner !== actorIdx) return '';
    const inDebt = E.getContext(s) === 'debt';
    const sp = SPACES[pos];
    const btn = (actName, label, err) => `<button data-act="${actName}" data-pos="${pos}" ${err ? `disabled title="${esc(err)}"` : ''}>${label}</button>`;
    const out = [];
    if (sp.type === 'property') {
      const nextIsHotel = pr.houses === 4;
      if (!inDebt) out.push(btn('build', `Build ${nextIsHotel ? word('hotel') : word('house')} (${money(sp.houseCost)})`, E.buildError(s, actorIdx, pos)));
      out.push(btn('sell', `Sell ${pr.houses === 5 ? word('hotel') : word('house')} (+${money(sp.houseCost / 2)})`, E.sellError(s, actorIdx, pos)));
    }
    if (pr.mortgaged) {
      if (!inDebt) out.push(btn('unmortgage', `Unmortgage (${money(E.unmortgageCost(pos))})`, E.unmortgageError(s, actorIdx, pos)));
    } else out.push(btn('mortgage', `Mortgage (+${money(E.mortgageValue(pos))})`, E.mortgageError(s, actorIdx, pos)));
    return `<div class="row wrap">${out.join('')}</div>`;
  }

  const aboutOf = (pos) => (app.theme.about && app.theme.about[pos]) || null;

  /** The theme's introduction to a space (capital, language, a fun fact…). */
  function infoCardHTML(pos) {
    const info = aboutOf(pos);
    const t = app.theme.spaces[pos];
    const col = spaceColor(pos);
    return `
      <section class="info-card" style="--dc:${col}">
        <div class="info-head">
          <span class="info-flag">${t.icon}</span>
          <div>
            <span class="deed-kicker">About</span>
            <h3>${esc(t.name)}</h3>
          </div>
        </div>
        <dl class="info-rows">
          ${(info.rows || []).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
        </dl>
        ${info.fact ? `<div class="info-fact"><b>💡 Did you know?</b><span>${esc(info.fact)}</span></div>` : ''}
      </section>`;
  }

  function deedModal(pos) {
    const s = app.s;
    const sp = SPACES[pos];
    const t = app.theme.spaces[pos];
    const col = spaceColor(pos);
    const head = `<div class="deed-head" style="background:${col};color:${textOn(col)}">
        <span class="deed-icon">${t.icon}</span>
        <span class="deed-kicker">${E.isOwnable(pos) ? groupLabel(pos) : ''}</span>
        <h3>${esc(t.name)}</h3>
      </div>`;
    let body = '';
    const rows = (list) => `<table class="rents">${list.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;

    if (sp.type === 'property') {
      const hw = word('house');
      body = rows([
        ['Rent', money(sp.rent[0])],
        ['Rent with the full set', money(sp.rent[0] * 2)],
        [`With 1 ${hw}`, money(sp.rent[1])],
        [`With 2 ${hw}s`, money(sp.rent[2])],
        [`With 3 ${hw}s`, money(sp.rent[3])],
        [`With 4 ${hw}s`, money(sp.rent[4])],
        [`With a ${word('hotel')}`, money(sp.rent[5])],
      ]) + `<p class="small muted">${word('house').replace(/^./, (c) => c.toUpperCase())}s cost ${money(sp.houseCost)} each; a ${word('hotel')} costs ${money(sp.houseCost)} plus 4 ${word('house')}s. Set: ${E.groupOf(pos).map((q) => esc(spaceName(q))).join(', ')}.</p>`;
    } else if (sp.type === 'railroad') {
      body = rows(B.RULES.railRent.map((r, i) => [`Rent if ${i + 1} ${word('railroad')}${i ? 's are' : ' is'} owned`, money(r)]));
    } else if (sp.type === 'utility') {
      body = rows([
        [`If one ${word('utility')} is owned`, '4 × dice roll'],
        [`If both ${word('utility')}s are owned`, '10 × dice roll'],
      ]);
    } else {
      const descr = {
        go: `Collect ${money(B.RULES.goSalary)} salary every time you pass or land here.`,
        chest: `Draw a ${esc(app.theme.decks.chest.name)} card.`,
        chance: `Draw a ${esc(app.theme.decks.chance.name)} card.`,
        tax: `Pay ${money(sp.amount)} to the bank.`,
        jail: `Players sent here are detained. Leave by rolling doubles, paying ${money(B.RULES.jailFine)}, or using a get-out card. Landing here normally is just visiting.`,
        parking: 'A free resting space. Nothing happens.',
        gotojail: `Go directly to ${esc(spaceName(B.RULES.jailPos))}. Do not collect salary.`,
      }[sp.type];
      body = `<p>${descr}</p>`;
      const here = s.players.filter((p) => !p.bankrupt && p.pos === pos);
      if (here.length) body += `<p class="small muted">Here now: ${here.map((p) => playerTag(p.id) + (p.inJail ? ' (detained)' : '')).join(' ')}</p>`;
    }

    if (E.isOwnable(pos)) {
      const pr = s.props[pos];
      const status = [];
      status.push(pr.owner === null ? 'Unowned' : `Owned by ${playerTag(pr.owner)}`);
      if (pr.houses) status.push(pr.houses === 5 ? `1 ${word('hotel')}` : `${pr.houses} ${word('house')}${pr.houses > 1 ? 's' : ''}`);
      if (pr.mortgaged) status.push('<b class="danger">Mortgaged</b>');
      if (pr.owner !== null && !pr.mortgaged) status.push(`current rent ${rentPreview(pos)}`);
      body += `<p class="deed-status">Price ${money(sp.price)} · Mortgage ${money(E.mortgageValue(pos))}<br/>${status.join(' · ')}</p>`;
      body += manageButtons(pos);
    }
    const foot = '<div class="modal-foot"><button data-act="closeModal">Close</button></div>';
    if (!aboutOf(pos)) return `${head}<div class="modal-body">${body}</div>${foot}`;
    return `<div class="deed-pair">${infoCardHTML(pos)}<section class="deed-card">${head}<div class="modal-body">${body}</div></section></div>${foot}`;
  }

  /** Everything a player owns: cash, cards, and properties grouped by set. */
  function playerModal(idx) {
    const s = app.s;
    const p = s.players[idx];
    if (!p) return '';
    const owned = E.ownedBy(s, idx);
    let propValue = 0;
    let buildValue = 0;
    let houses = 0;
    let hotels = 0;
    for (const pos of owned) {
      const sp = SPACES[pos];
      const pr = s.props[pos];
      propValue += pr.mortgaged ? sp.price - E.mortgageValue(pos) : sp.price;
      if (sp.type === 'property') {
        buildValue += pr.houses * sp.houseCost;
        if (pr.houses === 5) hotels += 1;
        else houses += pr.houses;
      }
    }

    // Colour sets cheapest first, then transport, then utilities.
    const sets = [
      ...B.GROUP_ORDER.map((g) => ({ members: B.GROUPS[g], label: esc(app.theme.groups[g].name), color: app.theme.groups[g].color })),
      { members: B.RAILROADS, label: groupLabel(B.RAILROADS[0]) + 's', color: spaceColor(B.RAILROADS[0]) },
      { members: B.UTILITIES, label: groupLabel(B.UTILITIES[0]) + 's', color: spaceColor(B.UTILITIES[0]) },
    ];
    const groupsHTML = sets.map((g) => {
      const mine = g.members.filter((q) => s.props[q].owner === idx);
      if (!mine.length) return '';
      const full = mine.length === g.members.length;
      const rows = mine.map((pos) => {
        const pr = s.props[pos];
        const tags = [];
        if (pr.houses === 5) tags.push(`<span class="atag build">${app.theme.hotelIcon} ${esc(word('hotel'))}</span>`);
        else if (pr.houses) tags.push(`<span class="atag build">${app.theme.houseIcon}×${pr.houses}</span>`);
        if (pr.mortgaged) tags.push('<span class="atag mort">Mortgaged</span>');
        return `
          <button class="asset" data-act="deed" data-pos="${pos}">
            <span class="asset-icon">${app.theme.spaces[pos].icon}</span>
            <span class="asset-name">${esc(spaceName(pos))}</span>
            ${tags.join('')}
            <span class="asset-rent">${pr.mortgaged ? '—' : `rent ${rentPreview(pos)}`}</span>
          </button>`;
      }).join('');
      return `
        <div class="asset-group" style="--gc:${g.color}">
          <div class="asset-group-head"><span>${g.label}</span><span class="muted">${mine.length}/${g.members.length}${full ? ' · <b class="fullset">Full set</b>' : ''}</span></div>
          ${rows}
        </div>`;
    }).join('');

    const status = [];
    if (p.bankrupt) status.push('Bankrupt');
    else {
      if (idx === s.current && s.phase !== 'gameOver') status.push('Their turn');
      status.push(p.inJail ? `Detained in ${esc(spaceName(B.RULES.jailPos))}` : `On ${esc(spaceName(p.pos))}`);
    }
    const stat = (label, value) => `<div class="stat"><span>${label}</span><b>${value}</b></div>`;
    const cards = p.jailCards.map((d) => `<span class="atag">🎫 ${esc(app.theme.decks[d].name)} get-out card</span>`).join(' ');

    return `
      <div class="player-modal-head" style="background:${p.color};color:${textOn(p.color)}">
        <span class="ptoken big">${p.token}</span>
        <div>
          <h3>${esc(p.name)} ${p.isBot ? '<span class="tag">BOT</span>' : ''}</h3>
          <span class="small">${status.join(' · ')}</span>
        </div>
      </div>
      <div class="modal-body">
        <div class="stats">
          ${stat('Cash', money(p.cash))}
          ${stat('Property', money(propValue))}
          ${stat(`Buildings (${houses} ${esc(word('house'))}${houses === 1 ? '' : 's'}, ${hotels} ${esc(word('hotel'))}${hotels === 1 ? '' : 's'})`, money(buildValue))}
          ${stat('Net worth', money(p.bankrupt ? 0 : E.netWorth(s, idx)))}
        </div>
        ${cards ? `<p>${cards}</p>` : ''}
        ${groupsHTML || '<p class="muted">No properties yet.</p>'}
      </div>
      <div class="modal-foot"><button data-act="closeModal">Close</button></div>`;
  }

  function rentPreview(pos) {
    const sp = SPACES[pos];
    if (sp.type === 'utility') {
      const n = B.UTILITIES.filter((q) => app.s.props[q].owner === app.s.props[pos].owner).length;
      return `${B.RULES.utilityMultiplier[n - 1]} × roll`;
    }
    return money(E.calcRent(app.s, pos));
  }

  function manageModal() {
    const s = app.s;
    const actorIdx = E.getActor(s);
    if (actorIdx === null || !E.canManage(s, actorIdx) || s.players[actorIdx].isBot) return '';
    const p = s.players[actorIdx];
    const owned = E.ownedBy(s, actorIdx).sort((a, b) => a - b);
    const ctx = E.getContext(s);
    const items = owned.map((pos) => {
      const pr = s.props[pos];
      return `<li class="manage-item">
        <div class="manage-name"><span class="dot" style="background:${spaceColor(pos)}"></span>${app.theme.spaces[pos].icon} <b>${esc(spaceName(pos))}</b>
          <span class="muted small">${pr.houses ? buildingsHTML(pr.houses) : ''}${pr.mortgaged ? ' mortgaged' : ''}</span></div>
        ${manageButtons(pos)}
      </li>`;
    }).join('');
    const debtLine = ctx === 'debt'
      ? `<p class="danger">You owe ${money(s.debts[0].amount)}. You have ${money(p.cash)}.</p>`
      : '';
    return `<div class="modal-title"><h3>${playerTag(actorIdx)} — your properties</h3><span class="pcash">${money(p.cash)}</span></div>
      <div class="modal-body">${debtLine}
        ${owned.length ? `<ul class="plain manage-list">${items}</ul>` : '<p class="muted">You don\'t own any property yet.</p>'}
        <p class="small muted">Build evenly: each property in a set must get a ${word('house')} before any gets a second. Mortgaging needs every building in the set sold first. Paying off a mortgage costs the loan plus 10%.</p>
      </div>
      <div class="modal-foot"><button data-act="closeModal">Done</button></div>`;
  }

  function tradeModal(m) {
    const s = app.s;
    const me = E.getActor(s);
    if (me === null || me !== s.current || !['preRoll', 'postRoll'].includes(E.getContext(s))) return '';
    const others = E.activePlayers(s).filter((i) => i !== me);
    const d = m.draft;
    if (!others.includes(d.to)) d.to = others[0];

    const side = (who, part, key) => {
      const pl = s.players[who];
      const props = E.ownedBy(s, who).sort((a, b) => a - b).map((pos) => {
        const ok = E.tradeable(s, who, pos);
        return `<label class="pick ${ok ? '' : 'disabled'}" title="${ok ? '' : 'Sell the buildings in this set first'}">
          <input type="checkbox" data-change="trade-prop" data-side="${key}" data-pos="${pos}" ${part.props.includes(pos) ? 'checked' : ''} ${ok ? '' : 'disabled'} />
          <span class="dot" style="background:${spaceColor(pos)}"></span>${app.theme.spaces[pos].icon} ${esc(spaceName(pos))}${s.props[pos].mortgaged ? ' <em>(M)</em>' : ''}
        </label>`;
      }).join('') || '<p class="muted small">No property.</p>';
      const cards = pl.jailCards.map((c, k) => `<label class="pick"><input type="checkbox" data-change="trade-card" data-side="${key}" data-k="${k}" ${part.cards.includes(k) ? 'checked' : ''}/> 🎫 Get-out-of-jail card</label>`).join('');
      return `<div class="trade-col">
        <h4>${playerTag(who)} gives</h4>
        <div class="picks">${props}${cards}</div>
        <label class="cash-in">Cash <input type="number" min="0" max="${pl.cash}" value="${part.cash}" data-change="trade-cash" data-side="${key}" /> <span class="muted small">of ${money(pl.cash)}</span></label>
      </div>`;
    };

    return `<div class="modal-title"><h3>🤝 Propose a trade</h3></div>
      <div class="modal-body">
        <label class="partner">Trade with
          <select data-change="trade-to">${others.map((i) => `<option value="${i}" ${i === d.to ? 'selected' : ''}>${esc(s.players[i].name)}${s.players[i].isBot ? ' (bot)' : ''}</option>`).join('')}</select>
        </label>
        <div class="trade-cols">${side(me, d.give, 'give')}${side(d.to, d.get, 'get')}</div>
        <p class="small muted">Properties in a set with buildings can't be traded. Whoever receives a mortgaged property pays 10% interest straight away.</p>
      </div>
      <div class="modal-foot"><button data-act="closeModal">Cancel</button><button class="primary" data-act="proposeTrade">Propose trade</button></div>`;
  }

  function rulesModal() {
    const cur = app.theme ? app.theme.currency : '$';
    const m = (n) => `${cur}${n}`;
    return `<div class="modal-title"><h3>How to play</h3></div>
      <div class="modal-body rules">
        <p>Everyone starts with ${m(1500)}. Roll two dice and move. The last player not bankrupt wins.</p>
        <ul>
          <li><b>Buying.</b> Land on an unowned property to buy it at its price. If you don't, it goes to auction and anyone (you too) can bid.</li>
          <li><b>Rent.</b> Land on someone's property and pay rent. Owning a whole colour set doubles the rent on its unbuilt properties. Transport spaces charge ${m(25)}/${m(50)}/${m(100)}/${m(200)} for 1–4 owned; utilities charge 4× the dice (10× if both are owned). Mortgaged property collects no rent.</li>
          <li><b>Building.</b> With a full set and no mortgages in it, build houses evenly, up to 4 each, then a hotel. The bank has only 32 houses and 12 hotels. Buildings sell back for half price, evenly.</li>
          <li><b>Mortgages.</b> Mortgage a property (with no buildings in its set) for half its price. Pay it off for that amount plus 10%.</li>
          <li><b>Doubles.</b> Rolling doubles gives another roll. Three doubles in a row sends you to jail.</li>
          <li><b>Jail.</b> Pay ${m(50)} or use a card before rolling, or try for doubles. After three failed tries you pay ${m(50)} and move. You still collect rent while in jail.</li>
          <li><b>Start / salary.</b> Collect ${m(200)} every time you pass or land on the start space.</li>
          <li><b>Cards.</b> Two decks of 16 cards: move, pay, collect, repairs, or a keep-until-used get-out-of-jail card.</li>
          <li><b>Trading.</b> On your turn, trade property, cash and jail cards with anyone. Sets with buildings can't be traded.</li>
          <li><b>Debt & bankruptcy.</b> If you can't pay, sell buildings and mortgage until you can. If even that isn't enough, you're bankrupt: a player creditor takes everything you own; if you owe the bank, your property is auctioned.</li>
        </ul>
      </div>
      <div class="modal-foot"><button data-act="closeModal">Got it</button></div>`;
  }

  function menuModal() {
    return `<div class="modal-title"><h3>Menu</h3></div>
      <div class="modal-body">
        <p class="small muted">The game saves automatically in this browser after every move.</p>
        <div class="row wrap">
          <button data-act="rules">Rules</button>
          <button class="danger-btn" data-act="newGame">Quit to new game</button>
        </div>
      </div>
      <div class="modal-foot"><button data-act="closeModal">Close</button></div>`;
  }

  /* ---------- events ---------- */

  const clicks = {
    'setup-theme': (el) => { app.setup.themeId = el.dataset.id; app.setup.players.forEach((p) => delete p.token); render(); },
    'setup-kind': (el) => {
      const p = app.setup.players[+el.dataset.i];
      const bot = el.dataset.bot === '1';
      if (p.isBot !== bot && (p.name === 'You' || BOT_NAMES.includes(p.name) || /^Player \d+$/.test(p.name))) {
        p.name = bot ? BOT_NAMES[+el.dataset.i % BOT_NAMES.length] : `Player ${+el.dataset.i + 1}`;
      }
      p.isBot = bot;
      render();
    },
    'setup-add': () => {
      const i = app.setup.players.length;
      if (i < 8) app.setup.players.push({ name: BOT_NAMES[i % BOT_NAMES.length], isBot: true });
      render();
    },
    'setup-remove': (el) => { app.setup.players.splice(+el.dataset.i, 1); app.setup.players.forEach((p) => delete p.token); render(); },
    'setup-start': startGame,
    resume: () => {
      app.s = loadSaved();
      if (!app.s) return;
      app.theme = THEMES[app.s.themeId];
      app.view = 'game';
      render();
    },

    roll: () => act({ type: 'roll' }),
    payJailFine: () => act({ type: 'payJailFine' }),
    useJailCard: () => act({ type: 'useJailCard' }),
    buy: () => act({ type: 'buy' }),
    declineBuy: () => act({ type: 'declineBuy' }),
    endTurn: () => act({ type: 'endTurn' }),
    passBid: () => act({ type: 'passBid' }),
    bid: () => act({ type: 'bid', amount: parseInt(document.getElementById('bid-amount').value, 10) }),
    bidQuick: (el) => act({ type: 'bid', amount: app.s.auction.high + Number(el.dataset.inc) }),
    acceptTrade: () => act({ type: 'respondTrade', accept: true }),
    rejectTrade: () => act({ type: 'respondTrade', accept: false }),
    declareBankruptcy: () => {
      if (confirm('Declare bankruptcy? You will be out of the game.')) act({ type: 'declareBankruptcy' });
    },
    build: (el) => act({ type: 'build', pos: +el.dataset.pos }),
    sell: (el) => act({ type: 'sell', pos: +el.dataset.pos }),
    mortgage: (el) => act({ type: 'mortgage', pos: +el.dataset.pos }),
    unmortgage: (el) => act({ type: 'unmortgage', pos: +el.dataset.pos }),

    deed: (el) => { app.modal = { type: 'deed', pos: +el.dataset.pos }; renderModal(); },
    player: (el) => { app.modal = { type: 'player', idx: +el.dataset.i }; renderModal(); },
    manage: () => { app.modal = { type: 'manage' }; renderModal(); },
    trade: () => {
      const me = app.s.current;
      const to = E.activePlayers(app.s).find((i) => i !== me);
      app.modal = { type: 'trade', draft: { to, give: { props: [], cash: 0, cards: [] }, get: { props: [], cash: 0, cards: [] } } };
      renderModal();
    },
    proposeTrade: () => {
      const s = app.s;
      const d = app.modal.draft;
      const me = s.current;
      const offer = {
        to: d.to,
        give: { props: d.give.props, cash: d.give.cash, cards: d.give.cards.map((k) => s.players[me].jailCards[k]) },
        get: { props: d.get.props, cash: d.get.cash, cards: d.get.cards.map((k) => s.players[d.to].jailCards[k]) },
      };
      const r = E.dispatch(s, { type: 'proposeTrade', offer });
      if (!r.ok) return toast(r.error);
      app.modal = null;
      save();
      render();
    },
    rules: () => { app.modal = { type: 'rules' }; renderModal(); },
    menu: () => { app.modal = { type: 'menu' }; renderModal(); },
    newGame: () => {
      if (app.s && app.s.phase !== 'gameOver' && !confirm('Quit this game and start a new one?')) return;
      store.del(SAVE_KEY);
      clearTimeout(app.botTimer);
      app.s = null;
      app.view = 'setup';
      app.modal = null;
      render();
    },
    closeModal: () => { app.modal = null; renderModal(); },
    backdrop: (el, e) => { if (e.target === el) { app.modal = null; renderModal(); } },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (app.anim && !['rules', 'deed', 'player', 'closeModal'].includes(el.dataset.act)) return; // wait for the move to finish
    const fn = clicks[el.dataset.act];
    if (fn) fn(el, e);
  });

  const changes = {
    'setup-name': (el) => { app.setup.players[+el.dataset.i].name = el.value; },
    'setup-token': (el) => { app.setup.players[+el.dataset.i].token = +el.value; },
    speed: (el) => { app.speed = el.value; store.set('ee-speed', el.value); scheduleBot(); },
    'trade-to': (el) => {
      const d = app.modal.draft;
      d.to = +el.value;
      d.get = { props: [], cash: 0, cards: [] };
      renderModal();
    },
    'trade-prop': (el) => {
      const part = app.modal.draft[el.dataset.side];
      const pos = +el.dataset.pos;
      part.props = el.checked ? [...part.props, pos] : part.props.filter((q) => q !== pos);
    },
    'trade-card': (el) => {
      const part = app.modal.draft[el.dataset.side];
      const k = +el.dataset.k;
      part.cards = el.checked ? [...part.cards, k] : part.cards.filter((q) => q !== k);
    },
    'trade-cash': (el) => {
      app.modal.draft[el.dataset.side].cash = Math.max(0, parseInt(el.value, 10) || 0);
    },
  };

  const onChange = (e) => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const fn = changes[el.dataset.change];
    if (fn) fn(el, e);
  };
  document.addEventListener('change', onChange);
  document.addEventListener('input', (e) => {
    if (e.target.matches('[data-change="setup-name"], [data-change="trade-cash"]')) onChange(e);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && app.modal) { app.modal = null; renderModal(); }
    if (e.key === 'Enter' && e.target.id === 'bid-amount') clicks.bid();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.player[data-act]')) { e.preventDefault(); clicks.player(e.target); }
  });

  render();
})();

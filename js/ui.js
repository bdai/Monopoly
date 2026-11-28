/*
 * Interface: setup screen, board rendering, modals and the bot loop.
 * All game changes go through EE.Engine.dispatch; this file only draws state
 * and turns clicks into actions.
 */
(function () {
  'use strict';

  const { Board: B, Engine: E, AI } = window.EE;
  const SFX = window.EE.Sound || { play() {}, playLogs() {}, toggle() {}, muted: true };
  const I18N = window.EE.I18n;
  const tr = I18N.tr;
  const themeFor = (id) => I18N.localizeTheme(THEMES[id]);
  const THEMES = window.EE.themes || {};
  const { SPACES } = B;

  const SAVE_KEY = 'estate-empire-save-v1';
  const COLORS = ['#e4572e', '#2e86de', '#17a589', '#f4b400', '#8e44ad', '#e67e22', '#d81b60', '#546e7a'];
  const DEFAULT_NAME = /^(Player|玩家) \d+$/;
  const BOT_NAMES = ['Ada', 'Bao', 'Chidi', 'Dara', 'Elif', 'Farid', 'Gia', 'Hugo'];
  const SPEEDS = { slow: 1400, normal: 650, fast: 200 };
  const TEXT_SIZES = { normal: 1, large: 1.15, xlarge: 1.3 };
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
    textSize: TEXT_SIZES[store.get('ee-text')] ? store.get('ee-text') : 'normal',
    setup: {
      themeId: Object.keys(THEMES)[0],
      players: [
        { name: tr('Player {0}', 1), isBot: false },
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
    if (!r.ok) toast(esc(I18N.trError(r.error)));
    return r.ok;
  }

  /** Dispatch an action, then either redraw or play the roll animation. */
  function perform(action, fromBot) {
    const animate = action.type === 'roll' && !reducedMotion();
    const before = animate ? JSON.parse(JSON.stringify(app.s)) : null;
    const logStart = app.s.log.length;
    const r = E.dispatch(app.s, action);
    if (!r.ok) return r;
    save();
    const fresh = app.s.log.slice(logStart).map((l) => l.text);
    if (animate) {
      playRoll(before, fromBot, fresh);
    } else {
      if (action.type === 'roll') SFX.play('dice', 300);
      outcomeSounds(fresh, action);
      render();
    }
    return r;
  }

  /** Sounds for what an action caused, plus a chime when it becomes a human's turn. */
  function outcomeSounds(lines, action) {
    SFX.playLogs(lines);
    const actor = E.getActor(app.s);
    if (action.type === 'endTurn' && actor !== null && !app.s.players[actor].isBot) setTimeout(() => SFX.play('turn'), 150);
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
  async function playRoll(before, fromBot, fresh) {
    const real = app.s;
    const t = TIMING[fromBot ? app.speed : app.speed === 'slow' ? 'slow' : 'normal'];
    const view = before;
    app.s = view;
    app.anim = { phase: 'dice', mover: view.current, hop: null };
    render();
    try {
      SFX.play('dice', t.dice);
      await rollDice(real.dice, t.dice);
      view.dice = real.dice;
      if (real.dice[0] === real.dice[1]) SFX.play('doubles');
      app.anim.phase = 'move';
      for (const m of real.moves || []) {
        const p = view.players[m.player];
        app.anim.hop = m.player;
        if (m.kind === 'jump') {
          p.pos = m.to;
          p.inJail = true;
          SFX.play('hop');
          render();
          await sleep(t.step * 3);
        } else {
          const dir = m.kind === 'back' ? -1 : 1;
          let n = 0;
          while (p.pos !== m.to) {
            p.pos = (p.pos + dir + 40) % 40;
            SFX.play('step', n++);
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
      outcomeSounds(fresh || [], { type: 'roll' });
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
        toast(tr(a.accept ? '{0} accepted the trade.' : '{0} rejected the trade.', esc(app.s.players[a.player].name)));
      }
      const r = perform(a, true);
      if (!r.ok) console.warn('Bot action rejected', a, r.error);
    }, SPEEDS[app.speed]);
  }

  /* ---------- top-level render ---------- */

  function render() {
    document.documentElement.style.fontSize = `${16 * TEXT_SIZES[app.textSize]}px`;
    if (app.view === 'setup') renderSetup();
    else renderGame();
    renderModal();
    markHotkeys();
    fitBoardText();
    scheduleBot();
  }

  /**
   * Shrink any space name that doesn't fit its cell (long single words such as
   * "Mississippi"), instead of cutting it off or breaking it mid-word.
   * Results are cached per name and cell size, so re-renders stay cheap.
   */
  const fitCache = new Map();

  /** Put an optional hyphen (U+00AD) into long words, before a vowel near the middle: "Wash-ington". */
  function softHyphenate(text) {
    return text.replace(/[A-Za-z]{9,}/g, (w) => {
      const vowel = (c) => /[aeiouy]/i.test(c);
      let best = -1;
      for (let i = 3; i <= w.length - 3; i++) {
        if (!vowel(w[i - 1]) && vowel(w[i]) && (best < 0 || Math.abs(i - w.length / 2) < Math.abs(best - w.length / 2))) best = i;
      }
      if (best < 0) best = Math.ceil(w.length / 2);
      return `${w.slice(0, best)}\u00AD${w.slice(best)}`;
    });
  }

  function fitBoardText() {
    if (app.view !== 'game') return;
    root.querySelectorAll('.cell .name, .side-corner .sub').forEach((el) => {
      const body = el.closest('.cell-body');
      const orig = el.textContent;
      const key = `${orig}|${body.clientWidth}x${body.clientHeight}|${app.textSize}`;
      if (fitCache.has(key)) {
        const f = fitCache.get(key);
        if (f.html !== null) el.innerHTML = f.html;
        el.style.fontSize = f.size;
        return;
      }
      el.style.fontSize = '';
      const base = parseFloat(getComputedStyle(el).fontSize);
      let size = base;
      let html = null;
      const fits = () => el.scrollWidth <= el.clientWidth + 0.5 && body.scrollHeight <= body.clientHeight + 0.5;
      const MIN_WHOLE = 10.5; // below this, hyphenate long words rather than keep shrinking
      while (size > 7 && !fits()) {
        size -= 0.5;
        if (size < MIN_WHOLE && html === null && el.classList.contains('name') && /[A-Za-z]{9,}/.test(orig)) {
          html = esc(softHyphenate(orig)); // start again at full size, now allowed to break with a hyphen
          el.innerHTML = html;
          size = base;
        }
        el.style.fontSize = `${size}px`;
      }
      fitCache.set(key, { size: el.style.fontSize, html });
    });
  }
  let resizeTimer = null;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(fitBoardText, 120); });

  /* ---------- keyboard shortcuts ---------- */

  // [key, label shown on the button, selector of the button it presses, help text].
  // A key only works when its button is on screen and enabled, so it follows
  // the same rules as clicking (and does nothing during a bot's turn).
  const HOTKEYS = [
    ['r', 'R', '[data-act="roll"]', 'Roll the dice'],
    ['b', 'B', '[data-act="buy"]', 'Buy the property'],
    ['a', 'A', '[data-act="declineBuy"]', 'Send it to auction'],
    ['e', 'E', '[data-act="endTurn"]', 'End your turn'],
    ['p', 'P', '[data-act="payJailFine"]', 'Pay to leave jail'],
    ['c', 'C', '[data-act="useJailCard"]', 'Use a get-out-of-jail card'],
    ['1', '1', '[data-act="bidQuick"][data-inc="1"]', 'Auction: raise the bid by 1'],
    ['2', '2', '[data-act="bidQuick"][data-inc="10"]', 'Auction: raise the bid by 10'],
    ['3', '3', '[data-act="bidQuick"][data-inc="50"]', 'Auction: raise the bid by 50'],
    ['4', '4', '[data-act="bidQuick"][data-inc="100"]', 'Auction: raise the bid by 100'],
    ['d', 'D', '[data-act="passBid"]', 'Auction: drop out'],
    ['y', 'Y', '[data-act="acceptTrade"]', 'Accept a trade offer'],
    ['n', 'N', '[data-act="rejectTrade"]', 'Reject a trade offer'],
    ['t', 'T', '.center [data-act="trade"]', 'Propose a trade'],
    ['m', 'M', '.center [data-act="manage"]', 'Build, sell or mortgage'],
  ];
  // Keys that work any time in a game.
  const GLOBAL_KEYS = [
    ['s', 'S', 'sound', 'Sound on / off'],
    ['l', 'L', 'lang', 'Switch language'],
    ['+', '+ −', 'textSize', 'Bigger / smaller text'],
    ['?', '? H', 'keys', 'Show these shortcuts'],
  ];
  const keyFor = (k) => k.length === 1 ? k.toLowerCase() : k;

  /** Add a small key badge to every button that has a shortcut. */
  function markHotkeys() {
    if (app.view !== 'game') return;
    for (const [, label, sel] of HOTKEYS) {
      root.querySelectorAll(sel).forEach((btn) => {
        if (!btn.querySelector('.hk')) btn.insertAdjacentHTML('beforeend', `<kbd class="hk">${label}</kbd>`);
      });
    }
  }

  function onHotkey(e) {
    if (app.view !== 'game' || e.ctrlKey || e.metaKey || e.altKey) return false;
    const t = e.target;
    if (t.matches && t.matches('input, select, textarea, [contenteditable]')) return false;
    const key = e.code === 'Slash' ? '?' : keyFor(e.key || '');
    // Space rolls the dice, unless it would press a focused button.
    const k = key === ' ' && !(t.matches && t.matches('button, [role="button"]')) ? 'r' : key;
    const alias = { '/': '?', h: '?', '=': '+', '-': '+', _: '+' };
    const global = GLOBAL_KEYS.find(([g]) => g === (alias[k] || k));
    if (global) {
      const el = global[2] === 'lang'
        ? { dataset: { lang: Object.keys(I18N.LANGS).find((c) => c !== I18N.lang) } }
        : global[2] === 'textSize' ? { dataset: { step: key === '-' || key === '_' ? -1 : 1 } } : null;
      clicks[global[2]](el);
      return true;
    }
    if (app.modal || app.anim) return false;
    const hk = HOTKEYS.find(([h]) => h === k);
    if (!hk) return false;
    const btn = root.querySelector(hk[2]);
    if (!btn || btn.disabled) return false;
    btn.click();
    return true;
  }

  function keysModal() {
    const row = ([, label, , text]) => `<tr><td><kbd class="hk big">${label === ' ' ? 'Space' : label}</kbd></td><td>${tr(text)}</td></tr>`;
    return `<div class="modal-title"><h3>${tr('⌨️ Keyboard shortcuts')}</h3></div>
      <div class="modal-body">
        <table class="keys">
          <tr><td><kbd class="hk big">R</kbd> <kbd class="hk big">${tr('Space')}</kbd></td><td>${tr('Roll the dice')}</td></tr>
          ${HOTKEYS.slice(1).map(row).join('')}
          ${GLOBAL_KEYS.map(row).join('')}
          <tr><td><kbd class="hk big">Esc</kbd></td><td>${tr('Close a window')}</td></tr>
        </table>
        <p class="small muted">${tr('Keys only work for a human player\'s own actions, when the matching button is on screen.')}</p>
      </div>
      <div class="modal-foot"><button data-act="closeModal">${tr('Close')}</button></div>`;
  }

  /* ---------- setup screen ---------- */

  function renderSetup() {
    const st = app.setup;
    const theme = themeFor(st.themeId);
    const saved = loadSaved();
    const langSeg = `<div class="seg lang-seg" role="group" aria-label="${tr('Language')}">${Object.entries(I18N.LANGS).map(([code, label]) => `<button class="${I18N.lang === code ? 'on' : ''}" data-act="lang" data-lang="${code}">${label}</button>`).join('')}</div>`;
    const themeCards = Object.keys(THEMES).map(themeFor).map((t) => `
      <button class="theme-card ${t.id === st.themeId ? 'selected' : ''}" data-act="setup-theme" data-id="${t.id}">
        <span class="theme-emblem">${t.emblem}</span>
        <span class="theme-title">${esc(t.name)}</span>
        <span class="theme-desc">${esc(t.description)}</span>
        <span class="theme-swatches">${B.GROUP_ORDER.map((g) => `<i style="background:${t.groups[g].color}"></i>`).join('')}</span>
      </button>`).join('');

    const rows = st.players.map((p, i) => `
      <div class="setup-row" style="--pc:${COLORS[i]}">
        <span class="setup-dot"></span>
        <select data-change="setup-token" data-i="${i}" aria-label="${tr('Token')}">
          ${theme.tokens.map((t, k) => `<option value="${k}" ${tokenIndex(i) === k ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <input data-change="setup-name" data-i="${i}" value="${esc(p.name)}" maxlength="16" aria-label="${tr('Player name')}" />
        <div class="seg">
          <button class="${!p.isBot ? 'on' : ''}" data-act="setup-kind" data-i="${i}" data-bot="0">${tr('Human')}</button>
          <button class="${p.isBot ? 'on' : ''}" data-act="setup-kind" data-i="${i}" data-bot="1">${tr('Bot')}</button>
        </div>
        <button class="icon-btn" data-act="setup-remove" data-i="${i}" ${st.players.length <= 2 ? 'disabled' : ''} title="${tr('Remove player')}">✕</button>
      </div>`).join('');

    root.innerHTML = `
      <div class="setup" style="--accent:${theme.style.accent}">
        <header class="setup-head">
          <div class="setup-top"><h1>Estate Empire</h1>${langSeg}</div>
          <p>${tr('The classic property-trading board game — buy, build, trade and bankrupt your rivals. Pick a board style and players.')}</p>
        </header>
        ${saved ? `<div class="resume"><span>${tr('You have a game in progress ({0}, turn {1}).', esc(themeFor(saved.themeId).name), saved.turn)}</span><button class="primary" data-act="resume">${tr('Resume game')}</button></div>` : ''}
        <section>
          <h2>${tr('Board style')}</h2>
          <div class="themes">${themeCards}
            <div class="theme-card soon"><span class="theme-emblem">✨</span><span class="theme-title">${tr('More styles soon')}</span><span class="theme-desc">${tr('Cities, planets, foods… each style is one file in js/themes/.')}</span></div>
          </div>
        </section>
        <section>
          <h2>${tr('Players')} <small>${tr('{0} of 8', st.players.length)}</small></h2>
          <div class="setup-players">${rows}</div>
          <button class="ghost" data-act="setup-add" ${st.players.length >= 8 ? 'disabled' : ''}>${tr('+ Add player')}</button>
        </section>
        <button class="primary big" data-act="setup-start">${tr('Start game')}</button>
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
      name: (p.name || '').trim() || tr('Player {0}', i + 1),
      isBot: p.isBot,
      token: theme.tokens[tokenIndex(i)],
      color: COLORS[i],
    }));
    app.s = E.createGame({ themeId: theme.id, players });
    app.theme = themeFor(theme.id);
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
    else if (sp.type === 'tax') sub = tr('Pay {0}', money(sp.amount));
    else if (side === 'corner' && t.note) sub = fmt(t.note);
    const tokenCount = s.players.filter((p) => !p.bankrupt && p.pos === i).length;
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
          <span class="icon-slot ${tokenCount ? 'occupied' : ''}">
            <span class="icon">${t.icon}</span>
            ${tokenCount ? `<span class="tokens ${tokenCount > 4 ? 'crowd' : tokenCount > 2 ? 'many' : ''}">${tokens}</span>` : ''}
          </span>
          <span class="name">${esc(t.name)}</span>
          ${sub ? `<span class="sub">${sub}</span>` : ''}
        </div>
        ${owner ? `<span class="owner" style="background:${owner.color}" title="Owned by ${esc(owner.name)}"></span>` : ''}
        ${pr && pr.mortgaged ? '<span class="mort">M</span>' : ''}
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
        <span class="mini-deed-body">${groupLabel(pos)} · ${money(sp.price)} · <u>${tr('details')}</u></span>
      </button>`;
  }

  function groupLabel(pos) {
    const sp = SPACES[pos];
    if (sp.type === 'property') return esc(app.theme.groups[sp.group].name);
    return esc(word(sp.type)).replace(/^./, (c) => c.toUpperCase()); // capitalises English, no-op for Chinese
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
      parts.push(`<div class="winner">🏆 ${tr('{0} wins!', playerTag(s.winner))}</div>
        <p>${tr('Final worth {0} after {1} turns.', money(E.netWorth(s, s.winner)), s.turn)}</p>
        <button class="primary" data-act="newGame">${tr('Play again')}</button>`);
      return parts.join('');
    }

    parts.push(`<div class="turn-line">${playerTag(s.current)}<span class="muted">${tr('turn {0}', s.turn)}</span></div>`);
    parts.push(diceHTML(s.dice));

    if (app.anim) {
      parts.push(`<div class="panel"><p class="thinking">${app.anim.phase === 'dice' ? tr('🎲 Rolling…') : tr('{0} is moving…', playerTag(app.anim.mover))}</p></div>`);
      return parts.join('');
    }

    let panel = '';
    const secondary = human && (ctx === 'preRoll' || ctx === 'postRoll')
      ? `<div class="row"><button class="ghost" data-act="trade">${tr('🤝 Trade')}</button><button class="ghost" data-act="manage">${tr('🏗️ Build / mortgage')}</button></div>`
      : '';

    switch (ctx) {
      case 'preRoll':
        if (cur.inJail) {
          panel = `<p>${tr('{0} is in {1} — attempt {2} of {3}.', playerTag(s.current), fmt(`{s:${B.RULES.jailPos}}`), cur.jailTurns + 1, B.RULES.maxJailTurns)}</p>`;
          if (human) {
            panel += `<div class="row">
              <button class="primary" data-act="roll">${tr('🎲 Roll for doubles')}</button>
              <button data-act="payJailFine" ${cur.cash < B.RULES.jailFine ? 'disabled' : ''}>${tr('Pay {0}', money(B.RULES.jailFine))}</button>
              ${cur.jailCards.length ? `<button data-act="useJailCard">${tr('🎫 Use card')}</button>` : ''}
            </div>`;
          }
        } else if (human) {
          panel = `<button class="primary big" data-act="roll">🎲 ${s.extraRoll ? tr('Doubles — roll again') : tr('Roll dice')}</button>`;
        }
        break;

      case 'buy': {
        const pos = s.pendingBuy;
        const price = SPACES[pos].price;
        panel = `<p>${tr('{0} is for sale.', fmt(`{s:${pos}}`))}</p>${miniDeed(pos)}`;
        if (aboutOf(pos) && aboutOf(pos).fact) panel += `<p class="hint">💡 ${esc(aboutOf(pos).fact)}</p>`;
        if (human) {
          panel += `<div class="row">
            <button class="primary" data-act="buy" ${cur.cash < price ? 'disabled' : ''}>${tr('Buy for {0}', money(price))}</button>
            <button data-act="declineBuy">${tr('Auction it')}</button>
          </div>`;
          if (cur.cash < price) panel += `<p class="hint">${tr('Not enough cash. Mortgage or sell buildings to raise it, or send it to auction.')}</p><div class="row"><button class="ghost" data-act="manage">${tr('🏗️ Raise cash')}</button></div>`;
        }
        break;
      }

      case 'postRoll':
        if (human) panel = `<button class="primary big" data-act="endTurn">${tr('End turn ➜')}</button>`;
        break;

      case 'auction': {
        const a = s.auction;
        panel = `<p class="label">${tr('Auction')}</p>${miniDeed(a.pos)}
          <p>${a.highBidder !== null ? tr('Highest bid {0} by {1}', fmt(`{$:${a.high}}`), playerTag(a.highBidder)) : tr('No bids yet')}</p>
          <p class="muted small">${tr('Still bidding: {0}', a.bidders.map(playerTag).join(' '))}</p>`;
        if (human) {
          const min = a.high + 1;
          panel += `<p>${tr('{0}, your bid (cash {1}):', playerTag(actorIdx), money(actor.cash))}</p>
            <div class="row">
              ${[1, 10, 50, 100].map((inc) => `<button data-act="bidQuick" data-inc="${inc}" ${a.high + inc > actor.cash ? 'disabled' : ''}>+${inc}</button>`).join('')}
            </div>
            <div class="row">
              <input id="bid-amount" type="number" min="${min}" max="${actor.cash}" value="${Math.min(actor.cash, a.high + 10)}" />
              <button class="primary" data-act="bid" ${min > actor.cash ? 'disabled' : ''}>${tr('Bid')}</button>
              <button data-act="passBid">${tr('Drop out')}</button>
            </div>`;
        }
        break;
      }

      case 'trade': {
        const t = s.trade;
        panel = `<p class="label">${tr('Trade offer')}</p>
          <div class="trade-summary">
            <div><b>${tr('{0} gives', playerTag(t.from))}</b>${tradeSideList(t.give)}</div>
            <div><b>${tr('{0} gives', playerTag(t.to))}</b>${tradeSideList(t.get)}</div>
          </div>`;
        if (human) {
          panel += `<p>${tr('{0}, do you accept?', playerTag(t.to))}</p>
            <div class="row"><button class="primary" data-act="acceptTrade">${tr('Accept')}</button><button data-act="rejectTrade">${tr('Reject')}</button></div>`;
        }
        break;
      }

      case 'debt': {
        const d = s.debts[0];
        const owe = d.creditor === null ? tr('the bank') : playerTag(d.creditor);
        const liq = E.liquidationValue(s, d.debtor);
        panel = `<p class="label danger">${tr('Payment due')}</p>
          <p>${tr('{0} owes {1} {2} but has {3}.', playerTag(d.debtor), owe, fmt(`{$:${d.amount}}`), money(actor.cash))}</p>`;
        if (human) {
          panel += liq >= d.amount
            ? `<p class="hint">${tr('Sell buildings or mortgage property to raise {0}. The debt is paid automatically once you have enough.', money(d.amount - actor.cash))}</p>
               <div class="row"><button class="primary" data-act="manage">${tr('🏗️ Raise cash')}</button></div>`
            : `<p class="hint">${tr('Even selling everything only raises {0}. You are bankrupt.', money(liq))}</p>
               <div class="row"><button class="danger-btn" data-act="declareBankruptcy">${tr('Declare bankruptcy')}</button></div>`;
        }
        break;
      }
    }

    if (!human) parts.push(`<p class="thinking">${tr('🤖 {0} is thinking…', playerTag(actorIdx))}</p>`);
    parts.push(`<div class="panel">${panel}</div>`);
    parts.push(secondary);
    if (s.lastCard && s.lastCard.turn === s.turn) parts.push(cardHTML(s.lastCard));
    return parts.join('');
  }

  function tradeSideList(part) {
    const items = [];
    part.props.forEach((pos) => items.push(`<li><span class="dot" style="background:${spaceColor(pos)}"></span>${app.theme.spaces[pos].icon} ${esc(spaceName(pos))}${app.s.props[pos].mortgaged ? ` <em>${tr('(mortgaged)')}</em>` : ''}</li>`));
    if (part.cash) items.push(`<li>💵 ${money(part.cash)}</li>`);
    part.cards.forEach(() => items.push(`<li>🎫 ${tr('Get-out-of-jail card')}</li>`));
    return `<ul class="plain">${items.join('') || `<li class="muted">${tr('nothing')}</li>`}</ul>`;
  }

  function playersHTML() {
    const s = app.s;
    return s.players.map((p) => {
      const owned = E.ownedBy(s, p.id).sort((a, b) => a - b);
      const chips = owned.map((pos) => {
        const pr = s.props[pos];
        const col = spaceColor(pos);
        return `<button class="chip ${pr.mortgaged ? 'm' : ''}" style="--cc:${col}" data-act="deed" data-pos="${pos}" title="${esc(spaceName(pos))}${pr.mortgaged ? ` ${tr('(mortgaged)')}` : ''}">
          ${app.theme.spaces[pos].icon}${pr.houses ? `<sup>${pr.houses === 5 ? 'H' : pr.houses}</sup>` : ''}</button>`;
      }).join('');
      const meta = [];
      if (p.inJail) meta.push(tr('🚧 detained'));
      if (p.jailCards.length) meta.push(`🎫×${p.jailCards.length}`);
      if (!p.bankrupt) meta.push(tr('worth {0}', money(E.netWorth(s, p.id))));
      return `
        <div class="player ${p.id === s.current && s.phase !== 'gameOver' ? 'current' : ''} ${p.bankrupt ? 'out' : ''}" style="--pc:${p.color}"
             data-act="player" data-i="${p.id}" role="button" tabindex="0" title="${tr('See everything {0} owns', esc(p.name))}">
          <div class="player-head">
            <span class="ptoken">${p.token}</span>
            <span class="pname">${esc(p.name)}</span>
            ${p.isBot ? `<span class="tag">${tr('BOT')}</span>` : ''}
            <span class="pcash">${p.bankrupt ? tr('Bankrupt') : money(p.cash)}</span>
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
    const logItems = s.log.slice(-120).reverse().map((l) => `<li>${fmt(I18N.trLog(l.text))}</li>`).join('');
    const soundLabel = SFX.muted ? tr('Turn sound on') : tr('Mute sound');
    const otherLang = Object.keys(I18N.LANGS).find((c) => c !== I18N.lang);
    root.innerHTML = `
      <div class="game" style="--fs:${TEXT_SIZES[app.textSize]};--table:${st.table};--board-bg:${st.board};--cell:${st.cell};--center:${st.center};--ink:${st.ink};--accent:${st.accent}">
        <main class="board-wrap">
          <div class="board ${app.anim ? 'animating' : ''}">${cells}<section class="center">${centerHTML()}</section></div>
        </main>
        <aside class="side">
          <div class="side-head">
            <span class="brand">Estate Empire</span>
            <button class="ghost small" data-act="lang" data-lang="${otherLang}" title="${tr('Language')}">${I18N.LANGS[otherLang]}</button>
            <button class="ghost small" data-act="sound" title="${soundLabel}" aria-label="${soundLabel}">${SFX.muted ? '🔇' : '🔊'}</button>
            <button class="ghost small" data-act="rules">${tr('Rules')}</button>
            <button class="ghost small" data-act="menu">${tr('Menu')}</button>
          </div>
          <div class="players">${playersHTML()}</div>
          <div class="bankline">
            <span title="${tr('Houses / hotels left in the bank')}">${tr('Bank: {0}', `${app.theme.houseIcon} ${s.bank.houses} · ${app.theme.hotelIcon} ${s.bank.hotels}`)}</span>
            <label>${tr('Bots')}
              <select data-change="speed">
                ${Object.keys(SPEEDS).map((k) => `<option value="${k}" ${app.speed === k ? 'selected' : ''}>${tr(k)}</option>`).join('')}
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
    else if (m.type === 'keys') body = keysModal();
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
      if (!inDebt) out.push(btn('build', tr('Build {0} ({1})', nextIsHotel ? word('hotel') : word('house'), money(sp.houseCost)), errText(E.buildError(s, actorIdx, pos))));
      out.push(btn('sell', tr('Sell {0} (+{1})', pr.houses === 5 ? word('hotel') : word('house'), money(sp.houseCost / 2)), errText(E.sellError(s, actorIdx, pos))));
    }
    if (pr.mortgaged) {
      if (!inDebt) out.push(btn('unmortgage', tr('Unmortgage ({0})', money(E.unmortgageCost(pos))), errText(E.unmortgageError(s, actorIdx, pos))));
    } else out.push(btn('mortgage', tr('Mortgage (+{0})', money(E.mortgageValue(pos))), errText(E.mortgageError(s, actorIdx, pos))));
    return `<div class="row wrap">${out.join('')}</div>`;
  }

  const errText = (e) => (e ? I18N.trError(e) : e);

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
            <span class="deed-kicker">${tr('About')}</span>
            <h3>${esc(t.name)}</h3>
          </div>
        </div>
        <dl class="info-rows">
          ${(info.rows || []).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
        </dl>
        ${info.fact ? `<div class="info-fact"><b>${tr('💡 Did you know?')}</b><span>${esc(info.fact)}</span></div>` : ''}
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
      const zh = I18N.lang === 'zh';
      body = rows([
        [tr('Rent'), money(sp.rent[0])],
        [tr('Rent with the full set'), money(sp.rent[0] * 2)],
        [tr('With {0} {1}', 1, hw), money(sp.rent[1])],
        [tr('With {0} {1}', 2, zh ? hw : `${hw}s`), money(sp.rent[2])],
        [tr('With {0} {1}', 3, zh ? hw : `${hw}s`), money(sp.rent[3])],
        [tr('With {0} {1}', 4, zh ? hw : `${hw}s`), money(sp.rent[4])],
        [tr('With a {0}', word('hotel')), money(sp.rent[5])],
      ]) + `<p class="small muted">${tr('{0}s cost {1} each; a {2} costs {1} plus 4 {3}s. Set: {4}.', hw.replace(/^./, (c) => c.toUpperCase()), money(sp.houseCost), word('hotel'), hw, E.groupOf(pos).map((q) => esc(spaceName(q))).join(zh ? '、' : ', '))}</p>`;
    } else if (sp.type === 'railroad') {
      body = rows(B.RULES.railRent.map((r, i) => [I18N.lang === 'zh' ? tr('Rent if {0} {1} owned', i + 1, word('railroad')) : `Rent if ${i + 1} ${word('railroad')}${i ? 's are' : ' is'} owned`, money(r)]));
    } else if (sp.type === 'utility') {
      body = rows([
        [tr('If one {0} is owned', word('utility')), tr('4 × dice roll')],
        [tr('If both {0}s are owned', word('utility')), tr('10 × dice roll')],
      ]);
    } else {
      const descr = {
        go: tr('Collect {0} salary every time you pass or land here.', money(B.RULES.goSalary)),
        chest: tr('Draw a {0} card.', esc(app.theme.decks.chest.name)),
        chance: tr('Draw a {0} card.', esc(app.theme.decks.chance.name)),
        tax: tr('Pay {0} to the bank.', money(sp.amount)),
        jail: tr('Players sent here are detained. Leave by rolling doubles, paying {0}, or using a get-out card. Landing here normally is just visiting.', money(B.RULES.jailFine)),
        parking: tr('A free resting space. Nothing happens.'),
        gotojail: tr('Go directly to {0}. Do not collect salary.', esc(spaceName(B.RULES.jailPos))),
      }[sp.type];
      body = `<p>${descr}</p>`;
      const here = s.players.filter((p) => !p.bankrupt && p.pos === pos);
      if (here.length) body += `<p class="small muted">${tr('Here now: {0}', here.map((p) => playerTag(p.id) + (p.inJail ? ` ${tr('(detained)')}` : '')).join(' '))}</p>`;
    }

    if (E.isOwnable(pos)) {
      const pr = s.props[pos];
      const status = [];
      status.push(pr.owner === null ? tr('Unowned') : tr('Owned by {0}', playerTag(pr.owner)));
      if (pr.houses) status.push(pr.houses === 5 ? tr('1 {0}', word('hotel')) : tr('{0} {1}', pr.houses, `${word('house')}${pr.houses > 1 && I18N.lang !== 'zh' ? 's' : ''}`));
      if (pr.mortgaged) status.push(`<b class="danger">${tr('Mortgaged')}</b>`);
      if (pr.owner !== null && !pr.mortgaged) status.push(tr('current rent {0}', rentPreview(pos)));
      body += `<p class="deed-status">${tr('Price {0} · Mortgage {1}', money(sp.price), money(E.mortgageValue(pos)))}<br/>${status.join(' · ')}</p>`;
      body += manageButtons(pos);
    }
    const foot = `<div class="modal-foot"><button data-act="closeModal">${tr('Close')}</button></div>`;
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
      { members: B.RAILROADS, label: tr('{0}s', groupLabel(B.RAILROADS[0])), color: spaceColor(B.RAILROADS[0]) },
      { members: B.UTILITIES, label: tr('{0}s', groupLabel(B.UTILITIES[0])), color: spaceColor(B.UTILITIES[0]) },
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
        if (pr.mortgaged) tags.push(`<span class="atag mort">${tr('Mortgaged')}</span>`);
        return `
          <button class="asset" data-act="deed" data-pos="${pos}">
            <span class="asset-icon">${app.theme.spaces[pos].icon}</span>
            <span class="asset-name">${esc(spaceName(pos))}</span>
            ${tags.join('')}
            <span class="asset-rent">${pr.mortgaged ? '—' : tr('rent {0}', rentPreview(pos))}</span>
          </button>`;
      }).join('');
      return `
        <div class="asset-group" style="--gc:${g.color}">
          <div class="asset-group-head"><span>${g.label}</span><span class="muted">${mine.length}/${g.members.length}${full ? ` · <b class="fullset">${tr('Full set')}</b>` : ''}</span></div>
          ${rows}
        </div>`;
    }).join('');

    const status = [];
    if (p.bankrupt) status.push(tr('Bankrupt'));
    else {
      if (idx === s.current && s.phase !== 'gameOver') status.push(tr('Their turn'));
      status.push(p.inJail ? tr('Detained in {0}', esc(spaceName(B.RULES.jailPos))) : tr('On {0}', esc(spaceName(p.pos))));
    }
    const stat = (label, value) => `<div class="stat"><span>${label}</span><b>${value}</b></div>`;
    const cards = p.jailCards.map((d) => `<span class="atag">${tr('🎫 {0} get-out card', esc(app.theme.decks[d].name))}</span>`).join(' ');

    return `
      <div class="player-modal-head" style="background:${p.color};color:${textOn(p.color)}">
        <span class="ptoken big">${p.token}</span>
        <div>
          <h3>${esc(p.name)} ${p.isBot ? `<span class="tag">${tr('BOT')}</span>` : ''}</h3>
          <span class="small">${status.join(' · ')}</span>
        </div>
      </div>
      <div class="modal-body">
        <div class="stats">
          ${stat(tr('Cash'), money(p.cash))}
          ${stat(tr('Property'), money(propValue))}
          ${stat(tr('Buildings ({0} {1}, {2} {3})', houses, esc(word('house')) + (houses === 1 || I18N.lang === 'zh' ? '' : 's'), hotels, esc(word('hotel')) + (hotels === 1 || I18N.lang === 'zh' ? '' : 's')), money(buildValue))}
          ${stat(tr('Net worth'), money(p.bankrupt ? 0 : E.netWorth(s, idx)))}
        </div>
        ${cards ? `<p>${cards}</p>` : ''}
        ${groupsHTML || `<p class="muted">${tr('No properties yet.')}</p>`}
      </div>
      <div class="modal-foot"><button data-act="closeModal">${tr('Close')}</button></div>`;
  }

  function rentPreview(pos) {
    const sp = SPACES[pos];
    if (sp.type === 'utility') {
      const n = B.UTILITIES.filter((q) => app.s.props[q].owner === app.s.props[pos].owner).length;
      return tr('{0} × roll', B.RULES.utilityMultiplier[n - 1]);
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
          <span class="muted small">${pr.houses ? buildingsHTML(pr.houses) : ''}${pr.mortgaged ? tr(' mortgaged') : ''}</span></div>
        ${manageButtons(pos)}
      </li>`;
    }).join('');
    const debtLine = ctx === 'debt'
      ? `<p class="danger">${tr('You owe {0}. You have {1}.', money(s.debts[0].amount), money(p.cash))}</p>`
      : '';
    return `<div class="modal-title"><h3>${tr('{0} — your properties', playerTag(actorIdx))}</h3><span class="pcash">${money(p.cash)}</span></div>
      <div class="modal-body">${debtLine}
        ${owned.length ? `<ul class="plain manage-list">${items}</ul>` : `<p class="muted">${tr("You don't own any property yet.")}</p>`}
        <p class="small muted">${tr('Build evenly: each property in a set must get a {0} before any gets a second. Mortgaging needs every building in the set sold first. Paying off a mortgage costs the loan plus 10%.', word('house'))}</p>
      </div>
      <div class="modal-foot"><button data-act="closeModal">${tr('Done')}</button></div>`;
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
        return `<label class="pick ${ok ? '' : 'disabled'}" title="${ok ? '' : tr('Sell the buildings in this set first')}">
          <input type="checkbox" data-change="trade-prop" data-side="${key}" data-pos="${pos}" ${part.props.includes(pos) ? 'checked' : ''} ${ok ? '' : 'disabled'} />
          <span class="dot" style="background:${spaceColor(pos)}"></span>${app.theme.spaces[pos].icon} ${esc(spaceName(pos))}${s.props[pos].mortgaged ? ' <em>(M)</em>' : ''}
        </label>`;
      }).join('') || `<p class="muted small">${tr('No property.')}</p>`;
      const cards = pl.jailCards.map((c, k) => `<label class="pick"><input type="checkbox" data-change="trade-card" data-side="${key}" data-k="${k}" ${part.cards.includes(k) ? 'checked' : ''}/> 🎫 ${tr('Get-out-of-jail card')}</label>`).join('');
      return `<div class="trade-col">
        <h4>${tr('{0} gives', playerTag(who))}</h4>
        <div class="picks">${props}${cards}</div>
        <label class="cash-in">${tr('Cash')} <input type="number" min="0" max="${pl.cash}" value="${part.cash}" data-change="trade-cash" data-side="${key}" /> <span class="muted small">${tr('of {0}', money(pl.cash))}</span></label>
      </div>`;
    };

    return `<div class="modal-title"><h3>${tr('🤝 Propose a trade')}</h3></div>
      <div class="modal-body">
        <label class="partner">${tr('Trade with')}
          <select data-change="trade-to">${others.map((i) => `<option value="${i}" ${i === d.to ? 'selected' : ''}>${esc(s.players[i].name)}${s.players[i].isBot ? tr(' (bot)') : ''}</option>`).join('')}</select>
        </label>
        <div class="trade-cols">${side(me, d.give, 'give')}${side(d.to, d.get, 'get')}</div>
        <p class="small muted">${tr("Properties in a set with buildings can't be traded. Whoever receives a mortgaged property pays 10% interest straight away.")}</p>
      </div>
      <div class="modal-foot"><button data-act="closeModal">${tr('Cancel')}</button><button class="primary" data-act="proposeTrade">${tr('Propose trade')}</button></div>`;
  }

  function rulesModal() {
    const cur = app.theme ? app.theme.currency : '$';
    const m = (n) => `${cur}${n}`;
    const localized = I18N.rulesHTML(m);
    if (localized) {
      return `<div class="modal-title"><h3>${tr('How to play')}</h3></div>
        <div class="modal-body rules">${localized}</div>
        <div class="modal-foot"><button data-act="closeModal">${tr('Got it')}</button></div>`;
    }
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
    return `<div class="modal-title"><h3>${tr('Menu')}</h3></div>
      <div class="modal-body">
        <p class="small muted">${tr('The game saves automatically in this browser after every move.')}</p>
        <p class="label">${tr('Text size')}</p>
        <div class="seg size-seg">${Object.keys(TEXT_SIZES).map((k) => `<button class="${app.textSize === k ? 'on' : ''}" data-act="textSize" data-size="${k}">${tr({ normal: 'Normal', large: 'Large', xlarge: 'Extra large' }[k])}</button>`).join('')}</div>
        <p class="label">${tr('Language')}</p>
        <div class="row wrap">
          ${Object.entries(I18N.LANGS).map(([code, label]) => `<button data-act="lang" data-lang="${code}" ${I18N.lang === code ? 'disabled' : ''}>${label}</button>`).join('')}
          <button data-act="rules">${tr('Rules')}</button>
          <button data-act="keys">${tr('⌨️ Keyboard shortcuts')}</button>
          <button class="danger-btn" data-act="newGame">${tr('Quit to new game')}</button>
        </div>
      </div>
      <div class="modal-foot"><button data-act="closeModal">${tr('Close')}</button></div>`;
  }

  /* ---------- events ---------- */

  const clicks = {
    'setup-theme': (el) => { app.setup.themeId = el.dataset.id; app.setup.players.forEach((p) => delete p.token); render(); },
    'setup-kind': (el) => {
      const p = app.setup.players[+el.dataset.i];
      const bot = el.dataset.bot === '1';
      if (p.isBot !== bot && (p.name === 'You' || BOT_NAMES.includes(p.name) || DEFAULT_NAME.test(p.name))) {
        p.name = bot ? BOT_NAMES[+el.dataset.i % BOT_NAMES.length] : tr('Player {0}', +el.dataset.i + 1);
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
      app.theme = themeFor(app.s.themeId);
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
      if (confirm(tr('Declare bankruptcy? You will be out of the game.'))) act({ type: 'declareBankruptcy' });
    },
    build: (el) => act({ type: 'build', pos: +el.dataset.pos }),
    sell: (el) => act({ type: 'sell', pos: +el.dataset.pos }),
    mortgage: (el) => act({ type: 'mortgage', pos: +el.dataset.pos }),
    unmortgage: (el) => act({ type: 'unmortgage', pos: +el.dataset.pos }),

    deed: (el) => { app.modal = { type: 'deed', pos: +el.dataset.pos }; renderModal(); },
    sound: () => { SFX.toggle(); render(); },
    textSize: (el) => {
      const keys = Object.keys(TEXT_SIZES);
      const i = keys.indexOf(app.textSize);
      const next = el && el.dataset.size ? el.dataset.size : keys[Math.max(0, Math.min(keys.length - 1, i + (el && el.dataset.step ? +el.dataset.step : 0)))];
      app.textSize = next;
      store.set('ee-text', next);
      render();
    },
    lang: (el) => {
      I18N.setLang(el.dataset.lang);
      // Rename default human names ("Player 1" ↔ "玩家 1") on the setup screen.
      app.setup.players.forEach((p, i) => { if (!p.isBot && DEFAULT_NAME.test(p.name)) p.name = tr('Player {0}', i + 1); });
      if (app.theme) app.theme = themeFor(app.theme.id);
      render();
    },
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
      if (!r.ok) return toast(esc(I18N.trError(r.error)));
      app.modal = null;
      save();
      render();
    },
    rules: () => { app.modal = { type: 'rules' }; renderModal(); },
    keys: () => { app.modal = app.modal && app.modal.type === 'keys' ? null : { type: 'keys' }; renderModal(); },
    menu: () => { app.modal = { type: 'menu' }; renderModal(); },
    newGame: () => {
      if (app.s && app.s.phase !== 'gameOver' && !confirm(tr('Quit this game and start a new one?'))) return;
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
    if (app.anim && !['rules', 'deed', 'player', 'closeModal', 'sound', 'lang', 'keys', 'textSize'].includes(el.dataset.act)) return; // wait for the move to finish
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
    if (e.key === 'Escape' && app.modal) { app.modal = null; renderModal(); return; }
    if (onHotkey(e)) { e.preventDefault(); return; }
    if (e.key === 'Enter' && e.target.id === 'bid-amount') clicks.bid();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.player[data-act]')) { e.preventDefault(); clicks.player(e.target); }
  });

  render();
})();

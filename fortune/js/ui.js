/*
 * Fortune Road — interface: setup screen, board, panels, animations, bots.
 * All game changes go through FR.Engine.dispatch; this file draws the state
 * and turns clicks and keys into actions.
 */
(function () {
  'use strict';

  const { Data: D, Engine: E, AI, I18n: I } = window.FR;
  const SFX = (window.EE && window.EE.Sound) || { play() {}, toggle() {}, muted: true };
  const tr = I.tr;
  const t = I.t;

  const SAVE_KEY = 'fortune-save-v1';
  const SPEEDS = { slow: 1400, normal: 700, fast: 220 };
  const TIMING = {
    slow: { dice: 1000, step: 240, pause: 450 },
    normal: { dice: 800, step: 160, pause: 300 },
    fast: { dice: 420, step: 70, pause: 120 },
  };
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const CHAR_IDS = Object.keys(D.CHARACTERS);

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } },
  };

  const app = {
    view: 'setup',
    s: null,
    anim: null, // while a roll is animated, app.s is a display copy
    modal: null,
    target: null, // choosing a target for an item card
    speed: SPEEDS[store.get('fr-speed')] ? store.get('fr-speed') : 'normal',
    botTimer: null,
    bubbles: {},
    setup: {
      players: [
        { char: 'tiger', isBot: false },
        { char: 'candy', isBot: true },
        { char: 'fei', isBot: true },
        { char: 'lily', isBot: true },
      ],
      maxRounds: 30,
    },
  };

  const root = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastRoot = document.getElementById('toasts');

  /* ---------- formatting ---------- */

  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => `${I.lang === 'zh' ? '¥' : '$'}${Number(n).toLocaleString()}`;
  const charOf = (idx) => D.CHARACTERS[app.s.players[idx].char];
  const pname = (idx) => t(charOf(idx).name);
  const tileName = (i) => t(D.TILES[i].name);
  const itemName = (id) => t(D.ITEMS[id].name);

  const spiritName = (id) => `${D.SPIRITS[id].icon} ${esc(t(D.SPIRITS[id].name))}`;
  function dateText(day) {
    const d = E.dateOf(day);
    return I.lang === 'zh' ? `${d.month}月${d.day}日` : `${I.list('monthsShort')[d.month - 1]} ${d.day}`;
  }
  const monthName = (m) => (I.lang === 'zh' ? `${m}月` : I.list('monthsLong')[m - 1]);

  function ptag(idx) {
    const c = charOf(idx);
    return `<span class="ptag" style="--pc:${c.color}">${c.icon} ${esc(t(c.name))}</span>`;
  }

  /** Fill {m:1500} and {d} placeholders inside chance / news text. */
  function richText(text, d) {
    return esc(text)
      .replace(/\{m:(\d+)\}/g, (_, n) => `<b class="money">${money(+n)}</b>`)
      .replace(/\{d\}/g, d ? `<b>${esc(t(D.DISTRICTS[d].name))}</b>` : '');
  }

  function fmtArg(a) {
    if (a === null || typeof a !== 'object') return esc(a);
    if ('p' in a) return ptag(a.p);
    if ('t' in a) return `<b>${esc(tileName(a.t))}</b>`;
    if ('m' in a) return `<b class="money">${money(a.m)}</b>`;
    if ('i' in a) return `<b>${D.ITEMS[a.i].icon} ${esc(itemName(a.i))}</b>`;
    if ('n' in a) return `<b>${a.n}</b>`;
    if ('lv' in a) return `<b>${D.LEVELS[a.lv].icon} ${esc(t(D.LEVELS[a.lv].name))}</b>`;
    if ('sp' in a) return `<b class="sp ${D.SPIRITS[a.sp].good ? 'good' : 'bad'}">${spiritName(a.sp)}</b>`;
    if ('mo' in a) return `<b>${monthName(a.mo)}</b>`;
    if ('ch' in a) return richText(t(D.CHANCE.find((c) => c.id === a.ch).text));
    if ('nw' in a) return richText(t(D.NEWS.find((c) => c.id === a.nw).text), a.d);
    return '';
  }
  const fmtLog = (entry) => tr(`log.${entry.k}`, ...entry.a.map(fmtArg));

  function toast(text) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = text;
    toastRoot.appendChild(el);
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(() => el.remove(), 3100);
  }

  /* ---------- persistence ---------- */

  const save = () => { if (app.s) store.set(SAVE_KEY, JSON.stringify(app.s)); };
  function loadSaved() {
    try {
      const s = JSON.parse(store.get(SAVE_KEY) || 'null');
      return s && s.version === 1 && s.phase !== 'gameOver' ? s : null;
    } catch (e) {
      return null;
    }
  }

  /* ---------- actions, sounds and bubbles ---------- */

  function act(action) {
    if (app.anim) return false;
    const r = perform(action, false);
    if (!r.ok) toast(esc(I.error(r.error)));
    return r.ok;
  }

  function perform(action, fromBot) {
    const animate = action.type === 'roll' && !reducedMotion();
    const before = animate ? JSON.parse(JSON.stringify(app.s)) : null;
    const r = E.dispatch(app.s, action);
    if (!r.ok) return r;
    app.target = null;
    save();
    const events = app.s.events.slice();
    if (animate) playRoll(before, fromBot, events);
    else {
      if (action.type === 'roll') SFX.play('dice', 300);
      react(events);
      render();
    }
    return r;
  }

  const SOUND_FOR = {
    salary: 'coin', buy: 'buy', toll: 'pay', pay: 'pay', sell: 'sell', getItem: 'card', useItem: 'notify',
    points: 'coin', shopBuy: 'coin', mine: 'jail', block: 'gavel', card: 'card', bankrupt: 'bankrupt', win: 'win',
  };

  /** Sounds and speech bubbles for what just happened. */
  function react(events) {
    const names = [];
    for (const ev of events) {
      let name = SOUND_FOR[ev.type];
      if (ev.type === 'upgrade') name = ev.level === D.MAX_LEVEL ? 'hotel' : 'build';
      if (ev.type === 'hospital' && !events.some((x) => x.type === 'mine')) name = 'jail';
      if (ev.type === 'turn' && !app.s.players[ev.player].isBot) name = 'turn';
      if (ev.type === 'spirit') name = ev.good ? 'free' : 'nope';
      if (ev.type === 'spiritGone') name = 'notify';
      if (ev.type === 'spirit') say(ev.player, ev.good ? 'spiritGood' : 'spiritBad');
      if (name && !names.includes(name)) names.push(name);

      if (ev.type === 'buy') say(ev.player, 'buy');
      if (ev.type === 'toll' && ev.amount >= 1500) { say(ev.player, 'payBig'); say(ev.owner, 'collect'); }
      if (ev.type === 'hospital') say(ev.player, 'hospital');
      if (ev.type === 'win') say(ev.player, 'win');
    }
    names.slice(0, 3).forEach((n, k) => setTimeout(() => SFX.play(n), k * 240));
  }

  function say(idx, kind) {
    const lines = charOf(idx).lines[kind];
    if (!lines) return;
    app.bubbles[idx] = { text: t(lines[Math.floor(Math.random() * lines.length)]), until: Date.now() + 3500 };
    setTimeout(refreshPlayers, 3600);
  }

  /* ---------- roll animation ---------- */

  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pipsHTML = (n) => Array.from({ length: 9 }, (_, k) => `<i class="${PIPS[n] && PIPS[n].includes(k) ? 'pip' : ''}"></i>`).join('');
  const dieHTML = (n) => `<div class="die">${pipsHTML(n)}</div>`;

  async function playRoll(before, fromBot, events) {
    const real = app.s;
    const tm = TIMING[fromBot ? app.speed : app.speed === 'slow' ? 'slow' : 'normal'];
    const view = before;
    app.s = view;
    app.anim = { phase: 'dice', mover: view.current, hop: null };
    render();
    try {
      SFX.play('dice', tm.dice);
      await rollDice(real.dice, tm.dice);
      view.dice = real.dice;
      app.anim.phase = 'move';
      for (const m of real.moves) {
        const p = view.players[m.player];
        app.anim.hop = m.player;
        if (m.kind === 'jump') {
          p.pos = m.path[0];
          render();
          await sleep(tm.step * 3);
        } else {
          for (let k = 0; k < m.path.length; k++) {
            p.pos = m.path[k];
            SFX.play('step', k);
            render();
            await sleep(tm.step);
          }
        }
        await sleep(tm.pause);
      }
    } finally {
      app.s = real;
      app.anim = null;
      react(events);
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
    const timer = setInterval(() => dice.forEach((d) => { d.innerHTML = pipsHTML(1 + Math.floor(Math.random() * 6)); }), 70);
    return sleep(ms * 0.8).then(() => {
      clearInterval(timer);
      dice.forEach((d, k) => { d.innerHTML = pipsHTML(final[k]); });
      return sleep(ms * 0.2 + 100);
    });
  }

  /* ---------- bots ---------- */

  function scheduleBot() {
    clearTimeout(app.botTimer);
    if (app.view !== 'game' || !app.s || app.anim) return;
    const actor = E.getActor(app.s);
    if (actor === null || !app.s.players[actor].isBot) return;
    app.botTimer = setTimeout(() => {
      const a = AI.decide(app.s);
      if (!a) return;
      const r = perform(a, true);
      if (!r.ok) console.warn('Bot action rejected', a, r.error);
    }, SPEEDS[app.speed]);
  }

  /* ---------- render ---------- */

  function render() {
    if (app.view === 'setup') renderSetup();
    else renderGame();
    renderModal();
    scheduleBot();
  }

  function langSeg() {
    return `<div class="seg lang-seg">${Object.entries(I.LANGS).map(([code, label]) =>
      `<button class="${I.lang === code ? 'on' : ''}" data-act="lang" data-lang="${code}">${label}</button>`).join('')}</div>`;
  }

  /* ----- setup ----- */

  function renderSetup() {
    const st = app.setup;
    const saved = loadSaved();
    const taken = st.players.map((p) => p.char);
    const rows = st.players.map((p, i) => {
      const c = D.CHARACTERS[p.char];
      return `
      <div class="setup-row" style="--pc:${c.color}">
        <span class="avatar big">${c.icon}</span>
        <div class="setup-who">
          <select data-change="setup-char" data-i="${i}" aria-label="${tr('players')}">
            ${CHAR_IDS.map((id) => `<option value="${id}" ${id === p.char ? 'selected' : ''} ${id !== p.char && taken.includes(id) ? 'disabled' : ''}>${D.CHARACTERS[id].icon} ${esc(t(D.CHARACTERS[id].name))}</option>`).join('')}
          </select>
          <span class="bio">${esc(t(c.bio))}</span>
        </div>
        <div class="seg">
          <button class="${!p.isBot ? 'on' : ''}" data-act="setup-kind" data-i="${i}" data-bot="0">${tr('human')}</button>
          <button class="${p.isBot ? 'on' : ''}" data-act="setup-kind" data-i="${i}" data-bot="1">${tr('bot')}</button>
        </div>
        <button class="icon-btn" data-act="setup-remove" data-i="${i}" ${st.players.length <= 2 ? 'disabled' : ''} title="${tr('remove')}">✕</button>
      </div>`;
    }).join('');
    const lengths = [20, 30, 50, 0];
    root.innerHTML = `
      <div class="setup">
        <header class="setup-top">
          <div><h1>💰 ${tr('title')}</h1><p>${tr('tagline')}</p></div>
          ${langSeg()}
        </header>
        ${saved ? `<div class="resume"><span>${tr('resumeLine', saved.round)}</span><button class="primary" data-act="resume">${tr('resume')}</button></div>` : ''}
        <h2>${tr('players')} <small>${st.players.length} / 4</small></h2>
        <div class="setup-players">${rows}</div>
        <button class="ghost" data-act="setup-add" ${st.players.length >= 4 ? 'disabled' : ''}>${tr('addPlayer')}</button>
        <h2>${tr('length')}</h2>
        <div class="seg length-seg">${lengths.map((n) => `<button class="${st.maxRounds === n ? 'on' : ''}" data-act="setup-length" data-n="${n}">${n ? tr('rounds', n) : tr('untilOne')}</button>`).join('')}</div>
        <button class="primary big" data-act="setup-start">${tr('start')}</button>
      </div>`;
  }

  function startGame() {
    const st = app.setup;
    app.s = E.createGame({ players: st.players.map((p) => ({ char: p.char, name: '', isBot: p.isBot })), maxRounds: st.maxRounds });
    app.view = 'game';
    app.modal = null;
    app.target = null;
    app.bubbles = {};
    save();
    render();
  }

  /* ----- board ----- */

  function tileHTML(i) {
    const s = app.s;
    const tl = D.TILES[i];
    const [c, r] = D.PATH[i];
    const L = s.land[i];
    const classes = ['tile', `t-${tl.type}`];
    let style = `grid-column:${c + 1};grid-row:${r + 1};`;
    let band = '';
    let sub = '';
    if (tl.type === 'land') {
      style += `--dc:${D.DISTRICTS[tl.d].color};`;
      band = `<div class="band"><span class="icon">${tl.icon}</span>${L.level ? `<span class="lvl">${D.LEVELS[L.level].icon}</span>` : ''}</div>`;
      if (L.owner !== null) {
        classes.push('owned');
        style += `--oc:${charOf(L.owner).color};`;
        sub = `<span class="sub toll">${money(E.toll(s, i))}</span>`;
      } else {
        sub = `<span class="sub">${money(E.price(i))}</span>`;
      }
    }
    if (app.target && app.target.kind === 'tile' && app.target.options.includes(i)) classes.push('target');
    if (s.lastLanded === i) classes.push('landed');
    const tokens = s.players
      .map((p, k) => (p.bankrupt || p.pos !== i ? '' : `<span class="token ${app.anim && app.anim.hop === k ? 'hop' : ''}" style="--pc:${charOf(k).color}" title="${esc(pname(k))}">${charOf(k).icon}${p.spirit ? `<span class="tsp">${D.SPIRITS[p.spirit.id].icon}</span>` : ''}</span>`))
      .join('');
    const waiting = s.spirits.find((x) => x.pos === i);
    const spiritOn = waiting ? `<span class="spirit-on ${D.SPIRITS[waiting.id].good ? 'good' : 'bad'}" title="${esc(t(D.SPIRITS[waiting.id].name))}">${D.SPIRITS[waiting.id].icon}</span>` : '';
    const block = s.blocks[i] ? `<span class="blk" title="${esc(itemName(s.blocks[i]))}">${D.ITEMS[s.blocks[i]].icon}</span>` : '';
    const ownerBadge = L && L.owner !== null ? `<span class="obadge" style="--pc:${charOf(L.owner).color}">${charOf(L.owner).icon}</span>` : '';
    return `
      <div class="${classes.join(' ')}" style="${style}" data-act="tile" data-i="${i}" title="${esc(tileName(i))}">
        ${band}
        <div class="tbody">
          ${tl.type === 'land' ? '' : `<span class="icon">${tl.icon}</span>`}
          <span class="name">${esc(tileName(i))}</span>
          ${sub}
        </div>
        ${ownerBadge}${block}${spiritOn}
        ${tokens ? `<div class="tokens">${tokens}</div>` : ''}
      </div>`;
  }

  function diceHTML(d) {
    if (!d) return '<div class="dice idle"><div class="die"></div><div class="die"></div></div>';
    return `<div class="dice">${d.map(dieHTML).join('')}</div>`;
  }

  /* ----- center panel ----- */

  function handHTML(idx) {
    const p = app.s.players[idx];
    if (!p.items.length) return `<p class="hint">${tr('noCards')}</p>`;
    return `<p class="label">${tr('yourCards')}</p>
      <div class="hand">${p.items.map((id, k) => {
        const it = D.ITEMS[id];
        const passive = it.target === 'passive';
        return `<button class="card-btn ${passive ? 'passive' : ''}" data-act="card" data-k="${k}" ${passive ? 'disabled' : ''} title="${esc(t(it.desc))}">
          <span class="card-icon">${it.icon}</span><span class="card-name">${esc(t(it.name))}</span>
          <span class="card-desc">${passive ? tr('passive') : esc(t(it.desc))}</span>
          ${!passive && k < 9 ? `<kbd class="hk">${k + 1}</kbd>` : ''}
        </button>`;
      }).join('')}</div>`;
  }

  function targetHTML() {
    const tg = app.target;
    const name = `<b>${D.ITEMS[tg.item].icon} ${esc(itemName(tg.item))}</b>`;
    let body = '';
    if (tg.kind === 'value') {
      body = `<p>${tr('chooseValue')}</p><div class="row wrap">${Array.from({ length: 11 }, (_, k) => k + 2).map((v) => `<button class="num" data-act="target-value" data-v="${v}">${v}</button>`).join('')}</div>`;
    } else if (tg.kind === 'player') {
      body = `<p>${tr('choosePlayer', name)}</p><div class="row wrap">${tg.options.map((i) => `<button data-act="target-player" data-p="${i}">${ptag(i)}</button>`).join('')}</div>`;
    } else {
      body = `<p>${tr('chooseTile', name)}</p>`;
    }
    return `<div class="panel">${body}<button class="ghost" data-act="target-cancel">${tr('cancel')} <kbd class="hk">Esc</kbd></button></div>`;
  }

  function lastCardHTML() {
    const lc = app.s.lastCard;
    if (!lc || lc.turn !== app.s.turnCount) return '';
    const card = lc.kind === 'chance' ? D.CHANCE.find((c) => c.id === lc.id) : D.NEWS.find((c) => c.id === lc.id);
    return `<div class="game-card ${lc.kind}">
      <div class="game-card-head">${lc.kind === 'chance' ? `❓ ${tr('chanceCard')}` : `📰 ${tr('newsCard')}`}</div>
      <div class="game-card-body">${richText(t(card.text), lc.d)}</div>
    </div>`;
  }

  function centerHTML() {
    const s = app.s;
    const parts = [`<div class="brand-line">💰 ${tr('title')}</div>`];
    if (s.phase === 'gameOver') {
      parts.push(`<div class="winner">🏆 ${tr('winnerIs', ptag(s.winner))}</div>
        <p>${tr('finalWorth', money(E.netWorth(s, s.winner)), Math.min(s.round, s.maxRounds || s.round))}</p>
        <button class="primary big" data-act="newGame">${tr('playAgain')}</button>`);
      return parts.join('');
    }
    const idx = s.current;
    const p = s.players[idx];
    const human = !p.isBot;
    parts.push(`<div class="turn-line">${ptag(idx)}<span class="date">📅 ${dateText(s.round)}</span><span class="muted">${s.maxRounds ? tr('roundOf', s.round, s.maxRounds) : tr('round', s.round)}</span></div>`);
    parts.push(diceHTML(s.dice));

    if (app.anim) {
      parts.push(`<p class="thinking">${app.anim.phase === 'dice' ? tr('rolling') : tr('moving', ptag(app.anim.mover))}</p>`);
      return parts.join('');
    }
    if (!human) {
      parts.push(`<p class="thinking">${tr('thinking', ptag(idx))}</p>`);
      parts.push(lastCardHTML());
      return parts.join('');
    }
    if (app.target) {
      parts.push(targetHTML());
      return parts.join('');
    }

    let panel = '';
    switch (s.phase) {
      case 'preRoll': {
        const notes = [];
        if (p.turtle > 0) notes.push(tr('turtleNow'));
        if (p.remote) notes.push(tr('remoteReady', p.remote));
        panel = `${notes.map((n) => `<p class="note">${n}</p>`).join('')}
          <button class="primary big" data-act="roll">${tr('roll')} <kbd class="hk">R</kbd></button>
          ${handHTML(idx)}`;
        break;
      }
      case 'decide': {
        const { type, tile: i } = s.pending;
        if (type === 'buy') {
          panel = `<p class="question">${tr('buyQ', `<b>${D.TILES[i].icon} ${esc(tileName(i))}</b>`, `<b class="money">${money(E.price(i))}</b>`)}</p>`;
        } else {
          const lv = s.land[i].level + 1;
          const after = Math.round(E.price(i) * D.TOLL[lv] * (E.toll(s, i) / (E.price(i) * D.TOLL[lv - 1])) / 10) * 10;
          const cost = E.upgradeCostFor(s, idx, i);
          panel = `<p class="question">${tr('upgradeQ', `<b>${D.LEVELS[lv].icon} ${esc(t(D.LEVELS[lv].name))}</b>`, `<b>${esc(tileName(i))}</b>`, `<b class="money">${cost ? money(cost) : tr('freeCost')}</b>`)}</p>
            <p class="hint">${tr('tollNow', money(E.toll(s, i)), money(after))}</p>`;
        }
        panel += `<div class="row">
          <button class="primary" data-act="yes">${type === 'buy' ? tr('buy') : tr('build')} <kbd class="hk">Y</kbd></button>
          <button data-act="no">${tr('skip')} <kbd class="hk">N</kbd></button></div>`;
        break;
      }
      case 'shop': {
        const full = p.items.length >= D.HAND_LIMIT;
        panel = `<p class="label">${tr('shopTitle', p.points)}</p>
          <div class="shop">${Object.entries(D.ITEMS).map(([id, it]) => `
            <button class="shop-item" data-act="shop-buy" data-item="${id}" ${p.points < it.cost || full ? 'disabled' : ''} title="${esc(t(it.desc))}">
              <span class="card-icon">${it.icon}</span><span class="card-name">${esc(t(it.name))}</span><span class="cost">⭐ ${tr('pts', it.cost)}</span>
            </button>`).join('')}</div>
          ${full ? `<p class="hint">${tr('handFullShort')}</p>` : ''}
          <button class="primary" data-act="shop-done">${tr('shopDone')} <kbd class="hk">E</kbd></button>`;
        break;
      }
      case 'postMove':
        panel = `<button class="primary big" data-act="endTurn">${tr('endTurn')} <kbd class="hk">E</kbd></button>`;
        break;
      default:
        break;
    }
    parts.push(`<div class="panel">${panel}</div>`);
    parts.push(lastCardHTML());
    return parts.join('');
  }

  /* ----- side panel ----- */

  function playersHTML() {
    const s = app.s;
    const now = Date.now();
    return s.players.map((p, idx) => {
      const c = charOf(idx);
      const status = [];
      if (p.hospital > 0) status.push(tr('inHospitalShort', p.hospital));
      if (p.turtle > 0) status.push(`🐢 ${p.turtle}`);
      if (p.remote) status.push(`🎲 ${p.remote}`);
      const sp = p.spirit ? `<span class="spchip ${D.SPIRITS[p.spirit.id].good ? 'good' : 'bad'}" title="${esc(t(D.SPIRITS[p.spirit.id].desc))}">${spiritName(p.spirit.id)} · ${tr('spiritDays', p.spirit.days)}</span>` : '';
      const b = app.bubbles[idx];
      const bubble = b && b.until > now ? `<div class="bubble">${esc(b.text)}</div>` : '';
      return `
        <div class="player ${idx === s.current && s.phase !== 'gameOver' ? 'current' : ''} ${p.bankrupt ? 'out' : ''}" style="--pc:${c.color}">
          ${bubble}
          <div class="player-head">
            <span class="avatar">${c.icon}</span>
            <span class="pname">${esc(t(c.name))}</span>
            <span class="pcash">${p.bankrupt ? tr('bankruptShort') : money(p.cash)}</span>
          </div>
          ${p.bankrupt ? '' : `<div class="pmeta">
            ${p.isBot ? `<span class="tag">${tr('BOT')}</span>` : ''}
            <span title="${tr('points')}">⭐ ${p.points}</span>
            <span title="${tr('cards')}">🃏 ${p.items.length}</span>
            <span>${tr('worth', money(E.netWorth(s, idx)))}</span>
            ${status.length ? `<span class="status">${status.join(' ')}</span>` : ''}
            ${sp}
          </div>`}
        </div>`;
    }).join('');
  }

  function refreshPlayers() {
    const el = root.querySelector('.players');
    if (el && app.s) el.innerHTML = playersHTML();
  }

  function renderGame() {
    const s = app.s;
    const tiles = D.TILES.map((_, i) => tileHTML(i)).join('');
    const deco = D.DECO.map(([c, r, icon]) => `<div class="deco" style="grid-column:${c + 1};grid-row:${r + 1}">${icon}</div>`).join('');
    const logItems = s.log.slice(-100).reverse().map((l) => `<li>${fmtLog(l)}</li>`).join('');
    const otherLang = Object.keys(I.LANGS).find((c) => c !== I.lang);
    root.innerHTML = `
      <div class="game ${app.target && app.target.kind === 'tile' ? 'targeting' : ''}">
        <main class="board-wrap">
          <div class="board ${app.anim ? 'animating' : ''}">
            ${deco}${tiles}
            <section class="center">${centerHTML()}</section>
          </div>
        </main>
        <aside class="side">
          <div class="side-head">
            <span class="brand">💰 ${tr('title')}</span>
            <button class="ghost small" data-act="lang" data-lang="${otherLang}" title="${tr('language')}">${I.LANGS[otherLang]}</button>
            <button class="ghost small" data-act="sound" title="${SFX.muted ? tr('soundOn') : tr('soundOff')}">${SFX.muted ? '🔇' : '🔊'}</button>
            <button class="ghost small" data-act="help">${tr('help')}</button>
            <button class="ghost small" data-act="menu">${tr('menu')}</button>
          </div>
          <div class="players">${playersHTML()}</div>
          <div class="bankline">
            <label>${tr('speed')}
              <select data-change="speed">${Object.keys(SPEEDS).map((k) => `<option value="${k}" ${app.speed === k ? 'selected' : ''}>${tr(k)}</option>`).join('')}</select>
            </label>
          </div>
          <ol class="log">${logItems}</ol>
        </aside>
      </div>`;
  }

  /* ----- modals ----- */

  function renderModal() {
    const m = app.modal;
    if (!m) { modalRoot.innerHTML = ''; return; }
    let body = '';
    if (m.type === 'tile') body = tileModal(m.i);
    else if (m.type === 'menu') body = menuModal();
    else if (m.type === 'help') body = helpModal();
    modalRoot.innerHTML = `<div class="backdrop" data-act="backdrop"><div class="modal ${m.type}-modal" role="dialog">${body}</div></div>`;
  }

  function tileModal(i) {
    const s = app.s;
    const tl = D.TILES[i];
    const foot = `<div class="modal-foot"><button data-act="close">${tr('close')}</button></div>`;
    const waiting = s.spirits.find((x) => x.pos === i);
    const spiritNote = waiting ? `<p class="note">${tr('spiritHere', spiritName(waiting.id), D.SPIRIT_DAYS)}<br><span class="hint">${esc(t(D.SPIRITS[waiting.id].desc))}</span></p>` : '';
    const block = spiritNote + (s.blocks[i] ? `<p class="note">${tr('blockHere', `${D.ITEMS[s.blocks[i]].icon} ${esc(itemName(s.blocks[i]))}`)}</p>` : '');
    if (tl.type !== 'land') {
      const help = tr(`tileHelp.${tl.type}`, tl.type === 'start' ? money(D.SALARY) : tl.type === 'points' ? D.POINTS_TILE : D.HOSPITAL_TURNS);
      return `<div class="tile-head"><span class="big-icon">${tl.icon}</span><h3>${esc(tileName(i))}</h3></div>
        <div class="modal-body"><p>${help}</p>${block}</div>${foot}`;
    }
    const L = s.land[i];
    const dist = D.DISTRICTS[tl.d];
    const rows = D.LEVELS.map((lv, k) => `<tr class="${L.level === k ? 'cur' : ''}"><td>${lv.icon || '▫️'} ${esc(t(lv.name))}</td><td>${money(Math.round(E.price(i) * D.TOLL[k] / 10) * 10)}</td></tr>`).join('');
    return `<div class="tile-head land" style="--dc:${dist.color}"><span class="big-icon">${tl.icon}</span>
        <div><span class="kicker">${tr('district', esc(t(dist.name)))}</span><h3>${esc(tileName(i))}</h3></div></div>
      <div class="modal-body">
        <table class="facts">
          <tr><td>${tr('price')}</td><td>${money(E.price(i))}</td></tr>
          <tr><td>${tr('upgradeCost')}</td><td>${money(E.upgradeCost(i))}</td></tr>
          <tr><td>${tr('owner')}</td><td>${L.owner === null ? tr('nobody') : ptag(L.owner)}</td></tr>
          <tr><td>${tr('level')}</td><td>${D.LEVELS[L.level].icon} ${esc(t(D.LEVELS[L.level].name))}</td></tr>
          ${L.owner !== null ? `<tr><td>${tr('currentToll')}</td><td><b>${money(E.toll(s, i))}</b></td></tr>` : ''}
        </table>
        <p class="label">${tr('tollTable')}</p>
        <table class="facts">${rows}</table>
        <p class="hint">${tr('districtNote')}</p>${block}
      </div>${foot}`;
  }

  function menuModal() {
    return `<div class="modal-title"><h3>${tr('menuTitle')}</h3></div>
      <div class="modal-body">
        <p class="hint">${tr('saved')}</p>
        <p class="label">${tr('language')}</p>${langSeg()}
        <div class="row wrap" style="margin-top:14px"><button data-act="help">${tr('howTo')}</button><button class="danger-btn" data-act="newGame">${tr('quit')}</button></div>
      </div>
      <div class="modal-foot"><button data-act="close">${tr('close')}</button></div>`;
  }

  function helpModal() {
    return `<div class="modal-title"><h3>${tr('howTo')}</h3></div>
      <div class="modal-body">
        <ul class="rules">${I.list('rulesList').map((line) => `<li>${esc(line).replace('{0}', money(D.SALARY))}</li>`).join('')}</ul>
        <p class="label">${tr('keysTitle')}</p>
        <p class="hint">${esc(I.list('keysList')[0])}</p>
        <p class="label">${tr('spiritsTitle')}</p>
        <p class="hint">${tr('spiritsIntro', D.SPIRIT_DAYS)}</p>
        <ul class="rules">${Object.keys(D.SPIRITS).map((id) => `<li><span class="sp ${D.SPIRITS[id].good ? 'good' : 'bad'}">${spiritName(id)}</span> (${D.SPIRITS[id].good ? tr('good') : tr('bad')}): ${esc(t(D.SPIRITS[id].desc))}</li>`).join('')}</ul>
        <p class="label">🃏</p>
        <ul class="rules">${Object.values(D.ITEMS).map((it) => `<li>${it.icon} <b>${esc(t(it.name))}</b> (⭐${it.cost}): ${esc(t(it.desc))}</li>`).join('')}</ul>
      </div>
      <div class="modal-foot"><button data-act="close">${tr('gotIt')}</button></div>`;
  }

  /* ---------- item targeting ---------- */

  function startCard(k) {
    const s = app.s;
    const idx = s.current;
    const id = s.players[idx].items[k];
    if (!id) return;
    const def = D.ITEMS[id];
    if (def.target === 'passive') return;
    if (def.target === 'none') { act({ type: 'useItem', index: k }); return; }
    const options = def.target === 'value' ? [] : E.itemTargets(s, idx, id);
    if (def.target !== 'value' && !options.length) { toast(tr('noTargets')); return; }
    app.target = { index: k, item: id, kind: def.target, options };
    render();
  }

  const useOn = (target) => act({ type: 'useItem', index: app.target.index, target });

  /* ---------- events ---------- */

  const clicks = {
    lang: (el) => { I.setLang(el.dataset.lang); render(); },
    'setup-kind': (el) => { app.setup.players[+el.dataset.i].isBot = el.dataset.bot === '1'; render(); },
    'setup-add': () => {
      const st = app.setup;
      if (st.players.length >= 4) return;
      const free = CHAR_IDS.find((id) => !st.players.some((p) => p.char === id));
      st.players.push({ char: free, isBot: true });
      render();
    },
    'setup-remove': (el) => { app.setup.players.splice(+el.dataset.i, 1); render(); },
    'setup-length': (el) => { app.setup.maxRounds = +el.dataset.n; render(); },
    'setup-start': startGame,
    resume: () => {
      app.s = loadSaved();
      if (!app.s) return;
      app.view = 'game';
      render();
    },
    roll: () => act({ type: 'roll' }),
    yes: () => act({ type: 'decide', yes: true }),
    no: () => act({ type: 'decide', yes: false }),
    endTurn: () => act({ type: 'endTurn' }),
    'shop-buy': (el) => act({ type: 'shopBuy', item: el.dataset.item }),
    'shop-done': () => act({ type: 'shopDone' }),
    card: (el) => startCard(+el.dataset.k),
    'target-value': (el) => useOn({ value: +el.dataset.v }),
    'target-player': (el) => useOn({ player: +el.dataset.p }),
    'target-cancel': () => { app.target = null; render(); },
    tile: (el) => {
      const i = +el.dataset.i;
      if (app.target && app.target.kind === 'tile') {
        if (app.target.options.includes(i)) useOn({ tile: i });
        return;
      }
      app.modal = { type: 'tile', i };
      renderModal();
    },
    sound: () => { SFX.toggle(); render(); },
    help: () => { app.modal = { type: 'help' }; renderModal(); },
    menu: () => { app.modal = { type: 'menu' }; renderModal(); },
    newGame: () => {
      if (app.s && app.s.phase !== 'gameOver' && !confirm(tr('quitQ'))) return;
      store.del(SAVE_KEY);
      clearTimeout(app.botTimer);
      app.s = null;
      app.view = 'setup';
      app.modal = null;
      app.target = null;
      render();
    },
    close: () => { app.modal = null; renderModal(); },
    backdrop: (el, e) => { if (e.target === el) { app.modal = null; renderModal(); } },
  };

  const ALWAYS = ['lang', 'sound', 'help', 'menu', 'close', 'backdrop', 'tile'];
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (app.anim && !ALWAYS.includes(el.dataset.act)) return;
    const fn = clicks[el.dataset.act];
    if (fn) fn(el, e);
  });

  const changes = {
    'setup-char': (el) => { app.setup.players[+el.dataset.i].char = el.value; render(); },
    speed: (el) => { app.speed = el.value; store.set('fr-speed', el.value); scheduleBot(); },
  };
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && changes[el.dataset.change]) changes[el.dataset.change](el, e);
  });

  /** Press the visible button for a shortcut, if there is one. */
  function press(selector) {
    const btn = root.querySelector(selector);
    if (!btn || btn.disabled) return false;
    btn.click();
    return true;
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.matches && e.target.matches('input, select, textarea')) return;
    const key = e.code === 'Slash' ? '?' : (e.key || '').toLowerCase();
    if (key === 'escape') {
      if (app.modal) { app.modal = null; renderModal(); } else if (app.target) { app.target = null; render(); }
      return;
    }
    if (app.view !== 'game') return;
    let done = false;
    if (key === 'l') done = press('.side-head [data-act="lang"]');
    else if (key === 's') done = press('[data-act="sound"]');
    else if (key === '?' || key === 'h') done = press('[data-act="help"]');
    else if (!app.modal && !app.anim) {
      const onButton = e.target.matches && e.target.matches('button');
      if (key === 'r' || (key === ' ' && !onButton)) done = press('[data-act="roll"]');
      else if (key === 'y') done = press('[data-act="yes"]');
      else if (key === 'n') done = press('[data-act="no"]');
      else if (key === 'e') done = press('[data-act="endTurn"]') || press('[data-act="shop-done"]');
      else if (/^[1-9]$/.test(key)) done = press(`.hand [data-k="${+key - 1}"]`);
    }
    if (done) e.preventDefault();
  });

  render();
})();

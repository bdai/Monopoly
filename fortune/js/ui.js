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

  const OLD_SAVE_KEY = 'fortune-save-v1'; // the single save from before save slots
  const SLOTS = [1, 2, 3];
  const slotKey = (n) => `fortune-slot-${n}`;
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
    slot: null, // the save slot this game is written to
    cardSeen: null, // the last drawn card already shown with its flip animation
    target: null, // choosing a target for an item card
    speed: SPEEDS[store.get('fr-speed')] ? store.get('fr-speed') : 'normal',
    botTimer: null,
    bubbles: {},
    setup: {
      players: [
        { char: 'tiger', isBot: false, level: 'normal' },
        { char: 'candy', isBot: true, level: 'normal' },
        { char: 'fei', isBot: true, level: 'normal' },
        { char: 'lily', isBot: true, level: 'normal' },
      ],
      maxRounds: 30,
      map: 'classic',
      slot: null, // where the new game will be saved
    },
  };

  const root = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastRoot = document.getElementById('toasts');

  /* ---------- formatting ---------- */

  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => `${I.lang === 'zh' ? '¥' : '$'}${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  const charOf = (idx) => D.CHARACTERS[app.s.players[idx].char];
  const pname = (idx) => t(charOf(idx).name);
  const M = () => E.mapOf(app.s);
  const tileName = (i) => t(M().tiles[i].name);
  const vehicleName = (v) => `${D.VEHICLES[v].icon} ${esc(t(D.VEHICLES[v].name))}`;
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
  const stockName = (id) => `${D.STOCKS[id].icon} ${esc(t(D.STOCKS[id].name))}`;
  function richText(text, d, st) {
    return esc(text)
      .replace(/\{m:(\d+)\}/g, (_, n) => `<b class="money">${money(+n)}</b>`)
      .replace(/\{d\}/g, d ? `<b>${esc(t(M().districts[d].name))}</b>` : '')
      .replace(/\{s\}/g, st ? `<b>${stockName(st)}</b>` : '');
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
    if ('ch' in a) return richText(t(D.CHANCE.find((c) => c.id === a.ch).text), null, a.st);
    if ('nw' in a) return richText(t(D.NEWS.find((c) => c.id === a.nw).text), a.d, a.st);
    if ('st' in a) return `<b>${stockName(a.st)}</b>`;
    if ('v' in a) return `<b>${vehicleName(a.v)}</b>`;
    if ('my' in a) return richText(t(D.MYSTERY.find((c) => c.id === a.my).text));
    if ('fa' in a) return `<b>${D.FACILITIES[a.fa].icon} ${esc(t(D.FACILITIES[a.fa].name))}</b>`;
    if ('ds' in a) return `<b>${esc(t(M().districts[a.ds].name))}</b>`;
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

  /** Bring a save from an earlier stage up to date, or null if it can't be resumed. */
  function migrate(s) {
    if (s && s.version === 2) { // stage 4 saves: add the stage 5 fields
      s.version = 3;
      s.bomb = null;
      s.alliances = [];
      s.players.forEach((p) => { p.frozen = 0; });
    }
    if (s && s.version === 3) { // stage 5 saves: add jail and the new big lots
      s.version = 4;
      s.players.forEach((p) => { p.jail = 0; });
      (D.MAPS[s.map] ? D.MAPS[s.map].tiles : []).forEach((tl, i) => {
        if (tl.type === 'big' && !s.land[i]) s.land[i] = { owner: null, level: 0, facility: null };
        if (tl.type !== 'land' && tl.type !== 'big') delete s.land[i];
      });
    }
    if (s && s.version === 4) { // stage 6 saves: add bot levels and stats
      s.version = 5;
      s.players.forEach((p) => { p.level = 'normal'; });
      s.stats = E.newStats(s.players.length);
      s.history = [];
    }
    return s && s.version === 5 && D.MAPS[s.map] && s.phase !== 'gameOver' ? s : null;
  }

  /** The game in save slot `n` as { at, s }, or null. */
  function readSlot(n) {
    try {
      const w = JSON.parse(store.get(slotKey(n)) || 'null');
      const s = w && migrate(w.s);
      return s ? { at: w.at, s } : null;
    } catch (e) {
      return null;
    }
  }
  const writeSlot = (n, s) => store.set(slotKey(n), JSON.stringify({ at: Date.now(), s }));

  // A save from before save slots moves into the first free slot.
  (function moveOldSave() {
    const old = store.get(OLD_SAVE_KEY);
    if (!old) return;
    const free = SLOTS.find((n) => !store.get(slotKey(n)));
    if (!free) return;
    try { writeSlot(free, JSON.parse(old)); } catch (e) { /* unreadable: drop it */ }
    store.del(OLD_SAVE_KEY);
  }());

  /** Autosave after every action. A finished game frees its slot. */
  function save() {
    if (!app.s || !app.slot) return;
    if (app.s.phase === 'gameOver') store.del(slotKey(app.slot));
    else writeSlot(app.slot, app.s);
  }

  /* ---------- actions, sounds and bubbles ---------- */

  function act(action) {
    if (app.anim) return false;
    const r = perform(action, false);
    if (!r.ok) toast(esc(I.error(r.error)));
    return r.ok;
  }

  function perform(action, fromBot) {
    const animate = (action.type === 'roll' || action.type === 'chooseRoad') && !reducedMotion();
    const before = animate ? JSON.parse(JSON.stringify(app.s)) : null;
    const r = E.dispatch(app.s, action);
    if (!r.ok) return r;
    app.target = null;
    save();
    const events = app.s.events.slice();
    if (animate) playRoll(before, fromBot, events, action.type === 'roll');
    else {
      if (action.type === 'roll') SFX.play('dice', 300);
      react(events);
      render();
      effects(events);
    }
    return r;
  }

  const SOUND_FOR = {
    salary: 'coin', buy: 'buy', toll: 'pay', pay: 'pay', sell: 'sell', getItem: 'card', useItem: 'notify',
    bomb: 'nope', missile: 'gavel', jail: 'jail', points: 'coin', shopBuy: 'coin', bank: 'coin', stock: 'coin', ticket: 'card', jackpot: 'win', mine: 'jail', block: 'gavel', card: 'card', bankrupt: 'bankrupt', win: 'win',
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

  async function playRoll(before, fromBot, events, withDice) {
    const real = app.s;
    const tm = TIMING[fromBot ? app.speed : app.speed === 'slow' ? 'slow' : 'normal'];
    const view = before;
    app.s = view;
    app.anim = { phase: withDice ? 'dice' : 'move', mover: view.current, hop: null };
    render();
    try {
      if (withDice && real.dice.length) {
        SFX.play('dice', tm.dice);
        await rollDice(real.dice, tm.dice);
      }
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
      effects(events);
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

  /* ---------- card and building animations ---------- */

  // Floating effects live in their own layer above the board, so re-drawing the board doesn't cut them off.
  const fxRoot = document.createElement('div');
  fxRoot.className = 'fx-layer';
  fxRoot.setAttribute('aria-hidden', 'true');
  document.body.appendChild(fxRoot);
  const fxMs = (ms) => Math.round(ms * { slow: 1.3, normal: 1, fast: 0.6 }[app.speed]);

  function fxAdd(html, cls, x, y, ms) {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = html;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--fx-ms', `${ms}ms`);
    fxRoot.appendChild(el);
    setTimeout(() => el.remove(), ms + 100);
  }

  /** Text that rises and fades over a tile. */
  function floatAt(i, html, kind, delay = 0) {
    const tileEl = root.querySelector(`.tile[data-i="${i}"]`);
    if (!tileEl) return;
    const r = tileEl.getBoundingClientRect();
    setTimeout(() => fxAdd(html, `fx-float ${kind}`, r.left + r.width / 2, r.top + r.height * 0.3, fxMs(1500)), delay);
  }

  /** Make a tile (and a big lot's facility cell) bounce. Lasts until the next re-draw at most. */
  function popTile(i, kind) {
    root.querySelectorAll(`.tile[data-i="${i}"], .big-area[data-i="${i}"]`).forEach((el) => {
      el.style.setProperty('--fx-ms', `${fxMs(700)}ms`);
      el.classList.add(kind);
    });
  }

  /** A played card flips up in the middle of the board, then flies away. */
  function showCard(idx, item) {
    const board = root.querySelector('.board');
    if (!board) return;
    const b = board.getBoundingClientRect();
    const def = D.ITEMS[item];
    fxAdd(`<div class="fx-card-face" style="--pc:${charOf(idx).color}">
        <span class="fx-card-icon">${def.icon}</span><b>${esc(itemName(item))}</b>
        <span class="fx-card-who">${charOf(idx).icon} ${esc(pname(idx))}</span></div>`,
    'fx-card', b.left + b.width / 2, b.top + b.height / 2, fxMs(1400));
  }

  /** Animations for what just happened: cards played, lots bought, buildings going up, tolls paid. */
  function effects(events) {
    if (app.view !== 'game' || !app.s) return;
    if (events.some((ev) => ev.type === 'win')) {
      setTimeout(() => { if (app.s && app.s.phase === 'gameOver' && !app.modal) { app.modal = { type: 'stats' }; renderModal(); } }, 1600);
    }
    if (reducedMotion()) return;
    let card = false;
    for (const ev of events) {
      if (ev.type === 'useItem' && ev.item && !card) { card = true; showCard(ev.player, ev.item); }
      else if (ev.type === 'buy' && ev.tile !== undefined) { popTile(ev.tile, 'fx-buy'); floatAt(ev.tile, `🚩 ${tr('fxSold')}`, 'sold'); }
      else if (ev.type === 'upgrade' && ev.tile !== undefined) {
        popTile(ev.tile, 'fx-build');
        floatAt(ev.tile, ev.facility ? D.FACILITIES[ev.facility].icon : D.LEVELS[ev.level].icon, 'build');
      } else if (ev.type === 'toll') floatAt(app.s.players[ev.player].pos, `−${money(ev.amount)}`, 'loss', 150);
    }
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
    const slots = SLOTS.map((n) => ({ n, sv: readSlot(n) }));
    if (!st.slot) st.slot = (slots.find((x) => !x.sv) || slots[0]).n;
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
        ${p.isBot ? `<select class="level-pick" data-change="setup-level" data-i="${i}" aria-label="${tr('difficulty')}" title="${tr('difficulty')}">
          ${D.BOT_LEVELS.map((lv) => `<option value="${lv}" ${p.level === lv ? 'selected' : ''}>${tr(`botLevel.${lv}`)}</option>`).join('')}
        </select>` : ''}
        <button class="icon-btn" data-act="setup-remove" data-i="${i}" ${st.players.length <= 2 ? 'disabled' : ''} title="${tr('remove')}">✕</button>
      </div>`;
    }).join('');
    const lengths = [20, 30, 50, 0];
    const chosen = slots.find((x) => x.n === st.slot);
    const slotCards = slots.map(({ n, sv }) => {
      if (!sv) {
        return `<button class="slot-card empty ${st.slot === n ? 'on' : ''}" data-act="slot-pick" data-n="${n}">
          <b>${tr('slotN', n)}</b><span class="hint">${tr('slotEmpty')}</span></button>`;
      }
      const g = sv.s;
      const when = new Date(sv.at).toLocaleString(I.lang === 'zh' ? 'zh-CN' : undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      return `<div class="slot-card ${st.slot === n ? 'on' : ''}">
        <div class="slot-head"><b>${tr('slotN', n)}</b><span class="hint">${esc(when)}</span></div>
        <div class="slot-who">${g.players.map((p) => `<span class="${p.bankrupt ? 'out' : ''}" title="${esc(t(D.CHARACTERS[p.char].name))}">${D.CHARACTERS[p.char].icon}</span>`).join('')}</div>
        <span class="hint">${esc(t(D.MAPS[g.map].name))} · ${tr('slotDay', g.round)}</span>
        <div class="row slot-btns">
          <button class="primary small" data-act="slot-resume" data-n="${n}">${tr('resume')}</button>
          <button class="small" data-act="slot-pick" data-n="${n}">${tr('newHere')}</button>
          <button class="icon-btn" data-act="slot-delete" data-n="${n}" title="${tr('slotDelete')}" aria-label="${tr('slotDelete')}">🗑️</button>
        </div>
      </div>`;
    }).join('');
    root.innerHTML = `
      <div class="setup">
        <header class="setup-top">
          <div><h1>💰 ${tr('title')}</h1><p>${tr('tagline')}</p></div>
          ${langSeg()}
        </header>
        <h2>${tr('slotsTitle')}</h2>
        <div class="slots">${slotCards}</div>
        <p class="slot-note">${chosen.sv ? tr('slotOverwrite', st.slot) : tr('slotTarget', st.slot)}</p>
        <h2>${tr('players')} <small>${st.players.length} / 4</small></h2>
        <div class="setup-players">${rows}</div>
        <button class="ghost" data-act="setup-add" ${st.players.length >= 4 ? 'disabled' : ''}>${tr('addPlayer')}</button>
        <h2>${tr('mapLabel')}</h2>
        <div class="map-pick">${Object.values(D.MAPS).map((m) => `<button class="map-card ${st.map === m.id ? 'on' : ''}" data-act="setup-map" data-map="${m.id}">
          <b>${esc(t(m.name))}</b><span>${esc(t(m.desc))}</span></button>`).join('')}</div>
        <h2>${tr('length')}</h2>
        <div class="seg length-seg">${lengths.map((n) => `<button class="${st.maxRounds === n ? 'on' : ''}" data-act="setup-length" data-n="${n}">${n ? tr('rounds', n) : tr('untilOne')}</button>`).join('')}</div>
        <button class="primary big" data-act="setup-start">${tr('start')}</button>
      </div>`;
  }

  function startGame() {
    const st = app.setup;
    if (readSlot(st.slot) && !confirm(tr('overwriteQ', st.slot))) return;
    app.s = E.createGame({ players: st.players.map((p) => ({ char: p.char, name: '', isBot: p.isBot, level: p.level })), maxRounds: st.maxRounds, map: st.map });
    app.slot = st.slot;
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
    const tl = M().tiles[i];
    const [c, r] = tl.at;
    const L = s.land[i];
    const classes = ['tile', `t-${tl.type}`];
    let style = `grid-column:${c + 1};grid-row:${r + 1};`;
    let band = '';
    let sub = '';
    if (tl.type === 'big') {
      if (L.owner !== null) {
        classes.push('owned');
        style += `--oc:${charOf(L.owner).color};`;
        sub = `<span class="sub toll">${money(E.toll(s, i))}</span>`;
      } else {
        sub = `<span class="sub">${money(E.price(s, i))}</span>`;
      }
    } else if (tl.type === 'land') {
      style += `--dc:${M().districts[tl.d].color};`;
      band = `<div class="band"><span class="icon">${tl.icon}</span>${L.level ? `<span class="lvl">${D.LEVELS[L.level].icon}</span>` : ''}</div>`;
      if (L.owner !== null) {
        classes.push('owned');
        style += `--oc:${charOf(L.owner).color};`;
        sub = `<span class="sub toll">${money(E.toll(s, i))}</span>`;
      } else {
        sub = `<span class="sub">${money(E.price(s, i))}</span>`;
      }
    }
    if (app.target && app.target.kind === 'tile' && app.target.options.includes(i)) classes.push('target');
    if (forkChoice() && s.pending.options.includes(i)) classes.push('target');
    const fork = M().next[i].length > 1 ? `<span class="fork-mark" title="${esc(tr('forkTitle'))}">🔀</span>` : '';
    if (s.lastLanded === i) classes.push('landed');
    const tokens = s.players
      .map((p, k) => (p.bankrupt || p.pos !== i ? '' : `<span class="token ${app.anim && app.anim.hop === k ? 'hop' : ''} ${p.frozen ? 'frozen' : ''}" style="--pc:${charOf(k).color}" title="${esc(pname(k))}">${charOf(k).icon}${p.spirit ? `<span class="tsp">${D.SPIRITS[p.spirit.id].icon}</span>` : ''}${s.bomb && s.bomb.holder === k ? '<span class="tbomb">⏰</span>' : ''}</span>`))
      .join('');
    const waiting = s.spirits.find((x) => x.pos === i);
    const spiritOn = waiting ? `<span class="spirit-on ${D.SPIRITS[waiting.id].good ? 'good' : 'bad'}" title="${esc(t(D.SPIRITS[waiting.id].name))}">${D.SPIRITS[waiting.id].icon}</span>` : '';
    const block = s.blocks[i] ? `<span class="blk" title="${esc(itemName(s.blocks[i]))}">${D.ITEMS[s.blocks[i]].icon}</span>` : '';
    const ownerBadge = L && L.owner !== null ? `<span class="obadge" style="--pc:${charOf(L.owner).color}">${charOf(L.owner).icon}</span>` : '';
    return `
      <div class="${classes.join(' ')}" style="${style}" data-act="tile" data-i="${i}" title="${esc(tileName(i))}">
        ${band}
        <div class="tbody">
          ${tl.type === 'land' ? '' : `<span class="icon">${tl.type === 'big' && L.level ? D.FACILITIES[L.facility].icon : tl.icon}</span>`}
          <span class="name">${esc(tileName(i))}</span>
          ${sub}
        </div>
        ${ownerBadge}${block}${fork}${spiritOn}
        ${tokens ? `<div class="tokens">${tokens}</div>` : ''}
      </div>`;
  }

  /** The grass cell beside a big lot, where its facility stands. */
  function bigAreaHTML(i) {
    const s = app.s;
    const tl = M().tiles[i];
    const L = s.land[i];
    const [c, r] = tl.area;
    const icon = L.level ? D.FACILITIES[L.facility].icon : L.owner !== null ? '🏗️' : '🪧';
    const label = L.level ? t(D.FACILITIES[L.facility].name) : L.owner !== null ? tr('noFacility') : tr('forSale');
    return `<div class="big-area ${L.owner !== null ? 'owned' : ''}" style="grid-column:${c + 1};grid-row:${r + 1};${L.owner !== null ? `--oc:${charOf(L.owner).color}` : ''}" data-act="tile" data-i="${i}" title="${esc(tileName(i))}">
      <span class="big-icon-sm">${icon}</span><span class="big-label">${esc(label)}</span></div>`;
  }

  const CARD_FACE = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
  const cardHTML = (v) => `<span class="pcard">${CARD_FACE[v] || v}</span>`;

  function arcadeHTML() {
    const s = app.s;
    const g = s.pending;
    const p = s.players[s.current];
    const leave = `<button class="ghost" data-act="arcade-done">${tr('leave')} <kbd class="hk">E</kbd></button>`;
    if (!g.game) {
      return `<p class="label">${tr('arcadeTitle', money(D.STAKE))}</p>
        <div class="games">
          <button class="game-btn" data-act="arcade-play" data-game="slots" data-num="1" ${p.cash < D.STAKE ? 'disabled' : ''}><b>${tr('slotsName')} <kbd class="hk">1</kbd></b><span>${tr('slotsDesc')}</span></button>
          <button class="game-btn" data-act="arcade-play" data-game="hilo" data-num="2" ${p.cash < D.STAKE ? 'disabled' : ''}><b>${tr('hiloName')} <kbd class="hk">2</kbd></b><span>${tr('hiloDesc')}</span></button>
        </div>${leave}`;
    }
    if (g.game === 'slots') {
      return `<p class="label">${tr('slotsName')}</p>
        <div class="reels">${g.reels.map((r) => `<span class="reel">${r}</span>`).join('')}</div>
        <p class="question">${g.win ? tr('slotWinText', `<b class="money">${money(g.win)}</b>`) : tr('slotLoseText')}</p>${leave}`;
    }
    const tie = g.cards.length > 1 && g.cards[g.cards.length - 1] === g.cards[g.cards.length - 2];
    const status = g.over ? `<p class="question">${g.result === 'won' ? tr('hiloWon', `<b class="money">${money(g.pot)}</b>`) : tr('hiloLost')}</p>`
      : `<p>${tr('hiloPot', `<b class="money">${money(g.pot)}</b>`, g.round, D.HILO_ROUNDS)}</p>${tie ? `<p class="hint">${tr('hiloTie')}</p>` : ''}`;
    const buttons = g.over ? leave : `<div class="row">
        <button class="primary" data-act="hilo" data-higher="1" data-num="1">${tr('higher')} <kbd class="hk">1</kbd></button>
        <button class="primary" data-act="hilo" data-higher="0" data-num="2">${tr('lower')} <kbd class="hk">2</kbd></button>
        <button data-act="hilo-cash">${tr('cashOut')} <kbd class="hk">C</kbd></button></div>`;
    return `<p class="label">${tr('hiloName')}</p>
      <div class="pcards">${g.cards.slice(-5).map(cardHTML).join('')}</div>${status}${buttons}`;
  }

  /** Rough toll for each facility on a big lot (for choosing one). */
  function facilityEstimate(kind, owner) {
    if (kind === 'resort') return D.RESORT_RATE * 7;
    if (kind === 'mall') return D.MALL_RATE * (E.ownedBy(app.s, owner).length);
    return D.GAS_TOLL;
  }
  const facilityRate = (kind) => money(kind === 'resort' ? D.RESORT_RATE : kind === 'mall' ? D.MALL_RATE : D.GAS_TOLL);

  function diceHTML(d) {
    if (!d || !d.length) return `<div class="dice idle">${'<div class="die"></div>'.repeat(E.diceCount(app.s, app.s.current))}</div>`;
    return `<div class="dice">${d.map(dieHTML).join('')}</div>`;
  }

  /** Is the human whose turn it is standing at a fork, choosing a road? */
  function forkChoice() {
    const s = app.s;
    return s && s.phase === 'fork' && !app.anim && !s.players[s.current].isBot;
  }

  /** An arrow pointing from tile a to tile b on the grid. */
  function arrow(a, b) {
    const [x1, y1] = M().tiles[a].at;
    const [x2, y2] = M().tiles[b].at;
    if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) return x2 > x1 ? '➡️' : '⬅️';
    return y2 > y1 ? '⬇️' : '⬆️';
  }

  function vehicleSeg(idx) {
    const p = app.s.players[idx];
    return `<div class="vehicle-row"><span class="label">${tr('vehicleLabel')} <kbd class="hk">V</kbd></span>
      <div class="seg vehicle-seg">${p.garage.map((v) => `<button class="${p.vehicle === v ? 'on' : ''}" data-act="vehicle" data-v="${v}" title="${esc(t(D.VEHICLES[v].name))}">${D.VEHICLES[v].icon} ${tr('diceN', D.VEHICLES[v].dice)}</button>`).join('')}</div></div>`;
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
      const [lo, hi] = E.remoteRange(app.s, app.s.current);
      body = `<p>${tr('chooseValue')}</p><div class="row wrap">${Array.from({ length: hi - lo + 1 }, (_, k) => k + lo).map((v) => `<button class="num" data-act="target-value" data-v="${v}">${v}</button>`).join('')}</div>`;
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
    const deck = { chance: D.CHANCE, news: D.NEWS, mystery: D.MYSTERY }[lc.kind];
    const card = deck.find((c) => c.id === lc.id);
    const head = { chance: `❓ ${tr('chanceCard')}`, news: `📰 ${tr('newsCard')}`, mystery: `🏚️ ${tr('mysteryCard')}` }[lc.kind];
    const key = `${lc.turn}:${lc.kind}:${lc.id}`;
    const fresh = app.cardSeen !== key; // flip the card over only the first time it is shown
    app.cardSeen = key;
    return `<div class="game-card ${lc.kind} ${fresh ? 'fresh' : ''}">
      <div class="game-card-head">${head}</div>
      <div class="game-card-body">${richText(t(card.text), lc.d, lc.st)}</div>
    </div>`;
  }

  function moneyButtons() {
    const s = app.s;
    return `<div class="row money-row">
      <button class="ghost" data-act="market">${tr('marketBtn')} <kbd class="hk">M</kbd></button>
      <button class="ghost" data-act="bank" ${s.bankAccess ? '' : `disabled title="${esc(tr('bankClosed'))}"`}>${tr('bankBtn')} <kbd class="hk">B</kbd></button>
    </div>`;
  }

  function centerHTML() {
    const s = app.s;
    const parts = [`<div class="brand-line">💰 ${tr('title')}</div>`];
    if (s.phase === 'gameOver') {
      parts.push(`<div class="winner">🏆 ${tr('winnerIs', ptag(s.winner))}</div>
        <p>${tr('finalWorth', money(E.netWorth(s, s.winner)), Math.min(s.round, s.maxRounds || s.round))}</p>
        <div class="row wrap"><button data-act="stats">${tr('statsBtn')} <kbd class="hk">T</kbd></button>
        <button class="primary big" data-act="newGame">${tr('playAgain')}</button></div>`);
      return parts.join('');
    }
    const idx = s.current;
    const p = s.players[idx];
    const human = !p.isBot;
    parts.push(`<div class="turn-line">${ptag(idx)}<span class="date">📅 ${dateText(s.round)}</span><span class="muted">${s.maxRounds ? tr('roundOf', s.round, s.maxRounds) : tr('round', s.round)}</span></div>`);
    // The dice aren't needed on screens that are about choosing (facility, lab, arcade, jail).
    const choosing = ['lab', 'arcade', 'jail'].includes(s.phase) || (s.phase === 'decide' && s.pending.type === 'facility');
    if (!choosing || app.anim) parts.push(diceHTML(s.dice));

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
        if (p.stay) notes.push(tr('stayReady'));
        if (p.dir < 0) notes.push(tr('reversedNote'));
        if (s.bomb && s.bomb.holder === idx) notes.push(tr('bombNote', s.bomb.turns));
        panel = `${notes.map((n) => `<p class="note">${n}</p>`).join('')}
          <button class="primary big" data-act="roll">${tr('roll')} <kbd class="hk">R</kbd></button>
          ${p.garage.length > 1 ? vehicleSeg(idx) : ''}
          ${moneyButtons()}
          ${handHTML(idx)}`;
        break;
      }
      case 'decide': {
        const { type, tile: i } = s.pending;
        if (type === 'facility') {
          const cost = E.upgradeCostFor(s, idx, i);
          panel = `<p class="question">${tr('facilityQ', `<b>${esc(tileName(i))}</b>`, `<b class="money">${cost ? money(cost) : tr('freeCost')}</b>`)}</p>
            <div class="games">${Object.entries(D.FACILITIES).map(([kind, f], k) => `
              <button class="game-btn" data-act="facility" data-kind="${kind}" data-num="${k + 1}"><b>${f.icon} ${esc(t(f.name))} <kbd class="hk">${k + 1}</kbd></b>
              <span>${tr(`facShort.${kind}`, facilityRate(kind))} · ${tr('tollAbout', money(facilityEstimate(kind, idx)))}</span></button>`).join('')}</div>
            <button data-act="no">${tr('skip')} <kbd class="hk">N</kbd></button>`;
          break;
        }
        if (type === 'car') {
          panel = `<p class="question">${tr('carQ', `<b>${vehicleName('car')}</b>`, `<b class="money">${money(D.VEHICLES.car.price)}</b>`)}</p>`;
        } else if (type === 'buy') {
          panel = `<p class="question">${tr('buyQ', `<b>${M().tiles[i].icon} ${esc(tileName(i))}</b>`, `<b class="money">${money(E.price(s, i))}</b>`)}</p>`;
        } else {
          const lv = s.land[i].level + 1;
          const after = Math.round(E.price(s, i) * D.TOLL[lv] * (E.toll(s, i) / (E.price(s, i) * D.TOLL[lv - 1])) / 10) * 10;
          const cost = E.upgradeCostFor(s, idx, i);
          panel = `<p class="question">${tr('upgradeQ', `<b>${D.LEVELS[lv].icon} ${esc(t(D.LEVELS[lv].name))}</b>`, `<b>${esc(tileName(i))}</b>`, `<b class="money">${cost ? money(cost) : tr('freeCost')}</b>`)}</p>
            <p class="hint">${tr('tollNow', money(E.toll(s, i)), money(after))}</p>`;
        }
        panel += `<div class="row">
          <button class="primary" data-act="yes">${type === 'upgrade' ? tr('build') : tr('buy')} <kbd class="hk">Y</kbd></button>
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
      case 'jail':
        panel = `<p class="question">${tr('jailTitle', p.jail)}</p><p class="hint">${tr('jailHint')}</p>
          <div class="row">
            <button class="primary" data-act="bail" ${p.cash < D.BAIL ? 'disabled' : ''}>${tr('bailBtn', money(D.BAIL))} <kbd class="hk">Y</kbd></button>
            <button data-act="wait">${tr('waitBtn')} <kbd class="hk">N</kbd></button>
          </div>`;
        break;
      case 'lab':
        panel = `<p class="label">${tr('labTitle')}</p>
          <div class="games">${s.pending.offer.map((id, k) => `<button class="game-btn" data-act="lab-pick" data-item="${id}" data-num="${k + 1}">
            <b>${D.ITEMS[id].icon} ${esc(itemName(id))} <kbd class="hk">${k + 1}</kbd></b><span>${esc(t(D.ITEMS[id].desc))}</span></button>`).join('')}</div>
          <button class="ghost" data-act="lab-done">${tr('skip')} <kbd class="hk">E</kbd></button>`;
        break;
      case 'arcade':
        panel = arcadeHTML();
        break;
      case 'fork': {
        const { left, options } = s.pending;
        panel = `<p class="question">${tr('forkQ', left)}</p>
          <div class="road-pick">${options.map((o, k) => `<button class="primary road-btn" data-act="road" data-i="${o}">${arrow(p.pos, o)} ${esc(tileName(o))} <kbd class="hk">${k + 1}</kbd></button>`).join('')}</div>
          <p class="hint">${tr('forkHint')}</p>`;
        break;
      }
      case 'postMove':
        panel = `<button class="primary big" data-act="endTurn">${tr('endTurn')} <kbd class="hk">E</kbd></button>${moneyButtons()}`;
        break;
      case 'lottery': {
        panel = `<p class="label">${tr('lotteryTitle', money(s.lotteryPot + D.LOTTERY_SEED))}</p>
          <p class="hint">${tr('lotteryPick', D.TICKETS_PER_MONTH - p.tickets.length, money(D.TICKET_PRICE))}</p>
          <div class="lotto">${Array.from({ length: D.LOTTERY_NUMBERS }, (_, k) => k + 1).map((n) => `<button class="ball ${p.tickets.includes(n) ? 'mine' : ''}" data-act="ticket" data-n="${n}" ${p.tickets.includes(n) || p.cash < D.TICKET_PRICE ? 'disabled' : ''}>${n}</button>`).join('')}</div>
          <p>${tr('yourTickets', p.tickets.length ? p.tickets.join(', ') : tr('none'))}</p>
          <button class="primary" data-act="lottery-done">${tr('done')} <kbd class="hk">E</kbd></button>`;
        break;
      }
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
      if (p.dir < 0) status.push(`<span title="${esc(tr('reversed'))}">↩️</span>`);
      if (p.frozen) status.push(tr('frozenShort', p.frozen));
      if (p.jail) status.push(tr('jailShort', p.jail));
      if (s.bomb && s.bomb.holder === idx) status.push(tr('bombShort', s.bomb.turns));
      const allies = s.alliances.filter((x) => x.a === idx || x.b === idx);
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
            ${p.isBot ? `<span class="tag" title="${tr('difficulty')}">${tr('BOT')} · ${tr(`botLevel.${p.level || 'normal'}`)}</span>` : ''}
            <span title="${esc(t(D.VEHICLES[p.vehicle].name))}">${D.VEHICLES[p.vehicle].icon}</span>
            <span title="${tr('points')}">⭐ ${p.points}</span>
            <span title="${tr('cards')}">🃏 ${p.items.length}</span>
            <span title="${esc(tr('netNote'))}">${tr('worth', money(E.netWorth(s, idx)))}</span>
            ${p.deposit ? `<span title="${tr('savings')}">🏦 ${money(p.deposit)}</span>` : ''}
            ${E.stockValue(s, idx) ? `<span title="${tr('marketBtn')}">📈 ${money(E.stockValue(s, idx))}</span>` : ''}
            ${p.loan ? `<span class="status" title="${tr('loan')}">💳 ${money(p.loan)}</span>` : ''}
            ${p.tickets.length ? `<span>🎟️ ${p.tickets.join(',')}</span>` : ''}
            ${status.length ? `<span class="status">${status.join(' ')}</span>` : ''}
            ${allies.map((x) => `<span class="ally">${tr('allyNote', esc(pname(x.a === idx ? x.b : x.a)), x.days)}</span>`).join('')}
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
    const m = M();
    const tiles = m.tiles.map((_, i) => tileHTML(i)).join('');
    const areas = m.tiles.map((tl, i) => (tl.type === 'big' ? bigAreaHTML(i) : '')).join('');
    const deco = m.deco.map(([c, r, icon]) => `<div class="deco" style="grid-column:${c + 1};grid-row:${r + 1}">${icon}</div>`).join('');
    const logItems = s.log.slice(-100).reverse().map((l) => `<li>${fmtLog(l)}</li>`).join('');
    const otherLang = Object.keys(I.LANGS).find((c) => c !== I.lang);
    root.innerHTML = `
      <div class="game ${(app.target && app.target.kind === 'tile') || forkChoice() ? 'targeting' : ''}" style="--cols:${m.cols};--rows:${m.rows}">
        <main class="board-wrap">
          <div class="board ${app.anim ? 'animating' : ''}">
            ${deco}${areas}${tiles}
            <section class="center" style="grid-column:${m.center[0]}/${m.center[1]};grid-row:${m.center[2]}/${m.center[3]}">${centerHTML()}</section>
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
          <button class="ticker" data-act="market" title="${tr('marketTitle')}">${Object.keys(D.STOCKS).map((id) => {
            const h = s.market[id].history;
            const prev = h.length > 1 ? h[h.length - 2] : h[0];
            const up = s.market[id].price >= prev;
            return `<span class="tick ${up ? 'up' : 'down'}">${D.STOCKS[id].icon} ${s.market[id].price.toFixed(2)} ${up ? '▲' : '▼'}</span>`;
          }).join('')}</button>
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
    else if (m.type === 'bank') body = bankModal();
    else if (m.type === 'market') body = marketModal();
    else if (m.type === 'stats') body = statsModal();
    modalRoot.innerHTML = `<div class="backdrop" data-act="backdrop"><div class="modal ${m.type}-modal" role="dialog">${body}</div></div>`;
  }

  function tileModal(i) {
    const s = app.s;
    const tl = M().tiles[i];
    const foot = `<div class="modal-foot"><button data-act="close">${tr('close')}</button></div>`;
    const waiting = s.spirits.find((x) => x.pos === i);
    const spiritNote = waiting ? `<p class="note">${tr('spiritHere', spiritName(waiting.id), D.SPIRIT_DAYS)}<br><span class="hint">${esc(t(D.SPIRITS[waiting.id].desc))}</span></p>` : '';
    const forkNote = M().next[i].length > 1 ? `<p class="note">🔀 ${tr('forkTitle')}: ${M().next[i].map((o) => esc(tileName(o))).join(' / ')}</p>` : '';
    const block = spiritNote + forkNote + (s.blocks[i] ? `<p class="note">${tr('blockHere', `${D.ITEMS[s.blocks[i]].icon} ${esc(itemName(s.blocks[i]))}`)}</p>` : '');
    if (tl.type === 'big') {
      const L = s.land[i];
      const fac = L.level ? D.FACILITIES[L.facility] : null;
      return `<div class="tile-head"><span class="big-icon">${fac ? fac.icon : '🏗️'}</span><h3>${esc(tileName(i))}</h3></div>
        <div class="modal-body">
          <table class="facts">
            <tr><td>${tr('price')}</td><td>${money(E.price(s, i))}</td></tr>
            <tr><td>${tr('facilityCost')}</td><td>${money(D.FACILITY_COST)}</td></tr>
            <tr><td>${tr('owner')}</td><td>${L.owner === null ? tr('nobody') : ptag(L.owner)}</td></tr>
            <tr><td>${tr('facilityLabel')}</td><td>${fac ? `${fac.icon} ${esc(t(fac.name))}` : tr('noFacility')}</td></tr>
            ${L.owner !== null ? `<tr><td>${tr('currentToll')}</td><td><b>${money(E.toll(s, i))}</b></td></tr>` : ''}
          </table>
          <ul class="rules">${Object.entries(D.FACILITIES).map(([kind, f]) => `<li>${f.icon} <b>${esc(t(f.name))}</b>: ${esc(t(f.desc).replace('{0}', facilityRate(kind)))}</li>`).join('')}</ul>
          <p class="hint">${tr('bigNote', money(D.BIG_EMPTY_TOLL))}</p>${block}
        </div>${foot}`;
    }
    if (tl.type !== 'land') {
      const arg = { start: money(D.SALARY), points: D.POINTS_TILE, garage: money(D.VEHICLES.car.price), police: D.JAIL_TURNS }[tl.type];
      const help = tr(`tileHelp.${tl.type}`, arg === undefined ? D.HOSPITAL_TURNS : arg);
      return `<div class="tile-head"><span class="big-icon">${tl.icon}</span><h3>${esc(tileName(i))}</h3></div>
        <div class="modal-body"><p>${help}</p>${block}</div>${foot}`;
    }
    const L = s.land[i];
    const dist = M().districts[tl.d];
    const rows = D.LEVELS.map((lv, k) => `<tr class="${L.level === k ? 'cur' : ''}"><td>${lv.icon || '▫️'} ${esc(t(lv.name))}</td><td>${money(Math.round(E.price(s, i) * D.TOLL[k] / 10) * 10)}</td></tr>`).join('');
    return `<div class="tile-head land" style="--dc:${dist.color}"><span class="big-icon">${tl.icon}</span>
        <div><span class="kicker">${tr('district', esc(t(dist.name)))}</span><h3>${esc(tileName(i))}</h3></div></div>
      <div class="modal-body">
        <table class="facts">
          <tr><td>${tr('price')}</td><td>${money(E.price(s, i))}</td></tr>
          <tr><td>${tr('upgradeCost')}</td><td>${money(E.upgradeCost(s, i))}</td></tr>
          <tr><td>${tr('owner')}</td><td>${L.owner === null ? tr('nobody') : ptag(L.owner)}</td></tr>
          <tr><td>${tr('level')}</td><td>${D.LEVELS[L.level].icon} ${esc(t(D.LEVELS[L.level].name))}</td></tr>
          ${L.owner !== null ? `<tr><td>${tr('currentToll')}</td><td><b>${money(E.toll(s, i))}</b></td></tr>` : ''}
        </table>
        <p class="label">${tr('tollTable')}</p>
        <table class="facts">${rows}</table>
        <p class="hint">${tr('districtNote')}</p>${block}
      </div>${foot}`;
  }

  /** Can the human whose turn it is trade or bank right now? */
  function myMoneyTurn() {
    const s = app.s;
    if (!s || s.phase === 'gameOver' || app.anim) return null;
    const p = s.players[s.current];
    return !p.isBot && (s.phase === 'preRoll' || s.phase === 'postMove') ? s.current : null;
  }

  function bankModal() {
    const s = app.s;
    const idx = myMoneyTurn();
    const foot = `<div class="modal-foot"><button data-act="close">${tr('close')}</button></div>`;
    if (idx === null || !s.bankAccess) return `<div class="modal-title"><h3>${tr('bankTitle')}</h3></div><div class="modal-body"><p>${tr('bankClosed')}</p></div>${foot}`;
    const p = s.players[idx];
    const room = E.loanRoom(s, idx);
    const btns = (type, max) => [1000, 5000].map((n) => `<button data-act="bank-do" data-type="${type}" data-n="${n}" ${n > max ? 'disabled' : ''}>${money(n)}</button>`).join('')
      + `<button data-act="bank-do" data-type="${type}" data-n="${Math.floor(max)}" ${max < 1 ? 'disabled' : ''}>${tr('all')}</button>`;
    return `<div class="modal-title"><h3>${tr('bankTitle')}</h3></div>
      <div class="modal-body">
        <table class="facts">
          <tr><td>${tr('cash')}</td><td>${money(p.cash)}</td></tr>
          <tr><td>${tr('savings')}</td><td>${money(p.deposit)}</td></tr>
          <tr><td>${tr('loan')}</td><td class="${p.loan ? 'danger' : ''}">${money(p.loan)}</td></tr>
        </table>
        <p class="label">${tr('savings')}</p>
        <p class="hint">${tr('depositNote', Math.round(D.DEPOSIT_RATE * 100))}</p>
        <div class="bank-row"><b>${tr('depositAct')}</b>${btns('deposit', p.cash)}</div>
        <div class="bank-row"><b>${tr('withdrawAct')}</b>${btns('withdraw', p.deposit)}</div>
        <p class="label">${tr('loan')}</p>
        <p class="hint">${tr('loanNote', Math.round(D.LOAN_RATE * 100), money(room))}</p>
        <div class="bank-row"><b>${tr('borrowAct')}</b>${btns('borrow', room)}</div>
        <div class="bank-row"><b>${tr('repayAct')}</b>${btns('repay', Math.min(p.loan, p.cash))}</div>
      </div>${foot}`;
  }

  function sparkline(history) {
    const w = 90;
    const h = 26;
    const min = Math.min(...history);
    const max = Math.max(...history);
    const span = max - min || 1;
    const pts = history.map((v, k) => `${(k / Math.max(1, history.length - 1)) * w},${h - ((v - min) / span) * (h - 4) - 2}`).join(' ');
    const up = history[history.length - 1] >= history[0];
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? '#0b7a3e' : '#d63031'}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }

  function marketModal() {
    const s = app.s;
    const idx = myMoneyTurn();
    const viewer = idx === null ? null : s.players[idx];
    const rows = Object.keys(D.STOCKS).map((id) => {
      const m = s.market[id];
      const prev = m.history.length > 1 ? m.history[m.history.length - 2] : m.history[0];
      const pct = ((m.price - prev) / prev) * 100;
      const held = viewer ? viewer.stocks[id] || 0 : 0;
      const lot = m.price * D.LOT;
      const trade = viewer ? `<td class="trade">
          <button data-act="stock-do" data-type="buyStock" data-id="${id}" data-lots="1" ${viewer.cash < lot ? 'disabled' : ''}>${tr('buyLot', D.LOT)}</button>
          <button data-act="stock-do" data-type="sellStock" data-id="${id}" data-lots="1" ${held < D.LOT ? 'disabled' : ''}>${tr('sellLot', D.LOT)}</button>
          <button data-act="stock-do" data-type="sellStock" data-id="${id}" data-lots="${held / D.LOT}" ${!held ? 'disabled' : ''}>${tr('sellAll')}</button>
        </td>` : '';
      return `<tr>
        <td class="co">${stockName(id)}</td>
        <td>${sparkline(m.history)}</td>
        <td class="num">${money(m.price.toFixed(2))}</td>
        <td class="num ${pct >= 0 ? 'up' : 'down'}">${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(1)}%</td>
        ${viewer ? `<td class="num">${held ? `${tr('sharesN', held)}<br><span class="hint">${money(Math.round(held * m.price))}</span>` : '—'}</td>` : ''}
        ${trade}
      </tr>`;
    }).join('');
    return `<div class="modal-title"><h3>${tr('marketTitle')}${viewer ? ` · ${tr('cash')} ${money(viewer.cash)}` : ''}</h3></div>
      <div class="modal-body">
        <table class="market">
          <tr><th>${tr('company')}</th><th></th><th>${tr('priceCol')}</th><th>${tr('today')}</th>${viewer ? `<th>${tr('owned')}</th><th></th>` : ''}</tr>
          ${rows}
        </table>
        <p class="hint">${tr('marketNote', D.LOT, Math.round(D.DIVIDEND * 100))}</p>
        ${viewer ? '' : `<p class="hint">${tr('viewOnly')}</p>`}
        ${s.lastDraw ? `<p class="hint">🎟️ ${tr('lastDraw', s.lastDraw.number)} · ${tr('lotteryTitle', money(s.lotteryPot + D.LOTTERY_SEED))}</p>` : ''}
      </div>
      <div class="modal-foot"><button data-act="close">${tr('close')}</button></div>`;
  }

  function menuModal() {
    return `<div class="modal-title"><h3>${tr('menuTitle')}</h3></div>
      <div class="modal-body">
        <p class="hint">${app.slot ? tr('savedIn', app.slot) : ''}</p>
        <p class="label">${tr('language')}</p>${langSeg()}
        ${app.s && app.s.phase !== 'gameOver' ? `<p class="label">${tr('slotsTitle')}</p>
        <p class="hint">${tr('copyNote')}</p>
        <div class="row wrap">${SLOTS.filter((n) => n !== app.slot).map((n) => `<button data-act="slot-copy" data-n="${n}">${tr('copyTo', n)}</button>`).join('')}</div>` : ''}
        <div class="row wrap" style="margin-top:14px"><button data-act="help">${tr('howTo')}</button><button data-act="newGame">${tr('quit')}</button></div>
        <p class="hint">${tr('quitNote')}</p>
      </div>
      <div class="modal-foot"><button data-act="close">${tr('close')}</button></div>`;
  }

  /** Compact money for chart labels: $45k, $1.2M. */
  function moneyShort(n) {
    const sign = I.lang === 'zh' ? '¥' : '$';
    if (Math.abs(n) >= 1e6) return `${sign}${(n / 1e6).toFixed(1)}M`;
    if (Math.abs(n) >= 1e3) return `${sign}${Math.round(n / 1e3)}k`;
    return `${sign}${Math.round(n)}`;
  }

  /** Everyone's net worth through the game, one line per player. */
  function worthChart(s) {
    const h = s.history;
    if (h.length < 2) return '';
    const W = 560;
    const H = 190;
    const L = 46;
    const B = 22;
    // Fit the scale to the values (from a round number below the lowest), so the lines don't bunch up.
    const hi = Math.max(1, ...h.flat());
    const lo = Math.max(0, Math.floor((Math.min(...h.flat()) - (hi - Math.min(...h.flat())) * 0.1) / 1000) * 1000);
    const top = Math.max(hi, lo + 1);
    const x = (k) => L + (k / (h.length - 1)) * (W - L - 8);
    const y = (v) => 8 + (1 - (v - lo) / (top - lo)) * (H - B - 8);
    const grid = [0, 0.5, 1].map((f) => lo + (top - lo) * f).map((v) => `<line x1="${L}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" class="grid"/>
      <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${moneyShort(v)}</text>`).join('');
    // The last point is the final tally when the game ended.
    const days = `<text x="${L}" y="${H - 6}">${tr('slotDay', 1)}</text><text x="${W - 8}" y="${H - 6}" text-anchor="end">${tr('chartEnd')}</text>`;
    const lines = s.players.map((_, i) => `<polyline points="${h.map((row, k) => `${x(k).toFixed(1)},${y(row[i]).toFixed(1)}`).join(' ')}"
      fill="none" stroke="${charOf(i).color}" stroke-width="${i === s.winner ? 3.5 : 2}" stroke-linejoin="round" stroke-linecap="round"><title>${esc(pname(i))}</title></polyline>`).join('');
    return `<svg class="worth-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tr('worthChart'))}">${grid}${days}${lines}</svg>`;
  }

  function statsModal() {
    const s = app.s;
    const st = s.stats;
    const ids = s.players.map((_, i) => i);
    const order = ids.slice().sort((a, b) => (b === s.winner) - (a === s.winner) || E.netWorth(s, b) - E.netWorth(s, a));
    const rows = order.map((i, rank) => `<tr class="${i === s.winner ? 'win' : ''}">
        <td>${i === s.winner ? '🏆' : rank + 1}</td>
        <td>${ptag(i)}</td>
        <td class="num">${s.players[i].bankrupt ? `<span class="danger">${tr('bankruptShort')}</span>` : money(E.netWorth(s, i))}</td>
        <td class="num">${money(st[i].peak)}</td>
        <td class="num">${E.ownedBy(s, i).length}</td>
        <td class="num">${st[i].built}</td>
        <td class="num">${money(st[i].tollsPaid)}</td>
        <td class="num">${money(st[i].tollsEarned)}</td>
        <td class="num">${st[i].cards}</td>
      </tr>`).join('');
    const AWARDS = [
      ['tolls', 'tollsEarned', 'awardTolls', money],
      ['land', 'bought', 'awardLand', String],
      ['build', 'built', 'awardBuild', String],
      ['cards', 'cards', 'awardCards', String],
      ['peak', 'peak', 'awardPeak', money],
      ['paid', 'tollsPaid', 'awardPaid', money],
    ];
    const awards = AWARDS.map(([id, field, line, fmt]) => {
      const best = ids.reduce((a, b) => (st[b][field] > st[a][field] ? b : a));
      if (!(st[best][field] > 0)) return '';
      return `<li><b>${tr(`award.${id}`)}</b> ${ptag(best)} <span class="hint">${tr(line, fmt(st[best][field]))}</span></li>`;
    }).join('');
    const days = Math.min(s.round, s.maxRounds || s.round);
    return `<div class="modal-title"><h3>📊 ${tr('statsTitle')}</h3></div>
      <div class="modal-body">
        <p>🏆 ${tr('winnerIs', ptag(s.winner))} <span class="hint">${tr('statsDays', days)}</span></p>
        <div class="table-scroll"><table class="stats">
          <tr><th></th><th></th><th>${tr('statWorth')}</th><th>${tr('statPeak')}</th><th>${tr('statLots')}</th><th>${tr('statBuilt')}</th><th>${tr('statPaid')}</th><th>${tr('statEarned')}</th><th>${tr('statCards')}</th></tr>
          ${rows}
        </table></div>
        ${worthChart(s) ? `<p class="label">${tr('worthChart')}</p>${worthChart(s)}` : ''}
        ${awards ? `<p class="label">${tr('awardsTitle')}</p><ul class="awards">${awards}</ul>` : ''}
      </div>
      <div class="modal-foot"><button data-act="close">${tr('close')}</button><button class="primary" data-act="newGame">${tr('playAgain')}</button></div>`;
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
      st.players.push({ char: free, isBot: true, level: 'normal' });
      render();
    },
    'setup-remove': (el) => { app.setup.players.splice(+el.dataset.i, 1); render(); },
    'setup-length': (el) => { app.setup.maxRounds = +el.dataset.n; render(); },
    facility: (el) => act({ type: 'buildFacility', kind: el.dataset.kind }),
    bail: () => act({ type: 'bail' }),
    wait: () => act({ type: 'wait' }),
    'lab-pick': (el) => act({ type: 'labPick', item: el.dataset.item }),
    'lab-done': () => act({ type: 'labDone' }),
    'arcade-play': (el) => act({ type: 'arcadePlay', game: el.dataset.game }),
    hilo: (el) => act({ type: 'hiloGuess', higher: el.dataset.higher === '1' }),
    'hilo-cash': () => act({ type: 'hiloCash' }),
    'arcade-done': () => act({ type: 'arcadeDone' }),
    'setup-map': (el) => { app.setup.map = el.dataset.map; render(); },
    vehicle: (el) => act({ type: 'setVehicle', vehicle: el.dataset.v }),
    road: (el) => act({ type: 'chooseRoad', tile: +el.dataset.i }),
    'setup-start': startGame,
    'slot-pick': (el) => { app.setup.slot = +el.dataset.n; render(); },
    'slot-resume': (el) => {
      const sv = readSlot(+el.dataset.n);
      if (!sv) return;
      app.s = sv.s;
      app.slot = +el.dataset.n;
      app.view = 'game';
      app.modal = null;
      app.target = null;
      app.bubbles = {};
      render();
    },
    'slot-delete': (el) => {
      const n = +el.dataset.n;
      if (!confirm(tr('slotDeleteQ', n))) return;
      store.del(slotKey(n));
      render();
    },
    'slot-copy': (el) => { writeSlot(+el.dataset.n, app.s); toast(tr('copied', el.dataset.n)); },
    stats: () => { app.modal = { type: 'stats' }; renderModal(); },
    roll: () => act({ type: 'roll' }),
    yes: () => act({ type: 'decide', yes: true }),
    no: () => act({ type: 'decide', yes: false }),
    endTurn: () => act({ type: 'endTurn' }),
    'shop-buy': (el) => act({ type: 'shopBuy', item: el.dataset.item }),
    'shop-done': () => act({ type: 'shopDone' }),
    ticket: (el) => act({ type: 'lotteryBuy', number: +el.dataset.n }),
    'lottery-done': () => act({ type: 'lotteryDone' }),
    bank: () => { app.modal = { type: 'bank' }; renderModal(); },
    market: () => { app.modal = { type: 'market' }; renderModal(); },
    'bank-do': (el) => act({ type: el.dataset.type, amount: +el.dataset.n }),
    'stock-do': (el) => act({ type: el.dataset.type, id: el.dataset.id, lots: +el.dataset.lots }),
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
      if (forkChoice()) {
        if (app.s.pending.options.includes(i)) act({ type: 'chooseRoad', tile: i });
        return;
      }
      app.modal = { type: 'tile', i };
      renderModal();
    },
    sound: () => { SFX.toggle(); render(); },
    help: () => { app.modal = { type: 'help' }; renderModal(); },
    menu: () => { app.modal = { type: 'menu' }; renderModal(); },
    newGame: () => { // back to the start screen; an unfinished game stays in its slot
      save();
      clearTimeout(app.botTimer);
      app.s = null;
      app.slot = null;
      app.setup.slot = null;
      app.view = 'setup';
      app.modal = null;
      app.target = null;
      render();
    },
    close: () => { app.modal = null; renderModal(); },
    backdrop: (el, e) => { if (e.target === el) { app.modal = null; renderModal(); } },
  };

  const ALWAYS = ['lang', 'sound', 'help', 'menu', 'close', 'backdrop', 'tile', 'market', 'slot-copy'];
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (app.anim && !ALWAYS.includes(el.dataset.act)) return;
    const fn = clicks[el.dataset.act];
    if (fn) fn(el, e);
  });

  const changes = {
    'setup-char': (el) => { app.setup.players[+el.dataset.i].char = el.value; render(); },
    'setup-level': (el) => { app.setup.players[+el.dataset.i].level = el.value; },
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
    else if (key === 't' && !app.modal) done = press('.center [data-act="stats"]');
    else if (!app.modal && !app.anim) {
      const onButton = e.target.matches && e.target.matches('button');
      if (key === 'r' || (key === ' ' && !onButton)) done = press('[data-act="roll"]');
      else if (key === 'y') done = press('[data-act="yes"]') || press('[data-act="bail"]');
      else if (key === 'n') done = press('[data-act="no"]') || press('[data-act="wait"]');
      else if (key === 'c') done = press('[data-act="hilo-cash"]');
      else if (key === 'e') done = press('[data-act="endTurn"]') || press('[data-act="shop-done"]') || press('[data-act="lottery-done"]') || press('[data-act="lab-done"]') || press('[data-act="arcade-done"]');
      else if (key === 'b') done = press('.center [data-act="bank"]');
      else if (key === 'm') done = press('.center [data-act="market"]') || press('.ticker');
      else if (key === 'v') {
        const btns = [...root.querySelectorAll('.vehicle-seg button')];
        const on = btns.findIndex((b) => b.classList.contains('on'));
        if (btns.length > 1) { btns[(on + 1) % btns.length].click(); done = true; }
      } else if (/^[1-9]$/.test(key)) done = press(`.center [data-num="${key}"]`) || press(`.road-pick .road-btn:nth-child(${key})`) || press(`.hand [data-k="${+key - 1}"]`);
    }
    if (done) e.preventDefault();
  });

  render();
})();

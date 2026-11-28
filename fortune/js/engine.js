/*
 * Fortune Road — rules engine. A state machine over one JSON-serialisable
 * state. Every change goes through dispatch(state, action).
 *
 * Phases: preRoll → (moving) → decide | shop | postMove → next player.
 * Log lines are stored as { k: textKey, a: [args] } and translated when shown.
 * Each dispatch also records `events` (for sounds and speech bubbles) and
 * `moves` (paths for the token animation).
 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.FR.Data;
  const N = D.TILES.length;

  /* ---------- randomness (seeded, stored in the state) ---------- */

  function rand(s) {
    let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const die = (s) => 1 + Math.floor(rand(s) * 6);
  const pick = (s, list) => list[Math.floor(rand(s) * list.length)];
  const ITEM_IDS = Object.keys(D.ITEMS);
  const randomItem = (s) => pick(s, ITEM_IDS);

  /* ---------- helpers ---------- */

  const tile = (i) => D.TILES[i];
  const price = (i) => D.DISTRICTS[tile(i).d].price;
  const upgradeCost = (i) => Math.round(price(i) * D.UPGRADE_RATE);
  const districtTiles = {};
  D.TILES.forEach((t, i) => { if (t.type === 'land') (districtTiles[t.d] = districtTiles[t.d] || []).push(i); });
  const round10 = (n) => Math.round(n / 10) * 10;

  function landValue(s, i) {
    return price(i) + s.land[i].level * upgradeCost(i);
  }

  function toll(s, i) {
    const L = s.land[i];
    if (!L || L.owner === null) return 0;
    const same = districtTiles[tile(i).d].filter((q) => s.land[q].owner === L.owner).length;
    return round10(price(i) * D.TOLL[L.level] * (1 + D.DISTRICT_BONUS * (same - 1)));
  }

  const upgradeCostFor = (s, idx, i) => (s.players[idx].spirit && s.players[idx].spirit.id === 'fairy' ? 0 : upgradeCost(i));
  const ownedBy = (s, idx) => Object.keys(s.land).map(Number).filter((i) => s.land[i].owner === idx);
  const alive = (s) => s.players.filter((p) => !p.bankrupt).map((p) => p.id);

  function netWorth(s, idx) {
    const p = s.players[idx];
    if (p.bankrupt) return 0;
    return ownedBy(s, idx).reduce((sum, i) => sum + landValue(s, i), p.cash);
  }

  const distance = (from, to) => (to - from + N) % N;

  /** Tiles a roadblock or mine may go on: 1–8 ahead, not Start, not already blocked. */
  function blockTargets(s, idx) {
    const pos = s.players[idx].pos;
    const out = [];
    for (let k = 1; k <= D.BLOCK_RANGE; k++) {
      const i = (pos + k) % N;
      if (i !== 0 && !s.blocks[i]) out.push(i);
    }
    return out;
  }

  const demolishTargets = (s, idx) => Object.keys(s.land).map(Number)
    .filter((i) => s.land[i].owner !== null && s.land[i].owner !== idx && s.land[i].level > 0);

  function playerTargets(s, idx, item) {
    if (item === 'chime') return alive(s).filter((i) => s.players[i].spirit);
    if (item === 'swap') return alive(s).filter((i) => i !== idx && (s.players[i].spirit || s.players[idx].spirit));
    return alive(s).filter((i) => i !== idx && (item !== 'steal' || s.players[i].items.length > 0));
  }

  const spiritOf = (s, idx) => (s.players[idx].spirit ? s.players[idx].spirit.id : null);

  /** Calendar date for a day number (day 1 = 1 January). */
  function dateOf(day) {
    let d = ((day - 1) % 365) + 1;
    let m = 0;
    while (d > D.MONTHS[m]) { d -= D.MONTHS[m]; m += 1; }
    return { month: m + 1, day: d, year: Math.floor((day - 1) / 365) + 1 };
  }

  /** What a card may target right now (list of tiles / players), or null if it needs none. */
  function itemTargets(s, idx, item) {
    const kind = D.ITEMS[item].target;
    if (kind === 'tile') return item === 'demolish' ? demolishTargets(s, idx) : blockTargets(s, idx);
    if (kind === 'player') return playerTargets(s, idx, item);
    return null;
  }

  /* ---------- log / events ---------- */

  function log(s, k, ...a) {
    s.log.push({ k, a });
    if (s.log.length > 250) s.log.splice(0, s.log.length - 250);
  }
  const event = (s, type, data) => s.events.push({ type, ...data });

  /* ---------- creating a game ---------- */

  function createGame({ players, maxRounds = 0, seed }) {
    const s = {
      version: 1,
      seed: seed === undefined ? Date.now() >>> 0 : seed,
      rng: 0,
      players: players.map((p, i) => ({
        id: i, char: p.char, name: p.name, isBot: !!p.isBot,
        cash: D.START_CASH, points: D.START_POINTS, pos: 0, items: [],
        hospital: 0, turtle: 0, remote: null, bankrupt: false, spirit: null,
      })),
      land: {},
      blocks: {},
      spirits: [], // spirits waiting on the road: { id, pos }
      current: 0,
      round: 1,
      maxRounds,
      turnCount: 0,
      usedThisTurn: 0,
      phase: 'preRoll',
      pending: null,
      dice: null,
      lastCard: null,
      lastLanded: null,
      winner: null,
      log: [],
      events: [],
      moves: [],
    };
    s.rng = s.seed;
    D.TILES.forEach((t, i) => { if (t.type === 'land') s.land[i] = { owner: null, level: 0 }; });
    s.players.forEach((p) => p.items.push(randomItem(s)));
    spawnSpirit(s);
    spawnSpirit(s);
    log(s, 'gameStart');
    log(s, 'turnOf', { p: 0 });
    return s;
  }

  /* ---------- money ---------- */

  /** Sell the cheapest lots to the bank (at half their value) until `amount` is covered. */
  function liquidate(s, idx, amount) {
    const p = s.players[idx];
    while (p.cash < amount) {
      const lots = ownedBy(s, idx).sort((a, b) => landValue(s, a) - landValue(s, b));
      if (!lots.length) return;
      const i = lots[0];
      const got = round10(landValue(s, i) * D.SELL_RATE);
      p.cash += got;
      s.land[i] = { owner: null, level: 0 };
      log(s, 'sold', { p: idx }, { t: i }, { m: got });
      event(s, 'sell', { player: idx });
    }
  }

  /** `from` pays `amount` to `to` (null = bank). Returns false if `from` went bankrupt. */
  function pay(s, from, to, amount) {
    const p = s.players[from];
    if (amount <= 0 || p.bankrupt) return true;
    if (p.cash < amount) liquidate(s, from, amount);
    if (p.cash >= amount) {
      p.cash -= amount;
      if (to !== null) s.players[to].cash += amount;
      return true;
    }
    if (to !== null) s.players[to].cash += p.cash;
    p.cash = 0;
    goBankrupt(s, from);
    return false;
  }

  function goBankrupt(s, idx) {
    const p = s.players[idx];
    p.bankrupt = true;
    p.items = [];
    ownedBy(s, idx).forEach((i) => { s.land[i] = { owner: null, level: 0 }; });
    log(s, 'bankrupt', { p: idx });
    event(s, 'bankrupt', { player: idx });
    const left = alive(s);
    if (left.length === 1) finish(s, left[0], 'lastStanding');
  }

  function finish(s, winner, why) {
    s.phase = 'gameOver';
    s.winner = winner;
    s.pending = null;
    if (why === 'rounds') log(s, 'roundsOver');
    log(s, 'winner', { p: winner });
    event(s, 'win', { player: winner });
  }

  /* ---------- spirits ---------- */

  function spawnSpirit(s) {
    const free = D.TILES.map((_, i) => i).filter((i) => i !== 0 && i !== D.HOSPITAL && !s.spirits.some((x) => x.pos === i));
    if (!free.length) return;
    const id = pick(s, Object.keys(D.SPIRITS));
    const pos = pick(s, free);
    s.spirits.push({ id, pos });
    log(s, 'spiritAppears', { sp: id }, { t: pos });
  }

  function attachSpirit(s, idx, id) {
    const p = s.players[idx];
    if (p.spirit) log(s, 'spiritLeaves', { p: idx }, { sp: p.spirit.id });
    p.spirit = { id, days: D.SPIRIT_DAYS };
    log(s, 'spiritJoins', { p: idx }, { sp: id }, { n: D.SPIRIT_DAYS });
    event(s, 'spirit', { player: idx, good: D.SPIRITS[id].good });
  }

  /** A new day: spirits on players count down, a new month brings points, and a spirit may appear. */
  function newDay(s) {
    alive(s).forEach((i) => {
      const p = s.players[i];
      if (!p.spirit) return;
      p.spirit.days -= 1;
      if (p.spirit.days <= 0) {
        log(s, 'spiritLeaves', { p: i }, { sp: p.spirit.id });
        event(s, 'spiritGone', { player: i });
        p.spirit = null;
      }
    });
    const date = dateOf(s.round);
    if (date.day === 1) {
      alive(s).forEach((i) => { s.players[i].points += D.MONTH_POINTS; });
      log(s, 'newMonth', { mo: date.month }, { n: D.MONTH_POINTS });
      event(s, 'points', {});
    }
    if (s.spirits.length < D.SPIRITS_ON_BOARD && rand(s) < D.SPIRIT_SPAWN_CHANCE) spawnSpirit(s);
  }

  /* ---------- movement ---------- */

  function sendToHospital(s, idx) {
    const p = s.players[idx];
    s.moves.push({ player: idx, path: [D.HOSPITAL], kind: 'jump' });
    p.pos = D.HOSPITAL;
    p.hospital = D.HOSPITAL_TURNS;
    log(s, 'hospital', { p: idx }, { n: D.HOSPITAL_TURNS });
    event(s, 'hospital', { player: idx });
    if (idx === s.current && s.phase !== 'gameOver') s.phase = 'postMove';
  }

  /** Step `steps` tiles (negative = backwards). Returns false if the move ended in hospital. */
  function move(s, idx, steps) {
    const p = s.players[idx];
    const dir = steps > 0 ? 1 : -1;
    const path = [];
    for (let k = 0; k < Math.abs(steps); k++) {
      p.pos = (p.pos + dir + N) % N;
      path.push(p.pos);
      if (dir > 0 && p.pos === 0) {
        p.cash += D.SALARY;
        log(s, 'passStart', { p: idx }, { m: D.SALARY });
        event(s, 'salary', { player: idx });
      }
      const waiting = s.spirits.findIndex((x) => x.pos === p.pos);
      if (waiting >= 0) attachSpirit(s, idx, s.spirits.splice(waiting, 1)[0].id);
      const block = s.blocks[p.pos];
      if (block === 'mine' && spiritOf(s, idx) === 'owl') {
        delete s.blocks[p.pos];
        log(s, 'mineFizzle', { p: idx }, { t: p.pos });
        continue;
      }
      if (block === 'mine') {
        delete s.blocks[p.pos];
        s.moves.push({ player: idx, path, kind: 'walk' });
        log(s, 'mine', { p: idx }, { t: p.pos });
        event(s, 'mine', { player: idx });
        sendToHospital(s, idx);
        return false;
      }
      if (block === 'roadblock') {
        delete s.blocks[p.pos];
        log(s, 'block', { p: idx }, { t: p.pos });
        event(s, 'block', { player: idx });
        break;
      }
    }
    s.moves.push({ player: idx, path, kind: 'walk' });
    return true;
  }

  function giveItem(s, idx, item) {
    const p = s.players[idx];
    if (p.items.length >= D.HAND_LIMIT) {
      log(s, 'handFull', { p: idx });
      return;
    }
    const it = item || randomItem(s);
    p.items.push(it);
    log(s, 'getItem', { p: idx }, { i: it });
    event(s, 'getItem', { player: idx });
  }

  function payToll(s, idx, i) {
    const p = s.players[idx];
    const owner = s.land[i].owner;
    let amount = toll(s, i);
    if (spiritOf(s, owner) === 'luckycat') amount *= 2;
    if (spiritOf(s, idx) === 'raincloud') amount *= 2;
    if (s.players[owner].hospital > 0) {
      log(s, 'ownerAway', { p: owner }, { p: idx });
      return;
    }
    const pass = p.items.indexOf('freepass');
    if (pass >= 0) {
      p.items.splice(pass, 1);
      log(s, 'freePass', { p: idx });
      event(s, 'useItem', { player: idx });
      return;
    }
    log(s, 'toll', { p: idx }, { p: owner }, { m: amount });
    event(s, 'toll', { player: idx, owner, amount });
    pay(s, idx, owner, amount);
  }

  function land(s, idx) {
    const p = s.players[idx];
    const i = p.pos;
    const t = tile(i);
    s.lastLanded = i;
    log(s, 'landsOn', { p: idx }, { t: i });
    switch (t.type) {
      case 'land': {
        const L = s.land[i];
        if (L.owner === null) {
          if (p.cash >= price(i)) {
            s.phase = 'decide';
            s.pending = { type: 'buy', tile: i };
            return;
          }
          log(s, 'cantAfford', { p: idx }, { t: i });
        } else if (L.owner === idx) {
          if (L.level < D.MAX_LEVEL && p.cash >= upgradeCostFor(s, idx, i)) {
            s.phase = 'decide';
            s.pending = { type: 'upgrade', tile: i };
            return;
          }
        } else {
          payToll(s, idx, i);
        }
        break;
      }
      case 'item':
        giveItem(s, idx);
        break;
      case 'chance':
        applyChance(s, idx, pick(s, D.CHANCE));
        break;
      case 'news':
        applyNews(s, pick(s, D.NEWS));
        break;
      case 'points':
        p.points += D.POINTS_TILE;
        log(s, 'points', { p: idx }, { n: D.POINTS_TILE });
        event(s, 'points', { player: idx });
        break;
      case 'shop':
        s.phase = 'shop';
        return;
      case 'tax': {
        const amount = round10(p.cash * D.TAX_RATE);
        if (amount > 0) {
          log(s, 'tax', { p: idx }, { m: amount });
          event(s, 'pay', { player: idx });
          pay(s, idx, null, amount);
        }
        break;
      }
      default:
        break;
    }
    if (s.phase === 'moving') s.phase = 'postMove';
  }

  /* ---------- chance and news ---------- */

  function applyChance(s, idx, card) {
    const p = s.players[idx];
    const e = card.effect;
    s.lastCard = { kind: 'chance', id: card.id, turn: s.turnCount };
    log(s, 'chance', { p: idx }, { ch: card.id });
    event(s, 'card', { player: idx });
    const others = alive(s).filter((i) => i !== idx);
    switch (e.type) {
      case 'money':
        if (e.amount > 0) p.cash += e.amount;
        else pay(s, idx, null, -e.amount);
        break;
      case 'collectEach':
        others.forEach((o) => pay(s, o, idx, e.amount));
        break;
      case 'payEach':
        others.forEach((o) => { if (!p.bankrupt) pay(s, idx, o, e.amount); });
        break;
      case 'points':
        p.points += e.amount;
        break;
      case 'item':
        giveItem(s, idx);
        break;
      case 'hospital':
        sendToHospital(s, idx);
        break;
      case 'move':
        if (move(s, idx, e.steps)) land(s, idx);
        break;
      case 'percent':
        p.cash += Math.min(e.cap, round10(p.cash * e.pct));
        break;
      case 'buildingTax': {
        const levels = ownedBy(s, idx).reduce((n, i) => n + s.land[i].level, 0);
        if (levels) pay(s, idx, null, levels * e.perLevel);
        break;
      }
      default:
        break;
    }
  }

  function applyNews(s, item) {
    const e = item.effect;
    const ids = alive(s);
    let d = null;
    if (e.type === 'districtDown' || e.type === 'districtUp') d = pick(s, Object.keys(D.DISTRICTS));
    s.lastCard = { kind: 'news', id: item.id, d, turn: s.turnCount };
    log(s, 'news', { nw: item.id, d });
    event(s, 'card', {});
    switch (e.type) {
      case 'everyMoney':
        ids.forEach((i) => { s.players[i].cash += e.amount; });
        break;
      case 'everyPercent':
        ids.forEach((i) => pay(s, i, null, round10(s.players[i].cash * e.pct)));
        break;
      case 'everyPoints':
        ids.forEach((i) => { s.players[i].points += e.amount; });
        break;
      case 'districtDown':
        districtTiles[d].forEach((i) => { if (s.land[i].level > 0) s.land[i].level -= 1; });
        break;
      case 'districtUp':
        districtTiles[d].forEach((i) => { if (s.land[i].owner !== null && s.land[i].level < D.MAX_LEVEL) s.land[i].level += 1; });
        break;
      case 'robinHood': {
        const byCash = ids.slice().sort((a, b) => s.players[b].cash - s.players[a].cash);
        const rich = byCash[0];
        const poor = byCash[byCash.length - 1];
        if (rich !== poor) pay(s, rich, poor, Math.min(e.amount, s.players[rich].cash));
        break;
      }
      default:
        break;
    }
  }

  /* ---------- turns ---------- */

  function nextTurn(s) {
    s.pending = null;
    s.usedThisTurn = 0;
    s.turnCount += 1;
    let n = s.current;
    for (let guard = 0; guard < 100; guard++) {
      const prev = n;
      n = (n + 1) % s.players.length;
      if (n <= prev) {
        s.round += 1;
        if (s.maxRounds && s.round > s.maxRounds) {
          const ids = alive(s);
          const best = ids.reduce((a, b) => (netWorth(s, b) > netWorth(s, a) ? b : a), ids[0]);
          finish(s, best, 'rounds');
          return;
        }
        newDay(s);
      }
      const p = s.players[n];
      if (p.bankrupt) continue;
      if (p.hospital > 0) {
        p.hospital -= 1;
        if (p.hospital > 0) log(s, 'inHospital', { p: n }, { n: p.hospital });
        else log(s, 'lastHospital', { p: n });
        continue;
      }
      break;
    }
    s.current = n;
    s.phase = 'preRoll';
    log(s, 'turnOf', { p: n });
    event(s, 'turn', { player: n });
    if (spiritOf(s, n) === 'moth') {
      const bite = round10(s.players[n].cash * D.MOTH_RATE);
      if (bite > 0) {
        log(s, 'mothBites', { p: n }, { m: bite });
        pay(s, n, null, bite);
      }
    }
  }

  function doRoll(s) {
    const idx = s.current;
    const p = s.players[idx];
    let steps;
    if (p.turtle > 0) {
      p.turtle -= 1;
      steps = 1;
      s.dice = [1];
      log(s, 'turtleStep', { p: idx });
    } else if (p.remote) {
      steps = p.remote;
      const a = Math.min(6, steps - 1);
      s.dice = [a, steps - a];
      p.remote = null;
      log(s, 'remoteRoll', { p: idx }, { n: steps });
    } else if (spiritOf(s, idx) === 'snail') {
      s.dice = [die(s)];
      steps = s.dice[0];
      log(s, 'snailRoll', { p: idx }, { n: steps });
    } else {
      s.dice = [die(s), die(s)];
      steps = s.dice[0] + s.dice[1];
      log(s, 'rolls', { p: idx }, { n: steps });
    }
    s.phase = 'moving';
    if (move(s, idx, steps)) land(s, idx);
    if (s.phase === 'moving') s.phase = 'postMove';
  }

  /* ---------- items ---------- */

  function useItem(s, idx, a) {
    const p = s.players[idx];
    const id = p.items[a.index];
    if (!id) return 'No such card.';
    const def = D.ITEMS[id];
    if (def.target === 'passive') return 'This card works automatically.';
    const t = a.target || {};
    const targets = itemTargets(s, idx, id);
    if (def.target === 'value' && !(Number.isInteger(t.value) && t.value >= 2 && t.value <= 12)) return 'Choose a number from 2 to 12.';
    if (def.target === 'tile' && !targets.includes(t.tile)) return 'Choose one of the highlighted tiles.';
    if (def.target === 'player' && !targets.includes(t.player)) return 'Choose another player.';

    p.items.splice(a.index, 1);
    s.usedThisTurn += 1;
    event(s, 'useItem', { player: idx, item: id });
    // The Guardian Owl shields its player from other people's cards.
    const victim = def.target === 'player' ? t.player : id === 'demolish' ? s.land[t.tile].owner : null;
    if (victim !== null && victim !== idx && spiritOf(s, victim) === 'owl') {
      log(s, 'usedOn', { p: idx }, { i: id }, { p: victim });
      log(s, 'owlBlocks', { p: victim });
      return '';
    }
    switch (id) {
      case 'remote':
        p.remote = t.value;
        log(s, 'remoteSet', { p: idx }, { n: t.value });
        break;
      case 'roadblock':
      case 'mine':
        s.blocks[t.tile] = id;
        log(s, 'usedAt', { p: idx }, { i: id }, { t: t.tile });
        break;
      case 'steal': {
        const v = s.players[t.player];
        const got = v.items.splice(Math.floor(rand(s) * v.items.length), 1)[0];
        p.items.push(got);
        log(s, 'stole', { p: idx }, { i: got }, { p: t.player });
        break;
      }
      case 'audit': {
        const amount = round10(s.players[t.player].cash * D.AUDIT_RATE);
        log(s, 'usedOn', { p: idx }, { i: id }, { p: t.player });
        log(s, 'audited', { p: t.player }, { m: amount });
        pay(s, t.player, null, amount);
        break;
      }
      case 'share': {
        const ids = alive(s);
        const each = Math.floor(ids.reduce((sum, i) => sum + s.players[i].cash, 0) / ids.length);
        ids.forEach((i) => { s.players[i].cash = each; });
        log(s, 'used', { p: idx }, { i: id });
        log(s, 'shared', { m: each });
        break;
      }
      case 'demolish':
        s.land[t.tile].level -= 1;
        log(s, 'usedAt', { p: idx }, { i: id }, { t: t.tile });
        log(s, 'demolished', { t: t.tile });
        break;
      case 'chime': {
        const v = s.players[t.player];
        log(s, 'usedOn', { p: idx }, { i: id }, { p: t.player });
        log(s, 'chimeAway', { p: t.player }, { sp: v.spirit.id });
        event(s, 'spiritGone', { player: t.player });
        v.spirit = null;
        break;
      }
      case 'swap': {
        const v = s.players[t.player];
        [p.spirit, v.spirit] = [v.spirit, p.spirit];
        log(s, 'usedOn', { p: idx }, { i: id }, { p: t.player });
        log(s, 'swapped', { p: idx }, { p: t.player });
        break;
      }
      case 'turtle':
        s.players[t.player].turtle = D.TURTLE_TURNS;
        log(s, 'usedOn', { p: idx }, { i: id }, { p: t.player });
        log(s, 'turtled', { p: t.player }, { n: D.TURTLE_TURNS });
        break;
      default:
        break;
    }
    return '';
  }

  /* ---------- dispatch ---------- */

  const getActor = (s) => (s.phase === 'gameOver' ? null : s.current);
  const getContext = (s) => s.phase;

  function handle(s, a) {
    const actor = getActor(s);
    if (actor === null) return 'The game is over.';
    if (a.player !== undefined && a.player !== actor) return 'It is not your move.';
    const p = s.players[actor];
    switch (a.type) {
      case 'roll':
        if (s.phase !== 'preRoll') return 'You cannot roll now.';
        doRoll(s);
        return '';
      case 'useItem':
        if (s.phase !== 'preRoll') return 'Cards can only be used before rolling.';
        return useItem(s, actor, a);
      case 'decide': {
        if (s.phase !== 'decide') return 'Nothing to decide.';
        const { type, tile: i } = s.pending;
        if (a.yes && type === 'buy' && p.cash >= price(i)) {
          p.cash -= price(i);
          s.land[i].owner = actor;
          log(s, 'buy', { p: actor }, { t: i }, { m: price(i) });
          event(s, 'buy', { player: actor });
        } else if (a.yes && type === 'upgrade' && p.cash >= upgradeCostFor(s, actor, i)) {
          const cost = upgradeCostFor(s, actor, i);
          p.cash -= cost;
          s.land[i].level += 1;
          if (cost) log(s, 'upgrade', { p: actor }, { lv: s.land[i].level }, { t: i }, { m: cost });
          else log(s, 'upgradeFree', { p: actor }, { lv: s.land[i].level }, { t: i });
          event(s, 'upgrade', { player: actor, level: s.land[i].level });
        } else if (type === 'buy') {
          log(s, 'skipBuy', { p: actor }, { t: i });
        }
        s.pending = null;
        s.phase = 'postMove';
        return '';
      }
      case 'shopBuy': {
        if (s.phase !== 'shop') return 'The shop is closed.';
        const def = D.ITEMS[a.item];
        if (!def) return 'No such card.';
        if (p.points < def.cost) return 'Not enough points.';
        if (p.items.length >= D.HAND_LIMIT) return 'Your hand is full.';
        p.points -= def.cost;
        p.items.push(a.item);
        log(s, 'shopBuy', { p: actor }, { i: a.item }, { n: def.cost });
        event(s, 'shopBuy', { player: actor });
        return '';
      }
      case 'shopDone':
        if (s.phase !== 'shop') return 'The shop is closed.';
        s.phase = 'postMove';
        return '';
      case 'endTurn':
        if (s.phase !== 'postMove') return 'Finish this step first.';
        nextTurn(s);
        return '';
      default:
        return `Unknown action: ${a.type}`;
    }
  }

  function dispatch(s, action) {
    s.events = [];
    s.moves = [];
    const error = handle(s, action);
    if (error) return { ok: false, error };
    // A player who went bankrupt on their own turn hands over straight away.
    if (s.phase !== 'gameOver' && s.players[s.current].bankrupt) nextTurn(s);
    return { ok: true };
  }

  const Engine = {
    createGame, dispatch, getActor, getContext,
    price, upgradeCost, toll, landValue, netWorth, ownedBy, alive, distance,
    itemTargets, blockTargets, districtTiles, dateOf, upgradeCostFor,
  };
  if (isNode) module.exports = Engine;
  else (root.FR = root.FR || {}).Engine = Engine;
})(this);

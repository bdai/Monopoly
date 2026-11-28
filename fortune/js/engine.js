/*
 * Fortune Road — rules engine. A state machine over one JSON-serialisable
 * state. Every change goes through dispatch(state, action).
 *
 * Phases: preRoll → (moving ⇄ fork) → decide | shop | lottery | postMove → next player.
 * The map is a road network: most tiles lead to one next tile, a fork leads
 * to two, and the player picks one (phase 'fork'). Each player faces a
 * direction (dir 1 = along the road, -1 = after a U-Turn).
 * Log lines are stored as { k: textKey, a: [args] } and translated when shown.
 * Each dispatch also records `events` (for sounds and speech bubbles) and
 * `moves` (paths for the token animation).
 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.FR.Data;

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

  const mapOf = (s) => D.MAPS[s.map];
  const tile = (s, i) => mapOf(s).tiles[i];
  const price = (s, i) => mapOf(s).districts[tile(s, i).d].price;
  const upgradeCost = (s, i) => Math.round(price(s, i) * D.UPGRADE_RATE);
  const districtTiles = (s, d) => mapOf(s).districtTiles[d];
  const round10 = (n) => Math.round(n / 10) * 10;

  function landValue(s, i) {
    return price(s, i) + s.land[i].level * upgradeCost(s, i);
  }

  function toll(s, i) {
    const L = s.land[i];
    if (!L || L.owner === null) return 0;
    const same = districtTiles(s, tile(s, i).d).filter((q) => s.land[q].owner === L.owner).length;
    return round10(price(s, i) * D.TOLL[L.level] * (1 + D.DISTRICT_BONUS * (same - 1)));
  }

  const upgradeCostFor = (s, idx, i) => (s.players[idx].spirit && s.players[idx].spirit.id === 'fairy' ? 0 : upgradeCost(s, i));
  const ownedBy = (s, idx) => Object.keys(s.land).map(Number).filter((i) => s.land[i].owner === idx);
  const alive = (s) => s.players.filter((p) => !p.bankrupt).map((p) => p.id);

  const round2 = (n) => Math.round(n * 100) / 100;
  const landTotal = (s, idx) => ownedBy(s, idx).reduce((sum, i) => sum + landValue(s, i), 0);

  function stockValue(s, idx) {
    const p = s.players[idx];
    return Object.keys(p.stocks).reduce((sum, id) => sum + Math.round(p.stocks[id] * s.market[id].price), 0);
  }

  /** How much more the bank will lend: 60% of your land's value, minus what you owe. */
  function loanRoom(s, idx) {
    const room = landTotal(s, idx) * D.LOAN_LIMIT - s.players[idx].loan;
    return Math.max(0, Math.floor(room / 100) * 100);
  }

  function netWorth(s, idx) {
    const p = s.players[idx];
    if (p.bankrupt) return 0;
    return p.cash + p.deposit + stockValue(s, idx) + landTotal(s, idx) - p.loan;
  }

  /** The tiles you can step to from `i` when facing `dir`. More than one means a fork. */
  const exits = (s, i, dir) => (dir > 0 ? mapOf(s).next[i] : mapOf(s).prev[i]);
  const isFork = (s, i, dir) => exits(s, i, dir).length > 1;

  /** How many dice a player rolls now (their vehicle, or one with the Sleepy Snail). */
  function diceCount(s, idx) {
    const p = s.players[idx];
    return spiritOf(s, idx) === 'snail' ? 1 : D.VEHICLES[p.vehicle].dice;
  }

  /**
   * Every way `steps` could play out from where `idx` stands, facing `dir`,
   * without changing the game: one route per combination of fork choices.
   * Each route is { path, end, stop } where stop is 'mine', 'block' or null.
   * `first` forces the first step (a fork choice already made).
   */
  function routes(s, idx, steps, dir, first) {
    const owl = spiritOf(s, idx) === 'owl';
    const out = [];
    const go = (pos, left, path, forced) => {
      if (left === 0) { out.push({ path, end: pos, stop: null }); return; }
      const options = forced !== undefined ? [forced] : exits(s, pos, dir);
      options.forEach((nx) => {
        const p2 = path.concat(nx);
        const b = s.blocks[nx];
        if (b === 'mine' && !owl) out.push({ path: p2, end: nx, stop: 'mine' });
        else if (b === 'roadblock') out.push({ path: p2, end: nx, stop: 'block' });
        else go(nx, left - 1, p2);
      });
    };
    go(s.players[idx].pos, steps, [], first);
    return out;
  }

  /** Tiles a roadblock or mine may go on: up to 8 steps ahead on any branch, not Start, not already blocked. */
  function blockTargets(s, idx) {
    const p = s.players[idx];
    const seen = new Set([p.pos]);
    const out = [];
    let frontier = [p.pos];
    for (let k = 1; k <= D.BLOCK_RANGE; k++) {
      const nextFrontier = [];
      frontier.forEach((i) => exits(s, i, p.dir).forEach((j) => {
        if (seen.has(j)) return;
        seen.add(j);
        nextFrontier.push(j);
        if (j !== 0 && !s.blocks[j]) out.push(j);
      }));
      frontier = nextFrontier;
    }
    return out;
  }

  const demolishTargets = (s, idx) => Object.keys(s.land).map(Number)
    .filter((i) => s.land[i].owner !== null && s.land[i].owner !== idx && s.land[i].level > 0);

  function playerTargets(s, idx, item) {
    if (item === 'uturn') return alive(s);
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

  function createGame({ players, maxRounds = 0, seed, map = 'classic' }) {
    const s = {
      version: 2,
      map: D.MAPS[map] ? map : 'classic',
      seed: seed === undefined ? Date.now() >>> 0 : seed,
      rng: 0,
      players: players.map((p, i) => ({
        id: i, char: p.char, name: p.name, isBot: !!p.isBot,
        cash: D.START_CASH, points: D.START_POINTS, pos: 0, items: [],
        hospital: 0, turtle: 0, remote: null, bankrupt: false, spirit: null,
        deposit: 0, loan: 0, stocks: {}, stockCost: {}, tickets: [],
        dir: 1, vehicle: 'scooter', garage: ['walk', 'scooter'], stay: false,
      })),
      land: {},
      blocks: {},
      spirits: [], // spirits waiting on the road: { id, pos }
      market: {},
      lotteryPot: D.LOTTERY_SEED,
      lastDraw: null,
      bankAccess: false,
      tradesThisTurn: 0,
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
    mapOf(s).tiles.forEach((t, i) => { if (t.type === 'land') s.land[i] = { owner: null, level: 0 }; });
    Object.entries(D.STOCKS).forEach(([id, st]) => { s.market[id] = { price: st.price, history: [st.price] }; });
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
    if (p.cash < amount && p.deposit > 0) {
      const take = Math.min(p.deposit, amount - p.cash);
      p.deposit -= take;
      p.cash += take;
      log(s, 'autoWithdraw', { p: idx }, { m: take });
    }
    while (p.cash < amount) {
      const held = Object.keys(p.stocks).filter((id) => p.stocks[id] > 0)
        .sort((a, b) => p.stocks[b] * s.market[b].price - p.stocks[a] * s.market[a].price);
      if (!held.length) break;
      const id = held[0];
      const got = Math.round(p.stocks[id] * s.market[id].price);
      p.cash += got;
      log(s, 'autoSellStock', { p: idx }, { st: id }, { m: got });
      delete p.stocks[id];
      delete p.stockCost[id];
    }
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
    p.deposit = 0;
    p.loan = 0;
    p.stocks = {};
    p.stockCost = {};
    p.tickets = [];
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
    const free = mapOf(s).tiles.map((_, i) => i).filter((i) => i !== 0 && i !== mapOf(s).hospital && !s.spirits.some((x) => x.pos === i));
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
    moveMarket(s);
    const date = dateOf(s.round);
    if (date.day === 1) {
      alive(s).forEach((i) => { s.players[i].points += D.MONTH_POINTS; });
      log(s, 'newMonth', { mo: date.month }, { n: D.MONTH_POINTS });
      event(s, 'points', {});
      monthEnd(s);
    }
    if (s.spirits.length < D.SPIRITS_ON_BOARD && rand(s) < D.SPIRIT_SPAWN_CHANCE) spawnSpirit(s);
  }

  /* ---------- money: market, bank, lottery ---------- */

  function setPrice(s, id, price) {
    const m = s.market[id];
    m.price = Math.max(D.STOCK_MIN, round2(price));
    m.history.push(m.price);
    if (m.history.length > D.STOCK_HISTORY) m.history.shift();
  }

  /** Daily random walk with a slight upward drift. */
  function moveMarket(s) {
    Object.keys(s.market).forEach((id) => {
      const change = (rand(s) - 0.5) * 2 * D.STOCKS[id].vol + 0.004;
      setPrice(s, id, s.market[id].price * (1 + change));
    });
  }

  function jolt(s, id, pct) {
    const m = s.market[id];
    m.price = Math.max(D.STOCK_MIN, round2(m.price * (1 + pct)));
    m.history[m.history.length - 1] = m.price;
  }

  /** Interest on deposits and loans, dividends, and the lottery draw. */
  function monthEnd(s) {
    alive(s).forEach((i) => {
      const p = s.players[i];
      if (p.deposit > 0) {
        const interest = round10(p.deposit * D.DEPOSIT_RATE);
        p.deposit += interest;
        log(s, 'interest', { p: i }, { m: interest });
      }
      if (p.loan > 0) {
        const due = round10(p.loan * D.LOAN_RATE);
        p.loan += due;
        log(s, 'loanInterest', { p: i }, { m: due });
      }
      const dividend = Object.keys(p.stocks).reduce((sum, id) => sum + Math.round(p.stocks[id] * s.market[id].price * D.DIVIDEND), 0);
      if (dividend > 0) {
        p.cash += dividend;
        log(s, 'dividend', { p: i }, { m: dividend });
      }
    });
    drawLottery(s);
  }

  function drawLottery(s) {
    const number = 1 + Math.floor(rand(s) * D.LOTTERY_NUMBERS);
    const pot = s.lotteryPot + D.LOTTERY_SEED;
    const winners = alive(s).filter((i) => s.players[i].tickets.includes(number));
    if (winners.length) {
      const prize = Math.floor(pot / winners.length / 10) * 10;
      winners.forEach((i) => { s.players[i].cash += prize; });
      s.lotteryPot = 0;
      winners.forEach((i) => log(s, 'jackpot', { p: i }, { n: number }, { m: prize }));
      event(s, 'jackpot', { player: winners[0] });
      s.lastDraw = { number, winners, prize, day: s.round };
    } else {
      s.lotteryPot = pot;
      log(s, 'noWinner', { n: number }, { m: pot });
      s.lastDraw = { number, winners: [], prize: 0, day: s.round };
    }
    s.players.forEach((p) => { p.tickets = []; });
  }

  /* ---------- movement ---------- */

  function sendToHospital(s, idx) {
    const p = s.players[idx];
    const h = mapOf(s).hospital;
    s.moves.push({ player: idx, path: [h], kind: 'jump' });
    p.pos = h;
    p.hospital = D.HOSPITAL_TURNS;
    log(s, 'hospital', { p: idx }, { n: D.HOSPITAL_TURNS });
    event(s, 'hospital', { player: idx });
    if (idx === s.current && s.phase !== 'gameOver') s.phase = 'postMove';
  }

  /**
   * Walk `left` steps (back = against the way the player faces, as on a
   * "move back" chance card). At a fork the walk pauses in phase 'fork' until
   * the player picks a road; `first` is that choice when resuming.
   * Returns 'done', 'hospital' or 'fork'.
   */
  function walk(s, idx, left, back, first) {
    const p = s.players[idx];
    const dir = back ? -p.dir : p.dir;
    const path = [];
    let nextTile = first;
    while (left > 0) {
      if (nextTile === undefined) {
        const options = exits(s, p.pos, dir);
        if (options.length > 1) {
          if (path.length) s.moves.push({ player: idx, path, kind: 'walk' });
          s.phase = 'fork';
          s.pending = { type: 'fork', player: idx, left, back: !!back, options: options.slice() };
          return 'fork';
        }
        nextTile = options[0];
      }
      p.pos = nextTile;
      nextTile = undefined;
      left -= 1;
      path.push(p.pos);
      if (idx === s.current && mapOf(s).banks.includes(p.pos)) s.bankAccess = true;
      if (!back && p.pos === 0) {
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
        if (p.vehicle === 'car') {
          p.garage = p.garage.filter((v) => v !== 'car');
          p.vehicle = 'scooter';
          log(s, 'carWrecked', { p: idx });
        }
        sendToHospital(s, idx);
        return 'hospital';
      }
      if (block === 'roadblock') {
        delete s.blocks[p.pos];
        log(s, 'block', { p: idx }, { t: p.pos });
        event(s, 'block', { player: idx });
        break;
      }
    }
    s.moves.push({ player: idx, path, kind: 'walk' });
    return 'done';
  }

  /** Walk, then deal with the tile reached (unless the walk paused at a fork or ended in hospital). */
  function moveAndLand(s, idx, steps, back, first) {
    if (walk(s, idx, steps, back, first) === 'done') land(s, idx);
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
    const t = tile(s, i);
    s.lastLanded = i;
    log(s, 'landsOn', { p: idx }, { t: i });
    switch (t.type) {
      case 'land': {
        const L = s.land[i];
        if (L.owner === null) {
          if (p.cash >= price(s, i)) {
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
      case 'garage':
        if (!p.garage.includes('car') && p.cash >= D.VEHICLES.car.price) {
          s.phase = 'decide';
          s.pending = { type: 'car', tile: i };
          return;
        }
        break;
      case 'lottery':
        if (p.tickets.length < D.TICKETS_PER_MONTH && p.cash >= D.TICKET_PRICE) {
          s.phase = 'lottery';
          return;
        }
        break;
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
    const st = e.type === 'stockTip' ? pick(s, Object.keys(D.STOCKS)) : null;
    s.lastCard = { kind: 'chance', id: card.id, turn: s.turnCount, st };
    log(s, 'chance', { p: idx }, { ch: card.id, st });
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
        moveAndLand(s, idx, Math.abs(e.steps), e.steps < 0);
        break;
      case 'percent':
        p.cash += Math.min(e.cap, round10(p.cash * e.pct));
        break;
      case 'stockTip': {
        const id = s.lastCard.st;
        jolt(s, id, e.pct);
        break;
      }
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
    let st = null;
    if (e.type === 'districtDown' || e.type === 'districtUp') d = pick(s, Object.keys(mapOf(s).districts));
    if (e.type === 'stockMove') st = pick(s, Object.keys(D.STOCKS));
    s.lastCard = { kind: 'news', id: item.id, d, st, turn: s.turnCount };
    log(s, 'news', { nw: item.id, d, st });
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
        districtTiles(s, d).forEach((i) => { if (s.land[i].level > 0) s.land[i].level -= 1; });
        break;
      case 'districtUp':
        districtTiles(s, d).forEach((i) => { if (s.land[i].owner !== null && s.land[i].level < D.MAX_LEVEL) s.land[i].level += 1; });
        break;
      case 'stockMove':
        jolt(s, st, e.pct);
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
    s.bankAccess = mapOf(s).banks.includes(s.players[n].pos);
    s.tradesThisTurn = 0;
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

  /** The lowest and highest roll the Remote Dice can pick for this player right now. */
  const remoteRange = (s, idx) => [diceCount(s, idx), 6 * diceCount(s, idx)];

  /** Split a total into `n` dice faces (for showing a remote-controlled roll). */
  function facesFor(total, n) {
    const out = [];
    let left = total;
    for (let k = n; k > 0; k--) {
      const f = Math.min(6, left - (k - 1));
      out.push(f);
      left -= f;
    }
    return out;
  }

  function doRoll(s) {
    const idx = s.current;
    const p = s.players[idx];
    const n = diceCount(s, idx);
    let steps;
    if (p.stay) {
      p.stay = false;
      s.dice = [];
      log(s, 'stays', { p: idx });
      s.phase = 'moving';
      land(s, idx);
      if (s.phase === 'moving') s.phase = 'postMove';
      return;
    }
    if (p.turtle > 0) {
      p.turtle -= 1;
      steps = 1;
      s.dice = [1];
      log(s, 'turtleStep', { p: idx });
    } else if (p.remote) {
      const [lo, hi] = remoteRange(s, idx);
      steps = Math.max(lo, Math.min(hi, p.remote));
      s.dice = facesFor(steps, n);
      p.remote = null;
      log(s, 'remoteRoll', { p: idx }, { n: steps });
    } else {
      s.dice = Array.from({ length: n }, () => die(s));
      steps = s.dice.reduce((a, b) => a + b, 0);
      if (n < D.VEHICLES[p.vehicle].dice) log(s, 'snailRoll', { p: idx }, { n: steps });
      else log(s, 'rolls', { p: idx }, { n: steps });
    }
    s.phase = 'moving';
    moveAndLand(s, idx, steps, false);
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
    const [lo, hi] = remoteRange(s, idx);
    if (def.target === 'value' && !(Number.isInteger(t.value) && t.value >= lo && t.value <= hi)) return 'Choose a number your dice can roll.';
    if (id === 'stay' && p.stay) return 'You are already staying put.';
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
      case 'uturn': {
        const v = s.players[t.player];
        v.dir = -v.dir;
        if (t.player === idx) log(s, 'used', { p: idx }, { i: id });
        else log(s, 'usedOn', { p: idx }, { i: id }, { p: t.player });
        log(s, 'turnsAround', { p: t.player });
        event(s, 'uturn', { player: t.player });
        break;
      }
      case 'stay':
        p.stay = true;
        log(s, 'used', { p: idx }, { i: id });
        break;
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
      case 'chooseRoad': {
        if (s.phase !== 'fork') return 'There is no fork here.';
        const { left, back, options } = s.pending;
        if (!options.includes(a.tile)) return 'Choose one of the roads.';
        s.pending = null;
        s.phase = 'moving';
        log(s, 'takesRoad', { p: actor }, { t: a.tile });
        moveAndLand(s, actor, left, back, a.tile);
        if (s.phase === 'moving') s.phase = 'postMove';
        return '';
      }
      case 'setVehicle': {
        if (s.phase !== 'preRoll') return 'Choose your vehicle before rolling.';
        if (!p.garage.includes(a.vehicle)) return 'You do not own that vehicle.';
        if (p.vehicle === a.vehicle) return '';
        p.vehicle = a.vehicle;
        log(s, 'vehicle', { p: actor }, { v: a.vehicle });
        event(s, 'vehicle', { player: actor });
        return '';
      }
      case 'decide': {
        if (s.phase !== 'decide') return 'Nothing to decide.';
        const { type, tile: i } = s.pending;
        if (a.yes && type === 'car' && p.cash >= D.VEHICLES.car.price) {
          p.cash -= D.VEHICLES.car.price;
          p.garage.push('car');
          p.vehicle = 'car';
          log(s, 'buyCar', { p: actor }, { m: D.VEHICLES.car.price });
          event(s, 'buy', { player: actor });
        } else if (a.yes && type === 'buy' && p.cash >= price(s, i)) {
          p.cash -= price(s, i);
          s.land[i].owner = actor;
          log(s, 'buy', { p: actor }, { t: i }, { m: price(s, i) });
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
      case 'deposit':
      case 'withdraw':
      case 'borrow':
      case 'repay': {
        if (s.phase !== 'preRoll' && s.phase !== 'postMove') return 'Finish this step first.';
        if (!s.bankAccess) return 'You can only use the bank when you pass or stop at one.';
        const amt = a.amount;
        if (!Number.isInteger(amt) || amt <= 0) return 'Enter an amount.';
        if (a.type === 'deposit') {
          if (amt > p.cash) return 'Not enough cash.';
          p.cash -= amt; p.deposit += amt;
        } else if (a.type === 'withdraw') {
          if (amt > p.deposit) return 'Not that much in the bank.';
          p.deposit -= amt; p.cash += amt;
        } else if (a.type === 'borrow') {
          if (amt > loanRoom(s, actor)) return 'The bank will not lend that much.';
          p.loan += amt; p.cash += amt;
        } else {
          if (amt > p.loan) return 'You do not owe that much.';
          if (amt > p.cash) return 'Not enough cash.';
          p.loan -= amt; p.cash -= amt;
        }
        log(s, a.type, { p: actor }, { m: amt });
        event(s, 'bank', { player: actor });
        return '';
      }
      case 'buyStock':
      case 'sellStock': {
        if (s.phase !== 'preRoll' && s.phase !== 'postMove') return 'Finish this step first.';
        const m = s.market[a.id];
        if (!m) return 'No such company.';
        const shares = (a.lots || 0) * D.LOT;
        if (!Number.isInteger(a.lots) || shares <= 0) return 'Choose how many lots.';
        const value = Math.round(shares * m.price);
        if (a.type === 'buyStock') {
          if (value > p.cash) return 'Not enough cash.';
          p.cash -= value;
          p.stocks[a.id] = (p.stocks[a.id] || 0) + shares;
          p.stockCost[a.id] = (p.stockCost[a.id] || 0) + value;
          log(s, 'buyStock', { p: actor }, { n: shares }, { st: a.id }, { m: value });
        } else {
          const held = p.stocks[a.id] || 0;
          if (shares > held) return 'You do not own that many shares.';
          p.cash += value;
          p.stockCost[a.id] = Math.round((p.stockCost[a.id] || 0) * (1 - shares / held));
          p.stocks[a.id] = held - shares;
          if (!p.stocks[a.id]) { delete p.stocks[a.id]; delete p.stockCost[a.id]; }
          log(s, 'sellStock', { p: actor }, { n: shares }, { st: a.id }, { m: value });
        }
        s.tradesThisTurn += 1;
        event(s, 'stock', { player: actor });
        return '';
      }
      case 'lotteryBuy': {
        if (s.phase !== 'lottery') return 'The lottery kiosk is closed.';
        const n = a.number;
        if (!Number.isInteger(n) || n < 1 || n > D.LOTTERY_NUMBERS) return 'Pick a number from 1 to 20.';
        if (p.tickets.includes(n)) return 'You already have that number.';
        if (p.tickets.length >= D.TICKETS_PER_MONTH) return 'You have all your tickets for this month.';
        if (p.cash < D.TICKET_PRICE) return 'Not enough cash.';
        p.cash -= D.TICKET_PRICE;
        s.lotteryPot += D.TICKET_PRICE;
        p.tickets.push(n);
        log(s, 'ticket', { p: actor }, { n });
        event(s, 'ticket', { player: actor });
        if (p.tickets.length >= D.TICKETS_PER_MONTH) s.phase = 'postMove';
        return '';
      }
      case 'lotteryDone':
        if (s.phase !== 'lottery') return 'The lottery kiosk is closed.';
        s.phase = 'postMove';
        return '';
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
    price, upgradeCost, toll, landValue, netWorth, ownedBy, alive, mapOf, tile,
    itemTargets, blockTargets, districtTiles, dateOf, upgradeCostFor,
    stockValue, loanRoom, landTotal, exits, isFork, routes, diceCount, remoteRange,
  };
  if (isNode) module.exports = Engine;
  else (root.FR = root.FR || {}).Engine = Engine;
})(this);

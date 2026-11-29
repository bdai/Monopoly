/*
 * Fortune Road — computer players. decide(state) returns the next action for
 * whoever must act. Each character's `ai` settings (data.js) give it a
 * personality: how much cash it keeps, how keen it is to build, and which
 * cards it likes to buy and play.
 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.FR.Data;
  const E = isNode ? require('./engine.js') : root.FR.Engine;

  // ODDS[n][total]: chance of each total when rolling n dice.
  const ODDS = { 1: {} };
  for (let f = 1; f <= 6; f++) ODDS[1][f] = 1 / 6;
  for (let n = 2; n <= 3; n++) {
    ODDS[n] = {};
    Object.entries(ODDS[n - 1]).forEach(([t, pr]) => {
      for (let f = 1; f <= 6; f++) ODDS[n][+t + f] = (ODDS[n][+t + f] || 0) + pr / 6;
    });
  }

  /**
   * A bot's settings: its character's personality, adjusted for its difficulty.
   * Easy bots hesitate (they pass on some lots and build less), rarely play
   * cards and sometimes pick a road or vehicle without thinking. Hard bots play
   * cards whenever they help, act on smaller edges, and invest harder, keeping
   * back only what the worst rival toll on the board could cost them.
   */
  function personality(s, idx) {
    const base = D.CHARACTERS[s.players[idx].char].ai;
    const level = s.players[idx].level || 'normal';
    if (level === 'normal') return base;
    const P = { ...base };
    if (level === 'easy') {
      P.upgrade = base.upgrade * 1.5;
      P.itemUse = base.itemUse * 0.4;
      P.trader = 0;
      P.saver = 0;
      P.mistake = 0.35;
      P.edge = 1.6;
    } else {
      // The toll as listed, not for my current vehicle: otherwise switching vehicle
      // would change my reserve, and with it which vehicle looks best.
      const worst = Math.max(0, ...Object.keys(s.land).filter((i) => s.land[i].owner !== null && s.land[i].owner !== idx).map((i) => E.toll(s, +i)));
      P.reserve = Math.max(Math.round(base.reserve * 0.6), Math.round(worst * 0.6));
      P.itemUse = Math.max(base.itemUse, 0.85);
      P.edge = 0.6;
    }
    return P;
  }
  /** How big an advantage a bot needs before acting on it (smaller for hard bots). */
  const edge = (P, n) => n * (P.edge || 1);
  /** Easy bots sometimes don't think it through. */
  const careless = (s, idx, P, salt) => !!P.mistake && whim(s, idx, salt) < P.mistake;

  /** A repeatable "dice roll" for bot choices, so bots don't disturb the game's own random numbers. */
  const whim = (s, idx, salt) => (((s.turnCount + 1) * 7919 + idx * 104729 + salt * 1299709) % 1000) / 1000;

  /** How good it would be for `idx` to end a move on tile `i`, in rough money terms. */
  function tileScore(s, idx, i, P) {
    const p = s.players[idx];
    const t = E.tile(s, i);
    switch (t.type) {
      case 'land':
      case 'big': {
        const L = s.land[i];
        if (L.owner === null) return p.cash - E.price(s, i) >= P.reserve ? E.price(s, i) * 0.5 : 0;
        if (L.owner === idx) return L.level < E.maxLevel(s, i) ? E.upgradeCost(s, i) * 0.6 : 0;
        if (s.players[L.owner].hospital > 0 || p.items.includes('freepass') || E.allied(s, idx, L.owner)) return 0;
        return -E.toll(s, i, idx);
      }
      case 'lab': return p.items.length < D.HAND_LIMIT ? 600 : 0;
      case 'mystery': return 200;
      case 'police': return -1500;
      case 'arcade': return 0;
      case 'item': return 400;
      case 'points': return 250;
      case 'shop': return p.points >= 20 ? 200 : 0;
      case 'tax': return -p.cash * D.TAX_RATE;
      case 'garage': return P.drives && !p.garage.includes('car') && p.cash - D.VEHICLES.car.price > P.reserve ? 600 : 0;
      default: return 0;
    }
  }

  /** What picking up a spirit is worth (the last one passed is the one that stays). */
  const spiritValue = (id) => (D.SPIRITS[id].good ? 1500 : -1500);

  /** Score of one route: the tile reached, salary, the last spirit passed, and mines. */
  function routeScore(s, idx, r, P) {
    let score = r.stop === 'mine' ? -4000 : tileScore(s, idx, r.end, P);
    if (r.path.includes(0)) score += D.SALARY;
    // Carrying the time bomb: walking onto another player hands it over.
    if (s.bomb && s.bomb.holder === idx && r.path.some((i) => E.playersOn(s, i).some((k) => k !== idx && !s.players[k].hospital))) {
      score += 1000 * (D.BOMB_TURNS + 1 - s.bomb.turns) + 1000;
    }
    for (let k = r.path.length - 1; k >= 0; k--) {
      const sp = s.spirits.find((x) => x.pos === r.path[k]);
      if (sp) { score += spiritValue(sp.id); break; }
    }
    return score;
  }

  /** Best score reachable by moving `steps` (choosing the best road at every fork). */
  function rollScore(s, idx, steps, P, dir, first) {
    const d = dir === undefined ? s.players[idx].dir : dir;
    return Math.max(...E.routes(s, idx, steps, d, first).map((r) => routeScore(s, idx, r, P)));
  }

  /** Expected score of this player's next roll, facing `dir`, rolling `n` dice. */
  function expectedRoll(s, idx, P, dir, n) {
    const p = s.players[idx];
    if (p.turtle > 0) return rollScore(s, idx, 1, P, dir);
    if (p.remote) return rollScore(s, idx, p.remote, P, dir);
    return Object.entries(ODDS[n]).reduce((sum, [t, pr]) => sum + pr * rollScore(s, idx, +t, P, dir), 0);
  }

  const hasGood = (s, i) => s.players[i].spirit && D.SPIRITS[s.players[i].spirit.id].good;
  const hasBad = (s, i) => s.players[i].spirit && !D.SPIRITS[s.players[i].spirit.id].good;
  const shielded = (s, i) => s.players[i].spirit && s.players[i].spirit.id === 'owl';

  const richestRival = (s, idx) => E.alive(s).filter((i) => i !== idx)
    .sort((a, b) => E.netWorth(s, b) - E.netWorth(s, a))[0];

  /** Pick a card to play before rolling (at most one per turn), or null. */
  function chooseItem(s, idx) {
    const p = s.players[idx];
    const P = personality(s, idx);
    if (s.usedThisTurn > 0 || p.turtle > 0 || p.remote) return null;
    const use = (item, target) => ({ type: 'useItem', player: idx, index: p.items.indexOf(item), target });
    const keen = (salt) => whim(s, idx, salt) < P.itemUse;
    const has = (item) => p.items.includes(item);
    const rival = richestRival(s, idx);
    if (rival === undefined) return null;

    // Spirit cards: get rid of a bad spirit, or take a rival's good one.
    if (has('swap') && !hasGood(s, idx)) {
      const target = E.itemTargets(s, idx, 'swap').find((i) => hasGood(s, i) && !shielded(s, i));
      if (target !== undefined && (hasBad(s, idx) || keen(7))) return use('swap', { player: target });
    }
    if (has('chime')) {
      if (hasBad(s, idx)) return use('chime', { player: idx });
      const target = E.itemTargets(s, idx, 'chime').find((i) => i !== idx && hasGood(s, i) && !shielded(s, i));
      if (target !== undefined && keen(8)) return use('chime', { player: target });
    }
    const n = E.diceCount(s, idx);
    const expected = expectedRoll(s, idx, P, p.dir, n);
    // Stay Put: the tile I'm on is worth more than wherever the dice send me.
    if (has('stay') && !p.stay && tileScore(s, idx, p.pos, P) - expected > edge(P, 800)) return use('stay');
    // Remote dice: steer onto a good tile or away from a costly one.
    if (has('remote')) {
      const [lo, hi] = E.remoteRange(s, idx);
      let best = lo;
      for (let t = lo; t <= hi; t++) if (rollScore(s, idx, t, P) > rollScore(s, idx, best, P)) best = t;
      if (rollScore(s, idx, best, P) - expected > edge(P, 1500)) return use('remote', { value: best });
    }
    // U-Turn: turn myself around if the road behind is much better,
    // or turn a rival around if that sends them somewhere worse.
    if (has('uturn')) {
      if (expectedRoll(s, idx, P, -p.dir, n) - expected > edge(P, 1500)) return use('uturn', { player: idx });
      if (!shielded(s, rival) && keen(9)) {
        const RP = personality(s, rival);
        const rn = E.diceCount(s, rival);
        const rd = s.players[rival].dir;
        if (expectedRoll(s, rival, RP, rd, rn) - expectedRoll(s, rival, RP, -rd, rn) > 1500) return use('uturn', { player: rival });
      }
    }
    // Share the Wealth when well below average.
    if (has('share')) {
      const ids = E.alive(s);
      const avg = ids.reduce((sum, i) => sum + s.players[i].cash, 0) / ids.length;
      if (p.cash < avg * 0.6) return use('share');
    }
    // Cleaner Robot: a landmine somewhere ahead.
    if (has('robot') && E.blocksAhead(s, idx).some((i) => s.blocks[i] === 'mine')) return use('robot');
    // Buyout: I'm standing on a rival's built-up lot and can afford it.
    if (has('buyout')) {
      const L = s.land[p.pos];
      if (L && L.owner !== null && L.owner !== idx && !shielded(s, L.owner)) {
        const value = E.landValue(s, p.pos);
        if (p.cash - value >= P.reserve && (L.level >= 2 || districtWouldComplete(s, idx, p.pos))) return use('buyout');
      }
    }
    // Missile: the tallest rival building (or a crowd of rivals).
    if (has('missile') && keen(10)) {
      const target = E.itemTargets(s, idx, 'missile')
        .map((i) => ({ i, v: (s.land[i] && s.land[i].owner !== idx && s.land[i].owner !== null && !shielded(s, s.land[i].owner) ? s.land[i].level : 0) + E.playersOn(s, i).filter((k) => k !== idx && !shielded(s, k)).length * 2 }))
        .sort((a, b) => b.v - a.v)[0];
      if (target && target.v >= 4) return use('missile', { tile: target.i });
    }
    // Earthquake: the district where rivals have built the most and I have the least.
    if (has('disaster') && keen(11)) {
      const score = (i) => E.districtTiles(s, E.tile(s, i).d)
        .reduce((sum, q) => sum + (s.land[q].owner === idx ? -2 : 1) * s.land[q].level, 0);
      const target = E.itemTargets(s, idx, 'disaster').sort((a, b) => score(b) - score(a))[0];
      if (target !== undefined && score(target) >= 4) return use('disaster', { tile: target });
    }
    // Land Swap: trade my cheapest lot for a much better rival lot.
    if (has('swapland') && keen(12)) {
      const mine = Math.min(...E.ownedBy(s, idx).map((i) => E.landValue(s, i)));
      const target = E.itemTargets(s, idx, 'swapland').filter((i) => !shielded(s, s.land[i].owner))
        .sort((a, b) => E.landValue(s, b) - E.landValue(s, a))[0];
      if (target !== undefined && E.landValue(s, target) - mine >= 2500) return use('swapland', { tile: target });
    }
    if (has('bomb') && !shielded(s, rival) && E.itemTargets(s, idx, 'bomb').includes(rival) && keen(13)) return use('bomb', { player: rival });
    if (has('freeze') && !shielded(s, rival) && E.itemTargets(s, idx, 'freeze').includes(rival) && keen(14)) return use('freeze', { player: rival });
    // Alliance when short of cash: with whoever owns the priciest tolls.
    if (has('alliance') && p.cash < P.reserve * 1.5) {
      const tolls = (k) => E.ownedBy(s, k).reduce((sum, i) => sum + E.toll(s, i), 0);
      const ally = E.itemTargets(s, idx, 'alliance').sort((a, b) => tolls(b) - tolls(a))[0];
      if (ally !== undefined && tolls(ally) >= 3000) return use('alliance', { player: ally });
    }
    if (has('audit') && s.players[rival].cash > 8000 && !shielded(s, rival) && keen(1)) return use('audit', { player: rival });
    if (has('turtle') && !shielded(s, rival) && keen(2)) return use('turtle', { player: rival });
    if (has('steal')) {
      const target = E.itemTargets(s, idx, 'steal').sort((a, b) => s.players[b].items.length - s.players[a].items.length)[0];
      if (target !== undefined && s.players[target].items.length >= 2 && keen(3)) return use('steal', { player: target });
    }
    if (has('demolish')) {
      const target = E.itemTargets(s, idx, 'demolish').sort((a, b) => s.land[b].level - s.land[a].level)[0];
      if (target !== undefined && s.land[target].level >= 2 && keen(4)) return use('demolish', { tile: target });
    }
    // Roadblock on my own pricey lot ahead, so rivals stop there and pay.
    if (has('roadblock') && keen(5)) {
      const mine = E.itemTargets(s, idx, 'roadblock').filter((i) => s.land[i] && s.land[i].owner === idx)
        .sort((a, b) => E.toll(s, b) - E.toll(s, a))[0];
      if (mine !== undefined && E.toll(s, mine) >= 1000) return use('roadblock', { tile: mine });
    }
    // Landmine far ahead, on a tile that isn't mine.
    if (has('mine') && keen(6)) {
      const spot = E.itemTargets(s, idx, 'mine').filter((i) => !(s.land[i] && s.land[i].owner === idx)).pop();
      if (spot !== undefined) return use('mine', { tile: spot });
    }
    return null;
  }

  const floor100 = (n) => Math.floor(n / 100) * 100;

  /** Banking and share trading for this turn, one action at a time, or null when done. */
  function moneyMove(s, idx) {
    const p = s.players[idx];
    const P = personality(s, idx);
    const R = P.reserve;
    if (s.bankAccess) {
      if (p.loan > 0 && p.cash > R * 3) {
        const amt = floor100(Math.min(p.loan, p.cash - R * 2));
        if (amt > 0) return { type: 'repay', player: idx, amount: amt };
      }
      if (p.cash < R * 0.8 && p.deposit > 0) {
        const amt = Math.min(p.deposit, Math.ceil((R - p.cash) / 100) * 100);
        if (amt > 0) return { type: 'withdraw', player: idx, amount: amt };
      }
      if (P.borrows && p.cash < R * 0.5) {
        const amt = floor100(Math.min(E.loanRoom(s, idx), R - p.cash));
        if (amt >= 500) return { type: 'borrow', player: idx, amount: amt };
      }
      if (P.saver > 0 && p.cash > R * 3) {
        const amt = floor100((p.cash - R * 2) * P.saver);
        if (amt >= 1000) return { type: 'deposit', player: idx, amount: amt };
      }
    }
    if (s.tradesThisTurn >= 2) return null;
    const momentum = (id) => {
      const h = s.market[id].history;
      const old = h[Math.max(0, h.length - 4)];
      return (h[h.length - 1] - old) / old;
    };
    // Sell on a good profit, or when a share is sliding.
    for (const id of Object.keys(p.stocks)) {
      const shares = p.stocks[id];
      const avg = p.stockCost[id] / shares;
      const price = s.market[id].price;
      if (price > avg * 1.25 || momentum(id) < -0.12) return { type: 'sellStock', player: idx, id, lots: shares / D.LOT };
    }
    // Buy a rising share with spare cash.
    if (s.tradesThisTurn === 0 && p.cash > R * 2.5 && whim(s, idx, 11) < P.trader) {
      const best = Object.keys(s.market).filter((id) => momentum(id) > 0).sort((a, b) => momentum(b) - momentum(a))[0];
      if (best) {
        const lotCost = s.market[best].price * D.LOT;
        const lots = Math.min(3, Math.floor((p.cash - R * 2) / lotCost));
        if (lots >= 1) return { type: 'buyStock', player: idx, id: best, lots };
      }
    }
    return null;
  }

  /** Switch vehicle if another one I own looks better for this roll, or null. */
  function vehicleMove(s, idx) {
    const p = s.players[idx];
    if (p.garage.length < 2 || p.stay || p.turtle > 0 || p.remote || (p.spirit && p.spirit.id === 'snail')) return null;
    const P = personality(s, idx);
    if (careless(s, idx, P, 50)) return null;
    // A small bonus per die keeps bots moving: walking is for careful steps, not every turn.
    // Score each vehicle as if already riding it (some tolls depend on the vehicle), then put it back.
    const value = (v) => {
      const keep = p.vehicle;
      p.vehicle = v;
      const score = expectedRoll(s, idx, P, p.dir, D.VEHICLES[v].dice) + 250 * D.VEHICLES[v].dice;
      p.vehicle = keep;
      return score;
    };
    const best = p.garage.reduce((a, b) => (value(b) > value(a) + 1 ? b : a), p.vehicle);
    return best !== p.vehicle ? { type: 'setVehicle', player: idx, vehicle: best } : null;
  }

  function districtWouldComplete(s, idx, i) {
    if (E.tile(s, i).type !== 'land') return false;
    const lots = E.districtTiles(s, E.tile(s, i).d);
    return lots.every((q) => q === i || s.land[q].owner === idx);
  }

  function decide(s) {
    const idx = E.getActor(s);
    if (idx === null) return null;
    const p = s.players[idx];
    const P = personality(s, idx);
    switch (E.getContext(s)) {
      case 'preRoll':
        return moneyMove(s, idx) || chooseItem(s, idx) || vehicleMove(s, idx) || { type: 'roll', player: idx };
      case 'fork': {
        const { left, options } = s.pending;
        const dir = s.pending.back ? -p.dir : p.dir;
        if (careless(s, idx, P, 51)) return { type: 'chooseRoad', player: idx, tile: options[Math.floor(whim(s, idx, 52) * options.length)] };
        const best = options.reduce((a, b) => (rollScore(s, idx, left, P, dir, b) > rollScore(s, idx, left, P, dir, a) ? b : a));
        return { type: 'chooseRoad', player: idx, tile: best };
      }
      case 'jail':
        return { type: p.cash - D.BAIL >= P.reserve * 0.8 ? 'bail' : 'wait', player: idx };
      case 'lab': {
        const offer = s.pending.offer;
        const pickIt = careless(s, idx, P, 53) ? offer[Math.floor(whim(s, idx, 54) * offer.length)] : P.likes.find((it) => offer.includes(it)) || offer[0];
        return p.items.length < D.HAND_LIMIT ? { type: 'labPick', player: idx, item: pickIt } : { type: 'labDone', player: idx };
      }
      case 'arcade': {
        const g = s.pending;
        if (!g.game) {
          if (p.cash - D.STAKE > P.reserve && whim(s, idx, 40) < P.gambler) {
            return { type: 'arcadePlay', player: idx, game: whim(s, idx, 41) < 0.5 ? 'slots' : 'hilo' };
          }
          return { type: 'arcadeDone', player: idx };
        }
        if (g.game === 'hilo' && !g.over) {
          const up = (13 - g.card) / 13;
          const down = (g.card - 1) / 13;
          // Bold players push their luck longer.
          if (g.round > 0 && (Math.max(up, down) < 0.62 || g.pot >= 2000 * (1 + P.gambler * 2))) return { type: 'hiloCash', player: idx };
          return { type: 'hiloGuess', player: idx, higher: up >= down };
        }
        return { type: 'arcadeDone', player: idx };
      }
      case 'lottery': {
        const k = p.tickets.length;
        if (p.cash - D.TICKET_PRICE > P.reserve && whim(s, idx, 20 + k) < P.gambler) {
          let n = 1 + Math.floor(whim(s, idx, 30 + k) * D.LOTTERY_NUMBERS);
          while (p.tickets.includes(n)) n = (n % D.LOTTERY_NUMBERS) + 1;
          return { type: 'lotteryBuy', player: idx, number: n };
        }
        return { type: 'lotteryDone', player: idx };
      }
      case 'decide': {
        const { type, tile: i } = s.pending;
        if (type === 'facility') {
          if (p.cash - E.upgradeCostFor(s, idx, i) < P.reserve * P.upgrade) return { type: 'decide', player: idx, yes: false };
          const lots = E.ownedBy(s, idx).length;
          const est = { resort: D.RESORT_RATE * 7.5, mall: D.MALL_RATE * (lots + 2), gas: D.GAS_TOLL * 1.2 };
          const kinds = Object.keys(est);
          const kind = careless(s, idx, P, 55) ? kinds[Math.floor(whim(s, idx, 56) * kinds.length)] : kinds.reduce((a, b) => (est[b] > est[a] ? b : a));
          return { type: 'buildFacility', player: idx, kind };
        }
        if (type === 'car') return { type: 'decide', player: idx, yes: P.drives && p.cash - D.VEHICLES.car.price >= P.reserve };
        if (type === 'buy') {
          const left = p.cash - E.price(s, i);
          if (careless(s, idx, P, 57)) return { type: 'decide', player: idx, yes: false };
          return { type: 'decide', player: idx, yes: left >= P.reserve || (left >= 0 && districtWouldComplete(s, idx, i)) };
        }
        return { type: 'decide', player: idx, yes: p.cash - E.upgradeCostFor(s, idx, i) >= P.reserve * P.upgrade };
      }
      case 'shop': {
        if (p.items.length < D.HAND_LIMIT) {
          const want = P.likes.find((item) => p.points >= D.ITEMS[item].cost && p.items.filter((x) => x === item).length < 2);
          if (want) return { type: 'shopBuy', player: idx, item: want };
        }
        return { type: 'shopDone', player: idx };
      }
      case 'postMove':
        return moneyMove(s, idx) || { type: 'endTurn', player: idx };
      default:
        return null;
    }
  }

  const AI = { decide };
  if (isNode) module.exports = AI;
  else (root.FR = root.FR || {}).AI = AI;
})(this);

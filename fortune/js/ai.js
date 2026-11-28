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
  const N = D.TILES.length;

  // Chance of each 2-dice total (2..12).
  const ODDS = {};
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) ODDS[a + b] = (ODDS[a + b] || 0) + 1 / 36;

  const personality = (s, idx) => D.CHARACTERS[s.players[idx].char].ai;

  /** A repeatable "dice roll" for bot choices, so bots don't disturb the game's own random numbers. */
  const whim = (s, idx, salt) => (((s.turnCount + 1) * 7919 + idx * 104729 + salt * 1299709) % 1000) / 1000;

  /** How good it would be for `idx` to end a move on tile `i`, in rough money terms. */
  function tileScore(s, idx, i, P) {
    const p = s.players[idx];
    const t = D.TILES[i];
    switch (t.type) {
      case 'land': {
        const L = s.land[i];
        if (L.owner === null) return p.cash - E.price(i) >= P.reserve ? E.price(i) * 0.5 : 0;
        if (L.owner === idx) return L.level < D.MAX_LEVEL ? E.upgradeCost(i) * 0.6 : 0;
        if (s.players[L.owner].hospital > 0 || p.items.includes('freepass')) return 0;
        return -E.toll(s, i);
      }
      case 'item': return 400;
      case 'points': return 250;
      case 'shop': return p.points >= 20 ? 200 : 0;
      case 'tax': return -p.cash * D.TAX_RATE;
      default: return 0;
    }
  }

  /** What picking up a spirit is worth (the last one passed is the one that stays). */
  const spiritValue = (id) => (D.SPIRITS[id].good ? 1500 : -1500);

  /** Score of rolling `steps`: the tile reached, any spirit picked up on the way, and mines. */
  function rollScore(s, idx, steps, P) {
    const pos = s.players[idx].pos;
    const owl = s.players[idx].spirit && s.players[idx].spirit.id === 'owl';
    let spirit = 0;
    for (let k = 1; k <= steps; k++) {
      const i = (pos + k) % N;
      const sp = s.spirits.find((x) => x.pos === i);
      if (sp) spirit = spiritValue(sp.id);
      if (s.blocks[i] === 'mine' && !owl) return -4000 + spirit;
      if (s.blocks[i] === 'roadblock') return tileScore(s, idx, i, P) + spirit;
    }
    return tileScore(s, idx, (pos + steps) % N, P) + spirit;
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
    // Remote dice: steer onto a good tile or away from a costly one.
    if (has('remote')) {
      let expected = 0;
      let best = 2;
      for (let t = 2; t <= 12; t++) {
        const sc = rollScore(s, idx, t, P);
        expected += ODDS[t] * sc;
        if (sc > rollScore(s, idx, best, P)) best = t;
      }
      if (rollScore(s, idx, best, P) - expected > 1500) return use('remote', { value: best });
    }
    // Share the Wealth when well below average.
    if (has('share')) {
      const ids = E.alive(s);
      const avg = ids.reduce((sum, i) => sum + s.players[i].cash, 0) / ids.length;
      if (p.cash < avg * 0.6) return use('share');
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

  function districtWouldComplete(s, idx, i) {
    const lots = E.districtTiles[D.TILES[i].d];
    return lots.every((q) => q === i || s.land[q].owner === idx);
  }

  function decide(s) {
    const idx = E.getActor(s);
    if (idx === null) return null;
    const p = s.players[idx];
    const P = personality(s, idx);
    switch (E.getContext(s)) {
      case 'preRoll':
        return moneyMove(s, idx) || chooseItem(s, idx) || { type: 'roll', player: idx };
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
        if (type === 'buy') {
          const left = p.cash - E.price(i);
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

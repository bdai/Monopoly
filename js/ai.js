/*
 * Simple computer players. decide(state) returns the next action for whoever
 * must act, using the same dispatch API a human goes through.
 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const B = isNode ? require('./board.js') : root.EE.Board;
  const E = isNode ? require('./engine.js') : root.EE.Engine;
  const { SPACES, GROUPS } = B;

  const RESERVE = 150;

  const unownedCount = (s) => Object.values(s.props).filter((pr) => pr.owner === null).length;

  function groupStats(s, idx, pos) {
    const sp = SPACES[pos];
    const members = sp.type === 'property' ? GROUPS[sp.group] : sp.type === 'railroad' ? B.RAILROADS : B.UTILITIES;
    const others = members.filter((q) => q !== pos);
    const mine = others.filter((q) => s.props[q].owner === idx).length;
    const owners = new Set(others.map((q) => s.props[q].owner));
    const oneRival = owners.size === 1 && !owners.has(null) && !owners.has(idx);
    return { completes: mine === others.length, mine, blocks: oneRival, size: members.length };
  }

  /** What a property is worth to `idx`, beyond its printed price. */
  function valueFor(s, idx, pos) {
    const sp = SPACES[pos];
    const g = groupStats(s, idx, pos);
    let factor = 1;
    if (g.completes) factor += sp.type === 'property' ? 0.9 : 0.4;
    else if (g.mine > 0) factor += 0.3;
    if (g.blocks) factor += 0.4;
    return Math.round(sp.price * factor);
  }

  function shouldBuy(s, idx, pos) {
    const cash = s.players[idx].cash;
    const price = SPACES[pos].price;
    if (cash < price) return false;
    if (groupStats(s, idx, pos).completes) return true;
    return cash - price >= RESERVE;
  }

  function auctionMove(s, idx) {
    const a = s.auction;
    const cap = Math.min(valueFor(s, idx, a.pos), s.players[idx].cash - 50);
    if (cap <= a.high) return { type: 'passBid', player: idx };
    const step = a.high < 50 ? 5 : 10;
    return { type: 'bid', player: idx, amount: Math.min(cap, a.high + step) };
  }

  /**
   * How good trade `t` ({from, give, get}) is for the responder `idx`:
   * >= 0 means the bot would accept. Completing a set is worth a big bonus;
   * handing the proposer a complete set costs about as much again.
   */
  function tradeScore(s, idx, t) {
    if (s.players[idx].cash < t.get.cash) return -Infinity;
    const after = { props: {} };
    for (const k of Object.keys(s.props)) after.props[k] = { ...s.props[k] };
    t.give.props.forEach((pos) => (after.props[pos].owner = idx));
    t.get.props.forEach((pos) => (after.props[pos].owner = t.from));
    const completes = (state, who, pos) => SPACES[pos].type === 'property' && E.ownsGroup(state, who, SPACES[pos].group);

    let receive = t.give.cash + t.give.cards.length * 50;
    let lose = t.get.cash + t.get.cards.length * 50;
    for (const pos of t.give.props) {
      const price = SPACES[pos].price;
      receive += s.props[pos].mortgaged ? price * 0.45 : price;
      if (completes(after, idx, pos) && !completes(s, idx, pos)) receive += price * 0.9;
    }
    for (const pos of t.get.props) {
      const price = SPACES[pos].price;
      lose += price;
      if (completes(after, t.from, pos) && !completes(s, t.from, pos)) lose += price;
      if (completes(s, idx, pos)) lose += price; // breaking up my own set
    }
    return receive - (lose * 1.1 + 10);
  }

  const acceptTrade = (s, idx) => tradeScore(s, idx, s.trade) >= 0;

  /** Rejections of this exact request (same partner, same properties wanted). */
  function pastRejections(s, me, to, want) {
    const key = [...want].sort((a, b) => a - b).join(',');
    return (s.tradeLog || []).filter((e) => e.from === me && e.to === to && !e.accepted && e.get.join(',') === key);
  }

  /**
   * Look for a trade that completes one of my sets: the missing properties
   * must all belong to one rival. Offer a swap that completes one of theirs
   * if possible, plus enough cash to make it attractive; raise the cash a
   * little after each rejection, wait a few rounds between repeats, and give
   * up after four refusals.
   */
  function proposeTrade(s, me) {
    const log = s.tradeLog || [];
    if (log.some((e) => e.from === me && e.turn === s.turn)) return null; // one offer per turn
    const budget = Math.max(0, s.players[me].cash - RESERVE);
    const cooldown = s.players.length * 3;
    let best = null;

    for (const g of B.GROUP_ORDER) {
      const members = GROUPS[g];
      const want = members.filter((q) => s.props[q].owner !== me);
      if (!want.length || want.length === members.length) continue;
      const owners = new Set(want.map((q) => s.props[q].owner));
      if (owners.size !== 1 || owners.has(null)) continue;
      const to = [...owners][0];
      if (!want.every((q) => E.tradeable(s, to, q))) continue;
      const rejected = pastRejections(s, me, to, want);
      if (rejected.length >= 4) continue;
      if (rejected.length && s.turn - rejected[rejected.length - 1].turn < cooldown) continue;

      // A swap: properties of mine that are the only thing stopping them from a set.
      let give = [];
      for (const h of B.GROUP_ORDER) {
        if (h === g) continue;
        const theirMissing = GROUPS[h].filter((q) => s.props[q].owner !== to);
        if (theirMissing.length && theirMissing.length < GROUPS[h].length
            && theirMissing.every((q) => s.props[q].owner === me && E.tradeable(s, me, q))) {
          give = theirMissing;
          break;
        }
      }

      const wantValue = want.reduce((sum, q) => sum + SPACES[q].price, 0);
      const offer = (cash) => ({ from: me, to, give: { props: give, cash, cards: [] }, get: { props: want, cash: 0, cards: [] } });
      let cash = 0;
      while (cash <= budget && tradeScore(s, to, offer(cash)) < 0) cash += 10;
      if (cash > budget) continue;
      cash = Math.min(budget, cash + rejected.length * Math.round(wantValue * 0.02) * 10);
      if (cash > wantValue * 3) continue; // not worth it
      const o = offer(cash);
      if (E.tradeError(s, me, o)) continue;
      if (!best || wantValue > best.value) best = { value: wantValue, offer: o };
    }
    if (!best) return null;
    const { to, give, get } = best.offer;
    return { type: 'proposeTrade', player: me, offer: { to, give, get } };
  }

  function manage(s, idx) {
    const cash = s.players[idx].cash;
    const owned = E.ownedBy(s, idx);
    // 1. Free up complete sets so they can be built on.
    for (const pos of owned) {
      const sp = SPACES[pos];
      if (sp.type === 'property' && E.ownsGroup(s, idx, sp.group) && !E.unmortgageError(s, idx, pos)
          && cash - E.unmortgageCost(pos) >= RESERVE) {
        return { type: 'unmortgage', player: idx, pos };
      }
    }
    // 2. Build, cheapest-to-upgrade first.
    const buildable = owned
      .filter((pos) => !E.buildError(s, idx, pos) && cash - SPACES[pos].houseCost >= RESERVE)
      .sort((a, b) => s.props[a].houses - s.props[b].houses || SPACES[b].price - SPACES[a].price);
    if (buildable.length) return { type: 'build', player: idx, pos: buildable[0] };
    // 3. Pay off other mortgages when comfortably rich.
    for (const pos of owned) {
      if (!E.unmortgageError(s, idx, pos) && cash - E.unmortgageCost(pos) >= 500) {
        return { type: 'unmortgage', player: idx, pos };
      }
    }
    return null;
  }

  function raiseFunds(s, idx) {
    const debt = s.debts[0];
    if (s.players[idx].cash >= debt.amount) return { type: 'payDebt', player: idx };
    if (E.liquidationValue(s, idx) < debt.amount) return { type: 'declareBankruptcy', player: idx };
    const owned = E.ownedBy(s, idx);
    // Mortgage loose properties first (cheapest, least useful), then sell buildings.
    const mortgageable = owned
      .filter((pos) => !E.mortgageError(s, idx, pos))
      .sort((a, b) => {
        const fa = SPACES[a].type === 'property' && E.ownsGroup(s, idx, SPACES[a].group) ? 1 : 0;
        const fb = SPACES[b].type === 'property' && E.ownsGroup(s, idx, SPACES[b].group) ? 1 : 0;
        return fa - fb || SPACES[a].price - SPACES[b].price;
      });
    if (mortgageable.length) return { type: 'mortgage', player: idx, pos: mortgageable[0] };
    const sellable = owned.filter((pos) => !E.sellError(s, idx, pos));
    if (sellable.length) return { type: 'sell', player: idx, pos: sellable[0] };
    return { type: 'declareBankruptcy', player: idx };
  }

  function decide(s) {
    const idx = E.getActor(s);
    if (idx === null) return null;
    const p = s.players[idx];
    switch (E.getContext(s)) {
      case 'debt':
        return raiseFunds(s, idx);
      case 'auction':
        return auctionMove(s, idx);
      case 'trade':
        return { type: 'respondTrade', player: idx, accept: acceptTrade(s, idx) };
      case 'buy':
        return { type: shouldBuy(s, idx, s.pendingBuy) ? 'buy' : 'declineBuy', player: idx };
      case 'preRoll':
        if (p.inJail) {
          const early = unownedCount(s) > 8;
          if (early && p.jailCards.length) return { type: 'useJailCard', player: idx };
          if (early && p.cash > 300) return { type: 'payJailFine', player: idx };
        }
        return { type: 'roll', player: idx };
      case 'postRoll':
        return proposeTrade(s, idx) || manage(s, idx) || { type: 'endTurn', player: idx };
      default:
        return null;
    }
  }

  const AI = { decide, valueFor, tradeScore, proposeTrade };
  if (isNode) module.exports = AI;
  else (root.EE = root.EE || {}).AI = AI;
})(this);

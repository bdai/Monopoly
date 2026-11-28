/*
 * Game engine: the full rule set as a state machine.
 *
 * The whole game lives in one plain JSON object (`state`), so it can be saved,
 * restored and simulated. Every change goes through dispatch(state, action),
 * and only the player returned by getActor(state) may act.
 *
 * Log lines and card text use placeholders that the UI resolves with the
 * active theme: {p:N} player, {s:N} space, {$:N} money, {deck:x}, {card:id}.
 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const B = isNode ? require('./board.js') : root.EE.Board;
  const { SPACES, RULES, RAILROADS, UTILITIES, GROUPS, CARDS, CARD_BY_ID } = B;

  const OWNABLE = new Set(['property', 'railroad', 'utility']);
  const isOwnable = (pos) => OWNABLE.has(SPACES[pos] && SPACES[pos].type);

  /* ---------- randomness (seeded, stored in state so saves replay) ---------- */

  function random(s) {
    let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const die = (s) => 1 + Math.floor(random(s) * 6);
  function shuffle(s, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(random(s) * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function log(s, text) {
    s.logSeq += 1;
    s.log.push({ n: s.logSeq, text });
    if (s.log.length > 300) s.log.shift();
  }

  /* ---------- setup ---------- */

  function createGame(opts) {
    if (!opts.players || opts.players.length < 2 || opts.players.length > 8) {
      throw new Error('A game needs 2 to 8 players');
    }
    const seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 4294967296);
    const s = {
      version: 1,
      themeId: opts.themeId,
      rng: seed >>> 0,
      players: opts.players.map((p, i) => ({
        id: i,
        name: p.name,
        isBot: !!p.isBot,
        token: p.token,
        color: p.color,
        cash: RULES.startCash,
        pos: 0,
        inJail: false,
        jailTurns: 0,
        jailCards: [],
        bankrupt: false,
      })),
      props: {},
      bank: { houses: RULES.houses, hotels: RULES.hotels },
      decks: {},
      current: 0,
      phase: 'preRoll',
      dice: null,
      doublesCount: 0,
      extraRoll: false,
      pendingBuy: null,
      debts: [],
      auction: null,
      trade: null,
      pendingAuctions: [],
      tradeLog: [],
      lastCard: null,
      lastLanded: null,
      moves: [],
      turn: 1,
      winner: null,
      log: [],
      logSeq: 0,
    };
    SPACES.forEach((_, i) => {
      if (isOwnable(i)) s.props[i] = { owner: null, houses: 0, mortgaged: false };
    });
    for (const deck of ['chance', 'chest']) {
      s.decks[deck] = shuffle(s, CARDS.filter((c) => c.deck === deck).map((c) => c.id));
    }
    s.current = Math.floor(random(s) * s.players.length);
    log(s, `{p:${s.current}} goes first.`);
    return s;
  }

  /* ---------- queries ---------- */

  function getContext(s) {
    if (s.phase === 'gameOver') return 'gameOver';
    if (s.debts.length) return 'debt';
    if (s.auction) return 'auction';
    if (s.trade) return 'trade';
    return s.phase; // preRoll | buy | postRoll
  }

  function getActor(s) {
    switch (getContext(s)) {
      case 'gameOver': return null;
      case 'debt': return s.debts[0].debtor;
      case 'auction': return s.auction.bidders[s.auction.turn];
      case 'trade': return s.trade.to;
      default: return s.current;
    }
  }

  const ownedBy = (s, idx) => Object.keys(s.props).map(Number).filter((pos) => s.props[pos].owner === idx);
  const groupOf = (pos) => GROUPS[SPACES[pos].group];
  const ownsGroup = (s, idx, group) => GROUPS[group].every((q) => s.props[q].owner === idx);
  const activePlayers = (s) => s.players.filter((p) => !p.bankrupt).map((p) => p.id);
  const mortgageValue = (pos) => SPACES[pos].price / 2;
  // Integer maths (percent) avoids float errors like 200 * 1.1 = 220.00000000000003.
  const interestPct = Math.round(RULES.mortgageInterest * 100);
  const interestOnly = (pos) => Math.ceil((mortgageValue(pos) * interestPct) / 100);
  const unmortgageCost = (pos) => mortgageValue(pos) + interestOnly(pos);
  const groupHasBuildings = (s, pos) =>
    SPACES[pos].type === 'property' && groupOf(pos).some((q) => s.props[q].houses > 0);

  function buildingValue(s, pos) {
    const pr = s.props[pos];
    return SPACES[pos].type === 'property' ? (pr.houses * SPACES[pos].houseCost) / 2 : 0;
  }

  /** Cash a player could raise by selling every building and mortgaging everything. */
  function liquidationValue(s, idx) {
    let total = s.players[idx].cash;
    for (const pos of ownedBy(s, idx)) {
      total += buildingValue(s, pos);
      if (!s.props[pos].mortgaged) total += mortgageValue(pos);
    }
    return total;
  }

  function netWorth(s, idx) {
    let total = s.players[idx].cash;
    for (const pos of ownedBy(s, idx)) {
      const sp = SPACES[pos];
      const pr = s.props[pos];
      total += pr.mortgaged ? sp.price - mortgageValue(pos) : sp.price;
      if (sp.type === 'property') total += pr.houses * sp.houseCost;
    }
    return total;
  }

  function calcRent(s, pos, mod) {
    const sp = SPACES[pos];
    const pr = s.props[pos];
    const owner = pr.owner;
    if (sp.type === 'property') {
      if (pr.houses > 0) return sp.rent[pr.houses];
      return ownsGroup(s, owner, sp.group) ? sp.rent[0] * 2 : sp.rent[0];
    }
    if (sp.type === 'railroad') {
      const n = RAILROADS.filter((q) => s.props[q].owner === owner).length;
      return RULES.railRent[n - 1] * (mod === 'rail2x' ? 2 : 1);
    }
    // utility
    const n = UTILITIES.filter((q) => s.props[q].owner === owner).length;
    let roll = s.dice ? s.dice[0] + s.dice[1] : 7;
    let mult = RULES.utilityMultiplier[n - 1];
    if (mod === 'util10x') {
      const d = [die(s), die(s)];
      roll = d[0] + d[1];
      mult = 10;
      log(s, `Rolled ${d[0]} + ${d[1]} for the utility fee.`);
    }
    return roll * mult;
  }

  /** Whether a player may currently build / sell / mortgage. */
  function canManage(s, idx) {
    const ctx = getContext(s);
    if (ctx === 'debt') return s.debts[0].debtor === idx;
    if (ctx === 'preRoll' || ctx === 'postRoll' || ctx === 'buy') return s.current === idx;
    return false;
  }

  function buildError(s, idx, pos) {
    const sp = SPACES[pos];
    if (!sp || sp.type !== 'property') return 'Only properties can have buildings.';
    const pr = s.props[pos];
    if (pr.owner !== idx) return 'You do not own this.';
    if (!ownsGroup(s, idx, sp.group)) return 'You must own the whole set to build.';
    const group = GROUPS[sp.group];
    if (group.some((q) => s.props[q].mortgaged)) return 'Pay off the mortgages in this set first.';
    if (pr.houses >= 5) return 'Already has a hotel.';
    if (pr.houses > Math.min(...group.map((q) => s.props[q].houses))) return 'Build evenly across the set.';
    if (pr.houses === 4) {
      if (s.bank.hotels < 1) return 'The bank has no hotels left.';
    } else if (s.bank.houses < 1) return 'The bank has no houses left.';
    if (s.players[idx].cash < sp.houseCost) return 'Not enough cash.';
    return '';
  }

  function sellError(s, idx, pos) {
    const sp = SPACES[pos];
    if (!sp || sp.type !== 'property') return 'No buildings here.';
    const pr = s.props[pos];
    if (pr.owner !== idx) return 'You do not own this.';
    if (pr.houses === 0) return 'No buildings to sell.';
    if (pr.houses < Math.max(...groupOf(pos).map((q) => s.props[q].houses))) return 'Sell evenly across the set.';
    return '';
  }

  function mortgageError(s, idx, pos) {
    if (!isOwnable(pos)) return 'Cannot be mortgaged.';
    const pr = s.props[pos];
    if (pr.owner !== idx) return 'You do not own this.';
    if (pr.mortgaged) return 'Already mortgaged.';
    if (groupHasBuildings(s, pos)) return 'Sell all buildings in this set first.';
    return '';
  }

  function unmortgageError(s, idx, pos) {
    if (!isOwnable(pos)) return 'Not a property.';
    const pr = s.props[pos];
    if (pr.owner !== idx) return 'You do not own this.';
    if (!pr.mortgaged) return 'Not mortgaged.';
    if (s.players[idx].cash < unmortgageCost(pos)) return 'Not enough cash.';
    return '';
  }

  /** Property can be traded only when no set it belongs to has buildings. */
  const tradeable = (s, idx, pos) => isOwnable(pos) && s.props[pos].owner === idx && !groupHasBuildings(s, pos);

  function tradeError(s, from, offer) {
    const to = offer.to;
    if (to === from || !s.players[to] || s.players[to].bankrupt) return 'Choose another active player.';
    const side = (who, part) => {
      const pl = s.players[who];
      const props = part.props || [];
      const cash = part.cash || 0;
      const cards = part.cards || [];
      if (!Number.isInteger(cash) || cash < 0) return 'Cash must be a whole, positive number.';
      if (cash > pl.cash) return `${pl.name} does not have that much cash.`;
      if (new Set(props).size !== props.length) return 'Duplicate property in trade.';
      for (const pos of props) if (!tradeable(s, who, pos)) return 'A chosen property cannot be traded (sell its set\'s buildings first).';
      const have = [...pl.jailCards];
      for (const c of cards) {
        const i = have.indexOf(c);
        if (i < 0) return 'Invalid get-out-of-jail card.';
        have.splice(i, 1);
      }
      return '';
    };
    const e = side(from, offer.give) || side(to, offer.get);
    if (e) return e;
    const empty = (p) => !(p.props || []).length && !(p.cash || 0) && !(p.cards || []).length;
    if (empty(offer.give) && empty(offer.get)) return 'The trade is empty.';
    return '';
  }

  /* ---------- money ---------- */

  /** Transfer money; if the payer is short, a debt is queued for them to settle. */
  function pay(s, from, to, amount) {
    if (amount <= 0) return;
    if (from === null) {
      s.players[to].cash += amount;
      return;
    }
    const p = s.players[from];
    if (p.cash >= amount) {
      p.cash -= amount;
      if (to !== null) s.players[to].cash += amount;
    } else {
      s.debts.push({ debtor: from, creditor: to, amount });
      log(s, `{p:${from}} is short and must raise {$:${amount - p.cash}} more.`);
    }
  }

  /* ---------- movement ---------- */

  function passGo(s, idx) {
    s.players[idx].cash += RULES.goSalary;
    log(s, `{p:${idx}} passes {s:0} and collects {$:${RULES.goSalary}}.`);
  }

  /** Movements made by the last action, in order, so the UI can animate them. */
  function recordMove(s, idx, from, to, kind) {
    (s.moves = s.moves || []).push({ player: idx, from, to, kind });
  }

  function moveBy(s, idx, steps) {
    const p = s.players[idx];
    const to = (((p.pos + steps) % 40) + 40) % 40;
    if (steps > 0 && to < p.pos) passGo(s, idx);
    recordMove(s, idx, p.pos, to, 'walk');
    p.pos = to;
    land(s, idx);
  }

  function moveTo(s, idx, dest, mod) {
    const p = s.players[idx];
    if (dest < p.pos) passGo(s, idx);
    recordMove(s, idx, p.pos, dest, 'walk');
    p.pos = dest;
    land(s, idx, mod);
  }

  function sendToJail(s, idx) {
    const p = s.players[idx];
    recordMove(s, idx, p.pos, RULES.jailPos, 'jump');
    p.pos = RULES.jailPos;
    p.inJail = true;
    p.jailTurns = 0;
    if (idx === s.current) {
      s.extraRoll = false;
      s.doublesCount = 0;
    }
    s.lastLanded = RULES.jailPos;
    log(s, `{p:${idx}} goes to {s:${RULES.jailPos}}.`);
  }

  function land(s, idx, mod) {
    const p = s.players[idx];
    const pos = p.pos;
    const sp = SPACES[pos];
    s.lastLanded = pos;
    log(s, `{p:${idx}} lands on {s:${pos}}.`);
    switch (sp.type) {
      case 'property':
      case 'railroad':
      case 'utility': {
        const pr = s.props[pos];
        if (pr.owner === null) {
          s.phase = 'buy';
          s.pendingBuy = pos;
          return;
        }
        if (pr.owner === idx) return;
        if (pr.mortgaged) {
          log(s, `{s:${pos}} is mortgaged, so no rent is due.`);
          return;
        }
        const rent = calcRent(s, pos, mod);
        log(s, `{p:${idx}} pays {p:${pr.owner}} {$:${rent}} rent.`);
        pay(s, idx, pr.owner, rent);
        return;
      }
      case 'tax':
        log(s, `{p:${idx}} pays {$:${sp.amount}} to the bank.`);
        pay(s, idx, null, sp.amount);
        return;
      case 'chance':
      case 'chest':
        drawCard(s, idx, sp.type);
        return;
      case 'gotojail':
        sendToJail(s, idx);
        return;
      default:
        return; // go, jail (just visiting), parking
    }
  }

  function drawCard(s, idx, deckName) {
    const deck = s.decks[deckName];
    const id = deck.shift();
    const card = CARD_BY_ID[id];
    if (card.effect.type !== 'jailFree') deck.push(id); // jail cards are kept until used
    s.lastCard = { id, deck: deckName, player: idx, turn: s.turn };
    log(s, `{p:${idx}} draws {deck:${deckName}}: “{card:${id}}”`);
    applyCard(s, idx, card);
  }

  function applyCard(s, idx, card) {
    const p = s.players[idx];
    const e = card.effect;
    const others = activePlayers(s).filter((i) => i !== idx);
    switch (e.type) {
      case 'advance':
        moveTo(s, idx, e.to);
        break;
      case 'nearest': {
        const list = e.kind === 'railroad' ? RAILROADS : UTILITIES;
        const dest = list.find((q) => q > p.pos);
        moveTo(s, idx, dest === undefined ? list[0] : dest, e.kind === 'railroad' ? 'rail2x' : 'util10x');
        break;
      }
      case 'back':
        recordMove(s, idx, p.pos, (p.pos - e.n + 40) % 40, 'back');
        p.pos = (p.pos - e.n + 40) % 40;
        land(s, idx);
        break;
      case 'jail':
        sendToJail(s, idx);
        break;
      case 'jailFree':
        p.jailCards.push(card.deck);
        break;
      case 'money':
        if (e.amount > 0) p.cash += e.amount;
        else pay(s, idx, null, -e.amount);
        break;
      case 'payEach':
        others.forEach((o) => pay(s, idx, o, e.amount));
        break;
      case 'collectEach':
        others.forEach((o) => pay(s, o, idx, e.amount));
        break;
      case 'repairs': {
        let houses = 0;
        let hotels = 0;
        for (const pos of ownedBy(s, idx)) {
          const h = s.props[pos].houses;
          if (h === 5) hotels++;
          else houses += h;
        }
        const total = houses * e.house + hotels * e.hotel;
        if (total > 0) {
          log(s, `{p:${idx}} has ${houses} house(s) and ${hotels} hotel(s): pays {$:${total}}.`);
          pay(s, idx, null, total);
        }
        break;
      }
    }
  }

  function releaseFromJail(p) {
    p.inJail = false;
    p.jailTurns = 0;
  }

  function finishMove(s) {
    if (s.phase === 'moving') s.phase = s.extraRoll ? 'preRoll' : 'postRoll';
  }

  function advance(s, idx, steps) {
    s.phase = 'moving';
    moveBy(s, idx, steps);
    finishMove(s);
  }

  function doRoll(s) {
    const idx = s.current;
    const p = s.players[idx];
    const d = [die(s), die(s)];
    s.dice = d;
    const total = d[0] + d[1];
    const dbl = d[0] === d[1];
    log(s, `{p:${idx}} rolls ${d[0]} + ${d[1]}${dbl ? ' — doubles!' : ''}`);

    if (p.inJail) {
      s.extraRoll = false; // leaving jail on doubles does not earn another roll
      if (dbl) {
        releaseFromJail(p);
        log(s, `{p:${idx}} rolled doubles and leaves {s:${RULES.jailPos}}.`);
        return advance(s, idx, total);
      }
      p.jailTurns += 1;
      if (p.jailTurns >= RULES.maxJailTurns) {
        log(s, `Third try without doubles: {p:${idx}} must pay {$:${RULES.jailFine}} and move.`);
        releaseFromJail(p);
        pay(s, idx, null, RULES.jailFine);
        return advance(s, idx, total);
      }
      log(s, `{p:${idx}} stays in {s:${RULES.jailPos}} (attempt ${p.jailTurns} of ${RULES.maxJailTurns}).`);
      s.phase = 'postRoll';
      return;
    }

    if (dbl) {
      s.doublesCount += 1;
      if (s.doublesCount >= 3) {
        log(s, `Three doubles in a row! {p:${idx}} is caught speeding.`);
        sendToJail(s, idx);
        s.phase = 'postRoll';
        return;
      }
    }
    s.extraRoll = dbl;
    advance(s, idx, total);
  }

  /* ---------- auctions ---------- */

  function startAuction(s, pos, fromLanding) {
    const order = [];
    for (let k = 0; k < s.players.length; k++) {
      const i = (s.current + k) % s.players.length;
      if (!s.players[i].bankrupt) order.push(i);
    }
    s.auction = { pos, bidders: order, turn: 0, high: 0, highBidder: null, fromLanding };
    log(s, `{s:${pos}} goes up for auction.`);
  }

  function checkAuctionEnd(s) {
    const a = s.auction;
    const done = a.bidders.length === 0 || (a.bidders.length === 1 && a.highBidder === a.bidders[0]);
    if (!done) return;
    s.auction = null;
    if (a.highBidder !== null) {
      s.players[a.highBidder].cash -= a.high;
      s.props[a.pos].owner = a.highBidder;
      log(s, `{p:${a.highBidder}} wins {s:${a.pos}} at auction for {$:${a.high}}.`);
    } else {
      log(s, `No bids. {s:${a.pos}} stays with the bank.`);
    }
    if (a.fromLanding) {
      s.phase = 'moving';
      finishMove(s);
    }
  }

  /* ---------- bankruptcy ---------- */

  function bankrupt(s, idx, creditor) {
    const p = s.players[idx];
    log(s, `{p:${idx}} is bankrupt${creditor === null ? ' to the bank' : ` to {p:${creditor}}`}!`);
    const owned = ownedBy(s, idx);
    // Buildings go back to the bank at half price.
    for (const pos of owned) {
      const pr = s.props[pos];
      if (pr.houses > 0) {
        p.cash += buildingValue(s, pos);
        if (pr.houses === 5) s.bank.hotels += 1;
        else s.bank.houses += pr.houses;
        pr.houses = 0;
      }
    }
    s.debts = s.debts.filter((d) => d.debtor !== idx);
    s.debts.forEach((d) => {
      if (d.creditor === idx) d.creditor = null;
    });

    if (creditor !== null) {
      const c = s.players[creditor];
      c.cash += p.cash;
      c.jailCards.push(...p.jailCards);
      for (const pos of owned) {
        s.props[pos].owner = creditor;
        if (s.props[pos].mortgaged) {
          log(s, `{p:${creditor}} pays {$:${interestOnly(pos)}} interest on mortgaged {s:${pos}}.`);
          pay(s, creditor, null, interestOnly(pos));
        }
      }
    } else {
      for (const pos of owned) {
        s.props[pos].owner = null;
        s.props[pos].mortgaged = false;
        s.pendingAuctions.push(pos); // the bank auctions everything off
      }
      for (const deck of p.jailCards) {
        const id = CARDS.find((c) => c.deck === deck && c.effect.type === 'jailFree').id;
        s.decks[deck].push(id);
      }
    }
    p.cash = 0;
    p.jailCards = [];
    p.bankrupt = true;
    p.inJail = false;

    if (s.trade && (s.trade.from === idx || s.trade.to === idx)) s.trade = null;

    const left = activePlayers(s);
    if (left.length === 1) {
      s.phase = 'gameOver';
      s.winner = left[0];
      s.debts = [];
      s.auction = null;
      s.trade = null;
      s.pendingAuctions = [];
      log(s, `{p:${left[0]}} wins the game!`);
      return;
    }
    if (idx === s.current) nextTurn(s);
  }

  function nextTurn(s) {
    let n = s.current;
    do n = (n + 1) % s.players.length;
    while (s.players[n].bankrupt);
    s.current = n;
    s.phase = 'preRoll';
    s.extraRoll = false;
    s.doublesCount = 0;
    s.pendingBuy = null;
    s.turn += 1;
    log(s, `— {p:${n}}'s turn —`);
  }

  /* ---------- after every action ---------- */

  function settle(s) {
    if (s.phase === 'gameOver') return;
    // Debts are paid automatically as soon as the debtor has the cash.
    while (s.debts.length) {
      const d = s.debts[0];
      const p = s.players[d.debtor];
      if (p.cash < d.amount) break;
      p.cash -= d.amount;
      if (d.creditor !== null) s.players[d.creditor].cash += d.amount;
      log(s, `{p:${d.debtor}} settles a debt of {$:${d.amount}}${d.creditor !== null ? ` with {p:${d.creditor}}` : ''}.`);
      s.debts.shift();
    }
    if (!s.debts.length && !s.auction && !s.trade && s.pendingAuctions.length) {
      startAuction(s, s.pendingAuctions.shift(), false);
    }
  }

  /* ---------- actions ---------- */

  function handle(s, a) {
    const actor = getActor(s);
    if (actor === null) return 'The game is over.';
    if (a.player !== undefined && a.player !== actor) return 'It is not your move.';
    const ctx = getContext(s);
    const p = s.players[actor];

    switch (a.type) {
      case 'roll':
        if (ctx !== 'preRoll') return 'You cannot roll now.';
        doRoll(s);
        return '';

      case 'payJailFine':
        if (ctx !== 'preRoll' || !p.inJail) return 'You are not in jail.';
        if (p.cash < RULES.jailFine) return 'Not enough cash.';
        p.cash -= RULES.jailFine;
        releaseFromJail(p);
        log(s, `{p:${actor}} pays {$:${RULES.jailFine}} to leave {s:${RULES.jailPos}}.`);
        return '';

      case 'useJailCard': {
        if (ctx !== 'preRoll' || !p.inJail) return 'You are not in jail.';
        if (!p.jailCards.length) return 'You have no get-out-of-jail card.';
        const deck = p.jailCards.shift();
        s.decks[deck].push(CARDS.find((c) => c.deck === deck && c.effect.type === 'jailFree').id);
        releaseFromJail(p);
        log(s, `{p:${actor}} uses a card to leave {s:${RULES.jailPos}}.`);
        return '';
      }

      case 'buy': {
        if (ctx !== 'buy') return 'Nothing to buy.';
        const pos = s.pendingBuy;
        const price = SPACES[pos].price;
        if (p.cash < price) return 'Not enough cash — mortgage or sell to raise it, or auction it.';
        p.cash -= price;
        s.props[pos].owner = actor;
        s.pendingBuy = null;
        log(s, `{p:${actor}} buys {s:${pos}} for {$:${price}}.`);
        s.phase = 'moving';
        finishMove(s);
        return '';
      }

      case 'declineBuy': {
        if (ctx !== 'buy') return 'Nothing to decline.';
        const pos = s.pendingBuy;
        s.pendingBuy = null;
        s.phase = 'moving';
        log(s, `{p:${actor}} declines to buy {s:${pos}}.`);
        startAuction(s, pos, true);
        return '';
      }

      case 'bid': {
        if (ctx !== 'auction') return 'No auction running.';
        const amt = a.amount;
        if (!Number.isInteger(amt) || amt <= s.auction.high) return 'Bid must be higher than the current bid.';
        if (amt > p.cash) return 'You cannot bid more than your cash.';
        s.auction.high = amt;
        s.auction.highBidder = actor;
        log(s, `{p:${actor}} bids {$:${amt}}.`);
        s.auction.turn = (s.auction.turn + 1) % s.auction.bidders.length;
        checkAuctionEnd(s);
        return '';
      }

      case 'passBid': {
        if (ctx !== 'auction') return 'No auction running.';
        const au = s.auction;
        au.bidders.splice(au.turn, 1);
        if (au.turn >= au.bidders.length) au.turn = 0;
        log(s, `{p:${actor}} drops out of the auction.`);
        checkAuctionEnd(s);
        return '';
      }

      case 'build': {
        if (!canManage(s, actor) || ctx === 'debt') return 'You cannot build right now.';
        const err = buildError(s, actor, a.pos);
        if (err) return err;
        const pr = s.props[a.pos];
        p.cash -= SPACES[a.pos].houseCost;
        if (pr.houses === 4) {
          s.bank.hotels -= 1;
          s.bank.houses += 4;
        } else s.bank.houses -= 1;
        pr.houses += 1;
        log(s, `{p:${actor}} builds a ${pr.houses === 5 ? 'hotel' : 'house'} on {s:${a.pos}}.`);
        return '';
      }

      case 'sell': {
        if (!canManage(s, actor)) return 'You cannot sell right now.';
        const err = sellError(s, actor, a.pos);
        if (err) return err;
        const pr = s.props[a.pos];
        const half = SPACES[a.pos].houseCost / 2;
        let refund = half;
        if (pr.houses === 5) {
          s.bank.hotels += 1;
          if (s.bank.houses >= 4) {
            s.bank.houses -= 4;
            pr.houses = 4;
          } else {
            // Housing shortage: the hotel can't be broken into houses, so all of it is sold.
            refund += 4 * half;
            pr.houses = 0;
          }
        } else {
          s.bank.houses += 1;
          pr.houses -= 1;
        }
        p.cash += refund;
        log(s, `{p:${actor}} sells a building on {s:${a.pos}} for {$:${refund}}.`);
        return '';
      }

      case 'mortgage': {
        if (!canManage(s, actor)) return 'You cannot mortgage right now.';
        const err = mortgageError(s, actor, a.pos);
        if (err) return err;
        s.props[a.pos].mortgaged = true;
        p.cash += mortgageValue(a.pos);
        log(s, `{p:${actor}} mortgages {s:${a.pos}} for {$:${mortgageValue(a.pos)}}.`);
        return '';
      }

      case 'unmortgage': {
        if (!canManage(s, actor) || ctx === 'debt') return 'You cannot unmortgage right now.';
        const err = unmortgageError(s, actor, a.pos);
        if (err) return err;
        const cost = unmortgageCost(a.pos);
        s.props[a.pos].mortgaged = false;
        p.cash -= cost;
        log(s, `{p:${actor}} pays off the mortgage on {s:${a.pos}} for {$:${cost}}.`);
        return '';
      }

      case 'proposeTrade': {
        if (ctx !== 'preRoll' && ctx !== 'postRoll') return 'You can only trade before or after rolling.';
        const o = a.offer || {};
        const offer = {
          to: o.to,
          give: { props: [...((o.give && o.give.props) || [])], cash: (o.give && o.give.cash) || 0, cards: [...((o.give && o.give.cards) || [])] },
          get: { props: [...((o.get && o.get.props) || [])], cash: (o.get && o.get.cash) || 0, cards: [...((o.get && o.get.cards) || [])] },
        };
        const err = tradeError(s, actor, offer);
        if (err) return err;
        s.trade = { from: actor, ...offer };
        log(s, `{p:${actor}} proposes a trade to {p:${offer.to}}.`);
        return '';
      }

      case 'respondTrade': {
        if (ctx !== 'trade') return 'No trade to answer.';
        const t = s.trade;
        s.trade = null;
        // Remembered so bots don't repeat an offer that was just turned down.
        s.tradeLog = (s.tradeLog || []).slice(-29);
        s.tradeLog.push({ from: t.from, to: t.to, get: [...t.get.props].sort((x, y) => x - y), accepted: !!a.accept, turn: s.turn });
        if (!a.accept) {
          log(s, `{p:${t.to}} rejects the trade.`);
          return '';
        }
        const err = tradeError(s, t.from, t);
        if (err) {
          log(s, `The trade is no longer valid: ${err}`);
          return '';
        }
        const move = (from, to, part) => {
          s.players[from].cash -= part.cash;
          s.players[to].cash += part.cash;
          for (const c of part.cards) {
            s.players[from].jailCards.splice(s.players[from].jailCards.indexOf(c), 1);
            s.players[to].jailCards.push(c);
          }
          for (const pos of part.props) s.props[pos].owner = to;
        };
        move(t.from, t.to, t.give);
        move(t.to, t.from, t.get);
        log(s, `{p:${t.to}} accepts the trade with {p:${t.from}}.`);
        // Whoever receives a mortgaged property pays 10% interest right away.
        const interest = (who, props) =>
          props.filter((pos) => s.props[pos].mortgaged).forEach((pos) => {
            log(s, `{p:${who}} pays {$:${interestOnly(pos)}} interest on mortgaged {s:${pos}}.`);
            pay(s, who, null, interestOnly(pos));
          });
        interest(t.to, t.give.props);
        interest(t.from, t.get.props);
        return '';
      }

      case 'payDebt': {
        if (ctx !== 'debt') return 'You have no debt.';
        if (p.cash < s.debts[0].amount) return 'Not enough cash yet.';
        return ''; // settle() pays it
      }

      case 'declareBankruptcy': {
        if (ctx !== 'debt') return 'You have no debt.';
        const d = s.debts[0];
        if (liquidationValue(s, actor) >= d.amount) return 'You can still raise enough by selling buildings and mortgaging.';
        bankrupt(s, actor, d.creditor);
        return '';
      }

      case 'endTurn':
        if (ctx !== 'postRoll') return ctx === 'preRoll' ? 'Roll the dice first.' : 'Finish the current step first.';
        nextTurn(s);
        return '';

      default:
        return `Unknown action: ${a.type}`;
    }
  }

  function dispatch(s, action) {
    s.moves = [];
    const error = handle(s, action);
    if (error) return { ok: false, error };
    settle(s);
    return { ok: true };
  }

  const Engine = {
    createGame,
    dispatch,
    getActor,
    getContext,
    ownedBy,
    ownsGroup,
    groupOf,
    isOwnable,
    calcRent,
    canManage,
    buildError,
    sellError,
    mortgageError,
    unmortgageError,
    tradeable,
    tradeError,
    mortgageValue,
    unmortgageCost,
    interestOnly,
    liquidationValue,
    netWorth,
    activePlayers,
  };

  if (isNode) module.exports = Engine;
  else (root.EE = root.EE || {}).Engine = Engine;
})(this);

/*
 * Targeted checks for individual rules. Run: node tests/rules.js
 */
'use strict';
const assert = require('assert');
const B = require('../js/board.js');
const E = require('../js/engine.js');

// Same generator as the engine, used to find an rng state that rolls given dice.
function rand(st) {
  let t = (st.v = (st.v + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function forceDice(s, a, b) {
  for (let seed = 0; seed < 1e6; seed++) {
    const st = { v: seed };
    if (1 + Math.floor(rand(st) * 6) === a && 1 + Math.floor(rand(st) * 6) === b) {
      s.rng = seed;
      return;
    }
  }
  throw new Error('no seed');
}
function game(n = 3) {
  const s = E.createGame({ themeId: 't', seed: 1, players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, token: 'x', color: '#000' })) });
  s.current = 0;
  return s;
}
const ok = (r) => assert(r.ok, r.error);
let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ✓', name);
}

test('passing start pays salary; buying works', () => {
  const s = game();
  s.players[0].pos = 36;
  forceDice(s, 2, 3); // 36 + 5 = 1
  ok(E.dispatch(s, { type: 'roll' }));
  assert.strictEqual(s.players[0].pos, 1);
  assert.strictEqual(s.players[0].cash, 1700);
  assert.strictEqual(E.getContext(s), 'buy');
  ok(E.dispatch(s, { type: 'buy' }));
  assert.strictEqual(s.props[1].owner, 0);
  assert.strictEqual(s.players[0].cash, 1640);
  assert.strictEqual(E.getContext(s), 'postRoll');
});

test('full set doubles unimproved rent; houses use the rent table', () => {
  const s = game();
  s.props[1].owner = 1;
  s.props[3].owner = 1;
  forceDice(s, 1, 2); // 0 -> 3
  ok(E.dispatch(s, { type: 'roll' }));
  assert.strictEqual(s.players[0].cash, 1500 - 8);
  assert.strictEqual(s.players[1].cash, 1508);
  s.props[3].houses = 2;
  assert.strictEqual(E.calcRent(s, 3), 60);
});

test('declining starts an auction; highest bidder wins', () => {
  const s = game();
  forceDice(s, 3, 3); // 0 -> 6, doubles
  ok(E.dispatch(s, { type: 'roll' }));
  ok(E.dispatch(s, { type: 'declineBuy' }));
  assert.strictEqual(E.getContext(s), 'auction');
  ok(E.dispatch(s, { type: 'bid', amount: 10 }));   // P0
  ok(E.dispatch(s, { type: 'bid', amount: 20 }));   // P1
  ok(E.dispatch(s, { type: 'passBid' }));           // P2
  ok(E.dispatch(s, { type: 'passBid' }));           // P0
  assert.strictEqual(s.props[6].owner, 1);
  assert.strictEqual(s.players[1].cash, 1480);
  assert.strictEqual(E.getContext(s), 'preRoll', 'doubles: P0 rolls again');
  assert.strictEqual(s.current, 0);
});

test('three doubles in a row go to jail', () => {
  const s = game();
  for (let i = 0; i < 3; i++) {
    forceDice(s, 5, 5);
    ok(E.dispatch(s, { type: 'roll' }));
    while (E.getContext(s) === 'buy') ok(E.dispatch(s, { type: 'buy' }));
    if (i < 2 && E.getContext(s) !== 'preRoll') break;
  }
  assert(s.players[0].inJail);
  assert.strictEqual(s.players[0].pos, 10);
  assert.strictEqual(E.getContext(s), 'postRoll');
});

test('jail: third failed roll pays the fine and moves', () => {
  const s = game();
  s.players[0].inJail = true;
  s.players[0].pos = 10;
  s.players[0].jailTurns = 2;
  forceDice(s, 1, 2);
  ok(E.dispatch(s, { type: 'roll' }));
  assert(!s.players[0].inJail);
  assert.strictEqual(s.players[0].pos, 13);
  assert.strictEqual(s.players[0].cash, 1450);
});

test('even building, hotel swap, and even selling', () => {
  const s = game();
  s.props[1].owner = 0;
  s.props[3].owner = 0;
  ok(E.dispatch(s, { type: 'build', pos: 1 }));
  assert(E.buildError(s, 0, 1).includes('evenly'));
  ok(E.dispatch(s, { type: 'build', pos: 3 }));
  for (let i = 0; i < 3; i++) {
    ok(E.dispatch(s, { type: 'build', pos: 1 }));
    ok(E.dispatch(s, { type: 'build', pos: 3 }));
  }
  assert.strictEqual(s.bank.houses, 24);
  ok(E.dispatch(s, { type: 'build', pos: 1 })); // hotel
  assert.strictEqual(s.props[1].houses, 5);
  assert.strictEqual(s.bank.houses, 28);
  assert.strictEqual(s.bank.hotels, 11);
  assert(E.sellError(s, 0, 3).includes('evenly'));
  assert(E.mortgageError(s, 0, 1).includes('Sell'));
  ok(E.dispatch(s, { type: 'sell', pos: 1 }));
  assert.strictEqual(s.props[1].houses, 4);
  assert.strictEqual(s.bank.houses, 24);
});

test('mortgage and unmortgage with 10% interest', () => {
  const s = game();
  s.props[39].owner = 0;
  ok(E.dispatch(s, { type: 'mortgage', pos: 39 }));
  assert.strictEqual(s.players[0].cash, 1700);
  ok(E.dispatch(s, { type: 'unmortgage', pos: 39 }));
  assert.strictEqual(s.players[0].cash, 1700 - 220);
});

test('debt must be raised by mortgaging; auto-paid once covered', () => {
  const s = game();
  s.players[0].cash = 10;
  s.props[6].owner = 0;
  s.props[39].owner = 1;
  s.players[0].pos = 35;
  forceDice(s, 1, 3); // 35 -> 39, rent 50
  ok(E.dispatch(s, { type: 'roll' }));
  assert.strictEqual(E.getContext(s), 'debt');
  assert.strictEqual(E.dispatch(s, { type: 'declareBankruptcy' }).ok, false);
  ok(E.dispatch(s, { type: 'mortgage', pos: 6 }));
  assert.strictEqual(E.getContext(s), 'postRoll');
  assert.strictEqual(s.players[0].cash, 10);
  assert.strictEqual(s.players[1].cash, 1550);
});

test('bankruptcy to a player hands over everything', () => {
  const s = game();
  s.players[0].cash = 10;
  s.players[0].jailCards = ['chance'];
  s.decks.chance = s.decks.chance.filter((id) => id !== 'c_free');
  s.props[5].owner = 0;
  s.props[5].mortgaged = true;
  s.props[39].owner = 1;
  s.props[39].houses = 0;
  s.props[37].owner = 1;
  s.players[0].pos = 35;
  forceDice(s, 1, 3); // rent 100 with full set
  ok(E.dispatch(s, { type: 'roll' }));
  ok(E.dispatch(s, { type: 'declareBankruptcy' }));
  assert(s.players[0].bankrupt);
  assert.strictEqual(s.props[5].owner, 1);
  assert.deepStrictEqual(s.players[1].jailCards, ['chance']);
  assert.strictEqual(s.players[1].cash, 1500 + 10 - 10); // +cash, -10% interest on mortgaged airport
  assert.strictEqual(s.current, 1);
});

test('bankruptcy to the bank auctions the property', () => {
  const s = game();
  s.players[0].cash = 0;
  s.props[1].owner = 0;
  s.props[1].mortgaged = true;
  s.players[0].pos = 1;
  forceDice(s, 1, 2); // 1 -> 4 income tax 200
  ok(E.dispatch(s, { type: 'roll' }));
  ok(E.dispatch(s, { type: 'declareBankruptcy' }));
  assert.strictEqual(E.getContext(s), 'auction');
  assert.strictEqual(s.auction.pos, 1);
  assert.strictEqual(s.props[1].mortgaged, false);
});

test('trade swaps property and cash; mortgaged property costs interest', () => {
  const s = game();
  s.props[1].owner = 0;
  s.props[3].owner = 1;
  s.props[3].mortgaged = true;
  ok(E.dispatch(s, { type: 'proposeTrade', offer: { to: 1, give: { props: [1], cash: 50 }, get: { props: [3] } } }));
  assert.strictEqual(E.getActor(s), 1);
  ok(E.dispatch(s, { type: 'respondTrade', accept: true }));
  assert.strictEqual(s.props[1].owner, 1);
  assert.strictEqual(s.props[3].owner, 0);
  assert.strictEqual(s.players[0].cash, 1500 - 50 - 3);
  assert.strictEqual(s.players[1].cash, 1550);
});

test('birthday card collects from every player', () => {
  const s = game(4);
  s.decks.chest.unshift('e_bday');
  forceDice(s, 1, 1); // 0 -> 2 (chest)
  ok(E.dispatch(s, { type: 'roll' }));
  assert.strictEqual(s.players[0].cash, 1530);
  assert.strictEqual(s.players[3].cash, 1490);
});

test('nearest-transport card charges double rent', () => {
  const s = game();
  s.decks.chance.unshift('c_rail1');
  s.props[15].owner = 1;
  forceDice(s, 3, 4); // 0 -> 7 chance -> 15
  ok(E.dispatch(s, { type: 'roll' }));
  assert.strictEqual(s.players[0].pos, 15);
  assert.strictEqual(s.players[1].cash, 1550);
});


const AI = require('../js/ai.js');
test('bot proposes a set-completing trade and backs off after a rejection', () => {
  const s = game();
  s.players[0].isBot = true;
  s.props[1].owner = 0;
  s.props[3].owner = 1;
  s.phase = 'postRoll';
  const a = AI.decide(s);
  assert.strictEqual(a.type, 'proposeTrade');
  assert.deepStrictEqual(a.offer.get.props, [3]);
  assert(a.offer.give.cash >= 2 * 60, 'offers a premium');
  ok(E.dispatch(s, a));
  ok(E.dispatch(s, { type: 'respondTrade', accept: false }));
  assert.notStrictEqual(AI.decide(s).type, 'proposeTrade', 'no second offer this turn');
});
console.log(`${passed} rule tests passed.`);

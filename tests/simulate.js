/*
 * Plays many all-bot games and checks rule invariants after every action.
 * Run: node tests/simulate.js [games]
 */
'use strict';
const assert = require('assert');
const B = require('../js/board.js');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');

const GAMES = Number(process.argv[2] || 300);
const MAX_ACTIONS = 40000;

function checkInvariants(s) {
  let houses = 0;
  let hotels = 0;
  for (const [pos, pr] of Object.entries(s.props)) {
    const sp = B.SPACES[pos];
    if (pr.owner !== null) assert(!s.players[pr.owner].bankrupt, `bankrupt player owns ${pos}`);
    if (pr.houses === 5) hotels++;
    else houses += pr.houses;
    if (pr.houses > 0) {
      assert.strictEqual(sp.type, 'property');
      assert(E.ownsGroup(s, pr.owner, sp.group), `buildings without full set at ${pos}`);
      assert(!pr.mortgaged, `mortgaged property with buildings at ${pos}`);
    }
  }
  assert.strictEqual(houses + s.bank.houses, B.RULES.houses, 'house count');
  assert.strictEqual(hotels + s.bank.hotels, B.RULES.hotels, 'hotel count');
  for (const p of s.players) assert(p.cash >= 0, `${p.name} has negative cash`);
  // Every card is either in its deck or held by a player.
  const held = s.players.flatMap((p) => p.jailCards);
  for (const deck of ['chance', 'chest']) {
    assert.strictEqual(s.decks[deck].length + held.filter((d) => d === deck).length, 16, `${deck} deck size`);
  }
}

let finished = 0;
let totalTurns = 0;
const wins = {};
for (let g = 0; g < GAMES; g++) {
  const n = 2 + (g % 5);
  const s = E.createGame({
    themeId: 'test',
    seed: 1000 + g,
    players: Array.from({ length: n }, (_, i) => ({ name: `Bot${i}`, isBot: true, token: 'x', color: '#000' })),
  });
  let actions = 0;
  while (s.phase !== 'gameOver' && actions < MAX_ACTIONS) {
    const a = AI.decide(s);
    const r = E.dispatch(s, a);
    if (!r.ok) {
      console.error('Rejected bot action', a, r.error, 'context', E.getContext(s));
      process.exit(1);
    }
    checkInvariants(s);
    actions++;
  }
  if (s.phase === 'gameOver') {
    finished++;
    totalTurns += s.turn;
    wins[n] = (wins[n] || 0) + 1;
  }
}
console.log(`${GAMES} games played, ${finished} finished with a winner (avg ${Math.round(totalTurns / Math.max(1, finished))} turns), all invariants held.`);

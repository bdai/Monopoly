/*
 * Plays many all-bot games of Fortune Road and checks invariants after every
 * action. Run: node fortune/tests/sim.js
 */
'use strict';
const D = require('../js/data.js');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');

const chars = Object.keys(D.CHARACTERS);
const GAMES = 300;
let finished = 0;
let byRounds = 0;
let turns = 0;
const wins = {};
const itemUses = {};
const logCounts = {};

function check(s, where) {
  const fail = (msg) => { throw new Error(`${where}: ${msg}`); };
  s.players.forEach((p) => {
    if (p.cash < 0) fail(`negative cash for ${p.name}`);
    if (p.points < 0) fail(`negative points for ${p.name}`);
    if (p.items.length > D.HAND_LIMIT) fail(`hand too big for ${p.name}`);
    if (p.pos < 0 || p.pos >= D.TILES.length) fail('bad position');
    if (p.bankrupt && E.ownedBy(s, p.id).length) fail('bankrupt player owns land');
  });
  Object.entries(s.land).forEach(([i, L]) => {
    if (L.level < 0 || L.level > D.MAX_LEVEL) fail(`bad level on ${i}`);
    if (L.owner === null && L.level > 0) fail(`building on unowned lot ${i}`);
  });
  Object.keys(s.blocks).forEach((i) => { if (+i === 0) fail('block on start'); });
  if (s.spirits.length > D.SPIRITS_ON_BOARD) fail('too many spirits on the road');
  if (new Set(s.spirits.map((x) => x.pos)).size !== s.spirits.length) fail('two spirits on one tile');
  s.spirits.forEach((x) => { if (x.pos === 0 || x.pos === D.HOSPITAL || !D.SPIRITS[x.id]) fail('bad spirit placement'); });
  s.players.forEach((p) => {
    if (p.spirit && (p.spirit.days < 1 || p.spirit.days > D.SPIRIT_DAYS || !D.SPIRITS[p.spirit.id])) fail(`bad spirit on ${p.name}`);
    if (p.bankrupt && p.spirit && p.spirit.days > D.SPIRIT_DAYS) fail('spirit on bankrupt player');
  });
  if (s.phase !== 'gameOver' && s.players[s.current].bankrupt) fail('bankrupt player is current');
}

for (let g = 0; g < GAMES; g++) {
  const n = 2 + (g % 3);
  const players = Array.from({ length: n }, (_, i) => ({ char: chars[(g + i) % chars.length], name: `B${i}`, isBot: true }));
  const s = E.createGame({ players, seed: g + 1, maxRounds: g % 4 === 0 ? 30 : 0 });
  let steps = 0;
  while (s.phase !== 'gameOver' && steps < 40000) {
    const a = AI.decide(s);
    const r = E.dispatch(s, a);
    if (!r.ok) throw new Error(`game ${g}: bot action rejected ${JSON.stringify(a)}: ${r.error}`);
    if (a.type === 'useItem') itemUses[s.events[0].item] = (itemUses[s.events[0].item] || 0) + 1;
    check(s, `game ${g} step ${steps}`);
    steps++;
  }
  s.log.forEach((l) => { logCounts[l.k] = (logCounts[l.k] || 0) + 1; });
  if (s.phase === 'gameOver') {
    finished++;
    turns += s.turnCount;
    if (s.maxRounds && s.round > s.maxRounds) byRounds++;
    const c = s.players[s.winner].char;
    wins[c] = (wins[c] || 0) + 1;
  }
}

console.log(`${GAMES} games: ${finished} finished (${byRounds} by round limit), avg ${Math.round(turns / Math.max(1, finished))} turns.`);
console.log('wins by character:', wins);
console.log('cards played by bots:', itemUses);
const pickKeys = ['spiritJoins', 'spiritLeaves', 'owlBlocks', 'mineFizzle', 'upgradeFree', 'snailRoll', 'mothBites', 'chimeAway', 'swapped', 'newMonth'];
console.log('spirit events (last 250 log lines per game):', Object.fromEntries(pickKeys.map((k) => [k, logCounts[k] || 0])));
if (finished < GAMES * 0.95) { console.error('Too many games did not finish.'); process.exit(1); }
console.log('All invariants held.');

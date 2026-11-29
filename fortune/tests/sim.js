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

const mapGames = {};

function check(s, where) {
  const fail = (msg) => { throw new Error(`${where}: ${msg}`); };
  const M = D.MAPS[s.map];
  s.players.forEach((p) => {
    if (p.cash < 0) fail(`negative cash for ${p.name}`);
    if (p.points < 0) fail(`negative points for ${p.name}`);
    if (p.items.length > D.HAND_LIMIT) fail(`hand too big for ${p.name}`);
    if (!Number.isInteger(p.pos) || p.pos < 0 || p.pos >= M.tiles.length) fail('bad position');
    if (p.dir !== 1 && p.dir !== -1) fail(`bad direction for ${p.name}`);
    if (!p.garage.includes(p.vehicle) || !p.garage.includes('walk') || !p.garage.includes('scooter')) fail(`bad vehicle for ${p.name}`);
    if (p.bankrupt && E.ownedBy(s, p.id).length) fail('bankrupt player owns land');
  });
  Object.entries(s.land).forEach(([i, L]) => {
    if (L.level < 0 || L.level > D.MAX_LEVEL) fail(`bad level on ${i}`);
    if (L.owner === null && L.level > 0) fail(`building on unowned lot ${i}`);
  });
  Object.keys(s.blocks).forEach((i) => { if (+i === 0) fail('block on start'); });
  if (s.spirits.length > D.SPIRITS_ON_BOARD) fail('too many spirits on the road');
  if (new Set(s.spirits.map((x) => x.pos)).size !== s.spirits.length) fail('two spirits on one tile');
  s.spirits.forEach((x) => { if (x.pos === 0 || x.pos === M.hospital || !D.SPIRITS[x.id]) fail('bad spirit placement'); });
  if (s.phase === 'fork') {
    const f = s.pending;
    const p = s.players[s.current];
    const want = E.exits(s, p.pos, f.back ? -p.dir : p.dir);
    if (!f || f.left < 1 || f.options.length < 2 || f.options.join() !== want.join()) fail('bad fork');
  }
  Object.keys(s.land).forEach((i) => {
    const type = M.tiles[i].type;
    if (type !== 'land' && type !== 'big') fail('land record on a non-land tile');
    if (type === 'big' && (s.land[i].level > 1 || (s.land[i].level === 1 && !D.FACILITIES[s.land[i].facility]))) fail(`bad big lot ${i}`);
  });
  M.tiles.forEach((t, i) => { if ((t.type === 'land' || t.type === 'big') && !s.land[i]) fail(`missing land record ${i}`); });
  s.players.forEach((p) => { if (p.jail < 0 || p.jail > D.JAIL_TURNS) fail(`bad jail for ${p.name}`); });
  if (s.phase === 'jail' && !(s.players[s.current].jail > 0)) fail('jail phase without a prisoner');
  if (s.phase === 'lab' && (!s.pending || s.pending.offer.length !== new Set(s.pending.offer).size)) fail('bad lab offer');
  if (s.phase === 'arcade' && s.pending.game === 'hilo' && (s.pending.pot < 0 || s.pending.round > D.HILO_ROUNDS)) fail('bad hi-lo game');
  if (s.bomb && (s.players[s.bomb.holder].bankrupt || s.bomb.turns < 1 || s.bomb.turns > D.BOMB_TURNS)) fail('bad time bomb');
  s.alliances.forEach((x) => {
    if (x.a === x.b || x.days < 1 || x.days > D.ALLIANCE_DAYS || s.players[x.a].bankrupt || s.players[x.b].bankrupt) fail('bad alliance');
  });
  s.players.forEach((p) => { if (p.frozen < 0 || p.frozen > D.FREEZE_TURNS) fail(`bad freeze on ${p.name}`); });
  if (s.lotteryPot < 0) fail('negative lottery pot');
  Object.entries(s.market).forEach(([id, m]) => {
    if (!(m.price >= D.STOCK_MIN)) fail(`bad price for ${id}`);
    if (m.history.length > D.STOCK_HISTORY) fail('price history too long');
  });
  s.players.forEach((p) => {
    if (p.deposit < 0 || p.loan < 0) fail(`negative bank balance for ${p.name}`);
    Object.entries(p.stocks).forEach(([id, n]) => { if (!(n > 0) || n % D.LOT) fail(`bad holding ${id} for ${p.name}`); });
    if (p.tickets.length > D.TICKETS_PER_MONTH || new Set(p.tickets).size !== p.tickets.length) fail(`bad tickets for ${p.name}`);
    if (p.bankrupt && (p.deposit || p.loan || Object.keys(p.stocks).length)) fail('bankrupt player still has money in the system');
    if (p.spirit && (p.spirit.days < 1 || p.spirit.days > D.SPIRIT_DAYS || !D.SPIRITS[p.spirit.id])) fail(`bad spirit on ${p.name}`);
    if (p.bankrupt && p.spirit && p.spirit.days > D.SPIRIT_DAYS) fail('spirit on bankrupt player');
  });
  if (s.phase !== 'gameOver' && s.players[s.current].bankrupt) fail('bankrupt player is current');
  if (s.stats.length !== s.players.length || s.history.length < 1) fail('missing stats');
  s.stats.forEach((st) => { if (Object.values(st).some((v) => !(v >= 0))) fail('bad stat'); });
  if (s.stats.reduce((a, st) => a + st.tollsPaid - st.tollsEarned, 0) !== 0) fail('tolls paid and earned differ');
  s.players.forEach((p) => { if (!D.BOT_LEVELS.includes(p.level)) fail(`bad level for ${p.name}`); });
}

/** Play one all-bot game to the end, checking invariants after every action. */
function play(g, players, opts) {
  const s = E.createGame({ players, ...opts });
  let steps = 0;
  while (s.phase !== 'gameOver' && steps < 40000) {
    const a = AI.decide(s);
    const r = E.dispatch(s, a);
    if (!r.ok) throw new Error(`game ${g}: bot action rejected ${JSON.stringify(a)}: ${r.error}`);
    if (a.type === 'useItem') itemUses[s.events[0].item] = (itemUses[s.events[0].item] || 0) + 1;
    check(s, `game ${g} step ${steps}`);
    steps++;
  }
  if (s.phase === 'gameOver') {
    const days = s.round - (s.maxRounds && s.round > s.maxRounds ? 1 : 0);
    if (s.history.length < days || s.history.length > days + 1) throw new Error(`game ${g}: history has ${s.history.length} days, game had ${days}`);
    if (s.history[s.history.length - 1][s.winner] !== E.netWorth(s, s.winner)) throw new Error(`game ${g}: last snapshot is not the final worth`);
  }
  return s;
}

for (let g = 0; g < GAMES; g++) {
  const n = 2 + (g % 3);
  const players = Array.from({ length: n }, (_, i) => ({ char: chars[(g + i) % chars.length], name: `B${i}`, isBot: true, level: D.BOT_LEVELS[(g + i) % 3] }));
  const map = g % 2 ? 'valley' : 'classic';
  mapGames[map] = (mapGames[map] || 0) + 1;
  const s = play(g, players, { seed: g + 1, maxRounds: g % 4 === 0 ? 30 : 0, map });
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
const moneyKeys = ['deposit', 'withdraw', 'borrow', 'repay', 'interest', 'loanInterest', 'buyStock', 'sellStock', 'dividend', 'ticket', 'jackpot', 'noWinner', 'autoWithdraw', 'autoSellStock'];
console.log('money events:', Object.fromEntries(moneyKeys.map((k) => [k, logCounts[k] || 0])));
const pickKeys = ['spiritJoins', 'spiritLeaves', 'owlBlocks', 'mineFizzle', 'upgradeFree', 'snailRoll', 'mothBites', 'chimeAway', 'swapped', 'newMonth'];
console.log('spirit events (last 250 log lines per game):', Object.fromEntries(pickKeys.map((k) => [k, logCounts[k] || 0])));
const cardKeys = ['bombPassed', 'bombBoom', 'robotCleaned', 'missileHit', 'frozenSkip', 'boughtOut', 'landSwapped', 'quake', 'allyFree', 'allianceEnds'];
console.log('stage 5 card events:', Object.fromEntries(cardKeys.map((k) => [k, logCounts[k] || 0])));
const spaceKeys = ['facility', 'arrested', 'bail', 'jailWait', 'labPick', 'mystery', 'slotWin', 'slotLose', 'hiloWin', 'hiloLose'];
console.log('stage 6 space events:', Object.fromEntries(spaceKeys.map((k) => [k, logCounts[k] || 0])));
const moveKeys = ['takesRoad', 'vehicle', 'buyCar', 'carWrecked', 'turnsAround', 'stays'];
console.log('movement events:', Object.fromEntries(moveKeys.map((k) => [k, logCounts[k] || 0])), 'games per map:', mapGames);
if (finished < GAMES * 0.95) { console.error('Too many games did not finish.'); process.exit(1); }

// Difficulty check: three-player games with one bot of each level. Every
// character and seat plays every level equally often, so only the level differs.
const LEVEL_GAMES = 180;
const levelWins = { easy: 0, normal: 0, hard: 0 };
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
for (let g = 0; g < LEVEL_GAMES; g++) {
  const perm = PERMS[g % 6];
  const players = [0, 1, 2].map((i) => ({ char: chars[(Math.floor(g / 6) + i) % chars.length], name: `L${i}`, isBot: true, level: D.BOT_LEVELS[perm[i]] }));
  const s = play(1000 + g, players, { seed: 5000 + g, maxRounds: 40, map: g % 2 ? 'valley' : 'classic' });
  if (s.phase === 'gameOver') levelWins[s.players[s.winner].level] += 1;
}
console.log(`difficulty (${LEVEL_GAMES} games, one bot of each level):`, Object.fromEntries(Object.entries(levelWins).map(([k, v]) => [k, `${Math.round((v / LEVEL_GAMES) * 100)}%`])));
if (!(levelWins.hard > levelWins.normal && levelWins.normal > levelWins.easy)) { console.error('Harder bots should win more often.'); process.exit(1); }
console.log('All invariants held.');

# Fortune Road · 财富大道

An original, Richman-style board game: walk a winding road, buy land, build
it up from a cottage to a skyscraper, and play sneaky item cards on your
rivals. It lives in its own folder and shares nothing with Estate Empire.

Open http://localhost:8765/fortune/ while the repo's dev server runs
(`python3 -m http.server 8765` from the repo root).

## How it plays

- 2–4 players, each an original character (human or bot). Bots play to their
  character's personality: Candy builds hard, Grandpa Zhou saves, Fei buys
  everything, Lily loves dirty tricks, Dr. Hu calculates, Little Tiger is balanced.
- Two maps: **Fortune City** (the classic winding road with two 🌴 shortcuts) and
  **Maple Valley** (a mountain town with parallel avenues, crossroads and a
  summit road that skips Start).
- Roll the dice and move. Pass Start to collect $2,000.
- **Vehicles:** before rolling, choose 🚶 walk (1 die), 🛵 scooter (2 dice) or a
  🚗 car (3 dice, $5,000 at the Car Dealer). A landmine wrecks your car.
- **Big lots** (two per map) take a road tile plus the grass beside it. Buy one
  for $6,000 and build one facility for $4,000: a 🏨 Resort (visitors pay $350 ×
  their roll), a 🏬 Mall ($250 per lot the owner holds) or a ⛽ Gas Station
  ($2,000, drivers pay double).
- **Special spaces:** 🔬 Research Lab (pick 1 of 3 cards free), 🚓 Police Station
  (locked up 2 turns; pay $1,000 bail or wait, and you still collect tolls),
  🏚️ Mystery House (eight surprises from treasure to trapdoors) and the 🎮 Arcade
  with two mini-games for a $500 stake: 🎰 slots and 🃏 High-Low (each right guess
  doubles the pot, up to 4 times).
- **Forks:** at a 🔀 fork the game stops and you pick a road (bots pick the
  most profitable one).
- Buy empty lots; land on your own lot again to build one level higher
  (cottage → house → apartments → office tower → skyscraper).
- Tolls grow with the building level and with every extra lot you own in the
  same district. Owners in hospital can't collect.
- Item cards (play before rolling): Remote Dice, Roadblock, Landmine,
  Pickpocket, Tax Audit, Share the Wealth, Wrecking Ball, Turtle, Wind Chime,
  Spirit Swap, ↩️ U-Turn (turn any player around for good), ⏸️ Stay Put (don't
  move; your tile happens again), and the automatic Free Pass.
- Big cards (rarer in gift boxes): ⏰ Time Bomb (goes off after 3 of the holder's
  turns unless they pass it on by walking onto another player), 🚀 Missile (a
  building loses 2 levels, anyone on the tile goes to hospital), 🌋 Earthquake
  (every building in a district loses a level), ❄️ Freeze (skip 2 turns, still
  collect tolls), 🏷️ Buyout (buy the rival lot you stand on at full value),
  🔁 Land Swap (your cheapest lot for a rival's), 🤝 Alliance (no tolls between
  two players for 5 days) and 🤖 Cleaner Robot (clears blocks 10 steps ahead). Get them from 🎁 gift boxes, or buy them at the 🛒 shop
  with ⭐ points.
- Chance and News tiles bring surprises for one player or everyone.
- **Calendar:** every full round is one day (starting 1 January). Each new month
  gives everyone 20 points. Game length is set in days (20 / 30 / 50).
- **Spirits:** up to three spirits wait on the road. Pass one and it follows you
  for 5 days (a new one replaces the old):
  - good: 🐱 Lucky Cat (tolls you collect ×2), 🦉 Guardian Owl (other players'
    cards and landmines can't hurt you), 🧚 Builder Fairy (free upgrades);
  - bad: 🌧️ Gloomy Cloud (tolls you pay ×2), 🐌 Sleepy Snail (one die only),
    🦋 Money Moth (eats 5% of your cash each turn).
  - New cards: 🎐 Wind Chime sends any player's spirit away; 🔄 Spirit Swap trades
    spirits with another player. Bots steer toward good spirits and away from bad ones.
- **Bank:** pass or stop at 🏛️ City Bank (or Start) to deposit, withdraw,
  borrow or repay. Savings earn 3% a month and are safe from taxes, audits,
  moths and Share the Wealth. Loans cost 5% a month, up to 60% of your land value.
- **Stock market:** six fictional companies whose prices move every day (news
  and chance cards can make them soar or crash). Trade in lots of 100 shares on
  your turn; dividends of 2% are paid at the start of each month. A ticker in the
  side panel and a market screen with price charts show how they're doing.
- **Lottery:** stop at the 🎟️ Lottery Kiosk to buy up to 3 numbers (1–20) a month
  at $500 each. The draw is on the 1st; winners share the jackpot, otherwise it grows.
- Bots bank, borrow, trade and gamble to their personality (Grandpa Zhou saves,
  Fei gambles, Dr. Hu trades).
- **Bot difficulty** (set per bot on the setup screen):
  - **Easy** bots hesitate: they pass on some lots, build less, rarely play cards,
    and sometimes pick a road or vehicle without thinking.
  - **Normal** bots play their character's personality as is.
  - **Hard** bots play cards whenever they help, act on smaller edges, and invest
    harder, keeping back only what the worst rival toll could cost them.
  - In three-player test games with one bot of each level, Easy wins about 11%,
    Normal 36% and Hard 53%.
- **Save slots:** three slots on the start screen, each showing the map, day,
  players and when it was saved. Games save automatically to their slot. From the
  menu you can copy the current game to another slot, or go back to the start
  screen (the game stays saved). A finished game frees its slot. A save from
  before slots existed moves into the first free slot.
- **Animations:** a played card flips up in the middle of the board, a bought lot
  gets a "SOLD!" stamp, buildings bounce up, and tolls float off the tile.
  Drawn chance, news and mystery cards flip over. All of this is skipped when the
  system asks for reduced motion.
- **End-of-game stats** open when the game ends (or press T):
  - a table ranking everyone by net worth, with peak worth, lots, buildings,
    tolls paid and earned, and cards played;
  - a chart of everyone's net worth by day;
  - awards such as Toll King, Land Baron and Card Shark.
- Can't pay? Savings are used first, then shares are sold, then your cheapest
  lots go to the bank at half value; if that's not enough you're bankrupt.
  Last player standing wins, or the richest when the day limit runs out.
- English and Simplified Chinese, sound effects, keyboard shortcuts
  (R roll, V vehicle, 1–3 pick a road / game / facility, C cash out, Y/N, E end turn, 1–6 cards, B bank, M stocks, T stats, L language, S sound,
  ? help), and a
  layout that fits 1024×768 TVs.

## Files

```
fortune/index.html        page shell
fortune/css/style.css     styles (sized from the tile size)
fortune/js/data.js        maps (road networks), vehicles, characters, item cards, chance and news
fortune/js/engine.js      rules engine (state machine, dispatch)
fortune/js/ai.js          bots with character personalities
fortune/js/i18n.js        English and Chinese text
fortune/js/sound.js       synthesised sound effects (copy of the main game's)
fortune/js/ui.js          setup, board, panels, animation, hotkeys
fortune/tests/sim.js      hundreds of all-bot games with invariant checks, plus an easy / normal / hard comparison → node fortune/tests/sim.js
```

## Roadmap

1. ~~First playable version~~ — done
2. ~~Days and spirits~~ — done
3. ~~Money systems: bank deposits and interest, loans, a stock market, lottery draws~~ — done
4. ~~Movement: vehicles (1–3 dice), forks in the road, reverse / stay cards, a second map~~ — done
5. ~~More cards: time bomb, cleaner robot, long-range strike, freeze, forced purchase, swap lots, disaster, alliance~~ — done
6. ~~Facilities and spaces: big lots with facilities, research lab, jail, mystery house, mini-games~~ — done
7. ~~Polish: card and building animations, bot difficulty, save slots, end-game stats~~ — done

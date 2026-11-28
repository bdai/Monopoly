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
- Roll two dice and move. Pass Start to collect $2,000.
- Buy empty lots; land on your own lot again to build one level higher
  (cottage → house → apartments → office tower → skyscraper).
- Tolls grow with the building level and with every extra lot you own in the
  same district. Owners in hospital can't collect.
- Item cards (play before rolling): Remote Dice, Roadblock, Landmine,
  Pickpocket, Tax Audit, Share the Wealth, Wrecking Ball, Turtle, Wind Chime,
  Spirit Swap, and the automatic Free Pass. Get them from 🎁 gift boxes, or buy them at the 🛒 shop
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
- Can't pay? Your cheapest lots go to the bank at half value; if that's not
  enough you're bankrupt. Last player standing wins, or the richest when the
  day limit runs out.
- English and Simplified Chinese, sound effects, keyboard shortcuts
  (R roll, Y/N, E end turn, 1–6 cards, L language, S sound, ? help), and a
  layout that fits 1024×768 TVs.

## Files

```
fortune/index.html        page shell
fortune/css/style.css     styles (sized from the tile size)
fortune/js/data.js        map, districts, characters, item cards, chance and news
fortune/js/engine.js      rules engine (state machine, dispatch)
fortune/js/ai.js          bots with character personalities
fortune/js/i18n.js        English and Chinese text
fortune/js/sound.js       synthesised sound effects (copy of the main game's)
fortune/js/ui.js          setup, board, panels, animation, hotkeys
fortune/tests/sim.js      hundreds of all-bot games with invariant checks → node fortune/tests/sim.js
```

## Roadmap

1. ~~First playable version~~ — done
2. ~~Days and spirits~~ — done
3. Money systems: bank deposits and interest, loans, a stock market, lottery draws
4. Movement: vehicles (1–3 dice), forks in the road, reverse / stay cards, a second map
5. More cards: time bomb, cleaner robot, long-range strike, freeze, forced purchase, swap lots, disaster, alliance
6. Facilities and spaces: big lots with facilities, research lab, jail, mystery house, mini-games
7. Polish: card and building animations, bot difficulty, save slots, end-game stats

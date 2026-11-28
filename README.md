# Estate Empire

A property-trading board game for the browser with the standard rules, where
the **board style** can be swapped. Three styles are included: **Countries of the World**,
**Three Kingdoms** (三国演义), with cities, gates and episodes from the classic novel, and
**US States**, a road trip across America linked by famous highways.

Play with 2–8 players on one screen. Any seat can be a human or a computer bot.
The game is in **English** or **Simplified Chinese (简体中文)**: switch on the setup screen,
in the menu, or with the button at the top of the side panel. Sound effects can be muted
with the 🔊 button.

**Keyboard:** R or Space rolls, B buys, A auctions, E ends the turn, P / C leave jail,
1–4 raise an auction bid, D drops out, Y / N answer a trade, T trades, M builds or mortgages,
S toggles sound, L switches language, + / − change the text size, and ? (or H) lists every
shortcut. Buttons show their key.

**Text size:** Menu → Text size offers Normal, Large and Extra large, handy when the game is
projected on a TV. Long place names shrink or hyphenate to fit their space.

This repo also holds a second, separate game, **Fortune Road (财富大道)**, an original
Richman-style game in [`fortune/`](fortune/README.md).

## Run it

Serve the folder with any static web server and open it:

```bash
python3 -m http.server 8765
```

Then go to http://localhost:8765. (Opening `index.html` straight from disk
works in most browsers too.) There's no build step and nothing to install.
Your game saves to the browser after every move, and **Resume** picks it up again.

## Rules covered

- $1,500 to start, $200 salary for passing or landing on Start
- Buy unowned property, or it goes to **auction** among all players
- Rent: doubled for an unbuilt full set; house/hotel rent tables; transport
  rent of 25/50/100/200; utilities at 4× or 10× the dice; no rent on mortgaged property
- **Even building and selling**, a 4-house → hotel upgrade, and a bank limited to
  32 houses and 12 hotels (housing shortage included)
- Mortgages at half price, paid off for the loan plus 10%
- Doubles roll again; three doubles in a row go to jail
- Jail: pay $50, use a get-out card, or roll doubles; you pay and move after the third failed try
- Two 16-card decks with the standard effects (nearest transport at double rent,
  nearest utility at 10× a fresh roll, repairs, pay or collect from each player…)
- Trading property, cash and get-out cards. Sets with buildings can't be traded.
  Taking on a mortgaged property costs 10% interest.
- Debt: you must sell buildings and mortgage before you can declare bankruptcy.
  A player creditor gets everything; if you owe the bank, it auctions your property.

## Project layout

```
index.html              page shell; the list of theme <script> tags
css/styles.css          all styling
js/board.js             rules data: the 40 spaces, prices, rents, the card decks
js/engine.js            the rules engine (a state machine over one JSON state)
js/ai.js                computer players
js/i18n.js              interface languages (English is the key; Chinese text and log patterns)
js/sound.js             synthesised sound effects (Web Audio, no files)
js/themes/countries.js  the "Countries of the World" board style
js/themes/countries.zh.js  its Chinese names, cards and country info
js/themes/threekingdoms.js     the "Three Kingdoms" board style
js/themes/threekingdoms.zh.js  its Chinese text
js/themes/usstates.js          the "US States" board style
js/themes/usstates.zh.js       its Chinese text
js/ui.js                setup screen, board, dialogs, bot loop
tests/rules.js          targeted rule tests          → node tests/rules.js
tests/simulate.js       hundreds of all-bot games    → node tests/simulate.js
```

## Adding a board style

A style changes only how the board looks. Prices and rules always come from
`js/board.js`, so every style plays exactly the same.

1. Copy `js/themes/countries.js` to e.g. `js/themes/cities.js`.
2. Change `id`, `name`, `description`, `emblem`, `currency`, and `style` (colours).
3. Give the 8 colour groups (`g1` cheapest … `g8` most expensive) a name and colour.
4. Fill all 40 `spaces` with a `name` and an `icon` (an emoji, in board order from Start).
   Positions 5/15/25/35 are the transport spaces, and 12/28 are the utilities.
5. Optionally rename the decks and rewrite card wording in `cards` (keep the same effects).
   In card text, `{s:24}` is the name of space 24 and `{$:200}` is an amount in your currency.
6. Optionally add an info card for any space in `about`, keyed by board position:
   `rows` is a list of `[label, value]` pairs and `fact` is a one-line "Did you know?".
7. For Chinese, add a `cities.zh.js` like `countries.zh.js` (anything missing falls back to English).
8. Add `<script src="js/themes/cities.js"></script>` to `index.html`.

The new style then appears on the setup screen.

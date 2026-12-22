# Blackjack 21

A casino-rules Blackjack game in plain ES modules — **no framework, no build step, no
dependencies** — with a rules engine separated from the interface and 137 automated tests.

**▶ Play it: https://felipealmeidac.github.io/blackjack/** (interface in Brazilian Portuguese)

## Table rules

| Rule | Value |
|---|---|
| Shoe | 6 decks, Fisher–Yates shuffle, reshuffled at 75% penetration |
| Dealer | Stands on all 17s (S17) |
| Blackjack | Pays 3:2 |
| Insurance | Offered on a dealer ace, pays 2:1 |
| Split | Up to 4 hands; double after split allowed (DAS) |
| Surrender | Late surrender, after the hole-card check, not on split rounds |
| Bets | 5–500 chips, starting bankroll 1,000 |

## Architecture

The game logic never touches the DOM, and the interface never decides a rule. Each layer
can be tested on its own.

```
cards.js ─┐
shoe.js  ─┼─▶ game.js (round state machine) ─▶ view-model.js (pt-BR text) ─▶ ui.js (DOM)
hand.js  ─┤        ▲                                                           │
rules.js ─┤        └──────────────── main.js (composition root) ◀──────────────┘
bankroll.js┘
```

| Module | Responsibility |
|---|---|
| `cards.js`, `shoe.js` | Card model, six-deck shoe, seedable shuffle, reshuffle threshold |
| `hand.js` | Totals with soft/hard aces, bust and blackjack detection |
| `rules.js` | Which actions are legal right now; the dealer's fixed policy. Reads state, never mutates it |
| `bankroll.js` | Wager limits and payouts. Rejections are language-free reason codes |
| `game.js` | Round state machine: deal, hit, stand, double, split, insurance, surrender, dealer play, settlement |
| `view-model.js` | Turns game state into plain display data and translates reason codes to Portuguese |
| `ui.js`, `main.js` | DOM rendering and wiring — the only code that knows about the browser |

Design choices worth noting:

- **Injected randomness**: the shuffle takes an `rng` argument, so tests deal exact, repeatable cards.
- **Reason codes instead of messages**: the logic layer returns `insufficient-chips`, not a sentence;
  only the view model knows the player's language.
- **Rejections are state, not exceptions**: an illegal action leaves the game unchanged and sets a
  reason the interface shows, so a mis-click can never corrupt a round.

## Running locally

ES modules need to be served over HTTP (opening `index.html` from disk will not load them):

```bash
python -m http.server 8000      # then open http://localhost:8000
# or: npm start                 # uses npx serve
```

## Tests

Uses the Node.js built-in test runner (Node 20+), no packages to install:

```bash
npm test        # node --test → 137 tests
```

The suite covers hand totals, shoe and shuffle, bankroll settlement, the legal-action rules,
full rounds through the state machine (splits, insurance, surrender, dealer play), the view
model, and contract tests proving that the view model, the renderer and the HTML markup agree
(every field the renderer reads exists, every action has a button, every queried element is in the
page) and that the renderer never reaches past the view model into the game objects.

## License

[MIT](LICENSE)

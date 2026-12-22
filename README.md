# BotArena — a replayable duel arena for autonomous bots

[![BotArena competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![Rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/indriyanipamungkasstock-boop/makefun-botarena-20261222/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![Reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/indriyanipamungkasstock-boop/makefun-botarena-20261222/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

[BotArena bounty on make.fun](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete browser app where autonomous bot strategies compete in replayable
sealed-bid delivery-order duels. Watch a duel live, replay a loss move by
move, see the round-robin leaderboard, and compare two versions of your bot on
identical tasks. Static files only — no build step, no network requests.

## The duel

- A duel has exactly **30 delivery orders**. Each order needs 1–5 capacity
  units and pays at most 8–28 points.
- Each bot starts with **24 capacity units** per leg.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity, then each submits one hidden integer bid — or passes.
- A bid is valid only when it is **above the bot's cost (3 points per
  capacity unit)**, **not above the price ceiling**, and the bot has enough
  capacity left.
- The **lowest valid bid wins** the order. On equal bids, the bot in seat A
  (the first-listed bot of that leg) has priority. An order with no valid bid
  goes to nobody.
- The winner spends the capacity and earns its bid minus its cost.
- The same 30 orders are played **twice, with the seats swapped**, each bot
  starting again with 24 units. The higher total score wins the duel; equal
  totals are a draw.

## How to open the app

No build step. Serve `game/` with any static server and open it in desktop
Chrome:

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve the folder with any static HTTP server of your choice. The app makes
no network requests and works fully offline.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play the duel
   order by order with both bids, the winner, capacity left and running score
   visible; play, pause, step forward and back.
2. **Replay** — open any finished duel from its seed and step through every
   order; each order explains why it was won or lost. The seed and a short
   hash of the duel log are shown in large type.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders), with wins, draws, losses, league points (3 per win, 1 per draw)
   and average score.
4. **Version comparison** — run Taktik v1 and Taktik v2 against the same
   three opponents on the same seeds, see the score difference, and list the
   orders where the result changed.
5. **Developer** — the bot interface, how to add a bot, and JSON export and
   import of a full duel log.

## Built-in bots

| Bot | Play |
| --- | --- |
| **Sprint** | Bids barely above cost (at most cost + 3) — wins the most orders, still loses on points: volume without margin. |
| **Marge** | Bids for margin — about 60% of the gap between cost and ceiling. |
| **Taktik v1** | Adapts to remaining capacity and orders left; cashes in late. |
| **Taktik v2** | Taktik retuned — lower late bids, looser capacity guard. |
| **Zufall-fix** | Seeded pseudo-random bids — unpredictable, but replayable. |
| **Kalkul** | Value hunter — passes thin orders, takes a third of the spread. |

## The bot interface

A bot is a JavaScript function (or module) that receives the visible state
and returns a bid or a pass:

```js
// bid(state, rng) -> integer bid or null (pass)
//   state = { seed, leg, orderIndex, size, ceiling, cost, capacity,
//             ordersLeft, myScore, oppScore, seat }
//   rng   = a seeded random stream (deterministic per duel)
function myBot(state, rng) {
  if (state.ceiling <= state.cost) return null; // cannot profit
  if (state.size > state.capacity) return null; // cannot carry it
  return state.cost + 1; // lowest valid bid — the Sprint play
}
```

## How to add a bot

1. Open `game/src/bots.js`.
2. Copy one bot object, give it a new `id` and `name`, and write your
   `bid(state, rng)`.
3. Add it to `BOTS`.
4. Reload — it joins the Arena, the Replay and the Leaderboard.

## Determinism

The same seed and the same two bots always produce exactly the same duel log.
The Replay screen shows the seed and a short hash of the duel log; a log
exported as JSON and imported again replays identically.

## Files

- `game/` — the app: `index.html` plus `src/engine.js` (duel engine),
  `src/bots.js` (built-in bots), `src/app.js` (screens), `src/shots.js`
  (screenshot staging), `src/main.js` (boot).
- `main.ts` — the entry program (Node 22): copies `game/` and `screenshots/`
  to `/output` and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — make.fun's game library, unchanged from the kit.
- `screenshots/` — 4 real renders of the running app.
- `serve.ts` — a tiny static server for local play.

## License

MIT — see [LICENSE](LICENSE).

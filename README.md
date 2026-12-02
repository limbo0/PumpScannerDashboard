# Pump scanner dashboard

One page to *see* the data that [pump-research](https://github.com/limbo0/pump-research) records: who bought and sold in the first seconds of each
Pump.fun launch, when the dev sold against the bots, and whether the round-amount edge is holding. It is built from on-chain facts only
(pump-research's ledgers, early-buyer files and bots file); nothing is simulated or estimated. It never signs or sends a transaction.

## Live page

**https://limbo0.github.io/PumpScannerDashboard/** (phone and laptop). The top line says which pump-research data commit it shows.

It follows pump-research by itself:
- `watch-upstream` runs every 5 minutes (GitHub's shortest schedule; runs often start a few minutes late). It compares pump-research's `data`
  branch, where every collector, ledger, early-buyers and bots run commits, with the commit the live page was built from (`version.json` on
  the site), and starts `pages` when they differ. So a new data commit reaches the page within about 5–15 minutes.
- `pages` fetches the newest data, runs `npm run check`, builds and deploys. It runs when `watch-upstream` starts it, on every push to `main`,
  and by hand (Actions → pages → Run workflow). It deploys only when the check passes; after a failed run, the watcher retries hourly.

Commits to pump-research's `main` (code, reports) don't change the page's data; the page's code follows pump-research only when the submodule is
bumped (below). The page is public, like pump-research's data it is built from; it asks search engines not to index it (`noindex`).

## Use locally

```bash
git clone --recurse-submodules https://github.com/limbo0/PumpScannerDashboard.git
cd PumpScannerDashboard
npm ci
npm run fetch-data   # pump-research's data branch → ./data (about 50 MB)
npm run build        # → dist/index.html
```

Open `dist/index.html` in a browser. It is one self-contained file (about 3.4 MB): no server, nothing fetched when it opens.
Run `fetch-data` and `build` again after new runs land on pump-research's `data` branch.

| Command | Does |
|---|---|
| `npm run fetch-data` | Copy pump-research's runs, ledgers, early-buyer files, bots file and RPC usage from its `data` branch into `./data` |
| `npm run build -- [--data data] [--out dist/index.html]` | Build the page from `./data` |
| `npm run check` | Typecheck, then (with data) rebuild pump-research's bots report on the same data and fail if the page's numbers differ |

## What is on the page

- **Headline numbers:** real devs' win rate on round vs other 2–5 SOL dev buys, the exit-race groups, the bots' return, and when bots sell.
- **Is the round-amount edge holding?** Per day (IST): real devs' win rate on round (x.00) vs other 2–5 SOL dev buys, with 90% intervals, and the
  bots' total return on each. If bots learn to stop favouring round amounts, the lines should meet.
- **The exit race:** one dot per closed launch with ≥ 2 settled bots and no linked early buyer: when the dev first sold against its bots' median first
  sell, and its result per SOL spent. Above it, the win rate per band of seconds; beside it, the three groups of pump-research's `reports/bots-*.md`.
  Click a dot to replay that launch.
- **Replay a launch:** any of the coins with early-buyer data, over its first 30 s: how much of the curve was sold, the dev's own trades (ledger),
  every other wallet's trades grouped as bots, linked to the deployer, or others, and each bot's position from its buy to its sells. Play, scrub,
  random, sort and filter (dev buy size, round amount, won or lost).
- **Data:** the runs and RPC usage the data came from.

The filter row scopes the exit race and the replay list. Light and dark themes follow the system, or the button at the top.

## Where the numbers come from

pump-research is a git submodule (`vendor/pump-research`, pinned to a commit). The page imports its functions: `summarize` (a launch's outcome from
the ledger), `labelBuyers` and `operatorWallets` (who an early buyer is linked to), `loadLaunches`, so it uses the same definitions as its reports.
The bot definition and the exit-race population are computed inline in pump-research's `bots.ts`, so they are mirrored in `src/bots-shared.ts`;
`npm run check` fails if they ever give different numbers from pump-research's own bots report on the same data.

To follow a newer pump-research:

```bash
git submodule update --remote vendor/pump-research
npm run check
```

then commit the new submodule commit.

## Limits

- Replays exist only for coins in pump-research's early-buyer files (mostly 2–5 SOL dev buys, plus a smaller control sample), and every trade is
  known only for the first 15 s. After that the page shows the dev's trades and the bots' first and last sells only.
- Block times are whole seconds: trades inside one second are spread by slot order, so their order is right and their position inside the second is approximate.
- The exit race is facts, not an experiment: the dev also sees how the coin goes before choosing when to sell.
- The built page and `./data` hold full wallet addresses, so both are gitignored.

Research, not financial advice.

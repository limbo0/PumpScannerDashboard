# Pump scanner dashboard

One page to *see* the data that [pump-research](https://github.com/limbo0/pump-research) records: who bought and sold in the first seconds of each
Pump.fun launch, when the dev sold against the bots, and whether the round-amount edge is holding. It is built from on-chain facts only
(pump-research's ledgers, early-buyer files and bots file); nothing is simulated or estimated. It never signs or sends a transaction.

## Live page

**https://limbo0.github.io/PumpScannerDashboard/** (phone and laptop). The top line says which pump-research data commit it shows.

It follows every commit on pump-research's two branches by itself:
- **`data`** (every collector, ledger, early-buyers and bots run commits there; the page's numbers come only from there): `watch-upstream`
  compares it with the commit the live page was built from (`version.json` on the site) and starts `pages`, which fetches the newest data,
  runs `npm run check`, builds and deploys.
- **`main`** (code and reports): `watch-upstream` compares it with the commit `vendor/pump-research` is pinned to and starts `bump-upstream`
  for it. That runs `npm ci`, `npm run fetch-data` and `npm run check` with the new commit; only if they pass does it commit the new pin (and
  pump-research's dependencies, if they changed) to this repo's `main` as github-actions[bot] and rebuild the page. If the check fails, the
  page keeps its code and still follows new data, and the run shows red under Actions → bump-upstream.

Commits that land during a rebuild get one more rebuild after it, so the page always ends on pump-research's newest commits (several
commits in a few minutes share one rebuild).

**How fast:** `watch-upstream` is meant to be started by pump-research on each of its commits. Then the page follows within a few minutes
(a rebuild takes 1–2 minutes; a code bump adds a few more). That needs one workflow file and one token in pump-research:
[upstream/README.md](upstream/README.md). Until they are there, only `watch-upstream`'s own schedule starts it, and GitHub runs that
schedule far less often than the 5 minutes asked: in December 2026 it ran every 6–9 hours.

`pages` also runs on every push to `main` and by hand (Actions → pages → Run workflow); after a failed run, the watcher retries hourly. The
page is public, like pump-research's data it is built from; it asks search engines not to index it (`noindex`).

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
| `npm run sync-deps` | Make `package.json`'s dependencies and `package-lock.json` match `vendor/pump-research`'s (then `npm ci`) |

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

`bump-upstream` moves the pin for every new pump-research `main` commit (above). By hand, it is the same steps:

```bash
git submodule update --remote vendor/pump-research
npm run sync-deps   # package.json dependencies and package-lock.json ← pump-research's
npm ci
npm run check
```

then commit the new submodule commit (and `package.json` / `package-lock.json` if they changed). `main` gets these commits from
github-actions[bot], so pull before you work on a local clone.

## Limits

- Replays exist only for coins in pump-research's early-buyer files (mostly 2–5 SOL dev buys, plus a smaller control sample), and every trade is
  known only for the first 15 s. After that the page shows the dev's trades and the bots' first and last sells only.
- Block times are whole seconds: trades inside one second are spread by slot order, so their order is right and their position inside the second is approximate.
- The exit race is facts, not an experiment: the dev also sees how the coin goes before choosing when to sell.
- The built page and `./data` hold full wallet addresses, so both are gitignored.

Research, not financial advice.

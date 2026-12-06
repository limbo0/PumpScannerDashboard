# CLAUDE.md

Guidance for Claude Code in this repository.

**What it is:** a static page (`npm run build` → `dist/index.html`) to see pump-research's on-chain data: launch replays, the exit race, the
round-amount edge by day. The research itself (collector, ledger, reports, findings) lives in pump-research; this repo only displays it.

## Layout
- `vendor/pump-research`: git submodule, pinned. Import its functions (`../vendor/pump-research/src/…`); never copy or re-implement them, so the page
  and pump-research's reports can't disagree. `bump-upstream.yml` moves the pin to each new pump-research `main` commit, only if `npm run check`
  passes, and commits it to `main` as github-actions[bot] (so pull first). By hand: `git submodule update --remote vendor/pump-research`,
  `npm run sync-deps`, `npm ci`, `npm run check`, commit the gitlink (and package files if they changed).
- `upstream/`: the workflow pump-research needs (on its `main` and `data` branches, with a token) to start `watch-upstream` on each of its commits.
- `src/bots-shared.ts`: the bot definition and the exit-race population, mirrored from pump-research's `bots.ts` (computed inline there). `npm run check`
  rebuilds pump-research's bots report on the same data and fails on any difference. When pump-research exports these, import them and delete this file.
- `src/build.ts`: reads `./data`, computes the page data, embeds it into `src/page.html` (plain HTML/SVG/JS, no framework, no runtime dependencies).
- `src/fetch-data.ts`: copies pump-research's `data` branch (public) into `./data` with pump-research's own copier, and records the commit in
  `data/source.json`; `build.ts` shows it on the page and writes `dist/version.json` (what the live page was built from).

## Stack
Node 24 + TypeScript via `tsx`, CommonJS (no `"type": "module"`: pump-sdk's ESM build crashes on anchor's BN export). Dependencies and the lockfile
match pump-research's (its modules need them); `npm run sync-deps` copies them from the pinned submodule. After a dependency change, test `npm ci` with the newest npm 11.

## Rules
- Facts only: outcomes from the ledger (`summarize`), labels from `labelBuyers`; nothing simulated or estimated on the page. Label anything else as such.
- Never sign or send transactions; no keypairs, no RPC keys (this repo needs no RPC at all).
- `data/` and `dist/` are gitignored: they hold full wallet addresses. Never commit them. The owner chose to publish the page on GitHub Pages
  (2026-12-02): `.github/workflows/pages.yml` builds and deploys it (on push, by hand, or started by `watch-upstream.yml` for a pump-research `data`
  commit the live `version.json` doesn't name, or by `bump-upstream.yml`), only when `npm run check` passes. `watch-upstream` runs when
  pump-research starts it (see `upstream/`) and on a schedule that GitHub honours only every few hours. Check the page at
  phone width (390 px) after layout changes: it must not scroll sideways, and taps must show what hovers show.
- Times people read are IST (UTC+05:30), via pump-research's `src/time.ts`.
- Text from the data (coin symbols, names) is untrusted: the page inserts it with `textContent`, and `build.ts` escapes `<` in the embedded JSON.
- Before committing: `npm run fetch-data` (if `./data` is stale) and `npm run check`.

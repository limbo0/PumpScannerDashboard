// `npm run fetch-data`: copy pump-research's shared data into ./data: run files, ledgers, early-buyer files, the bots file and RPC usage, from the
// `data` branch of the public pump-research repo (the newest commit only). Read-only on that repo; uses pump-research's own copier.
import { spawnSync } from "node:child_process";
import { copied, copyRuns } from "../vendor/pump-research/src/fetch-data";

const REPO = "https://github.com/limbo0/pump-research.git";
const r = spawnSync("git", ["fetch", "--quiet", "--depth", "1", REPO, "data"], { stdio: "inherit", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, timeout: 600_000 });
if (r.status !== 0) { console.error(`git fetch of ${REPO} (data branch) failed`); process.exit(1); }
console.log(`${copyRuns().length} run files → ./data, ${copied.ledgers} ledger files → ./data/ledgers, ${copied.early} early-buyer files → ./data/early`);

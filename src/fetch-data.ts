// `npm run fetch-data`: copy pump-research's shared data into ./data: run files, ledgers, early-buyer files, the bots file and RPC usage, from the
// `data` branch of the public pump-research repo (the newest commit only). Read-only on that repo; uses pump-research's own copier.
import { execFileSync, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { copied, copyRuns } from "../vendor/pump-research/src/fetch-data";

const REPO = "https://github.com/limbo0/pump-research.git";
const r = spawnSync("git", ["fetch", "--quiet", "--depth", "1", REPO, "data"], { stdio: "inherit", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, timeout: 600_000 });
if (r.status !== 0) { console.error(`git fetch of ${REPO} (data branch) failed`); process.exit(1); }
const runs = copyRuns().length;
// Which commit of pump-research's data branch this is: the page shows it, and the deployed site publishes it as version.json, which the
// watch-upstream workflow compares with the branch to know when to rebuild.
const sha = execFileSync("git", ["rev-parse", "FETCH_HEAD"], { encoding: "utf8" }).trim();
const time = Number(execFileSync("git", ["log", "-1", "--format=%ct", "FETCH_HEAD"], { encoding: "utf8" }).trim());
writeFileSync("data/source.json", JSON.stringify({ repo: REPO, branch: "data", sha, commitTime: time }, null, 1) + "\n");
console.log(`${runs} run files → ./data, ${copied.ledgers} ledger files → ./data/ledgers, ${copied.early} early-buyer files → ./data/early`
  + ` (pump-research data@${sha.slice(0, 7)})`);

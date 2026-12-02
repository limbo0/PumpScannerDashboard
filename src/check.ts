// `npm run check`: (1) typecheck; (2) with data in ./data: build the page, rebuild pump-research's bots report (its own bots.ts, offline) on the
// same data, and fail if the page's bots and exit race differ from the report's. That keeps src/bots-shared.ts equal to pump-research's definition.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let failed = false;
const step = (name: string, ok: boolean, detail: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}\n      ${detail}`); if (!ok) failed = true; };
const tsx = join("node_modules", ".bin", "tsx");

if (!existsSync("vendor/pump-research/src/early-core.ts")) {
  console.error("vendor/pump-research is missing: run `git submodule update --init --depth 1`"); process.exit(1);
}
const tsc = spawnSync(join("node_modules", ".bin", "tsc"), [], { encoding: "utf8" });
step("typecheck", tsc.status === 0, tsc.status === 0 ? "tsc clean" : (tsc.stdout + tsc.stderr).trim());

if (!existsSync("data/ledgers") || !existsSync("data/early") || !existsSync("data/bots")) {
  console.log("SKIP  page vs pump-research's bots report\n      no ledgers, early-buyer files or bots file in ./data: run `npm run fetch-data` first");
} else {
  const dir = mkdtempSync(join(tmpdir(), "dash-check-")), out = join(dir, "index.html");
  try {
    execFileSync(tsx, ["src/build.ts", "--out", out], { stdio: ["ignore", "ignore", "inherit"] });
    const html = readFileSync(out, "utf8");
    const D = JSON.parse(html.slice(html.indexOf("const D = ") + 10, html.indexOf(";\nconst NS")));
    const report = execFileSync(tsx, ["vendor/pump-research/src/bots.ts", "--report-only", "--no-report"], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
    const diffs: string[] = [];
    const nBots = Number(report.match(/\*\*(\d+) bots\*\*/)?.[1]);
    if (nBots !== D.counts.bots) diffs.push(`bots: report ${nBots}, page ${D.counts.bots}`);
    // The exit race groups: launches, win rate, result per SOL (the report rounds to 0.1%).
    const pc = (x: number) => `${(x * 100).toFixed(1)}%`;
    const rows: [string, number][] = [["before any of its bots sold", 0], ["after the first bot, before the median bot", 1], ["after the median bot", 2]];
    for (const [lab, z] of rows) {
      const m = report.match(new RegExp(`\\| ${lab} \\| (\\d+) \\| ([\\d.]+%) \\| (-?[\\d.]+%) \\|`));
      const ps = D.race.filter((p: any) => p.zone === z), k = ps.filter((p: any) => p.win).length;
      const cost = ps.reduce((s: number, p: any) => s + (D.replays[p.i].cost || 0), 0), res = ps.reduce((s: number, p: any) => s + (D.replays[p.i].cost ? D.replays[p.i].res : 0), 0);
      const page = [String(ps.length), ps.length ? pc(k / ps.length) : "–", cost ? pc(res / cost) : "–"];
      // Launches and win rate exactly; result per SOL within 0.15 points (the page keeps each launch to 0.001 SOL, the report sums lamports).
      if (!m || m[1] !== page[0] || m[2] !== page[1] || Math.abs(parseFloat(m[3]) - parseFloat(page[2])) > 0.15) diffs.push(`exit race "${lab}": report ${m ? m.slice(1, 4).join(" / ") : "missing"}, page ${page.join(" / ")}`);
    }
    // The bots' payoff on round vs other 2–5 SOL coins: settled pairs and total return.
    for (const [lab, key] of [["round amount \\(x\\.00\\)", "botsRound"], ["other amounts", "botsOther"]] as const) {
      const m = report.match(new RegExp(`\\| ${lab} \\| (\\d+) \\| [\\d.]+% \\| -?[\\d.]+% \\| (-?[\\d.]+%) \\|`));
      const [n, net, inn] = D.tiles[key];
      const page = [String(n), pc(net / inn)];
      if (!m || m[1] !== page[0] || Math.abs(parseFloat(m[2]) - parseFloat(page[1])) > 0.11) diffs.push(`bots' payoff ${lab}: report ${m ? `${m[1]} / ${m[2]}` : "missing"}, page ${page.join(" / ")}`);
    }
    step("page vs pump-research's bots report (same data)", !diffs.length,
      diffs.length ? diffs.join("\n      ") : `${D.counts.bots} bots; exit race ${D.race.length} launches in 3 groups and the bots' payoff match`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log(failed ? "\nsome checks failed" : "\nall checks pass");
process.exit(failed ? 1 : 0);

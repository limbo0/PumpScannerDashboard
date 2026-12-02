// `npm run build`: one static page to look at pump-research's data: the first seconds of each launch played back (who bought and sold when),
// the exit race over all launches, and the round-amount edge by day.
//   npm run build -- [--data data] [--out dist/index.html]
// Offline and read-only: reads what `npm run fetch-data` copied into ./data from pump-research's `data` branch (runs, ledgers, early-buyer files,
// bots file, RPC usage). Facts only: outcomes come from the ledger (`summarize`), labels from early-core.ts, both imported from pump-research
// (vendor/pump-research, a submodule), so the page uses the same functions as its reports; bots and the exit race from src/bots-shared.ts
// (checked against pump-research's bots report by `npm run check`). Nothing simulated or estimated.
// Writes one self-contained HTML file (data embedded, no network needed to open it) to dist/ (gitignored: it holds full addresses and is rebuilt
// from the data at any time).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { type BotFile, type BotPair, type EarlyCoin, type EarlyFile, LABELS, LINKED, labelBuyers, mergeBots, operatorWallets } from "../vendor/pump-research/src/early-core";
import { closed, loadLaunches, walk } from "../vendor/pump-research/src/launches";
import { type LedgerEvent, summarize } from "../vendor/pump-research/src/ledger-core";
import { readJson, runId } from "../vendor/pump-research/src/runs";
import { istDay, istTime } from "../vendor/pump-research/src/time";
import type { RunFile } from "../vendor/pump-research/src/types";
import { exitGames, findBots, isRound, settledPair } from "./bots-shared";

const { values: a } = parseArgs({ strict: true, options: {
  data: { type: "string", default: "data" }, out: { type: "string", default: "dist/index.html" },
} });
const DATA = a.data!, OUT = a.out!;
const r3 = (x: number) => Math.round(x * 1000) / 1000, r2 = (x: number) => Math.round(x * 100) / 100;
const SOL = (lamports: number) => r3(lamports / 1e9);
const q = (xs: number[], f: number) => { if (!xs.length) return NaN; const s = [...xs].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * f))]; };
const med = (xs: number[]) => q(xs, 0.5);

// ---------- load ----------
const early = new Map<string, EarlyCoin>();
for (const f of walk(join(DATA, "early")).sort()) {
  const ef = readJson<EarlyFile>(f); if (ef.version !== 1 || !Array.isArray(ef.coins)) continue;
  for (const c of ef.coins) { const o = early.get(c.mint); if (!c.skip && (!o || c.checkedAt > o.checkedAt)) early.set(c.mint, c); }
}
const botFiles = [join(DATA, "bots/bots.json"), join(DATA, "bots/bots.json.gz")].filter(existsSync);
const pairs = new Map(mergeBots(...botFiles.map((f) => readJson<BotFile>(f))).pairs.map((p) => [`${p.wallet} ${p.mint}`, p]));
const { ledgerFiles, coins: ledger, records, launches } = loadLaunches([join(DATA, "ledgers")], [DATA]);
if (!ledger.size) { console.error(`no ledgers in ${DATA}/ledgers (run \`npm run fetch-data\` first)`); process.exit(1); }
const operators = operatorWallets([...early.values()]);
const bots = findBots(early.values(), operators);
const games = exitGames(early.values(), ledger, operators, bots, pairs);
const gameOf = new Map(games.map((g) => [g.c.mint, g]));

// One dictionary of wallet addresses for the whole page (bots and deployers repeat across launches).
const walletIdx = new Map<string, number>(), wallets: string[] = [];
const wi = (w: string) => { let i = walletIdx.get(w); if (i === undefined) { i = wallets.length; wallets.push(w); walletIdx.set(w, i); } return i; };

// ---------- the bot registry (same numbers as reports/bots-*.md) ----------
const botRows = [...bots].map(([w, es]) => {
  const done = es.map((e) => pairs.get(`${w} ${e.mint}`)).filter(settledPair) as BotPair[];
  const holds = done.filter((p) => p.outcome!.firstBuyAt && p.outcome!.lastSellAt).map((p) => p.outcome!.lastSellAt! - p.outcome!.firstBuyAt!);
  return { w: wi(w), coins: es.length, deployers: new Set(es.map((e) => e.deployer)).size, settled: done.length,
    wins: done.filter((p) => p.outcome!.net > 0).length, net: SOL(done.reduce((s, p) => s + p.outcome!.net, 0)),
    solIn: SOL(done.reduce((s, p) => s + (p.outcome!.solIn ?? 0), 0)), hold: Number.isFinite(med(holds)) ? med(holds) : null };
});
const botIdx = new Map(botRows.map((b, i) => [wallets[b.w], i]));

// ---------- one replay per early-buyer coin ----------
// Time axis: seconds after the create tx by block time (whole seconds). Within one second, events are spread by slot order (slot time from this coin's
// own trades), so the order is right and the second is right; the position inside the second is approximate.
const GROUP = { dev: 0, linked: 1, bot: 2, other: 3 } as const;
const STATUS = ["win", "loss", "open", "moved", "no trade", "unresolved", "skipped", "no ledger"] as const;
const replays = [...early.values()].sort((x, y) => x.createTime - y.createTime || (x.mint < y.mint ? -1 : 1)).map((c) => {
  const W = new Set(c.wallets), lc = ledger.get(c.mint), l = lc ? summarize(lc) : null, rec = records.get(c.mint);
  const labels = labelBuyers(c, operators);
  const devTxs = (lc?.txs ?? []).filter((t) => !t.err).flatMap((t) => t.ev.filter((e): e is Extract<LedgerEvent, { e: "trade" }> => e.e === "trade" && W.has(e.user))
    .map((e) => ({ t: t.time - c.createTime, slot: t.slot, buy: e.buy, sol: e.sol })));
  const last = c.trades.at(-1), secPerSlot = last && last.t > 0 ? Math.min(0.6, Math.max(0.15, last.t / Math.max(1, last.slot - c.createSlot))) : 0.4;
  const firstSlot = new Map<number, number>();
  for (const { t, slot } of [...c.trades, ...devTxs]) firstSlot.set(t, Math.min(firstSlot.get(t) ?? Infinity, slot));
  const x = (t: number, slot: number) => r2(t + Math.min(0.95, Math.max(0, (slot - firstSlot.get(t)!) * secPerSlot)));

  // Other wallets in order of their first trade; dev wallets are one lane (from the ledger: complete, also after the window).
  const order: string[] = [];
  for (const t of c.trades) if (!W.has(t.user) && !order.includes(t.user)) order.push(t.user);
  const lane = new Map(order.map((w, i) => [w, i]));
  const ws = order.map((w) => {
    const lab = labels.get(w), g = lab && LINKED.has(lab) ? GROUP.linked : bots.has(w) ? GROUP.bot : GROUP.other;
    const p = g === GROUP.bot ? pairs.get(`${w} ${c.mint}`) : undefined, o = settledPair(p) ? p!.outcome! : undefined;
    return [wi(w), g, lab ? LABELS.indexOf(lab) : -1, botIdx.get(w) ?? -1,
      o?.firstSellAt ? o.firstSellAt - c.createTime : null, o?.lastSellAt ? o.lastSellAt - c.createTime : null,
      o ? SOL(o.net) : null, o?.solIn ? SOL(o.solIn) : null];
  });
  // Per trade: time, lane (-1 = dev), buy, SOL, curve sold after it (share of r0), and 1 when that wallet's window position is back to 0 after it.
  let tok = 0; const bal = new Map<string, number>();
  const tr = c.trades.map((t) => {
    tok += t.buy ? t.tok : -t.tok;
    const b = (bal.get(t.user) ?? 0) + (t.buy ? t.tok : -t.tok); bal.set(t.user, b);
    return [x(t.t, t.slot), W.has(t.user) ? -1 : lane.get(t.user)!, t.buy ? 1 : 0, SOL(t.sol), Math.round((tok / c.r0) * 1e4) / 1e4, b <= 0 ? 1 : 0];
  });
  const g = gameOf.get(c.mint);
  const zone = !g || g.botSells.length < 2 || g.l.firstSellAt === null ? null
    : g.l.firstSellAt < Math.min(...g.botSells) ? 0 : g.l.firstSellAt <= med(g.botSells) ? 1 : 2;
  return {
    m: c.mint, sym: rec?.symbol ?? "", d: wi(c.deployer), a: r3(c.devSol0), ct: c.createTime, cov: c.coveredSec,
    st: STATUS.indexOf(l ? l.status : "no ledger"), res: l ? SOL(l.result) : null, cost: l ? SOL(l.solIn) : null,
    fs: l?.firstSellAt ?? null, linked: [...labels.values()].some((x) => LINKED.has(x)) ? 1 : 0, zone,
    w: ws, tr, dv: devTxs.map((d) => [x(d.t, d.slot), d.buy ? 1 : 0, SOL(d.sol)]),
  };
});
const replayIdx = new Map(replays.map((r, i) => [r.m, i]));

// ---------- the exit race (same population and zones as reports/bots-*.md) ----------
const race = games.filter((g) => g.botSells.length >= 2 && g.l.firstSellAt !== null).map((g) => ({
  i: replayIdx.get(g.c.mint)!, dx: g.l.firstSellAt! - med(g.botSells), med: med(g.botSells), first: Math.min(...g.botSells), n: g.botSells.length,
  rps: g.l.solIn > 0 ? r3(g.l.result / g.l.solIn) : null, win: g.l.status === "win" ? 1 : 0,
  zone: g.l.firstSellAt! < Math.min(...g.botSells) ? 0 : g.l.firstSellAt! <= med(g.botSells) ? 1 : 2,
}));
const raceNoSell = games.filter((g) => g.botSells.length >= 2 && g.l.firstSellAt === null).length;
const allBotSells = games.filter((g) => g.botSells.length >= 2).flatMap((g) => g.botSells);

// ---------- the round-amount edge by day ----------
// Real devs (ledger), the launch-rules population: closed plain SOL launches with no other wallet buying in the create tx, dev buy 2–5 SOL.
const devSol = (m: string) => records.get(m)?.devSol0 ?? NaN;
const P = launches.filter((l) => closed(l) && l.type === "plain SOL" && records.has(l.mint) && l.f && l.createTxOtherBuyers === 0
  && devSol(l.mint) > 2 && devSol(l.mint) <= 5);
const days = [...new Set([...P.map((l) => istDay(l.t0)), ...games.map((g) => istDay(g.c.createTime))])].sort();
const daily = days.map((d) => {
  const ls = P.filter((l) => istDay(l.t0) === d), r = ls.filter((l) => isRound(devSol(l.mint))), o = ls.filter((l) => !isRound(devSol(l.mint)));
  const ps = (round: boolean) => games.filter((g) => istDay(g.c.createTime) === d && g.c.devSol0 > 2 && g.c.devSol0 <= 5 && isRound(g.c.devSol0) === round).flatMap((g) => g.ps);
  const bot = (xs: BotPair[]) => [xs.length, SOL(xs.reduce((s, p) => s + p.outcome!.net, 0)), SOL(xs.reduce((s, p) => s + (p.outcome!.solIn ?? 0), 0))];
  return { day: d, round: [r.length, r.filter((l) => l.status === "win").length], other: [o.length, o.filter((l) => l.status === "win").length],
    botsRound: bot(ps(true)), botsOther: bot(ps(false)) };
});

// ---------- status: runs and RPC usage ----------
const runs = readdirSync(DATA).filter((f) => /\.json(\.gz)?$/.test(f)).sort().flatMap((f) => {
  let rf: RunFile; try { rf = readJson<RunFile>(join(DATA, f)); } catch { return []; }
  if (rf.version !== 1 || !rf.run) return [];
  return [{ id: runId(f), start: istTime(rf.run.startedAt), collectMin: rf.run.collectMin, followMin: rf.run.followMin, pollSec: rf.run.pollSec,
    fastSec: rf.run.fastSec ?? null, coins: rf.coins.length, gaps: rf.run.wsGaps.length, finished: rf.run.endedAt !== null }];
});
const usagePath = join(DATA, "usage/history.json");
const usage = existsSync(usagePath) ? (() => {
  const h = JSON.parse(readFileSync(usagePath, "utf8")) as { at: string; usage: { host: string; unit: string; used: number | null; limit: number | null; cycleEnd?: string; error?: string }[] }[];
  const latest = new Map<string, { at: string; host: string; unit: string; used: number | null; limit: number | null; cycleEnd?: string; error?: string }>();
  for (const e of h) for (const u of e.usage) { const o = latest.get(u.host); if (!o || u.used !== null || o.used === null) latest.set(u.host, { at: e.at, ...u }); }
  return [...latest.values()].map((u) => ({ ...u, at: istTime(Date.parse(u.at) / 1000) }));
})() : [];

// ---------- headline numbers (facts) ----------
const wr = (ls: { status: string }[]) => [ls.length, ls.filter((l) => l.status === "win").length];
const closedPlain = launches.filter((l) => closed(l) && l.type === "plain SOL");
const zoneN = (z: number) => { const r = race.filter((x) => x.zone === z); return [r.length, r.filter((x) => x.win).length]; };
const botRet = (round: boolean) => {
  const ps = games.filter((g) => g.c.devSol0 > 2 && g.c.devSol0 <= 5 && isRound(g.c.devSol0) === round).flatMap((g) => g.ps);
  return [ps.length, SOL(ps.reduce((s, p) => s + p.outcome!.net, 0)), SOL(ps.reduce((s, p) => s + (p.outcome!.solIn ?? 0), 0))];
};
// The pump-research data commit (written by fetch-data) and the pinned pump-research code commit (the submodule).
const sourcePath = join(DATA, "source.json");
const source = existsSync(sourcePath) ? JSON.parse(readFileSync(sourcePath, "utf8")) as { sha: string; commitTime: number } : null;
const codeSha = (() => { try { return execFileSync("git", ["-C", join(__dirname, "../vendor/pump-research"), "rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { return null; } })();
const newest = Math.max(...[...ledger.values()].map((c) => c.checkedAt), ...[...early.values()].map((c) => c.checkedAt));
const payload = {
  builtAt: istTime(), dataAt: istTime(newest), dataSha: source?.sha ?? null, dataCommitAt: source ? istTime(source.commitTime) : null,
  counts: { runs: runs.length, recorded: records.size, ledgerFiles: ledgerFiles.length, launches: launches.length, closedPlain: closedPlain.length,
    early: early.size, bots: bots.size, pairs: pairs.size, settled: [...pairs.values()].filter(settledPair).length },
  tiles: { round: wr(P.filter((l) => isRound(devSol(l.mint)))), other: wr(P.filter((l) => !isRound(devSol(l.mint)))), zones: [0, 1, 2].map(zoneN),
    botsRound: botRet(true), botsOther: botRet(false), botSells: [q(allBotSells, 0.25), med(allBotSells), q(allBotSells, 0.75)], raceNoSell },
  labels: LABELS, status: STATUS, wallets, bots: botRows, replays, race, daily, runs, usage,
};

// ---------- write ----------
const template = readFileSync(join(__dirname, "page.html"), "utf8");
// Coin symbols and every other string are data, not markup: "<" is escaped so nothing in them can end the script element.
const json = JSON.stringify(payload).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, template.replace("/*__DATA__*/null", () => json));
// version.json: what this page was built from (read by .github/workflows/watch-upstream.yml to decide whether to rebuild).
writeFileSync(join(dirname(OUT), "version.json"), JSON.stringify({ data: source ? { sha: source.sha, commitTime: source.commitTime } : null,
  code: codeSha, builtAt: new Date().toISOString() }, null, 1) + "\n");
console.log(`${replays.length} launch replays, ${race.length} launches in the exit race, ${daily.length} days, ${bots.size} bots`
  + ` (${(json.length / 1e6).toFixed(1)} MB of data) → ${OUT}`);

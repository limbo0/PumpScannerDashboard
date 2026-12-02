// The bot definition and the exit-race population of pump-research's `npm run bots` (vendor/pump-research/src/bots.ts), as functions.
// bots.ts on pump-research's main computes them inline (in a script that runs on import), so they are mirrored here line for line.
// `npm run check` rebuilds pump-research's bots report on the same data and fails if the numbers here differ from it.
// Once pump-research exports these (from its early-core.ts), import them from there and delete this file.
import { type BotPair, type EarlyCoin, LINKED, labelBuyers, othersBuying } from "../vendor/pump-research/src/early-core";
import { type Launch, type LedgerFile, summarize } from "../vendor/pump-research/src/ledger-core";

/** A round dev buy: exactly x.00 SOL, at least 1 SOL (bots.ts `isRound`, launch-rules.ts `round`). */
export const isRound = (x: number) => x >= 0.995 && Math.abs(x - Math.round(x)) < 0.005;

/** A bot's early buy into one coin. */
export interface BotEntry { mint: string; deployer: string; devSol0: number; slots: number; t: number; sol: number; account?: string; funder?: string }
/**
 * The bots: wallets that bought in the early window of ≥ `minCoins` coins of ≥ `minDeployers` different deployers and were never linked to a
 * deployer (labelBuyers, with `operators` from operatorWallets). Returns each bot's entries, in coin (mint) order.
 */
export function findBots(coins: Iterable<EarlyCoin>, operators: Set<string>, minCoins = 3, minDeployers = 3): Map<string, BotEntry[]> {
  const entries = new Map<string, BotEntry[]>(), linkedSomewhere = new Set<string>();
  for (const c of [...coins].sort((x, y) => (x.mint < y.mint ? -1 : 1))) {
    const labels = labelBuyers(c, operators);
    for (const [w, v] of othersBuying(c)) {
      if (v.sol <= 0) continue;
      if (LINKED.has(labels.get(w)!)) { linkedSomewhere.add(w); continue; }
      const acct = c.trades.find((t) => t.user === w && t.account)?.account;
      const funder = c.buyers.find((b) => b.wallet === w)?.funding?.funder;
      entries.set(w, [...(entries.get(w) ?? []), { mint: c.mint, deployer: c.deployer, devSol0: c.devSol0, slots: v.first.slot - c.createSlot, t: v.first.t, sol: v.sol, account: acct, funder }]);
    }
  }
  return new Map([...entries].filter(([w, es]) => !linkedSomewhere.has(w) && es.length >= minCoins && new Set(es.map((e) => e.deployer)).size >= minDeployers));
}

/** A (bot, coin) pair whose trades are all known and done: it bought, holds nothing and moved nothing. */
export const settledPair = (p?: BotPair) => !!p?.outcome && p.outcome.complete && p.outcome.holds === 0 && !p.outcome.moved && p.outcome.buys > 0;

/** One launch in the exit race: the real dev's closed outcome and its bots' first sells (s after the create tx), from its settled bot pairs. */
export interface ExitGame { c: EarlyCoin; l: Launch; botSells: number[]; ps: BotPair[] }
/** The exit race population: closed launches (win/loss in the ledger) with no linked early buyer, with their bots' settled pairs. Sorted by mint. */
export function exitGames(coins: Iterable<EarlyCoin>, ledger: Map<string, LedgerFile["coins"][number]>, operators: Set<string>,
  bots: Map<string, BotEntry[]>, pairs: Map<string, BotPair>): ExitGame[] {
  const games: ExitGame[] = [];
  for (const c of [...coins].sort((x, y) => (x.mint < y.mint ? -1 : 1))) {
    const lc = ledger.get(c.mint); if (!lc) continue;
    const l = summarize(lc); if (l.status !== "win" && l.status !== "loss") continue;
    const labels = labelBuyers(c, operators); if ([...labels.values()].some((x) => LINKED.has(x))) continue;
    const ps = [...othersBuying(c).keys()].filter((w) => bots.has(w)).map((w) => pairs.get(`${w} ${c.mint}`)).filter(settledPair) as BotPair[];
    const botSells = ps.filter((p) => p.outcome!.firstSellAt).map((p) => p.outcome!.firstSellAt! - c.createTime);
    games.push({ c, l, botSells, ps });
  }
  return games;
}

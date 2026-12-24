// How values add up in a trade (4.4). One rule for the calculator, the finder, every trade's own page and the manager
// grades. Two things a straight sum gets wrong, both of which made a pile of ordinary pieces look like more than a star:
//  1. The 0–10,000 scale stops at 10,000, but the price of the very best players doesn't: nobody gives up the best
//     player in the league for his number in depth. So above ELITE_FROM a player counts for more in a trade than his
//     number, rising smoothly to half again at 10,000 (the elite premium). His listed value doesn't change.
//  2. A package is worth less than the sum of its parts: roster spots are limited and stars win weeks. A side's best
//     piece counts in full; every other piece is discounted more the smaller it is next to the best asset in the
//     whole deal, so four depth players don't add up to a star.
// Nothing here is tuned to a named player or trade.
export const ELITE_FROM = 7000, SCALE_TOP = 10000, ELITE_MAX = 0.5;
/** What one asset counts for in a trade: its value, plus the elite premium above 7,000. */
export function dealWeight(v: number): number {
  if (!(v > ELITE_FROM)) return Math.max(0, v || 0);
  return v * (1 + ELITE_MAX * Math.pow(Math.min(1, (v - ELITE_FROM) / (SCALE_TOP - ELITE_FROM)), 1.5));
}
/** What a set of assets counts for together. `top` is the value of the best asset in the whole deal, either side. */
export function packageValue(vals: number[], top?: number): number {
  const s = vals.filter((v) => v > 0).map(dealWeight).sort((a, b) => b - a); if (!s.length) return 0;
  const best = Math.max(dealWeight(top ?? 0), s[0]);
  return s.reduce((acc, v, i) => acc + (i === 0 ? v : v * (0.35 + 0.55 * Math.sqrt(v / best)) * Math.max(0.6, 1 - (i - 1) * 0.1)), 0);
}
/** Each side of a deal by the same rule, measured against the best asset anywhere in it. */
export function sidesValue(sides: number[][]): number[] {
  const top = Math.max(0, ...sides.flat());
  return sides.map((s) => Math.round(packageValue(s, top)));
}
/** One line that explains the rule, for the pages that show these numbers. */
export const DEAL_RULE = 'Trade totals aren’t a straight sum. A side’s best piece counts in full and each smaller piece counts for less, and a player above 7,000 counts for more than his number (up to half again at 10,000), because a star is worth more than the same value spread over several players.';

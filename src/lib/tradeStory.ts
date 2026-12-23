// The opening of a trade's own page (Dec 23, 2026): one heading and one short paragraph from every way the site reads a
// trade. It says who has had more from it so far, how it looked that day and what is still open. It never names a winner.
import type { Lens, LensKey, TradeEval } from './tradeLenses';
import { int, num } from './format';

export interface TellSide { roster: number; /** short name: "Kyle G.", "Curtis & Josiah" */ name: string; joint: boolean; /** what he got and gave, at the market's price that day */ then?: [number, number]; /** points started from it, through later trades too */ points: number }
const WORD: Record<number, string> = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six' };
const top = <T,>(l: T[], f: (x: T) => number | null) => [...l].filter((x) => f(x) != null).sort((a, b) => f(b)! - f(a)!);

export function tradeStory(ev: TradeEval, sides: TellSide[], label: (asset: string) => string): { head: string; text: string } {
  const of = (r: number) => sides.find((s) => s.roster === r)!, has = (s: TellSide) => (s.joint ? 'have' : 'has'), two = sides.length === 2, poss = (n: string) => `${n}’s`;
  const lens = (k: LensKey): Lens | undefined => ev.lenses.find((l) => l.key === k);
  // ---------- so far ----------
  const byPts = top(sides, (s) => s.points), P = byPts.length > 1 && byPts[0].points - byPts[1].points >= 1 ? byPts[0] : null;
  const val = lens('value'), byVal = top(val?.by ?? [], (x) => x.v), Q = val?.leader != null ? of(val.leader) : null;
  const pts = P ? `${P.name} ${has(P)} had ${two ? 'more' : 'the most'} points from it, counting later trades (${num(P.points)}${two ? ` to ${num(byPts[1].points)}` : ''})` : '';
  const left = Q ? `${two ? 'more' : 'the most'} left from it today (${int(byVal[0].v!)}${two && byVal[1] ? ` to ${int(byVal[1].v!)}` : ''} in trade value)` : '';
  const since = P && Q ? (P === Q ? `${pts}, and ${left}.` : `${pts}. ${Q.name} ${has(Q)} ${left}.`) : P ? `${pts}.` : Q ? `${Q.name} ${has(Q)} ${left}.` : 'Nobody has gotten clearly more from it so far.';
  // ---------- that day ----------
  const priced = sides.filter((s) => s.then && s.then[0] + s.then[1] > 0), best = top(priced, (s) => s.then![0] - s.then![1])[0], edge = best ? best.then![0] - best.then![1] : 0, close = !best || edge < 300 || edge < 0.1 * Math.max(...best.then!);
  const day = priced.length < 2 ? '' : close ? 'The market had it close to even that day. ' : `The market liked ${poss(best.name)} side that day, by ${int(edge)}. `;
  // ---------- still open ----------
  const big = ev.picksOut.filter((p) => p.share == null || p.share >= 0.25), n = new Set(ev.picksOut.flatMap((p) => p.assets)).size;
  const open = ev.unresolved && big.length ? ` Unused picks are still a big part of ${big.map((p) => poss(of(p.roster).name)).join(' and ')} side (${big.flatMap((p) => p.assets).map(label).join(', ')}), so it can still swing.` : n ? ` ${n === 1 ? 'One pick from it is' : `${WORD[n] ?? n} picks from it are`} still to come, a small part of the value.` : '';
  const head = ev.unresolved ? 'Still open' : P && Q ? (P === Q ? `More for ${P.name} so far` : `Points for ${P.name}, value for ${Q.name}`) : P ? `More points for ${P.name}` : Q ? `More left for ${Q.name}` : 'About even so far';
  return { head, text: `${day}${since}${open}` };
}

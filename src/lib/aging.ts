// How market value has changed with age over the last five years (data/aging.json): for each position and age, the average
// share of a player's value left after one and two years, and the middle half of outcomes around it.
export type Row = [mean: number, low: number, high: number, n: number];
export interface AgingFile { v: 1; built: string; one: Record<string, Record<string, Row>>; two: Record<string, Record<string, Row>>; /** next draft's picks a year from now, when they're rookies, by round */ near: Record<string, Row>; /** later drafts' picks a year from now */ far: Record<string, Row> }
export interface Ahead { mean: number; low: number; high: number; n: number }

/** The outlook for a player this age. Ages outside the history use the closest one that has it. */
export function ahead(f: AgingFile | null | undefined, pos: string | undefined, age: number | null | undefined, years: 1 | 2 = 1): Ahead | null {
  const t = f?.[years === 1 ? 'one' : 'two'][pos ?? '']; if (!t || age == null) return null; const ages = Object.keys(t).map(Number); if (!ages.length) return null;
  const a = Math.floor(age), k = ages.includes(a) ? a : ages.reduce((b, x) => (Math.abs(x - a) < Math.abs(b - a) ? x : b), ages[0]), [mean, low, high, n] = t[k]; return { mean, low, high, n };
}
/** A pick a year from now. The site already prices a pick at what GLDL's own picks from that spot have become, less a tenth
 *  for every extra year of waiting, so the next draft's picks should hold (with a rookie's wide range around it) and later
 *  ones gain that tenth back. The range is how far real picks have strayed from their average. */
export function pickAhead(f: AgingFile | null | undefined, round: number, yearsAway: number): Ahead {
  const far = yearsAway >= 2, mean = far ? 1 / 0.9 : 1, x = f?.[far ? 'far' : 'near']?.[String(Math.min(3, Math.max(1, round)))]; return x?.[0] ? { mean, low: (x[1] / x[0]) * mean, high: (x[2] / x[0]) * mean, n: x[3] } : { mean, low: 0.5, high: 1.4, n: 0 };
}
/** "Backs his age have lost about 31% of their value in a year." */
export function agingLine(pos: string, a: Ahead | null): string | null {
  if (!a || a.n < 10) return null; const word = ({ QB: 'Quarterbacks', RB: 'Backs', WR: 'Receivers', TE: 'Tight ends' } as Record<string, string>)[pos] ?? 'Players', d = Math.round((a.mean - 1) * 100);
  return Math.abs(d) < 5 ? `${word} his age have held their value over a year, on average.` : `${word} his age have ${d < 0 ? 'lost' : 'gained'} about ${Math.abs(d)}% in a year, on average.`;
}

// Number display preference: whole numbers (default), one decimal or two decimals. Set from the header button
// (cycles 0 → .0 → .00) or More → Display, and saved per device. Whatever the setting, an extra decimal appears
// only where rounding would hide the answer: two different scores that would look tied, or a tiny margin.
export type DecMode = 0 | 1 | 2;
const DEC_KEY = 'gldl.decimals';
let mode: DecMode = 0;
try {
  const v = typeof localStorage !== 'undefined' ? localStorage.getItem(DEC_KEY) : null;
  mode = v === '2' || v === 'always' ? 2 : v === '1' ? 1 : 0;
} catch { /* private mode */ }
export const decMode = (): DecMode => mode;
export const dp = (): number => mode;
export const DEC_LABELS: Record<DecMode, string> = { 0: 'Whole numbers', 1: 'One decimal', 2: 'Two decimals' };
// the masthead button shows a sample number in the current style, so its job is clear at a glance
export const DEC_SHORT: Record<DecMode, string> = { 0: '12', 1: '12.3', 2: '12.34' };
export function setDecMode(m: DecMode) {
  try { if (m) localStorage.setItem(DEC_KEY, String(m)); else localStorage.removeItem(DEC_KEY); } catch { /* private mode */ }
  location.reload();
}

const fix = (x: number, d: number) => (d === 0 ? Math.round(x).toString() : x.toFixed(d));
/** Decimals needed so two different numbers don't look equal (current setting, up to two). */
export const pairDecimals = (a: number, b: number): number => {
  for (let d = mode; d < 2; d++) if (a === b || fix(a, d) !== fix(b, d)) return d;
  return 2;
};
/** Decimals for two scores shown WITH their margin: the setting, plus more only when rounding would make a win look
 *  like a tie or make the shown margin disagree with the shown scores (168–162 "by 5" reads as wrong math; it
 *  becomes 168.4–162.9 by 5.5). One decimal count for both scores and the margin. */
const gapOf = (a: number, b: number) => Math.abs(Math.round(a * 100) - Math.round(b * 100)) / 100; // Sleeper scores are hundredths
export const lineDecimals = (a: number, b: number): number => {
  const m = gapOf(a, b);
  if (m > 0 && m < 1) return 2; // a sub-point margin always shows its hundredths (0.45, never 0 or 0.4)
  for (let d = mode; d < 2; d++) {
    const fa = Number(fix(a, d)), fb = Number(fix(b, d)), fm = Number(fix(m, d));
    if ((m === 0 || fa !== fb) && Math.abs(Math.abs(fa - fb) - fm) < 1e-9) return d;
  }
  return 2;
};
/** Two scores side by side, "121–99" (first score first); decimals only when they'd otherwise look tied. */
export const scorePair = (a: number, b: number, sep = '–') => { const d = pairDecimals(a, b); return `${fix(a, d)}${sep}${fix(b, d)}`; };
/** Two scores and the margin between them, all in decimals that agree with each other. */
export const scoreLine = (a: number, b: number) => { const d = lineDecimals(a, b); return { a: fix(a, d), b: fix(b, d), pair: `${fix(a, d)}–${fix(b, d)}`, margin: fix(gapOf(a, b), d), d }; };
export const whole = (x: number) => fix(x, mode);
/** A score shown against another score: the setting, with more decimals only if they'd otherwise look tied. */
export const vsScore = (x: number, other: number) => fix(x, pairDecimals(x, other));
/** A margin between two scores: the setting, with two decimals when it would otherwise show as 0. */
export const margin = (x: number) => (x !== 0 && fix(x, mode) === fix(0, mode) ? x.toFixed(2) : fix(x, mode));
/** Any score, total or difference in the decimals setting, but never a real nonzero amount shown as 0
 *  (a 0.45-point margin reads 0.45, not 0). Use vsScore when two scores sit side by side. */
export const num = (x: number) => margin(x);
/** An average or rate (not a score): the decimals setting, but at least one decimal while whole numbers would
 *  blur it (e.g. 0.4 TDs a week shouldn't read as 0). */
export const rate = (x: number) => (x !== 0 && mode === 0 && Math.abs(x) < 10 && Math.round(x) !== x ? x.toFixed(1) : fix(x, mode));
/** A share as a whole percentage ("—" when missing). */
export const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 100)}%`);

/** A column of numbers: whole (or the decimals setting) unless two different values would look the same,
 *  in which case just those get the extra decimal they need. */
export const distinct = (vals: number[]): string[] => vals.map((v) => fix(v, Math.max(mode, ...vals.map((o) => (o === v ? mode : pairDecimals(v, o))))));

const IRREGULAR: Record<string, string> = { loss: 'losses', match: 'matches', play: 'plays' };
/** "1 game", "3 games": a count with the right form of the word. */
export const plural = (n: number, word: string, many?: string) => `${n.toLocaleString()} ${n === 1 ? word : many ?? IRREGULAR[word] ?? `${word}s`}`;
/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st, 22nd. */
export const ordinal = (n: number) => { const t = n % 100; return `${n}${t >= 11 && t <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`; };

/** Decimals to show: the site setting, plus one more only when whole numbers would hide a difference
 *  (a non-zero value showing as 0, or two different values showing the same). */
export function need(xs: number[]): number {
  if (dp() > 0) return dp();
  const r = xs.map((x) => Math.round(x));
  if (xs.some((x, i) => Math.abs(x) >= 0.05 && r[i] === 0)) return 1;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) if (Math.abs(xs[i] - xs[j]) >= 0.05 && r[i] === r[j]) return 1;
  return 0;
}
/** A signed amount (luck, a swing) with the decimals `need` picked: +1, −0.4, 0. */
export const signed = (x: number, d: number) => `${x > 0.05 ? '+' : x < -0.05 ? '−' : ''}${(Math.round(Math.abs(x) * 10 ** d) / 10 ** d).toFixed(d)}`;

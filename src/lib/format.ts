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
export const whole = (x: number) => fix(x, mode);
/** A score shown against another score: the setting, with more decimals only if they'd otherwise look tied. */
export const vsScore = (x: number, other: number) => fix(x, pairDecimals(x, other));
/** A margin between two scores: the setting, with two decimals when it would otherwise show as 0. */
export const margin = (x: number) => (x !== 0 && fix(x, mode) === fix(0, mode) ? x.toFixed(2) : fix(x, mode));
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

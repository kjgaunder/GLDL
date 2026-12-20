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
export const DEC_SHORT: Record<DecMode, string> = { 0: '0', 1: '.0', 2: '.00' };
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

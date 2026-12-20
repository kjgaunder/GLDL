// "Show decimals" preference (header .00 button / More page). Auto = whole numbers, with decimals only where
// rounding would hide the answer. Always = two decimals on scores and points everywhere.
const DEC_KEY = 'gldl.decimals';
let always = false;
try { always = typeof localStorage !== 'undefined' && localStorage.getItem(DEC_KEY) === 'always'; } catch { /* private mode */ }
export const decimalsAlways = () => always;
export const dp = () => (always ? 2 : 0);
export function setDecimalsAlways(on: boolean) {
  try { if (on) localStorage.setItem(DEC_KEY, 'always'); else localStorage.removeItem(DEC_KEY); } catch { /* private mode */ }
  location.reload();
}

// Site-wide number rounding: whole numbers by default. Decimals only appear where rounding would hide the
// answer: two different scores that round to the same number, or a margin under one point.
export const whole = (x: number) => (always ? x.toFixed(2) : Math.round(x).toString());
/** A score shown against another score: whole unless both round to the same number but aren't equal. */
export const vsScore = (x: number, other: number) => (always || x !== other && Math.round(x) === Math.round(other) ? x.toFixed(2) : whole(x));
/** A margin between two scores: whole, but kept to two decimals when it's under one point. */
export const margin = (x: number) => (always || x !== 0 && Math.abs(x) < 1 ? x.toFixed(2) : whole(x));


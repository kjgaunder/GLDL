// Site-wide number rounding: whole numbers by default. Decimals only appear where rounding would hide the
// answer: two different scores that round to the same number, or a margin under one point.
export const whole = (x: number) => Math.round(x).toString();
/** A score shown against another score: whole unless both round to the same number but aren't equal. */
export const vsScore = (x: number, other: number) => (x !== other && Math.round(x) === Math.round(other) ? x.toFixed(2) : whole(x));
/** A margin between two scores: whole, but kept to two decimals when it's under one point. */
export const margin = (x: number) => (x !== 0 && Math.abs(x) < 1 ? x.toFixed(2) : whole(x));

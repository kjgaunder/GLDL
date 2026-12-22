/** Everyone tied for first by a value (to the hundredth by default). Empty input gives an empty list. */
export function leaders<T>(items: T[], value: (x: T) => number, eps = 0.005): T[] {
  if (!items.length) return [];
  const best = Math.max(...items.map(value));
  return items.filter((x) => Math.abs(value(x) - best) < eps);
}

/** The top n by a value, highest first, each with its place. Anyone tied with the nth place is kept too. */
export function ranked<T>(items: T[], value: (x: T) => number, n = 5, eps = 0.005): { x: T; v: number; rank: number }[] {
  const s = items.map((x) => ({ x, v: value(x) })).filter((r) => Number.isFinite(r.v)).sort((a, b) => b.v - a.v);
  const out: { x: T; v: number; rank: number }[] = [];
  s.forEach((r, i) => { const rank = i > 0 && Math.abs(s[i - 1].v - r.v) < eps ? out[i - 1].rank : i + 1; out.push({ ...r, rank }); });
  return out.filter((r) => r.rank <= n);
}

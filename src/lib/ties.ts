/** Everyone tied for first by a value (to the hundredth by default). Empty input gives an empty list. */
export function leaders<T>(items: T[], value: (x: T) => number, eps = 0.005): T[] {
  if (!items.length) return [];
  const best = Math.max(...items.map(value));
  return items.filter((x) => Math.abs(value(x) - best) < eps);
}

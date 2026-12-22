// Cache a calculation on the data objects it was made from, so pages that share an engine (Heartbreak and
// Villains, DNA and the Graveyard, the roster-history pages) compute it once per visit. Entries go away with
// the data objects themselves.
const store = new WeakMap<object, Map<string, unknown>>();
export function memoOn<T>(owners: (object | null | undefined)[], key: string, fn: () => T): T {
  const objs = owners.filter((o): o is object => !!o);
  if (!objs.length) return fn();
  let m = store.get(objs[0]); if (!m) { m = new Map(); store.set(objs[0], m); }
  // later owners are part of the key by identity
  const ids = objs.slice(1).map(idOf).join('|');
  const k = `${key}|${ids}`;
  if (!m.has(k)) m.set(k, fn());
  return m.get(k) as T;
}
const ids = new WeakMap<object, number>(); let next = 1;
function idOf(o: object) { let i = ids.get(o); if (!i) { i = next++; ids.set(o, i); } return i; }

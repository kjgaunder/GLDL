// Files built by the league's data job (scripts/data): real scoring plays, weekly points for every NFL player and the
// saved results of the heavy calculations. A copy ships with the site; newer weeks come from the data branch of the
// league's GitHub repo, which the job updates every week for free. Nothing here is needed for scores or standings.
const LOCAL = './data/';
const FRESH = 'https://raw.githubusercontent.com/kjgaunder/gldl/data/';
export interface DataIndex { v: number; built: string; files: Record<string, string> }

const files = new Map<string, Promise<unknown>>();
const json = async <T,>(url: string, ms = 12_000): Promise<T | null> => {
  const stop = new AbortController(); const id = setTimeout(() => stop.abort(), ms);
  try { const r = await fetch(url, { signal: stop.signal }); if (!r.ok || !(r.headers.get('content-type') ?? 'json').match(/json|text\/plain|octet/)) return null; return (await r.json()) as T; } catch { return null; } finally { clearTimeout(id); }
};
let index: Promise<{ local: DataIndex | null; fresh: DataIndex | null }> | null = null;
/** Both file lists, read once per visit (the fresh one again after 30 minutes on a page left open). */
let indexAt = 0;
export function dataIndex() {
  if (!index || Date.now() - indexAt > 30 * 60_000) { indexAt = Date.now(); index = Promise.all([json<DataIndex>(`${LOCAL}index.json`), json<DataIndex>(`${FRESH}index.json`, 6000)]).then(([local, fresh]) => ({ local, fresh })); }
  return index;
}
/** When the newest data was built (for "updated" notes). */
export const dataBuilt = async () => { const { local, fresh } = await dataIndex(); const t = [local?.built, fresh?.built].filter(Boolean).sort(); return t.length ? t[t.length - 1]! : null; };

/** One data file, or null when it doesn't exist (a week that hasn't been played, say). Kept for the visit. */
export function dataFile<T>(name: string): Promise<T | null> {
  const hit = files.get(name) as Promise<T | null> | undefined; if (hit) return hit;
  const p = (async () => {
    const { local, fresh } = await dataIndex();
    const a = local?.files[name], b = fresh?.files[name];
    if (!a && !b) return null;
    const newer = b && b !== a && (!a || (fresh!.built > local!.built));
    const order = newer ? [`${FRESH}${name}?${b}`, a && `${LOCAL}${name}?${a}`] : [a && `${LOCAL}${name}?${a}`, b && `${FRESH}${name}?${b}`];
    for (const u of order) if (u) { const d = await json<T>(u); if (d) return d; }
    return null;
  })();
  files.set(name, p); void p.then((d) => { if (!d) files.delete(name); });
  return p;
}

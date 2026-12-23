// Outside dynasty market values, blended into GLDL values. Source: Roster Audit's free public values API
// (superflex PPR, keyed by Sleeper player id, 0–10,000), which asks for a visible "Values by RosterAudit.com"
// link wherever its values appear. Fallback: Dynasty Dealer's free public API (needs a visible link too; it has
// no superflex dynasty values, so QBs are lifted to approximate superflex). Cached for 12 hours per browser.
// If neither loads, the site runs on GLDL data alone and says so.
export interface Market { values: Map<string, number>; source: 'rosteraudit' | 'dynastydealer'; label: string; url: string; fetchedAt: number }

const KEY = 'gldl.market.v1';
const TTL = 12 * 3600 * 1000;
const RA_PROXY = '/api/ra-values'; // Netlify rewrite to Roster Audit (avoids browser cross-site limits)
const RA = 'https://rosteraudit.com/wp-json/ra/v1/rankings/values?format_key=sf_ppr';
const DD = 'https://www.dynastydealer.com/api/player-values';

export function parseRosterAudit(j: unknown): Map<string, number> | null {
  if (!j || typeof j !== 'object') return null;
  const src = (j as { data?: unknown }).data && typeof (j as { data?: unknown }).data === 'object' ? (j as { data: Record<string, unknown> }).data : j as Record<string, unknown>;
  const m = new Map<string, number>();
  for (const [id, v] of Object.entries(src)) {
    if (!/^\d+$|^[A-Z]{2,3}$/.test(id) || !v || typeof v !== 'object') continue;
    const sf = Number((v as { sf?: unknown }).sf);
    if (Number.isFinite(sf)) m.set(id, Math.max(0, Math.min(10000, sf)));
  }
  return m.size > 100 ? m : null;
}
export function parseDynastyDealer(j: unknown, qbLift = 1.3): Map<string, number> | null {
  const list = (j as { players?: { sleeper_id?: string; position?: string; current_value?: number }[] })?.players;
  if (!Array.isArray(list)) return null;
  const m = new Map<string, number>();
  for (const p of list) if (p.sleeper_id && Number.isFinite(p.current_value)) m.set(String(p.sleeper_id), Math.min(10000, Math.round((p.current_value ?? 0) * (p.position === 'QB' ? qbLift : 1))));
  return m.size > 100 ? m : null;
}

async function get(url: string) {
  const stop = new AbortController(), id = setTimeout(() => stop.abort(), 9000);
  try { const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: stop.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.json(); } finally { clearTimeout(id); }
}
/** Every value on the site waits for this one, so a source that hangs is given up on for this visit after a few seconds
 *  (it's still saved for the next one if it turns up). */
const WAIT = 7000;

let inflight: Promise<Market | null> | null = null;
export function loadMarket(): Promise<Market | null> {
  try { const c = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (c && Date.now() - c.fetchedAt < TTL) return Promise.resolve({ ...c, values: new Map(c.values) }); } catch { /* no cache */ }
  if (inflight) return inflight;
  inflight = (async () => {
    for (const url of [RA_PROXY, RA]) {
      try { const v = parseRosterAudit(await get(url)); if (v) return save({ values: v, source: 'rosteraudit', label: 'Values by RosterAudit.com', url: 'https://rosteraudit.com', fetchedAt: Date.now() }); } catch { /* try next */ }
    }
    try { const v = parseDynastyDealer(await get(DD)); if (v) return save({ values: v, source: 'dynastydealer', label: 'Values by Dynasty Dealer', url: 'https://www.dynastydealer.com', fetchedAt: Date.now() }); } catch { /* none */ }
    return null;
  })();
  const all = inflight; inflight = Promise.race([all, new Promise<null>((r) => setTimeout(() => r(null), WAIT))]);
  return inflight;
}
function save(m: Market) { try { localStorage.setItem(KEY, JSON.stringify({ ...m, values: [...m.values] })); } catch { /* storage full or off */ } return m; }

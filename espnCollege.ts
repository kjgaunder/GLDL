// Live college numbers for the incoming rookies (4.3), so their profiles keep themselves up to date. Sleeper has no
// college players, so these come from ESPN's public site API: the same host the site already reads NFL scores from,
// with no key and no cost. Two calls per rookie: a search by name to find ESPN's id for him, then his player card
// (class, size and this season's headline stats). The match is strict (same name, same school, same position, and
// only one such player), so a namesake at another school is never shown as him. If ESPN can't be reached or the
// match isn't certain, the profile shows the numbers that were looked up by hand instead.
const BASE = 'https://site.api.espn.com/apis/common/v3';
export interface LiveProspect { id: string; classYear?: string; height?: string; weight?: string; /** the season the line is for, as ESPN labels it */ season?: string; line?: string; at: number }
/** Names ESPN lists differently from the rookie rankings. */
export const SEARCH_AS: Record<string, string> = { 'Giovanni Lopez': 'Gio Lopez', 'Connor Weigman': 'Conner Weigman' };
/** Schools ESPN names differently. */
export const SCHOOL_AS: Record<string, string> = { Cal: 'California' };
/** A name with case, punctuation and Jr./III endings taken out, so "T.J. Moore" and "TJ Moore" are the same man. */
export const plain = (s: string) => s.toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '').replace(/[^a-z]/g, '');

interface Item { id?: string; displayName?: string; type?: string; league?: string; position?: { abbreviation?: string }; teamRelationships?: { core?: { location?: string } }[] }
/** ESPN's id for this rookie, or null unless exactly one college player has his name, school and position. */
export function pickAthlete(json: unknown, name: string, school: string, pos: string): string | null {
  const items = ((json as { items?: Item[] } | null)?.items ?? []).filter((x) => x && x.type === 'player' && x.league === 'college-football' && x.id);
  const want = plain(SEARCH_AS[name] ?? name), at = SCHOOL_AS[school] ?? school;
  const hits = items.filter((x) => plain(x.displayName ?? '') === want && x.teamRelationships?.[0]?.core?.location === at && x.position?.abbreviation === pos);
  return hits.length === 1 ? hits[0].id! : null;
}
const PHRASE: Record<string, string | null> = {
  receptions: 'catches', receivingYards: 'yards', receivingTouchdowns: 'touchdowns', yardsPerReception: null,
  rushingAttempts: 'carries', rushingYards: 'yards', rushingTouchdowns: 'rushing touchdowns', yardsPerRushAttempt: null,
  completions: 'completions', passingAttempts: 'pass attempts', passingYards: 'passing yards', passingTouchdowns: 'touchdowns', interceptions: 'interceptions', adjQBR: 'QBR', QBRating: 'passer rating',
};
interface Card { athlete?: { displayHeight?: string; displayWeight?: string; displayExperience?: string; statsSummary?: { displayName?: string; statistics?: { name?: string; displayName?: string; displayValue?: string }[] } } }
/** His class, size and season line from ESPN's player card. Anything ESPN leaves out is left out here too. */
export function readAthlete(json: unknown): Omit<LiveProspect, 'id' | 'at'> | null {
  const a = (json as Card | null)?.athlete; if (!a) return null;
  const h = a.displayHeight?.match(/^(\d)'\s*(\d{1,2})"?$/), w = a.displayWeight?.match(/^(\d{3})\s*lbs?$/), s = a.statsSummary;
  const parts = (s?.statistics ?? []).filter((x) => x.name && x.displayValue != null && x.displayValue !== '' && PHRASE[x.name] !== null).map((x) => `${x.displayValue} ${PHRASE[x.name!] ?? (x.displayName ?? x.name!).toLowerCase()}`);
  const out = { classYear: a.displayExperience || undefined, height: h ? `${h[1]}-${h[2]}` : undefined, weight: w ? `${w[1]} lb` : undefined, season: s?.displayName?.match(/^(\d{4})\b/)?.[1], line: parts.length ? parts.join(', ') : undefined };
  return out.classYear || out.height || out.line ? out : null;
}

const HOURS = 3_600_000, FRESH = 6 * HOURS, key = (name: string, school: string) => `gldl.espn.${plain(name)}.${plain(school)}`;
const load = (k: string): LiveProspect | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as LiveProspect | null; } catch { return null; } };
const save = (k: string, v: LiveProspect) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
type Fetcher = (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
/** The rookie's live card, read at most every six hours on this device. Null when ESPN can't be reached or the match isn't certain. */
export async function liveProspect(name: string, school: string, pos: string, fetcher: Fetcher = (u) => fetch(u), now = Date.now()): Promise<LiveProspect | null> {
  const k = key(name, school), had = load(k);
  if (had && now - had.at < FRESH) return had;
  try {
    let id = had?.id ?? null;
    if (!id) { const r = await fetcher(`${BASE}/search?query=${encodeURIComponent(SEARCH_AS[name] ?? name)}&limit=10&type=player&sport=football`); if (!r.ok) return had; id = pickAthlete(await r.json(), name, school, pos); }
    if (!id) return null;
    const r = await fetcher(`${BASE}/sports/football/college-football/athletes/${id}`); if (!r.ok) return had;
    const got = readAthlete(await r.json()); if (!got) return had;
    const out = { id, ...got, at: now }; save(k, out); return out;
  } catch { return had; } // offline or blocked: the last good read, or nothing
}

// Read-only Sleeper API adapter (https://docs.sleeper.com). No credentials, no writes.
import { cacheGet, cacheSet } from './cache';
import { FIXTURES, isFixtureMode } from './fixtures';

export const API = 'https://api.sleeper.app/v1';
export const ROOT = 'https://api.sleeper.app'; // undocumented stats/projections endpoints live here

export interface SLeague {
  league_id: string; name: string; season: string; status: string; season_type: string;
  total_rosters: number; previous_league_id: string | null; draft_id: string;
  settings: Record<string, number>; roster_positions: string[]; metadata?: Record<string, string>; scoring_settings?: Record<string, number>;
}
export interface SUser { user_id: string; display_name: string; avatar?: string; metadata?: { team_name?: string } }
export interface SRoster {
  roster_id: number; owner_id: string | null; co_owners: string[] | null; players: string[] | null; starters?: string[]; reserve?: string[] | null; taxi?: string[] | null;
  settings: { wins: number; losses: number; ties: number; fpts?: number; fpts_decimal?: number; fpts_against?: number; fpts_against_decimal?: number; division?: number; ppts?: number; ppts_decimal?: number };
}
export interface SMatchup { roster_id: number; matchup_id: number | null; points: number; players?: string[]; custom_points?: number | null; starters?: string[]; starters_points?: number[]; players_points?: Record<string, number> }
export interface SBracket { r: number; m: number; t1: number | null; t2: number | null; w: number | null; l: number | null; p?: number; t1_from?: { w?: number; l?: number }; t2_from?: { w?: number; l?: number } }
export interface STransaction {
  transaction_id: string; type: 'trade' | 'waiver' | 'free_agent' | 'commissioner'; status: string; created: number; status_updated?: number; leg: number;
  roster_ids: number[]; adds: Record<string, number> | null; drops: Record<string, number> | null;
  draft_picks: { season: string; round: number; roster_id: number; previous_owner_id: number; owner_id: number }[];
  settings?: Record<string, unknown> | null;
}
export interface SDraft { draft_id: string; season: string; type: string; status: string; start_time?: number; last_picked?: number; slot_to_roster_id?: Record<string, number> | null; settings?: { rounds?: number; teams?: number } }
export interface SDraftPick { player_id: string; picked_by: string; roster_id: string | number; round: number; draft_slot: number; pick_no: number; metadata?: { first_name?: string; last_name?: string; position?: string; team?: string } }
export interface EspnArticle { headline: string; description?: string; published: string; links?: { web?: { href?: string } }; categories?: { type?: string; description?: string; athleteId?: number }[]; premium?: boolean }
export interface SGame { status: 'complete' | 'pre_game' | 'in_game' | string; date: string; home: string; away: string; week: number; game_id: string }
export interface SStatLine { player_id: string; week?: number; season?: string; team?: string; opponent?: string; date?: string; game_id?: string; stats: Record<string, number>; player?: { first_name?: string; last_name?: string; position?: string; team?: string; injury_status?: string | null } }
export interface SNflState { week: number; season: string; season_type: string; league_season?: string; display_week?: number; leg?: number; previous_season?: string; season_start_date?: string }
export interface SPlayer { player_id: string; full_name?: string; first_name?: string; last_name?: string; position?: string; team?: string | null; fantasy_positions?: string[]; age?: number; years_exp?: number; college?: string; height?: string; weight?: string; number?: number; active?: boolean; status?: string; injury_status?: string | null; injury_body_part?: string | null; injury_notes?: string | null; depth_chart_position?: string | null; depth_chart_order?: number | null; search_rank?: number; news_updated?: number | null; birth_date?: string; gsis_id?: string | null; metadata?: Record<string, string> | null }

export type ApiErrorKind = 'network' | 'http' | 'parse';
export class ApiError extends Error {
  kind: ApiErrorKind; status: number | null;
  constructor(kind: ApiErrorKind, status: number | null, msg: string) { super(msg); this.kind = kind; this.status = status; }
}

const inflight = new Map<string, Promise<unknown>>();

async function rawGet<T>(path: string): Promise<T> {
  if (isFixtureMode()) {
    // fixture mode only: a request log the QA scripts read to find duplicate or wasted requests
    try { ((globalThis as { __gldlReq?: string[] }).__gldlReq ??= []).push(path); } catch { /* ignore */ }
    await new Promise((r) => setTimeout(r, 60));
    if (path in FIXTURES) return FIXTURES[path] as T;
    if (/\/matchups\/|\/rosters$|\/users$/.test(path)) return [] as T; // uncaptured weeks/seasons are empty, never invented
    throw new ApiError('http', 404, `Not captured in fixture mode: ${path}`);
  }
  let res: Response;
  try { res = await fetch(path.startsWith('http') ? path : API + path, { headers: { Accept: 'application/json' } }); }
  catch (e) { throw new ApiError('network', null, `Could not reach Sleeper (${(e as Error).message}). The network may be offline or blocking api.sleeper.app.`); }
  if (!res.ok) throw new ApiError('http', res.status, `Sleeper returned HTTP ${res.status} for ${path}`);
  try { return (await res.json()) as T; } catch { throw new ApiError('parse', res.status, `Sleeper sent an unreadable response for ${path}`); }
}

export interface Fetched<T> { data: T; fetchedAt: number; fromCache: boolean; stale: boolean }

// A request that just failed isn't retried by every page that asks for it for a short while (Sleeper down, a
// 404 for data that doesn't exist yet): the same error comes back at once. A Refresh (force) always retries.
const failed = new Map<string, { t: number; e: unknown }>();
const FAIL_HOLD = 45_000;
/** Forget the failures, so the next request goes out right away: the connection is back, or someone asked. */
export const retryNow = () => failed.clear();
if (typeof window !== 'undefined') window.addEventListener('online', retryNow);

/** Cached GET. Shares in-flight requests. Returns cached data when fresh unless force. */
export async function get<T>(path: string, ttlMs: number, force = false): Promise<Fetched<T>> {
  const key = (isFixtureMode() ? 'fx:' : 'sl:') + path;
  const hit = await cacheGet(key);
  if (hit && !force && Date.now() - hit.t < ttlMs) return { data: hit.v as T, fetchedAt: hit.t, fromCache: true, stale: false };
  const f = failed.get(key);
  if (f && !force && !hit && Date.now() - f.t < FAIL_HOLD) throw f.e;
  const fetchIt = () => {
    let p = inflight.get(key) as Promise<T> | undefined;
    if (!p) {
      p = rawGet<T>(path).then(async (d) => { failed.delete(key); await cacheSet(key, d); return d; }, (e) => { failed.set(key, { t: Date.now(), e }); throw e; }).finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    return p;
  };
  // Slow-changing data (an hour or longer between refreshes): show what we have at once and refresh it in the
  // background for next time, but only while the saved copy is still recent: up to twice its refresh time, and never
  // more than six hours past due (hourly stats: under two hours old). It used to allow a week, so a browser that had
  // last opened a player before Sunday showed him without Sunday's game (Kyle, Dec 24, 2026). Anything older waits
  // for the fresh numbers; live and short-lived data always waits.
  if (hit && !force && ttlMs >= HOUR && Date.now() - hit.t < staleFirstFor(ttlMs)) {
    fetchIt().catch(() => { /* keep the cached copy */ });
    return { data: hit.v as T, fetchedAt: hit.t, fromCache: true, stale: true };
  }
  const p = fetchIt();
  try {
    const data = await p;
    return { data, fetchedAt: Date.now(), fromCache: false, stale: false };
  } catch (e) {
    if (hit) return { data: hit.v as T, fetchedAt: hit.t, fromCache: true, stale: true }; // serve stale on failure
    throw e;
  }
}

const POS_Q = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => `&position[]=${p}`).join('');
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** How old a saved copy may be and still be shown first while a fresh one is fetched. */
export const staleFirstFor = (ttlMs: number) => ttlMs + Math.min(ttlMs, 6 * HOUR);
export const TTL = { live: 45_000, short: 2 * MIN, medium: 10 * MIN, hour: HOUR, day: DAY, archive: 30 * DAY };

export const sleeper = {
  state: (force = false) => get<SNflState>('/state/nfl', 5 * MIN, force),
  league: (id: string, ttl = TTL.hour, force = false) => get<SLeague>(`/league/${id}`, ttl, force),
  users: (id: string, ttl = TTL.hour) => get<SUser[]>(`/league/${id}/users`, ttl),
  rosters: (id: string, ttl = TTL.medium, force = false) => get<SRoster[]>(`/league/${id}/rosters`, ttl, force),
  matchups: (id: string, week: number, ttl = TTL.live, force = false) => get<SMatchup[]>(`/league/${id}/matchups/${week}`, ttl, force),
  winners: (id: string, ttl = TTL.medium) => get<SBracket[]>(`/league/${id}/winners_bracket`, ttl),
  losers: (id: string, ttl = TTL.medium) => get<SBracket[]>(`/league/${id}/losers_bracket`, ttl),
  transactions: (id: string, week: number, ttl = TTL.short) => get<STransaction[]>(`/league/${id}/transactions/${week}`, ttl),
  tradedPicks: (id: string, ttl = TTL.hour) => get<unknown[]>(`/league/${id}/traded_picks`, ttl),
  drafts: (id: string, ttl = TTL.hour) => get<SDraft[]>(`/league/${id}/drafts`, ttl),
  draft: (draftId: string, ttl = TTL.hour) => get<SDraft>(`/draft/${draftId}`, ttl),
  draftPicks: (draftId: string, ttl = TTL.hour) => get<SDraftPick[]>(`/draft/${draftId}/picks`, ttl),
  userLeagues: (userId: string, season: string) => get<SLeague[]>(`/user/${userId}/leagues/nfl/${season}`, TTL.hour),
  projections: (season: string, week: number) => get<SStatLine[]>(`${ROOT}/projections/nfl/${season}/${week}?season_type=regular${POS_Q}`, 30 * MIN),
  weekStats: (season: string, week: number, ttl = TTL.short) => get<SStatLine[]>(`${ROOT}/stats/nfl/${season}/${week}?season_type=regular${POS_Q}`, ttl),
  seasonProjections: (season: string, ttl = TTL.hour) => get<SStatLine[]>(`${ROOT}/projections/nfl/${season}?season_type=regular${POS_Q}`, ttl),
  seasonStats: (season: string, ttl = TTL.hour) => get<SStatLine[]>(`${ROOT}/stats/nfl/${season}?season_type=regular${POS_Q}`, ttl),
  playerWeeklyProj: (pid: string, season: string) => get<Record<string, SStatLine | null>>(`${ROOT}/projections/nfl/player/${pid}?season_type=regular&season=${season}&grouping=week`, TTL.hour),
  playerWeekly: (pid: string, season: string) => get<Record<string, SStatLine | null>>(`${ROOT}/stats/nfl/player/${pid}?season_type=regular&season=${season}&grouping=week`, TTL.hour),
  schedule: (season: string, ttl = 10 * MIN, force = false) => get<SGame[]>(`${ROOT}/schedule/nfl/regular/${season}`, ttl, force),
  trending: (kind: 'add' | 'drop', limit = 15) => get<{ player_id: string; count: number }[]>(`/players/nfl/trending/${kind}?lookback_hours=24&limit=${limit}`, 30 * MIN),
  espnNews: () => get<{ articles: EspnArticle[] }>('https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=40', 15 * MIN),
  players: () => get<Record<string, SPlayer>>('/players/nfl', TTL.day), // ~5 MB: at most daily
};

export const pts = (whole?: number, dec?: number) => (whole ?? 0) + (dec ?? 0) / 100;

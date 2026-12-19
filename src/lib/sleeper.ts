// Read-only Sleeper API adapter (https://docs.sleeper.com). No credentials, no writes.
import { cacheGet, cacheSet } from './cache';
import { FIXTURES, isFixtureMode } from './fixtures';

export const API = 'https://api.sleeper.app/v1';

export interface SLeague {
  league_id: string; name: string; season: string; status: string; season_type: string;
  total_rosters: number; previous_league_id: string | null; draft_id: string;
  settings: Record<string, number>; roster_positions: string[]; metadata?: Record<string, string>;
}
export interface SUser { user_id: string; display_name: string; avatar?: string; metadata?: { team_name?: string } }
export interface SRoster {
  roster_id: number; owner_id: string | null; co_owners: string[] | null; players: string[] | null; starters?: string[]; reserve?: string[] | null;
  settings: { wins: number; losses: number; ties: number; fpts?: number; fpts_decimal?: number; fpts_against?: number; fpts_against_decimal?: number; division?: number; ppts?: number; ppts_decimal?: number };
}
export interface SMatchup { roster_id: number; matchup_id: number | null; points: number; players?: string[]; custom_points?: number | null; starters?: string[]; starters_points?: number[]; players_points?: Record<string, number> }
export interface SBracket { r: number; m: number; t1: number | null; t2: number | null; w: number | null; l: number | null; p?: number; t1_from?: { w?: number; l?: number }; t2_from?: { w?: number; l?: number } }
export interface STransaction {
  transaction_id: string; type: 'trade' | 'waiver' | 'free_agent' | 'commissioner'; status: string; created: number; status_updated?: number; leg: number;
  roster_ids: number[]; adds: Record<string, number> | null; drops: Record<string, number> | null;
  draft_picks: { season: string; round: number; roster_id: number; previous_owner_id: number; owner_id: number }[];
  waiver_budget?: unknown[]; settings?: { waiver_bid?: number } | null;
}
export interface SDraft { draft_id: string; season: string; type: string; status: string; start_time?: number; last_picked?: number; slot_to_roster_id?: Record<string, number> | null; settings?: { rounds?: number; teams?: number } }
export interface SDraftPick { player_id: string; picked_by: string; roster_id: string | number; round: number; draft_slot: number; pick_no: number; metadata?: { first_name?: string; last_name?: string; position?: string; team?: string } }
export interface SNflState { week: number; season: string; season_type: string; display_week?: number; leg?: number; previous_season?: string; season_start_date?: string }
export interface SPlayer { player_id: string; full_name?: string; first_name?: string; last_name?: string; position?: string; team?: string | null; fantasy_positions?: string[] }

export type ApiErrorKind = 'network' | 'http' | 'parse';
export class ApiError extends Error {
  kind: ApiErrorKind; status: number | null;
  constructor(kind: ApiErrorKind, status: number | null, msg: string) { super(msg); this.kind = kind; this.status = status; }
}

const inflight = new Map<string, Promise<unknown>>();

async function rawGet<T>(path: string): Promise<T> {
  if (isFixtureMode()) {
    await new Promise((r) => setTimeout(r, 60));
    if (path in FIXTURES) return FIXTURES[path] as T;
    if (/\/matchups\/|\/rosters$|\/users$/.test(path)) return [] as T; // uncaptured weeks/seasons are empty, never invented
    throw new ApiError('http', 404, `Not captured in fixture mode: ${path}`);
  }
  let res: Response;
  try { res = await fetch(API + path, { headers: { Accept: 'application/json' } }); }
  catch (e) { throw new ApiError('network', null, `Could not reach Sleeper (${(e as Error).message}). The network may be offline or blocking api.sleeper.app.`); }
  if (!res.ok) throw new ApiError('http', res.status, `Sleeper returned HTTP ${res.status} for ${path}`);
  try { return (await res.json()) as T; } catch { throw new ApiError('parse', res.status, `Sleeper sent an unreadable response for ${path}`); }
}

export interface Fetched<T> { data: T; fetchedAt: number; fromCache: boolean; stale: boolean }

/** Cached GET. Shares in-flight requests. Returns cached data when fresh unless force. */
export async function get<T>(path: string, ttlMs: number, force = false): Promise<Fetched<T>> {
  const key = (isFixtureMode() ? 'fx:' : 'sl:') + path;
  const hit = await cacheGet(key);
  if (hit && !force && Date.now() - hit.t < ttlMs) return { data: hit.v as T, fetchedAt: hit.t, fromCache: true, stale: false };
  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = rawGet<T>(path).then(async (d) => { await cacheSet(key, d); return d; }).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  try {
    const data = await p;
    return { data, fetchedAt: Date.now(), fromCache: false, stale: false };
  } catch (e) {
    if (hit) return { data: hit.v as T, fetchedAt: hit.t, fromCache: true, stale: true }; // serve stale on failure
    throw e;
  }
}

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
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
  players: () => get<Record<string, SPlayer>>('/players/nfl', TTL.day), // ~5 MB: at most daily
};

export const pts = (whole?: number, dec?: number) => (whole ?? 0) + (dec ?? 0) / 100;

// Season model: walks linked Sleeper seasons, maps owners to people, builds teams and game logs.
import { OWNER_MAP, SEASON_OWNER_OVERRIDES, ROOT_LEAGUE_ID, PEOPLE, personById, type PersonId } from '../data/league';
import { sleeper, TTL, pts, type SLeague, type SUser, type SRoster, type SMatchup, type SBracket } from './sleeper';
import { rankC4, type H2HGame } from './standings';
import { rulesForSeason } from '../data/seasonRules';
import { HISTORY, applyLiveResults } from '../data/history';
import { buildBracket, type Seeded } from './bracket';

export const DIVISIONAL_FROM = 2026;

export interface Team {
  rosterId: number; key: string; season: string;
  people: PersonId[]; userIds: string[]; usernames: string[]; teamName: string;
  division: number | null; wins: number; losses: number; ties: number; pf: number; pa: number;
  joint: boolean; unmapped: string[]; assumedOwner?: boolean;
}
export interface Side { rosterId: number; key: string; people: PersonId[]; teamName: string; points: number }
/** One status for a game everywhere on the site (audit, Dec 2026):
 *  tbd = an opponent isn't decided yet · awaiting = both teams are set by results but Sleeper hasn't posted the
 *  matchup (shown as anticipated) · scheduled = posted, not kicked off · live = its week has kicked off · final. */
export type GameState = 'tbd' | 'awaiting' | 'scheduled' | 'live' | 'final';
export interface Game {
  id: string; season: string; weeks: number[]; type: 'regular' | 'playoff' | 'consolation';
  label?: string; a: Side; b: Side; winner: 'a' | 'b' | 'tie' | null; final: boolean; note?: string;
  state?: GameState;
  /** Each week of the game: Sleeper's matchup number and both scores that week (two entries for a two-week round). */
  legs?: { week: number; mid: number | null; a: number; b: number }[];
  /** Set on one week of a two-week game (see weekly() in games.ts): which week, and the whole game. */
  leg?: { n: number; of: number; series: Game };
}
/** A week has kicked off once any roster has a point (or a negative score) in it. Before kickoff Sleeper sends
 *  every lineup with zeros, which must never read as a played week. */
export const weekStarted = (ms: SMatchup[] | undefined) => !!ms?.some((m) => (m.custom_points ?? m.points ?? 0) !== 0 || Object.values(m.players_points ?? {}).some((p) => p !== 0));
export interface SeasonData {
  leagueId: string; season: string; league: SLeague; users: SUser[]; rosters: SRoster[]; teams: Team[]; fetchedAt: number; stale: boolean;
}

export function personName(id: PersonId) {
  if (id.startsWith('unmapped:')) return id.slice(9);
  return personById(id)?.name ?? id;
}
export const teamPeopleLabel = (people: PersonId[]) => people.map(personName).join(' & ');
// first names more than one owner has had (the two Kyles, the two Jakes), so short names always say which one
const FIRST = PEOPLE.map((p) => p.name.split(' ')[0]);
const SHARED = new Set(FIRST.filter((f, i) => FIRST.indexOf(f) !== i));
/** A short name that's never ambiguous: "Alex", "Kyle G.", "Jake T." */
export const shortPerson = (id: PersonId) => { const [f, ...rest] = personName(id).split(' '); return SHARED.has(f) && rest.length ? `${f} ${rest[rest.length - 1][0]}.` : f; };
/** A team's owners, short: "Kyle G.", "Curtis & Josiah". */
export const shortPeople = (people: PersonId[]) => people.map(shortPerson).join(' & ');
/** The same from a full label: "Kyle Gaunder" → "Kyle G.", "Curtis Elliot & Josiah Goff" → "Curtis & Josiah". */
export const shortLabel = (label: string) => label.split(' & ').map((n) => { const p = PEOPLE.find((x) => x.name === n); return p ? shortPerson(p.id) : n.split(' ')[0]; }).join(' & ');

function mapUser(season: string, userId: string): PersonId | null {
  return SEASON_OWNER_OVERRIDES[season]?.[userId] ?? OWNER_MAP[userId] ?? null;
}

// Jacob Gaunder's Sleeper account vanished from some old leagues. If exactly one team in a season has no
// identifiable manager, and the history PDF puts Jacob in that season while no other team is mapped to him,
// that team is credited to Jacob (officials confirmed this, Dec 2026). assumedOwner only tells diagnostics why
// the team has no Sleeper owner; it is no longer shown as an assumption.
const FALLBACK_PERSON = 'jacob-gaunder';

export function buildTeams(league: SLeague, users: SUser[], rosters: SRoster[]): Team[] {
  const teams = buildTeamsRaw(league, users, rosters);
  const missing = teams.filter((t) => t.people.length === 0 || t.unmapped.length > 0);
  const inSeason = HISTORY.find((h) => h.season === league.season)?.standings.some((r) => r.people.includes(FALLBACK_PERSON));
  if (missing.length === 1 && inSeason && !teams.some((t) => t.people.includes(FALLBACK_PERSON))) {
    const t = missing[0];
    t.people = [...t.people.filter((p) => !p.startsWith('unmapped:')), FALLBACK_PERSON];
    t.assumedOwner = true;
    t.joint = t.people.length > 1;
    if (/^Roster \d+$/.test(t.teamName)) t.teamName = `${personName(FALLBACK_PERSON)}’s team`; // its name went with the account
  }
  return teams;
}

function buildTeamsRaw(league: SLeague, users: SUser[], rosters: SRoster[]): Team[] {
  const season = league.season;
  return rosters.map((r) => {
    const ids = [r.owner_id, ...(r.co_owners ?? [])].filter(Boolean) as string[];
    const people: PersonId[] = [], usernames: string[] = [], unmapped: string[] = [];
    for (const uid of ids) {
      const u = users.find((x) => x.user_id === uid);
      const pid = mapUser(season, uid);
      if (u) usernames.push(u.display_name);
      if (pid) people.push(pid);
      else { unmapped.push(uid); people.push('unmapped:' + (u?.display_name ?? uid)); }
    }
    const owner = users.find((u) => u.user_id === r.owner_id);
    const st = r.settings;
    return {
      rosterId: r.roster_id, key: `${season}:${r.roster_id}`, season, people, userIds: ids, usernames,
      teamName: owner?.metadata?.team_name || (owner ? `Team ${owner.display_name}` : `Roster ${r.roster_id}`),
      division: st.division ?? null, wins: st.wins ?? 0, losses: st.losses ?? 0, ties: st.ties ?? 0,
      pf: pts(st.fpts, st.fpts_decimal), pa: pts(st.fpts_against, st.fpts_against_decimal),
      joint: people.length > 1, unmapped,
    };
  });
}

export async function loadSeason(leagueId: string, archived = false, force = false): Promise<SeasonData> {
  const ttl = archived ? TTL.archive : TTL.medium;
  const [l, u, r] = await Promise.all([sleeper.league(leagueId, archived ? TTL.archive : TTL.hour, force), sleeper.users(leagueId, archived ? TTL.archive : TTL.hour), sleeper.rosters(leagueId, ttl, force)]);
  return {
    leagueId, season: l.data.season, league: l.data, users: u.data, rosters: r.data,
    teams: buildTeams(l.data, u.data, r.data), fetchedAt: Math.min(l.fetchedAt, r.fetchedAt), stale: l.stale || r.stale,
  };
}

export interface ChainEntry { leagueId: string; season: string; name: string; status: string; teams: number }

/** Walk previous_league_id links backward. Stops on loops or missing links. */
export async function walkChain(startId: string): Promise<ChainEntry[]> {
  const out: ChainEntry[] = [];
  const seen = new Set<string>();
  let id: string | null = startId;
  while (id && id !== '0' && !seen.has(id) && out.length < 20) {
    seen.add(id);
    const archived = out.length > 0;
    const l: SLeague = (await sleeper.league(id, archived ? TTL.archive : TTL.hour)).data;
    out.push({ leagueId: l.league_id, season: l.season, name: l.name.trim(), status: l.status, teams: l.total_rosters });
    id = l.previous_league_id;
  }
  return out;
}

/** Find a renewed successor league: a league for season+1 whose previous_league_id is ours.
 *  Uses returning owners' user IDs. Only returns a unique verified match. */
export async function findSuccessor(current: SeasonData): Promise<{ status: 'none' | 'unique' | 'ambiguous'; candidates: SLeague[] }> {
  const next = String(Number(current.season) + 1);
  const probe = current.teams.flatMap((t) => t.userIds).slice(0, 3);
  const found = new Map<string, SLeague>();
  for (const uid of probe) {
    try {
      const leagues = (await sleeper.userLeagues(uid, next)).data ?? [];
      for (const l of leagues) if (l.previous_league_id === current.leagueId && l.season === next) found.set(l.league_id, l);
    } catch { /* ignore: diagnostics reports */ }
  }
  const c = [...found.values()];
  return { status: c.length === 0 ? 'none' : c.length === 1 ? 'unique' : 'ambiguous', candidates: c };
}

const OVERRIDE_KEY = 'gldl.leagueOverride';
export const getLeagueOverride = () => { try { return localStorage.getItem(OVERRIDE_KEY); } catch { return null; } };
export const setLeagueOverride = (id: string | null) => { try { if (id) localStorage.setItem(OVERRIDE_KEY, id); else localStorage.removeItem(OVERRIDE_KEY); } catch { /* ignore */ } };

/** The league ID the site should treat as current. */
export async function resolveCurrentLeague(): Promise<{ id: string; hops: string[]; ambiguity?: SLeague[] }> {
  const manual = getLeagueOverride();
  if (manual) return { id: manual, hops: ['manual override'] };
  let id = ROOT_LEAGUE_ID;
  const hops: string[] = [];
  for (let i = 0; i < 3; i++) {
    const s = await loadSeason(id);
    const succ = await findSuccessor(s);
    if (succ.status === 'unique') { hops.push(`${s.season} → ${succ.candidates[0].season}`); id = succ.candidates[0].league_id; continue; }
    if (succ.status === 'ambiguous') return { id, hops, ambiguity: succ.candidates };
    break;
  }
  return { id, hops };
}

// ---------- standings ----------

export function regularWeeks(league: SLeague) { return (league.settings.playoff_week_start || 15) - 1; }

export function h2hFromGames(games: Game[]): H2HGame[] {
  return games.filter((g) => g.type === 'regular' && g.final).map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
}

/** Each team's record and points from just these games (finished regular-season ones). */
export function recordsFrom(teams: Team[], games: Game[]): Team[] {
  const m = new Map(teams.map((t) => [t.key, { ...t, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0 }]));
  for (const g of games) {
    if (g.type !== 'regular' || !g.final) continue;
    const a = m.get(g.a.key), b = m.get(g.b.key);
    for (const [t, me, op] of [[a, g.a.points, g.b.points], [b, g.b.points, g.a.points]] as const) { if (!t) continue; t.pf += me; t.pa += op; if (me > op) t.wins++; else if (me < op) t.losses++; else t.ties++; }
  }
  return teams.map((t) => { const x = m.get(t.key)!; return { ...x, pf: Math.round(x.pf * 100) / 100, pa: Math.round(x.pa * 100) / 100 }; });
}
/** Standings as they stood after just these games: a past week never borrows the season's final records. */
export const standingsAt = (teams: Team[], games: Game[], coinFlips: string[] = []) => rankAll(recordsFrom(teams, games), games, coinFlips);

/** The season's standings. Uses Sleeper's official records, unless `games` covers only part of the season. */
export function standings(teams: Team[], games: Game[], coinFlips: string[] = []) {
  const played = games.filter((g) => g.type === 'regular' && g.final);
  const full = teams.reduce((n, t) => n + t.wins + t.losses + t.ties, 0);
  return played.length && played.length * 2 < full ? standingsAt(teams, games, coinFlips) : rankAll(teams, games, coinFlips);
}
function rankAll(teams: Team[], games: Game[], coinFlips: string[]) {
  const h2h = h2hFromGames(games);
  const opts = { headToHead: rulesForSeason(teams[0]?.season ?? '2027').headToHead };
  const overall = rankC4(teams, h2h, coinFlips, opts);
  const divs = [1, 2].map((d) => rankC4(teams.filter((t) => t.division === d), h2h, coinFlips, opts));
  return { overall, divs };
}

// ---------- matchups -> games ----------

export function pairWeek(season: SeasonData, _week: number, m: SMatchup[]) {
  const byId = new Map<number, SMatchup[]>();
  for (const x of m) if (x.matchup_id != null) byId.set(x.matchup_id, [...(byId.get(x.matchup_id) ?? []), x]);
  const team = (rid: number) => season.teams.find((t) => t.rosterId === rid)!;
  const side = (x: SMatchup): Side => { const t = team(x.roster_id); return { rosterId: x.roster_id, key: t.key, people: t.people, teamName: t.teamName, points: x.custom_points ?? x.points ?? 0 }; };
  return [...byId.entries()].filter(([, v]) => v.length === 2).sort((a, b) => a[0] - b[0]).map(([mid, [x, y]]) => ({ matchupId: mid, a: side(x), b: side(y) }));
}

const result = (a: number, b: number): Game['winner'] => (a > b ? 'a' : b > a ? 'b' : 'tie');

export function roundWeeks(league: SLeague, round: number, maxRound: number): number[] {
  const start = league.settings.playoff_week_start || 15;
  const type = league.settings.playoff_round_type ?? 0; // 0 one week each, 1 two-week final, 2 two weeks each
  if (type === 2) return [start + (round - 1) * 2, start + (round - 1) * 2 + 1];
  if (type === 1) return round === maxRound ? [start + round - 1, start + round] : [start + round - 1];
  return [start + round - 1];
}

/** The last week of a season's fantasy schedule (the championship's last week). Sleeper keeps sending matchups
 *  for the NFL weeks after it, which aren't GLDL games. */
export function lastSeasonWeek(league: SLeague, season: string): number {
  const start = league.settings.playoff_week_start || 15;
  if (Number(season) >= DIVISIONAL_FROM) return start + 2; // F1–F3: Wild Card, semifinals, Championship
  const rounds = Math.max(1, Math.ceil(Math.log2(Math.max(2, league.settings.playoff_teams || 4))));
  return Math.max(...roundWeeks(league, rounds, rounds));
}

/** Every game of a season, regular season and postseason, from Sleeper. */
export interface SeasonGames { games: Game[]; raw: Record<number, SMatchup[]>; regularWeeks: number; /** the season's weeks still to come: who plays whom, no scores */ ahead?: Record<number, SMatchup[]> }

export async function loadGames(season: SeasonData, currentWeek: number, archived: boolean): Promise<SeasonGames> {
  const L = season.league;
  const reg = regularWeeks(L);
  const lastWeek = archived ? 18 : Math.min(currentWeek, 18);
  const weeks = Array.from({ length: lastWeek }, (_, i) => i + 1);
  // last week stays fresh (every 10 minutes): its games are final as soon as the NFL week ends, but Sleeper's stat
  // corrections can still move a score for a few days
  const ttlFor = (w: number) => (archived ? TTL.archive : w < currentWeek - 1 ? 6 * TTL.hour : w === currentWeek - 1 ? TTL.medium : TTL.live);
  const raw = await Promise.all(weeks.map((w) => sleeper.matchups(season.leagueId, w, ttlFor(w)).then((r) => r.data).catch(() => [] as SMatchup[])));
  const rawMap: Record<number, SMatchup[]> = {};
  weeks.forEach((w) => { rawMap[w] = raw[w - 1] ?? []; });
  const ptsOf = (w: number, rid: number) => raw[w - 1]?.find((x) => x.roster_id === rid);
  const isFinal = (w: number) => archived || L.status === 'complete' || w < currentWeek;
  const stateOf = (w: number): GameState => (isFinal(w) ? 'final' : w === currentWeek && weekStarted(raw[w - 1]) ? 'live' : 'scheduled');
  const games: Game[] = [];
  // the rest of the regular-season schedule: who plays whom in the weeks still to come. Playoff odds, clinching, what a
  // team needs and the strength of what's left all depend on it. Only the pairings are kept; those weeks have no scores.
  const ahead = archived || L.status === 'complete' ? [] : Array.from({ length: Math.max(0, reg - lastWeek) }, (_, i) => lastWeek + 1 + i);
  const coming = await Promise.all(ahead.map((w) => sleeper.matchups(season.leagueId, w, 6 * TTL.hour).then((r) => r.data ?? []).catch(() => [] as SMatchup[])));
  const upcoming = ahead.map((w, i) => [w, coming[i].map((m) => ({ ...m, points: 0, custom_points: null }))] as const);
  for (const [w, ms] of [...weeks.filter((w) => w <= reg).map((w) => [w, raw[w - 1] ?? []] as const), ...upcoming]) {
    for (const p of pairWeek(season, w, ms)) {
      games.push({ id: `${season.season}-w${w}-${p.matchupId}`, season: season.season, weeks: [w], type: 'regular', a: p.a, b: p.b, legs: [{ week: w, mid: Number(p.matchupId), a: p.a.points, b: p.b.points }], winner: isFinal(w) ? result(p.a.points, p.b.points) : null, final: isFinal(w), state: stateOf(w) });
    }
  }
  const teamSide = (rid: number, ws: number[]): Side => {
    const t = season.teams.find((x) => x.rosterId === rid)!;
    const points = ws.reduce((s, w) => { const m = ptsOf(w, rid); return s + (m ? m.custom_points ?? m.points ?? 0 : 0); }, 0);
    return { rosterId: rid, key: t.key, people: t.people, teamName: t.teamName, points: Math.round(points * 100) / 100 };
  };

  // each week's scores, and the matchup number when Sleeper paired these two teams that week
  const legsOf = (ra: number, rb: number, ws: number[]) => ws.map((w) => {
    const x = ptsOf(w, ra), y = ptsOf(w, rb), p = (m?: SMatchup) => Math.round((m ? m.custom_points ?? m.points ?? 0 : 0) * 100) / 100;
    return { week: w, mid: x?.matchup_id != null && x.matchup_id === y?.matchup_id ? x.matchup_id : null, a: p(x), b: p(y) };
  });

  if (Number(season.season) >= DIVISIONAL_FROM) {
    const wm: Record<number, SMatchup[]> = {};
    weeks.forEach((w) => { if (w > reg) wm[w] = raw[w - 1] ?? []; });
    const b = divisionalBracket(season, games, currentWeek, wm);
    for (const g of b.games) {
      if (!g.a || !g.b) continue;
      const ws = [g.week];
      if (ws[0] > lastWeek) continue;
      const a = teamSide(rosterOf(g.a.key), ws), bb = teamSide(rosterOf(g.b.key), ws);
      const fin = g.status === 'final';
      games.push({ id: `${season.season}-${g.id}`, season: season.season, weeks: ws, type: g.bracket === 'champ' ? 'playoff' : 'consolation', label: g.label, a, b: bb, legs: legsOf(a.rosterId, bb.rosterId, ws),
        winner: fin && g.winner ? (g.winner.key === g.a.key ? 'a' : 'b') : null, final: fin, note: g.tieRule, state: g.status });
    }
    applyLiveResults(season.season, games);
    return { games, raw: rawMap, regularWeeks: reg, ahead: Object.fromEntries(upcoming) };
  }

  const [wb, lb] = await Promise.all([
    sleeper.winners(season.leagueId, archived ? TTL.archive : TTL.medium).then((r) => r.data).catch(() => [] as SBracket[]),
    sleeper.losers(season.leagueId, archived ? TTL.archive : TTL.medium).then((r) => r.data).catch(() => [] as SBracket[]),
  ]);
  const add = (br: SBracket[], kind: 'playoff' | 'consolation') => {
    const maxR = Math.max(0, ...br.map((x) => x.r));
    for (const x of br) {
      if (x.t1 == null || x.t2 == null) continue;
      const ws = roundWeeks(L, x.r, maxR).filter((w) => w <= lastWeek);
      if (!ws.length) continue;
      const a = teamSide(x.t1, ws), b = teamSide(x.t2, ws);
      const label = kind === 'playoff'
        ? x.p === 1 ? 'Championship' : x.p === 3 ? 'Third place' : x.p === 5 ? 'Fifth place' : x.r === maxR ? 'Final round' : x.r === maxR - 1 ? 'Semifinal' : 'Quarterfinal'
        : x.p === 1 ? 'Toilet Bowl' : 'Consolation';
      const fin = ws.every(isFinal);
      games.push({ id: `${season.season}-${kind[0]}${x.m}`, season: season.season, weeks: ws, type: kind, label, a, b, legs: legsOf(x.t1, x.t2, ws), winner: fin ? result(a.points, b.points) : null, final: fin, state: fin ? 'final' : ws.some((w) => w === currentWeek && weekStarted(raw[w - 1])) ? 'live' : 'scheduled' });
    }
  };
  add(wb, 'playoff');
  add(lb, 'consolation');
  applyLiveResults(season.season, games);
  return { games, raw: rawMap, regularWeeks: reg, ahead: Object.fromEntries(upcoming) };
}

const rosterOf = (key: string) => Number(key.split(':')[1]);

/** Divisional postseason (F1–F3) using C4 seeds and live Sleeper matchups. */
export function divisionalBracket(season: SeasonData, regularGames: Game[], currentWeek: number, weekMatchups?: Record<number, SMatchup[]>) {
  const st = standings(season.teams, regularGames);
  const overallRank = new Map(st.overall.map((r) => [r.team.key, r.rank]));
  const seeds: Seeded[] = st.divs.flatMap((d, di) => d.map((r) => ({ key: r.team.key, div: (di + 1) as 1 | 2, seed: r.rank, overallRank: overallRank.get(r.team.key)! })));
  const start = season.league.settings.playoff_week_start || 15;
  const complete = season.league.status === 'complete';
  return buildBracket({
    seeds, startWeek: start, currentWeek: complete ? 99 : currentWeek, seasonComplete: complete,
    started: (week) => weekStarted(weekMatchups?.[week]),
    score: (week, a, b) => {
      const m = weekMatchups?.[week];
      if (!m) return undefined;
      const ma = m.find((x) => x.roster_id === rosterOf(a)), mb = m.find((x) => x.roster_id === rosterOf(b));
      if (!ma || !mb) return undefined;
      return { a: ma.custom_points ?? ma.points ?? 0, b: mb.custom_points ?? mb.points ?? 0, matchupVerified: ma.matchup_id != null && ma.matchup_id === mb.matchup_id };
    },
  });
}

/** A short name: the first name, or first name and last initial when another GLDL manager shares it (Kyle G. / Kyle K.). */
export function shortName(id: PersonId) {
  const full = personName(id); const [f, ...rest] = full.split(' ');
  const clash = PEOPLE_FIRST.get(f) ?? 0;
  return clash > 1 && rest.length ? `${f} ${rest[rest.length - 1][0]}.` : f;
}
export const shortTeam = (people: PersonId[]) => people.map(shortName).join(' & ');
const PEOPLE_FIRST = (() => { const m = new Map<string, number>(); for (const p of PEOPLE) { const f = p.name.split(' ')[0]; m.set(f, (m.get(f) ?? 0) + 1); } return m; })();

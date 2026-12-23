import { HISTORY } from '../data/history';
// One row per team per season, used by Championship DNA, Championship Graveyard, Carry Index, Heartbreak
// and Villains, so the same record, seed, scoring and playoff result appear everywhere.
import { optimalLineup } from './analytics';
import { isTitleGame, isTitleRace } from './byeEffect';
import { DIVISIONAL_FROM, standings, type Game, type SeasonData } from './model';
import type { SMatchup } from './sleeper';

export type Finish = 'champion' | 'runnerup' | 'semifinal' | 'firstround' | 'missed' | 'inprogress';
export const FINISH_LABEL: Record<Finish, string> = { champion: 'Champion', runnerup: 'Lost the final', semifinal: 'Lost in the semifinal', firstround: 'Lost in the first round', missed: 'Missed the playoffs', inprogress: 'Season in progress' };

export interface TeamSeason {
  season: string; key: string; rosterId: number; people: string[]; teamName: string; division: number | null;
  w: number; l: number; t: number; games: number; pct: number; pf: number; pa: number; diff: number; avg: number;
  allPlayW: number; allPlayL: number; allPlay: number; maxPf: number | null; sd: number; pfRank: number; seed: number | null; seedLabel: string;
  playoff: boolean; finish: Finish; elim: Game | null; weekly: { week: number; pts: number; opp: number; won: boolean | null }[]; complete: boolean;
  leagueAvg: number; relAvg: number;
}

const stdev = (xs: number[]) => { if (xs.length < 2) return 0; const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)); };

/** All team-seasons. `posOf` gives a player's positions (for the best possible lineup); `slots` per season. */
export function teamSeasons(seasons: SeasonData[], games: Game[], raw: Record<string, { raw: Record<number, SMatchup[]> }>, posOf: (pid: string) => string[]): TeamSeason[] {
  const out: TeamSeason[] = [];
  for (const sd of seasons) {
    const reg = games.filter((g) => g.season === sd.season && g.type === 'regular' && g.final);
    if (!reg.length) continue;
    const race = games.filter((g) => g.season === sd.season && isTitleRace(g));
    const title = race.find(isTitleGame);
    const complete = sd.league.status === 'complete' || !!title?.final;
    const st = standings(sd.teams, reg);
    const divisional = Number(sd.season) >= DIVISIONAL_FROM;
    const seedOf = new Map<string, { n: number; label: string }>();
    if (divisional) st.divs.forEach((d, i) => d.forEach((r) => seedOf.set(r.team.key, { n: r.rank, label: `Division ${i + 1} · No. ${r.rank} seed` })));
    else st.overall.forEach((r) => seedOf.set(r.team.key, { n: r.rank, label: `No. ${r.rank} seed` }));
    const playoffKeys = new Set(race.flatMap((g) => [g.a.key, g.b.key]));
    const weeks = [...new Set(reg.flatMap((g) => g.weeks))];
    const slots = sd.league.roster_positions ?? [];
    const rows = sd.teams.map((t) => {
      const mine = reg.filter((g) => g.a.key === t.key || g.b.key === t.key);
      const weekly = mine.map((g) => { const me = g.a.key === t.key ? g.a : g.b, op = g.a.key === t.key ? g.b : g.a; return { week: g.weeks[0], pts: me.points, opp: op.points, won: g.winner === 'tie' ? null : (g.winner === 'a') === (g.a.key === t.key) }; }).sort((a, b) => a.week - b.week);
      const w = weekly.filter((x) => x.won === true).length, l = weekly.filter((x) => x.won === false).length, tt = weekly.length - w - l;
      const pf = weekly.reduce((s, x) => s + x.pts, 0), pa = weekly.reduce((s, x) => s + x.opp, 0);
      let apw = 0, apl = 0;
      for (const wk of weeks) {
        const scores = reg.filter((g) => g.weeks[0] === wk).flatMap((g) => [g.a, g.b]);
        const me = scores.find((s) => s.key === t.key); if (!me) continue;
        for (const o of scores) if (o.key !== t.key) { if (me.points > o.points) apw++; else if (me.points < o.points) apl++; }
      }
      let maxPf: number | null = 0;
      for (const wk of weeks) {
        const m = raw[sd.season]?.raw[wk]?.find((x) => x.roster_id === t.rosterId);
        if (!m?.players?.length || !slots.length) { maxPf = null; break; }
        maxPf += optimalLineup(m.players.map((id) => ({ id, positions: posOf(id), points: m.players_points?.[id] ?? 0 })), slots).total;
      }
      const myRace = race.filter((g) => g.a.key === t.key || g.b.key === t.key).sort((a, b) => a.weeks[0] - b.weeks[0]);
      const lost = myRace.find((g) => g.final && g.winner && g.winner !== 'tie' && (g.winner === 'a' ? g.b : g.a).key === t.key) ?? null;
      let finish: Finish;
      if (!playoffKeys.has(t.key)) finish = complete || race.length ? 'missed' : 'inprogress';
      else if (title?.final && ((title.winner === 'a' ? title.a : title.b).key === t.key || coChampion(sd.season, t.people))) finish = 'champion';
      else if (lost) finish = isTitleGame(lost) ? 'runnerup' : /semifinal|final round/i.test(lost.label ?? '') && !/quarter/i.test(lost.label ?? '') ? 'semifinal' : 'firstround';
      else finish = 'inprogress';
      const s = seedOf.get(t.key);
      return { season: sd.season, key: t.key, rosterId: t.rosterId, people: t.people, teamName: t.teamName, division: divisional ? t.division : null, w, l, t: tt, games: weekly.length, pct: weekly.length ? (w + tt / 2) / weekly.length : 0, pf, pa, diff: pf - pa, avg: weekly.length ? pf / weekly.length : 0,
        allPlayW: apw, allPlayL: apl, allPlay: apw + apl ? apw / (apw + apl) : 0, maxPf, sd: stdev(weekly.map((x) => x.pts)), pfRank: 0, seed: s?.n ?? null, seedLabel: s?.label ?? '', playoff: playoffKeys.has(t.key), finish, elim: lost, weekly, complete, leagueAvg: 0, relAvg: 0 } as TeamSeason;
    });
    const lg = rows.reduce((s, r) => s + r.avg, 0) / Math.max(1, rows.length);
    [...rows].sort((a, b) => b.pf - a.pf).forEach((r, i) => { r.pfRank = i + 1; });
    for (const r of rows) { r.leagueAvg = lg; r.relAvg = lg ? r.avg / lg : 0; }
    out.push(...rows);
  }
  return out;
}

/** z-score of each value within its season (so different scoring eras compare fairly). */
export function zWithin(rows: TeamSeason[], f: (r: TeamSeason) => number | null): Map<TeamSeason, number> {
  const out = new Map<TeamSeason, number>();
  for (const s of new Set(rows.map((r) => r.season))) {
    const rs = rows.filter((r) => r.season === s && f(r) != null);
    const xs = rs.map((r) => f(r)!); const m = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    const d = stdev(xs) || 1;
    for (const r of rs) out.set(r, (f(r)! - m) / d);
  }
  return out;
}

/** The Graveyard rating: average of season z-scores for win %, points, all-play %, point differential and best
 *  possible points (when lineups exist), mapped to 0–100 as 50 + 15 × z, capped. */
export const GRAVE_PARTS: [string, (r: TeamSeason) => number | null][] = [['Win %', (r) => r.pct], ['Points scored', (r) => r.avg], ['All-play win %', (r) => r.allPlay], ['Point differential', (r) => r.diff / Math.max(1, r.games)], ['Best possible points', (r) => (r.maxPf == null ? null : r.maxPf / Math.max(1, r.games))]];
export function strength(rows: TeamSeason[]) {
  const zs = GRAVE_PARTS.map(([, f]) => zWithin(rows, f));
  const out = new Map<TeamSeason, { score: number; parts: (number | null)[] }>();
  for (const r of rows) {
    const parts = zs.map((z) => z.get(r) ?? null);
    const have = parts.filter((p): p is number => p != null);
    const z = have.reduce((a, b) => a + b, 0) / Math.max(1, have.length);
    out.set(r, { score: Math.max(0, Math.min(100, Math.round(50 + 15 * z))), parts });
  }
  return out;
}

export interface TitleRun { co?: boolean; season: string; game: Game; champ: Game['a']; runner: Game['a']; starters: { pid: string; pts: number }[]; runnerStarters: { pid: string; pts: number }[] }
/** Every finished title game with the starters (and points) of both teams, summed over two-week finals. */
/** True when the league's history recognizes this losing finalist as a champion too (2022). */
export function coChampion(season: string, people: string[]) {
  return (HISTORY.find((h) => h.season === season)?.champions.length ?? 0) > 1 && !!HISTORY.find((h) => h.season === season)?.champions.some((c) => c.people.some((p) => people.includes(p)));
}
export function titleRuns(games: Game[], raw: Record<string, { raw: Record<number, SMatchup[]> }>): TitleRun[] {
  return games.filter((g) => isTitleGame(g) && g.final && g.winner && g.winner !== 'tie').map((g) => {
    const champ = g.winner === 'a' ? g.a : g.b, runner = g.winner === 'a' ? g.b : g.a;
    const lineup = (rid: number) => {
      const m = new Map<string, number>();
      for (const w of g.weeks) { const x = raw[g.season]?.raw[w]?.find((y) => y.roster_id === rid); for (const p of x?.starters ?? []) if (p && p !== '0') m.set(p, (m.get(p) ?? 0) + (x?.players_points?.[p] ?? 0)); }
      return [...m].map(([pid, pts]) => ({ pid, pts })).sort((a, b) => b.pts - a.pts);
    };
    const run: TitleRun = { season: g.season, game: g, champ, runner, starters: lineup(champ.rosterId), runnerStarters: lineup(runner.rosterId) };
    // a recognized co-champion (2022: Damar Hamlin designation) gets a title run of its own
    return coChampion(g.season, runner.people) ? [run, { ...run, co: true, champ: runner, runner: champ, starters: run.runnerStarters, runnerStarters: run.starters }] : [run];
  }).flat().sort((a, b) => b.season.localeCompare(a.season));
}

export interface Ring { pid: string; titles: { season: string; people: string[]; pts: number; finalWeeks: number[] }[]; managers: number; finals: number }
export function rings(runs: TitleRun[], keep: (pid: string) => boolean = () => true): Ring[] {
  const m = new Map<string, Ring>();
  for (const r of runs) {
    for (const s of r.starters) { if (!keep(s.pid)) continue; const x = m.get(s.pid) ?? { pid: s.pid, titles: [], managers: 0, finals: 0 }; x.titles.push({ season: r.season, people: r.champ.people, pts: s.pts, finalWeeks: r.game.weeks }); x.finals++; m.set(s.pid, x); }
    for (const s of r.runnerStarters) { if (!keep(s.pid)) continue; const x = m.get(s.pid) ?? { pid: s.pid, titles: [], managers: 0, finals: 0 }; x.finals++; m.set(s.pid, x); }
  }
  for (const x of m.values()) x.managers = new Set(x.titles.map((t) => t.people.join('+'))).size;
  return [...m.values()].filter((x) => x.titles.length);
}
/** Longest run of titles in consecutive seasons. */
export function streakOf(seasons: string[]) { const ys = [...new Set(seasons.map(Number))].sort((a, b) => a - b); let best = 0, cur = 0; ys.forEach((y, i) => { cur = i && y === ys[i - 1] + 1 ? cur + 1 : 1; best = Math.max(best, cur); }); return best; }

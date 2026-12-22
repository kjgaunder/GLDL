// Fantasy nemeses: every start in a GLDL game, with who started the player and who he was up against.
// "Against you" counts only starts against the chosen manager's team; "other matchups" are the same
// player's starts against everyone else.
import type { Game } from './model';
import type { SMatchup } from './sleeper';

export interface Start { gameId: string; season: string; week: number; type: Game['type']; pid: string; pts: number; by: number; byPeople: string[]; vs: number; vsPeople: string[]; byScore: number; vsScore: number }

export function allStarts(games: Game[], raw: Record<string, { raw: Record<number, SMatchup[]> }>): Start[] {
  const out: Start[] = [];
  for (const g of games) {
    if (!g.final) continue;
    for (const w of g.weeks) {
      const ms = raw[g.season]?.raw[w] ?? [];
      const ma = ms.find((m) => m.roster_id === g.a.rosterId), mb = ms.find((m) => m.roster_id === g.b.rosterId);
      if (!ma || !mb) continue;
      const pa = ma.custom_points ?? ma.points ?? 0, pb = mb.custom_points ?? mb.points ?? 0;
      for (const [m, me, opp, ms2, os] of [[ma, g.a, g.b, pa, pb], [mb, g.b, g.a, pb, pa]] as const) {
        for (const pid of m.starters ?? []) if (pid && pid !== '0') out.push({ gameId: g.id, season: g.season, week: w, type: g.type, pid, pts: m.players_points?.[pid] ?? 0, by: me.rosterId, byPeople: me.people, vs: opp.rosterId, vsPeople: opp.people, byScore: ms2, vsScore: os });
      }
    }
  }
  return out;
}

export interface Split { pid: string; games: number; pts: number; ppg: number; otherGames: number; otherPpg: number | null; diff: number | null; best: Start | null; /** games the chosen manager lost */ lost: number; starts: Start[] }
const agg = (pid: string, mine: Start[], other: Start[], mineIsOpp: boolean): Split => {
  const pts = mine.reduce((s, x) => s + x.pts, 0), op = other.reduce((s, x) => s + x.pts, 0);
  const ppg = mine.length ? pts / mine.length : 0, otherPpg = other.length ? op / other.length : null;
  const best = mine.reduce<Start | null>((b, x) => (!b || x.pts > b.pts ? x : b), null);
  return { pid, games: mine.length, pts, ppg, otherGames: other.length, otherPpg, diff: otherPpg == null ? null : ppg - otherPpg, best, lost: mine.filter((x) => (mineIsOpp ? x.byScore > x.vsScore : x.vsScore > x.byScore)).length, starts: mine };
};

/** Opposing starters against `person`'s teams. */
export function against(starts: Start[], person: string): Split[] {
  const by = new Map<string, Start[]>();
  for (const s of starts) by.set(s.pid, [...(by.get(s.pid) ?? []), s]);
  const out: Split[] = [];
  for (const [pid, ss] of by) {
    const mine = ss.filter((s) => s.vsPeople.includes(person) && !s.byPeople.includes(person));
    if (!mine.length) continue;
    out.push(agg(pid, mine, ss.filter((s) => !s.vsPeople.includes(person) && !s.byPeople.includes(person)), true));
  }
  return out;
}

/** `person`'s own starters, optionally only against one opponent; "other" = the same player for this manager against everyone else. */
export function forMe(starts: Start[], person: string, opp: string | null): Split[] {
  const by = new Map<string, Start[]>();
  for (const s of starts) if (s.byPeople.includes(person)) by.set(s.pid, [...(by.get(s.pid) ?? []), s]);
  const out: Split[] = [];
  for (const [pid, ss] of by) {
    const mine = opp ? ss.filter((s) => s.vsPeople.includes(opp)) : ss;
    if (!mine.length) continue;
    out.push(agg(pid, mine, opp ? ss.filter((s) => !s.vsPeople.includes(opp)) : [], false));
  }
  return out;
}

/** League-wide player-vs-manager splits with at least `min` starts against that manager. */
export function leagueSplits(starts: Start[], people: string[], min = 3) {
  const out: (Split & { person: string })[] = [];
  for (const p of people) for (const s of against(starts, p)) if (s.games >= min && s.diff != null && s.otherGames >= min) out.push({ ...s, person: p });
  return out;
}

// What was happening at that moment: where both teams stood going into a week, using only games played by then, and what
// one result changed about the season. Flipping a result keeps every score the same and only swaps the win.
import { recordsFrom, standingsAt, DIVISIONAL_FROM, type Game, type SeasonData, type Team } from './model';
import { rankC4, winPct, type Ranked } from './standings';
import { rulesForSeason } from '../data/seasonRules';
import { h2hFromGames } from './model';

export interface Entering {
  rank: number; of: number; w: number; l: number; t: number; pf: number; ppg: number; ppgRank: number;
  /** current run going in, "W3" as { r: 'W', n: 3 } */ run: { r: 'W' | 'L' | 'T'; n: number } | null;
  /** division place and seed when the season has divisions */ div?: { n: number; place: number }; form: ('W' | 'L' | 'T')[];
}
const finalReg = (games: Game[], season: string) => games.filter((g) => g.season === season && g.type === 'regular' && g.final);
const res = (g: Game, rid: number): 'W' | 'L' | 'T' => { const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a; return me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T'; };

/** Both standings lists after only these games. */
export function tableAt(sd: SeasonData, games: Game[], week: number) { return standingsAt(sd.teams, finalReg(games, sd.season).filter((g) => g.weeks[0] < week)); }

/** A team's situation going into a week (null before its first game). */
export function entering(sd: SeasonData, games: Game[], rid: number, week: number): Entering | null {
  const reg = finalReg(games, sd.season).filter((g) => g.weeks[0] < week);
  if (!reg.length) return null;
  const st = standingsAt(sd.teams, reg), row = st.overall.find((r) => r.team.rosterId === rid); if (!row) return null;
  const t = row.team, gp = t.wins + t.losses + t.ties; if (!gp) return null;
  // one-week playoff games count toward the streak too
  const mine = games.filter((g) => g.season === sd.season && g.final && g.weeks.length === 1 && g.weeks[0] < week && (g.a.rosterId === rid || g.b.rosterId === rid)).sort((a, b) => a.weeks[0] - b.weeks[0]).map((g) => res(g, rid));
  let n = 0; const last = mine[mine.length - 1]; for (let i = mine.length - 1; i >= 0 && mine[i] === last; i--) n++;
  const by = [...st.overall].sort((a, b) => b.team.pf - a.team.pf);
  const di = Number(sd.season) >= DIVISIONAL_FROM ? st.divs.findIndex((d) => d.some((r) => r.team.rosterId === rid)) : -1;
  return { rank: row.rank, of: sd.teams.length, w: t.wins, l: t.losses, t: t.ties, pf: t.pf, ppg: t.pf / gp, ppgRank: by.findIndex((r) => r.team.rosterId === rid) + 1, run: last ? { r: last, n } : null, form: mine.slice(-5), ...(di >= 0 ? { div: { n: di + 1, place: st.divs[di].findIndex((r) => r.team.rosterId === rid) + 1 } } : {}) };
}

export interface Place { rank: number; w: number; l: number; t: number; in: boolean; /** No. 1 in the division: first round off (2026 on) */ bye: boolean; seed: number | null }
/** Final regular-season places under that season's own rules. */
function places(sd: SeasonData, teams: Team[], games: Game[]): Map<number, Place> {
  const opts = { headToHead: rulesForSeason(sd.season).headToHead }, h2h = h2hFromGames(games);
  const overall = rankC4(teams, h2h, [], opts), divisional = Number(sd.season) >= DIVISIONAL_FROM;
  const divs = divisional ? [1, 2].map((d) => rankC4(teams.filter((t) => t.division === d), h2h, [], opts)) : [];
  const cut = divisional ? 3 : sd.league.settings.playoff_teams || 4;
  const m = new Map<number, Place>();
  const seedOf = (r: Ranked<Team>) => (divisional ? divs.map((d) => d.find((x) => x.team.key === r.team.key)?.rank).find(Boolean) ?? 9 : r.rank);
  for (const r of overall) { const seed = seedOf(r); m.set(r.team.rosterId, { rank: r.rank, w: r.team.wins, l: r.team.losses, t: r.team.ties, in: seed <= cut, bye: divisional && seed === 1, seed: seed <= cut ? seed : null }); }
  return m;
}
export interface Flip { loser: { rid: number; was: Place; would: Place }; winner: { rid: number; was: Place; would: Place }; /** other teams whose playoff spot or bye changes hands */ others: { rid: number; was: Place; would: Place }[] }
/** The final standings if only this regular-season result had gone the other way. */
export function ifFlipped(sd: SeasonData, games: Game[], g: Game): Flip | null {
  if (g.type !== 'regular' || !g.final || g.a.points === g.b.points) return null;
  const reg = finalReg(games, sd.season); if (games.some((x) => x.season === sd.season && x.type === 'regular' && !x.final)) return null;
  const rec = recordsFrom(sd.teams, reg), [W, L] = g.a.points > g.b.points ? [g.a.rosterId, g.b.rosterId] : [g.b.rosterId, g.a.rosterId];
  const was = places(sd, rec, reg);
  const alt = rec.map((t) => (t.rosterId === W ? { ...t, wins: t.wins - 1, losses: t.losses + 1 } : t.rosterId === L ? { ...t, wins: t.wins + 1, losses: t.losses - 1 } : t));
  const would = places(sd, alt, reg.map((x) => (x.id === g.id ? { ...x, a: { ...x.a, points: x.b.points }, b: { ...x.b, points: x.a.points } } : x)));
  const row = (rid: number) => ({ rid, was: was.get(rid)!, would: would.get(rid)! });
  return { loser: row(L), winner: row(W), others: sd.teams.map((t) => t.rosterId).filter((r) => r !== W && r !== L).map(row).filter((x) => x.was.in !== x.would.in || x.was.bye !== x.would.bye) };
}
/** Regular-season record after a week, "8–1 the rest of the way". */
export function restOfWay(sd: SeasonData, games: Game[], rid: number, week: number) {
  const r = { w: 0, l: 0, t: 0 }; for (const g of finalReg(games, sd.season)) if (g.weeks[0] > week && (g.a.rosterId === rid || g.b.rosterId === rid)) { const x = res(g, rid); if (x === 'W') r.w++; else if (x === 'L') r.l++; else r.t++; }
  return r.w + r.l + r.t ? r : null;
}
export { winPct };

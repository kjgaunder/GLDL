// The league's one set of playoff chances (Dec 23, 2026). Every page that shows a chance of making the playoffs, a
// clinch or an elimination asks here, so the standings, the odds, the playoff picture, the clinch tracker and the
// matchup pages can't disagree. After any week: the results by then, and the real schedule still to play.
import { chance } from './format';
import { seasonAnalytics } from './analytics';
import { memoOn } from './memo';
import { DIVISIONAL_FROM, regularWeeks, type Game, type SeasonData } from './model';
import { proveStatus, simulate, type OddsRow, type OTeam, type Played, type Proof, type Remaining } from './odds';
import { rulesForSeason } from '../data/seasonRules';

/** simulated finishes behind every chance on the site */
export const ODDS_RUNS = 2000;
export interface OddsView { week: number; divisional: boolean; cut: number; byeCut: number; h2h: boolean; teams: OTeam[]; played: Played[]; remaining: Remaining[] }

/** The last week whose games are all in. */
export const lastWeekDone = (sd: SeasonData, games: Game[]) => { const reg = games.filter((g) => g.season === sd.season && g.type === 'regular'); let w = 0; while (reg.some((g) => g.weeks[0] === w + 1) && reg.every((g) => g.weeks[0] !== w + 1 || g.final)) w++; return w; };

/** What was known after `week`, and what was left to play. Early on, a team's scoring is blended with four games at the
 *  league average, so one big week can't decide the odds. */
export function oddsView(sd: SeasonData, games: Game[], week: number): OddsView {
  return memoOn([sd, games], `oddsview:${week}`, () => {
    const regW = regularWeeks(sd.league), reg = games.filter((g) => g.season === sd.season && g.type === 'regular' && g.weeks[0] <= regW), thru = reg.filter((g) => g.final && g.weeks[0] <= week), left = reg.filter((g) => !(g.final && g.weeks[0] <= week));
    const divisional = Number(sd.season) >= DIVISIONAL_FROM, an = seasonAnalytics(thru, sd.teams.map((t) => t.key)), played = an.filter((x) => x.games), lg = played.reduce((t, x) => t + x.ppg / played.length, 0) || 100;
    return {
      week, divisional, cut: divisional ? 3 : sd.league.settings.playoff_teams || 4, byeCut: divisional ? 1 : 0, h2h: rulesForSeason(sd.season).headToHead,
      teams: sd.teams.map((t) => { const x = an.find((y) => y.key === t.key), g = x?.games ?? 0; return { key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: g ? (x!.ppg * g + lg * 4) / (g + 4) : lg, sd: Math.max(x?.sd || 0, 25) }; }),
      played: thru.map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points })), remaining: left.map((g) => ({ a: g.a.key, b: g.b.key, week: g.weeks[0] })),
    };
  });
}
/** Each team's chances after `week`. The same week always gives the same numbers. */
export function oddsAfter(sd: SeasonData, games: Game[], week: number): Map<string, OddsRow> {
  return memoOn([sd, games], `odds:${week}`, () => { const v = oddsView(sd, games, week); return new Map(simulate(v.teams, v.played, v.remaining, ODDS_RUNS, 7, v.cut, v.byeCut, v.h2h).map((r) => [r.key, r])); });
}
/** What each of next week's results would do to every team's chances: for each game left, the chance if side a wins it and
 *  if side b does. Next week's games are tried both ways in every simulated season; later ones are compared across seasons. */
export function swings(sd: SeasonData, games: Game[], week: number): Map<string, [number | null, number | null][]> {
  return memoOn([sd, games], `swings:${week}`, () => { const v = oddsView(sd, games, week), next = Math.min(...v.remaining.map((g) => g.week)); return new Map(simulate(v.teams, v.played, v.remaining, ODDS_RUNS, 7, v.cut, v.byeCut, v.h2h, v.remaining.flatMap((g, i) => (g.week === next ? [i] : []))).map((r) => [r.key, r.given])); });
}
/** Clinched, eliminated or still alive, proven from every way the games left could go. */
export function proofsAfter(sd: SeasonData, games: Game[], week: number): Map<string, Proof> {
  return memoOn([sd, games], `proof:${week}`, () => { const v = oddsView(sd, games, week); return proveStatus(v.teams, v.played, v.remaining, v.cut, v.byeCut, v.h2h); });
}
/** A chance in words: never 0% or 100% unless it's proven. */
export { chance };

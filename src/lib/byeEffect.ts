// The bye week effect: how playoff teams with a first-round bye did compared with teams that played,
// from the real playoff games. A bye team's score in its bye week is what its lineup actually scored
// that week (no official game); it's missing, never 0, when Sleeper has no lineup for it.
import type { Game, SeasonData } from './model';
import type { SMatchup } from './sleeper';

const TITLE_RACE = /wild card|quarterfinal|semifinal|championship|final round/i;
export const isTitleRace = (g: Game) => g.type === 'playoff' && TITLE_RACE.test(g.label ?? '');
export const isTitleGame = (g: Game) => g.type === 'playoff' && /championship/i.test(g.label ?? '');

export interface PTeam { key: string; rosterId: number; people: string[]; bye: boolean; byeWeek: number | null; byeScore: number | null; byeFinal: boolean; firstGame: Game | null; firstScore: number | null; regAvg: number | null; wonFirst: boolean | null; reachedFinal: boolean; wonTitle: boolean; finalGame: Game | null; whatIf: { opp: string[]; oppScore: number; margin: number } | null }
export interface PSeason { season: string; firstWeek: number; teams: PTeam[]; games: Game[]; titleGame: Game | null; done: boolean }

const sideOf = (g: Game, key: string) => (g.a.key === key ? g.a : g.b.key === key ? g.b : null);
const won = (g: Game, key: string) => (g.winner == null || g.winner === 'tie' ? null : (g.winner === 'a' ? g.a.key : g.b.key) === key);

/** `byeKeys`: teams known to have a bye before their first game exists (the semifinals aren't set yet). */
export function playoffSeason(sd: SeasonData, games: Game[], raw: Record<number, SMatchup[]>, byeKeys: string[] = []): PSeason | null {
  const pg = games.filter((g) => g.season === sd.season && isTitleRace(g)).sort((a, b) => a.weeks[0] - b.weeks[0]);
  if (!pg.length) return null;
  const firstWeek = pg[0].weeks[0];
  const keys = [...new Set([...pg.flatMap((g) => [g.a.key, g.b.key]), ...byeKeys.filter((k) => sd.teams.some((t) => t.key === k))])];
  const firstFinal = pg.filter((g) => g.weeks[0] === firstWeek).every((g) => g.final);
  const titleGame = pg.find(isTitleGame) ?? null;
  const reg = games.filter((g) => g.season === sd.season && g.type === 'regular' && g.final);
  const teams: PTeam[] = keys.map((key) => {
    const t = sd.teams.find((x) => x.key === key)!;
    const mine = pg.filter((g) => sideOf(g, key));
    const bye = !mine.some((g) => g.weeks[0] === firstWeek);
    const first = mine[0] ?? null;
    const m = bye ? raw[firstWeek]?.find((x) => x.roster_id === t.rosterId) : undefined;
    const bs = m ? m.custom_points ?? m.points ?? null : null;
    const byeScore = m && (m.starters ?? []).some((s) => s && s !== '0') && bs != null ? bs : null;
    const rs = reg.map((g) => sideOf(g, key)?.points).filter((x): x is number => x != null);
    let whatIf: PTeam['whatIf'] = null;
    if (bye && byeScore != null && first && first.final) {
      const opp = first.a.key === key ? first.b : first.a;
      const om = raw[firstWeek]?.find((x) => x.roster_id === opp.rosterId);
      const oppScore = om ? om.custom_points ?? om.points ?? null : null;
      if (oppScore != null) whatIf = { opp: opp.people, oppScore, margin: Math.round((byeScore - oppScore) * 100) / 100 };
    }
    return { key, rosterId: t.rosterId, people: t.people, bye, byeWeek: bye ? firstWeek : null, byeScore, byeFinal: firstFinal, firstGame: first, firstScore: first ? sideOf(first, key)!.points : null, regAvg: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
      wonFirst: first && first.final ? won(first, key) : null, reachedFinal: !!titleGame && !!sideOf(titleGame, key), wonTitle: !!titleGame && titleGame.final && won(titleGame, key) === true, finalGame: titleGame && sideOf(titleGame, key) ? titleGame : null, whatIf };
  });
  return { season: sd.season, firstWeek, teams, games: pg, titleGame, done: !!titleGame?.final };
}

export interface ByeSummary { group: 'bye' | 'nobye'; teams: number; finished: number; seasons: number; firstPlayed: number; wonFirst: number; reachedFinal: number; wonTitle: number; vsAvg: number | null }
/** Totals for teams with and without a bye across finished seasons (or all, for the first-game numbers). */
export function summarize(ss: PSeason[]): Record<'bye' | 'nobye', ByeSummary> {
  const mk = (group: 'bye' | 'nobye'): ByeSummary => {
    const ts = ss.flatMap((s) => s.teams.filter((t) => t.bye === (group === 'bye')).map((t) => ({ t, s })));
    const played = ts.filter(({ t }) => t.wonFirst != null);
    const diffs = played.filter(({ t }) => t.firstScore != null && t.regAvg != null).map(({ t }) => t.firstScore! - t.regAvg!);
    const fin = ts.filter(({ s }) => s.done);
    return { group, teams: ts.length, finished: fin.length, seasons: new Set(ts.map(({ s }) => s.season)).size, firstPlayed: played.length, wonFirst: played.filter(({ t }) => t.wonFirst).length, reachedFinal: fin.filter(({ t }) => t.reachedFinal).length, wonTitle: fin.filter(({ t }) => t.wonTitle).length, vsAvg: diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : null };
  };
  return { bye: mk('bye'), nobye: mk('nobye') };
}

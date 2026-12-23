// This week's GLDL games in one shape for Home: posted matchups, or the playoff games last week's results already set
// while Sleeper hasn't posted them; scores, projections, win chances and who's left to play.
import { useMemo } from 'react';
import { pairWeek, weekStarted, type SeasonData, type SeasonGames, type Team } from '../lib/model';
import { leftToPlay, starterState, teamStatus, useMyPerson } from '../lib/gameday';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { lineIndex, teamProjection } from '../lib/weekdata';
import { gameOdds } from '../lib/matchodds';
import { matchupLink } from '../components/ui';
import { showProj } from '../components/prefs';
import { usePlayers } from './exploreData';
import type { LeadGame } from '../lib/leadStory';

export interface HSide { t: Team; pts: number | null; proj: number | null; pct: number | null; left: number | null; on: number }
export interface HGame { id: string; label?: string; type: LeadGame['type']; status: 'scheduled' | 'live' | 'final' | 'awaiting'; a: HSide; b: HSide; to: string; mine: boolean }

export function useHomeWeek(cur: SeasonData, sg: SeasonGames, week: number): { games: HGame[]; loading: boolean; byes: Team[]; awaiting: boolean } {
  const ms = sg.raw[week] ?? [], started = weekStarted(ms), [me] = useMyPerson(), players = usePlayers();
  const proj = useAsync(() => sleeper.projections(cur.season, week).then((r) => r.data).catch(() => null), [cur.season, week], started ? { visibleMs: 10 * 60_000 } : undefined);
  const sched = useAsync(() => (started ? sleeper.schedule(cur.season).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [cur.season, started], started ? { visibleMs: 5 * 60_000 } : undefined);
  const nfl = useMemo(() => teamStatus(sched.data ?? undefined, week), [sched.data, week]), idx = useMemo(() => (proj.data ? lineIndex(proj.data, cur.league.scoring_settings ?? {}) : undefined), [proj.data, cur]);
  return useMemo(() => {
    const T = (r: number) => cur.teams.find((t) => t.rosterId === r)!, M = new Map(ms.map((m) => [m.roster_id, m])), pairs = pairWeek(cur, week, ms), show = showProj();
    // every team's last lineup spot settled: the week is over once nobody has a game left
    const over = started && nfl.size > 0 && ![...nfl.values()].some((x) => x === 'pre' || x === 'live');
    const state = starterState(players.data, nfl);
    const side = (r: number, live: boolean): HSide => { const x = teamProjection(M.get(r), idx, live, !live, state), l = live ? leftToPlay(M.get(r), players.data, nfl) : null; return { t: T(r), pts: live ? x.actual : null, proj: show ? x.projected : null, pct: null, left: l ? l.left + l.live : null, on: l?.live ?? 0 }; };
    const make = (id: string, a0: number, b0: number, label: string | undefined, type: LeadGame['type'], mid: number | null): HGame => {
      const a = side(a0, started), b = side(b0, started), st = !started ? (mid == null ? 'awaiting' as const : 'scheduled' as const) : over ? 'final' as const : 'live' as const;
      const o = gameOdds({ id: 'a', people: a.t.people, points: a.pts ?? undefined, proj: a.proj ?? undefined }, { id: 'b', people: b.t.people, points: b.pts ?? undefined, proj: b.proj ?? undefined }, st === 'final' ? 'final' : started ? 'live' : 'scheduled'); if (show || st === 'final') { a.pct = o.a.pct; b.pct = o.b.pct; }
      const mine = !!me && [a, b].some((s) => s.t.people.includes(me as never)); return { id, label, type, status: st, a, b, mine, to: mid != null ? matchupLink(cur.season, week, mid) : `/explore/h2h?a=${a.t.people[0]}&b=${b.t.people[0]}` };
    };
    const known = (x: number, y: number) => sg.games.find((g) => g.weeks.includes(week) && [g.a.rosterId, g.b.rosterId].includes(x) && [g.a.rosterId, g.b.rosterId].includes(y));
    const list = pairs.length ? pairs.map((p) => { const g = known(p.a.rosterId, p.b.rosterId); return make(String(p.matchupId), p.a.rosterId, p.b.rosterId, g?.label, g?.type ?? 'regular', p.matchupId); }) : sg.games.filter((g) => g.weeks.includes(week) && g.state !== 'tbd').map((g) => make(g.id, g.a.rosterId, g.b.rosterId, g.label, g.type, null));
    const inGame = new Set(list.flatMap((g) => [g.a.t.rosterId, g.b.t.rosterId])), byes = week > sg.regularWeeks ? cur.teams.filter((t) => !inGame.has(t.rosterId) && sg.games.some((g) => g.weeks.includes(week + 1) && (g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId))) : [];
    return { games: list, loading: proj.loading, byes, awaiting: !pairs.length && list.length > 0 };
  }, [cur, sg, week, ms, started, nfl, idx, players.data, me, proj.loading]);
}
export const leadGame = (g: HGame): LeadGame => ({ a: g.a.t.rosterId, b: g.b.t.rosterId, label: g.label, type: g.type, state: g.status === 'awaiting' ? 'scheduled' : g.status, pct: g.a.pct, pts: g.a.pts != null && g.b.pts != null ? [g.a.pts, g.b.pts] : null, proj: [g.a.proj, g.b.proj], left: g.a.left != null && g.b.left != null ? [g.a.left, g.b.left] : null, to: g.to });

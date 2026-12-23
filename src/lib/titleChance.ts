// The chance at the title once the playoffs are down to one-week games: this week's win chance, times the chance
// against whoever comes next, weighted by how likely each of them is. Built on projections, so it's an estimate.
import { winChance } from './scoring';
import type { SeasonData } from './model';
import type { HGame, HSide } from '../pages/homeWeek';

/** Everyone who can still win it, most likely first: his chance to reach the Championship, and to win it. Empty until the
 *  playoffs are down to the semifinals, or while the projections aren't in. */
export interface TitleRow { t: HSide['t']; reach: number; pct: number }
export function titleRace(games: HGame[]): TitleRow[] {
  const po = games.filter((x) => x.type === 'playoff'), f = po.find((x) => /^Championship/.test(x.label ?? '')), semis = po.filter((x) => /^Semifinal/.test(x.label ?? '')), known = (g: HGame) => [g.a, g.b].every((s) => s.pct != null && s.proj != null);
  if (f) return known(f) ? [f.a, f.b].map((s) => ({ t: s.t, reach: 1, pct: s.pct! })).sort((x, y) => y.pct - x.pct) : [];
  if (semis.length !== 2 || !semis.every(known)) return [];
  return semis.flatMap((g, i) => { const o = semis[1 - i]; return [g.a, g.b].map((s) => ({ t: s.t, reach: s.pct!, pct: s.pct! * (o.a.pct! * winChance(s.proj!, o.a.proj!) + o.b.pct! * winChance(s.proj!, o.b.proj!)) })); }).sort((x, y) => y.pct - x.pct);
}
export interface TitleChance { pct: number; /** what has to happen */ text: string }
export function titleChance(_cur: SeasonData, games: HGame[], me: string | null): TitleChance | null {
  const r = me ? titleRace(games).find((x) => x.t.people.includes(me as never)) : undefined; if (!r) return null;
  return { pct: r.pct, text: r.reach === 1 ? 'one game left' : `${Math.round(r.reach * 100)}% to get there, then ${Math.round(100 * (r.reach ? r.pct / r.reach : 0))}% in the final` };
}

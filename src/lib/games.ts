// One place for how a game is split by week, named and linked, so every page treats it the same way.
// 2022–2025 playoff rounds were two weeks long: the winner comes from the two-week total, but scores and records are
// always about single weeks.
import type { Game, Side } from './model';

/** The one-week pieces of every game. A one-week game is itself; a two-week playoff game becomes two, each marked with
 *  `leg` and with no winner of its own (the total decides). */
export function weekly(games: Game[]): Game[] {
  return games.flatMap((g) => (g.weeks.length === 1 ? [g] : (g.legs ?? []).map((l, i): Game => ({
    ...g, id: `${g.id}-w${l.week}`, weeks: [l.week], legs: [l], leg: { n: i + 1, of: g.legs!.length, series: g }, a: { ...g.a, points: l.a }, b: { ...g.b, points: l.b }, winner: null, state: undefined,
  }))));
}
/** A playoff game played over two weeks. */
export const isSeries = (g: Game) => g.weeks.length > 1;

/** Where a game opens: its box score, both weeks together for a two-week playoff game. Without a posted matchup, the two
 *  owners' head-to-head page. */
export function gameHref(g: Game): string {
  const l = g.legs?.[0];
  if (l?.mid == null) return `/explore/h2h?a=${g.a.people[0]}&b=${g.b.people[0]}`;
  return `/matchup/${g.season}/${l.week}/${l.mid}${isSeries(g) ? '?view=both' : ''}`;
}

/** A playoff game's name without the division ("Semifinal · Division 1" -> "Semifinal"). */
export const roundLabel = (g: Pick<Game, 'label' | 'type'>) => (g.label ?? (g.type === 'playoff' ? 'Playoffs' : 'Consolation')).split(' · ')[0];
/** "Week 5", "Championship, Week 17", "Championship, week 1 of 2", "Championship, Weeks 16–17". */
export function gameWhen(g: Game): string {
  const w = `Week${g.weeks.length > 1 ? 's' : ''} ${g.weeks.join('–')}`;
  if (g.type === 'regular') return w;
  return g.leg ? `${roundLabel(g)}, week ${g.leg.n} of ${g.leg.of}` : `${roundLabel(g)}, ${w}`;
}
/** The short tag used in tables: "Wk 5", "Championship Wk 17", "Championship Wk 16 (1 of 2)". */
export function gameTag(g: Game): string {
  const w = `Wk ${g.weeks.join('–')}`;
  return g.type === 'regular' ? w : `${roundLabel(g)} ${w}${g.leg ? ` (${g.leg.n} of ${g.leg.of})` : ''}`;
}
/** Who a side belongs to in a game, and who it faced. */
export const sideOf = (g: Game, rosterId: number): [Side, Side] | null => (g.a.rosterId === rosterId ? [g.a, g.b] : g.b.rosterId === rosterId ? [g.b, g.a] : null);

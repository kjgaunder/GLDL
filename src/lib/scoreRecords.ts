import { num, scoreLine } from './format';
// Score records computed straight from individual matchups. Margins are compared in whole hundredths
// (Sleeper scores have two decimals) so rounding can never reorder close games.
import type { Game, Side } from './model';
import { isSeries, weekly } from './games';
import type { SMatchup, SPlayer } from './sleeper';
import { optimalLineup } from './analytics';
import { playerPositions } from './allData';
import type { PersonId } from '../data/league';

export type Range = 'all' | 'season' | 'regular' | 'playoffs' | 'first7' | 'last7' | 'week' | 'custom';
export interface RangeOpts { range: Range; season?: string; week?: number; from?: number; to?: number; owner?: PersonId | 'all' }

export const cents = (x: number) => Math.round(x * 100);
export const fromCents = (c: number) => num((c / 100));

/** Finished games as single weeks, filtered by range and owner. A two-week playoff game (2022–2025) comes back as its
 *  two weeks, each marked with `leg`. */
export function gamesInRange(games: Game[], o: RangeOpts, regularWeeksOf: (season: string) => number): Game[] {
  return weekly(games).filter((g) => {
    if (!g.final) return false;
    if (o.owner && o.owner !== 'all' && !g.a.people.includes(o.owner) && !g.b.people.includes(o.owner)) return false;
    if (o.range === 'all') return true;
    if (g.season !== o.season) return false;
    const w = g.weeks[0], reg = regularWeeksOf(g.season);
    switch (o.range) {
      case 'season': return true;
      case 'regular': return g.type === 'regular';
      case 'playoffs': return g.type !== 'regular';
      case 'first7': return g.type === 'regular' && w <= 7;
      case 'last7': return g.type === 'regular' && w > reg - 7 && w <= reg;
      case 'week': return w === o.week;
      case 'custom': return w >= (o.from ?? 1) && w <= (o.to ?? 99);
    }
    return true;
  });
}

/** One record row: a game (two sides), or a weekly score with no game (a playoff bye), which has no second side. */
export interface RecRow { game?: Game; first: Side; second?: Side; firstRole: string; secondRole: string; value: string; sortKey: number; note?: string; season?: string; week?: number }
/** A weekly score with no game (see noGameScores in history.ts). */
export interface ExtraScore { season: string; week: number; s: Side; bye: boolean }
export interface RecCategory { key: string; title: string; how: string; rows: RecRow[] }

const winLose = (g: Game): [Side, Side, boolean] => { const d = cents(g.a.points) - cents(g.b.points); return d >= 0 ? [g.a, g.b, d === 0] : [g.b, g.a, false]; };
const seasonOf = (r: RecRow) => r.game?.season ?? r.season ?? '', weekOf = (r: RecRow) => r.game?.weeks[0] ?? r.week ?? 0;
const byKey = (dir: 1 | -1) => (x: RecRow, y: RecRow) => dir * (x.sortKey - y.sortKey) || seasonOf(x).localeCompare(seasonOf(y)) || weekOf(x) - weekOf(y);

/** Season-to-date average entering a week, used to decide who was the favourite. */
function priorAverages(games: Game[]) {
  const out = new Map<string, number>(); // `${gameId}|${rosterId}` -> avg before that game
  const seasons = new Set(games.map((g) => g.season));
  for (const s of seasons) {
    const list = games.filter((g) => g.season === s && g.final && g.weeks.length === 1).sort((x, y) => x.weeks[0] - y.weeks[0]);
    const tot = new Map<number, { p: number; n: number }>();
    for (const w of [...new Set(list.map((g) => g.weeks[0]))]) {
      const wk = list.filter((g) => g.weeks[0] === w);
      for (const g of wk) for (const sd of [g.a, g.b]) { const t = tot.get(sd.rosterId); if (t && t.n >= 2) out.set(`${g.id}|${sd.rosterId}`, t.p / t.n); }
      for (const g of wk) for (const sd of [g.a, g.b]) { const t = tot.get(sd.rosterId) ?? { p: 0, n: 0 }; t.p += sd.points; t.n++; tot.set(sd.rosterId, t); }
    }
  }
  return out;
}

export interface BenchInfo { optimal: number; actual: number }
/** Best legal lineup score for a team in a week, from Sleeper's player points. Null when Sleeper has no player data. */
export function benchFor(m: SMatchup | undefined, slots: string[], players: Record<string, SPlayer> | undefined): BenchInfo | null {
  if (!m?.players?.length || !m.players_points || !players) return null;
  const opt = optimalLineup(m.players.map((id) => ({ id, positions: playerPositions(players, id), points: m.players_points![id] ?? 0 })), slots).total;
  return { optimal: opt, actual: m.custom_points ?? m.points ?? 0 };
}

export function scoreRecords(games: Game[], opts: { limit?: number; bench?: (g: Game, s: Side) => BenchInfo | null; extra?: ExtraScore[] } = {}): RecCategory[] {
  const lim = opts.limit ?? 10;
  // one week of a two-week round counts as a score, but it has no winner of its own
  const pieces = games; games = pieces.filter((g) => !g.leg);
  const series = [...new Set(pieces.flatMap((g) => (g.leg ? [g.leg.series] : [])))].filter(isSeries);
  const pieceSides = pieces.flatMap((g) => [{ g, s: g.a, o: g.b }, { g, s: g.b, o: g.a }]);
  const sides = games.flatMap((g) => [{ g, s: g.a, o: g.b }, { g, s: g.b, o: g.a }]);
  const pair = (g: Game, first: Side, second: Side, firstRole: string, secondRole: string, value: string, sortKey: number, note?: string): RecRow => ({ game: g, first, second, firstRole, secondRole, value, sortKey, note });
  const result = (g: Game) => { const [w, l, tie] = winLose(g); return { w, l, tie, roleW: tie ? 'Tied' : 'Winner', roleL: tie ? 'Tied' : 'Loser' }; };
  const cats: RecCategory[] = [];
  const margins = games.map((g) => { const r = result(g); return { g, r, m: cents(r.w.points) - cents(r.l.points) }; });
  cats.push({ key: 'closest', title: 'Closest games', how: 'Smallest winning margin, compared to the hundredth of a point. Ties count as a margin of zero.',
    rows: margins.map(({ g, r, m }) => pair(g, r.w, r.l, r.roleW, r.roleL, m === 0 ? 'Tie' : `by ${scoreLine(r.w.points, r.l.points).margin}`, m)).sort(byKey(1)).slice(0, lim) });
  cats.push({ key: 'blowouts', title: 'Biggest blowouts', how: 'Largest winning margin.',
    rows: margins.map(({ g, r, m }) => pair(g, r.w, r.l, r.roleW, r.roleL, `by ${scoreLine(r.w.points, r.l.points).margin}`, m)).sort(byKey(-1)).slice(0, lim) });
  const teamRow = (x: typeof sides[number], label: string) => { const won = cents(x.s.points) > cents(x.o.points), tie = cents(x.s.points) === cents(x.o.points); return pair(x.g, x.s, x.o, x.g.leg ? label : `${label} · ${tie ? 'tied' : won ? 'won' : 'lost'}`, 'Opponent', fromCents(cents(x.s.points)), cents(x.s.points)); };
  // weekly scores with no game count too (a playoff bye): every team counts (league decision, Dec 2026)
  const extraRows: RecRow[] = (opts.extra ?? []).map((x) => ({ first: x.s, firstRole: x.bye ? 'Scored on a playoff bye' : 'Scored with no game', secondRole: '', value: fromCents(cents(x.s.points)), sortKey: cents(x.s.points), season: x.season, week: x.week }));
  cats.push({ key: 'high', title: 'Highest team scores', how: 'Most points by one team in one week, playoffs and byes included.', rows: [...pieceSides.map((x) => teamRow(x, 'Scored')), ...extraRows].sort(byKey(-1)).slice(0, lim) });
  cats.push({ key: 'low', title: 'Lowest team scores', how: 'Fewest points by one team in one week, playoffs and byes included (zero-point forfeits excluded).', rows: [...pieceSides.filter((x) => x.s.points > 0).map((x) => teamRow(x, 'Scored')), ...extraRows.filter((r) => r.sortKey > 0)].sort(byKey(1)).slice(0, lim) });
  const comb = pieces.map((g) => { const r = result(g); const c = cents(g.a.points) + cents(g.b.points); return pair(g, r.w, r.l, g.leg ? 'Scored' : r.roleW, g.leg ? 'Scored' : r.roleL, fromCents(c), c); });
  cats.push({ key: 'combhigh', title: 'Highest combined scores', how: 'Both teams’ points added together.', rows: [...comb].sort(byKey(-1)).slice(0, lim) });
  cats.push({ key: 'comblow', title: 'Lowest combined scores', how: 'Both teams’ points added together.', rows: comb.filter((x) => x.sortKey > 0).sort(byKey(1)).slice(0, lim) });
  const losses = sides.filter((x) => cents(x.s.points) < cents(x.o.points));
  cats.push({ key: 'highloss', title: 'Highest-scoring losses', how: 'Most points by a team that still lost.', rows: losses.map((x) => pair(x.g, x.s, x.o, 'Loser', 'Winner', fromCents(cents(x.s.points)), cents(x.s.points))).sort(byKey(-1)).slice(0, lim) });
  const wins = sides.filter((x) => cents(x.s.points) > cents(x.o.points));
  cats.push({ key: 'lowwin', title: 'Lowest-scoring wins', how: 'Fewest points by a team that still won.', rows: wins.filter((x) => x.s.points > 0).map((x) => pair(x.g, x.s, x.o, 'Winner', 'Loser', fromCents(cents(x.s.points)), cents(x.s.points))).sort(byKey(1)).slice(0, lim) });
  const prior = priorAverages(games);
  const upsets = wins.map((x) => { const aw = prior.get(`${x.g.id}|${x.s.rosterId}`), al = prior.get(`${x.g.id}|${x.o.rosterId}`); return aw != null && al != null && al > aw ? { x, gap: al - aw } : null; }).filter((u): u is NonNullable<typeof u> => !!u);
  cats.push({ key: 'upsets', title: 'Biggest upsets', how: 'The winner was averaging fewer points per game than the loser going into the week (needs two earlier games for both teams). Ranked by that gap. Sleeper doesn’t keep old projections, so this uses scoring averages instead.',
    rows: upsets.map(({ x, gap }) => pair(x.g, x.s, x.o, 'Underdog · won', 'Favourite · lost', `${gap.toFixed(0)} PPG gap`, Math.round(gap * 100), `${fromCents(cents(x.s.points))}–${fromCents(cents(x.o.points))}`)).sort(byKey(-1)).slice(0, lim) });
  if (series.length) cats.push({ key: 'series', title: 'Playoff series', how: '2022–2025 playoff rounds lasted two weeks. These are the two-week totals, biggest winning total first.',
    rows: series.map((g) => { const r = result(g); return pair(g, r.w, r.l, r.roleW, r.roleL, `by ${scoreLine(r.w.points, r.l.points).margin}`, cents(r.w.points)); }).sort(byKey(-1)).slice(0, lim) });
  if (opts.bench) {
    const bench = sides.map((x) => { const b = opts.bench!(x.g, x.s); return b ? { x, miss: cents(b.optimal) - cents(b.actual), b } : null; }).filter((v): v is NonNullable<typeof v> => !!v && v.miss > 0);
    cats.push({ key: 'bench', title: 'Largest bench mistakes', how: 'Points left on the bench: the best legal lineup from that roster minus the points actually started. Marked when it cost the game.',
      rows: bench.map(({ x, miss, b }) => { const lost = cents(x.s.points) < cents(x.o.points), cost = lost && cents(b.optimal) > cents(x.o.points); return pair(x.g, x.s, x.o, cost ? 'Left points · would have won' : lost ? 'Left points · lost anyway' : 'Left points · won anyway', 'Opponent', fromCents(miss), miss, `best lineup ${fromCents(cents(b.optimal))}`); }).sort(byKey(-1)).slice(0, lim) });
  }
  return cats;
}

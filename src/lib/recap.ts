import { margin as fmtM, dp } from './format';
// Weekly recap from verified results only. Free, template-based; no AI service.
import type { Game } from './model';

export interface RecapLine { kind: string; text: string; game?: Game }

const pick = <T,>(arr: T[], seed: number) => arr[seed % arr.length];

export function weeklyRecap(games: Game[], week: number, season: string, name: (p: string[]) => string, allTimeHigh?: number): RecapLine[] {
  const wk = games.filter((g) => g.season === season && g.type === 'regular' && g.weeks[0] === week && g.final);
  if (!wk.length) return [];
  const sides = wk.flatMap((g) => [{ g, s: g.a, o: g.b }, { g, s: g.b, o: g.a }]);
  const sorted = [...sides].sort((a, b) => b.s.points - a.s.points);
  const median = (sorted[Math.floor((sorted.length - 1) / 2)].s.points + sorted[Math.ceil((sorted.length - 1) / 2)].s.points) / 2;
  const top = sorted[0], low = sorted[sorted.length - 1];
  const margin = (g: Game) => Math.abs(g.a.points - g.b.points);
  const blow = [...wk].sort((a, b) => margin(b) - margin(a))[0];
  const close = [...wk].sort((a, b) => margin(a) - margin(b))[0];
  const wl = (g: Game) => (g.a.points >= g.b.points ? [g.a, g.b] : [g.b, g.a]);
  const out: RecapLine[] = [];
  const seed = Number(season) + week;
  const gap = top.s.points - sorted[1].s.points;
  const topQuip = gap >= 25 ? pick(['Nobody else was close enough to argue.', 'The rest of the league took notes, presumably.'], seed) : gap < 3 ? `Only ${gap.toFixed(dp())} ahead of ${name(sorted[1].s.people)}, so the trophy for this one is small.` : 'Lineup decisions, vindicated.';
  out.push({ kind: 'Top score', game: top.g, text: `${name(top.s.people)} led the week with ${top.s.points.toFixed(dp())}${top.s.points > (allTimeHigh ?? Infinity) ? ', a new league single-week record' : ''}. ${topQuip}` });
  const [bw, bl] = wl(blow);
  out.push({ kind: 'Biggest margin', game: blow, text: `${name(bw.people)} beat ${name(bl.people)} by ${fmtM(margin(blow))} (${bw.points.toFixed(dp())}–${bl.points.toFixed(dp())}).` });
  const [cw, cl] = wl(close);
  out.push({ kind: 'Closest game', game: close, text: margin(close) === 0 ? `${name(cw.people)} and ${name(cl.people)} tied at ${cw.points.toFixed(dp())}. Regular-season ties stand (C3).` : `${name(cw.people)} edged ${name(cl.people)} by ${fmtM(margin(close))}. ${margin(close) < 1 ? 'Every decimal mattered.' : margin(close) < 5 ? pick(['A stat correction away from a different story.', 'Somebody’s bench had the difference.'], seed + 1) : 'The closest game of the week, which says something about the week.'}` });
  const lucky = sides.filter((x) => x.s.points > x.o.points && x.s.points < median).sort((a, b) => a.s.points - b.s.points)[0];
  if (lucky) out.push({ kind: 'Luckiest win', game: lucky.g, text: `${name(lucky.s.people)} won with ${lucky.s.points.toFixed(dp())}, below the weekly median of ${median.toFixed(dp())}. A win is a win.` });
  const unlucky = sides.filter((x) => x.s.points < x.o.points && x.s.points > median).sort((a, b) => b.s.points - a.s.points)[0];
  if (unlucky) out.push({ kind: 'Toughest loss', game: unlucky.g, text: `${name(unlucky.s.people)} scored ${unlucky.s.points.toFixed(dp())}, above the median, and still lost to ${name(unlucky.o.people)}.` });
  out.push({ kind: 'Low score', game: low.g, text: `${name(low.s.people)} posted the week’s low, ${low.s.points.toFixed(dp())}. ${pick(['Next week exists.', 'The Toilet Bowl is watching.', 'We will not speak of it again.'], seed + 2)}` });
  return out;
}

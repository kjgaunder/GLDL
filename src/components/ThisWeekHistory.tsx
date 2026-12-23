// "This week in GLDL history" (Dec 2026): the same NFL week in earlier GLDL seasons, one game per season. A title
// game or Toilet Bowl final comes first, then any other playoff game, else that week's biggest win.
import { Link } from 'react-router-dom';
import type { Game } from '../lib/model';
import { teamPeopleLabel } from '../lib/model';
import { scoreLine } from '../lib/format';
import { gameHref } from '../lib/gameLink';
import { useAll } from '../pages/exploreData';

export interface PastGame { g: Game; why: string }

const rankOf = (g: Game) => (/championship/i.test(g.label ?? '') ? 0 : /toilet bowl final|toilet bowl/i.test(g.label ?? '') ? 1 : g.type !== 'regular' ? 2 : 3);

/** One game per earlier season that was played in this week (a two-week playoff game counts in either week). */
export function sameWeekGames(games: Game[], season: string, week: number, max = 4): PastGame[] {
  const by = new Map<string, Game[]>();
  for (const g of games) if (g.final && Number(g.season) < Number(season) && g.weeks.includes(week)) by.set(g.season, [...(by.get(g.season) ?? []), g]);
  return [...by.entries()].sort((a, b) => Number(b[0]) - Number(a[0])).slice(0, max).map(([, gs]) => {
    const gap = (g: Game) => Math.abs(g.a.points - g.b.points);
    const g = [...gs].sort((x, y) => rankOf(x) - rankOf(y) || gap(y) - gap(x))[0];
    const r = rankOf(g);
    return { g, why: r < 3 ? g.label ?? 'Playoffs' : 'Biggest win that week' };
  });
}

export function ThisWeekHistory({ season, week }: { season: string; week: number }) {
  const all = useAll();
  if (!all.data || !week || week > 18) return null;
  const items = sameWeekGames(all.data.games, season, week);
  if (!items.length) return null;
  return (
    <section>
      <div className="sechead"><h2>This week in GLDL history</h2><span className="eyebrow">Week {week} in past seasons</span></div>
      <div className="twh">{items.map(({ g, why }) => {
        const winA = g.a.points >= g.b.points; const W = winA ? g.a : g.b, Lz = winA ? g.b : g.a;
        const sl = scoreLine(W.points, Lz.points);
        return (
          <Link key={g.id} to={gameHref(g, all.data!.raw[g.season]?.raw)} className="twh-item">
            <span className="twh-yr">{g.season}</span>
            <span className="twh-why">{why}{g.weeks.length > 1 ? ` · Weeks ${g.weeks.join('–')}` : ''}</span>
            <span className="twh-line"><b>{teamPeopleLabel(W.people)}</b> {g.winner === 'tie' ? 'tied' : 'beat'} {teamPeopleLabel(Lz.people)}</span>
            <span className="twh-score">{sl.pair}</span>
          </Link>
        );
      })}</div>
    </section>
  );
}

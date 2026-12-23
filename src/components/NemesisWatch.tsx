// Nemesis watch: opposing starters in this matchup who have scored well above their usual against the
// other team's manager in past GLDL games (at least 2 starts against them). Links to Fantasy nemeses.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { against, allStarts } from '../lib/nemeses';
import { personName, type Game } from '../lib/model';
import { playerName } from '../lib/allData';
import { margin, whole, plural } from '../lib/format';
import type { SMatchup } from '../lib/sleeper';

interface Side { people: string[]; starters: string[] }
export function NemesisWatch({ games, raw, a, b, before, players, scored }: { games: Game[]; raw: Record<string, { raw: Record<number, SMatchup[]> }>; a: Side; b: Side; before: { season: string; week: number }; players: Parameters<typeof playerName>[0]; /** a finished game's points, to show how it went */ scored?: Map<string, number> }) {
  const starts = useMemo(() => allStarts(games.filter((g) => g.season < before.season || (g.season === before.season && g.weeks[g.weeks.length - 1] < before.week)), raw), [games, raw, before.season, before.week]);
  const rows = [[a, b], [b, a]].flatMap(([me, opp]) => {
    const p = me.people[0]; if (!p) return [];
    return against(starts, p).filter((x) => opp.starters.includes(x.pid) && x.games >= 2 && x.diff != null && x.diff >= 3).map((x) => ({ x, p }));
  }).sort((u, v) => v.x.diff! - u.x.diff!).slice(0, 4);
  if (!rows.length) return null;
  return (
    <section className="card nw">
      <h3>{scored ? 'Nemeses going in' : 'Nemesis watch'}</h3>
      {rows.map(({ x, p }) => (
        <Link key={x.pid + p} to={`/explore/heartbreak?tab=nem-against&who=${p}&nem-type=all`} className="nm-lg"><span><b>{playerName(players, x.pid)}</b><small>{scored ? `Against ${personName(p)}, ${plural(x.games, 'start')} by then. Scored ${whole(scored.get(x.pid) ?? 0)} this time` : `Against ${personName(p)}, ${plural(x.games, 'start')}`}</small></span><span className="small">{whole(x.ppg)} vs {whole(x.otherPpg!)} PPG elsewhere</span><em className="down">+{margin(x.diff!)}</em></Link>
      ))}
      <p className="small muted">GLDL starts before this week only. A pattern against one team, not a prediction.</p>
    </section>
  );
}

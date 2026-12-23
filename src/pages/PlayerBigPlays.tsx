// A player's biggest plays of a season, from the real play-by-play, by what each was worth under that season's rules.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAsync } from '../lib/hooks';
import { did, loadBig } from '../lib/plays';
import { num } from '../lib/format';
import { shortPeople } from '../lib/model';
import { gameHref } from '../lib/games';
import { useAll, useMoves } from './exploreData';

const name = (n: string) => n.replace(/^([A-Z][A-Za-z'’-]*)\.(?=\S)/, '$1. ');
export function BigPlays({ pid, season }: { pid: string; season: string }) {
  const f = useAsync(() => loadBig(season), [season]).data;
  const all = useAll().data, wr = useMoves(all).data?.wr;
  // whose lineup he was in that week, and the GLDL game it counted in
  const where = useMemo(() => new Map((wr ?? []).filter((w) => w.season === season && w.players.includes(pid)).map((w) => [w.week, { rid: w.roster, started: w.starters.includes(pid) }])), [wr, season, pid]);
  const rows = f?.p[pid];
  if (!rows?.length) return null;
  const people = (rid: number) => shortPeople(all?.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === rid)?.people ?? []);
  return (
    <section className="card pad">
      <div className="ms-head"><h3>Biggest plays of {season}</h3><span className="muted small">GLDL points on one play</span></div>
      {rows.map(([w, q, clk, pts, c, yds, at, other], i) => {
        const g = where.get(w), game = g && all?.games.find((x) => x.season === season && x.weeks.includes(w) && (x.a.rosterId === g.rid || x.b.rosterId === g.rid)), text = did(c, yds);
        return <div key={i} className="bp-row"><b className="mono">{num(pts / 100)}</b><div><span>{text.charAt(0).toUpperCase() + text.slice(1)}{other ? `${c === 'C' || c === 'c' ? ' from' : ' to'} ${name(other)}` : ''}</span><small>Week {w}, {at.replace('@', ' at ')}, {q > 4 ? 'overtime' : `Q${q}`} {clk}{g ? <> · {game ? <Link to={gameHref(game)}>{g.started ? 'counted for' : 'on the bench for'} {people(g.rid)}</Link> : `${g.started ? 'counted for' : 'on the bench for'} ${people(g.rid)}`}</> : ' · not on a GLDL team'}</small></div></div>;
      })}
      <p className="muted small" style={{ margin: '6px 0 0' }}>Play-by-play from nflverse{f!.week < 17 && season === f!.season ? `, through Week ${f!.week}` : ''}.</p>
    </section>
  );
}

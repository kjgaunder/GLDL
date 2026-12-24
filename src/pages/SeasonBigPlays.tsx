// History · a season's biggest plays (4.4.4, Kyle: "a list of the best plays together in a year, for each year"):
// the same real play-by-play as each player's own "Biggest plays", put together for the whole league, with whose
// lineup (or bench) each one landed in. 2022 on; there is no play-by-play for 2021.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsync } from '../lib/hooks';
import { did, loadBig, topPlays, type TopPlay } from '../lib/plays';
import { num } from '../lib/format';
import { shortPeople } from '../lib/model';
import { gameHref } from '../lib/games';
import { playerName, playerPositions } from '../lib/allData';
import { Skeleton, TeamBadge } from '../components/kit';
import { useAll, useMoves, usePlayers } from './exploreData';

const initial = (n: string) => n.replace(/^([A-Z][A-Za-z'’-]*)\.(?=\S)/, '$1. ');
export const BIG_PLAYS_FROM = 2022;

export function SeasonBigPlays({ season }: { season: string }) {
  const f = useAsync(() => loadBig(season), [season]);
  const all = useAll().data, wr = useMoves(all).data?.wr, players = usePlayers().data;
  const [only, setOnly] = useState<'all' | 'lineup'>('all');
  // who had each player each week, and whether he was in the lineup
  const where = useMemo(() => new Map((wr ?? []).filter((x) => x.season === season).flatMap((x) => x.players.map((pid) => [`${x.week}|${pid}`, { rid: x.roster, started: x.starters.includes(pid) }] as const))), [wr, season]);
  const rows = useMemo(() => (f.data ? topPlays(f.data, 25, only === 'lineup' ? (p: TopPlay) => !!where.get(`${p.w}|${p.pid}`)?.started : undefined) : []), [f.data, only, where]);
  if (f.loading && !f.data) return <Skeleton rows={6} />;
  if (!f.data) return <div className="card empty">There’s no play-by-play for {season}{Number(season) < BIG_PLAYS_FROM ? '. It starts with the 2022 season.' : ' yet.'}</div>;
  const sd = all?.seasons.find((s) => s.season === season);
  const team = (rid: number) => sd?.teams.find((t) => t.rosterId === rid);
  return (
    <section>
      <div className="sechead"><h2>Biggest plays</h2><span className="eyebrow">GLDL points on one play</span></div>
      <div className="chips" role="tablist" aria-label="Which plays" style={{ marginBottom: 8 }}>
        <button role="tab" aria-selected={only === 'all'} className={`chip ${only === 'all' ? 'on' : ''}`} onClick={() => setOnly('all')}>Every play</button>
        <button role="tab" aria-selected={only === 'lineup'} className={`chip ${only === 'lineup' ? 'on' : ''}`} disabled={!wr} onClick={() => setOnly('lineup')}>In a GLDL lineup</button>
      </div>
      {!rows.length ? <div className="card empty">No plays to show.</div> : <ol className="card sbp">
        {rows.map((p, i) => {
          const g = where.get(`${p.w}|${p.pid}`), t = g && team(g.rid), game = g && all?.games.find((x) => x.season === season && x.weeks.includes(p.w) && (x.a.rosterId === g.rid || x.b.rosterId === g.rid));
          const text = did(p.c, p.yds), pos = playerPositions(players, p.pid)[0];
          return <li key={`${p.pid}-${p.w}-${p.q}-${p.clk}-${p.c}`} className="sbp-row">
            <i>{i + 1}</i><b className="mono">{num(p.pts)}</b>
            <div>
              <span><Link to={`/explore/player/${p.pid}?tab=stats&season=${season}`}><b>{playerName(players, p.pid)}</b></Link>{pos ? <em> {pos}</em> : null}</span>
              <span>{text.charAt(0).toUpperCase() + text.slice(1)}{p.other ? `${p.c === 'C' || p.c === 'c' ? ' from' : ' to'} ${initial(p.other)}` : ''}</span>
              <small>Week {p.w}, {p.at.replace('@', ' at ')}, {p.q > 4 ? 'overtime' : `Q${p.q}`} {p.clk}</small>
              <small className="sbp-who">{t ? <><TeamBadge people={t.people} size="sm" />{game ? <Link to={gameHref(game)}>{g!.started ? 'Counted for' : 'On the bench for'} {shortPeople(t.people)}</Link> : <>{g!.started ? 'Counted for' : 'On the bench for'} {shortPeople(t.people)}</>}</> : wr ? 'Not on a GLDL team that week' : ''}</small>
            </div>
          </li>;
        })}
      </ol>}
      <p className="muted small" style={{ margin: '8px 0 0' }}>Play-by-play from nflverse, scored under the {season} GLDL rules{f.data.week < 17 && sd && !sd.league.status?.startsWith('complete') ? `, through Week ${f.data.week}` : ''}. Players who were on a GLDL roster that season. A touchdown pass shows up for the passer and for the catcher, each with his own points.{rows.length < 25 && only === 'all' ? ` The list stops at ${rows.length}: below that, the saved data can’t rank every play.` : ''}</p>
    </section>
  );
}

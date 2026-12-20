import { dp } from '../lib/format';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { usePlayers } from './exploreData';
import { playerPositions } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { Skeleton, TeamBadge } from '../components/kit';
import { useByes, isBye } from '../lib/byes';

/** Bio, injury, current GLDL owner and this season's weekly points. No photos. */
export function PlayerBio({ pid }: { pid: string }) {
  const { current, games } = useLeague();
  const players = usePlayers();
  const cur = current.data;
  const season = cur?.season ?? '';
  const byes = useByes(season || undefined);
  const weekly = useAsync(() => (season && !/^[A-Z]{2,3}$/.test(pid) ? sleeper.playerWeekly(pid, season).then((r) => r.data) : Promise.resolve(null)), [pid, season]);
  const p = players.data?.[pid];
  if (!players.data) return <Skeleton rows={2} h={60} />;
  const owner = cur?.teams.find((t) => cur.rosters.find((r) => r.roster_id === t.rosterId && [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])].includes(pid)));
  const sc = cur?.league.scoring_settings ?? {};
  const reg = games.data?.regularWeeks ?? 14;
  const weeks = Array.from({ length: 17 }, (_, i) => i + 1).map((w) => {
    const line = weekly.data?.[String(w)];
    // GLDL rosters' own record of what counted, when this player was on a team that week
    const m = games.data?.raw[w]?.find((x) => x.players?.includes(pid));
    const pts = m?.players_points?.[pid] ?? (line ? fantasyPoints(line.stats, sc) : null);
    const bye = !line && isBye(byes, p?.team, w);
    return { w, pts: bye ? null : pts, started: !!m?.starters?.includes(pid), team: m?.roster_id, opp: line?.opponent, played: !!line, bye };
  });
  const scored = weeks.filter((x) => x.pts != null && x.played);
  const max = Math.max(10, ...weeks.map((x) => x.pts ?? 0));
  const total = scored.reduce((s, x) => s + (x.pts ?? 0), 0);
  const facts: [string, string | number | undefined | null][] = [
    ['Position', playerPositions(players.data, pid).join(' / ')], ['NFL team', p?.team ?? 'Free agent'], ['Age', p?.age], ['Experience', p?.years_exp != null ? (p.years_exp === 0 ? 'Rookie' : `${p.years_exp} yr`) : null],
    ['College', p?.college], ['Size', p?.height && p?.weight ? `${Math.floor(Number(p.height) / 12)}′${Number(p.height) % 12}″ · ${p.weight} lb` : null], ['Depth chart', p?.depth_chart_position ? `${p.depth_chart_position}${p.depth_chart_order ?? ''}` : null],
  ];
  return (
    <div className="grid g2e" style={{ marginBottom: 14 }}>
      <section className="card pad">
        <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Profile</h3>{p?.number != null && <span className="mono muted">#{p.number}</span>}</div>
        {p?.injury_status && <div className="notice" style={{ margin: '6px 0' }}><b>{p.injury_status}</b>{p.injury_body_part ? ` · ${p.injury_body_part}` : ''}{p.injury_notes ? `. ${p.injury_notes}` : ''}</div>}
        <dl className="facts">{facts.filter(([, v]) => v != null && v !== '').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <div className="ev" style={{ marginTop: 6 }}>
          {owner ? <span className="who"><TeamBadge people={owner.people} size="sm" /> On <Link to={`/team/${owner.season}/${owner.rosterId}`}><b>{owner.teamName}</b></Link> ({teamPeopleLabel(owner.people)})</span> : <span>Not on a GLDL roster. <Link to="/free-agents">Free agents ›</Link></span>}
        </div>
      </section>
      <section className="card pad">
        <div className="sechead" style={{ margin: '0 0 6px' }}><h3>{season} by week</h3>{scored.length > 0 && <span className="mono muted">{total.toFixed(dp())} pts · {(total / scored.length).toFixed(dp())}/g</span>}</div>
        {weekly.loading && !weekly.data ? <Skeleton rows={1} h={110} /> : (
          <>
            <div className="wkbars" role="img" aria-label={`Weekly fantasy points in ${season}`}>
              {weeks.map((x) => (
                <div key={x.w} className={`wkbar ${x.started ? 'st' : ''} ${x.w > reg ? 'po' : ''} ${x.bye ? 'bye' : ''}`} title={`Week ${x.w}${x.opp ? ` vs ${x.opp}` : ''}: ${x.bye ? 'bye week' : x.pts == null ? 'no game' : x.pts.toFixed(dp())}${x.team ? (x.started ? ' · started' : ' · bench') : ''}`}>
                  {x.bye ? <b className="wk-bye">BYE</b> : <i style={{ height: `${x.pts == null ? 0 : Math.max(2, (Math.max(0, x.pts) / max) * 100)}%` }} />}
                  <span>{x.w}</span>
                </div>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 12 }}>Dark bars counted in a GLDL lineup. GLDL scoring. BYE marks his team’s bye week; other empty weeks mean he didn’t play.</div>
            {weekly.error && <div className="muted" style={{ fontSize: 12 }}>Sleeper’s weekly stats didn’t load; showing GLDL roster weeks only.</div>}
          </>
        )}
      </section>
    </div>
  );
}

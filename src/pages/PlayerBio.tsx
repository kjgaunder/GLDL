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
import { useState } from 'react';
import { useAll } from './exploreData';
import type { SStatLine } from '../lib/sleeper';
import { useByes, isBye } from '../lib/byes';

/** Bio, injury, current GLDL owner and this season's weekly points. No photos. */
export function PlayerBio({ pid }: { pid: string }) {
  const { current } = useLeague();
  const players = usePlayers();
  const cur = current.data;
  const p = players.data?.[pid];
  if (!players.data) return <Skeleton rows={2} h={60} />;
  const owner = cur?.teams.find((t) => cur.rosters.find((r) => r.roster_id === t.rosterId && [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])].includes(pid)));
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
      <WeekByWeek pid={pid} />
    </div>
  );
}


/** Week-by-week points for any season, with an optional second season laid over it, plus a game log. */
export function WeekByWeek({ pid }: { pid: string }) {
  const { current, games } = useLeague();
  const all = useAll();
  const players = usePlayers();
  const cur = current.data;
  const last = cur ? Number(cur.season) : 2026;
  const seasons = Array.from({ length: last - 2021 }, (_, i) => String(last - i));
  const [season, setSeason] = useState(String(last));
  const [vs, setVs] = useState('');
  const sc = cur?.league.scoring_settings ?? {};
  const pos = playerPositions(players.data, pid)[0] ?? '';
  const one = useAsync(() => (!/^[A-Z]{2,3}$/.test(pid) ? sleeper.playerWeekly(pid, season).then((r) => r.data) : Promise.resolve(null)), [pid, season]);
  const two = useAsync(() => (vs && !/^[A-Z]{2,3}$/.test(pid) ? sleeper.playerWeekly(pid, vs).then((r) => r.data) : Promise.resolve(null)), [pid, vs]);
  const byes = useByes(season);
  const rawFor = (s: string) => (s === cur?.season ? games.data?.raw : all.data?.raw[s]?.raw);
  const rows = (data: Record<string, SStatLine | null> | null | undefined, s: string) => Array.from({ length: 17 }, (_, i) => i + 1).map((w) => {
    const line = data?.[String(w)] ?? null;
    const m = rawFor(s)?.[w]?.find((x) => x.players?.includes(pid));
    const pts = m?.players_points?.[pid] ?? (line ? fantasyPoints(line.stats, sc) : null);
    const bye = s === season && !line && isBye(byes, players.data?.[pid]?.team, w);
    return { w, pts: bye ? null : pts, line, started: !!m?.starters?.includes(pid), bye };
  });
  const A = rows(one.data, season), B = vs ? rows(two.data, vs) : [];
  const played = (xs: typeof A) => xs.filter((x) => x.pts != null && x.line);
  const tot = (xs: typeof A) => played(xs).reduce((t, x) => t + (x.pts ?? 0), 0);
  const max = Math.max(10, ...A.map((x) => x.pts ?? 0), ...B.map((x) => x.pts ?? 0));
  const reg = games.data?.regularWeeks ?? 14;
  const st = (x: typeof A[number], k: string) => x.line?.stats?.[k];
  const n0 = (v?: number) => (v == null ? '—' : String(Math.round(v)));
  const logCols: [string, (x: typeof A[number]) => string][] = pos === 'QB' ? [['Pass yds', (x) => n0(st(x, 'pass_yd'))], ['TD', (x) => n0(st(x, 'pass_td'))], ['INT', (x) => n0(st(x, 'pass_int'))], ['Rush yds', (x) => n0(st(x, 'rush_yd'))]]
    : pos === 'RB' ? [['Car', (x) => n0(st(x, 'rush_att'))], ['Rush yds', (x) => n0(st(x, 'rush_yd'))], ['Rec', (x) => n0(st(x, 'rec'))], ['Rec yds', (x) => n0(st(x, 'rec_yd'))], ['TD', (x) => n0((st(x, 'rush_td') ?? 0) + (st(x, 'rec_td') ?? 0))]]
    : pos === 'K' ? [['FG', (x) => `${n0(st(x, 'fgm'))}/${n0(st(x, 'fga'))}`], ['XP', (x) => n0(st(x, 'xpm'))]]
    : pos === 'DEF' ? [['Sacks', (x) => n0(st(x, 'sack'))], ['INT', (x) => n0(st(x, 'int'))], ['Pts allowed', (x) => n0(st(x, 'pts_allow'))]]
    : [['Tgt', (x) => n0(st(x, 'rec_tgt'))], ['Rec', (x) => n0(st(x, 'rec'))], ['Rec yds', (x) => n0(st(x, 'rec_yd'))], ['TD', (x) => n0(st(x, 'rec_td'))]];
  return (
    <section className="card pad">
      <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Week by week</h3>{played(A).length > 0 && <span className="mono muted">{tot(A).toFixed(dp())} pts · {(tot(A) / played(A).length).toFixed(dp())}/g</span>}</div>
      <div className="chips" style={{ marginBottom: 6 }}>
        <select aria-label="Season" value={season} onChange={(e) => { setSeason(e.target.value); if (e.target.value === vs) setVs(''); }}>{seasons.map((x) => <option key={x}>{x}</option>)}</select>
        <select aria-label="Compare with season" value={vs} onChange={(e) => setVs(e.target.value)}><option value="">Compare with…</option>{seasons.filter((x) => x !== season).map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <Link className="chip" to={`/players/compare?p=${pid}`}>Compare players ›</Link>
      </div>
      {one.loading && !one.data ? <Skeleton rows={1} h={110} /> : (
        <>
          <div className="wkbars" role="img" aria-label={`Weekly fantasy points in ${season}`}>
            {A.map((x, i) => (
              <div key={x.w} className={`wkbar ${x.started ? 'st' : ''} ${x.w > reg ? 'po' : ''} ${x.bye ? 'bye' : ''}`} title={`Week ${x.w}${x.line?.opponent ? ` vs ${x.line.opponent}` : ''}: ${x.bye ? 'bye week' : x.pts == null ? 'no game' : x.pts.toFixed(2)}${B[i]?.pts != null ? ` · ${vs}: ${B[i].pts!.toFixed(2)}` : ''}`}>
                {x.pts != null && <em className="wk-num">{Math.round(x.pts)}</em>}
                {x.bye ? <b className="wk-bye">BYE</b> : <i style={{ height: `${x.pts == null ? 0 : Math.max(2, (Math.max(0, x.pts) / max) * 100)}%` }} />}
                {vs && B[i]?.pts != null && <u className="wk-vs" style={{ bottom: `calc(${(Math.max(0, B[i].pts!) / max) * 100}% * 0.86 + 16px)` }} />}
                <span>{x.w}</span>
              </div>
            ))}
          </div>
          <div className="muted" style={{ fontSize: 12 }}>Dark bars counted in a GLDL lineup. GLDL scoring.{vs ? <> Orange ticks: {vs} ({played(B).length ? `${(tot(B) / played(B).length).toFixed(dp())}/g` : 'no games'}).</> : ''} BYE marks his team’s bye week.</div>
          {played(A).length > 0 && (
            <details style={{ marginTop: 8 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>Game log</summary>
              <div className="tbl-wrap" style={{ marginTop: 6 }}><table className="tbl">
                <thead><tr><th>Wk</th><th>Opp</th><th className="num">Pts</th>{logCols.map(([k]) => <th key={k} className="num">{k}</th>)}</tr></thead>
                <tbody>{played(A).map((x) => <tr key={x.w}><td className="mono">{x.w}</td><td>{x.line?.opponent ?? '—'}</td><td className="num"><b>{(x.pts ?? 0).toFixed(dp())}</b></td>{logCols.map(([k, f]) => <td key={k} className="num">{f(x)}</td>)}</tr>)}</tbody>
              </table></div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

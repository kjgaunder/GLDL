import { num } from '../lib/format';
import { gameTone, pointsTone } from '../lib/playerNfl';
import { colsFor, liveCols, showStat } from '../lib/posStats';
import { Link } from 'react-router-dom';
import { useUrlSeason } from '../components/nav';
import { useLeague } from '../lib/context';
import { settled, useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { usePlayers, useScoring } from './exploreData';
import { isDefId } from '../lib/pronoun';
import { playerPositions } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { Skeleton } from '../components/kit';
import { useState } from 'react';
import { useAll } from './exploreData';
import type { SStatLine } from '../lib/sleeper';
import { useByes, isBye } from '../lib/byes';
import { useContractNote } from '../lib/contracts';

/** Bio, injury, current GLDL owner and (optionally) this season's weekly points. The photo is in the page header. */
export function PlayerBio({ pid, withWeeks = true }: { pid: string; withWeeks?: boolean }) {
  const { current } = useLeague();
  const players = usePlayers();
  const cur = current.data;
  const p = players.data?.[pid];
  const contract = useContractNote(p);
  if (!players.data) return <Skeleton rows={2} h={60} />;
  const owner = cur?.teams.find((t) => cur.rosters.find((r) => r.roster_id === t.rosterId && [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])].includes(pid)));
  const facts: [string, string | number | undefined | null][] = [
    ['Position', playerPositions(players.data, pid).join(' / ')], ['NFL team', p?.team ?? 'Free agent'], ['Age', p?.age], ['Experience', p?.years_exp != null ? (p.years_exp === 0 ? 'Rookie' : `${p.years_exp} yr`) : null],
    ['College', p?.college], ['Size', p?.height && p?.weight ? `${Math.floor(Number(p.height) / 12)}′${Number(p.height) % 12}″ · ${p.weight} lb` : null], ['Depth chart', p?.depth_chart_position ? `${p.depth_chart_position}${p.depth_chart_order ?? ''}` : null],
  ];
  return (
    <div className={withWeeks ? 'grid g2e' : ''} style={{ marginBottom: 14 }}>
      <section className="card pad">
        <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Profile</h3>{p?.number != null && <span className="mono muted">#{p.number}</span>}</div>
        {p?.injury_status && <div className="notice" style={{ margin: '6px 0' }}><b>{p.injury_status}</b>{p.injury_body_part ? ` · ${p.injury_body_part}` : ''}{p.injury_notes ? `. ${p.injury_notes}` : ''}</div>}
        {contract?.contractYear && <div className="notice cy-note" style={{ margin: '6px 0' }}><b>Contract year.</b> {contract.season} is the last season of his NFL contract, so he can become a free agent after it unless his team re-signs him, tags him or picks up an option. <span className="muted">From {contract.source}, checked {contract.fetched}. Deals change; it may be behind the news.</span></div>}
        <dl className="facts">{facts.filter(([, v]) => v != null && v !== '').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <div className="ev" style={{ marginTop: 6 }}>
          {!cur ? null : owner ? <span>On <Link to={`/team/${owner.season}/${owner.rosterId}`}><b>{teamPeopleLabel(owner.people)}</b></Link>’s roster</span> : <span>Not on a GLDL roster. <Link to="/free-agents">Free agents ›</Link></span>}
        </div>
      </section>
      {withWeeks && <WeekByWeek pid={pid} />}
    </div>
  );
}


/** Week-by-week points for any season, with an optional second season laid over it, plus a game log. */
export function WeekByWeek({ pid }: { pid: string }) {
  const { current, games, week: nowWeek } = useLeague();
  const all = useAll();
  const players = usePlayers();
  const cur = current.data;
  const last = cur ? Number(cur.season) : 2026;
  const seasons = Array.from({ length: last - 2021 }, (_, i) => String(last - i));
  const [season, setSeason] = useUrlSeason(String(last), seasons);
  const [vs, setVs] = useState('');
  const scoring = useScoring();
  const pos = playerPositions(players.data, pid)[0] ?? '';
  const one = useAsync(() => sleeper.playerWeekly(pid, season).then((r) => r.data), [pid, season]);
  const two = useAsync(() => (vs ? sleeper.playerWeekly(pid, vs).then((r) => r.data) : Promise.resolve(null)), [pid, vs]);
  const byes = useByes(season);
  const rawFor = (s: string) => (s === cur?.season ? games.data?.raw : all.data?.raw[s]?.raw);
  const rows = (data: Record<string, SStatLine | null> | null | undefined, s: string) => Array.from({ length: 17 }, (_, i) => i + 1).map((w) => {
    const line = data?.[String(w)] ?? null;
    const m = rawFor(s)?.[w]?.find((x) => x.players?.includes(pid));
    // this season's current and later weeks: nothing counts until his game has a stat line (no pre-game zeros)
    const pending = s === cur?.season && w >= nowWeek && !line;
    const pts = pending ? null : m?.players_points?.[pid] ?? (line ? fantasyPoints(line.stats, scoring(s) ?? {}) : null);
    const bye = s === season && !line && isBye(byes, players.data?.[pid]?.team ?? (isDefId(pid) ? pid : undefined), w);
    return { w, pts: bye ? null : pts, line, started: !pending && !!m?.starters?.includes(pid), bye, pending };
  });
  const A = rows(one.data, season), B = vs ? rows(two.data, vs) : [];
  const ready = settled(one) && !!scoring(season) && (!vs || (settled(two) && !!scoring(vs)));
  const played = (xs: typeof A) => xs.filter((x) => x.pts != null && x.line);
  const tot = (xs: typeof A) => played(xs).reduce((t, x) => t + (x.pts ?? 0), 0);
  const max = Math.max(10, ...A.map((x) => x.pts ?? 0), ...B.map((x) => x.pts ?? 0));
  const reg = games.data?.regularWeeks ?? 14;
  // the position's own stats, plus any other kind of work he did (a back's catches, a QB's runs)
  const logCols = liveCols(colsFor(pos).filter((c) => c.fmt !== 'pct'), played(A).map((x) => x.line?.stats));
  return (
    <section className="card pad">
      <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Week by week</h3>{ready && played(A).length > 0 && <span className="mono muted">{num(tot(A))} pts · {num((tot(A) / played(A).length))}/g</span>}</div>
      <div className="chips" style={{ marginBottom: 6 }}>
        <select aria-label="Season" data-page-season="" value={season} onChange={(e) => { setSeason(e.target.value); if (e.target.value === vs) setVs(''); }}>{seasons.map((x) => <option key={x}>{x}</option>)}</select>
        <select aria-label="Compare with season" value={vs} onChange={(e) => setVs(e.target.value)}><option value="">Compare with…</option>{seasons.filter((x) => x !== season).map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <Link className="chip" to={`/compare?tab=players&p=${pid}`}>Compare players ›</Link>
      </div>
      {!ready ? <Skeleton rows={1} h={110} /> : (
        <>
          <div className="wkbars" role="img" aria-label={`Weekly fantasy points in ${season}`}>
            {A.map((x, i) => (
              <div key={x.w} className={`wkbar ${x.started ? 'st' : ''} ${x.w > reg ? 'po' : ''} ${x.bye ? 'bye' : ''}`} title={`Week ${x.w}${x.line?.opponent ? ` vs ${x.line.opponent}` : ''}: ${x.bye ? 'bye week' : x.pending ? 'not played yet' : x.pts == null ? 'no game' : x.pts.toFixed(2)}${B[i]?.pts != null ? ` · ${vs}: ${B[i].pts!.toFixed(2)}` : ''}`}>
                {x.pts != null && <em className="wk-num">{Math.round(x.pts)}</em>}
                {x.bye ? <b className="wk-bye">BYE</b> : <i className={x.pts != null && x.pts < 0 ? 'neg' : undefined} style={{ height: `${x.pts == null ? 0 : Math.max(2, (Math.abs(x.pts) / max) * 100)}%` }} />}
                {vs && B[i]?.pts != null && <u className="wk-vs" style={{ bottom: `calc(${(Math.max(0, B[i].pts!) / max) * 100}% * 0.86 + 16px)` }} />}
                <span>{x.w}</span>
              </div>
            ))}
          </div>
          <div className="muted" style={{ fontSize: 12 }}>Dark bars counted in a GLDL lineup. GLDL scoring.{vs ? <> Orange ticks: {vs} ({played(B).length ? `${num((tot(B) / played(B).length))}/g` : 'no games'}).</> : ''} BYE marks the bye week.</div>
          {played(A).length > 0 && (
            <details style={{ marginTop: 8 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>Game log</summary>
              <div className="tbl-wrap" style={{ marginTop: 6 }}><table className="tbl">
                <thead><tr><th>Wk</th><th>Opp</th><th className="num">Pts</th>{logCols.map((c) => <th key={c.key} className="num" title={c.info}>{c.label}</th>)}</tr></thead>
                <tbody>{played(A).map((x) => <tr key={x.w}><td className="mono">{x.w}</td><td>{x.line?.opponent ?? '—'}</td><td className="num"><b className={`hc ${pointsTone(x.pts ?? 0, pos)}`}>{num((x.pts ?? 0))}</b></td>{logCols.map((c) => { const tone = x.line?.stats ? gameTone(c.key, c.get(x.line.stats), pos) : ''; return <td key={c.key} className="num">{tone ? <span className={`hc ${tone}`}>{showStat(c, x.line?.stats)}</span> : showStat(c, x.line?.stats)}</td>; })}</tr>)}</tbody>
              </table></div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

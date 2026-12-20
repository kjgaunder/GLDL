// Compare up to three players side by side: value, age, team, scoring by season and week-by-week points.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { playerName, playerPositions } from '../lib/allData';
import { useValues } from './valueData';
import { dp } from '../lib/format';
import { Skeleton } from '../components/kit';
import { teamPeopleLabel } from '../lib/model';

const COLORS = ['#007eae', '#f36032', '#1f8a57'];

export default function ComparePlayers() {
  const [sp, setSp] = useSearchParams();
  const ids = (sp.get('p') ?? '').split(',').filter(Boolean).slice(0, 3);
  const V = useValues();
  const { current } = useLeague();
  const cur = current.data;
  const last = cur ? Number(cur.season) : 2026;
  const seasons = [last - 2, last - 1, last].map(String);
  const [season, setSeason] = useState(String(last));
  const [q, setQ] = useState('');
  const players = V.players.data;
  const setIds = (xs: string[]) => setSp((p) => { const n = new URLSearchParams(p); if (xs.length) n.set('p', xs.join(',')); else n.delete('p'); return n; }, { replace: true });
  const hits = useMemo(() => {
    if (!players || q.trim().length < 2) return [];
    const t = q.trim().toLowerCase();
    return Object.entries(players).filter(([id, p]) => !ids.includes(id) && ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].includes(p.position ?? '') && `${p.full_name ?? `${p.first_name} ${p.last_name}`}`.toLowerCase().includes(t))
      .sort((a, b) => (V.vals?.get(b[0])?.trade ?? 0) - (V.vals?.get(a[0])?.trade ?? 0)).slice(0, 8);
  }, [players, q, ids, V.vals]);
  const sc = cur?.league.scoring_settings ?? {};
  const seasonLines = useAsync(async () => Promise.all(seasons.map((s) => sleeper.seasonStats(s).then((r) => r.data).catch(() => []))), [seasons.join()]);
  const weekly = useAsync(async () => Promise.all(ids.map((id) => sleeper.playerWeekly(id, season).then((r) => r.data).catch(() => null))), [ids.join(), season]);
  const owner = (pid: string) => { const r = cur?.rosters.find((x) => [...(x.players ?? []), ...(x.reserve ?? []), ...(x.taxi ?? [])].includes(pid)); const t = r && cur?.teams.find((x) => x.rosterId === r.roster_id); return t; };
  const ranked = V.vals ? [...V.vals.values()].filter((x) => x.trade > 0 && x.pos !== 'K' && x.pos !== 'DEF').sort((a, b) => b.trade - a.trade) : [];
  const rows: [string, (pid: string) => React.ReactNode][] = [
    ['Position · NFL team', (pid) => `${playerPositions(players, pid)[0] ?? '?'} · ${players?.[pid]?.team ?? 'FA'}`],
    ['Age', (pid) => players?.[pid]?.age ?? '—'],
    ['GLDL team', (pid) => { const t = owner(pid); return t ? <Link to={`/team/${t.season}/${t.rosterId}`}>{teamPeopleLabel(t.people)}</Link> : 'Free agent'; }],
    ['Trade value', (pid) => { const v = V.vals?.get(pid); return v ? <b>{Math.round(v.trade).toLocaleString()}</b> : '—'; }],
    ['Overall rank', (pid) => { const i = ranked.findIndex((x) => x.pid === pid); return i >= 0 ? `#${i + 1}` : '—'; }],
    ['This season', (pid) => { const v = V.vals?.get(pid); return v ? Math.round(v.win).toLocaleString() : '—'; }],
    ['Long term', (pid) => { const v = V.vals?.get(pid); return v ? Math.round(v.dyn).toLocaleString() : '—'; }],
    ...seasons.map((s, si) => [`${s} points per game`, (pid: string) => { const l = seasonLines.data?.[si]?.find((x) => x.player_id === pid); const gp = l?.stats?.gp ?? 0; return l && gp ? `${(fantasyPoints(l.stats, sc) / gp).toFixed(dp())} (${gp} g)` : '—'; }] as [string, (pid: string) => React.ReactNode]),
  ];
  // weekly lines
  const series = ids.map((_id, i) => Array.from({ length: 17 }, (_, w) => { const l = weekly.data?.[i]?.[String(w + 1)]; return l ? fantasyPoints(l.stats, sc) : null; }));
  const max = Math.max(10, ...series.flat().map((x) => x ?? 0));
  const W = 600, H = 170, L = 28, B = 20;
  const x = (w: number) => L + (w / 16) * (W - L - 8), y = (v: number) => 8 + (1 - v / max) * (H - 8 - B);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Players</div><h1>Compare players</h1></div></div>
      <div className="card pad" style={{ marginBottom: 10 }}>
        <div className="chips" style={{ alignItems: 'center' }}>
          {ids.map((id, i) => <span key={id} className="chip on" style={{ background: COLORS[i], borderColor: COLORS[i] }}>{playerName(players, id)} <button aria-label="Remove" onClick={() => setIds(ids.filter((x) => x !== id))} style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer' }}>×</button></span>)}
          {ids.length < 3 && <input type="search" placeholder="Add a player…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 160 }} />}
        </div>
        {hits.length > 0 && <div style={{ marginTop: 6 }}>{hits.map(([id, p]) => <button key={id} className="search-hit" style={{ display: 'flex', width: '100%', justifyContent: 'space-between', background: 'none', border: 0, padding: '6px 4px', cursor: 'pointer', color: 'inherit', font: 'inherit' }} onClick={() => { setIds([...ids, id]); setQ(''); }}><span><span className={`pos ${p.position}`}>{p.position}</span> {playerName(players, id)} <span className="muted small">{p.team ?? 'FA'}</span></span><span className="mono small">{Math.round(V.vals?.get(id)?.trade ?? 0) || ''}</span></button>)}</div>}
      </div>
      {!ids.length ? <div className="card empty">Add two or three players to compare them.</div> : !players ? <Skeleton rows={5} /> : (
        <>
          <div className="tbl-wrap card"><table className="tbl" data-nosort>
            <thead><tr><th></th>{ids.map((id, i) => <th key={id} style={{ color: COLORS[i] }}><Link to={`/explore/player/${id}`} style={{ color: 'inherit' }}>{playerName(players, id)}</Link></th>)}</tr></thead>
            <tbody>{rows.map(([k, f]) => <tr key={k}><td className="muted small">{k}</td>{ids.map((id) => <td key={id}>{f(id)}</td>)}</tr>)}</tbody>
          </table></div>
          <section className="card pad" style={{ marginTop: 12 }}>
            <div className="sechead" style={{ marginTop: 0 }}><h3>Week by week</h3><select aria-label="Season" value={season} onChange={(e) => setSeason(e.target.value)}>{seasons.map((s) => <option key={s}>{s}</option>)}</select></div>
            {weekly.loading && !weekly.data ? <Skeleton rows={1} h={120} /> : (
              <svg viewBox={`0 0 ${W} ${H}`} className="trend" role="img" aria-label="Weekly points">
                {[0, max / 2, max].map((v) => <g key={v}><line x1={L} x2={W - 8} y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".08" /><text x={2} y={y(v) + 4} fontSize="10" fill="currentColor" opacity=".5">{Math.round(v)}</text></g>)}
                {series.map((s, i) => <g key={i}><polyline points={s.map((v, w) => (v == null ? null : `${x(w)},${y(v)}`)).filter(Boolean).join(' ')} fill="none" stroke={COLORS[i]} strokeWidth="2.4" />{s.map((v, w) => v == null ? null : <circle key={w} cx={x(w)} cy={y(v)} r="3" fill={COLORS[i]} />)}</g>)}
                {Array.from({ length: 17 }, (_, w) => <text key={w} x={x(w)} y={H - 5} fontSize="10" textAnchor="middle" fill="currentColor" opacity=".5">{w + 1}</text>)}
              </svg>
            )}
            <p className="muted small" style={{ margin: 0 }}>GLDL scoring from Sleeper’s weekly stats. Gaps are weeks he didn’t play.</p>
          </section>
        </>
      )}
    </>
  );
}

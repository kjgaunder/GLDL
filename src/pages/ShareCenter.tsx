import { liveParams } from '../lib/query';
import { plural } from '../lib/format';
// Target & touch share: each player's slice of his NFL team's targets, carries, air yards and fantasy points.
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTabParam } from '../components/nav';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { usePref } from '../lib/hooks';
import { useUsage } from './usageData';
import { pctTxt, shareOf, trendOf, type Share, type UseLine } from '../lib/share';
import { playerName } from '../lib/allData';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus } from '../components/ui';

type Tab = 'leaders' | 'teams' | 'trends';
const POS = ['All', 'QB', 'RB', 'WR', 'TE'];
const WINDOWS = [3, 5, 8, 0];

export default function ShareCenter() {
  const { current, week } = useLeague();
  const cur = current.data;
  const season = cur?.season ?? '';
  const lastWeek = Math.max(1, Math.min(18, week > 0 && week < 99 ? week : 18));
  const U = useUsage(season, lastWeek, !!season);
  const players = U.players;
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const tk = useTabParam(); // its own key on the Player stats page
  const tab = (sp.get(tk) as Tab) || 'leaders';
  const set = (k: string, v: string | null) => { const n = liveParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const [pos, setPos] = usePref('share.pos', 'All');
  const [n, setN] = usePref('share.n', 5);
  const [who, setWho] = usePref<'all' | 'rostered' | 'mine' | 'free'>('share.who', 'all');
  const owner = useMemo(() => {
    const m = new Map<string, { people: string[]; rid: number }>();
    for (const r of cur?.rosters ?? []) { const t = cur!.teams.find((x) => x.rosterId === r.roster_id); if (t) for (const p of [...(r.players ?? []), ...(r.reserve ?? [])]) m.set(p, { people: t.people, rid: t.rosterId }); }
    return m;
  }, [cur]);
  const rows = useMemo(() => {
    if (!U.data) return [];
    return [...U.data.players].map(([pid, ls]) => {
      const win = n ? ls.slice(-n) : ls;
      return { pid, pos: players.data?.[pid]?.position ?? '', s: shareOf(win, U.data!.teams)!, trend: trendOf(ls, U.data!.teams), lines: ls };
    }).filter((r) => r.s && r.s.games > 0);
  }, [U.data, n, players.data]);
  const teams = useMemo(() => [...new Set(rows.map((r) => r.s.team))].sort(), [rows]);
  const mineSet = (pid: string) => { const o = owner.get(pid); return !!o && !!me && o.people.includes(me); };
  const keep = (r: { pid: string; pos: string }) => (pos === 'All' || r.pos === pos) && (who === 'all' || (who === 'rostered' ? owner.has(r.pid) : who === 'free' ? !owner.has(r.pid) : mineSet(r.pid)));
  const nm = (p: string) => playerName(players.data, p);
  const gldl = (pid: string) => { const o = owner.get(pid); return o ? <TeamBadge people={o.people} size="sm" /> : <span className="muted small">FA</span>; };
  const label = n ? `last ${plural(n, 'game')}` : 'season';
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/players/stats">Player stats</Link></div><h1>Target & touch share</h1></div><DataStatus states={[U.S, players]} /></div>
      <p className="muted small" style={{ marginTop: 0 }}>How much of his NFL team’s offense goes through each player: share of snaps, targets, carries, red-zone looks, air yards and the team’s fantasy points (QB, RB, WR and TE, GLDL scoring). Counted only in games he played. {season} season.</p>
      <div className="page-tabs" role="tablist">
        {([['leaders', 'Leaders'], ['teams', 'By NFL team'], ['trends', 'Rising & falling']] as [Tab, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`pt-link ${tab === k ? 'on' : ''}`} onClick={() => set(tk, k === 'leaders' ? null : k)}>{l}</button>)}
      </div>
      <div className="card pad" style={{ margin: '8px 0' }}>
        <div className="chips">{POS.map((x) => <button key={x} className={`chip ${pos === x ? 'on' : ''}`} onClick={() => setPos(x)}>{x}</button>)}</div>
        <div className="chips" style={{ marginTop: 6 }}>
          {tab !== 'trends' && <select aria-label="Window" value={n} onChange={(e) => setN(Number(e.target.value))}>{WINDOWS.map((w) => <option key={w} value={w}>{w ? `Last ${plural(w, 'game')}` : 'Whole season'}</option>)}</select>}
          {tab !== 'teams' && <select aria-label="Who" data-no-viewbar value={who} onChange={(e) => setWho(e.target.value as typeof who)}><option value="all">Everyone</option><option value="rostered">On GLDL rosters</option>{me && <option value="mine">My team</option>}<option value="free">Free agents</option></select>}
          {(pos !== 'All' || n !== 5 || who !== 'all') && <button className="chip" onClick={() => { setPos('All'); setN(5); setWho('all'); }}>Reset filters</button>}
          {tab === 'teams' && <select aria-label="NFL team" value={sp.get('team') ?? teams[0] ?? ''} onChange={(e) => set('team', e.target.value)}>{teams.map((t) => <option key={t}>{t}</option>)}</select>}
        </div>
      </div>
      {!U.data ? (U.loading ? <Skeleton rows={8} /> : <div className="card empty">Sleeper’s weekly stats for {season} didn’t load.</div>) : !rows.length ? <div className="card empty">No weekly stat lines from Sleeper for {season} yet.</div> : tab === 'leaders' ? (
        <DataTable rows={rows.filter(keep)} rowKey={(r) => r.pid} initial={{ key: pos === 'RB' ? 'att' : pos === 'QB' ? 'pts' : 'tgt', dir: 'desc' }} cols={[
          { key: 'name', label: 'Player', value: (r) => nm(r.pid), render: (r) => <span><span className={`pos ${r.pos}`}>{r.pos}</span> <Link to={`/explore/player/${r.pid}`}>{nm(r.pid)}</Link> <span className="muted small">{r.s.team}</span></span> },
          { key: 'gldl', label: 'GLDL', value: (r) => (owner.has(r.pid) ? 1 : 0), render: (r) => gldl(r.pid) },
          { key: 'g', label: 'G', num: true, value: (r) => r.s.games, hideMobile: true },
          { key: 'tgt', label: 'Tgt %', num: true, value: (r) => r.s.tgtShare ?? -1, render: (r) => <b>{pctTxt(r.s.tgtShare)}</b>, info: `Share of his NFL team’s targets, ${label}.` },
          { key: 'att', label: 'Carry %', num: true, value: (r) => r.s.attShare ?? -1, render: (r) => pctTxt(r.s.attShare), info: `Share of his NFL team’s rushing attempts, ${label}.` },
          { key: 'opp', label: 'Touch %', num: true, value: (r) => r.s.oppShare ?? -1, render: (r) => pctTxt(r.s.oppShare), hideMobile: true, info: 'Targets plus carries, over the team’s targets plus carries.' },
          { key: 'air', label: 'Air yd %', num: true, value: (r) => r.s.airShare ?? -1, render: (r) => pctTxt(r.s.airShare), hideMobile: true, info: 'Share of the team’s air yards (how far downfield his targets were thrown). Shows — if Sleeper has no air yards.' },
          ...(rows.some((r) => r.s.snapShare != null) ? [{ key: 'snap', label: 'Snap %', num: true, value: (r: typeof rows[number]) => r.s.snapShare ?? -1, render: (r: typeof rows[number]) => pctTxt(r.s.snapShare), info: 'Share of his team’s offensive plays he was on the field for.' }] : []),
          ...(rows.some((r) => r.s.rzShare != null) ? [{ key: 'rz', label: 'Red zone %', num: true, hideMobile: true, value: (r: typeof rows[number]) => r.s.rzShare ?? -1, render: (r: typeof rows[number]) => pctTxt(r.s.rzShare), info: 'Share of his team’s targets and carries inside the opponent’s 20.' }] : []),
          { key: 'pts', label: 'Pts %', num: true, value: (r) => r.s.ptsShare ?? -1, render: (r) => pctTxt(r.s.ptsShare), info: 'Share of the GLDL points scored by his NFL team’s QBs, RBs, WRs and TEs.' },
        ]} />
      ) : tab === 'teams' ? <TeamView team={sp.get('team') ?? teams[0] ?? ''} rows={rows.filter((r) => r.s.team === (sp.get('team') ?? teams[0]) && (pos === 'All' || r.pos === pos))} nm={nm} gldl={gldl} teamsByWeek={U.data.teams} /> : (
        <Trends rows={rows.filter((r) => keep(r) && r.trend)} nm={nm} gldl={gldl} />
      )}
      <p className="muted small">Shares come from Sleeper’s weekly stat lines: his number over his team’s total in the same games. A player who changed teams counts against whichever team he played for each week. Week ranges use games he played, so byes and missed games don’t drag a share down. GLDL team scoring share is on the <Link to="/explore/analytics?tab=carry">Carry Index</Link>.</p>
    </>
  );
}

function TeamView({ team, rows, nm, gldl, teamsByWeek }: { team: string; rows: { pid: string; pos: string; s: Share; lines: UseLine[] }[]; nm: (p: string) => string; gldl: (p: string) => React.ReactNode; teamsByWeek: Map<number, Map<string, { tgt: number; att: number; air: number; pts: number }>> }) {
  const weeks = [...teamsByWeek.keys()].filter((w) => teamsByWeek.get(w)?.has(team)).sort((a, b) => a - b);
  const sorted = [...rows].sort((a, b) => (b.s.oppShare ?? 0) - (a.s.oppShare ?? 0)).filter((r) => (r.s.oppShare ?? 0) >= 0.01 || (r.s.ptsShare ?? 0) >= 0.02);
  if (!sorted.length) return <div className="card empty">No players for {team} in this window.</div>;
  const bar = (k: 'tgtShare' | 'attShare' | 'ptsShare', title: string) => (
    <div className="sh-stack"><div className="small"><b>{title}</b></div>
      <div className="sh-bar">{sorted.filter((r) => (r.s[k] ?? 0) > 0.005).sort((a, b) => (b.s[k] ?? 0) - (a.s[k] ?? 0)).map((r, i) => <span key={r.pid} title={`${nm(r.pid)} ${pctTxt(r.s[k])}`} style={{ width: `${(r.s[k] ?? 0) * 100}%`, opacity: 1 - Math.min(i, 6) * 0.12 }} className={`pos-bg ${r.pos}`}>{(r.s[k] ?? 0) >= 0.12 ? `${nm(r.pid).split(' ').slice(-1)[0]} ${pctTxt(r.s[k])}` : ''}</span>)}</div>
    </div>
  );
  return (
    <>
      <section className="card pad">{bar('tgtShare', 'Targets')}{bar('attShare', 'Carries')}{bar('ptsShare', 'Fantasy points (QB/RB/WR/TE)')}</section>
      <section className="card pad">
        <h3 style={{ marginTop: 0 }}>{team} target share by week</h3>
        <div className="tbl-wrap"><table className="tbl sh-grid">
          <thead><tr><th>Player</th>{weeks.map((w) => <th key={w} className="num">{w}</th>)}<th className="num">All</th></tr></thead>
          <tbody>{sorted.filter((r) => r.lines.some((l) => l.team === team && l.tgt > 0)).map((r) => <tr key={r.pid}><td><span className={`pos ${r.pos}`}>{r.pos}</span> <Link to={`/explore/player/${r.pid}`}>{nm(r.pid)}</Link> {gldl(r.pid)}</td>
            {weeks.map((w) => { const l = r.lines.find((x) => x.week === w && x.team === team); const t = teamsByWeek.get(w)!.get(team)!; const v = l && t.tgt ? l.tgt / t.tgt : null; return <td key={w} className="num mono" style={{ background: v != null ? `rgba(29,95,224,${Math.min(0.9, v * 2.2)})` : undefined, color: v != null && v * 2.2 > 0.8 ? '#fff' : undefined }}>{v == null ? '·' : Math.round(v * 100)}</td>; })}
            <td className="num"><b>{pctTxt(r.s.tgtShare)}</b></td></tr>)}</tbody>
        </table></div>
        <div className="small muted">Percent of {team}’s targets each week. A dot means he didn’t play for {team} that week.</div>
      </section>
    </>
  );
}

function Trends({ rows, nm, gldl }: { rows: { pid: string; pos: string; s: Share; trend: ReturnType<typeof trendOf> }[]; nm: (p: string) => string; gldl: (p: string) => React.ReactNode }) {
  const up = [...rows].sort((a, b) => b.trend!.change - a.trend!.change).filter((r) => r.trend!.change >= 0.03).slice(0, 12);
  const down = [...rows].sort((a, b) => a.trend!.change - b.trend!.change).filter((r) => r.trend!.change <= -0.03).slice(0, 12);
  const list = (rs: typeof rows, title: string) => (
    <section className="card pad"><h3 style={{ marginTop: 0 }}>{title}</h3>
      {rs.length ? rs.map((r) => <div key={r.pid} className="ev"><div><div className="what"><span className={`pos ${r.pos}`}>{r.pos}</span> <Link to={`/explore/player/${r.pid}`}>{nm(r.pid)}</Link> <span className="muted small">{r.s.team}</span> {gldl(r.pid)}</div><div className="small muted">Touch share {pctTxt(r.trend!.before)} before → {pctTxt(r.trend!.recent)} in his last 3 games</div></div><b className={`mono ${r.trend!.change > 0 ? 'up' : 'down'}`}>{r.trend!.change > 0 ? '+' : '−'}{Math.round(Math.abs(r.trend!.change) * 100)}</b></div>) : <div className="empty">Nobody moved 3 points or more.</div>}
    </section>
  );
  return <><div className="grid g2">{list(up, 'Rising')}{list(down, 'Falling')}</div><p className="muted small">Touch share (targets plus carries) in his last 3 games against his earlier games this season. Needs at least 5 games. Points are percentage points.</p></>;
}

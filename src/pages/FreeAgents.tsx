import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { indexLines } from '../lib/scoring';
import { usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { DataTable, Skeleton } from '../components/kit';
import { DataStatus, RuleLinks } from '../components/ui';

const POS = ['ALL', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'];

interface FRow { pid: string; name: string; pos: string; nfl: string; inj?: string | null; season: number; games: number; last: number | null; proj: number | null; age?: number }

export default function FreeAgents() {
  const { current, week, phase } = useLeague();
  const players = usePlayers();
  const cur = current.data;
  const season = cur?.season ?? '';
  const lastWeek = Math.max(1, Math.min(week - 1, 17));
  const nextWeek = phase === 'regular' || phase === 'playoffs' ? Math.min(week, 17) : 0;
  const stats = useAsync(() => (season ? sleeper.seasonStats(season).then((r) => r.data) : Promise.resolve([])), [season]);
  const last = useAsync(() => (season && week > 1 ? sleeper.weekStats(season, lastWeek, 3600_000).then((r) => r.data) : Promise.resolve([])), [season, lastWeek]);
  const proj = useAsync(() => (season && nextWeek ? sleeper.projections(season, nextWeek).then((r) => r.data) : Promise.resolve([])), [season, nextWeek]);
  const [pos, setPos] = useState('ALL');
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);

  const rows: FRow[] = useMemo(() => {
    if (!cur || !players.data) return [];
    const sc = cur.league.scoring_settings ?? {};
    const rostered = new Set(cur.rosters.flatMap((r) => [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])]));
    const S = indexLines(stats.data, sc), L = indexLines(last.data, sc), P = indexLines(proj.data, sc);
    const want = new Set(cur.league.roster_positions.flatMap((p) => p === 'SUPER_FLEX' ? ['QB', 'RB', 'WR', 'TE'] : p === 'FLEX' ? ['RB', 'WR', 'TE'] : p === 'REC_FLEX' ? ['WR', 'TE'] : p === 'WRRB_FLEX' ? ['WR', 'RB'] : [p]));
    const out: FRow[] = [];
    for (const [pid, p] of Object.entries(players.data)) {
      if (rostered.has(pid)) continue;
      const ps = playerPositions(players.data, pid);
      const main = ps.find((x) => want.has(x));
      if (!main) continue;
      const s = S.get(pid), l = L.get(pid), pr = P.get(pid);
      if (!all && !s && !pr && !(p.team && (p.search_rank ?? 9999) < 600)) continue;
      out.push({ pid, name: playerName(players.data, pid), pos: main, nfl: p.team ?? 'FA', inj: p.injury_status, season: s?.pts ?? 0, games: s?.line.stats.gp ?? 0, last: l ? l.pts : null, proj: pr ? pr.pts : null, age: p.age });
    }
    return out;
  }, [cur, players.data, stats.data, last.data, proj.data, all]);

  const shown = rows.filter((r) => (pos === 'ALL' || r.pos === pos) && (!q || r.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.season - a.season).slice(0, 200);
  const statsMissing = stats.error || (!stats.loading && !stats.data?.length);

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season} · Not on any GLDL roster</div><h1>Free agents</h1></div><DataStatus states={[current, players, stats]} /></div>
      <div className="notice info">Claims happen in Sleeper. Waivers and FAAB follow <RuleLinks text="E1" />. Points are worked out from Sleeper’s stat lines using GLDL scoring, so they can differ from the Sleeper app by a decimal.</div>
      <div className="toolbar" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '12px 0' }}>
        <input type="search" placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search free agents" style={{ flex: '1 1 180px' }} />
        <div className="weeksel" role="tablist" aria-label="Position">{POS.map((p) => <button key={p} role="tab" aria-selected={pos === p} className={`chip ${pos === p ? 'on' : ''}`} onClick={() => setPos(p)}>{p}</button>)}</div>
        <label className="muted" style={{ fontSize: 13 }}><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Include deep players</label>
      </div>
      {statsMissing && <div className="notice">Sleeper’s season stats didn’t load, so points show as 0. Projections and names still work.</div>}
      {!players.data || stats.loading ? <Skeleton rows={8} /> : (
        <DataTable rows={shown} rowKey={(r) => r.pid} initial={{ key: 'season', dir: 'desc' }} legend={<>Showing {shown.length} of {rows.length} available</>} cols={[
          { key: 'name', label: 'Player', value: (r) => r.name, render: (r) => <span><span className={`pos ${r.pos}`}>{r.pos}</span> <Link to={`/explore/player/${r.pid}`}>{r.name}</Link>{r.inj && <span className="tag tent" style={{ marginLeft: 6 }}>{r.inj}</span>}</span> },
          { key: 'nfl', label: 'NFL', value: (r) => r.nfl, info: 'NFL team per Sleeper. FA means he isn’t on an NFL roster.' },
          { key: 'season', label: `${season} pts`, num: true, value: (r) => r.season, render: (r) => r.season.toFixed(1), info: `Total ${season} regular-season fantasy points in GLDL scoring.` },
          { key: 'ppg', label: 'Per game', num: true, value: (r) => (r.games ? r.season / r.games : null), render: (r) => (r.games ? (r.season / r.games).toFixed(1) : '—'), hideMobile: true, info: 'Season points divided by NFL games played.' },
          { key: 'last', label: `Wk ${lastWeek}`, num: true, value: (r) => r.last, render: (r) => (r.last == null ? '—' : r.last.toFixed(1)), info: `Points in NFL Week ${lastWeek}.` },
          ...(nextWeek ? [{ key: 'proj', label: `Wk ${nextWeek} proj`, num: true, value: (r: FRow) => r.proj, render: (r: FRow) => (r.proj == null ? '—' : r.proj.toFixed(1)), info: `RotoWire projection for Week ${nextWeek} via Sleeper, in GLDL scoring.` }] : []),
          { key: 'age', label: 'Age', num: true, value: (r) => r.age ?? null, render: (r) => r.age ?? '—', hideMobile: true },
        ]} />
      )}
    </>
  );
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { indexLines } from '../lib/scoring';
import { usePlayers } from './exploreData';
import { useValues } from './valueData';
import { playerName, playerPositions } from '../lib/allData';
import { DataTable, Skeleton } from '../components/kit';
import { DataStatus, RuleLinks } from '../components/ui';

const POS = ['ALL', 'QB', 'RB', 'WR', 'TE', 'FLEX', 'SUPERFLEX', 'K', 'DEF'];
const FLEXES: Record<string, string[]> = { FLEX: ['RB', 'WR', 'TE'], SUPERFLEX: ['QB', 'RB', 'WR', 'TE'] };

interface FRow { pid: string; name: string; pos: string; nfl: string; inj?: string | null; season: number; games: number; last: number | null; proj: number | null; age?: number; recent: number | null; recentGames: number; rookie: boolean; value: number | null; adds: number | null; drops: number | null; opp: string | null }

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
  const [span, setSpan] = useState(3);
  const recentWeeks = useMemo(() => Array.from({ length: Math.min(span, lastWeek) }, (_, i) => lastWeek - i).filter((w) => w >= 1 && week > 1), [span, lastWeek, week]);
  const recent = useAsync(async () => {
    if (!season || !recentWeeks.length) return [] as Awaited<ReturnType<typeof sleeper.weekStats>>['data'][];
    return Promise.all(recentWeeks.map((w) => sleeper.weekStats(season, w, 3600_000).then((r) => r.data).catch(() => [])));
  }, [season, recentWeeks.join(',')]);
  const adds = useAsync(() => sleeper.trending('add', 100).then((r) => r.data).catch(() => []), []);
  const drops = useAsync(() => sleeper.trending('drop', 100).then((r) => r.data).catch(() => []), []);
  const sched = useAsync(() => (season && nextWeek ? sleeper.schedule(season).then((r) => r.data).catch(() => []) : Promise.resolve([])), [season, nextWeek]);
  const V = useValues();
  const [rookieOnly, setRookieOnly] = useState(false);
  const [sort, setSort] = useState<'season' | 'recent' | 'value' | 'proj' | 'adds'>('season');
  const [pos, setPos] = useState('ALL');
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);

  const recentIdx = useMemo(() => (cur ? (recent.data ?? []).map((d) => indexLines(d, cur.league.scoring_settings ?? {})) : []), [recent.data, cur]);
  const addMap = useMemo(() => new Map((adds.data ?? []).map((x) => [x.player_id, x.count])), [adds.data]);
  const dropMap = useMemo(() => new Map((drops.data ?? []).map((x) => [x.player_id, x.count])), [drops.data]);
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
      let rp = 0, rg = 0;
      for (const R of recentIdx) { const x = R.get(pid); if (x && (x.line.stats.gp ?? 0) > 0) { rp += x.pts; rg++; } }
      const g = sched.data?.find((x) => x.week === nextWeek && (x.home === p.team || x.away === p.team));
      out.push({ pid, name: playerName(players.data, pid), pos: main, nfl: p.team ?? 'FA', inj: p.injury_status, season: s?.pts ?? 0, games: s?.line.stats.gp ?? 0, last: l ? l.pts : null, proj: pr ? pr.pts : null, age: p.age,
        recent: rg ? rp : null, recentGames: rg, rookie: p.years_exp === 0, value: V.vals?.get(pid)?.value ?? null,
        adds: addMap.get(pid) ?? null, drops: dropMap.get(pid) ?? null, opp: g ? (g.home === p.team ? `vs ${g.away}` : `@ ${g.home}`) : null });
    }
    return out;
  }, [cur, players.data, stats.data, last.data, proj.data, all, recentIdx, addMap, dropMap, sched.data, nextWeek, V.vals]);

  const sortKey = (r: FRow) => (sort === 'recent' ? r.recent ?? -1 : sort === 'value' ? r.value ?? -1 : sort === 'proj' ? r.proj ?? -1 : sort === 'adds' ? r.adds ?? -1 : r.season);
  const posOk = (r: FRow) => pos === 'ALL' || r.pos === pos || (FLEXES[pos]?.includes(r.pos) ?? false);
  const shown = rows.filter((r) => posOk(r) && (!rookieOnly || r.rookie) && (!q || r.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => sortKey(b) - sortKey(a)).slice(0, 200);
  const statsMissing = stats.error || (!stats.loading && !stats.data?.length);

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season} · Not on any GLDL roster</div><h1>Free agents</h1></div><DataStatus states={[current, players, stats]} /></div>
      <div className="notice info">Claims happen in Sleeper. Waivers follow <RuleLinks text="E1" /> (GLDL uses waiver priority, not FAAB bidding). Points are worked out from Sleeper’s stat lines using GLDL scoring, so they can differ from the Sleeper app by a decimal.</div>
      <div className="toolbar" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '12px 0' }}>
        <input type="search" placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search free agents" style={{ flex: '1 1 180px' }} />
        <div className="weeksel" role="tablist" aria-label="Position">{POS.map((p) => <button key={p} role="tab" aria-selected={pos === p} className={`chip ${pos === p ? 'on' : ''}`} onClick={() => setPos(p)}>{p}</button>)}</div>
        <label className="muted" style={{ fontSize: 13 }}><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Include deep players</label>
        <label className="muted" style={{ fontSize: 13 }}><input type="checkbox" checked={rookieOnly} onChange={(e) => setRookieOnly(e.target.checked)} /> Rookies only</label>
        <select aria-label="Recent weeks" value={span} onChange={(e) => setSpan(Number(e.target.value))}>{[3, 5, 8].map((n) => <option key={n} value={n}>Last {n} weeks</option>)}</select>
        <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="season">Sort: season points</option><option value="recent">Sort: recent points</option><option value="value">Sort: dynasty value</option>{nextWeek > 0 && <option value="proj">Sort: projection</option>}<option value="adds">Sort: Sleeper adds (24h)</option></select>
      </div>
      <p className="muted" style={{ fontSize: 12, margin: '-4px 0 8px' }}>FLEX shows RB, WR and TE; SUPERFLEX adds QB. Sleeper doesn’t publish ownership percentages, so trends use Sleeper-wide adds and drops in the last 24 hours instead. Filters combine.</p>
      {statsMissing && <div className="notice">Sleeper’s season stats didn’t load, so points show as 0. Projections and names still work.</div>}
      {!players.data || stats.loading ? <Skeleton rows={8} /> : (
        <DataTable rows={shown} rowKey={(r) => r.pid} initial={{ key: 'season', dir: 'desc' }} legend={<>Showing {shown.length} of {rows.length} available</>} cols={[
          { key: 'name', label: 'Player', value: (r) => r.name, render: (r) => <span><span className={`pos ${r.pos}`}>{r.pos}</span> <Link to={`/explore/player/${r.pid}`}>{r.name}</Link>{r.rookie && <span className="tag rookie">ROOKIE</span>}{r.inj && <span className="tag tent" style={{ marginLeft: 6 }}>{r.inj}</span>}</span> },
          { key: 'nfl', label: 'NFL', value: (r) => r.nfl, info: 'NFL team per Sleeper. FA means he isn’t on an NFL roster.' },
          { key: 'season', label: `${season} pts`, num: true, value: (r) => r.season, render: (r) => r.season.toFixed(1), info: `Total ${season} regular-season fantasy points in GLDL scoring.` },
          { key: 'ppg', label: 'Per game', num: true, value: (r) => (r.games ? r.season / r.games : null), render: (r) => (r.games ? (r.season / r.games).toFixed(1) : '—'), hideMobile: true, info: 'Season points divided by NFL games played.' },
          { key: 'recent', label: `Last ${recentWeeks.length || span}`, num: true, value: (r) => r.recent, render: (r) => (r.recent == null ? '—' : <span>{r.recent.toFixed(1)}<span className="muted" style={{ fontSize: 11, display: 'block' }}>{(r.recent / Math.max(1, r.recentGames)).toFixed(1)}/g</span></span>), info: `Points over the last ${span} NFL weeks that have stats, with points per game played.` },
          { key: 'value', label: 'Value', num: true, value: (r) => r.value, render: (r) => (r.value == null ? '—' : Math.round(r.value)), hideMobile: true, info: 'Trade value on the 0–10,000 scale (Players → Player values explains it).' },
          { key: 'trend', label: 'Trend', num: true, value: (r) => (r.adds ?? 0) - (r.drops ?? 0), render: (r) => (r.adds || r.drops ? <span className="mono" style={{ fontSize: 12 }}>{r.adds ? <span className="up">+{r.adds}</span> : null}{r.adds && r.drops ? ' / ' : ''}{r.drops ? <span className="down">−{r.drops}</span> : null}</span> : '—'), hideMobile: true, info: 'Adds and drops across all Sleeper leagues in the last 24 hours (Sleeper’s top 100 each way).' },
          ...(nextWeek ? [{ key: 'opp', label: `Wk ${nextWeek}`, value: (r: FRow) => r.opp ?? '', render: (r: FRow) => r.opp ?? <span className="muted">bye/—</span>, hideMobile: true, info: 'NFL opponent next week from Sleeper’s schedule.' }] : []),
          { key: 'last', label: `Wk ${lastWeek}`, num: true, value: (r) => r.last, render: (r) => (r.last == null ? '—' : r.last.toFixed(1)), info: `Points in NFL Week ${lastWeek}.` },
          ...(nextWeek ? [{ key: 'proj', label: `Wk ${nextWeek} proj`, num: true, value: (r: FRow) => r.proj, render: (r: FRow) => (r.proj == null ? '—' : r.proj.toFixed(1)), info: `RotoWire projection for Week ${nextWeek} via Sleeper, in GLDL scoring.` }] : []),
          { key: 'age', label: 'Age', num: true, value: (r) => r.age ?? null, render: (r) => r.age ?? '—', hideMobile: true },
        ]} />
      )}
    </>
  );
}

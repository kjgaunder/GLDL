import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { gameWeeks, usage, type Usage } from '../lib/usage';
import { peopleSorted } from '../lib/history';
import { teamPeopleLabel } from '../lib/model';
import { DataTable, Skeleton } from '../components/kit';
import { DataStatus, People } from '../components/ui';

type Row = Usage & { name: string; pos: string; people: string[]; teamName: string; total: number; share: number | null };

export default function UsagePage() {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const season = sp.get('season') ?? 'all', mgr = sp.get('mgr') ?? 'all', pos = sp.get('pos') ?? 'ALL';
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v === 'all' || v === 'ALL') n.delete(k); else n.set(k, v); setSp(n, { replace: true }); };

  const rows: Row[] = useMemo(() => {
    if (!all.data || !moves.data) return [];
    const slots = Object.fromEntries(all.data.seasons.map((x) => [x.season, x.league.roster_positions.filter((p) => p !== 'BN')]));
    const u = usage(moves.data.wr, gameWeeks(all.data.games), (pid) => playerPositions(players.data, pid), players.data ? slots : undefined);
    return u.map((x) => {
      const t = all.data!.seasons.find((s) => s.season === x.season)?.teams.find((tt) => tt.rosterId === x.roster);
      const total = x.counted + x.bench;
      return { ...x, name: playerName(players.data, x.pid), pos: playerPositions(players.data, x.pid)[0] ?? '', people: t?.people ?? [], teamName: t?.teamName ?? '', total, share: total > 0 ? x.counted / total : null };
    });
  }, [all.data, moves.data, players.data]);

  const seasons = [...new Set(rows.map((r) => r.season))].sort().reverse();
  const shown = rows.filter((r) => (season === 'all' || r.season === season) && (mgr === 'all' || r.people.includes(mgr)) && (pos === 'ALL' || r.pos === pos) && (!q || r.name.toLowerCase().includes(q.toLowerCase())) && r.weeks > 0)
    .sort((a, b) => b.counted - a.counted).slice(0, 300);

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/explore">Explore</Link> / Player usage</div><h1>Points that counted</h1></div><DataStatus states={[all, moves]} /></div>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>What each player actually gave each manager: points scored in the lineup versus points left on the bench, and the weeks he sat while out or got started and gave nothing. One row per player, per manager, per season.</p>
      <div className="chips" style={{ alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <input type="search" placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search players" style={{ flex: '1 1 160px' }} />
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}><option value="all">All seasons</option>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Manager" value={mgr} onChange={(e) => set('mgr', e.target.value)}><option value="all">All managers</option>{peopleSorted().map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}</select>
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value)}>{['ALL', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p} value={p}>{p === 'ALL' ? 'All positions' : p}</option>)}</select>
      </div>
      <div style={{ marginTop: 10 }} />
      {moves.data && <ManagerWaste rows={rows.filter((r) => season === 'all' || r.season === season)} />}
      {!moves.data ? <Skeleton rows={8} /> : (
        <DataTable rows={shown} rowKey={(r) => r.key} initial={{ key: 'counted', dir: 'desc' }} legend={<>{shown.length} rows{shown.length === 300 ? ' (top 300; filter to see more)' : ''}</>} cols={[
          { key: 'name', label: 'Player', value: (r) => r.name, render: (r) => <span><span className={`pos ${r.pos}`}>{r.pos || '?'}</span> <Link to={`/explore/player/${r.pid}`}>{r.name}</Link></span> },
          { key: 'mgr', label: 'Manager', value: (r) => teamPeopleLabel(r.people), render: (r) => <span className="mgr"><Link to={`/team/${r.season}/${r.roster}`} style={{ color: 'inherit', textDecoration: 'none' }}><People ids={r.people} plain /></Link><span className="sub">{r.season}</span></span> },
          { key: 'weeks', label: 'Wks', num: true, value: (r) => r.weeks, info: 'Weeks on the roster in which the team played a finished game.' },
          { key: 'started', label: 'Starts', num: true, value: (r) => r.started, info: 'Weeks he was in the starting lineup.' },
          { key: 'counted', label: 'Counted', num: true, value: (r) => r.counted, render: (r) => <b>{r.counted.toFixed(1)}</b>, info: 'Points scored while in the starting lineup. These are the points that actually went on the scoreboard.' },
          { key: 'bench', label: 'Bench pts', num: true, value: (r) => r.bench, render: (r) => r.bench.toFixed(1), info: 'Points he scored in weeks he sat on the bench. Didn’t count.' },
          { key: 'share', label: 'Used %', num: true, value: (r) => r.share, render: (r) => (r.share == null ? '—' : <span className="pbar"><i style={{ width: `${r.share * 100}%` }} /><b>{Math.round(r.share * 100)}%</b></span>), info: 'Counted points divided by all points he scored for this manager. 100% means every point he scored was in the lineup.' },
          { key: 'benchedOut', label: 'Sat out', num: true, value: (r) => r.benchedOut, hideMobile: true, info: 'Weeks on the bench with zero points: usually injured, inactive or on bye. Sleeper doesn’t keep past injury tags, so this is worked out from the result.' },
          { key: 'startedZero', label: 'Started, 0', num: true, value: (r) => r.startedZero, hideMobile: true, info: 'Weeks he was started and scored zero or nothing: a dead lineup spot, often a late scratch.' },
          { key: 'benchScoredWeeks', label: 'Bench wks', num: true, value: (r) => r.benchScoredWeeks, hideMobile: true, info: 'Weeks he sat on the bench and still scored.' },
          { key: 'should', label: 'Should start', num: true, value: (r) => r.shouldStart, render: (r) => (r.shouldStart ? <span>{r.shouldStart}<span className="muted" style={{ fontSize: 11, display: 'block' }}>−{r.missed.toFixed(1)}</span></span> : '0'), info: 'Bench weeks where he outscored the lowest-scoring starter in a slot he could have filled, and the points that would have added.' },
          { key: 'avg', label: 'Avg start', num: true, value: (r) => (r.started ? r.counted / r.started : null), render: (r) => (r.started ? (r.counted / r.started).toFixed(1) : '—'), hideMobile: true, info: 'Average points in weeks he started.' },
        ]} />
      )}
      <p className="muted" style={{ fontSize: 12.5 }}>Covers 2022 onward from Sleeper’s weekly lineups, playoffs included. Players on injured reserve aren’t in Sleeper’s weekly lineup data, so IR weeks don’t show up here at all. A negative-scoring week counts as scored.</p>
    </>
  );
}

/** Per manager: points left on the bench, start/sit misses, dead spots. */
function ManagerWaste({ rows }: { rows: Row[] }) {
  const m = new Map<string, { person: string; bench: number; missed: number; should: number; dead: number; counted: number }>();
  for (const r of rows) for (const p of r.people) {
    const x = m.get(p) ?? { person: p, bench: 0, missed: 0, should: 0, dead: 0, counted: 0 };
    x.bench += r.bench; x.missed += r.missed; x.should += r.shouldStart; x.dead += r.startedZero; x.counted += r.counted; m.set(p, x);
  }
  const list = [...m.values()];
  if (!list.length) return null;
  return (
    <section style={{ marginBottom: 14 }}>
      <div className="sechead"><h2>By manager</h2><span className="eyebrow">Follows the filters above</span></div>
      <DataTable rows={list} rowKey={(x) => x.person} initial={{ key: 'missed', dir: 'desc' }} cols={[
        { key: 'p', label: 'Manager', value: (x) => x.person, render: (x) => <People ids={[x.person as never]} badge /> },
        { key: 'counted', label: 'Counted', num: true, value: (x) => x.counted, render: (x) => x.counted.toFixed(0), info: 'Points that went on the scoreboard.' },
        { key: 'bench', label: 'Bench pts', num: true, value: (x) => x.bench, render: (x) => x.bench.toFixed(0), info: 'Every point scored on the bench. Some of that is unavoidable depth.' },
        { key: 'should', label: 'Wrong calls', num: true, value: (x) => x.should, info: 'Times a benched player outscored a starter he could have replaced.' },
        { key: 'missed', label: 'Pts missed', num: true, value: (x) => x.missed, render: (x) => <b>{x.missed.toFixed(1)}</b>, info: 'Points those wrong calls cost. This is the fair measure of lineup decisions.' },
        { key: 'dead', label: 'Dead spots', num: true, value: (x) => x.dead, hideMobile: true, info: 'Starts that scored zero: late scratches and forgotten byes.' },
      ]} />
    </section>
  );
}

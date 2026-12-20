import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { playerName } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus } from '../components/ui';
import { HORIZON, VPOS, type PVal } from '../lib/values';

const PAGE = 50;

/** Every NFL player the model values, GLDL-rostered or not, with paging and plain-language method notes. */
export default function ValuesPage() {
  const { cur, players, vals, states, loading, statsMissing } = useValues();
  const [sp, setSp] = useSearchParams();
  const pos = sp.get('pos') ?? 'ALL', who = sp.get('who') ?? 'all', rookies = sp.get('rookies') === '1', basis = sp.get('by') ?? 'dynasty';
  const page = Math.max(1, Number(sp.get('page') ?? 1));
  const [q, setQ] = useState('');
  const set = (k: string, v: string, def: string) => { const n = new URLSearchParams(sp); if (v === def) n.delete(k); else n.set(k, v); if (k !== 'page') n.delete('page'); setSp(n, { replace: true }); };
  const owner = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of cur?.rosters ?? []) for (const id of new Set([...(r.players ?? []), ...(r.reserve ?? [])])) m.set(id, r.roster_id);
    return m;
  }, [cur]);
  const rows = useMemo(() => {
    if (!vals || !players.data) return [] as PVal[];
    const ql = q.trim().toLowerCase();
    const key = (v: PVal) => (basis === 'now' ? v.now : v.value);
    return [...vals.values()].filter((v) => (v.value > 0 || owner.has(v.pid)) && (pos === 'ALL' || v.pos === pos) && (!rookies || v.rookie)
      && (who === 'all' || (who === 'rostered' ? owner.has(v.pid) : !owner.has(v.pid)))
      && (!ql || playerName(players.data, v.pid).toLowerCase().includes(ql)))
      .sort((a, b) => key(b) - key(a));
  }, [vals, players.data, owner, pos, who, rookies, basis, q]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const pg = Math.min(page, pages);
  const shown = rows.slice((pg - 1) * PAGE, pg * PAGE).map((v, i) => ({ v, rank: (pg - 1) * PAGE + i + 1 }));
  const top = rows[0] ? (basis === 'now' ? rows[0].now : rows[0].value) : 1;
  const team = (rid?: number) => cur?.teams.find((t) => t.rosterId === rid);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/players">Players</Link> / Values</div><h1>Dynasty values</h1></div><DataStatus states={states} /></div>
      <div className="chips" style={{ alignItems: 'center' }}>
        <input type="search" placeholder="Search players" aria-label="Search players" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 160px' }} />
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value, 'ALL')}>{['ALL', ...VPOS].map((p) => <option key={p} value={p}>{p === 'ALL' ? 'All positions' : p}</option>)}</select>
        <select aria-label="Whose players" value={who} onChange={(e) => set('who', e.target.value, 'all')}><option value="all">Everyone</option><option value="rostered">On GLDL rosters</option><option value="fa">Free agents</option></select>
        <select aria-label="Value type" value={basis} onChange={(e) => set('by', e.target.value, 'dynasty')}><option value="dynasty">Dynasty value</option><option value="now">Win-now value</option></select>
        <label className="chip" style={{ gap: 6 }}><input type="checkbox" checked={rookies} onChange={(e) => set('rookies', e.target.checked ? '1' : '0', '0')} /> Rookies only</label>
      </div>
      {loading && !vals ? <Skeleton rows={10} /> : !vals ? <div className="card empty">{statsMissing ? 'Values need Sleeper’s season stats, which didn’t load. Try refreshing.' : 'Loading…'}</div> : (
        <>
          <div className="status" style={{ margin: '8px 0' }}>{rows.length} players · page {pg} of {pages}</div>
          <DataTable rows={shown} rowKey={(x) => x.v.pid} cols={[
            { key: 'rk', label: '#', value: (x) => x.rank, render: (x) => <span className="rk">{x.rank}</span> },
            { key: 'name', label: 'Player', value: (x) => playerName(players.data, x.v.pid), render: (x) => <span><span className={`pos ${x.v.pos}`}>{x.v.pos}</span> <Link to={`/explore/player/${x.v.pid}`}>{playerName(players.data, x.v.pid)}</Link>{x.v.rookie && <span className="tag rookie">ROOKIE</span>} <span className="muted" style={{ fontSize: 12 }}>{x.v.team ?? 'FA'}</span></span> },
            { key: 'owner', label: 'GLDL team', value: (x) => team(owner.get(x.v.pid))?.teamName ?? '', render: (x) => { const t = team(owner.get(x.v.pid)); return t ? <Link to={`/team/${cur!.season}/${t.rosterId}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={t.people} size="sm" /><span className="hide-m">{teamPeopleLabel(t.people)}</span></Link> : <span className="muted">Available</span>; } },
            { key: 'age', label: 'Age', num: true, value: (x) => x.v.age ?? null, render: (x) => x.v.age ?? '—' },
            { key: 'ppg', label: 'PPG', num: true, value: (x) => x.v.ppg, render: (x) => (x.v.games ? x.v.ppg.toFixed(1) : '—'), hideMobile: true },
            { key: 'now', label: 'Win-now', num: true, value: (x) => x.v.now, render: (x) => (x.v.basis === 'production' ? Math.round(x.v.now) : '—'), info: 'Points above replacement over a full season, no age adjustment.' },
            { key: 'value', label: 'Dynasty', num: true, value: (x) => x.v.value, render: (x) => { const v = basis === 'now' ? x.v.now : x.v.value; return <span className="pbar"><i style={{ width: `${Math.min(100, (v / (top || 1)) * 100)}%` }} /><b>{Math.round(x.v.value)}</b></span>; }, info: 'Win-now value over a three-season horizon, adjusted for age.' },
            { key: 'basis', label: 'Basis', value: (x) => x.v.basis, render: (x) => <span className="muted" style={{ fontSize: 12 }}>{x.v.basis === 'production' ? `${x.v.games} games` : x.v.basis === 'rank' ? 'Sleeper rank' : 'no data'}</span>, hideMobile: true },
          ]} />
          <div className="chips" style={{ justifyContent: 'center', marginTop: 10 }}>
            <button className="chip" disabled={pg <= 1} onClick={() => set('page', String(pg - 1), '1')}>‹ Previous</button>
            <span className="mono" style={{ alignSelf: 'center' }}>{pg} / {pages}</span>
            <button className="chip" disabled={pg >= pages} onClick={() => set('page', String(pg + 1), '1')}>Next ›</button>
          </div>
        </>
      )}
      <section className="card pad prose" style={{ marginTop: 14, fontSize: 13.5 }}>
        <h3>How these values work</h3>
        <ol>
          <li><b>Production:</b> points per game in GLDL’s scoring from Sleeper’s stat lines. This season counts more as games pile up; last season fills in.</li>
          <li><b>Replacement level:</b> GLDL’s lineup slots (with flex and superflex) set how many players start at each position. Value only counts points above the next player past that line.</li>
          <li><b>Win-now:</b> points above replacement over 17 games.</li>
          <li><b>Dynasty:</b> win-now looked at over this season and the next two (weights {HORIZON.join(', ')}) at the age the player will be each year.</li>
          <li><b>Rookies and unproven players</b> (under four games) are placed by Sleeper’s player rank against established players, minus 15%. They show “Sleeper rank” as their basis and a ROOKIE tag in their first NFL season.</li>
        </ol>
        <p className="muted">An estimate for comparing players, not an official ranking. It can’t see contracts, coaching changes or injuries that haven’t hit the stat sheet.</p>
      </section>
    </>
  );
}

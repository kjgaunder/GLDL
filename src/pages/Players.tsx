import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useValues } from './valueData';
import { playerName } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus } from '../components/ui';
import { ValueNote } from './Rosters';
import { VPOS } from '../lib/values';

export default function PlayersHub() {
  const { cur, players, vals, states, loading } = useValues();
  const [q, setQ] = useState('');
  const [pos, setPos] = useState('ALL');
  const owner = useMemo(() => {
    const m = new Map<string, { rid: number; label: string; people: string[]; ir: boolean; taxi: boolean }>();
    for (const r of cur?.rosters ?? []) {
      const t = cur!.teams.find((x) => x.rosterId === r.roster_id);
      for (const id of [...(r.players ?? []), ...(r.reserve ?? [])]) m.set(id, { rid: r.roster_id, label: t?.teamName ?? '', people: t?.people ?? [], ir: (r.reserve ?? []).includes(id), taxi: (r.taxi ?? []).includes(id) });
    }
    return m;
  }, [cur]);
  const hits = useMemo(() => {
    if (!players.data || q.trim().length < 2) return [];
    const s = q.trim().toLowerCase();
    return Object.entries(players.data).filter(([, p]) => (p.full_name ?? `${p.first_name} ${p.last_name}`).toLowerCase().includes(s) && (p.active !== false || owner.has(p.player_id))).sort((a, b) => Number(owner.has(b[0])) - Number(owner.has(a[0])) || (a[1].search_rank ?? 9999) - (b[1].search_rank ?? 9999)).slice(0, 12);
  }, [q, players.data, owner]);
  const top = useMemo(() => (vals ? [...owner.keys()].map((id) => vals.get(id)).filter((v): v is NonNullable<typeof v> => !!v && (pos === 'ALL' || v.pos === pos)).sort((a, b) => b.value - a.value).slice(0, 60) : []), [vals, owner, pos]);

  const tiles: [string, string, string][] = [
    ['/players/values', 'Dynasty values', 'Every player ranked, with rookies and win-now'],
    ['/free-agents', 'Free agents', 'Who’s available, with points and projections'],
    ['/explore/usage', 'Started vs. Bench Points', 'Started vs benched, sat out, should have started'],
    ['/rosters', 'Team strength', 'Every team compared by position'],
    ['/rosters?tab=side', 'Rosters side by side', 'All ten rosters, one position at a time'],
    ['/rosters?tab=ir', 'IR, taxi & limits', 'Who’s stashed and who qualifies'],
    ['/trade-lab', 'Trade lab', 'Values, fair-trade builder, suggestions'],
    ['/news', 'News', 'Injuries and headlines for GLDL players'],
  ];
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{cur?.season ?? ''} · Every NFL player</div><h1>Players</h1></div><DataStatus states={states} /></div>
      <div className="card pad">
        <input type="search" placeholder="Find any player…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a player" style={{ width: '100%', fontSize: 16 }} />
        {hits.length > 0 && <div style={{ marginTop: 6 }}>{hits.map(([id, p]) => { const o = owner.get(id); return (
          <Link key={id} to={`/explore/player/${id}`} className="sbs-p">
            <span><span className={`pos ${p.position}`}>{p.position}</span> {playerName(players.data, id)} <span className="muted" style={{ fontSize: 12 }}>{p.team ?? 'FA'}</span></span>
            <span className="muted" style={{ fontSize: 12.5 }}>{o ? <span className="who"><TeamBadge people={o.people} size="sm" />{o.label}</span> : 'Available'}</span>
          </Link>); })}</div>}
      </div>
      <div className="tiles">
        {tiles.map(([to, t, d], i) => <Link key={to} to={to} className="tile rise" style={{ ['--i' as string]: i }}><b>{t}</b><span>{d}</span></Link>)}
      </div>
      <section>
        <div className="sechead"><h2>Most valuable on GLDL rosters</h2><Link to="/players/values" className="eyebrow">All players, with paging ›</Link></div>
        <div className="chips" role="tablist" aria-label="Position" style={{ marginBottom: 8 }}>{['ALL', ...VPOS].map((p) => <button key={p} role="tab" aria-selected={pos === p} className={`chip ${pos === p ? 'on' : ''}`} onClick={() => setPos(p)}>{p}</button>)}</div>
        {loading && !vals ? <Skeleton rows={8} /> : !vals ? <div className="card empty">Values need Sleeper’s season stats, which didn’t load.</div> : (
          <DataTable rows={top} rowKey={(v) => v.pid} initial={{ key: 'value', dir: 'desc' }} cols={[
            { key: 'rk', label: '#', render: (_v, i) => <span className="rk">{i + 1}</span> },
            { key: 'name', label: 'Player', value: (v) => playerName(players.data, v.pid), render: (v) => <span><span className={`pos ${v.pos}`}>{v.pos}</span> <Link to={`/explore/player/${v.pid}`}>{playerName(players.data, v.pid)}</Link>{v.rookie && <span className="tag rookie">ROOKIE</span>}</span> },
            { key: 'owner', label: 'Team', value: (v) => owner.get(v.pid)?.label, render: (v) => { const o = owner.get(v.pid)!; return <Link to={`/team/${cur!.season}/${o.rid}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={o.people} size="sm" /><span className="hide-m">{teamPeopleLabel(o.people)}</span></Link>; } },
            { key: 'age', label: 'Age', num: true, value: (v) => v.age ?? null, render: (v) => v.age ?? '—' },
            { key: 'ppg', label: 'PPG', num: true, value: (v) => v.ppg, render: (v) => (v.games ? v.ppg.toFixed(1) : '—'), info: 'Points per game in GLDL scoring, this season blended with last.' },
            { key: 'par', label: '+Repl', num: true, value: (v) => v.par, render: (v) => (v.basis === 'production' ? `${v.par >= 0 ? '+' : ''}${v.par.toFixed(1)}` : '—'), hideMobile: true, info: 'Points per game above a replacement-level starter at his position in a GLDL-sized league.' },
            { key: 'value', label: 'Value', num: true, value: (v) => v.value, render: (v) => <span className="pbar"><i style={{ width: `${Math.min(100, v.value / (top[0]?.value || 1) * 100)}%` }} /><b>{Math.round(v.value)}</b></span>, info: 'Season points above replacement, adjusted for age. An estimate for comparing players, not a promise.' },
            { key: 'basis', label: 'Basis', value: (v) => v.basis, render: (v) => <span className="muted" style={{ fontSize: 12 }}>{v.basis === 'production' ? `${v.games} games` : 'Sleeper rank'}</span>, hideMobile: true },
          ]} />
        )}
        <ValueNote />
      </section>
    </>
  );
}

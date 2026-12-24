import { PlayerCell } from '../components/nav';
import { MineTag, PlayersForYou, useMarks } from '../components/PlayersForYou';
import { int, plural, num } from '../lib/format';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useValues } from './valueData';
import { playerName } from '../lib/allData';
import { shortTeam, teamPeopleLabel } from '../lib/model';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus } from '../components/ui';
import { ValueNote } from './Rosters';
import { VPOS } from '../lib/values';
import { findRookies, ProspectStrip } from './Rookies';
import { prospectHref } from './Prospect';

export default function PlayersHub() {
  const { cur, players, vals, states, loading } = useValues();
  const [q, setQ] = useState('');
  const [pos, setPos] = useState('ALL'), mark = useMarks();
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
  const top = useMemo(() => (vals ? [...owner.keys()].map((id) => vals.get(id)).filter((v): v is NonNullable<typeof v> => !!v && (pos === 'ALL' || v.pos === pos)).sort((a, b) => b.value - a.value).slice(0, 10) : []), [vals, owner, pos]);

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{cur?.season ?? ''} · Every NFL player</div><h1>Players</h1></div><DataStatus states={states} /></div>
      <div className="card pad">
        <input type="search" placeholder="Find any player…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a player" style={{ width: '100%', fontSize: 16 }} />
        {hits.length > 0 && <div style={{ marginTop: 6 }}>{hits.map(([id, p]) => { const o = owner.get(id); return (
          <Link key={id} to={`/explore/player/${id}`} className="sbs-p">
            <span><span className={`pos ${p.position}`}>{p.position}</span> {playerName(players.data, id)} <span className="muted" style={{ fontSize: 12 }}>{p.team ?? 'FA'}</span> <MineTag m={mark(id)} /></span>
            <span className="muted" style={{ fontSize: 12.5 }}>{o ? <span className="who"><TeamBadge people={o.people} size="sm" />{o.label}</span> : 'Available'}</span>
          </Link>); })}</div>}
        {q.trim().length >= 2 && findRookies(q).slice(0, 5).map((p) => <Link key={p.name} to={prospectHref(p.name)} className="sbs-p"><span><span className={`pos ${p.pos}`}>{p.pos}</span> {p.name} <span className="muted" style={{ fontSize: 12 }}>{p.school}</span></span><span className="muted" style={{ fontSize: 12.5 }}>2027 rookie</span></Link>)}
      </div>
      <PlayersForYou />
      <section>
        <div className="sechead"><h2>Top 10 on GLDL rosters</h2><Link to="/players/values" className="eyebrow">Full rankings ›</Link></div>
        <div className="chips" role="tablist" aria-label="Position" style={{ marginBottom: 8 }}>{['ALL', ...VPOS].map((p) => <button key={p} role="tab" aria-selected={pos === p} className={`chip ${pos === p ? 'on' : ''}`} onClick={() => setPos(p)}>{p}</button>)}</div>
        {loading && !vals ? <Skeleton rows={8} /> : !vals ? <div className="card empty">Values need Sleeper’s season stats, which didn’t load.</div> : (
          <DataTable rows={top} rowKey={(v) => v.pid} initial={{ key: 'value', dir: 'desc' }} cols={[
            { key: 'rk', label: '#', render: (_v, i) => <span className="rk">{i + 1}</span> },
            { key: 'name', label: 'Player', value: (v) => playerName(players.data, v.pid), render: (v) => <PlayerCell pid={v.pid} name={playerName(players.data, v.pid)} pos={v.pos} line={[v.team ?? 'no NFL team', owner.get(v.pid) ? shortTeam(owner.get(v.pid)!.people) : '', v.rookie ? 'rookie' : ''].filter(Boolean).join(', ')} tag={<MineTag m={mark(v.pid)} />} /> },
            { key: 'owner', label: 'Team', value: (v) => owner.get(v.pid)?.label, render: (v) => { const o = owner.get(v.pid)!; return <Link to={`/team/${cur!.season}/${o.rid}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={o.people} size="sm" /><span className="hide-m">{teamPeopleLabel(o.people)}</span></Link>; }, hideMobile: true },
            { key: 'age', label: 'Age', num: true, value: (v) => v.age ?? null, render: (v) => v.age ?? '—', hideMobile: true },
            { key: 'ppg', label: 'PPG', num: true, value: (v) => v.ppg, render: (v) => (v.games ? num(v.ppg) : '—'), info: 'Points per game in GLDL scoring, this season blended with last.' },
            { key: 'par', label: '+Repl', num: true, value: (v) => v.par, render: (v) => (v.basis === 'production' ? `${v.par >= 0 ? '+' : ''}${num(v.par)}` : '—'), hideMobile: true, info: 'Points per game above a replacement-level starter at his position in a GLDL-sized league.' },
            { key: 'value', label: 'Value', num: true, value: (v) => v.value, render: (v) => <span className="pbar"><i style={{ width: `${Math.min(100, v.value / (top[0]?.value || 1) * 100)}%` }} /><b>{int(v.value)}</b></span>, info: 'Season points above replacement, adjusted for age. An estimate for comparing players, not a promise.' },
            { key: 'basis', label: 'Based on', value: (v) => v.basis, render: (v) => <span className="muted" style={{ fontSize: 12 }}>{v.basis === 'production' ? `${plural(v.games, 'game')} played` : 'Sleeper’s rank (too few games)'}</span>, hideMobile: true, info: 'What this player’s value comes from: his GLDL points in the games he has played, or, for rookies and players with too few games, Sleeper’s player ranking instead.' },
          ]} />
        )}
        <ValueNote />
      </section>
      {q.trim().length < 2 && <ProspectStrip max={3} />}
    </>
  );
}

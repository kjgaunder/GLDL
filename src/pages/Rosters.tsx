import { dp } from '../lib/format';
import { MarketNote } from './ValuesPage';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { optimalLineup } from '../lib/analytics';
import { useValues } from './valueData';
import { demand, VPOS, type PVal, type VPos } from '../lib/values';
import { playerName } from '../lib/allData';
import { teamPeopleLabel, type SeasonData, type Team } from '../lib/model';
import { DataTable, Skeleton, TeamBadge, Fold } from '../components/kit';
import { DataStatus, RuleLinks } from '../components/ui';
import type { SPlayer } from '../lib/sleeper';
import { auditRoster, crossRosterDuplicates, D1, IR_OK, type PosCount } from '../lib/rosterAudit';


export interface Strength { team: Team; pos: Record<VPos, { start: number; depth: number; n: number }>; starters: number; depth: number; total: number; age: number | null; rank: Record<VPos, number>; winNow: number; longTerm: number; winNowRank: number; longTermRank: number; startersRank: number; depthRank: number }

export function teamStrength(cur: SeasonData, vals: Map<string, PVal>): Strength[] {
  const dem = demand(cur.league.roster_positions, cur.teams.length);
  const per = Object.fromEntries(VPOS.map((p) => [p, Math.max(1, Math.round(dem[p] / cur.teams.length))])) as Record<VPos, number>;
  const rows = cur.teams.map((t) => {
    const r = cur.rosters.find((x) => x.roster_id === t.rosterId);
    const ids = [...new Set(r?.players ?? [])];
    const pos = Object.fromEntries(VPOS.map((p) => [p, { start: 0, depth: 0, n: 0 }])) as Strength['pos'];
    const ages: number[] = [];
    for (const p of VPOS) {
      // kickers and defenses have almost no trade value, so they're rated on this-season value instead
      const val = (v: PVal) => (p === 'K' || p === 'DEF' ? v.now : v.value);
      const list = ids.map((id) => vals.get(id)).filter((v): v is PVal => !!v && v.pos === p).sort((a, b) => val(b) - val(a));
      list.forEach((v, i) => { if (i < per[p]) pos[p].start += val(v); else pos[p].depth += val(v); });
      pos[p].n = list.length;
      list.slice(0, per[p]).forEach((v) => v.age && ages.push(v.age));
    }
    const starters = VPOS.reduce((s, p) => s + pos[p].start, 0), depth = VPOS.reduce((s, p) => s + pos[p].depth, 0);
    // Win now: the best legal lineup by this-season value, from players who can start (not IR, not taxi).
    const taxi = new Set(r?.taxi ?? []), ir = new Set(r?.reserve ?? []);
    const lp = (ids2: string[], f: (v: PVal) => number) => ids2.map((id) => vals.get(id)).filter((v): v is PVal => !!v).map((v) => ({ id: v.pid, positions: [v.pos as string], points: f(v) }));
    const active = ids.filter((id) => !taxi.has(id) && !ir.has(id));
    const winNow = optimalLineup(lp(active, (v) => v.now), cur.league.roster_positions).total;
    // Long term: everyone on the roster, IR and taxi included. The best dynasty lineup counts fully, the rest half.
    const everyone = [...new Set([...ids, ...(r?.reserve ?? []), ...(r?.taxi ?? [])])];
    const all = lp(everyone, (v) => v.dyn);
    const best = optimalLineup(all, cur.league.roster_positions);
    const used = new Set(best.lineup.map((x) => x.id).filter(Boolean) as string[]);
    const longTerm = best.total + all.filter((x) => !used.has(x.id)).reduce((s2, x) => s2 + x.points * 0.5, 0);
    return { team: t, pos, starters, depth, total: starters + depth, age: ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : null, rank: {} as Record<VPos, number>, winNow, longTerm, winNowRank: 0, longTermRank: 0, startersRank: 0, depthRank: 0 };
  });
  for (const p of VPOS) [...rows].sort((a, b) => b.pos[p].start - a.pos[p].start).forEach((r, i) => { r.rank[p] = i + 1; });
  [...rows].sort((a, b) => b.winNow - a.winNow).forEach((r, i) => { r.winNowRank = i + 1; });
  [...rows].sort((a, b) => b.longTerm - a.longTerm).forEach((r, i) => { r.longTermRank = i + 1; });
  [...rows].sort((a, b) => b.starters - a.starters).forEach((r, i) => { r.startersRank = i + 1; });
  [...rows].sort((a, b) => b.depth - a.depth).forEach((r, i) => { r.depthRank = i + 1; });
  return rows;
}

const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const heat = (rank: number, n: number) => `hsl(${Math.round(140 - (rank - 1) / Math.max(1, n - 1) * 140)} 55% 45% / .18)`;

export default function Rosters() {
  const { cur, players, vals, states, loading, statsMissing } = useValues();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'strength';
  const setTab = (t: string) => setSp((prev) => { const n = new URLSearchParams(prev); n.set('tab', t); return n; }, { replace: true });
  const str = useMemo(() => (cur && vals ? teamStrength(cur, vals) : []), [cur, vals]);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Rosters</div><h1>Rosters & team strength</h1></div><DataStatus states={states} /></div>
      <div className="chips" role="tablist">
        {[['strength', 'Team strength'], ['compare', 'Compare teams'], ['side', 'Side by side'], ['ir', 'IR, taxi & limits']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div style={{ height: 10 }} />
      {statsMissing && <div className="notice">Sleeper’s season stats didn’t load, so values are unavailable. Rosters and IR still work.</div>}
      {!cur || !players.data ? <Skeleton rows={8} /> : tab === 'strength' ? (loading && !vals ? <Skeleton rows={8} /> : <StrengthTable str={str} />)
        : tab === 'compare' ? (vals ? <CompareTeams str={str} cur={cur} players={players.data} vals={vals} /> : <Skeleton rows={6} />)
        : tab === 'side' ? <SideBySide cur={cur} players={players.data} vals={vals} /> : <IrTaxi cur={cur} players={players.data} />}
    </>
  );
}

function StrengthTable({ str }: { str: Strength[] }) {
  const n = str.length;
  const cell = (r: Strength, p: VPos) => <span className="heat" style={{ background: heat(r.rank[p], n) }}>{Math.round(r.pos[p].start)}<small>{ord(r.rank[p])}</small></span>;
  return (
    <>
      <DataTable rows={str} rowKey={(r) => r.team.key} initial={{ key: 'winNow', dir: 'desc' }} cols={[
        { key: 'mgr', label: 'Team', value: (r) => r.team.teamName, render: (r) => <Link to={`/team/${r.team.season}/${r.team.rosterId}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={r.team.people} size="sm" /><span><b>{r.team.teamName}</b><span className="sub" style={{ display: 'block' }}>{teamPeopleLabel(r.team.people)}</span></span></Link> },
        ...(['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] as VPos[]).map((p) => ({ key: p, label: p === 'DEF' ? 'DEF' : p, num: true, value: (r: Strength) => r.pos[p].start, render: (r: Strength) => cell(r, p), info: p === 'K' || p === 'DEF' ? `This-season value of the team’s starting ${p === 'K' ? 'kicker' : 'defense'}. Rank among the ${n} teams underneath.` : `Value of the team’s starting ${p}s (as many as GLDL lineups start on average). Rank underneath.` })),
        { key: 'starters', label: 'Starters', num: true, value: (r) => r.starters, render: (r) => <span className="heat" style={{ background: heat(r.startersRank, n) }}>{Math.round(r.starters)}<small>{ord(r.startersRank)}</small></span>, info: 'Combined value of every position’s starters.' },
        { key: 'depth', label: 'Backups', num: true, value: (r) => r.depth, render: (r) => <span className="heat" style={{ background: heat(r.depthRank, n) }}>{Math.round(r.depth)}<small>{ord(r.depthRank)}</small></span>, info: 'Combined value of everyone behind the starters: injury cover and trade chips.' },
        { key: 'winNow', label: 'Win now', num: true, value: (r) => r.winNow, render: (r) => <span><b>{Math.round(r.winNow)}</b><small className="muted"> {ord(r.winNowRank)}</small></span>, info: 'This season: the best legal lineup (flex and superflex included) by this-season value, from players who can start. IR and taxi players don’t count.' },
        { key: 'longTerm', label: 'Long term', num: true, value: (r) => r.longTerm, render: (r) => <span><b>{Math.round(r.longTerm)}</b><small className="muted"> {ord(r.longTermRank)}</small></span>, info: 'Long-term value of the whole roster, IR and taxi included: the best lineup counts fully, everyone else half.' },
        { key: 'age', label: 'Avg age', num: true, value: (r) => r.age, render: (r) => (r.age ? r.age.toFixed(dp()) : '—'), hideMobile: true, info: 'Average age of the would-be starters. Younger means the value lasts longer.' },
      ]} />
      <ValueNote />
    </>
  );
}

/** Two to four teams next to each other: win-now, long-term and each position's starters. */
function CompareTeams({ str, cur, players, vals }: { str: Strength[]; cur: SeasonData; players: Record<string, SPlayer>; vals: Map<string, PVal> }) {
  const [sp, setSp] = useSearchParams();
  const picked = (sp.get('teams') ?? '').split(',').map(Number).filter((x) => cur.teams.some((t) => t.rosterId === x));
  const sel = picked.length >= 2 ? picked : [...str].sort((a, b) => b.winNow - a.winNow).slice(0, 2).map((r) => r.team.rosterId);
  const toggle = (rid: number) => {
    const cur2 = sel.includes(rid) ? sel.filter((x) => x !== rid) : sel.length >= 4 ? sel : [...sel, rid];
    if (cur2.length < 2) return;
    const n = new URLSearchParams(sp); n.set('teams', cur2.join(',')); setSp(n, { replace: true });
  };
  const rows = sel.map((rid) => str.find((r) => r.team.rosterId === rid)!).filter(Boolean);
  const maxW = Math.max(1, ...rows.map((r) => r.winNow)), maxL = Math.max(1, ...rows.map((r) => r.longTerm));
  const topAt = (rid: number, p: VPos) => {
    const r = cur.rosters.find((x) => x.roster_id === rid);
    return [...new Set(r?.players ?? [])].map((id) => vals.get(id)).filter((v): v is PVal => !!v && v.pos === p).sort((a, b) => b.value - a.value).slice(0, p === 'QB' ? 2 : p === 'TE' || p === 'K' || p === 'DEF' ? 1 : 3);
  };
  return (
    <>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Pick two to four teams.</p>
      <div className="chips">{cur.teams.map((t) => <button key={t.rosterId} className={`chip ${sel.includes(t.rosterId) ? 'on' : ''}`} aria-pressed={sel.includes(t.rosterId)} onClick={() => toggle(t.rosterId)}>{teamPeopleLabel(t.people)}</button>)}</div>
      <div className="cmp-grid" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(150px, 1fr))` }}>
        {rows.map((r) => (
          <div key={r.team.key} className="card pad">
            <div className="who"><TeamBadge people={r.team.people} size="sm" /><b>{teamPeopleLabel(r.team.people)}</b></div>
            <div className="muted" style={{ fontSize: 12 }}>{r.team.teamName}</div>
            <div className="eyebrow" style={{ marginTop: 8 }}>Win now · {ord(r.winNowRank)}</div>
            <div className="pbar"><i style={{ width: `${(r.winNow / maxW) * 100}%` }} /><b>{Math.round(r.winNow)}</b></div>
            <div className="eyebrow" style={{ marginTop: 6 }}>Long term · {ord(r.longTermRank)}</div>
            <div className="pbar"><i style={{ width: `${(r.longTerm / maxL) * 100}%` }} /><b>{Math.round(r.longTerm)}</b></div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Avg starter age {r.age ? r.age.toFixed(dp()) : '—'}</div>
            {VPOS.map((p) => (
              <div key={p} style={{ marginTop: 6 }}>
                <div className="eyebrow">{p} · {ord(r.rank[p])}</div>
                {topAt(r.team.rosterId, p).map((v) => <div key={v.pid} style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between', gap: 6 }}><Link to={`/explore/player/${v.pid}`}>{playerName(players, v.pid)}</Link><span className="mono">{Math.round(v.value)}</span></div>)}
              </div>
            ))}
          </div>
        ))}
      </div>
      <ValueNote />
    </>
  );
}

export function ValueNote() {
  const { market, marketLoading } = useValues();
  return <p className="muted" style={{ fontSize: 12.5 }}>Values: 0–10,000 scale from GLDL scoring{market ? ' blended with an outside dynasty market' : ''}. <MarketNote market={market} loading={marketLoading} /> <Link to="/players/values">How it works ›</Link></p>;
}

function SideBySide({ cur, players, vals }: { cur: SeasonData; players: Record<string, SPlayer>; vals?: Map<string, PVal> }) {
  const [pos, setPos] = useState<VPos>('QB');
  return (
    <>
      <div className="chips" role="tablist" aria-label="Position">{VPOS.map((p) => <button key={p} role="tab" aria-selected={pos === p} className={`chip ${pos === p ? 'on' : ''}`} onClick={() => setPos(p)}>{p}</button>)}</div>
      <div className="sbs">
        {cur.teams.map((t) => {
          const r = cur.rosters.find((x) => x.roster_id === t.rosterId);
          const ids = (r?.players ?? []).filter((id) => (players[id]?.fantasy_positions ?? [players[id]?.position]).includes(pos) || (pos === 'DEF' && /^[A-Z]{2,3}$/.test(id)));
          const list = ids.map((id) => ({ id, v: vals?.get(id) })).sort((a, b) => (b.v?.value ?? 0) - (a.v?.value ?? 0));
          return (
            <div key={t.key} className="card sbs-col">
              <Link to={`/team/${t.season}/${t.rosterId}`} className="who sbs-h"><TeamBadge people={t.people} size="sm" /><b>{t.teamName}</b></Link>
              {list.length ? list.map(({ id, v }) => (
                <Link key={id} to={`/explore/player/${id}`} className="sbs-p">
                  <span>{playerName(players, id)}{(r?.reserve ?? []).includes(id) && <span className="tag tent">IR slot</span>}{(r?.taxi ?? []).includes(id) && <span className="tag">taxi</span>}<span className="muted" style={{ display: 'block', fontSize: 11 }}>{players[id]?.team ?? 'FA'}{players[id]?.age ? ` · ${players[id].age}` : ''}{players[id]?.injury_status ? ` · injury: ${players[id].injury_status}` : ''}</span></span>
                  <span className="mono">{v ? Math.round(v.value) : '—'}</span>
                </Link>
              )) : <div className="muted" style={{ padding: 8, fontSize: 13 }}>None</div>}
            </div>
          );
        })}
      </div>
      <ValueNote />
    </>
  );
}

function IrTaxi({ cur, players }: { cur: SeasonData; players: Record<string, SPlayer> }) {
  const nm = (id: string) => playerName(players, id);
  const rows = cur.teams.map((t) => {
    const r = cur.rosters.find((x) => x.roster_id === t.rosterId)!;
    return { t, a: auditRoster(r, players, nm) };
  });
  const dupes = crossRosterDuplicates(cur.rosters);
  const issues = [...rows.flatMap((r) => r.a.issues.map((x) => `${r.t.teamName}: ${x}`)), ...dupes.map((d) => `${nm(d.id)} appears on ${d.rosters.length} rosters: ${d.rosters.map((rid) => cur.teams.find((t) => t.rosterId === rid)?.teamName ?? rid).join(', ')}.`)];
  const posCell = (c: PosCount, limit: number) => {
    const counted = c.active; // IR and taxi slots don't count against position limits
    return (
      <span title={c.ids.map((x) => `${nm(x.id)} (${x.spot === 'ir' ? 'IR' : x.spot})`).join(', ')}>
        <b className={counted > limit ? 'bad' : ''}>{counted}</b>
        {c.taxi ? <span className="muted" style={{ fontSize: 11.5 }}> +{c.taxi} taxi</span> : null}
        {c.ir ? <span className="muted" style={{ fontSize: 11.5, display: 'block' }}>+{c.ir} on IR</span> : null}
      </span>
    );
  };
  return (
    <>
      <div className={`notice ${issues.length ? '' : 'info'}`}>{issues.length ? <><b>Needs a look ({issues.length})</b><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{issues.map((x, i) => <li key={i}>{x}</li>)}</ul></> : 'Every roster is within the D1 limits, every IR player qualifies and no player is listed twice.'}</div>
      <Fold>Counts are plain player counts. <RuleLinks text="D1" /> limits: 27 active, 4 IR, and at most 5 QBs, 3 kickers and 3 defenses on the active roster. Players in IR and taxi slots don’t count against those limits, so they’re shown separately after the main number. Hover or tap a count to see the players. Sleeper also enforces its own limits and locks moves when a team is over.</Fold>
      <DataTable rows={rows} rowKey={(r) => r.t.key} cols={[
        { key: 'mgr', label: 'Team', value: (r) => r.t.teamName, render: (r) => <Link to={`/team/${r.t.season}/${r.t.rosterId}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={r.t.people} size="sm" /><b>{r.t.teamName}</b></Link> },
        { key: 'active', label: 'Active', num: true, value: (r) => r.a.active, render: (r) => <span className={r.a.active > D1.active ? 'bad' : ''}>{r.a.active}</span>, info: 'Players on the active roster, starters included (not IR or taxi). Limit 27.' },
        { key: 'ir', label: 'IR', value: (r) => r.a.ir.length, render: (r) => r.a.ir.length ? <span>{r.a.ir.map((id) => { const st = players[id]?.injury_status ?? null; return <span key={id} style={{ display: 'block' }}><Link to={`/explore/player/${id}`}>{nm(id)}</Link> <span className={`tag ${st && IR_OK.has(st) ? 'tent' : 'live'}`}>{st ?? 'healthy'}</span></span>; })}</span> : <span className="muted">empty · 4 open</span>, info: 'Players on injured reserve and their Sleeper designation. Out, IR, PUP, NA, DNR/Holdout and Doubtful qualify; Suspended doesn’t.' },
        { key: 'taxi', label: 'Taxi', value: (r) => r.a.taxi.length, render: (r) => r.a.taxi.length ? r.a.taxi.map((id) => <span key={id} style={{ display: 'block' }}><Link to={`/explore/player/${id}`}>{nm(id)}</Link></span>) : <span className="muted">—</span>, hideMobile: true },
        { key: 'qb', label: 'QBs', num: true, value: (r) => r.a.pos.QB.active, render: (r) => posCell(r.a.pos.QB, D1.QB), info: 'Quarterbacks on the active roster (limit 5). IR and taxi QBs don’t count and are listed underneath.' },
        { key: 'k', label: 'K', num: true, value: (r) => r.a.pos.K.active, render: (r) => posCell(r.a.pos.K, D1.K), hideMobile: true, info: 'Kickers on the active roster (limit 3). IR and taxi don’t count.' },
        { key: 'def', label: 'DEF', num: true, value: (r) => r.a.pos.DEF.active, render: (r) => posCell(r.a.pos.DEF, D1.DEF), hideMobile: true, info: 'Team defenses on the active roster (limit 3). IR and taxi don’t count.' },
      ]} />
    </>
  );
}

import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { demand, VPOS, type PVal, type VPos } from '../lib/values';
import { playerName } from '../lib/allData';
import { teamPeopleLabel, type SeasonData, type Team } from '../lib/model';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus, RuleLinks } from '../components/ui';
import type { SPlayer } from '../lib/sleeper';

const IR_OK = new Set(['Out', 'IR', 'PUP', 'NA', 'DNR', 'Holdout', 'Doubtful']);

export interface Strength { team: Team; pos: Record<VPos, { start: number; depth: number; n: number }>; starters: number; depth: number; total: number; age: number | null; rank: Record<VPos, number> }

export function teamStrength(cur: SeasonData, vals: Map<string, PVal>): Strength[] {
  const dem = demand(cur.league.roster_positions, cur.teams.length);
  const per = Object.fromEntries(VPOS.map((p) => [p, Math.max(1, Math.round(dem[p] / cur.teams.length))])) as Record<VPos, number>;
  const rows = cur.teams.map((t) => {
    const r = cur.rosters.find((x) => x.roster_id === t.rosterId);
    const ids = [...(r?.players ?? [])];
    const pos = Object.fromEntries(VPOS.map((p) => [p, { start: 0, depth: 0, n: 0 }])) as Strength['pos'];
    const ages: number[] = [];
    for (const p of VPOS) {
      const list = ids.map((id) => vals.get(id)).filter((v): v is PVal => !!v && v.pos === p).sort((a, b) => b.value - a.value);
      list.forEach((v, i) => { if (i < per[p]) pos[p].start += v.value; else pos[p].depth += v.value; });
      pos[p].n = list.length;
      list.slice(0, per[p]).forEach((v) => v.age && ages.push(v.age));
    }
    const starters = VPOS.reduce((s, p) => s + pos[p].start, 0), depth = VPOS.reduce((s, p) => s + pos[p].depth, 0);
    return { team: t, pos, starters, depth, total: starters + depth, age: ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : null, rank: {} as Record<VPos, number> };
  });
  for (const p of VPOS) [...rows].sort((a, b) => b.pos[p].start - a.pos[p].start).forEach((r, i) => { r.rank[p] = i + 1; });
  return rows;
}

const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const heat = (rank: number, n: number) => `hsl(${Math.round(140 - (rank - 1) / Math.max(1, n - 1) * 140)} 55% 45% / .18)`;

export default function Rosters() {
  const { cur, players, vals, states, loading, statsMissing } = useValues();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'strength';
  const setTab = (t: string) => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n, { replace: true }); };
  const str = useMemo(() => (cur && vals ? teamStrength(cur, vals) : []), [cur, vals]);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/players">Players</Link> / Rosters</div><h1>Rosters & team strength</h1></div><DataStatus states={states} /></div>
      <div className="chips" role="tablist">
        {[['strength', 'Team strength'], ['side', 'Side by side'], ['ir', 'IR, taxi & limits']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div style={{ height: 10 }} />
      {statsMissing && <div className="notice">Sleeper’s season stats didn’t load, so values are unavailable. Rosters and IR still work.</div>}
      {!cur || !players.data ? <Skeleton rows={8} /> : tab === 'strength' ? (loading && !vals ? <Skeleton rows={8} /> : <StrengthTable str={str} />)
        : tab === 'side' ? <SideBySide cur={cur} players={players.data} vals={vals} /> : <IrTaxi cur={cur} players={players.data} />}
    </>
  );
}

function StrengthTable({ str }: { str: Strength[] }) {
  const n = str.length;
  const cell = (r: Strength, p: VPos) => <span className="heat" style={{ background: heat(r.rank[p], n) }}>{Math.round(r.pos[p].start)}<small>{ord(r.rank[p])}</small></span>;
  return (
    <>
      <DataTable rows={str} rowKey={(r) => r.team.key} initial={{ key: 'starters', dir: 'desc' }} cols={[
        { key: 'mgr', label: 'Team', value: (r) => r.team.teamName, render: (r) => <Link to={`/team/${r.team.season}/${r.team.rosterId}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={r.team.people} size="sm" /><span><b>{r.team.teamName}</b><span className="sub" style={{ display: 'block' }}>{teamPeopleLabel(r.team.people)}</span></span></Link> },
        ...(['QB', 'RB', 'WR', 'TE'] as VPos[]).map((p) => ({ key: p, label: p, num: true, value: (r: Strength) => r.pos[p].start, render: (r: Strength) => cell(r, p), info: `Value of the team’s top ${p}s, as many as GLDL lineups start on average. Rank among the ${n} teams underneath.` })),
        { key: 'starters', label: 'Starters', num: true, value: (r) => r.starters, render: (r) => <b>{Math.round(r.starters)}</b>, info: 'Total value of the players who would start across every position.' },
        { key: 'depth', label: 'Depth', num: true, value: (r) => r.depth, render: (r) => Math.round(r.depth), hideMobile: true, info: 'Value of everyone past the starters: injury cover and trade chips.' },
        { key: 'age', label: 'Avg age', num: true, value: (r) => r.age, render: (r) => (r.age ? r.age.toFixed(1) : '—'), hideMobile: true, info: 'Average age of the would-be starters. Younger means the value lasts longer.' },
        { key: 'kd', label: 'K/DEF', num: true, value: (r) => r.pos.K.start + r.pos.DEF.start, render: (r) => Math.round(r.pos.K.start + r.pos.DEF.start), hideMobile: true },
      ]} />
      <ValueNote />
    </>
  );
}

export function ValueNote() {
  return <p className="muted" style={{ fontSize: 12.5 }}>Values are estimates: points above a replacement-level starter per game in GLDL scoring (this season blended with last), times 17 games, adjusted for age by position. Rookies and players with fewer than four games are placed by Sleeper’s rank. Picks are valued by what GLDL’s own past picks at that spot became. Not an official ranking. <Link to="/trade-lab?tab=how">How it works ›</Link></p>;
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
                  <span>{playerName(players, id)}{players[id]?.injury_status && <span className="tag tent">{players[id].injury_status}</span>}<span className="muted" style={{ display: 'block', fontSize: 11 }}>{players[id]?.team ?? 'FA'}{players[id]?.age ? ` · ${players[id].age}` : ''}{(r?.reserve ?? []).includes(id) ? ' · IR' : ''}{(r?.taxi ?? []).includes(id) ? ' · taxi' : ''}</span></span>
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
  const rows = cur.teams.map((t) => {
    const r = cur.rosters.find((x) => x.roster_id === t.rosterId);
    const act = r?.players?.filter((p) => !(r.reserve ?? []).includes(p) && !(r.taxi ?? []).includes(p)) ?? [];
    const all = [...(r?.players ?? []), ...(r?.reserve ?? [])];
    const count = (pos: string) => [...new Set(all)].filter((id) => (players[id]?.position ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '')) === pos).length;
    const ir = (r?.reserve ?? []).map((id) => ({ id, st: players[id]?.injury_status ?? null }));
    return { t, active: act.length, ir, taxi: r?.taxi ?? [], qb: count('QB'), k: count('K'), def: count('DEF') };
  });
  const issues = rows.flatMap((r) => [
    ...(r.active > 27 ? [`${r.t.teamName}: ${r.active} active players (limit 27).`] : []),
    ...(r.ir.length > 4 ? [`${r.t.teamName}: ${r.ir.length} on IR (limit 4).`] : []),
    ...r.ir.filter((x) => !x.st || !IR_OK.has(x.st)).map((x) => `${r.t.teamName}: ${playerName(players, x.id)} is on IR with ${x.st ? `a ${x.st} designation` : 'no injury designation'}, which doesn’t qualify.`),
    ...(r.qb > 5 ? [`${r.t.teamName}: ${r.qb} QBs (limit 5).`] : []), ...(r.k > 3 ? [`${r.t.teamName}: ${r.k} kickers (limit 3).`] : []), ...(r.def > 3 ? [`${r.t.teamName}: ${r.def} defenses (limit 3).`] : []),
  ]);
  return (
    <>
      <div className={`notice ${issues.length ? '' : 'info'}`}>{issues.length ? <><b>Needs a look ({issues.length})</b><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{issues.map((x, i) => <li key={i}>{x}</li>)}</ul></> : 'Every roster is within the D1 limits and every IR player qualifies.'} Limits from <RuleLinks text="D1" />. Sleeper also enforces these and locks moves when a team is over.</div>
      <DataTable rows={rows} rowKey={(r) => r.t.key} cols={[
        { key: 'mgr', label: 'Team', value: (r) => r.t.teamName, render: (r) => <Link to={`/team/${r.t.season}/${r.t.rosterId}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={r.t.people} size="sm" /><b>{r.t.teamName}</b></Link> },
        { key: 'active', label: 'Active', num: true, value: (r) => r.active, render: (r) => <span className={r.active > 27 ? 'bad' : ''}>{r.active}/27</span>, info: 'Active roster count, starters included. D1 limit is 27.' },
        { key: 'ir', label: 'IR', value: (r) => r.ir.length, render: (r) => r.ir.length ? <span>{r.ir.map((x) => <span key={x.id} style={{ display: 'block' }}><Link to={`/explore/player/${x.id}`}>{playerName(players, x.id)}</Link> <span className={`tag ${x.st && IR_OK.has(x.st) ? 'tent' : 'live'}`}>{x.st ?? 'healthy'}</span></span>)}</span> : <span className="muted">empty · 4 open</span>, info: 'Players on injured reserve and their Sleeper designation. Out, IR, PUP, NA, DNR/Holdout and Doubtful qualify; Suspended doesn’t.' },
        { key: 'taxi', label: 'Taxi', value: (r) => r.taxi.length, render: (r) => r.taxi.length ? r.taxi.map((id) => <span key={id} style={{ display: 'block' }}><Link to={`/explore/player/${id}`}>{playerName(players, id)}</Link></span>) : <span className="muted">—</span>, hideMobile: true },
        { key: 'qb', label: 'QB', num: true, value: (r) => r.qb, render: (r) => <span className={r.qb > 5 ? 'bad' : ''}>{r.qb}/5</span>, info: 'QBs including IR. Limit 5.' },
        { key: 'k', label: 'K', num: true, value: (r) => r.k, render: (r) => <span className={r.k > 3 ? 'bad' : ''}>{r.k}/3</span>, hideMobile: true },
        { key: 'def', label: 'DEF', num: true, value: (r) => r.def, render: (r) => <span className={r.def > 3 ? 'bad' : ''}>{r.def}/3</span>, hideMobile: true },
      ]} />
    </>
  );
}

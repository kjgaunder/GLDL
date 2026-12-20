import { TeamOutlook } from '../components/TeamOutlook';
import { dp } from '../lib/format';
import { Suspense, lazy, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { production, type MoveEvent, type WeekRoster } from '../lib/moves';
import { standings, teamPeopleLabel, type Game, type SeasonData, type Team } from '../lib/model';
import { DataTable, Num, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus, matchupLink } from '../components/ui';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import type { SPlayer } from '../lib/sleeper';
import { isFixtureMode } from '../lib/fixtures';
import { useValues } from './valueData';
import { teamStrength } from './Rosters';
import { PlayerRow, Related, usePageTab } from '../components/nav';

const KIND: Record<string, string> = { trade: 'Trade', waiver: 'Waiver claim', free_agent: 'Free agent', commissioner: 'Commissioner move', draft: 'Draft', admin_pick: 'Administrative change', supplemental: 'Supplemental draft (Feb 2026)' };

/** How a player came to this roster: latest add to it, or the 2021 startup roster as seen in 2022 Week 1. */
export function acquisition(pid: string, t: Team, events: MoveEvent[] | undefined, wr: WeekRoster[] | undefined, seasons: SeasonData[]) {
  const peopleOf = (season: string, rid: number) => seasons.find((s) => s.season === season)?.teams.find((x) => x.rosterId === rid)?.people ?? [];
  const mine = (season: string, rid: number | null) => rid != null && peopleOf(season, rid).some((p) => t.people.includes(p));
  const ev = [...(events ?? [])].reverse().find((e) => e.season <= t.season && e.legs.some((l) => l.asset === `player:${pid}` && mine(e.season, l.to)));
  if (ev) {
    if (ev.kind === 'import') return { label: 'Original roster', sub: '2021 startup · imported Jul 5, 2022', order: 202100 };
    if (ev.kind === 'supplemental') return { label: 'Supplemental draft', sub: 'Feb 2026 · held in person', order: 202600 };
    const d = ev.kind === 'draft' && ev.draft ? ` ${ev.draft.round}.${String(((ev.draft.pickNo - 1) % 10) + 1).padStart(2, '0')}` : '';
    return { label: `${KIND[ev.kind] ?? ev.kind}${d}`, sub: `${ev.season}${ev.kind === 'draft' ? '' : ` · Wk ${ev.leg}`}`, id: ev.kind === 'trade' ? ev.id : undefined, order: Number(ev.season) * 100 + ev.leg };
  }
  const first = wr?.filter((w) => w.season === '2022' && w.week === 1).find((w) => w.players.includes(pid) && mine('2022', w.roster));
  if (first) return { label: 'Original roster', sub: '2021 startup', order: 202100 };
  return { label: '—', sub: '', order: 0 };
}

const TeamSeasonReport = lazy(() => import('./AroundLeague').then((m) => ({ default: m.TeamSeasonReport })));

export default function TeamPage() {
  const { season = '', rid = '' } = useParams();
  const { current, games } = useLeague();
  const all = useAll();
  const players = usePlayers();
  const moves = useMoves(all.data);
  const isCur = current.data?.season === season;
  const sd = isCur ? current.data : all.data?.seasons.find((s) => s.season === season);
  const seasonGames: Game[] | undefined = isCur ? games.data?.games : all.data?.games.filter((g) => g.season === season);
  const t = sd?.teams.find((x) => String(x.rosterId) === rid);
  const [tab, tabBar] = usePageTab([{ key: 'overview', label: 'Overview' }, ...(isCur ? [{ key: 'outlook', label: 'Outlook & trades' }] : []), { key: 'roster', label: 'Roster' }, { key: 'schedule', label: 'Schedule' }, { key: 'compare', label: 'Compare' }]);
  if (!sd || !t) return <><div className="pagehead"><h1>Team</h1></div><DataStatus states={[current, all]} />{(current.loading || all.loading) ? <Skeleton rows={6} /> : <div className="card empty">That team isn’t in this season.</div>}</>;
  const roster = sd.rosters.find((r) => r.roster_id === t.rosterId);
  const reg = seasonGames?.filter((g) => g.type === 'regular') ?? [];
  const st = standings(sd.teams, reg);
  const rank = st.overall.findIndex((r) => r.team.key === t.key) + 1;
  const divRank = st.divs.find((d) => d.some((r) => r.team.key === t.key))?.findIndex((r) => r.team.key === t.key);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season}</div><h1>{t.teamName}</h1></div><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><a className="btn ghost" href="#season-report" onClick={(e) => { e.preventDefault(); document.getElementById('season-report')?.scrollIntoView({ behavior: 'smooth' }); }}>Season report</a><DataStatus states={[current, all]} /></div></div>
      <section className="hero rise">
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <TeamBadge people={t.people} size="lg" />
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow">{teamPeopleLabel(t.people)}{t.assumedOwner ? ' (assumed)' : ''}{t.division ? ` · Division ${t.division}` : ''}</div>
            <div className="mono" style={{ fontSize: 'clamp(28px,6vw,42px)', lineHeight: 1.1 }}>{t.wins}–{t.losses}{t.ties ? `–${t.ties}` : ''}</div>
          </div>
        </div>
        <div className="statstrip" style={{ marginTop: 14 }}>
          <div><b>{rank || '—'}</b><span>Overall</span></div>
          {divRank != null && divRank >= 0 && <div><b>{divRank + 1}</b><span>Division</span></div>}
          <div><b><Num value={t.pf} /></b><span>Points for</span></div>
          <div><b><Num value={t.pa} /></b><span>Points against</span></div>
        </div>
      </section>
      {tabBar}
      {tab === 'overview' && <>
        <WeeklyTrend t={t} games={reg} />
        <section id="season-report"><Suspense fallback={<Skeleton rows={3} />}><TeamSeasonReport season={season} rid={t.rosterId} /></Suspense></section>
      </>}
      {tab === 'outlook' && isCur && <TeamOutlook t={t} />}
      {tab === 'roster' && <>
        <RosterRows t={t} sd={sd} players={players.data} wr={moves.data?.wr} />
        <RosterTable t={t} sd={sd} players={players.data} events={moves.data?.events} wr={moves.data?.wr} seasons={all.data?.seasons ?? [sd]} ir={roster?.reserve ?? []} taxi={roster?.taxi ?? []} />
      </>}
      {tab === 'schedule' && <>
      <section>
        <div className="sechead"><h2>Schedule & results</h2></div>
        <div className="card">
          {(seasonGames ?? []).filter((g) => g.a.key === t.key || g.b.key === t.key).map((g) => {
            const me = g.a.key === t.key ? g.a : g.b, opp = g.a.key === t.key ? g.b : g.a;
            const res = g.final ? (me.points > opp.points ? 'W' : me.points < opp.points ? 'L' : 'T') : '';
            const mid = g.type === 'regular' ? g.id.split('-').pop() : undefined;
            const row = (
              <>
                <span className="mono muted" style={{ width: 58, whiteSpace: "nowrap", flex: "none" }}>Wk {g.weeks.join('–')}</span>
                <TeamBadge people={opp.people} size="sm" />
                <span style={{ flex: 1, minWidth: 0 }}><b>{opp.teamName}</b><span className="muted" style={{ fontSize: 12.5, display: 'block' }}>{g.type === 'regular' ? teamPeopleLabel(opp.people) : g.label}</span></span>
                <span className={`res ${res}`}>{res}</span>
                <span className="mono">{g.final || me.points ? `${me.points.toFixed(dp())}–${opp.points.toFixed(dp())}` : 'upcoming'}</span>
              </>
            );
            return mid ? <Link key={g.id} to={matchupLink(g.season, g.weeks[0], mid)} className="sched-row">{row}</Link> : <div key={g.id} className="sched-row">{row}</div>;
          })}
          {!seasonGames && <Skeleton rows={4} />}
        </div>
      </section>
      </>}
      {tab === 'compare' && <>
        <TeamVs t={t} sd={sd} games={reg} />
        <TeamCompare t={t} sd={sd} games={reg} />
      </>}
      <Related items={[
        { to: `/explore/manager/${t.people[0]}`, title: `${teamPeopleLabel(t.people)}’s manager page`, sub: 'Every season, titles and records' },
        { to: `/explore/season/${season}`, title: `${season} season`, sub: 'Standings, playoffs and awards' },
        { to: `/explore/h2h?a=${t.people[0]}`, title: 'Head-to-head', sub: 'Record against every other manager' },
        { to: `/explore/trades?owner=${t.people[0]}`, title: 'Their trades', sub: 'Every trade and what each side got' },
        { to: `/draft?tab=order`, title: 'Draft picks owned', sub: 'Who holds which picks' },
        { to: `/wrapped/${season}/${t.rosterId}`, title: `${season} Wrapped`, sub: 'Their season in cards' },
      ]} />
    </>
  );
}

interface RRow { pid: string; name: string; pos: string; nfl: string; status: string; age?: number; pts: number; started: number; weeks: number; starts: number; acq: ReturnType<typeof acquisition> }

function RosterTable({ t, sd, players, events, wr, seasons, ir, taxi }: { t: Team; sd: SeasonData; players?: Record<string, SPlayer>; events?: MoveEvent[]; wr?: WeekRoster[]; seasons: SeasonData[]; ir: string[]; taxi: string[] }) {
  const roster = sd.rosters.find((r) => r.roster_id === t.rosterId);
  const starters = new Set(roster?.starters ?? []);
  const rows: RRow[] = useMemo(() => (roster?.players ?? []).map((pid) => {
    const p = players?.[pid];
    const pr = wr ? production(wr, pid, t.rosterId, { season: sd.season, leg: 1, ts: 0 }, { season: sd.season, leg: 99, ts: 0 }) : { total: 0, started: 0, weeks: 0, startedWeeks: 0 };
    return {
      pid, name: playerName(players, pid), pos: playerPositions(players, pid)[0] ?? '', nfl: p?.team ?? 'FA',
      status: ir.includes(pid) ? 'IR slot' : taxi.includes(pid) ? 'Taxi' : starters.has(pid) ? 'Starter' : 'Bench',
      age: p?.age, pts: pr.total, started: pr.started, weeks: pr.weeks, starts: pr.startedWeeks,
      acq: acquisition(pid, t, events, wr, seasons),
    };
  }), [roster, players, wr, events, seasons, t, sd.season, ir, taxi, starters]);
  return (
    <section>
      <div className="sechead"><h2>Roster</h2><span className="eyebrow">{rows.length} players</span></div>
      {!rows.length ? <div className="card empty">Sleeper didn’t send this roster’s players{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}.</div> : <DataTable rows={rows} rowKey={(r) => r.pid} initial={{ key: 'pts', dir: 'desc' }} cols={[
        { key: 'name', label: 'Player', value: (r) => r.name, render: (r) => <span><span className={`pos ${r.pos}`}>{r.pos || '?'}</span> <Link to={`/explore/player/${r.pid}`}>{r.name}</Link>{players?.[r.pid]?.injury_status && <span className="muted small" style={{ marginLeft: 6 }} title="Sleeper injury designation (not a roster slot)">· {players[r.pid].injury_status}</span>}</span> },
        { key: 'nfl', label: 'NFL', value: (r) => r.nfl, hideMobile: true, info: 'Current NFL team according to Sleeper.' },
        { key: 'status', label: 'Spot', value: (r) => r.status, info: 'Starter or bench in the current Sleeper lineup, plus IR and taxi slots.' },
        { key: 'pts', label: 'Pts', num: true, value: (r) => r.pts, render: (r) => r.pts.toFixed(dp()), info: `Points scored while on this roster in ${sd.season}, starting or not.` },
        { key: 'started', label: 'Counted', num: true, value: (r) => r.started, render: (r) => r.started.toFixed(dp()), info: 'Points that actually counted: scored in weeks he was in the starting lineup.' },
        { key: 'starts', label: 'Starts', num: true, value: (r) => r.starts, hideMobile: true, render: (r) => `${r.starts}/${r.weeks}`, info: 'Weeks started out of weeks on the roster this season.' },
        { key: 'age', label: 'Age', num: true, value: (r) => r.age ?? null, hideMobile: true, render: (r) => r.age ?? '—' },
        { key: 'acq', label: 'Acquired', value: (r) => r.acq.order, render: (r) => <span>{r.acq.id ? <Link to={`/explore/trade/${r.acq.id}`}>{r.acq.label}</Link> : r.acq.label}<span className="muted" style={{ display: 'block', fontSize: 11.5 }}>{r.acq.sub}</span></span>, info: 'The move that brought him to this manager. Players on 2022 Week 1 rosters with no earlier move are listed as the 2021 startup roster, since the 2021 draft happened outside Sleeper.' },
      ]} />}
    </section>
  );
}

/** Where this team stands against the league: position ranks by value and each week against the median. */
/** Side by side with any other team: record, scoring, head-to-head, close games and roster strength. */
function TeamVs({ t, sd, games }: { t: Team; sd: SeasonData; games: Game[] }) {
  const [other, setOther] = useState<number | null>(null);
  const { vals } = useValues();
  const o = sd.teams.find((x) => x.rosterId === other);
  const st = standings(sd.teams, games);
  const str = vals && sd.rosters.some((r) => r.players?.length) ? teamStrength(sd, vals) : null;
  const fin = games.filter((g) => g.final && g.weeks.length === 1);
  const stat = (x: Team) => {
    const mine = fin.flatMap((g) => (g.a.rosterId === x.rosterId ? [[g.a, g.b]] : g.b.rosterId === x.rosterId ? [[g.b, g.a]] : []));
    const pts = mine.map(([m]) => m.points);
    const above = fin.length ? [...new Set(fin.map((g) => g.weeks[0]))].filter((w) => { const wk = fin.filter((g) => g.weeks[0] === w).flatMap((g) => [g.a.points, g.b.points]).sort((a, b) => a - b); const med = (wk[Math.floor((wk.length - 1) / 2)] + wk[Math.ceil((wk.length - 1) / 2)]) / 2; const me = mine.find(([m]) => fin.find((g) => g.weeks[0] === w && (g.a === m || g.b === m))); return me && me[0].points >= med; }).length : 0;
    const close = mine.filter(([m, op]) => Math.abs(m.points - op.points) < 10);
    const s2 = str?.find((y) => y.team.rosterId === x.rosterId);
    return {
      rec: `${x.wins}–${x.losses}${x.ties ? `–${x.ties}` : ''}`, rank: st.overall.findIndex((r) => r.team.key === x.key) + 1, pf: x.pf, pa: x.pa,
      avg: pts.length ? pts.reduce((a, b) => a + b, 0) / pts.length : 0, best: pts.length ? Math.max(...pts) : 0, worst: pts.length ? Math.min(...pts) : 0, above,
      close: `${close.filter(([m, op]) => m.points > op.points).length}–${close.filter(([m, op]) => m.points < op.points).length}`, s2,
    };
  };
  const A = stat(t), B = o ? stat(o) : null;
  const h2h = o ? fin.filter((g) => [g.a.rosterId, g.b.rosterId].includes(t.rosterId) && [g.a.rosterId, g.b.rosterId].includes(o.rosterId)) : [];
  const h2hW = h2h.filter((g) => (g.a.rosterId === t.rosterId ? g.a : g.b).points > (g.a.rosterId === t.rosterId ? g.b : g.a).points).length;
  type Row = [string, (x: ReturnType<typeof stat>) => string | number, 'hi' | 'lo' | null];
  const rows: Row[] = [
    ['Record', (x) => x.rec, null], ['Overall rank', (x) => x.rank, 'lo'], ['Points for', (x) => x.pf.toFixed(dp()), 'hi'], ['Points against', (x) => x.pa.toFixed(dp()), null],
    ['Average score', (x) => x.avg.toFixed(dp()), 'hi'], ['Best week', (x) => x.best.toFixed(dp()), 'hi'], ['Worst week', (x) => x.worst.toFixed(dp()), 'hi'], ['Weeks above median', (x) => x.above, 'hi'], ['Close games (under 10)', (x) => x.close, null],
    ...(str ? ([['Lineup strength rank (this season)', (x) => x.s2?.winNowRank ?? '—', 'lo'], ['Long-term rank', (x) => x.s2?.longTermRank ?? '—', 'lo'], ...(['QB', 'RB', 'WR', 'TE'] as const).map((p) => [`${p} rank`, (x: ReturnType<typeof stat>) => x.s2?.rank[p] ?? '—', 'lo'] as Row)] as Row[]) : []),
  ];
  const better = (a: string | number, b: string | number, dir: 'hi' | 'lo' | null) => { if (!dir) return 0; const x = Number(a), y = Number(b); if (!Number.isFinite(x) || !Number.isFinite(y) || x === y) return 0; return (dir === 'hi' ? x > y : x < y) ? 1 : -1; };
  return (
    <section className="card pad" style={{ margin: '10px 0' }}>
      <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Compare with another team</h3>
        <select aria-label="Compare with" value={other ?? ''} onChange={(e) => setOther(e.target.value ? Number(e.target.value) : null)}><option value="">Pick a team…</option>{sd.teams.filter((x) => x.rosterId !== t.rosterId).map((x) => <option key={x.rosterId} value={x.rosterId}>{teamPeopleLabel(x.people)}</option>)}</select></div>
      {B && o && <>
        <table className="tbl vs-tbl"><thead><tr><th>{teamPeopleLabel(t.people)}</th><th />{/* label */}<th className="num">{teamPeopleLabel(o.people)}</th></tr></thead>
          <tbody>{rows.map(([l, f, dir]) => { const a = f(A), b = f(B); const w = better(a, b, dir); return <tr key={l}><td className={`mono ${w > 0 ? 'vs-better' : ''}`}>{a}</td><td className="muted small" style={{ textAlign: 'center' }}>{l}</td><td className={`num mono ${w < 0 ? 'vs-better' : ''}`}>{b}</td></tr>; })}
            <tr><td className={`mono ${h2hW > h2h.length - h2hW ? 'vs-better' : ''}`}>{h2hW}</td><td className="muted small" style={{ textAlign: 'center' }}>Head-to-head this season</td><td className={`num mono ${h2h.length - h2hW > h2hW ? 'vs-better' : ''}`}>{h2h.length - h2hW}</td></tr>
          </tbody></table>
        <p className="muted small" style={{ margin: '6px 0 0' }}>Green marks the better number. <Link to={`/team/${sd.season}/${o.rosterId}`}>Open {teamPeopleLabel(o.people)}’s page ›</Link></p>
        <VsScores t={t} o={o} games={fin} />
        <VsRosters t={t} o={o} sd={sd} />
        <VsPicks t={t} o={o} sd={sd} />
        <div className="sechead"><h3>Season reports side by side</h3></div>
        <div className="grid g2e vs-reports">
          <Suspense fallback={<Skeleton rows={3} />}><TeamSeasonReport season={sd.season} rid={t.rosterId} /></Suspense>
          <Suspense fallback={<Skeleton rows={3} />}><TeamSeasonReport season={sd.season} rid={o.rosterId} /></Suspense>
        </div>
      </>}
    </section>
  );
}

/** Both teams' scores every week on one chart. */
function VsScores({ t, o, games }: { t: Team; o: Team; games: Game[] }) {
  const weeks = [...new Set(games.map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const sc = (x: Team) => weeks.map((w) => { const g = games.find((y) => y.weeks[0] === w && (y.a.rosterId === x.rosterId || y.b.rosterId === x.rosterId)); return g ? (g.a.rosterId === x.rosterId ? g.a : g.b).points : null; });
  const A = sc(t), B = sc(o); const all = [...A, ...B].filter((v): v is number => v != null);
  if (!weeks.length) return null;
  const lo = Math.floor(Math.min(...all) / 20) * 20, hi = Math.ceil(Math.max(...all) / 20) * 20;
  const W = 560, H = 160, L = 34, Bm = 18;
  const x = (i: number) => L + (i / Math.max(1, weeks.length - 1)) * (W - L - 8), y = (v: number) => 6 + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - 6 - Bm);
  const path = (s: (number | null)[]) => s.map((v, i) => (v == null ? '' : `${x(i)},${y(v)}`)).filter(Boolean).join(' ');
  return (
    <>
      <div className="sechead"><h3>Weekly scores</h3><span className="vs-key"><i style={{ background: 'var(--blue-2)' }} />{teamPeopleLabel(t.people)} <i style={{ background: 'var(--orange, #f36032)' }} />{teamPeopleLabel(o.people)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="vs-chart" role="img" aria-label="Weekly scores for both teams">
        {[lo, (lo + hi) / 2, hi].map((v) => <g key={v}><line x1={L} x2={W - 8} y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".1" /><text x={L - 4} y={y(v) + 3} fontSize="10" textAnchor="end" opacity=".6">{Math.round(v)}</text></g>)}
        {weeks.map((w, i) => <text key={w} x={x(i)} y={H - 4} fontSize="10" textAnchor="middle" opacity=".6">{w}</text>)}
        <polyline points={path(A)} fill="none" stroke="var(--blue-2)" strokeWidth="2.5" />
        <polyline points={path(B)} fill="none" stroke="var(--orange, #f36032)" strokeWidth="2.5" />
        {A.map((v, i) => v != null && <circle key={`a${i}`} cx={x(i)} cy={y(v)} r="3" fill="var(--blue-2)"><title>{`Wk ${weeks[i]}: ${v.toFixed(dp())}`}</title></circle>)}
        {B.map((v, i) => v != null && <circle key={`b${i}`} cx={x(i)} cy={y(v)} r="3" fill="var(--orange, #f36032)"><title>{`Wk ${weeks[i]}: ${v.toFixed(dp())}`}</title></circle>)}
      </svg>
    </>
  );
}

/** Rosters by position, best first, with values. */
function VsRosters({ t, o, sd }: { t: Team; o: Team; sd: SeasonData }) {
  const players = usePlayers(); const { vals } = useValues();
  const ids = (x: Team) => { const r = sd.rosters.find((y) => y.roster_id === x.rosterId); return [...new Set([...(r?.players ?? []), ...(r?.reserve ?? []), ...(r?.taxi ?? [])])]; };
  const pos = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  const by = (x: Team, p: string) => ids(x).filter((id) => (playerPositions(players.data, id)[0] ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '')) === p).sort((a, b) => (vals?.get(b)?.value ?? 0) - (vals?.get(a)?.value ?? 0));
  if (!players.data || !sd.rosters.some((r) => r.players?.length)) return null;
  const cell = (id: string) => <div key={id} className="vs-pl"><Link to={`/explore/player/${id}`}>{playerName(players.data, id)}</Link>{vals?.get(id) ? <span className="mono muted"> {Math.round(vals.get(id)!.value).toLocaleString()}</span> : null}</div>;
  return (
    <>
      <div className="sechead"><h3>Rosters by position</h3></div>
      <table className="tbl vs-roster" data-nosort><thead><tr><th>{teamPeopleLabel(t.people)}</th><th style={{ width: 50 }} /><th>{teamPeopleLabel(o.people)}</th></tr></thead>
        <tbody>{pos.map((p) => { const a = by(t, p), b = by(o, p); const sa = a.reduce((s2, id) => s2 + (vals?.get(id)?.value ?? 0), 0), sb = b.reduce((s2, id) => s2 + (vals?.get(id)?.value ?? 0), 0);
          return <tr key={p}><td className={vals && sa > sb ? 'vs-win' : ''}>{a.map(cell)}</td><td style={{ textAlign: 'center' }}><span className={`pos ${p}`}>{p}</span></td><td className={vals && sb > sa ? 'vs-win' : ''}>{b.map(cell)}</td></tr>; })}</tbody></table>
      <p className="muted small" style={{ margin: '4px 0 0' }}>Numbers are trade values; the shaded side has more total value at that position.</p>
    </>
  );
}

/** Future picks for both teams. */
function VsPicks({ t, o, sd }: { t: Team; o: Team; sd: SeasonData }) {
  const traded = useAsync(() => sleeper.tradedPicks(sd.leagueId).then((r) => r.data as { season: string; round: number; roster_id: number; owner_id: number }[]), [sd.leagueId]);
  if (!traded.data) return null;
  const seasons = [1, 2, 3].map((i) => String(Number(sd.season) + i));
  const ord = (r: number) => ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][r - 1];
  const mine = (x: Team, s: string) => sd.teams.flatMap((y) => [1, 2, 3, 4, 5, 6, 7].filter((r) => (traded.data!.find((p) => p.season === s && p.round === r && p.roster_id === y.rosterId)?.owner_id ?? y.rosterId) === x.rosterId).map((r) => `${ord(r)}${y.rosterId !== x.rosterId ? '*' : ''}`));
  return (
    <>
      <div className="sechead"><h3>Picks owned</h3></div>
      <table className="tbl" data-nosort><thead><tr><th>Draft</th><th>{teamPeopleLabel(t.people)}</th><th>{teamPeopleLabel(o.people)}</th></tr></thead>
        <tbody>{seasons.map((s) => <tr key={s}><td className="mono">{s}</td><td className="small">{mine(t, s).join(', ') || '—'}</td><td className="small">{mine(o, s).join(', ') || '—'}</td></tr>)}</tbody></table>
      <p className="muted small" style={{ margin: '4px 0 0' }}>* acquired from another team.</p>
    </>
  );
}

function TeamCompare({ t, sd, games }: { t: Team; sd: SeasonData; games: Game[] }) {
  const { vals } = useValues();
  const str = vals && sd.rosters.some((r) => r.players?.length) ? teamStrength(sd, vals) : null;
  const me = str?.find((x) => x.team.rosterId === t.rosterId);
  const fin = games.filter((g) => g.final);
  const weeks = [...new Set(fin.map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const rows = weeks.map((w) => {
    const wk = fin.filter((g) => g.weeks[0] === w); const pts = wk.flatMap((g) => [g.a.points, g.b.points]).sort((a, b) => a - b);
    const med = (pts[Math.floor((pts.length - 1) / 2)] + pts[Math.ceil((pts.length - 1) / 2)]) / 2;
    const g = wk.find((x) => x.a.rosterId === t.rosterId || x.b.rosterId === t.rosterId);
    const mine = g ? (g.a.rosterId === t.rosterId ? g.a : g.b).points : null;
    return { w, med, mine, hi: pts[pts.length - 1] };
  });
  const max = Math.max(1, ...rows.map((r) => r.hi));
  return (
    <div className="grid g2e">
      <section className="card pad">
        <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Each week vs the league median</h3></div>
        {rows.length ? <div className="vsmed">{rows.map((r) => (
          <div key={r.w} className="vm" title={`Week ${r.w}: ${r.mine?.toFixed(dp()) ?? '—'} (median ${r.med.toFixed(dp())})`}>
            <i className={r.mine != null && r.mine >= r.med ? 'ok' : 'no'} style={{ height: `${((r.mine ?? 0) / max) * 100}%` }} />
            <b style={{ bottom: `calc(14px + ${r.med / max} * (100% - 14px))` }} />
            <span>{r.w}</span>
          </div>))}</div> : <div className="muted">No finished weeks yet.</div>}
        <div className="muted" style={{ fontSize: 12 }}>Bars are the team’s score; the line is that week’s league median. {rows.filter((r) => r.mine != null && r.mine >= r.med).length} of {rows.length} weeks above it.</div>
      </section>
      <section className="card pad">
        <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Position strength</h3><Link to="/rosters" className="eyebrow">All teams ›</Link></div>
        {me ? (
          <div className="posranks">{(['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] as const).map((p) => (
            <div key={p}><span className={`pos ${p}`}>{p}</span><b>{me.rank[p]}<small>/{str!.length}</small></b><span className="muted">{Math.round(me.pos[p].start)} starters · {me.pos[p].n} rostered</span></div>
          ))}</div>
        ) : <div className="muted">Needs current rosters and Sleeper stats.</div>}
        <div className="muted" style={{ fontSize: 12 }}>Rank by the estimated value of the players this team would start at each spot.</div>
      </section>
    </div>
  );
}


/** Weekly scores as a line, against the league median each week. */
function WeeklyTrend({ t, games }: { t: Team; games: Game[] }) {
  const weeks = [...new Set(games.filter((g) => g.final).map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const pts = weeks.map((w) => { const g = games.find((x) => x.weeks[0] === w && (x.a.key === t.key || x.b.key === t.key)); return g ? (g.a.key === t.key ? g.a.points : g.b.points) : null; });
  const med = weeks.map((w) => { const xs = games.filter((x) => x.weeks[0] === w).flatMap((x) => [x.a.points, x.b.points]).sort((a, b) => a - b); return xs.length ? (xs[Math.floor((xs.length - 1) / 2)] + xs[Math.ceil((xs.length - 1) / 2)]) / 2 : null; });
  if (weeks.length < 2) return null;
  const vals = [...pts, ...med].filter((x): x is number => x != null);
  const lo = Math.floor(Math.min(...vals) / 20) * 20, hi = Math.ceil(Math.max(...vals) / 20) * 20;
  const W = 600, H = 170, L = 34, R = 10, T = 10, B = 22;
  const x = (i: number) => L + (i / (weeks.length - 1)) * (W - L - R), y = (v: number) => T + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - T - B);
  const line = (arr: (number | null)[]) => arr.map((v, i) => (v == null ? '' : `${x(i)},${y(v)}`)).filter(Boolean).join(' ');
  const above = pts.filter((v, i) => v != null && med[i] != null && v > med[i]!).length;
  return (
    <section className="card pad" style={{ marginBottom: 12 }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Week by week</h3><span className="eyebrow">Beat the league median {above} of {weeks.length}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="trend" role="img" aria-label="Weekly score compared with the league median">
        {[lo, (lo + hi) / 2, hi].map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".08" /><text x={2} y={y(v) + 4} fontSize="10" fill="currentColor" opacity=".55">{Math.round(v)}</text></g>)}
        <polyline points={line(med)} fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="2" strokeDasharray="4 4" />
        <polyline points={line(pts)} fill="none" stroke="var(--blue-2)" strokeWidth="2.5" />
        {pts.map((v, i) => v == null ? null : <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill={med[i] != null && v >= med[i]! ? 'var(--ok, #1f8a57)' : 'var(--orange, #f36032)'} />)}
        {weeks.map((w, i) => (weeks.length <= 14 || i % 2 === 0) && <text key={w} x={x(i)} y={H - 6} fontSize="10" textAnchor="middle" fill="currentColor" opacity=".55">{w}</text>)}
      </svg>
      <p className="muted small" style={{ margin: 0 }}>Blue line: their score. Dashed: league median that week. Green dots beat the median, orange fell short.</p>
    </section>
  );
}

/** The roster the way Sleeper lists it: starters by slot, then bench, IR and taxi. */
function RosterRows({ t, sd, players, wr }: { t: Team; sd: SeasonData; players?: Record<string, SPlayer>; wr?: WeekRoster[] }) {
  const r = sd.rosters.find((x) => x.roster_id === t.rosterId);
  if (!r) return null;
  const slots = (sd.league.roster_positions ?? []).filter((s) => s !== 'BN');
  const pts = (pid: string) => (wr ?? []).filter((w) => w.season === sd.season && w.roster === t.rosterId).reduce((a, w) => a + (w.pp[pid] ?? 0), 0);
  const starters = (r.starters ?? []).filter((x) => x && x !== '0');
  const ir = r.reserve ?? [], taxi = r.taxi ?? [];
  const bench = (r.players ?? []).filter((x) => !starters.includes(x) && !ir.includes(x) && !taxi.includes(x));
  if (!starters.length && !bench.length && !ir.length && !taxi.length) return null;
  const row = (pid: string, slot?: string) => { const p = players?.[pid]; const pos = playerPositions(players, pid)[0] ?? ''; return (
    <PlayerRow key={pid + (slot ?? '')} pid={pid} name={playerName(players, pid)} pos={pos} slot={slot}
      sub={[pos, p?.team ?? 'FA', p?.injury_status].filter(Boolean).join(' · ')} value={wr ? pts(pid).toFixed(dp()) : undefined} valueLabel={wr ? `${sd.season} pts` : undefined} />); };
  const group = (title: string, ids: string[], slotFor?: (i: number) => string | undefined) => ids.length ? <><div className="prow-group">{title} · {ids.length}</div>{ids.map((pid, i) => row(pid, slotFor?.(i)))}</> : null;
  return (
    <section className="card" style={{ marginBottom: 12 }}>
      {group('Starters', starters, (i) => slots[i])}
      {group('Bench', bench)}
      {group('Injured reserve', ir, () => 'IR')}
      {group('Taxi', taxi)}
      <p className="muted small" style={{ margin: 0, padding: '8px 12px' }}>Points are what each player scored for this team in {sd.season}. Tap a player for his page. Starters are the lineup Sleeper has set now.</p>
    </section>
  );
}

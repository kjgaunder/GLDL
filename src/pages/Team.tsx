import { Suspense, lazy, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { production, type MoveEvent, type WeekRoster } from '../lib/moves';
import { standings, teamPeopleLabel, type Game, type SeasonData, type Team } from '../lib/model';
import { DataTable, Num, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus, matchupLink } from '../components/ui';
import type { SPlayer } from '../lib/sleeper';
import { isFixtureMode } from '../lib/fixtures';
import { useValues } from './valueData';
import { teamStrength } from './Rosters';

const KIND: Record<string, string> = { trade: 'Trade', waiver: 'Waiver claim', free_agent: 'Free agent', commissioner: 'Commissioner move', draft: 'Draft', admin_pick: 'Administrative change' };

/** How a player came to this roster: latest add to it, or the 2021 startup roster as seen in 2022 Week 1. */
export function acquisition(pid: string, t: Team, events: MoveEvent[] | undefined, wr: WeekRoster[] | undefined, seasons: SeasonData[]) {
  const peopleOf = (season: string, rid: number) => seasons.find((s) => s.season === season)?.teams.find((x) => x.rosterId === rid)?.people ?? [];
  const mine = (season: string, rid: number | null) => rid != null && peopleOf(season, rid).some((p) => t.people.includes(p));
  const ev = [...(events ?? [])].reverse().find((e) => e.season <= t.season && e.legs.some((l) => l.asset === `player:${pid}` && mine(e.season, l.to)));
  if (ev) {
    if (ev.kind === 'import') return { label: 'Original roster', sub: '2021 startup · imported Jul 5, 2022', order: 202100 };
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
  if (!sd || !t) return <><div className="pagehead"><h1>Team</h1></div><DataStatus states={[current, all]} />{(current.loading || all.loading) ? <Skeleton rows={6} /> : <div className="card empty">That team isn’t in this season.</div>}</>;
  const roster = sd.rosters.find((r) => r.roster_id === t.rosterId);
  const reg = seasonGames?.filter((g) => g.type === 'regular') ?? [];
  const st = standings(sd.teams, reg);
  const rank = st.overall.findIndex((r) => r.team.key === t.key) + 1;
  const divRank = st.divs.find((d) => d.some((r) => r.team.key === t.key))?.findIndex((r) => r.team.key === t.key);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/league">League</Link> / {season}</div><h1>{t.teamName}</h1></div><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><a className="btn ghost" href="#season-report" onClick={(e) => { e.preventDefault(); document.getElementById('season-report')?.scrollIntoView({ behavior: 'smooth' }); }}>Season report</a><DataStatus states={[current, all]} /></div></div>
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
      <TeamCompare t={t} sd={sd} games={reg} />
      <RosterTable t={t} sd={sd} players={players.data} events={moves.data?.events} wr={moves.data?.wr} seasons={all.data?.seasons ?? [sd]} ir={roster?.reserve ?? []} taxi={roster?.taxi ?? []} />
      <section id="season-report"><Suspense fallback={<Skeleton rows={3} />}><TeamSeasonReport season={season} rid={t.rosterId} /></Suspense></section>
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
                <span className="mono">{g.final || me.points ? `${me.points.toFixed(2)}–${opp.points.toFixed(2)}` : 'upcoming'}</span>
              </>
            );
            return mid ? <Link key={g.id} to={matchupLink(g.season, g.weeks[0], mid)} className="sched-row">{row}</Link> : <div key={g.id} className="sched-row">{row}</div>;
          })}
          {!seasonGames && <Skeleton rows={4} />}
        </div>
      </section>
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
      status: ir.includes(pid) ? 'IR' : taxi.includes(pid) ? 'Taxi' : starters.has(pid) ? 'Starter' : 'Bench',
      age: p?.age, pts: pr.total, started: pr.started, weeks: pr.weeks, starts: pr.startedWeeks,
      acq: acquisition(pid, t, events, wr, seasons),
    };
  }), [roster, players, wr, events, seasons, t, sd.season, ir, taxi, starters]);
  return (
    <section>
      <div className="sechead"><h2>Roster</h2><span className="eyebrow">{rows.length} players</span></div>
      {!rows.length ? <div className="card empty">Sleeper didn’t send this roster’s players{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}.</div> : <DataTable rows={rows} rowKey={(r) => r.pid} initial={{ key: 'pts', dir: 'desc' }} cols={[
        { key: 'name', label: 'Player', value: (r) => r.name, render: (r) => <span><span className={`pos ${r.pos}`}>{r.pos || '?'}</span> <Link to={`/explore/player/${r.pid}`}>{r.name}</Link>{players?.[r.pid]?.injury_status && <span className="tag tent" style={{ marginLeft: 6 }}>{players[r.pid].injury_status}</span>}</span> },
        { key: 'nfl', label: 'NFL', value: (r) => r.nfl, hideMobile: true, info: 'Current NFL team according to Sleeper.' },
        { key: 'status', label: 'Spot', value: (r) => r.status, info: 'Starter or bench in the current Sleeper lineup, plus IR and taxi slots.' },
        { key: 'pts', label: 'Pts', num: true, value: (r) => r.pts, render: (r) => r.pts.toFixed(1), info: `Points scored while on this roster in ${sd.season}, starting or not.` },
        { key: 'started', label: 'Counted', num: true, value: (r) => r.started, render: (r) => r.started.toFixed(1), info: 'Points that actually counted: scored in weeks he was in the starting lineup.' },
        { key: 'starts', label: 'Starts', num: true, value: (r) => r.starts, hideMobile: true, render: (r) => `${r.starts}/${r.weeks}`, info: 'Weeks started out of weeks on the roster this season.' },
        { key: 'age', label: 'Age', num: true, value: (r) => r.age ?? null, hideMobile: true, render: (r) => r.age ?? '—' },
        { key: 'acq', label: 'Acquired', value: (r) => r.acq.order, render: (r) => <span>{r.acq.id ? <Link to={`/explore/trade/${r.acq.id}`}>{r.acq.label}</Link> : r.acq.label}<span className="muted" style={{ display: 'block', fontSize: 11.5 }}>{r.acq.sub}</span></span>, info: 'The move that brought him to this manager. Players on 2022 Week 1 rosters with no earlier move are listed as the 2021 startup roster, since the 2021 draft happened outside Sleeper.' },
      ]} />}
    </section>
  );
}

/** Where this team stands against the league: position ranks by value and each week against the median. */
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
          <div key={r.w} className="vm" title={`Week ${r.w}: ${r.mine?.toFixed(2) ?? '—'} (median ${r.med.toFixed(1)})`}>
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

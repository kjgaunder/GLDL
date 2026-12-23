import { TeamBlockCard } from '../components/TradeBlockBits';
import { TeamKeepers } from '../components/TeamKeepers';
import { useKeeperWindow } from '../lib/keeperWindow';
import { TeamOutlook } from '../components/TeamOutlook';
import { plural, ordinal, num, need, signed, scorePair } from '../lib/format';
import { Fragment, Suspense, lazy, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { production, type MoveEvent, type WeekRoster } from '../lib/moves';
import { standings, teamPeopleLabel, shortName, type Game, type SeasonData, type Team } from '../lib/model';
import { DataTable, Num, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus, matchupLink } from '../components/ui';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import type { SPlayer } from '../lib/sleeper';
import { isFixtureMode } from '../lib/fixtures';
import { useValues } from './valueData';
import { teamStrength } from './Rosters';
import { PlayerRow, Related } from '../components/nav';
import { ClinchTracker } from '../components/ClinchTracker';
import { TeamRanksCard } from '../components/teamRanks';
import { BarKey, Bars } from '../components/Bars';
import { Storylines, useSeasonStats, useStoryCtx } from '../components/Storylines';
import { JSection, JumpCards, jumpTo, type Jump } from '../components/JumpCards';
import { luckRows } from '../lib/luck';
import { awardStories, forTeam, lineageOf, personStories, statTeamStories } from '../lib/stories';
import { DraftCapital, FutureOutlook, PositionStrength, RosterConstruction, ScoringProfile } from '../components/TeamDynasty';
import { StatInfo } from '../components/StatInfo';
import { TeamForm } from '../components/FormStrip';
import { TeamShelf, TeamShare } from '../components/Badges';

const KIND: Record<string, string> = { trade: 'Trade', waiver: 'Waiver claim', free_agent: 'Free agent', commissioner: 'Commissioner move', expansion_cut: '2026 expansion roster cut', offseason_cut: '2026 offseason cut (keeper cutdown and expansion)', draft: 'Draft', admin_pick: 'Administrative change', supplemental: 'Supplemental draft (Feb 2026)' };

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

/** The other analysis pages, opened on this team and season. */
function TeamExplore({ season, t }: { season: string; t: Team }) {
  const r = t.rosterId, who = t.people[0], q = `season=${season}`;
  // the nine analytics are sections of this page now; these are the other places that open on this franchise
  const groups: [string, [string, string, string][]][] = [
    ['Close games and what ifs', [[`/explore/heartbreak?${q}&who=${who}&tab=hb-events`, 'Heartbreak Index', 'The most painful losses'], [`/explore/shuffle?${q}`, 'Division shuffle', 'Other divisions, other outcomes'], [`/explore/whatif-rosters?tab=sched&${q}`, 'What if', 'Schedules, medians, best lineups']]],
    ['Roster moves', [[`/explore/churn?${q}&who=${who}`, 'Roster churn', 'Moves, tenure, style'], [`/explore/stash?${q}&who=${who}`, 'Stash tracker', 'Bench stashes and breakouts'], [`/explore/trades?owner=${who}`, 'Trades', 'Every trade, read six ways'], [`/explore/trades?tab=partners&who=${who}`, 'Trade partners', 'Who they deal with']]],
    ['History', [[`/explore/heartbreak?${q}&who=${who}&tab=nem-against`, 'Fantasy nemeses', 'Players who torch them'], [`/explore/h2h?a=${who}`, 'Rivalry center', 'Every head-to-head'], [`/hall?tab=titles&part=graveyard&who=${who}`, 'Championship Graveyard', 'Best teams that fell short'], [`/time-machine?${q}&team=${r}`, 'Time Machine', 'This roster on any date'], [`/wrapped/${season}/${r}`, `${season} Wrapped`, 'The season in cards']]],
  ];
  return (
    <section className="tx">
      <div className="tx-grid">{groups.map(([g, items]) => <div key={g} className="tx-g"><h3>{g}</h3>{items.map(([to, title, sub]) => <Link key={to} to={to}><b>{title}</b><span>{sub}</span></Link>)}</div>)}</div>
    </section>
  );
}

/** This season's storylines first, then the franchise's (the manager's whole GLDL history). */
function TeamStories({ season, t }: { season: string; t: Team }) {
  const { C, loadingMore } = useStoryCtx();
  const stats = useSeasonStats(C, C ? [season] : []);
  const items = useMemo(() => {
    if (!C) return null;
    const st = stats.data?.get(season);
    const mine = [...forTeam(C, season, t.rosterId), ...(st ? statTeamStories(C, season, st).get(t.rosterId) ?? [] : []), ...(awardStories(C, season).teams.get(t.rosterId) ?? [])];
    const fr = t.people.flatMap((p) => personStories(C, p)).filter((s) => !s.text.startsWith(`${season}: `)).map((s) => ({ ...s, weight: s.weight - 6 }));
    return [...mine, ...fr].sort((a, b) => b.weight - a.weight);
  }, [C, season, t.rosterId, t.people, stats.data]);
  return <Storylines items={items} max={3} title={`${season} storylines`} loading={loadingMore || stats.loading} empty="Nothing unusual yet. Check back after a few more games." />;
}

const TeamSeasonReport = lazy(() => import('./AroundLeague').then((m) => ({ default: m.TeamSeasonReport })));
// the nine team analytics, each its own section (they load when you get near them)
const TA = (k: 'TeamLuck' | 'TeamLineups' | 'TeamCarry' | 'TeamTd' | 'TeamContinuity' | 'TeamExposure' | 'TeamOnePlayer' | 'TeamOrigins' | 'TeamWaivers') => lazy(() => import('./TeamAnalytics').then((m) => ({ default: m[k] })));
// The team analytics in fewer sections (Dec 22, 2026): a section's first part is the section itself; each later part
// keeps its old id (sec-<id>), so old links like ?tab=continuity still open it.
const ANALYTICS = [
  { id: 'luck', title: 'Schedule luck', parts: [{ id: 'luck', title: 'Schedule luck', C: TA('TeamLuck') }] },
  { id: 'lineups', title: 'Lineups', parts: [{ id: 'lineups', title: 'Lineup calls', C: TA('TeamLineups') }, { id: 'continuity', title: 'Lineup continuity', C: TA('TeamContinuity') }, { id: 'exposure', title: 'NFL exposure', C: TA('TeamExposure') }] },
  { id: 'carry', title: 'Who carried', parts: [{ id: 'carry', title: 'Carry Index', C: TA('TeamCarry') }, { id: 'td', title: 'Touchdown dependency', C: TA('TeamTd') }] },
  { id: 'oneplayer', title: 'One player away', parts: [{ id: 'oneplayer', title: 'One player away', C: TA('TeamOnePlayer') }] },
  { id: 'origins', title: 'How the roster was built', parts: [{ id: 'origins', title: 'Roster origins', C: TA('TeamOrigins') }, { id: 'waivers', title: 'Waiver returns', C: TA('TeamWaivers') }] },
];
/** One part of a grouped section: the first under the section's own heading, the rest with a heading and their old id. */
function SubPart({ id, title, first, children }: { id: string; title: string; first: boolean; children: React.ReactNode }) {
  if (first) return <><h3 className="jsub-h">{title}</h3>{children}</>;
  return <div id={`sec-${id}`} className="jsub jump-target"><h3 className="jsub-h">{title}</h3>{children}</div>;
}

export default function TeamPage() {
  const { season = '', rid = '' } = useParams();
  const { current, games } = useLeague();
  const all = useAll();
  const players = usePlayers();
  const moves = useMoves(all.data);
  const isCur = current.data?.season === season;
  const kw = useKeeperWindow(current.data);
  const sd = isCur ? current.data : all.data?.seasons.find((s) => s.season === season);
  const seasonGames: Game[] | undefined = isCur ? games.data?.games : all.data?.games.filter((g) => g.season === season);
  const t = sd?.teams.find((x) => String(x.rosterId) === rid);
  if (!sd || !t) return <><div className="pagehead"><h1>Team</h1></div><DataStatus states={[current, all]} />{(current.loading || all.loading) ? <Skeleton rows={6} /> : <div className="card empty">That team isn’t in this season.</div>}</>;
  const roster = sd.rosters.find((r) => r.roster_id === t.rosterId);
  const reg = seasonGames?.filter((g) => g.type === 'regular') ?? [];
  const st = standings(sd.teams, reg);
  const rank = st.overall.findIndex((r) => r.team.key === t.key) + 1;
  const divRank = st.divs.find((d) => d.some((r) => r.team.key === t.key))?.findIndex((r) => r.team.key === t.key);
  // where this team's points sit in the league (1st = most)
  const pfRank = 1 + sd.teams.filter((x) => x.pf > t.pf).length, paRank = 1 + sd.teams.filter((x) => x.pa > t.pa).length;
  return (
    <>
      <section className="team-band" data-crumb={`${teamPeopleLabel(t.people)} ${season}`}>
        <div className="team-band-top"><span>{teamPeopleLabel(t.people)}{t.division ? ` · Division ${t.division}` : ''} · {season}</span><DataStatus states={[current, all]} /></div>
        <div className="team-band-name"><TeamBadge people={t.people} size="lg" /><h1>{t.teamName}</h1></div>
        {all.data && (() => { const ln = lineageOf(all.data, season, t.rosterId); return ln.length ? <div className="team-band-lineage">Franchise lineage: {ln.map((x, i) => <span key={i}>{i ? '; before that it was ' : 'took over '}<Link to={`/explore/manager/${x.people[0]}`}>{teamPeopleLabel(x.people as never)}</Link>’s{i ? '' : ' roster'} ({x.from === x.to ? x.from : `${x.from}–${x.to}`})</span>)}. Records stay with each manager.</div> : null; })()}
        <div className="team-band-acts"><a className="team-band-link" href="#sec-report" onClick={(e) => { e.preventDefault(); jumpTo('report'); }}>Season report ›</a><TeamShare sd={sd} rid={t.rosterId} games={seasonGames ?? []} isCurrent={isCur} /></div>
      </section>
      <p className="purpose">This team’s {season}: results, roster, analytics and what’s next. {t.people.length ? <>{t.people.length > 1 ? 'Each manager’s whole history is on their own page (' : 'The manager’s whole history is on '}{t.people.map((pid, i) => <span key={pid}>{i ? ', ' : ''}<Link to={`/explore/manager/${pid}`}>{t.people.length > 1 ? shortName(pid) : `${shortName(pid)}’s page`}</Link></span>)}{t.people.length > 1 ? ')' : ''}; </> : null}the league-wide story is in <Link to={`/league/around?season=${season}`}>Around the League</Link>.</p>
      <div className="team-strip">
        <div><b>{t.wins}–{t.losses}{t.ties ? `–${t.ties}` : ''}</b><span>record</span></div>
        <div><b>{rank ? ordinal(rank) : '—'}</b><span>overall</span></div>
        {divRank != null && divRank >= 0 && <div><b>{ordinal(divRank + 1)}</b><span>in division</span></div>}
        <div><b><Num value={t.pf} /></b><span>points for · {ordinal(pfRank)}<StatInfo k="pf" /></span></div>
        <div><b><Num value={t.pa} /></b><span>points against · {ordinal(paRank)} most<StatInfo k="pa" /></span></div>
      </div>
      {/* the season at a glance: every result in order, then the trophy shelf (Dec 2026 refinement) */}
      <TeamForm t={t} games={seasonGames ?? []} raw={isCur ? games.data?.raw : all.data?.raw[season]?.raw} />
      <TeamShelf sd={sd} rid={t.rosterId} isCurrent={isCur} />
      {(() => {
        const lr = reg.length ? luckRows(reg.filter((g) => g.final), [t.key], Math.max(0, ...reg.filter((g) => g.final).map((g) => g.weeks[0])), 'allplay')[0] : null;
        const mineG = (seasonGames ?? []).filter((g) => g.a.key === t.key || g.b.key === t.key);
        const next = mineG.find((g) => !g.final);
        const T = 'The team', A = 'Analytics';
        const items: Jump[] = [
          { id: 'story', group: T, title: 'Storylines', sub: 'What this season is about' },
          { id: 'schedule', group: T, title: 'Schedule', sub: next ? `Next: Wk ${next.weeks[0]} vs ${teamPeopleLabel((next.a.key === t.key ? next.b : next.a).people)}` : `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}, every result` },
          { id: 'roster', group: T, title: 'Roster', sub: `${(roster?.players ?? []).length} players` },
          { id: 'scoring', group: T, title: 'Scoring', sub: 'Week by week, against the league' },
          { id: 'report', group: T, title: 'Season report', sub: 'Core, dead weight, MVPs, draft class' },
          ...(isCur && kw.open ? [{ id: 'keepers', group: T, title: 'Keepers', sub: `Likely keepers and cuts for ${kw.cutYear}` }] : []),
          // one card for the trade outlook, the future and the picks; the old ?tab=future and ?tab=picks still land
          ...(isCur ? [{ id: 'outlook', group: T, title: 'Dynasty outlook', sub: 'What to buy and sell, the window, the picks' }, { id: 'future', at: 'outlook', group: T, title: 'Future', hidden: true }, { id: 'picks', at: 'outlook', group: T, title: 'Draft picks', hidden: true }] : []),
          { id: 'compare', group: T, title: 'Compare', sub: 'Against any other team' },
          { id: 'luck', group: A, title: 'Schedule luck', sub: lr ? `Luck ${signed(lr.luck, need([lr.wins + lr.ties / 2, lr.exp, lr.luck]))} wins, every schedule swap` : 'Expected wins, every schedule swap' },
          { id: 'lineups', group: A, title: 'Lineups', sub: isCur ? 'Lineup calls, continuity, this week’s NFL exposure' : 'Lineup calls, continuity, NFL exposure' },
          { id: 'continuity', at: 'lineups', group: A, title: 'Lineup continuity', hidden: true },
          { id: 'exposure', at: 'lineups', group: A, title: 'NFL exposure', hidden: true },
          { id: 'carry', group: A, title: 'Who carried', sub: 'Carry Index and how much rode on touchdowns' },
          { id: 'td', at: 'carry', group: A, title: 'Touchdowns', hidden: true },
          { id: 'oneplayer', group: A, title: 'One player away', sub: 'The one player who would have changed most' },
          { id: 'origins', group: A, title: 'How the roster was built', sub: 'Draft, trades, pickups and what they produced' },
          { id: 'waivers', at: 'origins', group: A, title: 'Waiver returns', hidden: true },
          { id: 'explore', group: A, title: 'More', sub: 'Heartbreak, churn, nemeses and more' },
        ];
        return <JumpCards items={items} label="Parts of this team page" />;
      })()}
      <JSection id="story" title={`${season} storylines`} eager>
        <TeamStories season={season} t={t} />
        {isCur && games.data && <ClinchTracker sd={sd} games={games.data.games} raw={games.data.raw} teamKey={t.key} />}
        {isCur && <TeamRanksCard t={t} />}
      </JSection>
      <JSection id="schedule" cap={640} capWhat="games" title="Schedule & results">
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
                <span className="mono">{g.final || me.points ? `${scorePair(me.points, opp.points)}` : 'upcoming'}</span>
              </>
            );
            return mid ? <Link key={g.id} to={matchupLink(g.season, g.weeks[0], mid)} className="sched-row">{row}</Link> : <div key={g.id} className="sched-row">{row}</div>;
          })}
          {!seasonGames && <Skeleton rows={4} />}
        </div>
      </JSection>
      <JSection id="roster" cap={760} capWhat="players" title="Roster">
        {isCur && <div className="p-pane"><PositionStrength t={t} /><RosterConstruction t={t} /></div>}
        <RosterRows t={t} sd={sd} players={players.data} wr={moves.data?.wr} />
        <RosterTable t={t} sd={sd} players={players.data} events={moves.data?.events} wr={moves.data?.wr} seasons={all.data?.seasons ?? [sd]} ir={roster?.reserve ?? []} taxi={roster?.taxi ?? []} />
      </JSection>
      <JSection id="scoring" title="Scoring">
        {seasonGames && <ScoringProfile t={t} sd={sd} games={seasonGames} wr={moves.data?.wr} players={players.data} />}
        <WeeklyTrend t={t} games={reg} />
      </JSection>
      <JSection id="report" cap={720} capWhat="Show the full season report" title="Season report">
        <div id="season-report"><Suspense fallback={<Skeleton rows={3} />}><TeamSeasonReport season={season} rid={t.rosterId} /></Suspense></div>
      </JSection>
      {isCur && kw.open && current.data && <JSection id="keepers" cap={760} capWhat="Show every likely keeper and cut" title="Keepers"><TeamKeepers t={t} cur={current.data} deadline={kw.deadline} /></JSection>}
      {/* the trade outlook, the dynasty window and the draft picks in one section (Dec 22, 2026) */}
      {isCur && <JSection id="outlook" cap={1200} capWhat="Show the whole dynasty outlook" title="Dynasty outlook">
        <SubPart id="outlook" title="Trade outlook" first><TeamBlockCard t={t} /><TeamOutlook t={t} /></SubPart>
        <SubPart id="future" title="Future" first={false}><div className="p-pane"><FutureOutlook t={t} /></div></SubPart>
        <SubPart id="picks" title="Draft picks" first={false}><div className="p-pane"><DraftCapital t={t} /></div></SubPart>
      </JSection>}
      <JSection id="compare" title="Compare">
        <TeamVs t={t} sd={sd} games={reg} />
        <TeamCompare t={t} sd={sd} games={reg} />
      </JSection>
      {ANALYTICS.map(({ id, title, parts }) => (
        <JSection key={id} id={id} title={title}>
          {parts.map(({ id: pid, title: pt, C }, i) => {
            const body = <Suspense fallback={<Skeleton rows={3} h={50} />}><C season={season} t={t} /></Suspense>;
            return parts.length === 1 ? <Fragment key={pid}>{body}</Fragment> : <SubPart key={pid} id={pid} title={pt} first={i === 0}>{body}</SubPart>;
          })}
        </JSection>
      ))}
      <JSection id="explore" cap={640} title="More about this franchise"><TeamExplore season={season} t={t} /></JSection>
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
      <div className="sechead"><h2>Players</h2><span className="eyebrow">{plural(rows.length, 'player')}</span></div>
      {!rows.length ? <div className="card empty">Sleeper didn’t send this roster’s players{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}.</div> : <DataTable rows={rows} rowKey={(r) => r.pid} initial={{ key: 'pts', dir: 'desc' }} cols={[
        { key: 'name', label: 'Player', value: (r) => r.name, render: (r) => <span><span className={`pos ${r.pos}`}>{r.pos || '?'}</span> <Link to={`/explore/player/${r.pid}`}>{r.name}</Link>{players?.[r.pid]?.injury_status && <span className="muted small" style={{ marginLeft: 6 }} title="Sleeper injury designation (not a roster slot)">· {players[r.pid].injury_status}</span>}</span> },
        { key: 'nfl', label: 'NFL', value: (r) => r.nfl, hideMobile: true, info: 'Current NFL team according to Sleeper.' },
        { key: 'status', label: 'Spot', value: (r) => r.status, info: 'Starter or bench in the current Sleeper lineup, plus IR slots.' },
        { key: 'pts', label: 'Pts', num: true, value: (r) => r.pts, render: (r) => num(r.pts), info: `Points scored while on this roster in ${sd.season}, starting or not.` },
        { key: 'started', label: 'Counted', num: true, value: (r) => r.started, render: (r) => num(r.started), info: 'Points that actually counted: scored in weeks he was in the starting lineup.' },
        { key: 'starts', label: 'Starts', num: true, value: (r) => r.starts, hideMobile: true, render: (r) => `${r.starts}/${r.weeks}`, info: 'Weeks started out of weeks on the roster this season.' },
        { key: 'age', label: 'Age', num: true, value: (r) => r.age ?? null, hideMobile: true, render: (r) => r.age ?? '—' },
        { key: 'acq', label: 'Acquired', value: (r) => r.acq.order, render: (r) => <span>{r.acq.id ? <Link to={`/explore/trade/${r.acq.id}`}>{r.acq.label}</Link> : r.acq.label}<span className="muted" style={{ display: 'block', fontSize: 11.5 }}>{r.acq.sub}</span></span>, info: 'The move that brought him to this manager. Players on 2022 Week 1 rosters with no earlier move are listed as the 2021 startup roster, since the 2021 draft happened outside Sleeper.' },
      ]} />}
    </section>
  );
}

/** Side by side with any other team: record, scoring, head-to-head, close games and roster strength.
 *  ?vs=<roster> (from the Compare page) opens with that team picked. */
function TeamVs({ t, sd, games }: { t: Team; sd: SeasonData; games: Game[] }) {
  const [sp] = useSearchParams();
  const vs = Number(sp.get('vs'));
  const [other, setOther] = useState<number | null>(() => (vs && vs !== t.rosterId && sd.teams.some((x) => x.rosterId === vs) ? vs : null));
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
    ['Record', (x) => x.rec, null], ['Overall rank', (x) => x.rank, 'lo'], ['Points for', (x) => num(x.pf), 'hi'], ['Points against', (x) => num(x.pa), null],
    ['Average score', (x) => num(x.avg), 'hi'], ['Best week', (x) => num(x.best), 'hi'], ['Worst week', (x) => num(x.worst), 'hi'], ['Weeks above median', (x) => x.above, 'hi'], ['Close games (under 10)', (x) => x.close, null],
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
  void all;
  return (
    <>
      <div className="sechead"><h3>Weekly scores</h3></div>
      <Bars label="Weekly scores for both teams" labels={weeks.map(String)} series={[{ name: teamPeopleLabel(t.people), color: 'var(--blue-2)', values: A }, { name: teamPeopleLabel(o.people), color: 'var(--orange, #f36032)', values: B }]} fmt={(v) => num(v)} />
      <BarKey items={[[teamPeopleLabel(t.people), 'var(--blue-2)'], [teamPeopleLabel(o.people), 'var(--orange, #f36032)']]} />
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
          <div key={r.w} className="vm" title={`Week ${r.w}: ${(r.mine != null ? num(r.mine) : undefined) ?? '—'} (median ${num(r.med)})`}>
            <i className={r.mine != null && r.mine >= r.med ? 'ok' : 'no'} style={{ height: `${((r.mine ?? 0) / max) * 100}%` }} />
            <b style={{ bottom: `calc(14px + ${r.med / max} * (100% - 14px))` }} />
            <span>{r.w}</span>
          </div>))}</div> : <div className="muted">No finished weeks yet.</div>}
        <div className="muted" style={{ fontSize: 12 }}>Bars are the team’s score; the line is that week’s league median. {rows.filter((r) => r.mine != null && r.mine >= r.med).length} of {plural(rows.length, 'week')} above it.</div>
      </section>
      <section className="card pad">
        <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Position strength</h3><Link to="/teams?tab=rosters" className="eyebrow">All teams ›</Link></div>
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


/** Weekly scores as bars, against the league median each week. */
function WeeklyTrend({ t, games }: { t: Team; games: Game[] }) {
  const weeks = [...new Set(games.filter((g) => g.final).map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const pts = weeks.map((w) => { const g = games.find((x) => x.weeks[0] === w && (x.a.key === t.key || x.b.key === t.key)); return g ? (g.a.key === t.key ? g.a.points : g.b.points) : null; });
  const med = weeks.map((w) => { const xs = games.filter((x) => x.weeks[0] === w).flatMap((x) => [x.a.points, x.b.points]).sort((a, b) => a - b); return xs.length ? (xs[Math.floor((xs.length - 1) / 2)] + xs[Math.ceil((xs.length - 1) / 2)]) / 2 : null; });
  if (weeks.length < 2) return null;
  const above = pts.filter((v, i) => v != null && med[i] != null && v > med[i]!).length;
  return (
    <section className="card pad" style={{ marginBottom: 12 }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Week by week</h3><span className="eyebrow">Beat the league median {above} of {weeks.length}</span></div>
      <Bars label="Weekly score compared with the league median" labels={weeks.map(String)} series={[{ name: 'Score', color: 'var(--blue-2)', values: pts }]} marks={med} markName="League median" colorFor={(_, i, v) => (med[i] != null && v >= med[i]! ? 'var(--ok, #1f8a57)' : 'var(--orange, #f36032)')} fmt={(v) => num(v)} />
      <p className="muted small" style={{ margin: 0 }}>Bars: their score each week, green when it beat the league median and orange when it fell short. Black line: the league median that week.</p>
    </section>
  );
}

/** The roster the way Sleeper lists it: starters by slot, then bench and IR (the GLDL has no taxi squad). */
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
      sub={[pos, p?.team ?? 'FA', p?.injury_status].filter(Boolean).join(' · ')} value={wr ? num(pts(pid)) : undefined} valueLabel={wr ? `${sd.season} pts` : undefined} />); };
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

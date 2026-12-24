import { TeamBlockCard } from '../components/TradeBlockBits';
import { TeamKeepers } from '../components/TeamKeepers';
import { useKeeperWindow } from '../lib/keeperWindow';
import { TeamOutlook } from '../components/TeamOutlook';
import { int, plural, ordinal, num, scorePair } from '../lib/format';
import { Suspense, lazy, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAll, useMoves, usePlayers, useRows } from './exploreData';
import { usePosRanks } from '../components/TeamDynasty';
import { useMyTeam } from '../lib/myTeam';
import { useAuth } from '../lib/auth';
import { DidYouKnow } from '../components/DidYouKnow';
import { playerName, playerPositions, type AllData } from '../lib/allData';
import { production, type MoveEvent, type WeekRoster, pickLabel } from '../lib/moves';
import { shortPeople, standings, teamPeopleLabel, type Game, type SeasonData, type Team, shortTeam } from '../lib/model';
import { More, DataTable, Num, Skeleton, TeamBadge, teamColor } from '../components/kit';
import { DataStatus } from '../components/ui';
import { gameHref, roundLabel } from '../lib/games';
import { arrived, useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import type { SPlayer } from '../lib/sleeper';
import { isFixtureMode } from '../lib/fixtures';
import { useValues } from './valueData';
import { teamStrength } from './Rosters';
import { PlayerCell, PlayerRow, Related } from '../components/nav';
import { ClinchTracker } from '../components/ClinchTracker';
import { TeamRanksCard } from '../components/teamRanks';
import { BarKey, Bars } from '../components/Bars';
import { Storylines, useSeasonStats, useStoryCtx } from '../components/Storylines';
import { JSection } from '../components/JumpCards';
import { PageTabs, tabFor, type PTab } from '../components/PageTabs';
import { Assessment, WhySeason } from '../components/Assessment';
import { RecordSpread } from '../components/Universe';
import { TeamInjuries } from '../components/Injuries';
import { TeamNemesis } from '../components/Nemesis';
import { TeamGm } from '../components/TeamGm';
import { mKey, mShort, useUniverse } from '../lib/gmData';
import { awardStories, forTeam, lineageOf, personStories, statTeamStories } from '../lib/stories';
import { TeamBombs } from '../components/TimeBombs';
import { DraftCapital, FutureOutlook, PositionStrength, RosterConstruction, ScoringProfile } from '../components/TeamDynasty';
import { TeamForm } from '../components/FormStrip';
import { ManagerShelf, TeamShelf } from '../components/Badges';

const KIND: Record<string, string> = { trade: 'Trade', waiver: 'Waiver claim', free_agent: 'Free agent', commissioner: 'Commissioner move', expansion_cut: '2026 expansion roster cut', offseason_cut: '2026 offseason cut (keeper cutdown and expansion)', draft: 'Draft', admin_pick: 'Administrative change', expansion: 'Supplemental draft (Feb 2026)' };

/** How a player came to this roster: latest add to it, or the 2021 startup roster as seen in 2022 Week 1. */
export function acquisition(pid: string, t: Team, events: MoveEvent[] | undefined, wr: WeekRoster[] | undefined, seasons: SeasonData[]) {
  const peopleOf = (season: string, rid: number) => seasons.find((s) => s.season === season)?.teams.find((x) => x.rosterId === rid)?.people ?? [];
  const mine = (season: string, rid: number | null) => rid != null && peopleOf(season, rid).some((p) => t.people.includes(p));
  const ev = [...(events ?? [])].reverse().find((e) => e.season <= t.season && e.legs.some((l) => l.asset === `player:${pid}` && mine(e.season, l.to)));
  if (ev) {
    if (ev.kind === 'import') return { label: 'Original roster', sub: '2021 startup · imported Jul 5, 2022', order: 202100 };
    if (ev.kind === 'expansion') return { label: 'Supplemental draft', sub: 'Feb 2026 · held in person', order: 202600 };
    const d = ev.kind === 'draft' && ev.draft ? ` ${pickLabel(ev.draft)}` : '';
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
    ['Roster moves', [[`/explore/churn?${q}&who=${who}`, 'Roster churn', 'Moves, tenure, style'], [`/explore/stash?${q}&who=${who}`, 'Stash tracker', 'Bench stashes and breakouts'], [`/explore/trades?owner=${who}`, 'Trades', 'Every trade, read six ways'], [`/explore/trades?tab=partners&who=${who}`, 'Trade partners', 'Who makes deals with this team']]],
    ['History', [...(t.people.length > 1 ? [[`/explore/manager/${who}`, 'Manager page', 'Every season, titles and records'] as [string, string, string]] : []), [`/explore/whatif-rosters?tab=title&season=${season}&team=${t.rosterId}`, 'Could he have won it all?', 'What would have had to go differently'], [`/explore/season/${season}`, `${season} season`, 'Standings, playoffs and awards'], [`/explore/heartbreak?${q}&who=${who}&tab=nem-against`, 'Fantasy nemeses', 'Players who always beat this team'], [`/explore/h2h?a=${who}`, 'Rivalry center', 'Every head-to-head'], [`/hall?tab=titles&part=graveyard&who=${who}`, 'Championship Graveyard', 'Best teams that fell short'], [`/time-machine?${q}&team=${r}`, 'Time Machine', 'This roster on any date'], [`/wrapped/${season}/${r}`, `${season} Wrapped`, 'The season in cards']]],
  ];
  return (
    <section className="tx">
      <div className="tx-grid">{groups.map(([g, items]) => <div key={g} className="tx-g"><h3>{g}</h3><p>{items.map(([to, title, sub]) => <Link key={to} to={to} title={sub}>{title}</Link>)}</p></div>)}</div>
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

const Career = lazy(() => import('./Explore').then((m) => ({ default: m.ManagerDepth })));
const CareerTop = lazy(() => import('./Explore').then((m) => ({ default: m.ManagerCareerTop })));
const Versus = lazy(() => import('./Explore').then((m) => ({ default: m.ManagerVersus })));
const Franchise = lazy(() => import('./Explore').then((m) => ({ default: m.FranchiseReport })));
const TeamSeasonReport = lazy(() => import('./AroundLeague').then((m) => ({ default: m.TeamSeasonReport })));
// the nine team analytics, each its own section (they load when you get near them)
const TA = (k: 'TeamLuck' | 'TeamLineups' | 'TeamCarry' | 'TeamTd' | 'TeamContinuity' | 'TeamExposure' | 'TeamOnePlayer' | 'TeamOrigins' | 'TeamWaivers') => lazy(() => import('./TeamAnalytics').then((m) => ({ default: m[k] })));
// The team analytics in fewer sections (Dec 22, 2026): a section's first part is the section itself; each later part
// keeps its old id (sec-<id>), so old links like ?tab=continuity still open it.
const PARTS: Record<string, { id: string; title: string; C: ReturnType<typeof TA> }[]> = {
  range: [{ id: 'luck', title: 'Everyone’s schedule', C: TA('TeamLuck') }],
  lineups: [{ id: 'lineups', title: 'Lineup calls', C: TA('TeamLineups') }, { id: 'continuity', title: 'Lineup continuity', C: TA('TeamContinuity') }, { id: 'exposure', title: 'NFL exposure', C: TA('TeamExposure') }],
  carry: [{ id: 'carry', title: 'Carry Index', C: TA('TeamCarry') }, { id: 'td', title: 'Touchdown dependency', C: TA('TeamTd') }, { id: 'oneplayer', title: 'One player away', C: TA('TeamOnePlayer') }],
  origins: [{ id: 'origins', title: 'Roster origins', C: TA('TeamOrigins') }, { id: 'waivers', title: 'Waiver returns', C: TA('TeamWaivers') }],
};
/** The team page's five tabs (Dec 23, 2026). Every section keeps its old name, so old links open the right tab. */
function teamTabs(cur: boolean, keepers: boolean): PTab[] {
  return [
    { id: 'overview', title: 'Overview', parts: [...(cur ? [{ id: 'assess', title: 'The short version' }] : []), { id: 'schedule', title: 'Schedule' }] },
    { id: 'roster', title: 'Roster', split: true, parts: [{ id: 'players', title: 'Players' }, ...(cur ? [{ id: 'strength', title: 'Strength & depth' }] : []), ...(keepers ? [{ id: 'keepers', title: 'Keepers' }] : []), { id: 'origins', title: 'How it was built', also: ['waivers'] }, { id: 'compare', title: 'Compare' }] },
    { id: 'performance', title: 'Performance', split: true, parts: [{ id: 'story', title: 'Storylines' }, ...(cur ? [{ id: 'ranks', title: 'League ranks' }] : []), { id: 'scoring', title: 'Scoring' }, { id: 'range', title: 'Schedule luck', also: ['luck'] }, { id: 'injuries', title: 'Injuries' }, { id: 'lineups', title: 'Lineups', also: ['continuity', 'exposure'] }, { id: 'carry', title: 'Who carried', also: ['td', 'oneplayer'] }, { id: 'report', title: 'Season report' }] },
    ...(cur ? [{ id: 'dynasty', title: 'Dynasty', parts: [{ id: 'outlook', title: 'Outlook' }, { id: 'future', title: 'The next few years' }, { id: 'picks', title: 'Draft picks' }] }] : []),
    { id: 'history', title: 'History', split: true, parts: [{ id: 'career', title: 'Career' }, { id: 'gm', title: 'Every decision', also: ['regret'] }, { id: 'seasons', title: 'Season by season' }, { id: 'best', title: 'Trophy case' }, { id: 'rivals', title: 'Rivals' }, { id: 'franchise', title: 'Franchise report' }, { id: 'explore', title: 'More' }] },
  ];
}
/** Where this team's starters rank at each position: the big numbers on the Overview (4.1). The same ranks as
 *  Roster, Strength & depth, which each one opens. */
function PosRanks({ t }: { t: Team }) {
  // the same ranks the short version quotes, so the two never disagree
  const P = usePosRanks(), me = P?.score.find((s) => s.rid === t.rosterId);
  if (!P || !me) return null;
  const n = P.score.length, rows = (['QB', 'RB', 'WR', 'TE'] as const).map((p) => ({ p, r: P.rk(p, 'st', (me[p] as { st: number }).st) }));
  return (
    <div className="posbig">
      <div className="posbig-g">{rows.map(({ p, r }) => <Link key={p} to="?tab=strength" className={r === 1 ? 'top' : r > n * 0.6 ? 'low' : ''} aria-label={`${p} starters: ${ordinal(r)} of ${n}`}><span className={`pos ${p}`}>{p}</span><b>{ordinal(r)}</b></Link>)}</div>
      <p className="muted small">Where his starters rank at each position, of {n} teams.</p>
    </div>
  );
}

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
  const kw = useKeeperWindow(current.data), { team } = useMyTeam(), { member } = useAuth();
  const sd = isCur ? current.data : all.data?.seasons.find((s) => s.season === season);
  const seasonGames: Game[] | undefined = isCur ? games.data?.games : all.data?.games.filter((g) => g.season === season);
  const t = sd?.teams.find((x) => String(x.rosterId) === rid);
  if (!sd || !t) return <><div className="pagehead"><h1>Team</h1></div><DataStatus states={[current, all]} />{(current.loading || all.loading) ? <Skeleton rows={6} /> : <div className="card empty">That team isn’t in this season.</div>}</>;
  const roster = sd.rosters.find((r) => r.roster_id === t.rosterId);
  const reg = seasonGames?.filter((g) => g.type === 'regular') ?? [];
  const st = standings(sd.teams, reg);
  const rank = seasonGames ? st.overall.findIndex((r) => r.team.key === t.key) + 1 : 0; // no place until the games are in
  const divRank = !seasonGames ? undefined : st.divs.find((d) => d.some((r) => r.team.key === t.key))?.findIndex((r) => r.team.key === t.key);
  // where this team's points sit in the league (1st = most)
  const pfRank = 1 + sd.teams.filter((x) => x.pf > t.pf).length, paRank = 1 + sd.teams.filter((x) => x.pa > t.pa).length;
  const lineage = all.data ? lineageOf(all.data, season, t.rosterId) : [], mine = (seasonGames ?? []).filter((g) => g.a.key === t.key || g.b.key === t.key);
  const analytics = (id: string) => PARTS[id].map(({ id: pid, title: pt, C }, i) => <SubPart key={pid} id={pid} title={pt} first={i === 0 && id !== 'range'}><Suspense fallback={<Skeleton rows={3} h={50} />}><C season={season} t={t} /></Suspense></SubPart>);
  return (
    <>
      <section className="team-band" data-crumb={`${teamPeopleLabel(t.people)} ${season}`} style={{ ['--team' as string]: teamColor(t.people) }}>
        <div className="team-band-top"><span>{t.teamName}{t.division ? `, Division ${t.division}` : ''}</span><DataStatus states={[current, all]} /></div>
        <div className="team-band-name"><TeamBadge people={t.people} size="lg" /><h1>{t.people.length > 1 ? shortPeople(t.people) : teamPeopleLabel(t.people)}</h1></div>
        <SeasonsOf t={t} season={season} seasons={all.data?.seasons} />
      </section>
      <div className="team-strip">
        <div><b>{t.wins}–{t.losses}{t.ties ? `–${t.ties}` : ''}</b><span>record</span></div>
        <div><b>{rank ? ordinal(rank) : '—'}</b><span>{divRank != null && divRank >= 0 ? `${ordinal(divRank + 1)} in division` : 'overall'}</span></div>
        <div><b><Num value={t.pf} /></b><span>points, {ordinal(pfRank)}</span></div>
        <div><b><Num value={t.pa} /></b><span>against, {ordinal(paRank)}</span></div>
      </div>
      <PageTabs tabs={teamTabs(isCur, isCur && kw.open)} alias={{ construction: 'origins', dynasty: 'outlook' }} label={`${teamPeopleLabel(t.people)}, ${season}`} extra={<>{isCur && team?.rosterId === t.rosterId && <Link to="/trade-center" className="ptab-link">Front Office</Link>}<Link to={`/wrapped/${season}/${t.rosterId}`} className="ptab-link">Wrapped</Link></>}>
        {/* ---- overview ---- */}
        {isCur && <JSection id="assess" title="The short version" eager><Assessment t={t} /><PosRanks t={t} /></JSection>}
        <JSection id="story" title={isCur && (!seasonGames || mine.some((g) => !g.final)) ? `${season} so far` : `${season} in short`} eager>
          <TeamForm t={t} games={seasonGames ?? []} />
          <WhySeason season={season} t={t} />
          <TeamStories season={season} t={t} />
          {isCur && games.data && <ClinchTracker sd={sd} games={games.data.games} teamKey={t.key} />}
          <TeamShelf sd={sd} rid={t.rosterId} isCurrent={isCur} />
        </JSection>
        <JSection id="schedule" title="Schedule & results">
          <div className="card">
            {mine.map((g) => {
              const me = g.a.key === t.key ? g.a : g.b, opp = g.a.key === t.key ? g.b : g.a, res = g.final ? (me.points > opp.points ? 'W' : me.points < opp.points ? 'L' : 'T') : '';
              return <Link key={g.id} to={gameHref(g)} className="sched-row tight">
                <span className="sr-w">{g.weeks.join('–')}</span><TeamBadge people={opp.people} size="sm" />
                <span className="sr-n"><b>{shortTeam(opp.people)}</b>{g.type !== 'regular' && <small>{roundLabel(g)}{g.weeks.length > 1 ? ', two weeks' : ''}</small>}</span>
                <span className={`res ${res}`}>{res}</span><span className="sr-s">{g.final || me.points ? scorePair(me.points, opp.points) : 'to play'}</span>
              </Link>;
            })}
            {!seasonGames && <Skeleton rows={4} />}
          </div>
        </JSection>
        {isCur && <JSection id="ranks" title="League ranks"><TeamRanksCard t={t} />{team === t && !member?.person_id && <p className="small muted">This is your team on this device. <Link to="/my?change=1">Change it</Link></p>}</JSection>}
        {/* ---- roster ---- */}
        <JSection id="players" title="Players">
          <RosterRows t={t} sd={sd} players={players.data} wr={moves.data?.wr} />
          <Fold2 what="Points, starts and how each player got here"><RosterTable t={t} sd={sd} players={players.data} events={moves.data?.events} wr={moves.data?.wr} seasons={all.data?.seasons ?? [sd]} ir={roster?.reserve ?? []} taxi={roster?.taxi ?? []} /></Fold2>
        </JSection>
        {isCur && <JSection id="strength" title="Strength & depth"><div className="p-pane"><PositionStrength t={t} /><RosterConstruction t={t} /></div></JSection>}
        {isCur && kw.open && current.data && <JSection id="keepers" cap={760} capWhat="Show every likely keeper and cut" title="Keepers"><TeamKeepers t={t} cur={current.data} deadline={kw.deadline} /></JSection>}
        <JSection id="origins" title="How the roster was built">{analytics('origins')}</JSection>
        <JSection id="compare" title="Compare">
          <TeamVs t={t} sd={sd} games={reg} />
          <TeamCompare t={t} sd={sd} games={reg} />
        </JSection>
        {/* ---- performance ---- */}
        <JSection id="scoring" title="Scoring">
          {seasonGames && <ScoringProfile t={t} sd={sd} games={seasonGames} players={players.data} />}
          <WeeklyTrend t={t} games={reg} />
        </JSection>
        <JSection id="range" title="Schedule luck"><TeamRange season={season} t={t} />{analytics('range')}</JSection>
        <JSection id="injuries" title="Injuries"><TeamInjuries season={season} rid={t.rosterId} /></JSection>
        <JSection id="lineups" title="Lineups">{analytics('lineups')}</JSection>
        <JSection id="carry" title="Who carried">{analytics('carry')}</JSection>
        <JSection id="report" cap={720} capWhat="Show the full season report" title="Season report">
          <div id="season-report"><Suspense fallback={<Skeleton rows={3} />}><TeamSeasonReport season={season} rid={t.rosterId} /></Suspense></div>
        </JSection>
        {/* ---- dynasty ---- */}
        {isCur && <JSection id="outlook" title="Dynasty outlook"><TeamOutlook t={t} /><Suspense fallback={null}><TeamBombs rosterId={t.rosterId} people={t.people} /></Suspense><TeamBlockCard t={t} /></JSection>}
        {isCur && <JSection id="future" title="The next few years"><div className="p-pane"><FutureOutlook t={t} /></div></JSection>}
        {isCur && <JSection id="picks" title="Draft picks"><div className="p-pane"><DraftCapital t={t} /></div></JSection>}
        {/* ---- history ---- */}
        <JSection id="career" title={`${teamPeopleLabel(t.people)}: career`}><Suspense fallback={<Skeleton rows={3} />}><CareerTop id={t.people[0]} /></Suspense>{t.people.length === 1 && <p className="small" style={{ marginBottom: 0 }}><Link to={`/explore/manager/${t.people[0]}?view=full`}>The full career page, season by season ›</Link></p>}</JSection>
        <JSection id="gm" title="Every decision"><TeamGm people={t.people} /><TeamNemesis m={mKey(t.people)} /></JSection>
        <JSection id="seasons" title="Season by season">
          {lineage.length > 0 && <p>Franchise lineage: {lineage.map((x, i) => <span key={i}>{i ? '; before that it was ' : 'took over '}<Link to={`/explore/manager/${x.people[0]}`}>{teamPeopleLabel(x.people as never)}</Link>’s{i ? '' : ' roster'} ({x.from === x.to ? x.from : `${x.from}–${x.to}`})</span>)}. Records stay with the manager.</p>}
          <TeamSeasons t={t} season={season} all={all.data} />
        </JSection>
        <JSection id="best" title="Trophy case"><ManagerShelf person={t.people[0]} /><Suspense fallback={<Skeleton rows={3} />}><Career id={t.people[0]} season="all" all={all.data} /></Suspense><DidYouKnow who={t.people[0]} /></JSection>
        <JSection id="rivals" title="Rivals"><TeamRivals t={t} games={all.data?.games} /><h3 style={{ marginTop: 16 }}>Versus everyone, all-time</h3><Suspense fallback={null}><Versus id={t.people[0]} /></Suspense></JSection>
        <JSection id="franchise" title="Franchise report"><Suspense fallback={<Skeleton rows={4} />}><Franchise id={t.people[0]} /></Suspense></JSection>
        <JSection id="explore" title="More about this franchise"><TeamExplore season={season} t={t} /></JSection>
      </PageTabs>
      <TeamRelated t={t} season={season} />
    </>
  );
}

/** Where to go next. The History tab ends with its own, longer list, so nothing is offered twice there. */
function TeamRelated({ t, season }: { t: Team; season: string }) {
  const [sp] = useSearchParams(); if (tabFor(teamTabs(false, false), sp.get('tab')).id === 'history') return null;
  return <Related items={[
    // a solo manager's career is this page's History tab now; co-managers still have pages of their own
    ...(t.people.length > 1 ? [{ to: `/explore/manager/${t.people[0]}`, title: 'Manager page', sub: 'Every season, titles and records' }] : [{ to: `/team/${season}/${t.rosterId}?tab=history`, title: 'Career & history', sub: 'Every season, titles and records' }]),
    { to: `/explore/season/${season}`, title: `${season} season`, sub: 'Standings, playoffs and awards' },
    { to: `/explore/trades?owner=${t.people[0]}`, title: 'Trades', sub: 'Every trade and what each side got' },
    { to: `/wrapped/${season}/${t.rosterId}`, title: `${season} Wrapped`, sub: 'The season in cards' },
  ]} />;
}

/** A second view of the same players, drawn when it's asked for. */
function Fold2({ what, children }: { what: string; children: React.ReactNode }) { const [open, setOpen] = useState(false); return <details className="fold2" onToggle={(e) => setOpen(e.currentTarget.open)}><summary>{what}</summary>{open && children}</details>; }
/** The manager's other seasons, one tap away from the header. */
function SeasonsOf({ t, season, seasons }: { t: Team; season: string; seasons?: SeasonData[] }) {
  const l = (seasons ?? []).flatMap((s) => { const x = s.teams.find((y) => y.people.some((p) => t.people.includes(p))); return x ? [{ s: s.season, r: x.rosterId }] : []; }); if (l.length < 2) return <div className="team-band-yrs"><span className="on">{season}</span></div>;
  return <nav className="team-band-yrs" aria-label="Seasons">{l.map((x) => <Link key={x.s} to={`/team/${x.s}/${x.r}`} className={x.s === season ? 'on' : ''} aria-current={x.s === season ? 'page' : undefined}>{x.s}</Link>)}</nav>;
}
/** The record against every record the season could have had. */
function TeamRange({ season, t }: { season: string; t: Team }) {
  const u = useUniverse(season), who = mShort(mKey(t.people)); if (!u.data) return u.loading ? <Skeleton rows={3} /> : null;
  return <><RecordSpread u={u.data} id={String(t.rosterId)} name={who} /><p className="ta-more"><Link to={`/explore/whatif-rosters?tab=alt&season=${season}&who=${t.people[0]}`}>Play a different {season} ›</Link><Link to={`/teams?tab=luck&luck-tab=ranks&season=${season}`}>Every team’s luck ›</Link></p></>;
}
/** Every season this manager has had, newest first, and how each one ended. */
function TeamSeasons({ t, season, all }: { t: Team; season: string; all?: AllData }) {
  const hist = useRows(all), cur = useLeague().current.data?.season, isP = (p: readonly string[]) => p.some((x) => t.people.includes(x as never));
  const end = (s: string, rid: number) => { const h = hist.find((x) => x.season === s); if (h?.champions.some((c) => isP(c.people))) return 'Champion'; if (h?.runnerUp && isP(h.runnerUp.people)) return 'Runner-up'; if (h?.bottom && isP(h.bottom.people)) return 'Last place'; const gs = (all?.games ?? []).filter((g) => g.season === s), po = gs.some((g) => g.type === 'playoff' && (g.a.rosterId === rid || g.b.rosterId === rid)); return po ? 'Playoffs' : s === cur && !gs.some((g) => g.type === 'playoff') ? 'In progress' : 'Missed the playoffs'; };
  const rows = (all?.seasons ?? []).flatMap((s) => { const x = s.teams.find((y) => y.people.some((p) => t.people.includes(p))); return x ? [{ s: s.season, x, pf: 1 + s.teams.filter((y) => y.pf > x.pf).length, end: end(s.season, x.rosterId) }] : []; }); if (!rows.length) return <Skeleton rows={3} />;
  return <><div className="tbl-wrap card"><table className="tbl"><thead><tr><th>Season</th><th className="num">Record</th><th className="num">Points</th><th>Finish</th></tr></thead><tbody>{rows.map((r) => <tr key={r.s} className={r.s === season ? 'me' : ''}><td><Link to={`/team/${r.s}/${r.x.rosterId}`}><b>{r.s}</b></Link><span className="sub hide-m2">{r.x.teamName}</span></td><td className="num">{r.x.wins}–{r.x.losses}{r.x.ties ? `–${r.x.ties}` : ''}</td><td className="num">{num(r.x.pf)} <span className="muted">{ordinal(r.pf)}</span></td><td>{r.end === 'Champion' ? <span className="tag tc-ok">{r.end}</span> : r.end}</td></tr>)}</tbody></table></div><p className="ta-more"><Link to={`/explore/manager/${t.people[0]}`}>Titles, playoffs and records ›</Link></p></>;
}
/** Head-to-head with everyone he has played most. */
function TeamRivals({ t, games }: { t: Team; games?: Game[] }) {
  const m = new Map<string, { people: string[]; w: number; l: number; po: number; pd: number }>(); for (const g of games ?? []) { if (!g.final || g.a.points === g.b.points) continue; const me = [g.a, g.b].find((s) => s.people.some((p) => t.people.includes(p as never))); if (!me) continue; const op = me === g.a ? g.b : g.a, k = mKey(op.people), r = m.get(k) ?? { people: op.people, w: 0, l: 0, po: 0, pd: 0 }; if (me.points > op.points) r.w++; else r.l++; if (g.type === 'playoff') r.po++; r.pd += me.points - op.points; m.set(k, r); }
  const rows = [...m.values()].sort((a, b) => b.w + b.l - (a.w + a.l) || b.po - a.po); if (!rows.length) return games ? <div className="card empty">No finished games yet.</div> : <Skeleton rows={3} />;
  return <More first={6} step={20} className="card">{rows.map((r) => <Link key={mKey(r.people)} className="sched-row tight" to={`/explore/h2h?a=${t.people[0]}&b=${r.people[0]}`}><TeamBadge people={r.people} size="sm" /><span className="sr-n"><b>{shortTeam(r.people as never)}</b><small>{r.pd >= 0 ? '+' : '−'}{num(Math.abs(r.pd))} points{r.po ? `, ${plural(r.po, 'playoff game')}` : ''}</small></span><span className={`sr-s ${r.w > r.l ? 'sr-up' : r.w < r.l ? 'sr-dn' : ''}`}><b>{r.w}–{r.l}</b></span></Link>)}</More>;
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
        { key: 'name', label: 'Player', value: (r) => r.name, render: (r) => <PlayerCell pid={r.pid} name={r.name} pos={r.pos} line={r.nfl} hurt={players?.[r.pid]?.injury_status} /> },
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
            <div key={p}><span className={`pos ${p}`}>{p}</span><b>{me.rank[p]}<small>/{str!.length}</small></b><span className="muted">{int(me.pos[p].start)} starters · {me.pos[p].n} rostered</span></div>
          ))}</div>
        ) : <div className="muted">Needs current rosters and Sleeper stats.</div>}
        <div className="muted" style={{ fontSize: 12 }}>Rank by the estimated value of the players this team would start at each spot.</div>
      </section>
    </div>
  );
}


/** Weekly scores as bars, against the league median each week or the same manager's other seasons. */
function WeeklyTrend({ t, games }: { t: Team; games: Game[] }) {
  const all = useAll().data, [cmp, setCmp] = useState(''), of = (gs: Game[], key: (x: Game['a']) => boolean, w: number) => { const g = gs.find((x) => x.weeks[0] === w && x.weeks.length === 1 && (key(x.a) || key(x.b))); return g ? (key(g.a) ? g.a.points : g.b.points) : null; };
  const weeks = [...new Set(games.filter((g) => g.final).map((g) => g.weeks[0]))].sort((a, b) => a - b), season = games[0]?.season;
  const pts = weeks.map((w) => of(games, (x) => x.key === t.key, w));
  const med = weeks.map((w) => { const xs = games.filter((x) => x.weeks[0] === w).flatMap((x) => [x.a.points, x.b.points]).sort((a, b) => a - b); return xs.length ? (xs[Math.floor((xs.length - 1) / 2)] + xs[Math.ceil((xs.length - 1) / 2)]) / 2 : null; });
  const others = useMemo(() => (all?.seasons ?? []).filter((s) => s.season !== season).flatMap((s) => { const o = s.teams.find((x) => x.people.some((p) => t.people.includes(p))), gs = o ? all!.games.filter((g) => g.season === s.season && g.type === 'regular' && g.final) : []; return o && gs.length ? [{ season: s.season, rid: o.rosterId, gs }] : []; }).sort((a, b) => Number(b.season) - Number(a.season)), [all, season, t.people]);
  if (weeks.length < 2) return null;
  const o = others.find((x) => x.season === cmp), marks = o ? weeks.map((w) => of(o.gs, (x) => x.rosterId === o.rid, w)) : med, both = pts.filter((v, i) => v != null && marks[i] != null).length, above = pts.filter((v, i) => v != null && marks[i] != null && v > marks[i]!).length, name = o ? `${o.season} score` : 'League median';
  return (
    <section className="card pad" style={{ marginBottom: 12 }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Week by week</h3><span className="eyebrow">{o ? `Outscored ${o.season} in` : 'Beat the league median'} {above} of {both}</span></div>
      <Bars label={`Weekly score compared with the ${o ? `same week in ${o.season}` : 'league median'}`} labels={weeks.map(String)} series={[{ name: 'Score', color: 'var(--blue-2)', values: pts }]} marks={marks} markName={name} colorFor={(_, i, v) => (marks[i] != null && v >= marks[i]! ? 'var(--ok, #1f8a57)' : 'var(--orange, #f36032)')} fmt={(v) => num(v)} />
      <p className="muted small wt-key"><label>Black line <select aria-label="Compare the weeks with" value={cmp} onChange={(e) => setCmp(e.target.value)}><option value="">League median</option>{others.map((x) => <option key={x.season} value={x.season}>{shortTeam(t.people)} in {x.season}</option>)}</select></label> Green weeks beat it, orange fell short.</p>
    </section>
  );
}

/** The roster the way Sleeper lists it: starters by slot, then bench and IR (the GLDL has no taxi squad). */
function RosterRows({ t, sd, players, wr }: { t: Team; sd: SeasonData; players?: Record<string, SPlayer>; wr?: WeekRoster[] }) {
  const r = sd.rosters.find((x) => x.roster_id === t.rosterId), names = arrived(usePlayers());
  if (!r) return null;
  if (!names) return <Skeleton rows={8} h={52} />;
  const slots = (sd.league.roster_positions ?? []).filter((s) => s !== 'BN');
  const pts = (pid: string) => (wr ?? []).filter((w) => w.season === sd.season && w.roster === t.rosterId).reduce((a, w) => a + (w.pp[pid] ?? 0), 0);
  const starters = (r.starters ?? []).filter((x) => x && x !== '0');
  const ir = r.reserve ?? [], taxi = r.taxi ?? [];
  const bench = (r.players ?? []).filter((x) => !starters.includes(x) && !ir.includes(x) && !taxi.includes(x));
  if (!starters.length && !bench.length && !ir.length && !taxi.length) return null;
  const row = (pid: string, slot?: string) => { const p = players?.[pid]; const pos = playerPositions(players, pid)[0] ?? ''; return (
    <PlayerRow key={pid + (slot ?? '')} pid={pid} name={playerName(players, pid)} pos={pos} slot={slot}
      sub={[slot && slot !== pos ? pos : '', p?.team ?? 'free agent', p?.injury_status?.toLowerCase() === 'ir' ? 'IR' : p?.injury_status?.toLowerCase()].filter(Boolean).join(', ')} value={wr ? num(pts(pid)) : undefined} />); };
  const group = (title: string, ids: string[], slotFor?: (i: number) => string | undefined) => ids.length ? <><div className="prow-group"><span>{title}, {ids.length}</span>{wr && <small>{sd.season} points</small>}</div>{ids.map((pid, i) => row(pid, slotFor?.(i)))}</> : null;
  return (
    <section className="card" style={{ marginBottom: 12 }}>
      {group('Starters', starters, (i) => slots[i])}
      {group('Bench', bench)}
      {group('Injured reserve', ir, () => 'IR')}
      {group('Taxi', taxi)}
      <p className="muted small" style={{ margin: 0, padding: '8px 12px' }}>Points scored while on this team. Starters are the lineup Sleeper has set now.</p>
    </section>
  );
}

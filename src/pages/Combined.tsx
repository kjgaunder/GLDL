// Combined pages (Dec 2026, second round): tools that answered the same question now share one page, each as a
// section under jump cards. Each hosted page keeps its own tabs and filters (its tab under its own address key);
// the old addresses open the right section (src/components/ToSection.tsx, ToPart).
import { repeatsMenu, useMenuNames } from '../components/hubs';
import { lazy, Suspense, useEffect, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { JSection } from '../components/JumpCards';
import { PageTabs } from '../components/PageTabs';
import { Embedded } from '../components/nav';
import { Skeleton } from '../components/kit';
import { liveParams } from '../lib/query';

const named = (load: () => Promise<Record<string, unknown>>, n: string) => lazy(() => load().then((m) => ({ default: m[n] as ComponentType })));
const KickoffPlanner = lazy(() => import('./KickoffPlanner'));
const BoomBust = lazy(() => import('./BoomBust'));
const Weather = lazy(() => import('./Weather'));
const League = lazy(() => import('./League'));
const PlayoffPicture = lazy(() => import('./PlayoffPicture'));
const Brackets = lazy(() => import('./Brackets'));
const AroundLeague = lazy(() => import('./AroundLeague'));
const RecapPage = lazy(() => import('./RecapPage'));
const TdDependency = lazy(() => import('./TdDependency'));
const BonusTracker = lazy(() => import('./BonusTracker'));
const Drafts = named(() => import('./Insights'), 'Drafts');
const PickTrail = lazy(() => import('./PickTrail'));
const StillOnBoard = lazy(() => import('./StillOnBoard'));
const Trades = named(() => import('./Insights'), 'Trades');
const TradePartners = lazy(() => import('./TradePartners'));
const Records = named(() => import('./Explore'), 'Records');
const ScoreRecords = lazy(() => import('./ScoreRecords'));
const RecordWatch = lazy(() => import('./RecordWatch'));
const SeasonBook = named(() => import('./HallOfFame'), 'HallRecordBook');
const ChampionshipDNA = lazy(() => import('./ChampionshipDNA'));
const Graveyard = lazy(() => import('./Graveyard'));
const ByeEffect = lazy(() => import('./ByeEffect'));
const LeagueRegrets = named(() => import('../components/Regrets'), 'LeagueRegrets');
const WhatIfRosters = lazy(() => import('./WhatIfRosters'));
const OnePlayerAway = lazy(() => import('./OnePlayerAway'));
const CouldIHaveWon = lazy(() => import('./CouldIHaveWon'));
const WhatIfPage = lazy(() => import('./WhatIfPage'));
// third round (Dec 22, 2026)
const DynastyPower = named(() => import('../components/teamRanks'), 'DynastyPower');
const Rosters = lazy(() => import('./Rosters'));
const UsagePage = lazy(() => import('./Usage'));
const Scores = lazy(() => import('./Scores'));
const ScoreCorrections = lazy(() => import('./ScoreCorrections'));
const NextSeason = lazy(() => import('./NextSeason'));
const Picks = lazy(() => import('./Picks'));
const Trivia = lazy(() => import('./Trivia'));
const PlayersHub = lazy(() => import('./Players'));
const NewsPage = lazy(() => import('./News'));
const ValuesPage = lazy(() => import('./ValuesPage'));
const PositionalMonopoly = lazy(() => import('./PositionalMonopoly'));
const PlayerStats = lazy(() => import('./PlayerStats'));
const Splits = lazy(() => import('./Splits'));
const ShareCenter = lazy(() => import('./ShareCenter'));
const FreeAgents = lazy(() => import('./FreeAgents'));
const WaiverReturns = lazy(() => import('./WaiverReturns'));
const Moves = named(() => import('./Insights'), 'Moves');
const Butterfly = lazy(() => import('./Butterfly'));
const Proposals = named(() => import('./Owners'), 'Proposals');
const Vote = named(() => import('./Owners'), 'Vote');
const Meeting = lazy(() => import('./Meeting'));
// fourth round (Dec 22, 2026)
const CarryIndex = lazy(() => import('./CarryIndex'));
const LineupContinuity = lazy(() => import('./LineupContinuity'));
const Exposure = lazy(() => import('./Exposure'));
const Power = named(() => import('./Insights'), 'Power');
const Odds = named(() => import('./Insights'), 'Odds');
const ScheduleLuck = lazy(() => import('./ScheduleLuck'));
const ComparePlayers = lazy(() => import('./ComparePlayers'));
const CompareHub = lazy(() => import('./CompareHub'));
const TradeFinder = lazy(() => import('./TradeFinder'));
const TradeLab = lazy(() => import('./TradeLab'));
const Planner = lazy(() => import('./Planner'));
const TradeBlock = lazy(() => import('./TradeBlock'));
const AlternateSeasons = named(() => import('../components/Universe'), 'AlternateSeasons');
const ExpectedTitles = named(() => import('../components/Universe'), 'ExpectedTitles');
const TimeBombs = lazy(() => import('../components/TimeBombs'));
const LeagueInjuries = named(() => import('../components/Injuries'), 'LeagueInjuries');

export interface Part {
  id: string; title: string; /** the tab's name, when the title is long */ tab?: string; sub: string; embed: string;
  /** the hosted page (lazy) or, for a part that isn't a whole page, what to show */
  page?: LazyExoticComponent<ComponentType>; node?: ReactNode;
  /** the old page's own tab keys: an old link to this address with ?tab=<one of them> opens that tab in this part */
  oldTabs?: string[];
}
function Head({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  const dup = repeatsMenu(title, useMenuNames());
  return <div className={`pagehead ${dup ? 'dup' : ''}`}><div><div className="eyebrow">{eyebrow}</div><h1 className={dup ? 'sr-phone' : undefined}>{title}</h1><p className="muted intro">{intro}</p></div></div>;
}
/** An old link that named the hosted page's own tab (?tab=watch on the waiver wire) moves it to the part's own key. */
function useOldTabs(parts: Part[], param: string) {
  const [sp, setSp] = useSearchParams();
  const t = sp.get(param);
  useEffect(() => {
    if (!t || parts.some((p) => p.id === t)) return;
    const part = parts.find((p) => p.oldTabs?.includes(t));
    if (!part) return;
    setSp((prev) => { const n = liveParams(prev); n.set(`${part.embed}-tab`, t); n.set(param, part.id); return n; }, { replace: true });
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** One tab for each part, with only the open one on the page (Dec 23, 2026: these were one long scroll under jump
 *  cards). A combined page is a head and this; a page's own tab can hold it too (Draft Central's History), naming the
 *  part in another address key. Every old link still opens its part. */
export function CombinedParts({ label, parts, param = 'tab', alias }: { label: string; parts: Part[]; param?: string; /** old tab names → the tab that holds them now */ alias?: Record<string, string> }) {
  useOldTabs(parts, param);
  return (
    <PageTabs label={label} param={param} alias={alias} tabs={parts.map((p) => ({ id: p.id, title: p.tab ?? p.title, parts: [{ id: p.id, title: p.tab ?? p.title }] }))}>
      {parts.map((p) => {
        const Page = p.page;
        return (
          <JSection key={p.id} id={p.id} title={p.title} eager>
            {Page ? <Embedded name={p.embed} tabs><Suspense fallback={<Skeleton rows={4} />}><Page /></Suspense></Embedded> : p.node}
          </JSection>
        );
      })}
    </PageTabs>
  );
}
/** One combined page: a head, then a tab for each hosted page. */
function CombinedPage({ eyebrow, title, intro, parts, alias }: { eyebrow: string; title: string; intro: string; parts: Part[]; alias?: Record<string, string> }) {
  return <>
    <Head eyebrow={eyebrow} title={title} intro={intro} />
    <CombinedParts label={`Parts of ${title}`} parts={parts} alias={alias} />
  </>;
}

/** Players · Start or sit: the kickoff planner, boom-or-bust chances and the weather at every game. */
export function StartSitPage() {
  return <CombinedPage eyebrow="Players" title="Start or sit" intro="Kickoffs, chances and weather for this week’s lineup." parts={[
    { id: 'kickoff', title: 'Kickoff planner', sub: 'Flex spots, late swaps, auto-subs', page: KickoffPlanner, embed: 'kick' },
    { id: 'boom', title: 'Boom or bust', sub: 'Chances to beat or miss projections', page: BoomBust, embed: 'boom' },
    { id: 'weather', title: 'Game day weather', sub: 'Wind, rain and snow at kickoff', page: Weather, embed: 'wx' },
  ]} />;
}

/** League · Standings & playoffs: the table, the playoff picture and the bracket. */
export function StandingsPage() {
  return <CombinedPage eyebrow="League" title="Standings & playoffs" intro="Who’s in, who’s out, and what it takes." parts={[
    { id: 'standings', title: 'Standings', sub: 'Records, divisions, the full table', page: League, embed: 'std' },
    { id: 'picture', title: 'Playoff picture', sub: 'Who’s in, scenarios, who to root for', page: PlayoffPicture, embed: 'pic' },
    { id: 'bracket', title: 'Bracket', sub: 'Every playoff and Toilet Bowl game', page: Brackets, embed: 'brk' },
  ]} />;
}

/** League · Stories: the season's storylines and awards, and each week's recap. */
export function StoriesPage() {
  return <CombinedPage eyebrow="League" title="Around the League" intro="The season’s stories, awards and weekly recaps." parts={[
    { id: 'around', title: 'Season stories', sub: 'Storylines, awards, season reports', page: AroundLeague, embed: 'ard' },
    { id: 'recap', title: 'Weekly recap', sub: 'Every game, League Wrap, the week’s awards', page: RecapPage, embed: 'recap' },
  ]} />;
}

/** League · Team analytics (fourth round): how each team's points were built. The Carry Index, How points were scored
 *  (touchdowns and the 50+ yard bonus, under their old part names), Lineup continuity and NFL exposure. */
export function AnalyticsPage() {
  return <CombinedPage eyebrow="League" title="Team analytics" intro="How each team’s points were really made." parts={[
    { id: 'carry', title: 'Carry Index', sub: 'Who carried each team, and how much', page: CarryIndex, embed: 'carry' },
    { id: 'td', title: 'Touchdowns', sub: 'TD share, with and without TDs, simulator', page: TdDependency, embed: 'td' },
    { id: 'bonus', title: '50+ yard bonus', sub: 'Every long-TD bonus and the games it decided', page: BonusTracker, embed: 'bonus' },
    { id: 'continuity', title: 'Lineup continuity', sub: 'Weekly changes, core players, league ranks', page: LineupContinuity, embed: 'cont' },
    { id: 'exposure', title: 'NFL exposure', sub: 'Which NFL teams a lineup leans on', page: Exposure, embed: 'expo' },
  ]} />;
}

/** Draft Central's History tab (Dec 22, 2026): each first round, every class, where each pick went, and who was still
 *  on the board. The part is named by ?part= (the page's own ?tab= is History). */
export function DraftHistoryParts({ firsts }: { firsts: ReactNode }) {
  return <CombinedParts label="Parts of draft history" param="part" parts={[
    { id: 'firsts', title: 'First rounds', sub: 'Each first round and what it’s worth now', node: firsts, embed: 'firsts' },
    { id: 'classes', title: 'Draft classes', sub: 'Every pick, grades, steals and busts', page: Drafts, embed: 'drafts' },
    { id: 'trail', title: 'Pick trail', sub: 'Where each pick went, by owner', page: PickTrail, embed: 'trail' },
    { id: 'board', title: 'Still on the board', sub: 'Who was available after each pick', page: StillOnBoard, embed: 'board' },
  ]} />;
}

/** The second round's Draft history page; its address opens Draft Central's History tab now. */
export function DraftHistoryPage() {
  return <CombinedPage eyebrow="Front Office" title="Draft history" intro="Every class, every pick, and who was still on the board." parts={[
    { id: 'classes', title: 'Draft classes', sub: 'Every pick, grades, steals and busts', page: Drafts, embed: 'drafts' },
    { id: 'trail', title: 'Pick trail', sub: 'Where each pick went, by owner', page: PickTrail, embed: 'trail' },
    { id: 'board', title: 'Still on the board', sub: 'Who was available after each pick', page: StillOnBoard, embed: 'board' },
  ]} />;
}

/** Front Office · Trades & moves: every trade and who trades with whom, every other move, and what each one set off. */
export function TradeHistoryPage() {
  return <CombinedPage eyebrow="Front Office" title="Trades & moves" intro="Every deal, and what it turned into." parts={[
    { id: 'history', title: 'Every trade', sub: 'Results, winners, trade trees', page: Trades, embed: 'trades' },
    { id: 'partners', title: 'Trade partners', sub: 'Who trades with whom, repeat deals', page: TradePartners, embed: 'partners' },
    { id: 'moves', title: 'All moves', sub: 'Every claim, add, drop and trade', page: Moves, embed: 'mv' },
    { id: 'butterfly', title: 'Butterfly Effect', sub: 'Follow a move forward', page: Butterfly, embed: 'bf' },
  ]} />;
}

/** History · the record book: all-time records, score records, records in reach and season by season. */
export function RecordBookPage() {
  return <CombinedPage eyebrow="History" title="Record book" intro="The best and worst of every GLDL season." parts={[
    { id: 'book', title: 'All-time records', sub: 'Games, seasons, streaks', page: Records, embed: 'rec' },
    { id: 'scores', title: 'Score records', sub: 'Highs and lows by week, owner, range', page: ScoreRecords, embed: 'sr' },
    { id: 'watch', title: 'Record watch', sub: 'In reach, just broken, near misses', page: RecordWatch, embed: 'rw' },
    { id: 'season', title: 'Season by season', sub: 'Each season’s records, regular season or playoffs', page: SeasonBook, embed: 'sb' },
    { id: 'regrets', title: 'Biggest regrets', sub: 'The cut, trade, pick and claim that cost the most', page: LeagueRegrets, embed: 'lr' },
  ]} />;
}

/** The Hall of Fame's How titles are won tab (fourth round): Championship DNA, the Graveyard and the bye week effect.
 *  The part is named by ?part= (the Hall's own ?tab= is titles). */
export function TitlesParts() {
  return <CombinedParts label="Parts of how titles are won and lost" param="part" parts={[
    { id: 'dna', title: 'Championship DNA', sub: 'Rings by player, how champions were built', page: ChampionshipDNA, embed: 'dna' },
    { id: 'expected', title: 'Titles expected', sub: 'Rings won against rings the schedules say he should have', page: ExpectedTitles, embed: 'exp' },
    { id: 'graveyard', title: 'Championship Graveyard', sub: 'The best teams that never won', page: Graveyard, embed: 'gy' },
    { id: 'byes', title: 'Bye week effect', sub: 'Do bye teams win it all?', page: ByeEffect, embed: 'bye' },
  ]} />;
}

/** History · What if: rosters that could have been, one player away, and schedule and lineup what-ifs. */
export function WhatIfAllPage() {
  return <CombinedPage eyebrow="History" title="Alternate history" intro="The seasons that could have been." parts={[
    { id: 'title', title: 'Could I have won?', sub: 'What would have had to go differently', page: CouldIHaveWon, embed: 'ciw' },
    { id: 'alt', title: 'Alternate seasons', sub: 'Every schedule a season could have had', page: AlternateSeasons, embed: 'alt', oldTabs: ['schedules'] },
    { id: 'could', title: 'What could have been', sub: 'Best lineups, other picks, other moves', page: WhatIfRosters, embed: 'wir' },
    { id: 'one', title: 'One player away', sub: 'The player who would have changed a season', page: OnePlayerAway, embed: 'opa' },
    { id: 'sched', title: 'Swaps & lineups', sub: 'Swap two schedules, best lineups, flip a game', page: WhatIfPage, embed: 'wip' },
  ]} />;
}

/** League · Teams: every team's direction, how good it is right now (the power rankings, playoff odds and schedule
 *  luck, fourth round), its roster and strength, and who actually played. */
/** 4.5: Teams has five tabs. Power rankings and Playoff odds share one, Rosters and Started vs. bench another; an old
 *  link that names one of the four (?tab=power) opens its tab on that part. */
const TEAMS_MOVED: Record<string, string> = { power: 'outlook', odds: 'outlook', rosters: 'depth', usage: 'depth' };
export function TeamsPage() {
  const [sp, setSp] = useSearchParams(), t = sp.get('tab');
  useEffect(() => {
    const to = t ? TEAMS_MOVED[t] : undefined; if (!to || !t) return;
    setSp((prev) => { const n = liveParams(prev); n.set('tab', to); n.set('part', t); return n; }, { replace: true });
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  return <CombinedPage eyebrow="League" title="Teams" intro="Where every team stands, and where it’s headed." alias={TEAMS_MOVED} parts={[
    { id: 'teams', title: 'Every team', sub: 'Win now, long term, picks and more, ranked', page: DynastyPower, embed: 'dp' },
    { id: 'outlook', title: 'Power & playoff odds', sub: 'Who’s best right now, and the simulated rest of the season', embed: 'out', node: <CombinedParts label="Power rankings or playoff odds" param="part" parts={[
      { id: 'power', title: 'Power rankings', sub: 'Who’s actually best right now', page: Power, embed: 'power' },
      { id: 'odds', title: 'Playoff odds', sub: 'Simulated rest of season, scenarios', page: Odds, embed: 'odds' },
    ]} /> },
    { id: 'luck', title: 'Schedule luck', sub: 'Expected wins, every schedule swap, luck ranks', page: ScheduleLuck, embed: 'luck' },
    { id: 'injuries', title: 'Injuries', sub: 'What injuries cost every team, and the season if everyone had stayed healthy', page: LeagueInjuries, embed: 'inj' },
    { id: 'depth', title: 'Rosters & bench', sub: 'Strength, compare, side by side, IR, and points from starters and the bench', embed: 'dep', node: <CombinedParts label="Rosters or bench" param="part" parts={[
      { id: 'rosters', title: 'Rosters & strength', sub: 'Strength, compare, side by side, IR', page: Rosters, embed: 'ros' },
      { id: 'usage', title: 'Started vs. bench', sub: 'Points from starters and the bench', page: UsagePage, embed: 'use' },
    ]} /> },
  ]} />;
}

/** League · Scores: every week, the stat changes after the games, and next season's schedule. */
export function ScoresPage() {
  return <CombinedPage eyebrow="Every week since 2022" title="Games" intro="Every matchup, any week." parts={[
    { id: 'scores', title: 'Every week', sub: 'Every matchup since 2022', page: Scores, embed: 'sc' },
    { id: 'next', title: 'Next season', sub: 'The schedule as it’s revealed', page: NextSeason, embed: 'next' },
    { id: 'corrections', title: 'Score corrections', sub: 'Stat changes after the games', page: ScoreCorrections, embed: 'cor' },
  ]} />;
}

/** Things to do: weekly picks and GLDL trivia, each with its leaderboard. */
export function PlayPage() {
  return <CombinedPage eyebrow="League" title="Picks & trivia" intro="Call the games, then test what you know." parts={[
    { id: 'picks', title: 'Weekly picks', sub: 'Pick every game before kickoff', page: Picks, embed: 'pk' },
    { id: 'trivia', title: 'GLDL trivia', sub: 'Today’s eight questions', page: Trivia, embed: 'triv' },
  ]} />;
}

/** Players: search, the top players on GLDL rosters, and the news. */
export function PlayersPage() {
  return <CombinedPage eyebrow="Players" title="Search & news" intro="Find anyone, and see this week’s news." parts={[
    { id: 'search', title: 'Search', sub: 'Every NFL player and the top 10', page: PlayersHub, embed: 'srch' },
    { id: 'news', title: 'News', sub: 'Injuries and headlines, last 7 days', page: NewsPage, embed: 'news' },
  ]} />;
}

/** Players · values, and who owns the top players at each position. */
export function ValuesAllPage() {
  return <CombinedPage eyebrow="Players" title="Player values" intro="What everyone is worth, who’s about to fall off, and who owns the best." parts={[
    { id: 'values', title: 'Values', sub: 'Win now, long term and trade value', page: ValuesPage, embed: 'val' },
    { id: 'bombs', title: 'Time bombs', sub: 'Older players near the cliff, and who was holding the ones who fell', page: TimeBombs, embed: 'bomb' },
    { id: 'monopoly', title: 'Positional monopoly', sub: 'Who owns the top players', page: PositionalMonopoly, embed: 'mono' },
  ]} />;
}

/** Players · stats, splits and target share. */
export function StatsAllPage() {
  return <CombinedPage eyebrow="Players" title="Player stats" intro="Weekly stats, splits and share." parts={[
    { id: 'stats', title: 'Stats', sub: 'Position stats, every week', page: PlayerStats, embed: 'st' },
    { id: 'splits', title: 'Splits', sub: 'By month, week and NFL opponent', page: Splits, embed: 'spl' },
    { id: 'share', title: 'Target & touch share', sub: 'Usage across each NFL team', page: ShareCenter, embed: 'shr' },
  ]} />;
}

/** Players · the waiver wire and what past claims produced. */
export function WaiversPage() {
  return <CombinedPage eyebrow="Players" title="Waiver wire" intro="Who’s available, and who helps you." parts={[
    { id: 'wire', title: 'Free agents', sub: 'Team fits, all available, watchlist', page: FreeAgents, embed: 'fa', oldTabs: ['fits', 'all', 'watch'] },
    { id: 'returns', title: 'Waiver returns', sub: 'What claims and free adds produced', page: WaiverReturns, embed: 'wr' },
  ]} />;
}

/** Players · Compare (fourth round): up to three players side by side, and two teams or two managers. */
export function ComparePage() {
  return <CombinedPage eyebrow="Players" title="Compare" intro="Players, teams or managers, side by side." parts={[
    { id: 'players', title: 'Players', sub: 'Up to three, value, scoring, every week', page: ComparePlayers, embed: 'cp' },
    { id: 'pick', title: 'Teams & managers', sub: 'Two teams in a season, or two managers', page: CompareHub, embed: 'ch' },
  ]} />;
}

/** Front Office · Trade center: find a deal, plan a rebuild or a run, test any trade, and see who each team would move.
 *  Links into it come from src/lib/tradeLinks.ts. */
export function TradeCenterPage() {
  return <CombinedPage eyebrow="Front Office" title="Trade center" intro="Find a deal, plan a few moves ahead, or test one you have in mind." parts={[
    { id: 'finder', title: 'Finder', sub: '', page: TradeFinder, embed: 'tf' },
    { id: 'plan', title: 'Plan', sub: '', page: Planner, embed: 'pl' },
    { id: 'calc', title: 'Calculator', sub: '', page: TradeLab, embed: 'lab' },
    { id: 'block', title: 'Trade block', sub: 'Who each team would move, and who it can spare', page: TradeBlock, embed: 'tb' },
  ]} />;
}

/** League office · the annual meeting in the order it happens: proposals, meeting mode, then votes and results. */
export function MeetingPage() {
  const [sp] = useSearchParams();
  // the shared display (the TV at the meeting) shows meeting mode alone
  // a practice run also shows meeting mode alone, so the rehearsal isn't mixed in with the real proposals and votes
  if (sp.get('display') === '1' || sp.get('practice') === '1') return <Suspense fallback={<Skeleton rows={6} />}><Meeting /></Suspense>;
  return <CombinedPage eyebrow="Commissioner’s Office" title="Annual meeting" intro="Propose, meet, vote, and see the results." parts={[
    { id: 'proposals', title: 'Proposals', sub: 'Suggest a rule change or punishment idea', page: Proposals, embed: 'prop' },
    { id: 'meeting', title: 'Meeting mode', sub: 'Agenda, awards, punishment, proposals, draft', page: Meeting, embed: 'mtg' },
    { id: 'votes', title: 'Votes & results', sub: 'Open ballots and every result', page: Vote, embed: 'vote' },
  ]} />;
}

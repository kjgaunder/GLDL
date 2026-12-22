import { PageErrorBoundary } from './components/ErrorBoundary';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { TapTitles } from './components/TapTitles';
import { ScrollHints } from './components/ScrollHints';
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { LeagueProvider, useLeague } from './lib/context';
import { BottomNav, Masthead } from './components/ui';
import Home from './pages/Home';
const League = lazy(() => import('./pages/League'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Rules = lazy(() => import('./pages/Rules'));
const Draft = lazy(() => import('./pages/Draft'));
const Status = lazy(() => import('./pages/Status'));
const X = (n: string) => lazy(() => import('./pages/Explore').then((m) => ({ default: (m as unknown as Record<string, React.ComponentType>)[n] })));
const [AllTime, ExploreHub, H2HPage, ManagerPage, Managers, Records, SeasonPage] = ['AllTime', 'ExploreHub', 'H2HPage', 'ManagerPage', 'Managers', 'Records', 'SeasonPage'].map(X);
import { AuthProvider, useAuth } from './lib/auth';
import { api, backendReady } from './lib/backend';
import { setOverrides } from './lib/calendar';
import { isFixtureMode } from './lib/fixtures';
const Meeting = lazy(() => import('./pages/Meeting'));
const Official = lazy(() => import('./pages/Official'));
import { SignIn } from './pages/Owners';
const O = (n: string) => lazy(() => import('./pages/Owners').then((m) => ({ default: (m as unknown as Record<string, React.ComponentType>)[n] })));
const [Proposals, Vote] = ['Proposals', 'Vote'].map(O);
import { Skeleton } from './components/kit';
const I = (n: string) => lazy(() => import('./pages/Insights').then((m) => ({ default: (m as unknown as Record<string, React.ComponentType>)[n] })));
const [Drafts, Moves, Odds, PlayerPage, Power, TradePage, Trades] = ['Drafts', 'Moves', 'Odds', 'PlayerPage', 'Power', 'TradePage', 'Trades'].map(I);
const Matchup = lazy(() => import('./pages/Matchup'));
const TeamPage = lazy(() => import('./pages/Team'));
const FreeAgents = lazy(() => import('./pages/FreeAgents'));
const UsagePage = lazy(() => import('./pages/Usage'));
const Scores = lazy(() => import('./pages/Scores'));
const Keepers = lazy(() => import('./pages/Keepers'));
const ScoreRecords = lazy(() => import('./pages/ScoreRecords'));
const ValuesPage = lazy(() => import('./pages/ValuesPage'));
const ComparePlayers = lazy(() => import('./pages/ComparePlayers'));
const PlayerStats = lazy(() => import('./pages/PlayerStats'));
const WhatIfRosters = lazy(() => import('./pages/WhatIfRosters'));
const RecapPage = lazy(() => import('./pages/RecapPage'));
const PlayoffPicture = lazy(() => import('./pages/PlayoffPicture'));
const ScheduleLuck = lazy(() => import('./pages/ScheduleLuck'));
const ManagerReport = lazy(() => import('./pages/ManagerReport'));
const Exposure = lazy(() => import('./pages/Exposure'));
const KickoffPlanner = lazy(() => import('./pages/KickoffPlanner'));
const RosterOrigins = lazy(() => import('./pages/RosterOrigins'));
const PickTrail = lazy(() => import('./pages/PickTrail'));
const ScoringSandbox = lazy(() => import('./pages/ScoringSandbox'));
const TradePartners = lazy(() => import('./pages/TradePartners'));
const WaiverReturns = lazy(() => import('./pages/WaiverReturns'));
const KeeperCuts = lazy(() => import('./pages/KeeperCuts'));
const RecordWatch = lazy(() => import('./pages/RecordWatch'));
const StillOnBoard = lazy(() => import('./pages/StillOnBoard'));
const ByeEffect = lazy(() => import('./pages/ByeEffect'));
const ScoreCorrections = lazy(() => import('./pages/ScoreCorrections'));
const Nemeses = lazy(() => import('./pages/Nemeses'));
const LineupContinuity = lazy(() => import('./pages/LineupContinuity'));
const ChampionshipDNA = lazy(() => import('./pages/ChampionshipDNA'));
const Graveyard = lazy(() => import('./pages/Graveyard'));
const RosterChurn = lazy(() => import('./pages/RosterChurn'));
const RevolvingDoor = lazy(() => import('./pages/RevolvingDoor'));
const StashTracker = lazy(() => import('./pages/StashTracker'));
const CarryIndex = lazy(() => import('./pages/CarryIndex'));
const Heartbreak = lazy(() => import('./pages/Heartbreak'));
const Villains = lazy(() => import('./pages/Villains'));
const SpoilerReport = lazy(() => import('./pages/SpoilerReport'));
const DivisionShuffle = lazy(() => import('./pages/DivisionShuffle'));
const TdDependency = lazy(() => import('./pages/TdDependency'));
const BonusTracker = lazy(() => import('./pages/BonusTracker'));
const PositionalMonopoly = lazy(() => import('./pages/PositionalMonopoly'));
const Expendables = lazy(() => import('./pages/Expendables'));
const StartSit = lazy(() => import('./pages/BoomBust'));
const Splits = lazy(() => import('./pages/Splits'));
const ShareCenter = lazy(() => import('./pages/ShareCenter'));
const OnePlayerAway = lazy(() => import('./pages/OnePlayerAway'));
const Butterfly = lazy(() => import('./pages/Butterfly'));
const TimeMachine = lazy(() => import('./pages/TimeMachine'));
const AllTools = lazy(() => import('./pages/AllTools'));
const WhatIfPage = lazy(() => import('./pages/WhatIfPage'));
const AroundLeague = lazy(() => import('./pages/AroundLeague'));
const Wrapped = lazy(() => import('./pages/Wrapped'));
const Brackets = lazy(() => import('./pages/Brackets'));
const Account = lazy(() => import('./pages/Account'));
const NewsPage = lazy(() => import('./pages/News'));
const PlayersHub = lazy(() => import('./pages/Players'));
const Rosters = lazy(() => import('./pages/Rosters'));
const TradeLab = lazy(() => import('./pages/TradeLab'));
const TradeFinder = lazy(() => import('./pages/TradeFinder'));
const TeamsIndex = lazy(() => import('./components/TeamOutlook').then((m) => ({ default: m.TeamsIndex })));
const RivalryWeek = lazy(() => import('./pages/RivalryWeek'));
const More = lazy(() => import('./pages/More'));
const H2HLeague = lazy(() => import('./pages/H2HLeague'));
const TradeHub = lazy(() => import('./pages/TradeCenter'));
const Live = lazy(() => import('./pages/Live'));
const Weather = lazy(() => import('./pages/Weather'));
const HallOfFame = lazy(() => import('./pages/HallOfFame'));
const DynastyPowerPage = lazy(() => import('./components/teamRanks').then((m) => ({ default: m.DynastyPower })));
const NextSeason = lazy(() => import('./pages/NextSeason'));
const DailySnapshot = lazy(() => import('./pages/DailySnapshot'));
import { HubBar } from './components/hubs';

/** New page: start at the top. Back or forward: return to where you were on that page, waiting briefly for
 *  its data to load so the page is tall enough to scroll there. */
function ScrollTop() {
  const loc = useLocation();
  const nav = useNavigationType();
  const prevPath = useRef(loc.pathname);
  useEffect(() => {
    try { history.scrollRestoration = 'manual'; } catch { /* old browser */ }
    const save = () => { try { sessionStorage.setItem(`gldl.scroll:${loc.key}`, String(Math.round(window.scrollY))); } catch { /* storage blocked */ } };
    let t: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => { clearTimeout(t); t = setTimeout(save, 120); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { clearTimeout(t); save(); window.removeEventListener('scroll', onScroll); };
  }, [loc.key]);
  useEffect(() => {
    const moved = prevPath.current !== loc.pathname; prevPath.current = loc.pathname;
    // a filter or tab changing the address on the same page keeps your place
    if (nav !== 'POP') { if (moved && !loc.pathname.startsWith('/rules/')) window.scrollTo(0, 0); return; }
    let y = 0; try { y = Number(sessionStorage.getItem(`gldl.scroll:${loc.key}`) ?? 0); } catch { /* ignore */ }
    if (!y) { if (moved) window.scrollTo(0, 0); return; }
    let tries = 0; let stop = false;
    const go = () => {
      if (stop) return;
      if (document.documentElement.scrollHeight - window.innerHeight >= y - 4 || tries > 30) { window.scrollTo(0, y); return; }
      tries++; setTimeout(go, 100);
    };
    go();
    const cancel = () => { stop = true; };
    window.addEventListener('wheel', cancel, { once: true, passive: true }); window.addEventListener('touchstart', cancel, { once: true, passive: true });
    return () => { stop = true; window.removeEventListener('wheel', cancel); window.removeEventListener('touchstart', cancel); };
  }, [loc.key, loc.pathname, nav]);
  return null;
}

/** Names the browser tab after the page's heading (so history, bookmarks and the back menu say where you were)
 *  and keeps a short list of recent pages for search. */
function PageTitle() {
  const loc = useLocation();
  useEffect(() => {
    let n = 0; let t: ReturnType<typeof setTimeout>;
    const look = () => {
      const h = document.querySelector('main h1')?.textContent?.trim();
      if (h) {
        document.title = loc.pathname === '/' ? 'GLDL · Great Lakes Dynasty League' : `${h} · GLDL`;
        if (loc.pathname !== '/' && loc.pathname !== '/signin') try {
          const to = loc.pathname + loc.search;
          const prev = (JSON.parse(localStorage.getItem('gldl.recent') ?? '[]') as { to: string; label: string }[]).filter((x) => x.to.split('?')[0] !== loc.pathname);
          localStorage.setItem('gldl.recent', JSON.stringify([{ to, label: h }, ...prev].slice(0, 8)));
        } catch { /* storage blocked */ }
        return;
      }
      if (n++ < 20) t = setTimeout(look, 150);
    };
    t = setTimeout(look, 60);
    return () => clearTimeout(t);
  }, [loc.pathname, loc.search]);
  return null;
}

/** A dead link or old bookmark lands here: say so plainly and offer the likely places instead of a blank page. */
function NotFound() {
  const loc = useLocation();
  return (
    <section className="nf">
      <div className="eyebrow">Page not found</div>
      <h1>That page isn’t here</h1>
      <p className="muted">Nothing lives at <code>{loc.pathname}</code>. It may be an old link, or a season or week that doesn’t exist.</p>
      <div className="chips">
        {[['/', 'Home'], ['/league', 'Standings'], ['/scores', 'Scores'], ['/players', 'Players'], ['/trades', 'Trades'], ['/history', 'History'], ['/pages', 'Every page']].map(([to, l]) => <Link key={to} className="chip" to={to}>{l}</Link>)}
      </div>
    </section>
  );
}

/** Whole site is owners-only once the backend is configured. */
const GUEST = 'gldl.guest';
const OWNER_ONLY = ['/proposals', '/vote', '/meeting', '/official', '/keepers', '/account'];
function Gate({ children }: { children: React.ReactNode }) {
  const { session, member, ready } = useAuth();
  const { pathname } = useLocation();
  const [guest, setGuest] = useState(() => { try { return localStorage.getItem(GUEST) === '1'; } catch { return false; } });
  const enterGuest = () => { try { localStorage.setItem(GUEST, '1'); } catch { /* storage blocked: guest for this visit */ } setGuest(true); };
  if (!backendReady || pathname === '/signin') return <>{children}</>;
  if (!ready) return <div style={{ paddingTop: 20 }}><Skeleton rows={4} /></div>;
  if (session && member) return <>{children}</>;
  if (guest && !OWNER_ONLY.some((p) => pathname.startsWith(p))) return (
    <>
      <div className="notice info guestbar">Guest mode: you can look around everything. Voting, proposals and meeting tools are for owners. <Link to="/signin">Sign in or join</Link> · <button className="linkbtn" onClick={() => { try { localStorage.removeItem(GUEST); } catch { /* ignore */ } setGuest(false); }}>Leave guest mode</button></div>
      {children}
    </>
  );
  return (
    <div className="gate rise">
      <img src={`${import.meta.env.BASE_URL}shield.svg`} alt="" width={84} height={84} />
      <h1>Owners only</h1>
      <p className="muted">The GLDL site is for the league’s ten teams. Sign in, or create your account with the league code from the Commissioner.</p>
      <SignIn />
      <div style={{ marginTop: 14 }}><button className="chip" onClick={enterGuest}>Just looking? Continue as a guest</button></div>
      {guest && <p className="muted" style={{ fontSize: 13 }}>That page is for league owners. Sign in above, or <Link to="/">go back home</Link>.</p>}
    </div>
  );
}

/** After the first page settles, quietly load the code for the most-visited sections so the first tap on
 *  each opens at once. Skipped on data-saver connections. */
function usePrefetchSections() {
  useEffect(() => {
    const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (c?.saveData || /2g/.test(c?.effectiveType ?? '')) return;
    const load = () => { for (const f of [() => import('./pages/League'), () => import('./pages/Scores'), () => import('./pages/Players'), () => import('./pages/Explore'), () => import('./pages/Insights'), () => import('./pages/Team'), () => import('./pages/Matchup'), () => import('./pages/More')]) f().catch(() => { /* offline: loads on tap */ }); };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const t = setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(load, { timeout: 4000 }) : load()), 2500);
    return () => clearTimeout(t);
  }, []);
}

function Shell() {
  usePrefetchSections();
  const { current } = useLeague();
  const loc = useLocation();
  const [, bump] = useState(0);
  useEffect(() => { if (backendReady) api.overrides().then((o) => { setOverrides(o); bump((x) => x + 1); }).catch(() => {}); }, []);
  const s = current.data?.season;
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <Masthead seasonLabel={s ? `${s} SEASON` : undefined} />
      <main id="main" tabIndex={-1}>
        <Gate>
        <HubBar />
        <SnapshotGate />
        <PageErrorBoundary resetKey={loc.pathname + loc.search}>
        <Suspense fallback={<div style={{ paddingTop: 20 }}><Skeleton rows={6} /></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/league" element={<League />} />
          <Route path="/league/around" element={<AroundLeague />} />
          <Route path="/wrapped/:season/:rid" element={<Wrapped />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/explore" element={<ExploreHub />} />
          <Route path="/explore/season/:season" element={<SeasonPage />} />
          <Route path="/hall" element={<HallOfFame />} />
          <Route path="/weather" element={<Weather />} />
          <Route path="/live" element={<Live />} />
          <Route path="/trade-center" element={<TradeHub />} />
          <Route path="/explore/alltime" element={<AllTime />} />
          <Route path="/explore/managers" element={<Managers />} />
          <Route path="/explore/manager/:id" element={<ManagerPage />} />
          <Route path="/explore/h2h" element={<H2HPage />} />
          <Route path="/explore/h2h/all" element={<H2HLeague />} />
          <Route path="/explore/records" element={<Records />} />
          <Route path="/explore/moves" element={<Moves />} />
          <Route path="/explore/trades" element={<Trades />} />
          <Route path="/explore/trade/:id" element={<TradePage />} />
          <Route path="/explore/player/:pid" element={<PlayerPage />} />
          <Route path="/explore/drafts" element={<Drafts />} />
          <Route path="/explore/power" element={<Power />} />
          <Route path="/explore/dynasty" element={<DynastyPowerPage />} />
          <Route path="/explore/odds" element={<Odds />} />
          <Route path="/explore/whatif" element={<WhatIfPage />} />
          <Route path="/explore/whatif-rosters" element={<WhatIfRosters />} />
          <Route path="/explore/recap" element={<RecapPage />} />
          <Route path="/playoffs" element={<PlayoffPicture />} />
          <Route path="/explore/luck" element={<ScheduleLuck />} />
          <Route path="/explore/report" element={<ManagerReport />} />
          <Route path="/explore/exposure" element={<Exposure />} />
          <Route path="/kickoff" element={<KickoffPlanner />} />
          <Route path="/explore/origins" element={<RosterOrigins />} />
          <Route path="/explore/picks" element={<PickTrail />} />
          <Route path="/sandbox" element={<ScoringSandbox />} />
          <Route path="/explore/partners" element={<TradePartners />} />
          <Route path="/explore/waivers" element={<WaiverReturns />} />
          <Route path="/explore/cuts" element={<KeeperCuts />} />
          <Route path="/explore/watch" element={<RecordWatch />} />
          <Route path="/explore/board" element={<StillOnBoard />} />
          <Route path="/explore/byes" element={<ByeEffect />} />
          <Route path="/explore/corrections" element={<ScoreCorrections />} />
          <Route path="/explore/nemeses" element={<Nemeses />} />
          <Route path="/explore/continuity" element={<LineupContinuity />} />
          <Route path="/explore/dna" element={<ChampionshipDNA />} />
          <Route path="/explore/graveyard" element={<Graveyard />} />
          <Route path="/explore/churn" element={<RosterChurn />} />
          <Route path="/explore/revolving" element={<RevolvingDoor />} />
          <Route path="/explore/stash" element={<StashTracker />} />
          <Route path="/explore/carry" element={<CarryIndex />} />
          <Route path="/explore/heartbreak" element={<Heartbreak />} />
          <Route path="/explore/villains" element={<Villains />} />
          <Route path="/explore/spoilers" element={<SpoilerReport />} />
          <Route path="/explore/shuffle" element={<DivisionShuffle />} />
          <Route path="/explore/td" element={<TdDependency />} />
          <Route path="/explore/bonus" element={<BonusTracker />} />
          <Route path="/explore/monopoly" element={<PositionalMonopoly />} />
          <Route path="/explore/expendables" element={<Expendables />} />
          <Route path="/players/boom" element={<StartSit />} />
          <Route path="/players/splits" element={<Splits />} />
          <Route path="/players/share" element={<ShareCenter />} />
          <Route path="/explore/one-player" element={<OnePlayerAway />} />
          <Route path="/explore/butterfly" element={<Butterfly />} />
          <Route path="/time-machine" element={<TimeMachine />} />
          <Route path="/pages" element={<AllTools />} />
          <Route path="/matchup/:season/:week/:mid" element={<Matchup />} />
          <Route path="/team/:season/:rid" element={<TeamPage />} />
          <Route path="/free-agents" element={<FreeAgents />} />
          <Route path="/explore/usage" element={<UsagePage />} />
          <Route path="/scores" element={<Scores />} />
          <Route path="/next-season" element={<NextSeason />} />
          <Route path="/keepers" element={<Keepers />} />
          <Route path="/explore/score-records" element={<ScoreRecords />} />
          <Route path="/brackets" element={<Brackets />} />
          <Route path="/account" element={<Account />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/players" element={<PlayersHub />} />
          <Route path="/players/values" element={<ValuesPage />} />
          <Route path="/players/compare" element={<ComparePlayers />} />
          <Route path="/players/stats" element={<PlayerStats />} />
          <Route path="/rosters" element={<Rosters />} />
          <Route path="/trade-lab" element={<TradeLab />} />
          <Route path="/trade-finder" element={<TradeFinder />} />
          <Route path="/teams" element={<TeamsIndex />} />
          <Route path="/rivals" element={<RivalryWeek />} />
          <Route path="/more" element={<More />} />
          <Route path="/history" element={<Navigate to="/explore" replace />} />
          <Route path="/insights" element={<Navigate to="/league/around" replace />} />
          <Route path="/trades" element={<Navigate to="/explore/trades" replace />} />
          <Route path="/records" element={<Navigate to="/explore/records" replace />} />
          <Route path="/draft" element={<Draft />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="/rules/:id" element={<Rules />} />
          <Route path="/status" element={<Status />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/proposals" element={<Proposals />} />
          <Route path="/vote" element={<Vote />} />
          <Route path="/meeting" element={<Meeting />} />
          <Route path="/official" element={<Official />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </PageErrorBoundary>
        </Gate>
      </main>
      <footer className="foot">GLDL · Est. 2021 · Stevensville, MI · Data from Sleeper (read-only) · Lineups, trades and the draft stay in Sleeper · <Link to="/status">Connection check</Link> · <Link to="/signin">Owner sign-in</Link></footer>
      <BottomNav />
    </>
  );
}

// Navigations run as transitions: the current page stays up until the next one is ready, instead of flashing a
// loading screen.
export default function App() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ScrollTop /><PageTitle /><TapTitles /><ScrollHints />
      <LeagueProvider><AuthProvider><Shell /></AuthProvider></LeagueProvider>
    </HashRouter>
  );
}

/** Mounts the daily value snapshot only for signed-in members who haven't saved one today, outside test mode. */
function SnapshotGate() {
  const { member } = useAuth();
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Detroit' });
  let done = false; try { done = Object.keys(localStorage).some((k) => k.startsWith('gldl.snap.') && k.endsWith(day)); } catch { /* storage off */ }
  if (!member || done || isFixtureMode() || !backendReady) return null;
  return <Suspense fallback={null}><DailySnapshot /></Suspense>;
}

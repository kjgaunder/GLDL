import { PageErrorBoundary } from './components/ErrorBoundary';
import { Suspense, lazy, useEffect, useState } from 'react';
import { HashRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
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
const WhatIfPage = lazy(() => import('./pages/WhatIfPage'));
const AroundLeague = lazy(() => import('./pages/AroundLeague'));
const Wrapped = lazy(() => import('./pages/AroundLeague').then((m) => ({ default: m.Wrapped })));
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
const NextSeason = lazy(() => import('./pages/NextSeason'));
const DailySnapshot = lazy(() => import('./pages/DailySnapshot'));
import { HubBar } from './components/hubs';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { if (!pathname.startsWith('/rules/')) window.scrollTo(0, 0); }, [pathname]);
  return null;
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

function Shell() {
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
          <Route path="/explore/odds" element={<Odds />} />
          <Route path="/explore/whatif" element={<WhatIfPage />} />
          <Route path="/explore/whatif-rosters" element={<WhatIfRosters />} />
          <Route path="/explore/recap" element={<RecapPage />} />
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
          <Route path="*" element={<div className="empty">Page not found. <Link to="/">Home</Link></div>} />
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

export default function App() {
  return (
    <HashRouter>
      <ScrollTop />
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

import { ReportProblem } from './components/ReportProblem';
import { seenText } from './lib/seen';
import { PageErrorBoundary } from './components/ErrorBoundary';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { TapTitles } from './components/TapTitles';
import { Crumbs } from './components/Crumbs';
import { ToAnchor, ToCalendar, ToDraftHistory, ToPart, ToSame, ToSection, ToStrength, ToTabPart, ToVotes } from './components/ToSection';
import { ViewBar } from './components/ViewBar';
import { ScrollHints } from './components/ScrollHints';
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { LeagueProvider, useLeague } from './lib/context';
import { BottomNav, Masthead, realError } from './components/ui';
import { retryNow } from './lib/sleeper';
import { MyRows } from './components/MyRows';
import Home from './pages/Home';
const CloseGames = lazy(() => import('./pages/Merged').then((m) => ({ default: m.CloseGames })));
const PlayerMovement = lazy(() => import('./pages/Merged').then((m) => ({ default: m.PlayerMovement })));
const MyTeam = lazy(() => import('./pages/MyTeam'));
const SectionHub = lazy(() => import('./pages/SectionHub'));
const C = (n: string) => lazy(() => import('./pages/Combined').then((m) => ({ default: (m as unknown as Record<string, React.ComponentType>)[n] })));
const ProspectPage = lazy(() => import('./pages/Prospect'));
const RookieClass = lazy(() => import('./pages/Rookies'));
const RisersPage = lazy(() => import('./pages/ValuesPage').then((m) => ({ default: m.RisersPage })));
const Season2021Page = lazy(() => import('./pages/Season2021'));
const [TeamsPage, ScoresPage, PlayPage, PlayersPage, ValuesAllPage, StatsAllPage, WaiversPage, MeetingPage] = ['TeamsPage', 'ScoresPage', 'PlayPage', 'PlayersPage', 'ValuesAllPage', 'StatsAllPage', 'WaiversPage', 'MeetingPage'].map(C);
const [StartSitPage, StandingsPage, StoriesPage, TradeHistoryPage, RecordBookPage, WhatIfAllPage] = ['StartSitPage', 'StandingsPage', 'StoriesPage', 'TradeHistoryPage', 'RecordBookPage', 'WhatIfAllPage'].map(C);
// fourth round (Dec 22, 2026)
const [AnalyticsPage, ComparePage, TradeCenterPage] = ['AnalyticsPage', 'ComparePage', 'TradeCenterPage'].map(C);
// How titles are won and lost: the Hall of Fame's tab, its parts named by ?part=
const TITLE_PARTS = ['dna', 'expected', 'graveyard', 'byes'];
const Rules = lazy(() => import('./pages/Rules'));
const Draft = lazy(() => import('./pages/Draft'));
const Status = lazy(() => import('./pages/Status'));
const X = (n: string) => lazy(() => import('./pages/Explore').then((m) => ({ default: (m as unknown as Record<string, React.ComponentType>)[n] })));
const [H2HPage, ManagerPage, SeasonPage] = ['H2HPage', 'ManagerPage', 'SeasonPage'].map(X);
import { AuthProvider, useAuth } from './lib/auth';
import { api, backendReady } from './lib/backend';
import { setOverrides } from './lib/calendar';
import { isFixtureMode } from './lib/fixtures';
const Official = lazy(() => import('./pages/Official'));
// sign-in only shows to visitors who aren't signed in, so it loads on demand
const SignIn = lazy(() => import('./pages/Owners').then((m) => ({ default: m.SignIn })));
import { Skeleton } from './components/kit';
const I = (n: string) => lazy(() => import('./pages/Insights').then((m) => ({ default: (m as unknown as Record<string, React.ComponentType>)[n] })));
const [PlayerPage, TradePage] = ['PlayerPage', 'TradePage'].map(I);
const Matchup = lazy(() => import('./pages/Matchup'));
const TeamPage = lazy(() => import('./pages/Team'));
const PerfectGM = lazy(() => import('./pages/PerfectGM'));
const DivisionShuffle = lazy(() => import('./pages/DivisionShuffle'));
const TimeMachine = lazy(() => import('./pages/TimeMachine'));
const Glossary = lazy(() => import('./pages/Glossary'));
const AppPage = lazy(() => import('./pages/AppPage'));
const Wrapped = lazy(() => import('./pages/Wrapped'));
const Account = lazy(() => import('./pages/Account'));
const More = lazy(() => import('./pages/More'));
const Live = lazy(() => import('./pages/Live'));
const HallOfFame = lazy(() => import('./pages/HallOfFame'));
const DailySnapshot = lazy(() => import('./pages/DailySnapshot'));
import { HubBar } from './components/hubs';
import { AutoRail } from './components/JumpCards';

/** New page: start at the top. Back or forward: return to where you were on that page, waiting briefly for
 *  its data to load so the page is tall enough to scroll there. */
/** An address with an anchor (#proposals, #rivals) scrolls to it once the section has drawn (Dec 2026 combines). */
function HashScroll() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash || hash.length < 2) return;
    const id = decodeURIComponent(hash.slice(1));
    // the section can draw before the parts above it have loaded: keep it at the top until the page stops growing
    // (up to about ten seconds), unless the reader starts scrolling first
    let stopped = false, n = 0, stable = 0;
    const stop = () => { stopped = true; };
    const evs = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
    evs.forEach((ev) => addEventListener(ev, stop, { passive: true }));
    const t = setInterval(() => {
      const e = document.getElementById(id);
      if (stopped || n++ > 70 || (!e && n > 40)) { clearInterval(t); return; }
      if (!e) return;
      const off = Math.abs(e.getBoundingClientRect().top - (parseFloat(getComputedStyle(e).scrollMarginTop) || 0));
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      // at the foot of a short page the section can't reach the top: that's as far as it goes
      if (off <= 4 || atEnd) { if (++stable > 6) clearInterval(t); } else { e.scrollIntoView({ block: 'start' }); stable = 0; }
    }, 150);
    return () => { clearInterval(t); evs.forEach((ev) => removeEventListener(ev, stop)); };
  }, [hash, pathname]);
  return null;
}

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
    // A page's heading can arrive late (data still loading) or the old page's can linger for a moment, so keep
    // looking until the name has held still for three looks (about half a second), up to about three seconds,
    // and correct the tab title and the recent list whenever it changes. The visit is counted once.
    let n = 0, seen = '', still = 0, counted = false; let t: ReturnType<typeof setTimeout>;
    const look = () => {
      const h = seenText(document.querySelector('main h1'));
      // a page's crumb names it better than its heading ("Kyle Gaunder 2026", not just the team name)
      const label = document.querySelector('main [data-crumb]')?.getAttribute('data-crumb') || h;
      if (h && label) {
        if (label === seen) still++;
        else {
          seen = label; still = 0;
          document.title = loc.pathname === '/' ? 'GLDL · Great Lakes Dynasty League' : `${h} · GLDL`;
          if (loc.pathname !== '/' && loc.pathname !== '/signin') try {
            const to = loc.pathname + loc.search;
            const prev = (JSON.parse(localStorage.getItem('gldl.recent') ?? '[]') as { to: string; label: string; t?: number }[]).filter((x) => x.to.split('?')[0] !== loc.pathname);
            localStorage.setItem('gldl.recent', JSON.stringify([{ to, label, t: Date.now() }, ...prev].slice(0, 8)));
            // visit counts drive the automatic Home tiles (league decision: most visited first)
            const v = JSON.parse(localStorage.getItem('gldl.visits') ?? '{}') as Record<string, { n: number; label: string; t: number }>;
            const k = loc.pathname; v[k] = { n: (v[k]?.n ?? 0) + (counted ? 0 : 1), label: h, t: Date.now() }; counted = true;
            const keep = Object.entries(v).sort((a, b) => b[1].n - a[1].n).slice(0, 60);
            localStorage.setItem('gldl.visits', JSON.stringify(Object.fromEntries(keep)));
          } catch { /* storage blocked */ }
        }
      }
      if (n++ < 20 && still < 3) t = setTimeout(look, 150);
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

/** Anyone can look around (league decision, Dec 2026). Votes, proposals, the meeting, your account and the Official
 *  panel are for managers: signing in there opens the page you asked for. The database checks every action again. */
const OWNER_PAGES: [string, string][] = [['/proposals', 'Proposals'], ['/vote', 'Votes'], ['/meeting', 'The annual meeting'], ['/official', 'The Official panel'], ['/account', 'Your account']];
function OwnerGate({ children }: { children: React.ReactNode }) {
  const { session, member, ready, provisional } = useAuth();
  const { pathname } = useLocation();
  const page = OWNER_PAGES.find(([p]) => pathname.startsWith(p));
  if (!backendReady || !page || ((session || provisional) && member)) return <>{children}</>;
  if (!ready) return <div style={{ paddingTop: 20 }}><Skeleton rows={4} /></div>;
  return (
    <div className="gate rise">
      <h1>{page[1]}</h1>
      <p className="muted">This page is for the league’s managers. Sign in and it opens right here. Everything else on the site is open to look around: <Link to="/">go to Home</Link>.</p>
      <Suspense fallback={<Skeleton rows={2} h={40} />}><SignIn inline /></Suspense>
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

/** Sleeper isn't answering and nothing is saved to show: said once, at the top of whatever page is open. The page
 *  fills in by itself when it's back. (Home says so in its own panel.) */
function SleeperDown() {
  const { resolution, current, games } = useLeague(), { pathname } = useLocation(), down = [resolution, current, games].filter((s) => s.data === undefined && realError(s));
  if (!down.length || pathname === '/') return null;
  return <div className="notice" role="status"><b>Sleeper isn’t answering right now.</b> Rosters, scores and history come from there, so this page can’t fill in yet. It tries again on its own. <button type="button" className="linkbtn" onClick={() => { retryNow(); down[0].refresh(true); }}>Try now</button></div>;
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
        <OwnerGate>
        <div className="topline"><HubBar /><ViewBar /></div>
        <SnapshotGate />
        <SleeperDown />
        <Crumbs />
        <MyRows />
        <AutoRail path={loc.pathname + loc.search} />
        <PageErrorBoundary resetKey={loc.pathname + loc.search}>
        <Suspense fallback={<div style={{ paddingTop: 20 }}><Skeleton rows={6} /></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/my" element={<MyTeam />} />
          <Route path="/league" element={<StandingsPage />} />
          <Route path="/league/around" element={<StoriesPage />} />
          <Route path="/wrapped/:season/:rid" element={<Wrapped />} />
          <Route path="/calendar" element={<ToCalendar />} />
          <Route path="/explore" element={<Navigate to="/hall" replace />} />
          <Route path="/explore/season/:season" element={<SeasonPage />} />
          <Route path="/hall" element={<HallOfFame />} />
          <Route path="/weather" element={<ToPart to="/kickoff" section="weather" embed="wx" />} />
          <Route path="/live" element={<Live />} />
          <Route path="/trade-center" element={<TradeCenterPage />} />
          <Route path="/explore/alltime" element={<ToPart to="/hall" section="managers" embed="at" noHash />} />
          <Route path="/explore/managers" element={<ToPart to="/hall" section="managers" embed="at" noHash />} />
          <Route path="/explore/manager/:id" element={<ManagerPage />} />
          <Route path="/explore/h2h" element={<H2HPage />} />
          <Route path="/explore/h2h/all" element={<ToAnchor to="/explore/h2h" anchor="grid" />} />
          <Route path="/explore/records" element={<RecordBookPage />} />
          <Route path="/explore/moves" element={<ToPart to="/explore/trades" section="moves" embed="mv" prefix />} />
          <Route path="/explore/trades" element={<TradeHistoryPage />} />
          <Route path="/explore/trade/:id" element={<TradePage />} />
          <Route path="/explore/player/:pid" element={<PlayerPage />} />
          <Route path="/explore/prospect/:slug" element={<ProspectPage />} />
          <Route path="/explore/season-2021" element={<Season2021Page />} />
          <Route path="/explore/drafts" element={<ToDraftHistory />} />
          <Route path="/explore/power" element={<ToStrength />} />
          <Route path="/explore/dynasty" element={<ToPart to="/teams" section="teams" embed="dp" />} />
          <Route path="/explore/odds" element={<ToPart to="/teams" section="odds" embed="odds" prefix />} />
          <Route path="/explore/whatif" element={<ToPart to="/explore/whatif-rosters" section="sched" embed="wip" prefix />} />
          <Route path="/explore/whatif-rosters" element={<WhatIfAllPage />} />
          <Route path="/explore/recap" element={<ToPart to="/league/around" section="recap" embed="recap" prefix />} />
          <Route path="/playoffs" element={<ToPart to="/league" section="picture" embed="pic" />} />
          <Route path="/explore/luck" element={<ToPart to="/teams" section="luck" embed="luck" prefix />} />
          <Route path="/explore/report" element={<PerfectGM />} />
          <Route path="/explore/exposure" element={<ToPart to="/explore/analytics" section="exposure" embed="expo" prefix />} />
          <Route path="/kickoff" element={<StartSitPage />} />
          <Route path="/explore/origins" element={<ToPart to="/explore/movement" section="origins" embed="orig" />} />
          <Route path="/explore/picks" element={<ToDraftHistory part="trail" embed="trail" />} />
          <Route path="/sandbox" element={<ToPart to="/rules" section="sandbox" embed="sbx" prefix />} />
          <Route path="/explore/partners" element={<ToPart to="/explore/trades" section="partners" embed="partners" />} />
          <Route path="/explore/waivers" element={<ToPart to="/free-agents" section="returns" embed="wr" />} />
          <Route path="/explore/cuts" element={<ToPart to="/draft" section="keepers" embed="cuts" extra={{ 'keep-tab': 'past' }} />} />
          <Route path="/explore/watch" element={<ToPart to="/explore/records" section="watch" embed="rw" prefix />} />
          <Route path="/explore/board" element={<ToDraftHistory part="board" embed="board" prefix />} />
          <Route path="/explore/byes" element={<ToTabPart to="/hall" tab="titles" parts={TITLE_PARTS} part="byes" embed="bye" />} />
          <Route path="/explore/corrections" element={<ToPart to="/scores" section="corrections" embed="cor" />} />
          <Route path="/explore/nemeses" element={<ToAnchor to="/explore/heartbreak" />} />
          <Route path="/explore/continuity" element={<ToPart to="/explore/analytics" section="continuity" embed="cont" prefix />} />
          <Route path="/explore/dna" element={<ToTabPart to="/hall" tab="titles" parts={TITLE_PARTS} />} />
          <Route path="/explore/graveyard" element={<ToTabPart to="/hall" tab="titles" parts={TITLE_PARTS} part="graveyard" embed="gy" />} />
          <Route path="/explore/churn" element={<ToSection to="/explore/movement" section="churn" embed="churn" />} />
          <Route path="/explore/movement" element={<PlayerMovement />} />
          <Route path="/explore/revolving" element={<ToSection to="/explore/movement" section="revolving" embed="rev" />} />
          <Route path="/explore/stash" element={<ToSection to="/explore/movement" section="stash" embed="stash" />} />
          <Route path="/explore/carry" element={<ToPart to="/explore/analytics" section="carry" embed="carry" prefix />} />
          <Route path="/explore/heartbreak" element={<CloseGames />} />
          <Route path="/explore/villains" element={<ToSection to="/explore/heartbreak" section="villains" embed="vil" alias={{ p: 'who' }} />} />
          <Route path="/explore/spoilers" element={<ToPart to="/explore/heartbreak" section="spoilers" embed="spo" prefix alias={{ team: 'who' }} />} />
          <Route path="/explore/shuffle" element={<DivisionShuffle />} />
          <Route path="/explore/analytics" element={<AnalyticsPage />} />
          <Route path="/explore/td" element={<ToSame to="/explore/analytics" def="td" />} />
          <Route path="/explore/bonus" element={<ToPart to="/explore/analytics" section="bonus" embed="bonus" />} />
          <Route path="/explore/monopoly" element={<ToPart to="/players/values" section="monopoly" embed="mono" prefix />} />
          <Route path="/explore/expendables" element={<ToSpare />} />
          <Route path="/players/boom" element={<ToPart to="/kickoff" section="boom" embed="boom" />} />
          <Route path="/players/splits" element={<ToPart to="/players/stats" section="splits" embed="spl" />} />
          <Route path="/players/share" element={<ToPart to="/players/stats" section="share" embed="shr" />} />
          <Route path="/explore/one-player" element={<ToPart to="/explore/whatif-rosters" section="one" embed="opa" />} />
          <Route path="/explore/butterfly" element={<ToPart to="/explore/trades" section="butterfly" embed="bf" />} />
          <Route path="/time-machine" element={<TimeMachine />} />
          <Route path="/pages" element={<ToAnchor to="/s/office" anchor="g-every-page" />} />
          <Route path="/explore/glossary" element={<Glossary />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/trivia" element={<ToPart to="/picks" section="trivia" embed="triv" />} />
          <Route path="/picks" element={<PlayPage />} />
          <Route path="/app" element={<AppPage />} />
          <Route path="/matchup/:season/:week/:mid" element={<Matchup />} />
          <Route path="/team/:season/:rid" element={<TeamPage />} />
          <Route path="/free-agents" element={<WaiversPage />} />
          <Route path="/explore/usage" element={<ToPart to="/teams" section="usage" embed="use" />} />
          <Route path="/scores" element={<ScoresPage />} />
          <Route path="/next-season" element={<ToPart to="/scores" section="next" embed="next" />} />
          <Route path="/keepers" element={<ToPart to="/draft" section="keepers" embed="keep" />} />
          <Route path="/explore/score-records" element={<ToPart to="/explore/records" section="scores" embed="sr" />} />
          <Route path="/brackets" element={<ToPart to="/league" section="bracket" embed="brk" />} />
          <Route path="/account" element={<Account />} />
          <Route path="/news" element={<ToPart to="/players" section="news" embed="news" />} />
          <Route path="/players" element={<PlayersPage />} />
          <Route path="/players/values" element={<ValuesAllPage />} />
          <Route path="/players/risers" element={<RisersPage />} />
          <Route path="/players/rookies" element={<RookieClass />} />
          <Route path="/players/compare" element={<ToPart to="/compare" section="players" embed="cp" />} />
          <Route path="/players/stats" element={<StatsAllPage />} />
          <Route path="/rosters" element={<ToPart to="/teams" section="rosters" embed="ros" />} />
          <Route path="/trade-lab" element={<ToPart to="/trade-center" section="calc" embed="lab" prefix />} />
          <Route path="/trade-block" element={<ToPart to="/trade-center" section="block" embed="tb" prefix />} />
          <Route path="/trade-finder" element={<ToPart to="/trade-center" section="finder" embed="tf" prefix />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/rivals" element={<ToAnchor to="/explore/h2h" anchor="rivals" />} />
          <Route path="/more" element={<More />} />
          <Route path="/s/:key" element={<SectionHub />} />
          <Route path="/history" element={<Navigate to="/hall" replace />} />
          <Route path="/insights" element={<Navigate to="/league/around" replace />} />
          <Route path="/trades" element={<Navigate to="/explore/trades" replace />} />
          <Route path="/records" element={<Navigate to="/explore/records" replace />} />
          <Route path="/draft" element={<Draft />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="/rules/:id" element={<Rules />} />
          <Route path="/status" element={<Status />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/proposals" element={<ToPart to="/meeting" section="proposals" embed="prop" />} />
          <Route path="/vote" element={<ToVotes />} />
          <Route path="/meeting" element={<MeetingPage />} />
          <Route path="/official" element={<Official />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </PageErrorBoundary>
        </OwnerGate>
      </main>
      <footer className="foot">GLDL · Est. 2021 · Stevensville, MI · Data from Sleeper (read-only) · Lineups, trades and the draft stay in Sleeper · <Link to="/status">Connection check</Link> · <Link to="/signin">Manager sign-in</Link> · <ReportProblem /></footer>
      <BottomNav />
    </>
  );
}

// Navigations run as transitions: the current page stays up until the next one is ready, instead of flashing a
// loading screen.
export default function App() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ScrollTop /><HashScroll /><PageTitle /><TapTitles /><ScrollHints />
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

/** The Expendables moved onto the Trade block (Dec 2026), which is part of the Trade center now; old links keep their
 *  filters and land on its section. */
function ToSpare() {
  const { search } = useLocation();
  const q = new URLSearchParams(search); q.set('tab', 'block');
  return <Navigate to={`/trade-center?${q.toString()}#spare`} replace />;
}

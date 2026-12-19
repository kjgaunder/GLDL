import { useEffect, useState } from 'react';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { LeagueProvider, useLeague } from './lib/context';
import { BottomNav, Masthead } from './components/ui';
import Home from './pages/Home';
import League from './pages/League';
import Calendar from './pages/Calendar';
import Rules from './pages/Rules';
import Draft from './pages/Draft';
import Status from './pages/Status';
import { AllTime, ExploreHub, H2HPage, ManagerPage, Managers, Records, SeasonPage } from './pages/Explore';
import { AuthProvider } from './lib/auth';
import { api, backendReady } from './lib/backend';
import { setOverrides } from './lib/calendar';
import Meeting from './pages/Meeting';
import Official from './pages/Official';
import { Proposals, SignIn, Vote } from './pages/Owners';
import { Drafts, Moves, Odds, PlayerPage, Power, Recap, TradePage, Trades, WhatIf } from './pages/Insights';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { if (!pathname.startsWith('/rules/')) window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Shell() {
  const { current } = useLeague();
  const [, bump] = useState(0);
  useEffect(() => { if (backendReady) api.overrides().then((o) => { setOverrides(o); bump((x) => x + 1); }).catch(() => {}); }, []);
  const s = current.data?.season;
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <Masthead seasonLabel={s ? `${s} SEASON` : undefined} />
      <main id="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/league" element={<League />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/explore" element={<ExploreHub />} />
          <Route path="/explore/season/:season" element={<SeasonPage />} />
          <Route path="/explore/alltime" element={<AllTime />} />
          <Route path="/explore/managers" element={<Managers />} />
          <Route path="/explore/manager/:id" element={<ManagerPage />} />
          <Route path="/explore/h2h" element={<H2HPage />} />
          <Route path="/explore/records" element={<Records />} />
          <Route path="/explore/moves" element={<Moves />} />
          <Route path="/explore/trades" element={<Trades />} />
          <Route path="/explore/trade/:id" element={<TradePage />} />
          <Route path="/explore/player/:pid" element={<PlayerPage />} />
          <Route path="/explore/drafts" element={<Drafts />} />
          <Route path="/explore/power" element={<Power />} />
          <Route path="/explore/odds" element={<Odds />} />
          <Route path="/explore/whatif" element={<WhatIf />} />
          <Route path="/explore/recap" element={<Recap />} />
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

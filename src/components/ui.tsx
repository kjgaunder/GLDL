import { decMode, setDecMode, pairDecimals, DEC_LABELS, num, projGap, runLine, scoreLine } from '../lib/format';
import { tabFor, type Tab } from './hubs';
import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { showProj, setShowProj } from './prefs';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { personById, type PersonId } from '../data/league';
import type { AsyncState } from '../lib/hooks';
import { useNow } from '../lib/hooks';
import { relTime } from '../lib/time';
import type { Resolved } from '../lib/calendar';
import { personName, shortPerson, shortTeam } from '../lib/model';
import { isFixtureMode, isSnapshotBuild } from '../lib/fixtures';
import { useMyTeam } from '../lib/myTeam';
import { useAuth } from '../lib/auth';
import { backendReady } from '../lib/backend';
import { Num, teamColor, TeamBadge, TeamLetters } from './kit';
import { gameOdds, ownerLabel, roundedPair, type SideOdds } from '../lib/matchodds';

const base = import.meta.env.BASE_URL;
export const asset = (p: string) => base + p;

const NAV: { to: string; tab: Tab; label: string; icon: ReactNode }[] = [
  { to: '/', tab: 'home', label: 'Home', icon: <path d="M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1z" /> },
  { to: '/scores', tab: 'games', label: 'Games', icon: <><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="M12 5v14M7 10v4M17 10v4" /></> },
  { to: '/my', tab: 'my', label: 'My Team', icon: <path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" /> },
  { to: '/players/stats', tab: 'players', label: 'Players', icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.600 8 7" /></> },
  { to: '/league', tab: 'league', label: 'League', icon: <path d="M4 6h16M4 12h16M4 18h10" /> },
  { to: '/hall', tab: 'history', label: 'History', icon: <path d="M7 4h10v4a5 5 0 01-10 0zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 13v4M8 20h8" /> },
];

export function Masthead({ seasonLabel }: { seasonLabel?: string }) {
  const { pathname } = useLocation(), { to: mine, team: myTeam } = useMyTeam();
  const tab = tabFor(pathname, mine), [said, setSaid] = useState(false);
  // changing the decimals reloads the page, so the label that names the new setting shows after it
  useEffect(() => { try { if (!sessionStorage.getItem('gldl.dec')) return; sessionStorage.removeItem('gldl.dec'); } catch { return; } setSaid(true); const t = setTimeout(() => setSaid(false), 2200); return () => clearTimeout(t); }, []);
  // how tall the menu bar really is (bigger text, two lines on narrow phones), so bars that stick below it know where to stop
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const set = () => document.documentElement.style.setProperty('--mast-h', `${Math.round(el.getBoundingClientRect().height)}px`); set();
    if (typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect();
  }, []);
  return (
    <header className="mast" ref={ref}>
      <div className="mast-in">
        <Link to="/" className="brand" aria-label="GLDL home">
          <img src={asset('shield.svg')} alt="" width="46" height="48" />
          <span><b>GLDL</b><small>Great Lakes Dynasty League</small></span>
        </Link>
        <nav className="mast-nav" aria-label="Main">
          {NAV.map((n) => <NavLink key={n.to} to={n.tab === 'my' && mine ? mine : n.to} end={n.to === '/'} className={() => (n.tab === tab ? 'on' : '')} aria-current={n.tab === tab ? 'page' : undefined}>{n.label}</NavLink>)}
        </nav>
        <div className="mast-tools">
          <MemberSignIn />
          <SearchButton />
          <span className="dec-wrap"><button type="button" className="theme-btn dec-btn" aria-label={`Decimals: ${DEC_LABELS[decMode()].toLowerCase()}. Tap to change.`} title={`Decimals: ${DEC_LABELS[decMode()].toLowerCase()}`} onClick={() => { try { sessionStorage.setItem('gldl.dec', '1'); } catch { /* private mode */ } setDecMode(((decMode() + 1) % 3) as 0 | 1 | 2); }}><span>0</span><span className={decMode() >= 1 ? '' : 'off'}>.0</span><span className={decMode() >= 2 ? '' : 'off'}>0</span></button>{said && <em role="status">{DEC_LABELS[decMode()]}</em>}</span>
          {seasonLabel && <span className="season-pill" aria-label="Current season">{seasonLabel}</span>}
          <Link to="/s/office" className={`theme-btn office-btn you-btn ${myTeam ? 'has-team' : ''} ${tab === 'office' ? 'on' : ''}`} style={myTeam ? { ['--tb' as string]: teamColor(myTeam.people) } : undefined} aria-label={`${myTeam ? 'Your team, ' : ''}wall color, account and the Commissioner’s Office`} title="You and the Commissioner’s Office" aria-current={tab === 'office' ? 'page' : undefined}>
            {myTeam ? <TeamLetters people={myTeam.people} /> : <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.600 8 7" /></svg>}
          </Link>
        </div>
      </div>
      <div className="stripe" aria-hidden="true" />
      {isFixtureMode() && <div className="fixture-banner" role="status">{isSnapshotBuild ? 'PREVIEW · snapshot of real Sleeper data from Dec 19, 2026 · the deployed site loads live scores' : 'TEST FIXTURE MODE · snapshot of real Sleeper data from Dec 19, 2026 · not live'}</div>}
    </header>
  );
}

/** "Sign in", remembering the page you were on. */
export function SignInLink({ children = 'Sign in', className }: { children?: ReactNode; className?: string }) {
  const { pathname, search } = useLocation();
  return <Link className={className} to={pathname.startsWith('/signin') ? '/signin' : `/signin?next=${encodeURIComponent(pathname + search)}`}>{children}</Link>;
}

/** Managers' way in, until the site knows who you are. After that My Team is in the menu on every page. */
function MemberSignIn() {
  const { me, team } = useMyTeam(), { member, ready } = useAuth();
  return !team && backendReady && ready && !member && !me ? <SignInLink className="myteam-btn signin-btn"><span>Sign in</span></SignInLink> : null;
}

const SearchOverlay = lazy(() => import('./Search'));
function SearchButton() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname, loc.search]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, select')) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); setOpen(true); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return <>
    <button className="theme-btn" aria-label="Search the site" title="Search (/)" onClick={() => setOpen(true)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg></button>
    {open && <Suspense fallback={null}><SearchOverlay onClose={() => setOpen(false)} /></Suspense>}
  </>;
}

export function BottomNav() {
  const { pathname } = useLocation(), { to: mine } = useMyTeam();
  const tab = tabFor(pathname, mine);
  return (
    <nav className="bnav" aria-label="Main">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.tab === 'my' && mine ? mine : n.to} end className={() => (n.tab === tab ? 'on' : '')} aria-current={n.tab === tab ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{n.icon}</svg>
          {n.label}
        </NavLink>
      ))}
    </nav>
  );
}

export const realError = (s?: { error?: Error }) => (s?.error && s.error.message !== 'waiting' ? s.error : undefined);

/** How long fresh data keeps the status line out of sight. */
export const QUIET_FOR = 10 * 60 * 1000;
export function DataStatus({ states, onRefresh, live }: { states: AsyncState<unknown>[]; onRefresh?: () => void; live?: boolean }) {
  const now = useNow(10000);
  const err = states.map(realError).find(Boolean);
  const loading = states.some((s) => s.loading && !s.data);
  const updated = Math.min(...states.map((s) => s.updatedAt ?? Infinity));
  const has = states.every((s) => s.data !== undefined);
  let cls = 'dot', text: ReactNode;
  if (loading) { cls += ' load'; text = 'Loading from Sleeper…'; }
  else if (err && has) { cls += ' stale'; text = <>Showing saved data · Sleeper unreachable · <Link to="/status">details</Link></>; }
  else if (err) { cls += ' err'; text = <>Could not load Sleeper data. <Link to="/status">Run the connection check</Link></>; }
  else text = <>{live ? 'Live · ~45 s refresh · ' : ''}Updated {isFinite(updated) ? relTime(now, new Date(updated)) : '—'}</>;
  // 4.5: fresh data says nothing. "Updated just now" sat on top of every page; the line is for when something is
  // loading, old (10 minutes and up), live, or wrong, and for pages with a Refresh button.
  const quiet = !loading && !err && !live && !onRefresh && isFinite(updated) && now.getTime() - updated < QUIET_FOR;
  return (
    <div className={quiet ? 'sr-only status' : 'status'} role="status" aria-live="polite">
      <span className={cls} aria-hidden="true" />{text}
      {onRefresh && !loading && <button className="linkbtn" onClick={onRefresh}>Refresh</button>}
    </div>
  );
}

export function Person({ id, plain }: { id: PersonId; plain?: boolean }) {
  const p = personById(id), former = p?.former;
  // in a table on a phone the short name shows instead ("Kyle G."), so more columns fit
  const full = personName(id), short = p ? shortPerson(id) : full, name = short === full ? full : <><span className="nf">{full}</span><span className="ns">{short}</span></>;
  if (plain || id.startsWith('unmapped:')) return <span className={former ? 'former' : ''}>{name}{id.startsWith('unmapped:') && <span className="tag"> unmapped</span>}</span>;
  return <Link to={`/explore/manager/${id}`} className={former ? 'former' : ''} style={{ color: 'inherit' }}>{name}{former && <span className="tag"> former</span>}</Link>;
}
export function People({ ids, plain, badge }: { ids: PersonId[]; plain?: boolean; badge?: boolean }) {
  const names = <>{ids.map((id, i) => <span key={id}>{i > 0 && ' & '}<Person id={id} plain={plain} /></span>)}</>;
  return badge ? <span className="who"><TeamBadge people={ids} size="sm" /><span>{names}</span></span> : names;
}


export interface MSide { people: PersonId[]; teamName: string; points?: number; seed?: string; key?: string }
export function MatchRows({ a, b, done, winner, aFrom, bFrom, noScores }: { a: MSide | null; b: MSide | null; done: boolean; winner?: 'a' | 'b' | 'tie' | null; aFrom?: string; bFrom?: string; noScores?: boolean }) {
  const row = (s: MSide | null, side: 'a' | 'b', from?: string) => (
    <div className={`mrow ${done && winner === side ? 'win' : ''} ${done && winner && winner !== side && winner !== 'tie' ? 'lose' : ''}`}>
      <span className="seed">{s?.seed ?? ''}</span>
      {s ? <span className="t">{s.teamName}<span className="m"><People ids={s.people} plain /></span></span> : <span className="t tbd">{from ?? 'TBD'}</span>}
      {noScores ? <span className="sc">{done && winner === side ? '✓' : ''}</span> : <span className="sc">{s && s.points != null ? num(s.points) : '—'}</span>}
    </div>
  );
  return <>{row(a, 'a', aFrom)}{row(b, 'b', bFrom)}</>;
}

/** Button that turns projections and win chances off or on for this browser. */
export function ProjToggle() {
  const on = showProj();
  return <button className="chip proj-toggle" aria-pressed={!on} onClick={() => setShowProj(!on)}>{on ? 'Hide projections' : 'Show projections'}</button>;
}

export interface GSide extends MSide { proj?: number; rosterId?: number; /** season record, beside the name */ rec?: string }

/**
 * The one game card (Home, Scores, the recap, head-to-heads). Each team is a block of its own color with its score, or its
 * projection before kickoff; one line underneath says who won, leads or is favored and by how much.
 */
export function MatchCard({ head, status, a, b, winner, to, mine, foot }: { head: string; status: 'live' | 'final' | 'scheduled' | 'awaiting'; a: GSide; b: GSide; winner?: 'a' | 'b' | 'tie' | null; to?: string; mine?: boolean; foot?: ReactNode }) {
  const ida = String(a.rosterId ?? a.key ?? `a:${a.people.join('+')}`), idb = String(b.rosterId ?? b.key ?? `b:${b.people.join('+')}`);
  const odds = gameOdds({ id: ida, people: a.people, points: a.points, proj: a.proj }, { id: idb, people: b.people, points: b.points, proj: b.proj }, status === 'awaiting' ? 'scheduled' : status,
    winner === 'a' ? ida : winner === 'b' ? idb : winner === 'tie' ? 'tie' : null);
  const oa = odds[ida], ob = odds[idb];
  const [pctA, pctB] = oa.pct != null ? roundedPair(oa.pct) : [null, null];
  const pa = a.points ?? 0, pb = b.points ?? 0;
  // Whole numbers, unless rounding would make two different scores look tied, or make a final margin disagree with the
  // two scores shown. While a game is on, the lead is the gap between the two numbers shown.
  const started = status === 'live' || status === 'final';
  const ln = (status === 'live' ? runLine : scoreLine)(pa, pb), dec = started ? ln.d : pairDecimals(pa, pb), lineGap = ln.margin;
  const decidedSide = oa.outcome === 'clinched' ? 'a' : ob.outcome === 'clinched' ? 'b' : null;
  const live = status === 'live';
  const lead: 'a' | 'b' | null = status === 'final' ? (oa.outcome === 'won' ? 'a' : ob.outcome === 'won' ? 'b' : null)
    : decidedSide ?? (status === 'live' && a.points != null && b.points != null ? (pa > pb ? 'a' : pb > pa ? 'b' : null) : null);
  const projLead: 'a' | 'b' | null = a.proj != null && b.proj != null ? (a.proj > b.proj ? 'a' : b.proj > a.proj ? 'b' : null) : null;
  const nameOf = (x: 'a' | 'b') => shortTeam((x === 'a' ? a : b).people), will = (x: 'a' | 'b') => { const o = x === 'a' ? oa : ob, p = x === 'a' ? pctA : pctB; return p == null || !showProj() ? '' : p === 100 && o.pct! < 0.995 ? ', over 99% to win' : `, ${p}% to win`; };
  const col = (s: GSide, o: SideOdds, me: 'a' | 'b') => (
    <span className={`gcd-h ${me === 'b' ? 'r' : ''} ${lead != null && lead !== me ? 'behind' : ''}`} data-team={o.id} style={{ ['--tc' as string]: teamColor(s.people) }}>
      <span className="gcd-c"><TeamLetters people={s.people} /><em className={dec ? 'long' : undefined}>{started ? (s.points != null ? <Num value={s.points} decimals={dec} /> : '—') : s.proj != null ? <>{num(s.proj)}<small>proj.</small></> : ''}</em></span>
      <span className="gcd-n"><b>{shortTeam(s.people)}{s.rec ? <small> {s.rec}</small> : null}</b><small>{s.teamName}</small></span>
    </span>
  );
  const state = status === 'final'
    ? (lead ? <><b>{nameOf(lead)}</b> won by {lineGap}</> : <>Tied at {num(pa)}</>)
    : decidedSide ? <><b>{nameOf(decidedSide)}</b> has clinched it, up {lineGap}</>
    : live ? <>{lead ? <><b>{nameOf(lead)}</b> up {lineGap}{will(lead)}</> : <>Tied</>}{projLead && a.proj != null && b.proj != null ? <>. Heading for {lead === 'b' ? `${num(b.proj)}–${num(a.proj)}` : `${num(a.proj)}–${num(b.proj)}`}</> : null}</>
    : projLead && a.proj != null && b.proj != null ? <><b>{nameOf(projLead)}</b> projected by {projGap(a.proj, b.proj)}{will(projLead)}</> : null;
  const inner = (
    <>
      <span className="gcd-t"><b>{head}</b><span className={status}>{status === 'live' ? 'Live' : status === 'final' ? 'Final' : status === 'awaiting' ? <span title="Set by last week's results; Sleeper hasn't posted it yet">Anticipated</span> : 'Upcoming'}</span></span>
      <span className="gcd-g">{col(a, oa, 'a')}{col(b, ob, 'b')}</span>
      {pctA != null && pctB != null && status !== 'final' && !decidedSide && (
        <span className="gcd-b" role="img" aria-label={`${ownerLabel(a.people, b.people)} ${pctA}% chance to win, ${ownerLabel(b.people, a.people)} ${pctB}%`}><i style={{ width: `${pctA}%`, background: teamColor(a.people) }} /><i style={{ width: `${pctB}%`, background: teamColor(b.people) }} /></span>
      )}
      {state && <span className="gcd-s">{state}</span>}
      {foot}
    </>
  );
  const label = `${a.teamName} vs ${b.teamName}, ${head}. ${status === 'final' ? 'Final' : decidedSide ? `${nameOf(decidedSide)} has clinched it` : pctA != null ? `${ownerLabel(a.people, b.people)} ${pctA}% chance to win, ${ownerLabel(b.people, a.people)} ${pctB}%` : 'Win probability unavailable'}. Open matchup`;
  return to ? <Link to={to} className={`gcd ${mine ? 'mine' : ''}`} aria-label={label}>{inner}</Link> : <div className={`gcd ${mine ? 'mine' : ''}`}>{inner}</div>;
}

export const matchupLink = (season: string, week: number, mid: number | string) => `/matchup/${season}/${week}/${mid}`;

export function h2hLink(a: PersonId[], b: PersonId[]) { return `/explore/h2h?a=${a[0]}&b=${b[0]}`; }


export function EventRow({ e }: { e: Resolved }) {
  const cert = e.certainty === 'confirmed' ? <span className="tag conf"> confirmed</span> : e.certainty === 'tentative' ? <span className="tag tent"> tentative</span> : <span className="tag approx"> approx.</span>;
  return (
    <div className="ev" id={`ev-${e.id}`}>
      <div><div className="what">{e.title}{cert}</div><div className="when">{e.whenLabel}</div>{e.note && <div className="muted" style={{ fontSize: 12.5 }}>{e.note}</div>}</div>
      {e.rule && <RuleLinks text={e.rule} book={e.book} />}
    </div>
  );
}

/** Turns "D2, B3" or "F1–2" into rule links. */
export function RuleLinks({ text, book }: { text: string; book?: '2024' | '2026' | '2027' }) {
  const parts = text.split(/,\s*/);
  return (
    <span className="rule">
      {parts.map((p, i) => {
        const m = p.match(/^([A-I])(\d{1,2})/);
        return <span key={i}>{i > 0 && ', '}{m ? <Link to={`/rules/${m[1]}${m[2]}${book && book !== '2027' ? `?v=${book}` : ''}`}>{p}</Link> : p}</span>;
      })}
    </span>
  );
}

export function Countdown({ to }: { to: Date }) {
  const now = useNow(1000 * 30);
  const ms = to.getTime() - now.getTime();
  if (ms <= 0) return <span className="countdown">Now passed</span>;
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return <span className="countdown" aria-label={`${d} days ${h} hours ${m} minutes remaining`}>{d}d {h}h {m}m</span>;
}

export function Trophy() {
  return (
    <svg className="trophy" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M20 8h24v14a12 12 0 01-24 0z" fill="#ffbc43" /><path d="M20 12h-8a8 8 0 008 10M44 12h8a8 8 0 01-8 10" fill="none" stroke="#ffbc43" strokeWidth="3" />
      <rect x="29" y="34" width="6" height="10" fill="#ffbc43" /><rect x="20" y="44" width="24" height="8" rx="1" fill="#fffcf1" /><rect x="16" y="52" width="32" height="5" fill="#ffbc43" />
    </svg>
  );
}

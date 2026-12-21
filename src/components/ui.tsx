import { dp, decMode, setDecMode, pairDecimals, DEC_LABELS, DEC_SHORT } from '../lib/format';
import { tabFor, type Tab } from './hubs';
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { personById, type PersonId } from '../data/league';
import type { AsyncState } from '../lib/hooks';
import { useNow, usePrefersReducedMotion } from '../lib/hooks';
import { relTime } from '../lib/time';
import type { Resolved } from '../lib/calendar';
import type { BGame, Seeded } from '../lib/bracket';
import { personName, type Team } from '../lib/model';
import { isFixtureMode, isSnapshotBuild } from '../lib/fixtures';
import { Num, TeamBadge, ThemeToggle } from './kit';
import type { SMatchup } from '../lib/sleeper';
import { gameOdds, ownerLabel, roundedPair, type SideOdds } from '../lib/matchodds';

const base = import.meta.env.BASE_URL;
export const asset = (p: string) => base + p;

const NAV: { to: string; tab: Tab; label: string; icon: ReactNode }[] = [
  { to: '/', tab: 'home', label: 'Home', icon: <path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z" /> },
  { to: '/league', tab: 'league', label: 'League', icon: <path d="M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7" /> },
  { to: '/players', tab: 'players', label: 'Players', icon: <><circle cx="12" cy="7" r="4" /><path d="M4 21v-1a6 6 0 0112 0v1M17 11l2 2 3-4" /></> },
  { to: '/explore/trades', tab: 'trades', label: 'Trades', icon: <path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /> },
  { to: '/explore', tab: 'history', label: 'History', icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></> },
];

export function Masthead({ seasonLabel }: { seasonLabel?: string }) {
  const { pathname } = useLocation();
  const tab = tabFor(pathname);
  return (
    <header className="mast">
      <div className="mast-in">
        <Link to="/" className="brand" aria-label="GLDL home">
          <img src={asset('shield.svg')} alt="" width="46" height="48" />
          <span><b>GLDL</b><small>Great Lakes Dynasty League</small></span>
        </Link>
        <nav className="mast-nav" aria-label="Main">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'} className={() => (n.tab === tab ? 'on' : '')}>{n.tab === 'trades' ? 'Trades & Draft' : n.label}</NavLink>)}
        </nav>
        <div className="mast-tools">
          <SearchButton />
          <button className="theme-btn dec-btn" aria-pressed={decMode() > 0} aria-label={`Numbers: ${DEC_LABELS[decMode()]}. Tap to change.`} title={`${DEC_LABELS[decMode()]}: tap to change`} onClick={() => setDecMode(((decMode() + 1) % 3) as 0 | 1 | 2)}>{DEC_SHORT[decMode()]}</button>
          {seasonLabel && <span className="season-pill" aria-label="Current season">{seasonLabel}</span>}
          <ThemeToggle />
          <Link to="/more" className={`theme-btn office-btn ${tab === 'office' ? 'on' : ''}`} aria-label="League office: rules, calendar, votes, meeting, account" title="League office" aria-current={tab === 'office' ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </Link>
        </div>
      </div>
      <div className="stripe" aria-hidden="true" />
      {isFixtureMode() && <div className="fixture-banner" role="status">{isSnapshotBuild ? 'PREVIEW · snapshot of real Sleeper data from Dec 19, 2026 · the deployed site loads live scores' : 'TEST FIXTURE MODE · snapshot of real Sleeper data from Dec 19, 2026 · not live'}</div>}
    </header>
  );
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
  const { pathname } = useLocation();
  const tab = tabFor(pathname);
  return (
    <nav className="bnav" aria-label="Main">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end className={() => (n.tab === tab ? 'on' : '')} aria-current={n.tab === tab ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{n.icon}</svg>
          {n.label}
        </NavLink>
      ))}
    </nav>
  );
}

export const realError = (s?: { error?: Error }) => (s?.error && s.error.message !== 'waiting' ? s.error : undefined);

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
  return (
    <div className="status" role="status" aria-live="polite">
      <span className={cls} aria-hidden="true" />{text}
      {onRefresh && !loading && <button className="linkbtn" onClick={onRefresh}>Refresh</button>}
    </div>
  );
}

export function Person({ id, plain }: { id: PersonId; plain?: boolean }) {
  const p = personById(id);
  const name = personName(id);
  const former = p?.former;
  if (plain || id.startsWith('unmapped:')) return <span className={former ? 'former' : ''}>{name}{id.startsWith('unmapped:') && <span className="tag">unmapped</span>}</span>;
  return <Link to={`/explore/manager/${id}`} className={former ? 'former' : ''} style={{ color: 'inherit' }}>{name}{former && <span className="tag">former</span>}</Link>;
}
export function People({ ids, plain, badge }: { ids: PersonId[]; plain?: boolean; badge?: boolean }) {
  const names = <>{ids.map((id, i) => <span key={id}>{i > 0 && ' & '}<Person id={id} plain={plain} /></span>)}{ids.length > 1 && <span className="tag joint">joint</span>}</>;
  return badge ? <span className="who"><TeamBadge people={ids} size="sm" /><span>{names}</span></span> : names;
}

export function Ticker({ items }: { items: string[] }) {
  const reduce = usePrefersReducedMotion();
  const [paused, setPaused] = useState(false);
  if (!items.length) return null;
  const still = reduce;
  return (
    <div className={`ticker ${paused ? 'paused' : ''} ${still ? 'still' : ''}`} aria-label="Score ticker">
      <span className="lab">SCORES</span>
      <div className="track"><div className="roll">{(still ? items : [...items, ...items]).map((t, i) => <span key={i} aria-hidden={i >= items.length}>{t}</span>)}</div></div>
      {!still && <button onClick={() => setPaused(!paused)} aria-pressed={paused} aria-label={paused ? 'Resume ticker' : 'Pause ticker'}>{paused ? '▶' : '❚❚'}</button>}
    </div>
  );
}

export interface MSide { people: PersonId[]; teamName: string; points?: number; seed?: string; key?: string }
export function MatchRows({ a, b, done, winner, aFrom, bFrom, noScores }: { a: MSide | null; b: MSide | null; done: boolean; winner?: 'a' | 'b' | 'tie' | null; aFrom?: string; bFrom?: string; noScores?: boolean }) {
  const row = (s: MSide | null, side: 'a' | 'b', from?: string) => (
    <div className={`mrow ${done && winner === side ? 'win' : ''} ${done && winner && winner !== side && winner !== 'tie' ? 'lose' : ''}`}>
      <span className="seed">{s?.seed ?? ''}</span>
      {s ? <span className="t">{s.teamName}<span className="m"><People ids={s.people} plain /></span></span> : <span className="t tbd">{from ?? 'TBD'}</span>}
      {noScores ? <span className="sc">{done && winner === side ? '✓' : ''}</span> : <span className="sc">{s && s.points != null ? s.points.toFixed(dp()) : '—'}</span>}
    </div>
  );
  return <>{row(a, 'a', aFrom)}{row(b, 'b', bFrom)}</>;
}

export interface GSide extends MSide { proj?: number; rosterId?: number }

/**
 * Scoreboard card. Teams sit side by side; everything about a team (name, owners, score, projection,
 * chance to win) stays in that team's column, so a percentage can never be read under the wrong name.
 */
export function MatchCard({ head, status, a, b, winner, to, mine, foot }: { head: string; status: 'live' | 'final' | 'scheduled'; a: GSide; b: GSide; winner?: 'a' | 'b' | 'tie' | null; to?: string; mine?: boolean; foot?: ReactNode }) {
  const ida = String(a.rosterId ?? a.key ?? `a:${a.people.join('+')}`), idb = String(b.rosterId ?? b.key ?? `b:${b.people.join('+')}`);
  const odds = gameOdds({ id: ida, people: a.people, points: a.points, proj: a.proj }, { id: idb, people: b.people, points: b.points, proj: b.proj }, status,
    winner === 'a' ? ida : winner === 'b' ? idb : winner === 'tie' ? 'tie' : null);
  const oa = odds[ida], ob = odds[idb];
  const [pctA, pctB] = oa.pct != null ? roundedPair(oa.pct) : [null, null];
  const pa = a.points ?? 0, pb = b.points ?? 0;
  // Whole numbers, unless rounding would make two different scores look tied.
  const dec = pairDecimals(pa, pb);
  const col = (s: GSide, o: SideOdds, pct: number | null, other: GSide, side: 'l' | 'r') => {
    const who = ownerLabel(s.people, other.people);
    const leading = status === 'final' ? o.outcome === 'won' : (s.points ?? 0) > (other.points ?? 0);
    return (
      <div className={`gcol ${side} ${leading ? 'lead' : ''} ${status === 'final' && o.outcome === 'lost' ? 'trail' : ''}`} data-team={o.id}>
        <TeamBadge people={s.people} />
        <span className="t" title={s.teamName}>{s.teamName}</span>
        <span className="m"><People ids={s.people} plain /></span>
        <span className="pts">{s.points != null ? <Num value={s.points} decimals={dec} /> : '—'}</span>
        {status !== 'final' && s.proj != null && <span className="proj">proj {s.proj.toFixed(dp())}</span>}
        <span className="odds">
          {status === 'final' ? <><b>{who}</b> · {o.outcome === 'won' ? 'Won' : o.outcome === 'lost' ? 'Lost' : 'Tied'}</>
            : pct != null ? <><b>{who}</b> · {pct}% chance to win</> : <><b>{who}</b> · Win probability unavailable</>}
        </span>
      </div>
    );
  };
  const inner = (
    <>
      <div className="gh"><span>{head}</span><span>{status === 'live' ? <><span className="livedot" />Live</> : status === 'final' ? 'Final' : 'Upcoming'}</span></div>
      <div className="gface">
        {col(a, oa, pctA, b, 'l')}
        <div className="gmid" aria-hidden="true">{status === 'final' ? 'FINAL' : 'vs'}</div>
        {col(b, ob, pctB, a, 'r')}
      </div>
      {pctA != null && pctB != null && status !== 'final' && (
        <div className="wbar" role="img" aria-label={`${ownerLabel(a.people, b.people)} ${pctA}% chance to win, ${ownerLabel(b.people, a.people)} ${pctB}%`}>
          <i style={{ width: `${pctA}%` }} /><i style={{ width: `${pctB}%` }} />
        </div>
      )}
      {status === 'final' && pa !== pb && <div className="gmargin">Won by {Math.abs(pa - pb).toFixed(dp())}</div>}
      {foot}
    </>
  );
  const label = `${a.teamName} vs ${b.teamName}, ${head}. ${status === 'final' ? 'Final' : pctA != null ? `${ownerLabel(a.people, b.people)} ${pctA}% chance to win, ${ownerLabel(b.people, a.people)} ${pctB}%` : 'Win probability unavailable'}. Open matchup`;
  return to ? <Link to={to} className={`card game ${mine ? 'mine' : ''}`} aria-label={label}>{inner}</Link> : <div className={`card game ${mine ? 'mine' : ''}`}>{inner}</div>;
}

export const matchupLink = (season: string, week: number, mid: number | string) => `/matchup/${season}/${week}/${mid}`;

export function h2hLink(a: PersonId[], b: PersonId[]) { return `/explore/h2h?a=${a[0]}&b=${b[0]}`; }

export function BracketGame({ g, teams, raw, season, noScores, payout }: { g: BGame; teams: Team[]; raw?: Record<number, SMatchup[]>; season?: string; noScores?: boolean; payout?: string }) {
  const side = (s: Seeded | null, pts?: number): MSide | null => {
    if (!s) return null;
    const t = teams.find((x) => x.key === s.key);
    return t ? { people: t.people, teamName: t.teamName, points: pts, seed: String(s.seed) } : null;
  };
  const w = g.winner ? (g.winner.key === g.a?.key ? 'a' : 'b') : null;
  const st = g.status === 'final' ? 'Final' : g.status === 'live' ? 'In progress' : g.status === 'scheduled' ? `Week ${g.week}` : `Week ${g.week}`;
  const link = g.a && g.b ? (() => {
    const ta = teams.find((t) => t.key === g.a!.key), tb = teams.find((t) => t.key === g.b!.key);
    if (!ta || !tb) return undefined;
    const ms = raw?.[g.week] ?? [];
    const ma = ms.find((m) => m.roster_id === ta.rosterId), mb = ms.find((m) => m.roster_id === tb.rosterId);
    if (season && ma && mb && ma.matchup_id != null && ma.matchup_id === mb.matchup_id) return matchupLink(season, g.week, ma.matchup_id);
    return h2hLink(ta.people, tb.people);
  })() : undefined;
  const body = (
    <>
      <div className="mhead"><span>{g.label}</span><span className={`tag ${g.status === 'live' ? 'live' : g.status === 'final' ? 'final' : ''}`}>{st}</span></div>
      <div className="mrows">
        {(() => { const a = side(g.a, g.score?.a), b = side(g.b, g.score?.b); return <MatchRows a={a} b={b} done={g.status === 'final'} winner={w} aFrom={g.aFrom} bFrom={g.bFrom} noScores={noScores} />; })()}
      </div>
      {g.purpose && <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>{g.purpose}</div>}
      {payout && <div className="payout">{payout}</div>}
      {g.tieRule && <div className="muted" style={{ fontSize: 12 }}>{g.tieRule}</div>}
      {g.score && !g.score.matchupVerified && g.status !== 'awaiting' && <div className="muted" style={{ fontSize: 12 }}>Sleeper pairing differs from F1–F2; flagged for officials.</div>}
    </>
  );
  const cls = `card bgame ${g.id === 'ch' ? 'champ' : ''}`;
  return link ? <Link to={link} className={cls} style={{ color: 'inherit', textDecoration: 'none', display: 'block' }}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function EventRow({ e }: { e: Resolved }) {
  const cert = e.certainty === 'confirmed' ? <span className="tag conf">confirmed</span> : e.certainty === 'tentative' ? <span className="tag tent">tentative</span> : <span className="tag approx">approx.</span>;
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

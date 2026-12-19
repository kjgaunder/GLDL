import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { personById, type PersonId } from '../data/league';
import type { AsyncState } from '../lib/hooks';
import { useNow, usePrefersReducedMotion } from '../lib/hooks';
import { relTime } from '../lib/time';
import type { Resolved } from '../lib/calendar';
import type { BGame, Seeded } from '../lib/bracket';
import { personName, type Team } from '../lib/model';
import { isFixtureMode, isSnapshotBuild } from '../lib/fixtures';
import { Num, TeamBadge, ThemeToggle } from './kit';
import { winChance } from '../lib/scoring';
import type { SMatchup } from '../lib/sleeper';

const base = import.meta.env.BASE_URL;
export const asset = (p: string) => base + p;

const NAV = [
  { to: '/', label: 'Home', icon: <path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z" /> },
  { to: '/league', label: 'League', icon: <path d="M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7" /> },
  { to: '/players', label: 'Players', icon: <><circle cx="12" cy="7" r="4" /><path d="M4 21v-1a6 6 0 0112 0v1M17 11l2 2 3-4" /></> },
  { to: '/explore', label: 'Explore', icon: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.5-4.5" /></> },
  { to: '/draft', label: 'Draft', icon: <path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h3" /> },
  { to: '/rules', label: 'Rules', icon: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7" /> },
];

export function Masthead({ seasonLabel }: { seasonLabel?: string }) {
  return (
    <header className="mast">
      <div className="mast-in">
        <Link to="/" className="brand" aria-label="GLDL home">
          <img src={asset('shield.svg')} alt="" width="46" height="48" />
          <span><b>GLDL</b><small>Great Lakes Dynasty League</small></span>
        </Link>
        <nav className="mast-nav" aria-label="Main">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>{n.label}</NavLink>)}
        </nav>
        <div className="mast-tools">
          {seasonLabel && <span className="season-pill" aria-label="Current season">{seasonLabel}</span>}
          <ThemeToggle />
        </div>
      </div>
      <div className="stripe" aria-hidden="true" />
      {isFixtureMode() && <div className="fixture-banner" role="status">{isSnapshotBuild ? 'PREVIEW · snapshot of real Sleeper data from Dec 19, 2026 · the deployed site loads live scores' : 'TEST FIXTURE MODE · snapshot of real Sleeper data from Dec 19, 2026 · not live'}</div>}
    </header>
  );
}

export function BottomNav() {
  return (
    <nav className="bnav" aria-label="Main">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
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
export function MatchRows({ a, b, done, winner }: { a: MSide | null; b: MSide | null; done: boolean; winner?: 'a' | 'b' | 'tie' | null; aFrom?: string; bFrom?: string }) {
  const row = (s: MSide | null, side: 'a' | 'b', from?: string) => (
    <div className={`mrow ${done && winner === side ? 'win' : ''} ${done && winner && winner !== side && winner !== 'tie' ? 'lose' : ''}`}>
      <span className="seed">{s?.seed ?? ''}</span>
      {s ? <span className="t">{s.teamName}<span className="m"><People ids={s.people} plain /></span></span> : <span className="t tbd">{from ?? 'TBD'}</span>}
      <span className="sc">{s && s.points != null ? s.points.toFixed(2) : '—'}</span>
    </div>
  );
  return <>{row(a, 'a')}{row(b, 'b')}</>;
}

export interface GSide extends MSide { proj?: number }
export function MatchCard({ head, status, a, b, winner, to, mine, foot }: { head: string; status: 'live' | 'final' | 'scheduled'; a: GSide; b: GSide; winner?: 'a' | 'b' | 'tie' | null; to?: string; mine?: boolean; foot?: ReactNode }) {
  const pa = a.points ?? 0, pb = b.points ?? 0;
  const leadA = status === 'final' ? winner === 'a' : pa > pb, leadB = status === 'final' ? winner === 'b' : pb > pa;
  const hasProj = status !== 'final' && a.proj != null && b.proj != null && (a.proj > 0 || b.proj > 0);
  const wa = hasProj ? winChance(a.proj!, b.proj!) : status === 'final' ? (winner === 'a' ? 1 : winner === 'b' ? 0 : 0.5) : pa + pb > 0 ? pa / (pa + pb) : 0.5;
  const side = (s: GSide, lead: boolean, trail: boolean) => (
    <div className={`side ${lead ? 'lead' : ''} ${trail && status === 'final' ? 'trail' : ''}`}>
      <TeamBadge people={s.people} />
      <span className="t">{s.teamName}<span className="m"><People ids={s.people} plain /></span></span>
      <span style={{ textAlign: 'right' }}><span className="pts">{s.points != null ? <Num value={s.points} /> : '—'}</span>{hasProj && s.proj != null && <span className="proj" style={{ display: 'block' }}>proj {s.proj.toFixed(1)}</span>}</span>
    </div>
  );
  const inner = (
    <>
      <div className="gh"><span>{head}</span><span>{status === 'live' ? <><span className="livedot" />Live</> : status === 'final' ? 'Final' : 'Upcoming'}</span></div>
      {side(a, leadA, leadB)}
      {side(b, leadB, leadA)}
      <div className="wbar" aria-hidden="true"><i style={{ width: `${wa * 100}%` }} /><i style={{ width: `${(1 - wa) * 100}%` }} /></div>
      {hasProj && <div className="wlab"><span>{Math.round(wa * 100)}% win chance</span><span>{Math.round((1 - wa) * 100)}%</span></div>}
      {foot}
    </>
  );
  return to ? <Link to={to} className={`card game ${mine ? 'mine' : ''}`} aria-label={`${a.teamName} vs ${b.teamName}, ${head}. Open matchup`}>{inner}</Link> : <div className={`card game ${mine ? 'mine' : ''}`}>{inner}</div>;
}

export const matchupLink = (season: string, week: number, mid: number | string) => `/matchup/${season}/${week}/${mid}`;

export function h2hLink(a: PersonId[], b: PersonId[]) { return `/explore/h2h?a=${a[0]}&b=${b[0]}`; }

export function BracketGame({ g, teams, raw, season }: { g: BGame; teams: Team[]; raw?: Record<number, SMatchup[]>; season?: string }) {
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
        {(() => { const a = side(g.a, g.score?.a), b = side(g.b, g.score?.b); return <MatchRows a={a} b={b} done={g.status === 'final'} winner={w} aFrom={g.aFrom} bFrom={g.bFrom} />; })()}
      </div>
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
    <div className="ev">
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

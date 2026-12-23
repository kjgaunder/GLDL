import { liveParams } from '../lib/query';
// Hall of Fame: Trophy room, Seasons vault, Rivalries and the Record book.
// Champions, Toilet Bowl losers and punishments come from the league history file (src/data/history.ts);
// game results come from Sleeper. Graphics are drawn here: no photos or outside artwork.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { HISTORY } from '../data/history';
import { PEOPLE, FOUNDED, type PersonId } from '../data/league';
import { personName, type Game } from '../lib/model';
import { useAll, useRows } from './exploreData';
import { allTime } from '../lib/history';
import { h2hLink } from '../components/ui';
import { whole, plural } from '../lib/format';
import { Skeleton } from '../components/kit';
import { CoChampions2022, MostTitles } from './Explore';
import { ManagerShelves } from '../components/Badges';
import { useUrlSeason } from '../components/nav';
import { useAwardRows } from '../lib/useAwardRows';
import { useLeague } from '../lib/context';
import { winnersBySeason } from '../lib/awardWinners';
import { daysLeft, punishmentWatch } from '../lib/punishment';
import { usePunishmentStatuses } from '../lib/usePunishment';
import { TitlesParts } from './Combined';

const names = (ids: PersonId[]) => ids.map(personName).join(' & ');
// How titles are won (fourth round of combining): Championship DNA, the Graveyard and the bye week effect
const TABS = [['trophy', 'Trophy room'], ['seasons', 'Seasons'], ['rivalries', 'Rivalries'], ['titles', 'How titles are won'], ['records', 'Records']] as const;
type HTab = (typeof TABS)[number][0];

// ---- drawn graphics ----
export function TrophySvg({ size = 160 }: { size?: number }) {
  return (
    <svg viewBox="0 0 120 150" width={size} height={size * 1.25} aria-hidden="true" className="hof-art">
      <defs><linearGradient id="gold" x1="0" x2="1"><stop offset="0" stopColor="#b8860b" /><stop offset=".45" stopColor="#ffd56b" /><stop offset="1" stopColor="#a8740a" /></linearGradient>
        <linearGradient id="silver" x1="0" x2="1"><stop offset="0" stopColor="#8a96a3" /><stop offset=".5" stopColor="#eef3f7" /><stop offset="1" stopColor="#7d8995" /></linearGradient></defs>
      <ellipse cx="60" cy="38" rx="30" ry="20" transform="rotate(-25 60 38)" fill="url(#silver)" stroke="#5d6975" strokeWidth="1.5" />
      <path d="M44 42 L76 30" stroke="#5d6975" strokeWidth="2" /><path d="M52 34l2 5M58 32l2 5M64 30l2 5M70 28l2 5" stroke="#5d6975" strokeWidth="1.6" />
      <path d="M52 56 L68 56 L64 92 L56 92 Z" fill="url(#gold)" />
      <path d="M40 92 L80 92 L86 112 L34 112 Z" fill="url(#gold)" />
      <rect x="28" y="112" width="64" height="16" fill="#1a2a3c" stroke="url(#gold)" strokeWidth="2" />
      <text x="60" y="124" textAnchor="middle" fontSize="9" fontWeight="800" fill="#ffd56b" fontFamily="sans-serif">GLDL</text>
    </svg>
  );
}
export function RingSvg({ size = 150 }: { size?: number }) {
  return (
    <svg viewBox="0 0 140 120" width={size} height={size * 0.86} aria-hidden="true" className="hof-art">
      <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stopColor="#a8740a" /><stop offset=".5" stopColor="#ffd56b" /><stop offset="1" stopColor="#8f6208" /></linearGradient></defs>
      <path d="M30 70 Q70 125 110 70" fill="none" stroke="url(#rg)" strokeWidth="14" />
      <rect x="28" y="14" width="84" height="70" rx="16" fill="url(#rg)" />
      <rect x="38" y="24" width="64" height="50" rx="10" fill="#10243a" />
      {Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return <circle key={i} cx={70 + Math.cos(a) * 38} cy={49 + Math.sin(a) * 31} r="3" fill="#f4f8ff" />; })}
      <text x="70" y="55" textAnchor="middle" fontSize="15" fontWeight="900" fill="#ffd56b" fontFamily="sans-serif">GLDL</text>
    </svg>
  );
}
export function HelmetSvg({ initials, flip, light }: { initials: string; flip?: boolean; light?: boolean }) {
  return (
    <svg viewBox="0 0 120 100" width="120" height="100" aria-hidden="true" className="hof-art" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M14 62 Q12 14 62 10 Q108 10 108 56 L108 70 L74 70 L66 84 L30 84 Q16 80 14 62 Z" fill={light ? '#eef2f6' : '#10243a'} stroke={light ? '#9aa7b4' : '#ffbc43'} strokeWidth="3" />
      <path d="M74 62 L116 62 M80 70 L116 70 M96 56 L96 84" stroke={light ? '#10243a' : '#ffbc43'} strokeWidth="4" fill="none" />
      <text x="52" y="52" textAnchor="middle" fontSize="26" fontWeight="900" fill={light ? '#10243a' : '#ffbc43'} fontFamily="sans-serif" style={flip ? { transform: 'scaleX(-1)', transformOrigin: '52px 44px' } : undefined}>{initials}</text>
    </svg>
  );
}
export function BookSvg() {
  return (
    <svg viewBox="0 0 150 100" width="150" height="100" aria-hidden="true" className="hof-art">
      <path d="M75 20 Q45 8 10 14 L10 86 Q45 80 75 92 Z" fill="#6b4a2a" stroke="#ffbc43" strokeWidth="2" />
      <path d="M75 20 Q105 8 140 14 L140 86 Q105 80 75 92 Z" fill="#7a5532" stroke="#ffbc43" strokeWidth="2" />
      {[30, 40, 50, 60, 70].map((y) => <path key={y} d={`M20 ${y} Q45 ${y - 5} 66 ${y + 2}`} stroke="#d9c39a" strokeWidth="1.5" fill="none" />)}
      <circle cx="108" cy="50" r="18" fill="none" stroke="#ffbc43" strokeWidth="2" /><text x="108" y="55" textAnchor="middle" fontSize="11" fontWeight="900" fill="#ffbc43" fontFamily="sans-serif">GLDL</text>
    </svg>
  );
}
const initialsOf = (ids: PersonId[]) => ids.map((id) => personName(id).split(' ').map((w) => w[0]).join('')).join('/');

// ---- shared data ----
const finals = (games?: Game[]) => (games ?? []).filter((g) => g.final);
const hasP = (side: Game['a'], p: PersonId) => side.people.includes(p);

export default function HallOfFame() {
  const [sp, setSp] = useSearchParams();
  const tab = (TABS.find(([k]) => k === sp.get('tab'))?.[0] ?? 'trophy') as HTab;
  const all = useAll(), bar = useRef<HTMLDivElement>(null);
  // on a phone the row scrolls: keep the open tab in sight
  useEffect(() => { bar.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [tab]);
  return (<>
    <div className="hof">
      <header className="hof-head"><h1>Hall of Fame</h1><span className="hof-est">Est. {FOUNDED}</span>
        <div className="hof-tabrow"><div className="hof-tabs" role="tablist" ref={bar}>{TABS.filter(([k]) => k !== 'records').map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { const n = liveParams(sp); if (k === 'trophy') n.delete('tab'); else n.set('tab', k); n.delete('y'); n.delete('part'); setSp(n, { replace: true }); }}>{l}</button>)}<Link className="hof-tablink" to="/explore/records">Record book ›</Link></div></div>
      </header>
      {tab === 'trophy' && <TrophyRoom />}
      {tab === 'seasons' && <SeasonVault games={all.data?.games} seasons={all.data?.seasons} />}
      {tab === 'rivalries' && (all.data ? <Rivalries games={all.data.games} /> : <Skeleton rows={4} />)}
      {/* one record book (Dec 2026): the Records tab opens it, the same page every record link goes to */}
      {tab === 'records' && <Navigate to="/explore/records" replace />}
      {tab !== 'titles' && <p className="small hof-foot">Champions, Toilet Bowl losers and punishments: the league history file and meeting votes. Game results: Sleeper.</p>}
    </div>
    {/* the hosted pages keep the site's usual light look, under the Hall's header and tabs */}
    {tab === 'titles' && <div className="hof-titles"><TitlesParts /></div>}
  </>);
}

function TrophyRoom() {
  const titled = HISTORY.filter((h) => h.champions.length);
  const latest = titled[0];
  if (!latest) return <div className="card empty">No champions recorded yet.</div>;
  const c = latest.champions[0];
  return (
    <>
      <section className="hof-hero">
        <div className="hof-hero-txt">
          <div className="hof-kicker">{latest.season} Champion{latest.champions.length > 1 ? 's' : ''}</div>
          <h2>{latest.champions.map((x) => names(x.people)).join(' & ')}</h2>
          {c.points != null && latest.runnerUp?.points != null && <div className="hof-score">{whole(c.points)} – {whole(latest.runnerUp.points)}</div>}
          {latest.runnerUp && <div className="hof-kicker">vs {names(latest.runnerUp.people)}</div>}
          <Link className="hof-btn" to={`/hall?tab=seasons&y=${latest.season}`}>View season ›</Link>
        </div>
        <TrophySvg size={150} />
      </section>
      <section>
        <h2 className="hof-h2">Championship banners</h2>
        <div className="banners">
          {titled.map((h) => (
            <Link key={h.season} to={`/hall?tab=seasons&y=${h.season}`} className="banner">
              <span className="banner-rod" />
              <span className="banner-cloth">
                <b>{h.season}</b>
                {h.champions.map((x, i) => <span key={i} className="banner-nm">{names(x.people)}</span>)}
                {h.champions.length > 1 && <em>Co-champions</em>}
                {h.champions.length === 1 && h.champions[0].label && <em>{h.champions[0].label}</em>}
              </span>
            </Link>
          ))}
        </div>
        {titled.some((h) => h.season === '2022' && h.champions.length > 1) && <div className="hof-co"><CoChampions2022 /></div>}
      </section>
      <MostTitlesBox />
      <PunishmentWatch />
      <AwardWinnersSection />
      <section>
        <h2 className="hof-h2">Trophy shelves</h2>
        <p className="small" style={{ marginTop: -4 }}>Titles, records held, points crowns, top-score weeks and milestones, all from real results. Tap a name for the manager page.</p>
        <ManagerShelves people={NOW_HERE} />
      </section>
    </>
  );
}

const NOW_HERE = PEOPLE.filter((p) => !p.former);
/** The current season's Toilet Bowl punishment: who could still lose it, or who owes it and how long they have. */
function PunishmentWatch() {
  const { current, games } = useLeague();
  const statuses = usePunishmentStatuses();
  const cur = current.data, sg = games.data;
  if (!cur || !sg) return null;
  const w = punishmentWatch(cur.season, sg.games, HISTORY.find((h) => h.season === cur.season), statuses);
  if (!w) return null;
  const task = w.task ?? 'Chosen at the league meeting';
  const d = daysLeft(w);
  return (
    <section className="hof-pun" aria-label="Punishment watch">
      <h2 className="hof-h2">Punishment watch</h2>
      <div className="hof-pun-card">
        <div className="hof-pun-task"><span>{w.season} punishment (B3)</span><b>{task}</b></div>
        {w.loser ? (
          <div className="hof-pun-who">
            <span>Owed by</span><b>{names(w.loser)}</b>
            {w.status?.done ? <em className="done">Done{w.status.date ? ` · ${w.status.date}` : ''}{w.status.note ? ` · ${w.status.note}` : ''}</em>
              : <em>Due {w.dueLabel}{d >= 0 ? ` · ${d} day${d === 1 ? '' : 's'} left` : ' · overdue'}</em>}
          </div>
        ) : w.atRisk.length ? (
          <div className="hof-pun-who">
            <span>{w.atRisk[0].stage === 'final' ? 'One of these two will owe it' : 'Still in danger'}</span>
            <b>{w.atRisk.map((x) => names(x.people)).join(w.atRisk[0].stage === 'final' ? ' or ' : ', ')}</b>
            <em>Due {w.dueLabel} · <Link to="/league?tab=bracket">Toilet Bowl ›</Link></em>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Official B2 award winners, as the League Officials recorded them (shown once any are recorded). */
function AwardWinnersSection() {
  const rows = useAwardRows();
  if (!rows.length) return null;
  return (
    <section>
      <h2 className="hof-h2">Award winners</h2>
      <p className="small" style={{ marginTop: -4 }}>The B2 awards, as recorded by the League Officials.</p>
      <div className="hof-awards">{winnersBySeason(rows).map(([season, list]) => (
        <div key={season} className="hof-aw-season"><b className="hof-aw-y">{season}</b>
          <ul>{list.map((r) => <li key={r.award}><span className="hof-aw-n">{r.award}</span> <span>{r.winners.map((w, i) => <span key={i}>{i ? ' and ' : ''}{w.player ? <>{w.player_id ? <Link to={`/explore/player/${w.player_id}`}>{w.player}</Link> : w.player} <span className="hof-aw-t">({names(w.people as PersonId[])})</span></> : names(w.people as PersonId[])}</span>)}</span></li>)}</ul>
        </div>
      ))}</div>
    </section>
  );
}

function SeasonVault({ seasons }: { games?: Game[]; seasons?: { season: string; teams: { rosterId: number; people: PersonId[] }[] }[] }) {
  const [sp, setSp] = useSearchParams();
  const years = HISTORY.map((h) => h.season).sort();
  const y = sp.get('y') && years.includes(sp.get('y')!) ? sp.get('y')! : (HISTORY.find((h) => h.champions.length)?.season ?? years[years.length - 1]);
  const h = HISTORY.find((x) => x.season === y)!;
  const setY = (v: string) => { const n = liveParams(sp); n.set('y', v); setSp(n, { replace: true }); };
  const champ = h.champions[0];
  const rid = champ && seasons?.find((s) => s.season === y)?.teams.find((t) => t.people.some((p) => champ.people.includes(p)))?.rosterId;
  const i = years.indexOf(y);
  const live = !h.champions.length;
  return (
    <>
      <div className="yr-pick" role="group" aria-label="Season">
        <button aria-label="Earlier season" disabled={i <= 0} onClick={() => setY(years[i - 1])}>‹</button>
        {years.map((v) => <button key={v} className={v === y ? 'on' : ''} aria-pressed={v === y} onClick={() => setY(v)}>{v}</button>)}
        <button aria-label="Later season" disabled={i >= years.length - 1} onClick={() => setY(years[i + 1])}>›</button>
      </div>
      <section className="hof-hero vault">
        <div className="hof-hero-txt">
          <div className="hof-year">{y}</div>
          <h2>Season vault</h2>
          <div className="hof-kicker">{live ? 'Season in progress' : h.champions.length > 1 ? 'Co-champions' : 'Champion'}</div>
          {!live && <div className="hof-nm">{h.champions.map((x) => names(x.people)).join(' & ')}</div>}
        </div>
        <RingSvg size={140} />
      </section>
      {!live && h.runnerUp && champ && <section className="champ-card">
        <div className="champ-h">Championship{h.championshipWeeks ? ` · Weeks ${h.championshipWeeks}` : ''}</div>
        <div className="champ-row win"><span>♛ {names(champ.people)}</span><b>{champ.points == null ? '—' : whole(champ.points)}</b></div>
        <div className="champ-row"><span>{names(h.runnerUp.people)}</span><b>{h.runnerUp.points == null ? '—' : whole(h.runnerUp.points)}</b></div>
      </section>}
      <h2 className="hof-h2 center">Explore the season</h2>
      <div className="hof-links">
        <Link to={`/explore/season/${y}?tab=standings`}>Standings</Link>
        <Link to={`/explore/season/${y}?tab=playoffs`}>Playoff bracket</Link>
        <Link to={`/explore/season/${y}?tab=weeks`}>Week by week</Link>
        {rid ? <Link to={`/wrapped/${y}/${rid}`}>Season Wrapped</Link> : <Link to={`/explore/season/${y}`}>Season overview</Link>}
      </div>
      {(h.bottom || h.punishment) && <section className="toilet">
        <span className="toilet-art" aria-hidden="true">🚽</span>
        <div><em>{h.bottom?.label ?? 'Toilet Bowl'}</em><b>{h.bottom ? names(h.bottom.people) : live ? 'To be decided' : '—'}</b></div>
        <div><em>Punishment</em><b>{h.punishment ?? 'None recorded'}</b></div>
      </section>}
      {h.notes?.length ? <ul className="small hof-notes">{h.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}
    </>
  );
}

// ---- rivalries ----
export interface Series { a: PersonId; b: PersonId; aw: number; bw: number; t: number; games: number; playoff: number; close: number; list: Game[] }
export function series(games: Game[], a: PersonId, b: PersonId): Series {
  const list = finals(games).filter((g) => (hasP(g.a, a) && hasP(g.b, b)) || (hasP(g.a, b) && hasP(g.b, a)));
  let aw = 0, bw = 0, t = 0, close = 0, playoff = 0;
  for (const g of list) { const [x, y] = hasP(g.a, a) ? [g.a, g.b] : [g.b, g.a]; if (x.points > y.points) aw++; else if (y.points > x.points) bw++; else t++; if (Math.abs(x.points - y.points) < 8) close++; if (g.type === 'playoff') playoff++; }
  return { a, b, aw, bw, t, games: list.length, playoff, close, list };
}

function Rivalries({ games }: { games: Game[] }) {
  const people = PEOPLE.filter((p) => !p.former || finals(games).some((g) => g.a.people.includes(p.id) || g.b.people.includes(p.id)));
  const latest = HISTORY.find((h) => h.champions.length && h.runnerUp);
  const [a, setA] = useState<PersonId>(latest?.champions[0].people[0] ?? people[0].id);
  const [b, setB] = useState<PersonId>(latest?.runnerUp?.people[0] ?? people[1].id);
  const s = series(games, a, b);
  const champMeet = HISTORY.filter((h) => h.runnerUp && h.champions.some((c) => (c.people.includes(a) && h.runnerUp!.people.includes(b)) || (c.people.includes(b) && h.runnerUp!.people.includes(a))));
  const more = useMemo(() => {
    const out: Series[] = [];
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) { const x = series(games, people[i].id, people[j].id); if (x.games >= 4) out.push(x); }
    return out.sort((x, y) => (y.playoff * 3 + y.close * 2 + y.games - Math.abs(y.aw - y.bw) * 2) - (x.playoff * 3 + x.close * 2 + x.games - Math.abs(x.aw - x.bw) * 2)).filter((x) => !((x.a === a && x.b === b) || (x.a === b && x.b === a))).slice(0, 4);
  }, [games, people, a, b]);
  return (
    <>
      <div className="riv-pick"><select aria-label="First manager" value={a} onChange={(e) => setA(e.target.value)}>{people.filter((p) => p.id !== b).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><span>vs</span><select aria-label="Second manager" value={b} onChange={(e) => setB(e.target.value)}>{people.filter((p) => p.id !== a).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <section className="hof-hero riv">
        <div className="hof-kicker center">All-time series</div>
        <div className="riv-helmets"><div><HelmetSvg initials={initialsOf([a])} /><b>{personName(a)}</b></div><span className="riv-vs">VS</span><div><HelmetSvg initials={initialsOf([b])} flip light /><b>{personName(b)}</b></div></div>
        <div className="riv-score">{s.aw} – {s.bw}{s.t ? ` – ${s.t}` : ''}</div>
        <div className="center small">{s.games} game{s.games === 1 ? '' : 's'}{s.playoff ? ` · ${s.playoff} playoff meeting${s.playoff > 1 ? 's' : ''}` : ''}{s.close ? ` · ${s.close} decided by under 8` : ''}</div>
        <div className="center"><Link className="hof-btn" to={h2hLink([a], [b])}>View all meetings ›</Link></div>
      </section>
      {champMeet.map((h) => <section key={h.season} className="champ-card"><div className="champ-h">🏆 {h.season} Championship</div><div className="champ-row win"><span>{names(h.champions[0].people)}</span><b>{h.champions[0].points == null ? '—' : `${whole(h.champions[0].points)} – ${h.runnerUp!.points == null ? '—' : whole(h.runnerUp!.points)}`}</b><span>{names(h.runnerUp!.people)}</span></div></section>)}
      {s.games === 0 && <div className="card empty">These two have never played each other.</div>}
      <h2 className="hof-h2 center">More rivalries</h2>
      {more.map((x) => <button key={x.a + x.b} className="riv-row" onClick={() => { setA(x.a); setB(x.b); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
        <span>{personName(x.a)}</span><span className="riv-mid"><b>{x.aw} – {x.bw}</b><small>{plural(x.games, 'game')} · {x.playoff ? `${x.playoff} playoff meeting${x.playoff > 1 ? 's' : ''}` : `${x.close} decided by under 8`}</small></span><span>{personName(x.b)}</span><i>›</i>
      </button>)}
      <Link className="hof-cta" to="/explore/managers">Compare managers</Link>
    </>
  );
}

// ---- record book ----
type Scope = 'regular' | 'playoff';
export function bookRows(games: Game[], season: string | 'all', scope: Scope) {
  const gs = finals(games).filter((g) => (season === 'all' || g.season === season) && (scope === 'regular' ? g.type === 'regular' : g.type !== 'regular'));
  const m = new Map<string, { people: PersonId[]; w: number; l: number; t: number; pf: number; seq: { s: string; w: number; r: 'W' | 'L' | 'T' }[] }>();
  for (const g of gs) for (const [x, y] of [[g.a, g.b], [g.b, g.a]] as const) {
    const k = [...x.people].sort().join('+'); const r = m.get(k) ?? { people: x.people, w: 0, l: 0, t: 0, pf: 0, seq: [] };
    const res = x.points > y.points ? 'W' : x.points < y.points ? 'L' : 'T'; if (res === 'W') r.w++; else if (res === 'L') r.l++; else r.t++;
    r.pf += x.points; r.seq.push({ s: g.season, w: g.weeks[0], r: res }); m.set(k, r);
  }
  return [...m.values()].map((r) => {
    const seq = r.seq.sort((a, b) => a.s.localeCompare(b.s) || a.w - b.w);
    let cur = 0; for (let i = seq.length - 1; i >= 0 && seq[i].r === 'W'; i--) cur++;
    let best = 0, run = 0; for (const x of seq) { run = x.r === 'W' ? run + 1 : 0; best = Math.max(best, run); }
    return { ...r, curStreak: cur, bestStreak: best };
  });
}

/** Everyone with a title, most first (from the old Champions & seasons page, Dec 2026). */
function MostTitlesBox() {
  const all = useAll(); const rows = useRows(all.data);
  const lines = useMemo(() => allTime(rows, all.data?.games ?? []), [rows, all.data]);
  if (!lines.some((l) => l.titles.length)) return null;
  return <section><h2 className="hof-h2">Most titles</h2><MostTitles lines={lines} /></section>;
}

/** The season-by-season record book, shown on the record book page (Dec 2026). */
export function HallRecordBook() {
  const all = useAll();
  return all.data ? <div className="hof"><RecordBook games={all.data.games} /></div> : <Skeleton rows={4} />; // the Hall's gold on navy, wherever it sits
}

function RecordBook({ games }: { games: Game[] }) {
  const seasons = [...new Set(finals(games).map((g) => g.season))].sort().reverse();
  // the season lives in the address, like every other page, so the season bar and links carry it
  const [season, setSeason] = useUrlSeason(seasons[0] ?? 'all', ['all', ...seasons]);
  const [scope, setScope] = useState<Scope>('regular');
  const rows = bookRows(games, season, scope);
  const isCur = season === seasons[0];
  if (!rows.length) return <><BookControls {...{ seasons, season, setSeason, scope, setScope }} /><div className="card empty">No {scope === 'regular' ? 'regular-season' : 'playoff'} games recorded for {season === 'all' ? 'any season' : season} in Sleeper’s data.</div></>;
  const byPf = [...rows].sort((a, b) => b.pf - a.pf);
  const pct = (r: (typeof rows)[number]) => (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t);
  const bestRec = [...rows].sort((a, b) => pct(b) - pct(a) || b.w - a.w);
  const topRec = bestRec.filter((r) => pct(r) === pct(bestRec[0]) && r.w === bestRec[0].w);
  const streakKey = isCur ? 'curStreak' : 'bestStreak';
  const st = [...rows].sort((a, b) => b[streakKey] - a[streakKey]);
  const topSt = st.filter((r) => r[streakKey] === st[0][streakKey]);
  return (
    <>
      <BookControls {...{ seasons, season, setSeason, scope, setScope }} />
      <section className="hof-hero book">
        <div className="hof-hero-txt"><div className="hof-kicker">Most points for</div><div className="hof-big">{whole(byPf[0].pf)}</div><div className="hof-nm">{names(byPf[0].people)}</div></div>
        <BookSvg />
      </section>
      <h2 className="hof-h2 center">Scoring leaders</h2>
      <ol className="hof-ldr">{byPf.slice(0, 5).map((r, i) => <li key={r.people.join()}><b>{i + 1}</b><span>{names(r.people)}</span><em>{whole(r.pf)}</em></li>)}</ol>
      <div className="hof-pair">
        <section><div className="hof-kicker">Best record</div><div className="hof-big sm">{bestRec[0].w}–{bestRec[0].l}{bestRec[0].t ? `–${bestRec[0].t}` : ''}</div>{topRec.map((r) => <div key={r.people.join()} className="hof-nm sm">{names(r.people)}</div>)}</section>
        <section><div className="hof-kicker">{isCur ? 'Active win streak' : 'Longest win streak'}</div><div className="hof-big sm">{st[0][streakKey]} win{st[0][streakKey] === 1 ? '' : 's'}</div>{st[0][streakKey] > 0 ? topSt.map((r) => <div key={r.people.join()} className="hof-nm sm">{names(r.people)}</div>) : <div className="small">No one is on a streak</div>}</section>
      </div>
      <Link className="hof-cta" to="/explore/records?tab=book">All-time records ›</Link>
      {season !== 'all' && Number(season) <= FOUNDED && <p className="small hof-notes">{FOUNDED} results aren’t in Sleeper’s data; see the season page for that year’s standings.</p>}
    </>
  );
}

function BookControls({ seasons, season, setSeason, scope, setScope }: { seasons: string[]; season: string; setSeason: (s: string) => void; scope: Scope; setScope: (s: Scope) => void }) {
  return (
    <div className="book-ctl">
      <div className="hof-seg" role="group" aria-label="Games">{([['regular', 'Regular season'], ['playoff', 'Playoffs']] as [Scope, string][]).map(([k, l]) => <button key={k} className={scope === k ? 'on' : ''} aria-pressed={scope === k} onClick={() => setScope(k)}>{l}</button>)}</div>
      <select aria-label="Season" value={season} onChange={(e) => setSeason(e.target.value)}><option value="all">All-time</option>{seasons.map((s) => <option key={s}>{s}</option>)}</select>
    </div>
  );
}

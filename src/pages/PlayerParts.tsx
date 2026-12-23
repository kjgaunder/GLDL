// Player profile pieces: the header (Sleeper headshot, jersey number, team), the watch list star,
// and the "this week" box. Headshots load from Sleeper's image server; nothing is hosted here.
import { fuse, fuseOf, pc, useBombs } from '../lib/bombs';
import { BlockChip } from '../components/TradeBlockBits';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { SPlayer } from '../lib/sleeper';
import { sleeper } from '../lib/sleeper';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { lineIndex } from '../lib/weekdata';
import { margin, whole } from '../lib/format';
import { shortTeam, weekStarted, type Team } from '../lib/model';
import { showProj } from '../components/prefs';
import { pw } from '../lib/pronoun';
import { useValues } from './valueData';
import { useContractNote } from '../lib/contracts';

const WATCH = 'gldl.watch';
export function watchList(): string[] { try { return JSON.parse(localStorage.getItem(WATCH) ?? '[]'); } catch { return []; } }
function setWatch(ids: string[]) { try { localStorage.setItem(WATCH, JSON.stringify(ids)); } catch { /* storage blocked */ } }

export function WatchStar({ pid, name }: { pid: string; name: string }) {
  const [on, setOn] = useState(() => watchList().includes(pid));
  const toggle = () => { const cur = watchList(); const next = on ? cur.filter((x) => x !== pid) : [...cur, pid]; setWatch(next); setOn(!on); };
  return (
    <button className={`watch ${on ? 'on' : ''}`} onClick={toggle} aria-pressed={on} aria-label={on ? `Remove ${name} from your watch list` : `Add ${name} to your watch list`} title={on ? 'On your watch list' : 'Add to watch list'}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
    </button>
  );
}

const isTeamId = (pid: string) => /^[A-Z]{2,3}$/.test(pid);

export function PlayerHero({ pid, p, name, owner, known }: { pid: string; p?: SPlayer; name: string; owner?: Team; /** the league's rosters are in, so "nobody's" is a fact */ known: boolean }) {
  const [imgOk, setImgOk] = useState(true);
  const contract = useContractNote(p);
  const parts = name.split(' ');
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : '', last = parts[parts.length - 1];
  const meta = [p?.team ?? (p ? 'Free agent' : null), p?.position, p?.number != null ? `#${p.number}` : null].filter(Boolean).join(', ');
  return (
    <section className={`p-hero ${p?.position ? `pb-${p.position}` : ''}`} data-crumb={name || undefined}>
      {p?.number != null && <span className="p-num" aria-hidden="true">{p.number}</span>}
      {!isTeamId(pid) && imgOk && <img className="p-shot" src={`https://sleepercdn.com/content/nfl/players/${pid}.jpg`} alt="" loading="lazy" onError={() => setImgOk(false)} />}
      <div className="p-txt">
        <h1>{!name ? <span className="skel p-wait" role="status" aria-label="Loading" /> : <>{first && <><span>{first}</span>{' '}</>}{last}</>}</h1>
        {meta && <div className="p-meta">{meta}</div>}
        <div className="p-chips">
          <ValueTag pid={pid} />
          {owner ? <Link className="p-chip" to={`/team/${owner.season}/${owner.rosterId}`} title={owner.teamName}>{shortTeam(owner.people)}’s roster</Link> : p && known ? <Link className="p-chip ghost" to="/free-agents">Not on a GLDL roster</Link> : null}
          <BlockChip pid={pid} owner={owner} />
          <FuseChip pid={pid} />
          {contract?.contractYear && <span className="p-chip cy" title={`${contract.season} is the last season of his NFL contract (${contract.source}, checked ${contract.fetched})`}>Contract year</span>}
          {p?.injury_status && <span className="p-chip warn">{p.injury_status}{p.injury_body_part ? `, ${p.injury_body_part.toLowerCase()}` : ''}</span>}
        </div>
      </div>
      <WatchStar pid={pid} name={name} />
    </section>
  );
}

/** On an older player: how short his fuse is, or the season he went off (Player values · Time bombs). */
function FuseChip({ pid }: { pid: string }) {
  const f = useBombs().data, t = f?.now.find((x) => x.p === pid), x = f?.off.find((y) => y.p === pid); if (!f || (!x && !(t && fuse(t.gone) < 3))) return null;
  return <Link className="p-chip fuse" to={`/explore/player/${pid}?tab=dynasty`} title={t ? `${pc(t.gone[1])} chance he’s gone for good by ${Number(f.season) + 2}` : undefined}>{t ? `Time bomb: ${fuseOf(t.gone)[1].toLowerCase()}` : `Went off in ${x!.s}`}</Link>;
}
/** Points, projection and the difference for the current (or most recent) GLDL week. Before his NFL game kicks off
 *  the week is upcoming: projection only, never "0 points, 17 below projection" (audit, Dec 2026). */
export function ThisWeek({ pid, players }: { pid: string; players?: Record<string, SPlayer> }) {
  const W = pw(pid);
  const { current, games, week } = useLeague();
  const cur = current.data;
  const season = cur?.season ?? '';
  const w = week ?? 0;
  const raw = games.data?.raw[w];
  const m = raw?.find((x) => x.players?.includes(pid));
  const proj = useAsync(() => (season && w ? sleeper.projections(season, w).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [season, w]);
  const sched = useAsync(() => (season && w ? sleeper.schedule(season).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [season, w], { visibleMs: 5 * 60_000 });
  if (!cur || !w || !games.data) return null;
  const idx = proj.data ? lineIndex(proj.data, cur.league.scoring_settings ?? {}) : undefined;
  const pr = idx?.get(pid)?.pts;
  const team = /^[A-Z]{2,3}$/.test(pid) ? pid : players?.[pid]?.team ?? null;
  const game = team ? sched.data?.find((g) => g.week === w && (g.home === team || g.away === team)) : undefined;
  // his game's state: from the NFL schedule when it's loaded, else from whether the week has any points yet
  const state: 'pre' | 'live' | 'final' | 'bye' | 'postponed' = sched.data && team
    ? !game ? 'bye' : game.status === 'complete' ? 'final' : game.status === 'in_game' ? 'live' : /postpon|delay|suspend/i.test(game.status) ? 'postponed' : 'pre'
    : weekStarted(raw) ? 'final' : 'pre';
  const counts = state === 'live' || state === 'final';
  const pts = counts ? m?.players_points?.[pid] : undefined;
  const started = m?.starters?.includes(pid);
  const projOk = showProj() && pr != null && state !== 'bye';
  // a free agent with nothing to show this week gets no card at all, rather than an empty one
  if (!m && !projOk) return null;
  const kick = game?.date ? new Date(`${game.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : null;
  const head = !m ? 'Not on a GLDL roster this week' : state === 'pre' ? (started ? 'In a GLDL starting lineup' : 'On a GLDL bench') : started ? 'Started in GLDL' : 'On a GLDL bench';
  const tag = state === 'pre' ? (kick ? `${W.He} plays ${kick}` : 'Upcoming') : state === 'live' ? 'Live' : state === 'bye' ? 'Bye week' : state === 'postponed' ? 'Postponed' : 'Final';
  const note = state === 'pre' ? (projOk ? 'Sleeper’s projection. No points until he plays.' : 'No projection yet.') : state === 'bye' ? (isTeamId(pid) ? 'No game this week.' : 'His NFL team doesn’t play this week.') : state === 'postponed' ? `${W.His} NFL game was postponed; points count when it’s played.` : counts && m && pts == null ? `Points show once ${W.his} GLDL team’s lineup is in Sleeper’s data.` : null;
  return (
    <section className="card tw">
      <div><h3>Week {w}</h3><p className="small">{head}. <span className={state === 'live' ? 'tag live' : ''}>{tag}</span>.{note ? <span className="muted"> {note}</span> : null}</p></div>
      <div className="tw-grid">
        {counts && (m || pts != null) && <div><b>{pts == null ? '—' : whole(pts)}</b><span>{state === 'live' ? 'so far' : 'points'}</span></div>}
        {projOk && <div><b>{whole(pr!)}</b><span>projected</span></div>}
        {projOk && counts && pts != null && <div><b className={pts - pr! >= 0 ? 'g' : 'r2'}>{pts - pr! >= 0 ? '+' : '−'}{margin(Math.abs(pts - pr!))}</b><span>{pts - pr! >= 0 ? 'above' : 'below'}</span></div>}
      </div>
    </section>
  );
}

/** A header tag from his real value rank, e.g. "Top 10 dynasty value" or "RB3 in dynasty value". */
export function ValueTag({ pid }: { pid: string }) {
  const V = useValues();
  const v = V.vals?.get(pid);
  if (!V.vals || !v || !(v.trade > 0) || v.pos === 'K' || v.pos === 'DEF') return null;
  const pool = [...V.vals.values()].filter((x) => x.trade > 0 && x.pos !== 'K' && x.pos !== 'DEF').sort((a, b) => b.trade - a.trade);
  const rk = pool.indexOf(v) + 1, prk = pool.filter((x) => x.pos === v.pos).indexOf(v) + 1;
  const t = rk <= 10 ? 'Top 10 dynasty value' : rk <= 25 ? 'Top 25 dynasty value' : prk <= 5 ? `${v.pos}${prk} in dynasty value` : v.rookie ? 'Rookie' : rk <= 60 ? 'Top 60 dynasty value' : null;
  return t ? <span className="p-chip" title="From the site’s RosterAudit-based values">{t}</span> : null;
}

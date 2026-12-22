// Player profile pieces: the header (Sleeper headshot, jersey number, team), the watch list star,
// and the "this week" box. Headshots load from Sleeper's image server; nothing is hosted here.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { SPlayer } from '../lib/sleeper';
import { sleeper } from '../lib/sleeper';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { lineIndex } from '../lib/weekdata';
import { margin, whole } from '../lib/format';
import { teamPeopleLabel, type Team } from '../lib/model';
import { showProj } from '../components/prefs';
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

export function PlayerHero({ pid, p, name, owner }: { pid: string; p?: SPlayer; name: string; owner?: Team }) {
  const [imgOk, setImgOk] = useState(true);
  const contract = useContractNote(p);
  const parts = name.split(' ');
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : '', last = parts[parts.length - 1];
  const meta = [p?.team ?? (p ? 'Free agent' : null), p?.position, p?.number != null ? `#${p.number}` : null].filter(Boolean).join(' · ');
  return (
    <section className={`p-hero ${p?.position ? `pb-${p.position}` : ''}`}>
      {p?.number != null && <span className="p-num" aria-hidden="true">{p.number}</span>}
      {!isTeamId(pid) && imgOk && <img className="p-shot" src={`https://sleepercdn.com/content/nfl/players/${pid}.jpg`} alt="" loading="lazy" onError={() => setImgOk(false)} />}
      <div className="p-txt">
        <h1>{first && <span>{first}</span>}{last}</h1>
        {meta && <div className="p-meta">{meta}</div>}
        <div className="p-chips">
          <ValueTag pid={pid} />
          {owner ? <Link className="p-chip" to={`/team/${owner.season}/${owner.rosterId}`}>On {owner.teamName} · {teamPeopleLabel(owner.people)}</Link> : p ? <Link className="p-chip ghost" to="/free-agents">Not on a GLDL roster</Link> : null}
          {contract?.contractYear && <span className="p-chip cy" title={`${contract.season} is the last season of his NFL contract (${contract.source}, checked ${contract.fetched})`}>Contract year</span>}
          {p?.injury_status && <span className="p-chip warn">{p.injury_status}{p.injury_body_part ? ` · ${p.injury_body_part}` : ''}</span>}
        </div>
      </div>
      <WatchStar pid={pid} name={name} />
    </section>
  );
}

/** Points, projection and the difference for the current (or most recent) GLDL week. */
export function ThisWeek({ pid }: { pid: string }) {
  const { current, games, week } = useLeague();
  const cur = current.data;
  const season = cur?.season ?? '';
  const w = week ?? 0;
  const raw = games.data?.raw[w];
  const m = raw?.find((x) => x.players?.includes(pid));
  const proj = useAsync(() => (season && w ? sleeper.projections(season, w).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [season, w]);
  if (!cur || !w) return null;
  const idx = proj.data ? lineIndex(proj.data, cur.league.scoring_settings ?? {}) : undefined;
  const pr = idx?.get(pid)?.pts;
  const pts = m?.players_points?.[pid];
  const started = m?.starters?.includes(pid);
  const projOk = showProj() && pr != null;
  // a free agent with nothing to show this week gets no card at all, rather than an empty one
  if (!m && !projOk) return null;
  return (
    <section className="card pad tw">
      <div className="ms-head"><h3>Week {w}</h3><span className="muted small">{m ? (started ? 'Started in GLDL' : 'On a GLDL bench') : 'Not on a GLDL roster this week'}</span></div>
      <div className="tw-grid">
        {(m || pts != null) && <div><b>{pts == null ? '—' : whole(pts)}</b><span>Points</span></div>}
        {projOk && <div><b>{whole(pr!)}</b><span>Projected</span></div>}
        {projOk && pts != null && <div><b className={pts - pr! >= 0 ? 'g' : 'r2'}>{pts - pr! >= 0 ? '+' : '−'}{margin(Math.abs(pts - pr!))}</b><span>{pts - pr! >= 0 ? 'Above' : 'Below'} projection</span></div>}
      </div>
      {m && pts == null && <div className="small muted">Points show here once his team’s GLDL lineup is in Sleeper’s data for this week.</div>}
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

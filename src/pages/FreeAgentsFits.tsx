// Waiver wire pieces for the Free agents page: Team fits (needs for the coming week from byes and injuries,
// position chips, free agents sorted by projection with a drop-down of last week's usage and recent games)
// and the Watchlist. Read-only: claims still happen in Sleeper.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { whole } from '../lib/format';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import type { SGame, SMatchup, SPlayer, SStatLine } from '../lib/sleeper';
import { watchList } from './PlayerParts';
import { useLeague } from '../lib/context';
import { useUsage } from './usageData';
import { PlayoffSchedule } from '../components/PlayoffSchedule';
import { pctTxt, shareOf } from '../lib/share';

export interface WRow { pid: string; name: string; pos: string; nfl: string; inj?: string | null; proj: number | null; season: number; recent: number | null; value: number | null; opp: string | null; owner?: string | null }
export interface WeekLine { week: number; idx: Map<string, { pts: number; line: SStatLine }> }

const OUT = new Set(['Out', 'IR', 'PUP', 'Suspended', 'Doubtful', 'NA']);
const FIT_POS = ['ALL', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'];

export interface Need { pos: string; title: string; text: string; urgent: boolean }

/** Holes for the coming week: recent starters on bye or hurt, and positions that can't be filled. */
export function teamNeeds(ids: string[], reserve: string[], lastStarters: string[], players: Record<string, SPlayer> | undefined, byeTeams: Set<string> | null, week: number): Need[] {
  const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : playerPositions(players, p)[0] ?? '');
  const why = (p: string) => { const tm = /^[A-Z]{2,3}$/.test(p) ? p : players?.[p]?.team; if (reserve.includes(p)) return 'on IR'; if (!tm) return 'without an NFL team'; if (byeTeams?.has(tm)) return 'on bye'; const s = players?.[p]?.injury_status; return s && OUT.has(s) ? (s === 'Doubtful' ? 'doubtful' : `listed ${s}`) : null; };
  const avail = (pos: string) => ids.filter((p) => posOf(p) === pos && !why(p));
  const out: Need[] = [];
  const name = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? `the ${p} defense` : playerName(players, p));
  for (const pos of ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']) {
    const hurt = lastStarters.filter((p) => posOf(p) === pos && why(p));
    const min = pos === 'QB' ? 2 : 1; // superflex: two QBs to start
    const have = avail(pos).length;
    if (have < min) out.push({ pos, urgent: true, title: `${pos} needed`, text: have === 0 ? `You have no ${pos} who can play in Week ${week}${hurt.length ? `: ${hurt.map((p) => `${name(p)} is ${why(p)}`).join(', ')}` : ''}.` : `Only ${have} ${pos} can play in Week ${week} and the superflex wants two.` });
    else if (hurt.length) out.push({ pos, urgent: false, title: `${pos} depth needed`, text: `${hurt.length === 1 ? `One of your starting ${pos}s, ${name(hurt[0])}, is ${why(hurt[0])}` : `${hurt.map((p) => `${name(p)} (${why(p)})`).join(' and ')} can’t play`} in Week ${week}.` });
  }
  const flex = ['RB', 'WR', 'TE'].reduce((s, p) => s + avail(p).length, 0);
  if (flex < 7 && !out.some((n) => n.urgent)) out.push({ pos: ['RB', 'WR', 'TE'].sort((a, b) => avail(a).length - avail(b).length)[0], urgent: true, title: 'Flex depth needed', text: `Only ${flex} RB/WR/TE can play in Week ${week} for 7 spots (RB, WR, TE and four FLEX).` });
  return out;
}

function Usage({ line, pos, pid }: { line?: SStatLine; pos: string; pid?: string }) {
  const { current, week } = useLeague();
  const U = useUsage(current.data?.season ?? '', Math.max(1, Math.min(18, week > 0 && week < 99 ? week : 18)), !!pid && ['RB', 'WR', 'TE'].includes(pos));
  const mine = pid ? U.data?.players.get(pid) : undefined;
  const sh = mine?.length ? shareOf(mine.slice(-3), U.data!.teams) : null;
  if (!line) return <div className="small muted">No stats from Sleeper for him last week (didn’t play or wasn’t listed).</div>;
  const st = (k: string) => (line?.stats as Record<string, number> | undefined)?.[k];
  const snp = st('off_snp'), tm = st('tm_off_snp');
  const cells: [string, string][] = pos === 'QB' ? [['Pass att', String(st('pass_att') ?? '—')], ['Carries', String(st('rush_att') ?? '—')]]
    : pos === 'K' ? [['FG made', String(st('fgm') ?? '—')], ['XP made', String(st('xpm') ?? '—')]]
    : pos === 'DEF' ? [['Sacks', String(st('sack') ?? '—')], ['Takeaways', String((st('int') ?? 0) + (st('fum_rec') ?? 0))]]
    : [['Carries', String(st('rush_att') ?? 0)], ['Catches', `${st('rec') ?? 0}${st('rec_tgt') != null ? ` / ${st('rec_tgt')} tgt` : ''}`]];
  if (!['K', 'DEF'].includes(pos)) cells.push(['Snap share', snp != null && tm ? `${Math.round((snp / tm) * 100)}%` : '—']);
  if (sh && ['RB', 'WR', 'TE'].includes(pos)) cells.push([pos === 'RB' ? 'Touch share, last 3' : 'Target share, last 3', pctTxt(pos === 'RB' ? sh.oppShare : sh.tgtShare)]);
  return <div className="ww-use">{cells.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>;
}

export function PlayerCard({ r, weeks, onBench, open, toggle, watched, setWatched }: { r: WRow; weeks: WeekLine[]; onBench?: string | null; open: boolean; toggle: () => void; watched: boolean; setWatched: () => void }) {
  const [img, setImg] = useState(true);
  const lw = weeks[0]?.idx.get(r.pid);
  const touches = lw ? ((lw.line.stats as Record<string, number>).rush_att ?? 0) + ((lw.line.stats as Record<string, number>).rec ?? 0) : null;
  const last3 = weeks.map((w) => ({ w: w.week, x: w.idx.get(r.pid) })).filter((x) => x.x && (x.x.line.stats.gp ?? 0) > 0).slice(0, 3).reverse();
  const isDef = /^[A-Z]{2,3}$/.test(r.pid);
  return (
    <article className={`card ww-card ${open ? 'open' : ''}`}>
      <div className="ww-top">
        {!isDef && img ? <img className="ww-shot" src={`https://sleepercdn.com/content/nfl/players/thumb/${r.pid}.jpg`} alt="" loading="lazy" onError={() => setImg(false)} /> : <span className="ww-shot none" aria-hidden="true">{r.pos}</span>}
        <div className="ww-main">
          <Link to={`/explore/player/${r.pid}`} className="ww-name">{r.name}</Link>
          <div className="muted small">{r.nfl} · {r.pos}{r.opp ? ` · ${r.opp}` : ''}{r.inj && <span className="tag tent" style={{ marginLeft: 6 }}>{r.inj}</span>}</div>
          {r.owner ? <div className="small">On {r.owner}</div> : touches != null && !['QB', 'K', 'DEF'].includes(r.pos) ? <div className="small">{touches} touches last week</div> : r.recent != null ? <div className="small">{whole(r.recent)} pts lately</div> : null}
        </div>
        <div className="ww-side"><div className="ww-proj">{r.proj != null ? <><b>{whole(r.proj)}</b> <span className="muted">proj.</span></> : <span className="muted small">no proj.</span>}</div>
        <button className={`ww-mark ${watched ? 'on' : ''}`} onClick={setWatched} aria-pressed={watched} aria-label={watched ? `Remove ${r.name} from your watchlist` : `Add ${r.name} to your watchlist`}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg></button></div>
      </div>
      <button className="ww-more" onClick={toggle} aria-expanded={open}>{open ? 'Hide details ▲' : 'Player details ▼'}</button>
      {open && <div className="ww-detail">
        <div className="ww-sub">Last week{weeks[0] ? ` (Week ${weeks[0].week})` : ''}</div>
        <Usage line={lw?.line} pos={r.pos} pid={r.pid} />
        <PlayoffSchedule pid={r.pid} compact />
        <div className="ww-sub">Last {last3.length || 3} games · fantasy points</div>
        {last3.length ? <div className="ww-last">{last3.map(({ w, x }) => <div key={w}><span>W{w}</span><b>{whole(x!.pts)}</b></div>)}</div> : <div className="small muted">No games in the recent weeks.</div>}
        <div className="ww-links"><Link to={`/explore/player/${r.pid}?tab=gamelog`}>Game log ›</Link>{onBench && <Link to={`/compare?tab=players&p=${r.pid},${onBench}`}>Compare with bench ›</Link>}</div>
      </div>}
    </article>
  );
}

export function TeamFits({ cur, rows, mkRow, weeks, players, nextWeek, byeTeams, lastRaw, mine, setMine, smart, sched }: {
  cur: SeasonData; rows: WRow[]; mkRow: (pid: string) => WRow | null; weeks: WeekLine[]; players?: Record<string, SPlayer>; nextWeek: number; byeTeams: Set<string> | null; lastRaw: SMatchup[]; mine: number | null; setMine: (r: number) => void; smart: React.ReactNode; sched?: SGame[];
}) {
  const team = cur.teams.find((t) => t.rosterId === mine) ?? null;
  const roster = cur.rosters.find((r) => r.roster_id === team?.rosterId);
  const ids = [...new Set(roster?.players ?? [])];
  const reserve = roster?.reserve ?? [];
  const starters = (lastRaw.find((m) => m.roster_id === team?.rosterId)?.starters ?? []).filter((p) => p && p !== '0');
  const needs = team && nextWeek && ids.length ? teamNeeds(ids, reserve, starters, players, byeTeams, nextWeek) : [];
  const [pos, setPos] = useState<string | null>(null);
  const P = pos ?? needs[0]?.pos ?? 'ALL';
  const [sort, setSort] = useState<'proj' | 'recent' | 'season' | 'value' | 'share'>(nextWeek ? 'proj' : 'recent');
  // usage over each player's last 3 games: target share for receivers, touch share for backs
  const { week: nflWeek } = useLeague();
  const U = useUsage(cur.season, Math.max(1, Math.min(18, nflWeek > 0 && nflWeek < 99 ? nflWeek : 18)), sort === 'share');
  const share3 = (r: WRow) => { const ls = U.data?.players.get(r.pid); const s3 = ls?.length ? shareOf(ls.slice(-3), U.data!.teams) : null; return (r.pos === 'RB' ? s3?.oppShare : s3?.tgtShare) ?? -1; };
  const [open, setOpen] = useState<string | null>(null);
  const [n, setN] = useState(12);
  const [w, setW] = useState(watchList);
  const toggleW = (pid: string) => { const cur2 = watchList(); const next = cur2.includes(pid) ? cur2.filter((x) => x !== pid) : [...cur2, pid]; try { localStorage.setItem('gldl.watch', JSON.stringify(next)); } catch { /* blocked */ } setW(next); };
  const key = (r: WRow) => (sort === 'proj' ? r.proj ?? -1 : sort === 'recent' ? r.recent ?? -1 : sort === 'value' ? r.value ?? -1 : sort === 'share' ? share3(r) : r.season);
  const list = rows.filter((r) => P === 'ALL' || r.pos === P).sort((a, b) => key(b) - key(a));
  const benchAt = (p: string) => { const mineAt = ids.filter((id) => playerPositions(players, id)[0] === p).map((id) => mkRow(id)).filter(Boolean) as WRow[]; return mineAt.sort((a, b) => (a.season ?? 0) - (b.season ?? 0))[0]?.pid ?? null; };
  const posName: Record<string, string> = { ALL: 'free agents', QB: 'quarterbacks', RB: 'running backs', WR: 'wide receivers', TE: 'tight ends', K: 'kickers', DEF: 'defenses' };
  return (
    <>
      <label className="ww-team"><span>Team</span><select value={team?.rosterId ?? ''} onChange={(e) => setMine(Number(e.target.value))}>{!team && <option value="">Choose your team…</option>}{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label>
      {team && needs.slice(0, 3).map((nd) => <button key={nd.title} className={`ww-need ${nd.urgent ? 'urgent' : ''} ${P === nd.pos ? 'on' : ''}`} onClick={() => setPos(nd.pos)}><b>{nd.title}</b><span>{nd.text}</span></button>)}
      {needs.length > 3 && <p className="small muted">{needs.length - 3} more: {needs.slice(3).map((x) => x.pos).join(', ')} (tap a position below).</p>}
      {team && nextWeek > 0 && ids.length > 0 && !needs.length && <div className="ww-need ok"><b>No holes for Week {nextWeek}</b><span>Everyone who started last week can play. Below: the best free agents anyway.</span></div>}
      {team && ids.length > 0 && <ByePlanner ids={ids} reserve={reserve} players={players} sched={sched} from={Math.max(1, nextWeek)} season={cur.season} />}
      <div className="ww-chips" role="tablist" aria-label="Position">{FIT_POS.map((p) => <button key={p} role="tab" aria-selected={P === p} className={P === p ? 'on' : ''} onClick={() => setPos(p)}>{p === 'ALL' ? 'All' : p}</button>)}</div>
      <div className="ww-sort"><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>{nextWeek > 0 && <option value="proj">Sort by projection</option>}<option value="recent">Sort by recent points</option><option value="season">Sort by season points</option><option value="value">Sort by value</option><option value="share">Sort by target/touch share (last 3)</option></select>{sort === 'share' && U.loading && !U.data && <span className="small muted"> Loading shares…</span>}</div>
      <h2 className="ww-h">Available {posName[P]}</h2>
      {list.slice(0, n).map((r) => <PlayerCard key={r.pid} r={r} weeks={weeks} onBench={team ? benchAt(r.pos) : null} open={open === r.pid} toggle={() => setOpen(open === r.pid ? null : r.pid)} watched={w.includes(r.pid)} setWatched={() => toggleW(r.pid)} />)}
      {list.length > n && <button className="chip" onClick={() => setN(n + 12)}>Show more ({list.length - n} left)</button>}
      {!list.length && <div className="card empty">No available {posName[P]} with stats or a projection.</div>}
      {smart}
      <a className="ww-sleeper" href={`https://sleeper.com/leagues/${cur.leagueId}/players`} target="_blank" rel="noreferrer">View free agents in Sleeper ↗</a>
      <p className="muted small center">Availability reflects GLDL rosters. Claims happen in Sleeper. Projections: RotoWire via Sleeper, in GLDL scoring; estimates. Values: the site’s RosterAudit-based ratings.</p>
    </>
  );
}

export function Watchlist({ mkRow, weeks }: { mkRow: (pid: string) => WRow | null; weeks: WeekLine[] }) {
  const [w, setW] = useState(watchList);
  const [open, setOpen] = useState<string | null>(null);
  const toggleW = (pid: string) => { const next = w.filter((x) => x !== pid); try { localStorage.setItem('gldl.watch', JSON.stringify(next)); } catch { /* blocked */ } setW(next); };
  const rows = w.map(mkRow).filter(Boolean) as WRow[];
  if (!rows.length) return <div className="card empty">Your watchlist is empty. Tap the bookmark on any free agent, or the star on a player’s page.</div>;
  const free = rows.filter((r) => !r.owner), taken = rows.filter((r) => r.owner);
  return (
    <>
      {free.length > 0 && <h2 className="ww-h">Still available ({free.length})</h2>}
      {free.map((r) => <PlayerCard key={r.pid} r={r} weeks={weeks} open={open === r.pid} toggle={() => setOpen(open === r.pid ? null : r.pid)} watched setWatched={() => toggleW(r.pid)} />)}
      {taken.length > 0 && <h2 className="ww-h">On a GLDL roster ({taken.length})</h2>}
      {taken.map((r) => <PlayerCard key={r.pid} r={r} weeks={weeks} open={open === r.pid} toggle={() => setOpen(open === r.pid ? null : r.pid)} watched setWatched={() => toggleW(r.pid)} />)}
      <p className="muted small">Your watchlist is saved in this browser and shared with the star on player pages.</p>
    </>
  );
}

export interface ByeWeek { week: number; out: { pid: string; pos: string }[]; short: string[] }
/** Each remaining week with roster players on bye, and the positions that week can't fill. */
export function byePlan(ids: string[], reserve: string[], players: Record<string, SPlayer> | undefined, sched: SGame[], from: number, to = 17): ByeWeek[] {
  const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : playerPositions(players, p)[0] ?? '');
  const teamOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? p : players?.[p]?.team ?? null);
  const allTeams = new Set(sched.flatMap((g) => [g.home, g.away]));
  const out: ByeWeek[] = [];
  for (let w = from; w <= to; w++) {
    const gw = sched.filter((g) => g.week === w); if (!gw.length) continue;
    const playing = new Set(gw.flatMap((g) => [g.home, g.away]));
    const bye = new Set([...allTeams].filter((t) => !playing.has(t)));
    const active = ids.filter((p) => !reserve.includes(p));
    const off = active.filter((p) => { const t = teamOf(p); return t && bye.has(t); });
    if (!off.length) continue;
    const avail = (pos: string) => active.filter((p) => posOf(p) === pos && !off.includes(p)).length;
    const short: string[] = [];
    for (const [pos, min] of [['QB', 2], ['RB', 1], ['WR', 1], ['TE', 1], ['K', 1], ['DEF', 1]] as [string, number][]) if (avail(pos) < min) short.push(pos === 'QB' ? `only ${avail('QB')} QB` : `no ${pos}`);
    const flex = ['RB', 'WR', 'TE'].reduce((s, p) => s + avail(p), 0);
    if (flex < 7) short.push(`${flex} RB/WR/TE for 7 spots`);
    out.push({ week: w, out: off.map((p) => ({ pid: p, pos: posOf(p) })), short });
  }
  return out;
}

function ByePlanner({ ids, reserve, players, sched, from, season }: { ids: string[]; reserve: string[]; players?: Record<string, SPlayer>; sched?: SGame[]; from: number; season: string }) {
  if (!sched?.length) return null;
  const plan = byePlan(ids, reserve, players, sched, from);
  const bad = plan.filter((p) => p.short.length).length;
  return (
    <details className="card ww-bye">
      <summary><b>Bye week planner</b> <span className="muted small">{plan.length ? `${plan.length} week${plan.length === 1 ? '' : 's'} with byes${bad ? ` · ${bad} with holes` : ''}` : 'no byes left'}</span></summary>
      {plan.length ? plan.map((w) => (
        <div key={w.week} className={`ww-bye-row ${w.short.length ? 'bad' : ''}`}>
          <b>Week {w.week}</b>
          <span>{w.out.map((o) => `${o.pos} ${playerName(players, o.pid)}`).join(', ')}</span>
          {w.short.length > 0 && <em>Hole: {w.short.join(', ')}</em>}
        </div>
      )) : <p className="small">Nobody on this roster has a bye left in the {season} season.</p>}
      <p className="muted small">From Sleeper’s NFL schedule. Players on IR aren’t counted. A hole means you can’t field a full lineup that week (two QBs for the superflex).</p>
    </details>
  );
}

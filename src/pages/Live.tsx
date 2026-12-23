import { liveParams } from '../lib/query';
// GLDL LIVE: Fantasy RedZone (Phase 1). Live feed, scoreboard and My Matchup from Sleeper scoring snapshots,
// plus Demo Mode. Sleeper's team totals are the official scores; events only describe verified differences.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SPlayer } from '../lib/sleeper';
import { useMyPerson } from '../lib/gameday';
import { usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type Team } from '../lib/model';
import { optimalLineup } from '../lib/analytics';
import { matchupLink } from '../components/ui';
import { buildEvents, inLiveWindow, LABEL, oppOf, pairs, WEIGHT, type LiveEvent, type LTeam, type Snap } from '../lib/live';
import { demoAction, demoStart, demoStep, sampleTeams, seeded, type DemoAction, type DemoTeam } from '../lib/liveDemo';
import { useLiveSnaps } from '../lib/liveData';
import { buildReplay, slotLabel } from '../lib/liveReplay';
import { fixTeam, parseBoard } from '../lib/liveEspn';
import { delayed, getDelay, placesIfHold, setDelay as saveDelay, teamProjection, type GState, type Stake, type TeamProj } from '../lib/liveMore';
import { DelayControl, Leaders, Momentum, Stakes, TvScreen, TV_MODES, WinBar, type TvMode } from './LiveMore';
import { lineIndex } from '../lib/weekdata';
import { useEspn } from '../lib/liveEspn';
import { NflGames, RedZoneBar, Recap, useAlerts, AlertSettings } from './LiveMore2';
import { rulesForSeason } from '../data/seasonRules';
import { DIVISIONAL_FROM } from '../lib/model';
import { LEAGUE_TZ } from '../data/league';
import { NeedToWin } from '../components/NeedToWin';
/** Typical scoring used to translate points in Demo Mode (the real page uses the league's settings). */
const DEMO_SCORING = { rec_td: 6, rush_td: 6, pass_td: 4, rec_yd: 0.1, rush_yd: 0.1, pass_yd: 0.04, rec: 1, fgm_40_49: 4, sack: 1, int: 2 };
import { backendReady, db } from '../lib/backend';
import { margin, vsScore, whole, ordinal, scoreLine } from '../lib/format';

/** When an official opens LIVE and the collector still points at last season's league, move it (officials only; others are refused by the database). */
async function syncCollector(leagueId?: string) {
  if (!backendReady || !leagueId) return;
  try { const sb = await db(); const { data } = await sb.from('live_config').select('league_id').eq('id', 1).maybeSingle(); if (data && data.league_id !== leagueId) await sb.rpc('set_live_league', { p_league_id: leagueId }); } catch { /* not an official, or not set up yet */ }
}

export const f2 = (x: number) => whole(x);
export const sgn = (x: number) => `${x >= 0 ? '+' : '−'}${margin(Math.abs(x))}`;
/** Replay weeks have no real update times: each step and play carries a label instead ("Sun 1:00 PM games final"). */
const TIME_LABELS = new Map<number, string>();
export const clock = (ts: number) => TIME_LABELS.get(ts) ?? new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: LEAGUE_TZ });

/** Rebuild a finished week from Sleeper's final player points, added in as each NFL game ended. */
async function loadReplay(leagueId: string, season: string, week: number, nowTeam: (pid: string) => string | undefined) {
  const [ms, stats] = await Promise.all([sleeper.matchups(leagueId, week, 60 * 60_000).then((r) => r.data ?? []), sleeper.weekStats(season, week, 60 * 60_000).then((r) => r.data ?? []).catch(() => [])]);
  if (!ms.length || !ms.some((m) => (m.points ?? 0) > 0)) return null;
  const teamAt = new Map(stats.filter((x) => x.team).map((x) => [x.player_id, fixTeam(x.team)]));
  const kick = new Map<string, number>(); let dayOnly = false;
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${season}&seasontype=2&week=${week}`);
    if (r.ok) for (const g of parseBoard(await r.json())) if (g.kickoff) { const k = Date.parse(g.kickoff); kick.set(g.home, k); kick.set(g.away, k); }
  } catch { /* ESPN unavailable: use Sleeper's schedule dates */ }
  if (!kick.size) {
    dayOnly = true;
    const sch = await sleeper.schedule(season, 60 * 60_000).then((r) => r.data ?? []).catch(() => []);
    for (const g of sch) if (g.week === week && g.date) { const k = Date.parse(`${g.date}T17:00:00Z`); kick.set(g.home, k); kick.set(g.away, k); }
  }
  return buildReplay(ms, (pid) => teamAt.get(pid) ?? nowTeam(pid), kick, dayOnly); // the week's own team from Sleeper's stats; today's team if that's missing
}
const TABS = [['feed', 'Live Feed'], ['board', 'Scoreboard'], ['mine', 'My Matchup'], ['nfl', 'NFL Games'], ['leaders', 'Leaders'], ['momentum', 'Momentum'], ['recap', 'Recap']] as const;
type Tab = (typeof TABS)[number][0];

// ---- demo ----
function useDemo(on: boolean, teams: DemoTeam[]) {
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [notes, setNotes] = useState<LiveEvent[]>([]);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const rng = useRef(seeded(2026));
  const t0 = useMemo(() => Date.parse('2026-12-20T18:00:00Z'), []);
  const key = teams.map((t) => t.r).join();
  const restart = () => { rng.current = seeded(2026); setSnaps(teams.length ? [demoStart(teams, t0)] : []); setNotes([]); setPlaying(true); };
  useEffect(() => { if (on) restart(); }, [on, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!on || !playing || !snaps.length) return;
    const id = setTimeout(() => setSnaps((x) => [...x, demoStep(x[x.length - 1], x[x.length - 1].ts + 60_000, rng.current).snap]), 2600 / speed);
    return () => clearTimeout(id);
  }, [on, playing, speed, snaps]);
  const act = (a: DemoAction) => setSnaps((x) => {
    if (!x.length) return x;
    const last = x[x.length - 1]; const { snap, text } = demoAction(last, last.ts + 60_000, a, rng.current);
    const changed = snap.teams.flatMap((t) => Object.keys(t.pp).filter((p) => t.pp[p] !== last.teams.find((u) => u.r === t.r)!.pp[p]).map((p) => [t.r, p] as const))[0];
    if (changed && (a === 'td' || a === 'correction')) setNotes((n) => [...n, { id: `${snap.ts}|${a}|${changed[0]}|${changed[1]}`, ts: snap.ts, kind: a === 'td' ? 'td' : 'correction', r: changed[0], opp: oppOf(snap, changed[0])?.r ?? null, pid: changed[1], d: a === 'td' ? 10.2 : -1.5, total: snap.teams.find((t) => t.r === changed[0])!.pp[changed[1]], starter: true, score: [snap.teams.find((t) => t.r === changed[0])!.p, oppOf(snap, changed[0])?.p ?? 0], batch: 1, text: `${text} (demo)` }]);
    return [...x, snap];
  });
  const redzone = () => setNotes((n) => {
    const last = snaps[snaps.length - 1]; if (!last) return n;
    const t = last.teams[Math.floor(rng.current() * last.teams.length)]; const pids = t.s.filter((p) => /-(RB|WR|TE|QB)/.test(p)).slice(0, 2);
    return [...n, { id: `${last.ts}|rz|${t.r}|${n.length}`, ts: last.ts, kind: 'redzone', r: t.r, opp: oppOf(last, t.r)?.r ?? null, pids, score: [t.p, oppOf(last, t.r)?.p ?? 0], batch: 1, title: 'Red zone', text: 'Offense inside the 20 (demo)' }];
  });
  return { snaps, notes, playing, setPlaying, speed, setSpeed, restart, act, redzone };
}

export default function Live() {
  const { current, games, week: curWeek } = useLeague();
  const cur = current.data;
  const [sp, setSp] = useSearchParams();
  const demo = sp.get('demo') === '1';
  const tab = (TABS.find(([k]) => k === sp.get('tab'))?.[0] ?? 'feed') as Tab;
  const setTab = (t: Tab) => { const n = liveParams(sp); n.set('tab', t); setSp(n, { replace: true }); };
  const lastWeek = Math.max(1, Math.min(curWeek || 1, 18));
  const week = Math.max(1, Math.min(Number(sp.get('week')) || lastWeek, lastWeek));
  const past = week < lastWeek || curWeek === 99; // finished weeks can be replayed when the collector has nothing
  const live = inLiveWindow() && !past;
  const players = usePlayers();
  const [me] = useMyPerson();
  const [pickR, setPickR] = useState<number | null>(null);
  const playersRef = useRef(players.data); playersRef.current = players.data;
  const replayFn = useMemo(() => (past && cur && players.data ? () => loadReplay(cur.leagueId, cur.season, week, (pid) => fixTeam(playersRef.current?.[pid]?.team ?? undefined) || undefined) : undefined), [past, cur?.leagueId, cur?.season, week, !!players.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const real = useLiveSnaps(cur?.leagueId, week, live, !demo && (!past || !!players.data), replayFn);
  const replay = !demo && real.source === 'replay';
  useEffect(() => { void syncCollector(cur?.leagueId); }, [cur?.leagueId]);
  // demo teams: this week's real lineups when Sleeper has them, otherwise sample teams
  const demoTeams: DemoTeam[] = useMemo(() => {
    if (!cur) return [];
    const raw = games.data?.raw[week] ?? [];
    if (raw.some((m) => (m.starters ?? []).length)) return raw.map((m) => ({ r: m.roster_id, m: m.matchup_id ?? null, s: (m.starters ?? []).filter((x) => x && x !== '0'), bench: (m.players ?? []).filter((p) => !(m.starters ?? []).includes(p)) }));
    const ids = cur.teams.map((t) => t.rosterId);
    return sampleTeams(ids, (r) => { const m = raw.find((x) => x.roster_id === r)?.matchup_id; return m ?? Math.floor(ids.indexOf(r) / 2) + 1; });
  }, [cur, games.data, week]);
  const D = useDemo(demo, demoTeams);
  const [delay, setDelayS] = useState(getDelay);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (demo || !delay) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [demo, delay]);
  const snaps = useMemo(() => (demo ? D.snaps : delayed(real.snaps, delay, now)), [demo, D.snaps, real.snaps, delay, now]);
  const tv = sp.get('tv') === '1';
  const tvMode = (TV_MODES.find(([k]) => k === sp.get('tvm'))?.[0] ?? 'board') as TvMode;
  const last = snaps[snaps.length - 1];
  const espn = useEspn(cur?.season, week, !demo && (live || replay || tab === 'nfl'), real.snaps[real.snaps.length - 1], players.data, replay);
  TIME_LABELS.clear();
  if (replay) {
    for (const [ts, l] of real.labels ?? []) TIME_LABELS.set(ts, l);
    const kickOf = new Map(espn.games.map((g) => [g.id, g.kickoff ? Date.parse(g.kickoff) : NaN]));
    for (const e of espn.events) { const pl = espn.plays.find((p) => e.id.startsWith(`espn|${p.id}|`)); const k = pl ? kickOf.get(pl.game) : undefined; if (k != null && Number.isFinite(k) && !TIME_LABELS.has(e.ts)) TIME_LABELS.set(e.ts, slotLabel(k).replace(' games final', ' game')); }
  }
  const events = useMemo(() => {
    const e = buildEvents(snaps);
    if (demo) e.push(...D.notes);
    else {
      const cut = delay ? now - delay * 1000 : Infinity;
      const plays = espn.events.filter((x) => x.ts <= cut);
      e.push(...plays);
      // put ESPN's play text on the matching Sleeper scoring card (same player within 10 minutes)
      for (const x of e) if (x.pid && (x.kind === 'score' || x.kind === 'swing') && !x.text) { const pl = plays.find((y) => y.pid === x.pid && y.r === x.r && !y.earlier && Math.abs(y.ts - x.ts) <= 10 * 60_000); if (pl) x.text = `ESPN: ${pl.text}`; }
    }
    return e.sort((a, b) => a.ts - b.ts || WEIGHT[a.kind] - WEIGHT[b.kind]);
  }, [snaps, demo, D.notes, espn.events, delay, now]);
  const sched = useAsync(() => (cur ? sleeper.schedule(cur.season).then((r) => r.data) : Promise.resolve(null)), [cur?.season]);
  const status = useMemo(() => { const m = new Map<string, string>(); for (const g of sched.data ?? []) if (g.week === week) { m.set(g.home, g.status); m.set(g.away, g.status); } return m; }, [sched.data, week]);
  const projRaw = useAsync(() => (cur ? sleeper.projections(cur.season, week).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [cur?.season, week]);
  const projIdx = useMemo(() => (projRaw.data && cur ? lineIndex(projRaw.data, cur.league.scoring_settings ?? {}) : null), [projRaw.data, cur]);
  const T = (r: number) => cur?.teams.find((t) => t.rosterId === r);
  const myR = pickR ?? cur?.teams.find((t) => me && t.people.includes(me))?.rosterId ?? cur?.teams[0]?.rosterId ?? 0;
  const ctx: Ctx = { T, players: players.data, status, demo, replay };
  useAlerts(replay ? [] : events, myR, last, ctx);
  if (!cur) return <div className="lv"><div className="lv-head"><h1>GLDL LIVE</h1></div><div className="lv-empty">Loading the league…</div></div>;
  const projOf = (pid: string) => projIdx?.get(pid)?.pts ?? (demo ? demoProj(pid, pInfo(ctx, pid).pos) : undefined);
  const proj = new Map<number, TeamProj>((last?.teams ?? []).map((t) => [t.r, teamProjection(t, projOf, (p) => gameState(ctx, p) as GState)]));
  // standings if the scores hold (regular season), or what each playoff game decides
  const regEnd = (cur.league.settings.playoff_week_start || 15) - 1;
  const divisional = Number(cur.season) >= DIVISIONAL_FROM;
  let stakes: Stake[] | null = null; const playoffLines: string[] = [];
  if (last && week <= regEnd && divisional && games.data) {
    const played = games.data.games.filter((g) => g.type === 'regular' && g.final && g.weeks[0] < week).map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
    stakes = placesIfHold(cur.teams.map((t) => ({ key: t.key, r: t.rosterId, div: t.division ?? 1 })), played, last, rulesForSeason(cur.season).headToHead);
  } else if (last && games.data) {
    for (const g of games.data.games.filter((x) => x.type !== 'regular' && x.weeks.includes(week))) {
      const a = last.teams.find((t) => t.r === g.a.rosterId), b = last.teams.find((t) => t.r === g.b.rosterId);
      if (!a || !b || a.p === b.p) continue;
      const [w, l] = a.p > b.p ? [a, b] : [b, a];
      const two = g.weeks.length > 1 && g.weeks[0] === week;
      const label = g.label ?? (g.type === 'playoff' ? 'playoff game' : 'consolation game');
      playoffLines.push(two ? `${tName(ctx, w.r)} leads ${tName(ctx, l.r)} after week one of the two-week ${label}.` : `${tName(ctx, w.r)} wins the ${label} over ${tName(ctx, l.r)}.`);
    }
  }
  const setQ = (k: string, v: string | null) => { const n = liveParams(sp); if (v == null) n.delete(k); else n.set(k, v); setSp(n, { replace: true }); };
  if (tv && last) return <TvScreen mode={tvMode} setMode={(m) => setQ('tvm', m)} onExit={() => setQ('tv', null)} snap={last} events={events} ctx={ctx} myR={myR} proj={proj} week={week} />;
  return (
    <div className="lv">
      <header className="lv-head">
        <div><div className="lv-brand"><span className="lv-dot" />GLDL LIVE</div><h1>Fantasy RedZone</h1></div>
        <div className="lv-meta"><label className="lv-week"><span className="sr-only">Week</span><select aria-label="Week" value={week} disabled={demo} onChange={(e) => setQ('week', Number(e.target.value) === lastWeek ? null : e.target.value)}>{Array.from({ length: lastWeek }, (_, k) => lastWeek - k).map((w) => <option key={w} value={w}>Week {w}{w === lastWeek && curWeek !== 99 ? ' (this week)' : ''}</option>)}</select></label><span>{cur.season}</span>{demo ? <span className="lv-demo-tag">DEMO</span> : replay ? <span className="lv-off">Replay</span> : live ? <span className="lv-on">● Live window</span> : <span className="lv-off">No games right now</span>}</div>
      </header>
      {demo ? <DemoBar D={D} onExit={() => { const n = liveParams(sp); n.delete('demo'); setSp(n); }} /> : <SourceBar source={real.source} updated={real.updated} error={real.error} live={live || past} onDemo={() => { const n = liveParams(sp); n.set('demo', '1'); setSp(n); }} />}
      <div className="lv-opts">{!demo && espn.ok != null && <span className={espn.ok ? '' : 'err'}>{espn.ok ? 'Plays and red zone: ESPN (unofficial)' : 'ESPN plays unavailable; Sleeper scores still update.'}</span>}{!replay && <DelayControl delay={delay} setDelay={(n) => { saveDelay(n); setDelayS(n); setNow(Date.now()); }} demo={demo} />}{!demo && !replay && delay > 0 && <span className="lv-delay-on">Showing scores from {delay} s ago</span>}</div>
      <div className="lv-tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        <button className="lv-btn tvb" onClick={() => setQ('tv', '1')}>📺 TV Mode</button>
        <label className="lv-team">Team <select value={myR} onChange={(e) => setPickR(Number(e.target.value))}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label></div>
      {!last ? <div className="lv-empty">{demo ? 'Starting the demo…' : 'Waiting for the first scoring snapshot from Sleeper.'}</div> : <>
        {(tab === 'feed' || tab === 'board' || tab === 'mine') && !demo && <RedZoneBar games={espn.games} snap={last} ctx={ctx} myR={myR} />}
        {tab === 'feed' && <Feed events={events} myR={myR} snap={last} ctx={ctx} />}
        {tab === 'board' && <><Board snap={last} events={events} ctx={ctx} season={cur.season} week={week} myR={myR} proj={proj} /><Stakes stakes={stakes} ctx={ctx} playoffLines={playoffLines} /></>}
        {tab === 'mine' && <AlertSettings />}
        {tab === 'mine' && <MyMatchup snap={last} events={events} ctx={ctx} myR={myR} slots={cur.league.roster_positions} proj={proj} stake={stakes?.find((x) => x.r === myR) ?? null} projOf={projOf} scoring={cur.league.scoring_settings ?? {}} />}
        {tab === 'nfl' && <NflGames games={demo ? null : espn.games} ok={espn.ok} snap={last} ctx={ctx} myR={myR} />}
        {tab === 'recap' && <Recap snaps={snaps} events={events} ctx={ctx} myR={myR} slotsBest={(t) => bestTotal(ctx, t, cur.league.roster_positions)} season={cur.season} week={week} />}
        {tab === 'momentum' && <Momentum snaps={snaps} events={events} ctx={ctx} myR={myR} />}
        {tab === 'leaders' && <Leaders snaps={snaps} events={events} ctx={ctx} slotsBest={(t) => bestTotal(ctx, t, cur.league.roster_positions)} />}
      </>}
      <p className="lv-foot">Official scores come from Sleeper. {demo ? 'Demo Mode is simulated and never saved.' : replay ? 'Replay: points between steps leave out later stat corrections; ESPN plays are placed by quarter and clock.' : 'Scoring updates show what changed between Sleeper updates; several changes in one update share one time and aren’t put in an order.'} Times: Eastern.</p>
    </div>
  );
}

const DEMO_NAMES = ['Hartwell', 'Okafor', 'Lindqvist', 'Bramble', 'Castellano', 'Pruitt', 'Vance', 'Mercer', 'Holloway', 'Delgado', 'Fairbanks', 'Ashby', 'Kowalski', 'Thibodeaux', 'Granger', 'Whitlock', 'Ozuna', 'Pemberton', 'Radcliffe', 'Sutton', 'Ingram', 'Larkin', 'Moreau', 'Quarles', 'Banfield', 'Coyle', 'Ellison', 'Frost', 'Gaines', 'Haddix'];
const demoNames = new Map<string, string>();
/** Made-up, unique demo names, in order of first appearance (sorted ids keep them stable). */
function demoName(pid: string) {
  let n = demoNames.get(pid);
  if (!n) { const i = demoNames.size; n = `${'ABCDJKLMRST'[(i * 7) % 11]}. ${DEMO_NAMES[i % DEMO_NAMES.length]}${i >= DEMO_NAMES.length * 11 ? ` ${Math.floor(i / 330) + 1}` : ''}`; demoNames.set(pid, n); }
  return n;
}
export type Ctx = { T: (r: number) => Team | undefined; players?: Record<string, SPlayer>; status: Map<string, string>; demo: boolean; replay?: boolean };
export const tName = (c: Ctx, r: number | null) => { const t = r == null ? undefined : c.T(r); return t ? teamPeopleLabel(t.people) : r == null ? '—' : `Team ${r}`; };
export function pInfo(c: Ctx, pid: string) {
  if (pid.startsWith('demo-')) { const pos = pid.split('-')[2].replace(/^B/, '').replace(/\d+$/, ''); return { name: demoName(pid), pos, team: 'DEMO' }; }
  const p = c.players?.[pid]; return { name: playerName(c.players, pid), pos: playerPositions(c.players, pid)[0] ?? (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : ''), team: p?.team ?? (/^[A-Z]{2,3}$/.test(pid) ? pid : '') };
}
export function Face({ pid }: { pid: string }) {
  const [ok, setOk] = useState(true);
  if (pid.startsWith('demo-') || /^[A-Z]{2,3}$/.test(pid) || !ok) return <span className="lv-face none" aria-hidden="true" />;
  return <img className="lv-face" src={`https://sleepercdn.com/content/nfl/players/thumb/${pid}.jpg`} alt="" loading="lazy" onError={() => setOk(false)} />;
}
export function gameState(c: Ctx, pid: string) { const t = pInfo(c, pid).team; const s = t ? c.status.get(t) : undefined; return s === 'in_game' ? 'playing' : s === 'complete' ? 'done' : s === 'pre_game' ? 'to play' : c.demo ? 'playing' : '—'; }

function bestTotal(c: Ctx, t: LTeam, slots: string[]) {
  const posOf = (p: string) => (p.startsWith('demo-') ? [pInfo(c, p).pos] : playerPositions(c.players, p));
  return optimalLineup(Object.keys(t.pp).map((id) => ({ id, positions: posOf(id), points: t.pp[id] ?? 0 })), slots).total;
}
/** Made-up projections for Demo Mode only (labeled on screen). */
function demoProj(pid: string, pos: string) { let h = 0; for (const ch of pid) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const base: Record<string, number> = { QB: 19, RB: 13, WR: 12, TE: 9, K: 8, DEF: 7 }; const r = Number(pid.split('-')[1]) || 0; return (base[pos] ?? 10) + (h % 60) / 10 - 3 + (((r * 37) % 9) - 4) / 8; }

// ---- feed ----
const FILTERS = [['all', 'All activity'], ['mine', 'My matchup'], ['myp', 'My players'], ['opp', 'Opponent players'], ['lead', 'Lead changes'], ['big', 'Big plays'], ['bench', 'Bench activity'], ['td', 'Touchdowns']] as const;
function Feed({ events, myR, snap, ctx }: { events: LiveEvent[]; myR: number; snap: Snap; ctx: Ctx }) {
  const [f, setF] = useState<(typeof FILTERS)[number][0]>('all');
  const [pos, setPos] = useState('');
  const [team, setTeam] = useState('');
  const [paused, setPaused] = useState<number | null>(null);
  const opp = oppOf(snap, myR)?.r ?? null;
  const keep = (e: LiveEvent) => {
    if (e.kind === 'score' && e.batch > 0 && events.some((x) => x.ts === e.ts && x.pid === e.pid && x.r === e.r && x.kind !== 'score')) return false; // a bigger card says the same thing
    if (f === 'mine' && e.r !== myR && e.r !== opp && e.opp !== myR) return false;
    if (f === 'myp' && !(e.r === myR && e.pid)) return false;
    if (f === 'opp' && !(e.r === opp && e.pid)) return false;
    if (f === 'lead' && !['lead', 'tie'].includes(e.kind)) return false;
    if (f === 'big' && !['swing', 'forty', 'td', 'play', 'redzone'].includes(e.kind)) return false;
    if (f === 'bench' && !(e.pid && e.starter === false)) return false;
    if (f === 'td' && e.kind !== 'td') return false;
    if (pos && (!e.pid || pInfo(ctx, e.pid).pos !== pos)) return false;
    if (team && String(e.r) !== team && String(e.opp) !== team) return false;
    return true;
  };
  const all = events.filter(keep).reverse();
  const list = paused != null ? all.filter((e) => e.ts <= paused) : all;
  const newer = paused != null ? all.length - list.length : 0;
  return (
    <section>
      <div className="lv-filters">
        <div className="lv-chips">{FILTERS.map(([k, l]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}</button>)}</div>
        <div className="lv-sel">
          <select aria-label="Position" value={pos} onChange={(e) => setPos(e.target.value)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>
          <select aria-label="Fantasy team" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">All teams</option>{snap.teams.map((t) => <option key={t.r} value={t.r}>{tName(ctx, t.r)}</option>)}</select>
          {paused == null ? <button className="lv-btn" onClick={() => setPaused(events[events.length - 1]?.ts ?? Date.now())}>❚❚ Pause</button> : <button className="lv-btn on" onClick={() => setPaused(null)}>▶ Resume{newer ? ` · ${newer} new` : ''}</button>}
          {paused != null && newer > 0 && <button className="lv-btn" onClick={() => { setPaused(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Jump to newest</button>}
        </div>
      </div>
      {!list.length ? <div className="lv-empty">{events.length ? 'Nothing matches these filters yet.' : 'No scoring changes since the first snapshot. Points already on the board aren’t announced.'}</div> :
        <div className="lv-feed">{list.slice(0, 150).map((e) => <EventCard key={e.id} e={e} ctx={ctx} mine={e.r === myR || e.opp === myR} />)}</div>}
    </section>
  );
}

export function EventCard({ e, ctx, mine }: { e: LiveEvent; ctx: Ctx; mine?: boolean }) {
  const p = e.pid ? pInfo(ctx, e.pid) : null;
  const head = e.kind === 'club' ? `${e.club} club` : e.title ?? LABEL[e.kind];
  const lead = e.score ? e.score[0] - e.score[1] : 0;
  return (
    <article className={`lv-ev k-${e.kind} ${mine ? 'mine' : ''}`}>
      <div className="lv-ev-top"><span className="lv-kind">{head}</span>{e.text && <span className="lv-ver">{e.text}</span>}<time>{e.earlier ? `Earlier${e.clock ? ` · ${e.clock}` : ''}` : `${clock(e.ts)}${e.clock ? ` · ${e.clock}` : ''}`}</time></div>
      {e.pids && e.pids.length > 0 && <div className="lv-line"><b>{tName(ctx, e.r)}</b> starters in the drive: {e.pids.map((x) => pInfo(ctx, x).name).join(', ')}</div>}
      {e.verified && e.kind !== 'redzone' && <div className="lv-src-tag">From ESPN’s play-by-play (unofficial). Fantasy points come from Sleeper.</div>}
      {p && e.pid && <div className="lv-ev-p"><Face pid={e.pid} /><div><b>{e.pid.startsWith('demo-') ? p.name : <Link to={`/explore/player/${e.pid}`}>{p.name}</Link>}</b><span>{[p.team, p.pos].filter(Boolean).join(' · ')} · <i className={e.starter ? 'st' : 'bn'}>{e.starter ? 'Starting' : 'Bench'}</i></span></div>
        {e.d != null && <div className="lv-pts"><b className={e.d >= 0 ? 'up' : 'dn'}>{sgn(e.d)}</b><small>fantasy points{e.kind === 'score' || e.kind === 'swing' || e.kind === 'bench' ? ' since the previous update' : ''}</small></div>}</div>}
      {e.total != null && <div className="lv-line">New player total: <b>{f2(e.total)}</b></div>}
      {e.kind === 'lead' && <div className="lv-line big"><b>{tName(ctx, e.r)}</b> takes the lead over <b>{tName(ctx, e.opp)}</b>.</div>}
      {e.kind === 'tie' && <div className="lv-line big"><b>{tName(ctx, e.r)}</b> and <b>{tName(ctx, e.opp)}</b> are tied.</div>}
      {(e.kind === 'nailbiter' || e.kind === 'oneposs') && <div className="lv-line big"><b>{tName(ctx, e.r)}</b> vs <b>{tName(ctx, e.opp)}</b> is within {e.kind === 'nailbiter' ? 2 : 8} points.</div>}
      {e.kind === 'club' && <div className="lv-line big"><b>{tName(ctx, e.r)}</b> crosses {e.club} points.</div>}
      {e.score && <div className="lv-score"><span>{tName(ctx, e.r)}</span><b>{vsScore(e.score[0], e.score[1])} – {vsScore(e.score[1], e.score[0])}</b><span>{tName(ctx, e.opp)}</span>{e.kind !== 'lead' && e.kind !== 'tie' && <em>{lead === 0 ? 'Tied' : lead > 0 ? 'Leading' : 'Trailing'}</em>}</div>}
      {e.batch > 1 && e.pid && <div className="lv-batch">One of {e.batch} changes in the same Sleeper update.</div>}
    </article>
  );
}

// ---- scoreboard ----
export function teamCounts(c: Ctx, t: LTeam) { let playing = 0, left = 0, done = 0; for (const p of t.s) { const g = gameState(c, p); if (g === 'playing') playing++; else if (g === 'to play') left++; else if (g === 'done') done++; } return { playing, left, done }; }
function Board({ snap, events, ctx, season, week, myR, proj }: { snap: Snap; events: LiveEvent[]; ctx: Ctx; season: string; week: number; myR: number; proj: Map<number, TeamProj> }) {
  const ps = pairs(snap);
  const byes = snap.teams.filter((t) => !ps.some(([a, b]) => a.r === t.r || b.r === t.r));
  const gap = (x: [LTeam, LTeam]) => Math.abs(x[0].p - x[1].p);
  const closest = [...ps].filter((x) => x[0].p + x[1].p > 0).sort((a, b) => gap(a) - gap(b))[0];
  const highest = [...ps].sort((a, b) => b[0].p + b[1].p - (a[0].p + a[1].p))[0];
  const lastLead = [...events].reverse().find((e) => e.kind === 'lead');
  const remaining = (x: [LTeam, LTeam]) => teamCounts(ctx, x[0]).left + teamCounts(ctx, x[1]).left + teamCounts(ctx, x[0]).playing + teamCounts(ctx, x[1]).playing;
  const most = [...ps].sort((a, b) => remaining(b) - remaining(a))[0];
  const tag = (x: [LTeam, LTeam]) => [x === closest && 'Closest', x === highest && 'Highest scoring', lastLead && (lastLead.r === x[0].r || lastLead.r === x[1].r) && 'Latest lead change', x === most && remaining(x) > 0 && 'Most players left'].filter(Boolean) as string[];
  return (
    <section className="lv-board">
      {ps.map((x) => {
        const [a, b] = x[0].r === myR || x[1].r !== myR ? x : [x[1], x[0]];
        const top = [...a.s.map((p) => [p, a.pp[p] ?? 0, a.r] as const), ...b.s.map((p) => [p, b.pp[p] ?? 0, b.r] as const)].sort((u, v) => v[1] - u[1])[0];
        const latest = [...events].reverse().find((e) => (e.r === a.r || e.r === b.r) && e.kind !== 'score') ?? [...events].reverse().find((e) => e.r === a.r || e.r === b.r);
        const ca = teamCounts(ctx, a), cb = teamCounts(ctx, b);
        const d = a.p - b.p;
        const inner = <>
          <div className="lv-tags">{tag(x).map((t) => <span key={t}>{t}</span>)}</div>
          <div className="lv-mu">
            <div className={d >= 0 && a.p > 0 ? 'lead' : ''}><span className="lv-nm">{tName(ctx, a.r)}</span><small>{ctx.T(a.r)?.teamName}</small><b>{vsScore(a.p, b.p)}</b><em>{ca.playing} playing · {ca.left} to play · {ca.done} done</em></div>
            <div className="lv-vs">{d === 0 ? 'TIED' : `${d > 0 ? '◀' : ''} ${margin(Math.abs(d))} ${d < 0 ? '▶' : ''}`}</div>
            <div className={d <= 0 && b.p > 0 ? 'lead' : ''}><span className="lv-nm">{tName(ctx, b.r)}</span><small>{ctx.T(b.r)?.teamName}</small><b>{vsScore(b.p, a.p)}</b><em>{cb.playing} playing · {cb.left} to play · {cb.done} done</em></div>
          </div>
          <WinBar a={a} b={b} pa={proj.get(a.r)} pb={proj.get(b.r)} ctx={ctx} />
          {top && top[1] > 0 && <div className="lv-sub">Top scorer: <b>{pInfo(ctx, top[0]).name}</b> {f2(top[1])} ({tName(ctx, top[2])})</div>}
          {latest && <div className="lv-sub">Latest: {latest.kind === 'club' ? `${latest.club} club` : LABEL[latest.kind]}{latest.pid ? ` · ${pInfo(ctx, latest.pid).name} ${latest.d != null ? sgn(latest.d) : ''}` : ` · ${tName(ctx, latest.r)}`} · {clock(latest.ts)}</div>}
        </>;
        return ctx.demo || a.m == null ? <div key={a.r} className={`lv-card ${a.r === myR || b.r === myR ? 'mine' : ''}`}>{inner}</div> : <Link key={a.r} to={matchupLink(season, week, a.m)} className={`lv-card ${a.r === myR || b.r === myR ? 'mine' : ''}`}>{inner}</Link>;
      })}
      {byes.length > 0 && <div className="lv-card bye">{byes.map((t) => <div key={t.r}><b>{tName(ctx, t.r)}</b> · no game this week{t.p ? ` (${f2(t.p)} points scored)` : ''}</div>)}</div>}
      <p className="lv-foot">Win chances and projected finals are estimates: each starter’s Sleeper projection, minus what he has already scored while playing, and nothing more once his game ends.{ctx.demo ? ' Demo projections are made up.' : ''} “Playing / to play / done” use each starter’s NFL game status from Sleeper.</p>
    </section>
  );
}

// ---- my matchup ----
function MyMatchup({ snap, events, ctx, myR, slots, proj, stake, projOf, scoring }: { snap: Snap; events: LiveEvent[]; ctx: Ctx; myR: number; slots: string[]; proj: Map<number, TeamProj>; stake: Stake | null; projOf: (pid: string) => number | undefined; scoring: Record<string, number> }) {
  const me = snap.teams.find((t) => t.r === myR);
  const op = oppOf(snap, myR);
  if (!me) return <div className="lv-empty">That team isn’t in this week’s data.</div>;
  if (!op) return <div className="lv-empty">{tName(ctx, myR)} has no game this week.</div>;
  const d = me.p - op.p;
  const mine = events.filter((e) => e.r === myR || e.r === op.r).reverse();
  const cm = teamCounts(ctx, me), co = teamCounts(ctx, op);
  const best = bestTotal(ctx, me, slots);
  const benchGain = Math.max(0, best - me.p);
  const left = (t: LTeam) => t.s.filter((p) => gameState(ctx, p) === 'to play' || gameState(ctx, p) === 'playing');
  const myLeftWR = me.s.filter((p) => gameState(ctx, p) === 'to play' && ['WR', 'TE'].includes(pInfo(ctx, p).pos));
  const sameGame = myLeftWR.length >= 2 && new Set(myLeftWR.map((p) => pInfo(ctx, p).team)).size === 1;
  const recent = (t: LTeam) => events.filter((e) => e.kind === 'score' && e.r === t.r && e.starter && e.ts >= Date.now() - 15 * 60_000).reduce((s, e) => s + (e.d ?? 0), 0);
  const insights = [
    // the gap uses the same decimals as the two scores on the board, so they always agree
    d < 0 ? `You need more than ${scoreLine(me.p, op.p).margin} more points than ${tName(ctx, op.r)} scores from here.` : d > 0 ? `You lead by ${scoreLine(me.p, op.p).margin}.` : 'Dead even.',
    `${tName(ctx, op.r)} has ${left(op).length} starter${left(op).length === 1 ? '' : 's'} still playing or yet to play; you have ${left(me).length}.`,
    sameGame ? `Your ${myLeftWR.length} remaining receivers all play in the same NFL game (${pInfo(ctx, myLeftWR[0]).team}).` : null,
    benchGain > 0 ? `Your bench holds ${margin(benchGain)} more points from legal lineup changes.` : 'Your lineup is the best possible one so far.',
    stake && stake.before !== stake.after ? `If the scores hold, you go from ${ordinal(stake.before)} to ${ordinal(stake.after)} in your division${stake.after <= 3 && stake.before > 3 ? ' and into a playoff spot' : stake.after > 3 && stake.before <= 3 ? ' and out of a playoff spot' : ''}.` : null,
    !ctx.demo && recent(op) > 0 ? `${tName(ctx, op.r)} has scored ${f2(recent(op))} in the last 15 minutes.` : null,
  ].filter(Boolean) as string[];
  const row = (t: LTeam) => [...t.s].sort((a, b) => (t.pp[b] ?? 0) - (t.pp[a] ?? 0)).map((p) => <div key={p} className={`lv-pl g-${gameState(ctx, p).replace(' ', '')}`}><Face pid={p} /><span><b>{pInfo(ctx, p).name}</b><small>{pInfo(ctx, p).pos}{pInfo(ctx, p).team ? ` · ${pInfo(ctx, p).team}` : ''} · {gameState(ctx, p)}</small></span><em>{f2(t.pp[p] ?? 0)}</em></div>);
  return (
    <section>
      <div className="lv-hero">
        <div><span>{tName(ctx, me.r)}</span><b>{vsScore(me.p, op.p)}</b><small>{cm.playing} playing · {cm.left} to play</small></div>
        <div className={`lv-state ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}`}>{d === 0 ? 'Tied' : d > 0 ? `Up ${margin(d)}` : `Down ${margin(-d)}`}</div>
        <div><span>{tName(ctx, op.r)}</span><b>{vsScore(op.p, me.p)}</b><small>{co.playing} playing · {co.left} to play</small></div>
      </div>
      <WinBar a={me} b={op} pa={proj.get(me.r)} pb={proj.get(op.r)} ctx={ctx} />
      <ul className="lv-insights">{insights.map((t) => <li key={t}>{t}</li>)}</ul>
      <NeedToWin dark mine={me.s.map((p) => ({ pid: p, pos: pInfo(ctx, p).pos, pts: me.pp[p] ?? 0, proj: projOf(p) ?? null, done: gameState(ctx, p) === 'done' }))} theirs={op.s.map((p) => ({ pid: p, pos: pInfo(ctx, p).pos, pts: op.pp[p] ?? 0, proj: projOf(p) ?? null, done: gameState(ctx, p) === 'done' }))} myName={tName(ctx, me.r)} theirName={tName(ctx, op.r)} scoring={ctx.demo ? DEMO_SCORING : scoring} name={(p) => pInfo(ctx, p).name} />
      <div className="lv-two"><div><h3>Your starters</h3>{row(me)}</div><div><h3>Their starters</h3>{row(op)}</div></div>
      <h3 className="lv-h3">Matchup timeline</h3>
      {mine.length ? <div className="lv-feed">{mine.slice(0, 60).map((e) => <EventCard key={e.id} e={e} ctx={ctx} mine />)}</div> : <div className="lv-empty">No changes in this matchup since the first snapshot.</div>}
    </section>
  );
}

function SourceBar({ source, updated, error, live, onDemo }: { source: string; updated: number | null; error: string | null; live: boolean; onDemo: () => void }) {
  if (source === 'replay') return <div className="lv-src"><span>Replay: rebuilt from Sleeper’s final points. Each player’s points land when his NFL game ended, and the last step is the official result.</span><button className="lv-btn" onClick={onDemo}>Try Demo Mode</button></div>;
  return <div className="lv-src"><span>{source === 'collector' ? 'League collector (shared, every 30 s)' : source === 'browser' ? 'Live from Sleeper in this browser (every 30 s while open)' : 'Connecting…'}</span>{updated && <span>Updated {clock(updated)}</span>}{error && <span className="err">Sleeper didn’t answer; retrying.</span>}{!live && <span>Updates every 30 s during game windows.</span>}<button className="lv-btn" onClick={onDemo}>Try Demo Mode</button></div>;
}
function DemoBar({ D, onExit }: { D: ReturnType<typeof useDemo>; onExit: () => void }) {
  return (
    <div className="lv-demo">
      <b>DEMO MODE · simulated, never saved</b>
      <div className="lv-chips">
        <button className="on" onClick={() => D.setPlaying(!D.playing)}>{D.playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button onClick={D.restart}>↺ Restart</button>
        {[1, 2, 5].map((s) => <button key={s} className={D.speed === s ? 'on' : ''} onClick={() => D.setSpeed(s)}>{s}×</button>)}
        <button onClick={() => D.act('td')}>Simulate touchdown</button>
        <button onClick={() => D.act('lead')}>Simulate lead change</button>
        <button onClick={() => D.act('correction')}>Simulate stat correction</button>
        <button onClick={() => D.act('monday')}>Simulate Monday comeback</button>
        <button onClick={D.redzone}>Simulate red zone</button>
        <button onClick={onExit}>Exit demo</button>
      </div>
    </div>
  );
}

import { mKey, useNemeses } from '../lib/gmData';
import { isNemesis } from '../lib/nemesis';
import { known, liveParams } from '../lib/query';
// GLDL LIVE: Fantasy RedZone. While NFL games are on: every score as it happens, from the league collector (Sleeper's
// official points) with ESPN's scoring plays. When nothing is on: when the next game starts, and a replay of any
// finished week since 2022, built from every real NFL play.
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SPlayer } from '../lib/sleeper';
import { useMyPerson } from '../lib/gameday';
import { useAll, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { DIVISIONAL_FROM, lastSeasonWeek, shortPeople, teamPeopleLabel, weekStarted, type Team } from '../lib/model';
import { optimalLineup } from '../lib/analytics';
import { matchupLink } from '../components/ui';
import { buildEvents, isLead, oppOf, pairs, teamsOf, titleOf, type Also, type EvPart, type GameAt, type LiveEvent, type LTeam, type Snap } from '../lib/live';
import { useLiveWeek, type LiveSource } from '../lib/liveData';
import { espnPlays, useEspn } from '../lib/liveEspn';
import { gameNames, kickLabel, until, useNflWeek, type NflNow } from '../lib/nflNow';
import { delayed, getDelay, placesIfHold, setDelay as saveDelay, teamProjection, type GState, type Stake, type TeamProj } from '../lib/liveMore';
import { DelayControl, Leaders, Momentum, Stakes, TvScreen, TV_MODES, WinBar, type TvMode } from './LiveMore';
import { lineIndex } from '../lib/weekdata';
import { NflGames, RedZoneBar, Recap, useAlerts, AlertSettings } from './LiveMore2';
import { rulesForSeason } from '../data/seasonRules';
import { LEAGUE_TZ } from '../data/league';
import { NeedToWin } from '../components/NeedToWin';
import { backendReady, db } from '../lib/backend';
import { margin, runLine, vsScore, whole, ordinal, scoreLine } from '../lib/format';

/** When an official opens LIVE and the collector still points at last season's league, move it (officials only; others are refused by the database). */
async function syncCollector(leagueId?: string) {
  if (!backendReady || !leagueId) return;
  try { const sb = await db(); const { data } = await sb.from('live_config').select('league_id').eq('id', 1).maybeSingle(); if (data && data.league_id !== leagueId) await sb.rpc('set_live_league', { p_league_id: leagueId }); } catch { /* not an official, or not set up yet */ }
}

export const f2 = (x: number) => whole(x);
export const sgn = (x: number) => `${x >= 0 ? '+' : '−'}${margin(Math.abs(x))}`;
export const clock = (ts: number, day = false) => new Date(ts).toLocaleString('en-US', { ...(day ? { weekday: 'short' } : {}), hour: 'numeric', minute: '2-digit', timeZone: LEAGUE_TZ });
const TABS = [['feed', 'Live Feed'], ['board', 'Scoreboard'], ['mine', 'My Matchup'], ['nfl', 'NFL Games'], ['leaders', 'Leaders'], ['momentum', 'Momentum'], ['recap', 'Recap']] as const;
type Tab = (typeof TABS)[number][0];

export default function Live() {
  const { current, games, week: curWeek } = useLeague();
  const [sp, setSp] = useSearchParams();
  const all = useAll();
  const wantSeason = known(sp.get('season'), all.data?.seasons.map((s) => s.season));
  const older = !!wantSeason && !!current.data && wantSeason !== current.data.season;
  const cur = older ? all.data?.seasons.find((s) => s.season === wantSeason) : current.data;
  const sg = older ? all.data?.raw[wantSeason!] : games.data;
  const tab = (TABS.find(([k]) => k === sp.get('tab'))?.[0] ?? 'feed') as Tab;
  const setQ = (k: string, v: string | null) => { const n = liveParams(sp); if (v == null) n.delete(k); else n.set(k, v); setSp(n, { replace: true }); };
  const setTab = (t: Tab) => setQ('tab', t);
  const inSeason = !older && curWeek >= 1 && curWeek < 99;
  const lastWeek = !cur ? 1 : older || curWeek === 99 ? lastSeasonWeek(cur.league, cur.season) : Math.max(1, Math.min(curWeek || 1, 18));
  // the league week the NFL is on: are games being played, and when is the next one?
  const nfl = useNflWeek(inSeason ? current.data?.season : undefined, curWeek);
  const started = !!nfl.now?.started || weekStarted(games.data?.raw[curWeek]);
  // with no week chosen: this week once it has kicked off, otherwise last week's replay
  const deflt = !inSeason || started || lastWeek === 1 ? lastWeek : lastWeek - 1;
  const week = Math.max(1, Math.min(Number(sp.get('week')) || deflt, lastWeek));
  const isCur = inSeason && week === curWeek;
  const over = !isCur || !!nfl.now?.done; // every NFL game of this week is final
  const on = isCur && !!nfl.now?.on.length;
  const soon = isCur && nfl.now?.next?.kick != null && nfl.now.next.kick - Date.now() < 15 * 60_000;
  const live = on || soon;
  const players = usePlayers();
  const [me] = useMyPerson();
  const [pickR, setPickR] = useState<number | null>(null);
  // the NFL team each player was on that week (Sleeper's stats for the week), for past weeks and ESPN's plays
  const stats = useAsync(() => (cur && (over || started) ? sleeper.weekStats(cur.season, week, 60 * 60_000).then((r) => r.data ?? []).catch(() => []) : Promise.resolve([])), [cur?.season, week, over, started]);
  const teamAt = useMemo(() => new Map((stats.data ?? []).filter((x) => x.team).map((x) => [x.player_id, x.team as string])), [stats.data]);
  const teamOf = (pid: string) => teamAt.get(pid) ?? (over && !isCur ? undefined : players.data?.[pid]?.team ?? undefined);
  const wk = useNflWeek(cur?.season, week);
  const slots = useMemo(() => (wk.week ? wk.week.games.map((g) => ({ home: g.home, away: g.away, kick: g.kick ?? Date.parse(`${g.day}T17:00:00Z`), done: g.state === 'post' })) : null), [wk.week]);
  const ready = !!players.data && !stats.loading;
  const data = useLiveWeek({ leagueId: cur?.leagueId, season: cur?.season, week, live, over, enabled: !!cur && !nfl.loading && (!over || !!players.data), games: slots, dayOnly: wk.week ? !wk.week.exact : false, teamOf, name: (p) => playerName(players.data, p), ready });
  useEffect(() => { void syncCollector(current.data?.leagueId); }, [current.data?.leagueId]);
  const [delay, setDelayS] = useState(getDelay);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!delay || over) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [delay, over]);
  const snaps = useMemo(() => (over ? data.snaps : delayed(data.snaps, delay, now)), [data.snaps, delay, now, over]);
  const tv = sp.get('tv') === '1';
  const tvMode = (TV_MODES.find(([k]) => k === sp.get('tvm'))?.[0] ?? 'board') as TvMode;
  const last = snaps[snaps.length - 1];
  const espn = useEspn(cur?.season, week, !!cur && !!last && (data.source !== 'plays' || tab === 'nfl'), on, data.source !== 'plays', data.snaps[data.snaps.length - 1], players.data);
  const sc = cur?.league.scoring_settings ?? {};
  const kickEnd = useMemo(() => { const m = new Map<string, number>(); for (const g of wk.week?.games ?? []) if (g.state === 'post' && g.kick != null) { m.set(g.home, g.kick + 4.5 * 3600_000); m.set(g.away, g.kick + 4.5 * 3600_000); } return m; }, [wk.week]);
  const events = useMemo(() => {
    if (data.plays) return buildEvents(snaps, { plays: data.plays, lag: 0 });
    const cut = !over && delay ? now - delay * 1000 : Infinity;
    const plays = espnPlays(espn.plays, data.snaps[data.snaps.length - 1], players.data, sc, Date.now(), (p) => teamAt.get(p) ?? players.data?.[p]?.team ?? undefined).filter((p) => p.ts <= cut);
    const over4 = (pid: string, ts: number) => { const t = /^[A-Z]{2,3}$/.test(pid) ? pid : teamAt.get(pid) ?? players.data?.[pid]?.team; const e = t ? kickEnd.get(t) : undefined; return e != null && ts > e; };
    const ev = buildEvents(snaps, { plays, over: over4 });
    return [...ev, ...(on ? espn.redZone.filter((e) => e.ts <= cut) : [])].sort((a, b) => a.ts - b.ts);
  }, [snaps, data.plays, data.snaps, espn.plays, espn.redZone, players.data, delay, now, over, on, teamAt, kickEnd]); // eslint-disable-line react-hooks/exhaustive-deps
  const status = useMemo(() => { const m = new Map<string, string>(); for (const g of wk.week?.games ?? []) { const s = g.state === 'in' ? 'in_game' : g.state === 'post' ? 'complete' : 'pre_game'; m.set(g.home, s); m.set(g.away, s); } return m; }, [wk.week]);
  const projRaw = useAsync(() => (cur && !over ? sleeper.projections(cur.season, week).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [cur?.season, week, over]);
  const projIdx = useMemo(() => (projRaw.data && cur ? lineIndex(projRaw.data, cur.league.scoring_settings ?? {}) : null), [projRaw.data, cur]);
  const T = (r: number) => cur?.teams.find((t) => t.rosterId === r);
  const myR = pickR != null && T(pickR) ? pickR : cur?.teams.find((t) => me && t.people.includes(me))?.rosterId ?? cur?.teams[0]?.rosterId ?? 0;
  const ctx: Ctx = { T, players: players.data, status, final: over, myR, teamAt };
  useAlerts(on ? events : [], myR, last, ctx);
  const seasons = all.data?.seasons.map((s) => s.season) ?? (current.data ? [current.data.season] : []);
  const weeks = Array.from({ length: lastWeek }, (_, k) => lastWeek - k);
  const pickers = (
    <div className="lv-when">
      {seasons.length > 1 && <label><span className="sr-only">Season</span><select aria-label="Season" value={cur?.season ?? wantSeason ?? ''} onChange={(e) => { const n = liveParams(sp); n.delete('week'); if (e.target.value === current.data?.season) n.delete('season'); else n.set('season', e.target.value); setSp(n, { replace: true }); }}>{seasons.map((s) => <option key={s}>{s}</option>)}</select></label>}
      <label><span className="sr-only">Week</span><select aria-label="Week" value={week} onChange={(e) => setQ('week', e.target.value)}>{weeks.map((w) => <option key={w} value={w}>Week {w}{inSeason && w === curWeek ? ' (this week)' : ''}</option>)}</select></label>
    </div>);
  if (!cur || (inSeason && nfl.loading)) return <div className="lv"><header className="lv-head" data-crumb="GLDL LIVE"><div><div className="lv-brand">GLDL LIVE</div><h1>Fantasy RedZone</h1></div></header><div className="lv-empty">{cur ? 'Checking which games are on…' : 'Loading the league…'}</div></div>;
  const projOf = (pid: string) => projIdx?.get(pid)?.pts;
  const proj = new Map<number, TeamProj>((last?.teams ?? []).map((t) => [t.r, teamProjection(t, projOf, (p) => gameState(ctx, p) as GState)]));
  // standings if the scores hold (regular season), or what each playoff game decides: only while the week is going
  const regEnd = (cur.league.settings.playoff_week_start || 15) - 1;
  const divisional = Number(cur.season) >= DIVISIONAL_FROM;
  let stakes: Stake[] | null = null; const playoffLines: string[] = [];
  if (last && week <= regEnd && divisional && sg && !over) {
    const played = sg.games.filter((g) => g.type === 'regular' && g.final && g.weeks[0] < week).map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
    stakes = placesIfHold(cur.teams.map((t) => ({ key: t.key, r: t.rosterId, div: t.division ?? 1 })), played, last, rulesForSeason(cur.season).headToHead);
  } else if (last && sg && week > regEnd) {
    for (const g of sg.games.filter((x) => x.type !== 'regular' && x.weeks.includes(week))) {
      const a = last.teams.find((t) => t.r === g.a.rosterId), b = last.teams.find((t) => t.r === g.b.rosterId);
      if (!a || !b || a.p === b.p) continue;
      const [w, l] = a.p > b.p ? [a, b] : [b, a], two = g.weeks.length > 1;
      const label = gameLabel(g.label, g.type);
      if (two) { const first = g.weeks[0] === week; playoffLines.push(first ? `${tName(ctx, w.r)} ${over ? 'led' : 'leads'} ${tName(ctx, l.r)} after week one of the two-week ${label}.` : `${tName(ctx, w.r)} ${over ? 'outscored' : 'is outscoring'} ${tName(ctx, l.r)} in week two of the ${label}.`); }
      else playoffLines.push(`${tName(ctx, w.r)} ${over ? 'won' : 'wins'} the ${label} over ${tName(ctx, l.r)}.`);
    }
  }
  if (tv && last) return <TvScreen mode={tvMode} setMode={(m) => setQ('tvm', m)} onExit={() => setQ('tv', null)} snap={last} events={events} ctx={ctx} myR={myR} proj={proj} week={week} />;
  return (
    <div className="lv">
      <header className="lv-head" data-crumb="GLDL LIVE">
        <div><div className="lv-brand">{on && <span className="lv-dot" />}GLDL LIVE</div><h1>Fantasy RedZone</h1></div>
        <div className="lv-meta">{pickers}{on ? <span className="lv-on">● {nfl.now!.on.length === 1 ? '1 game on now' : `${nfl.now!.on.length} games on now`}</span> : <span className="lv-off">{over ? `Week ${week} replay` : 'Between games'}</span>}</div>
      </header>
      {inSeason && !on && <NextUp now={nfl.now} replay={over ? week : null} />}
      <div className="lv-tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{k === 'feed' && over ? 'Play by play' : l}</button>)}
        <button className="lv-btn tvb" onClick={() => setQ('tv', '1')}>📺 TV Mode</button></div>
      <div className="lv-opts"><label className="lv-team">Team <select value={myR} onChange={(e) => setPickR(Number(e.target.value))}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label>
        {!over && <DelayControl delay={delay} setDelay={(n) => { saveDelay(n); setDelayS(n); setNow(Date.now()); }} />}{!over && delay > 0 && <span className="lv-delay-on">Showing scores from {delay} s ago</span>}
        {on && data.updated && <span>Updated {clock(data.updated)}</span>}{data.error && !data.snaps.length && <span className="err">Sleeper didn’t answer; trying again.</span>}</div>
      {!last ? <div className="lv-empty">{data.loaded ? 'No scores for this week yet.' : over ? `Loading Week ${week}…` : 'Waiting for the first scores from Sleeper…'}</div> : <>
        {(tab === 'feed' || tab === 'board' || tab === 'mine') && on && <RedZoneBar games={espn.games} snap={last} ctx={ctx} myR={myR} />}
        {tab === 'feed' && <Feed key={`${cur.season}-${week}`} events={events} myR={myR} snap={last} ctx={ctx} />}
        {tab === 'board' && <><Board snap={last} events={events} ctx={ctx} season={cur.season} week={week} myR={myR} proj={proj} /><Stakes stakes={stakes} ctx={ctx} playoffLines={playoffLines} /></>}
        {tab === 'mine' && !over && <AlertSettings />}
        {tab === 'mine' && <MyMatchup snap={last} events={events} ctx={ctx} myR={myR} slots={cur.league.roster_positions} proj={proj} stake={stakes?.find((x) => x.r === myR) ?? null} projOf={projOf} scoring={sc} season={cur.season} week={week} />}
        {tab === 'nfl' && <NflGames games={espn.games} ok={espn.ok} snap={last} ctx={ctx} myR={myR} />}
        {tab === 'recap' && <Recap snaps={snaps} events={events} ctx={ctx} myR={myR} slotsBest={(t) => bestTotal(ctx, t, cur.league.roster_positions)} season={cur.season} week={week} source={data.source} />}
        {tab === 'momentum' && <Momentum snaps={snaps} events={events} ctx={ctx} myR={myR} />}
        {tab === 'leaders' && <Leaders snaps={snaps} events={events} ctx={ctx} slotsBest={(t) => bestTotal(ctx, t, cur.league.roster_positions)} />}
      </>}
      <p className="lv-foot">{footnote(data.source, over, espn.ok)} Times are Eastern.</p>
    </div>
  );
}

function footnote(source: LiveSource, over: boolean, espn: boolean | null) {
  if (source === 'plays') return 'Built from every real NFL play (nflverse), scored with the league’s settings that season. Final scores are Sleeper’s official ones.';
  const plays = espn === false ? 'ESPN’s plays can’t be read right now, so cards show only what Sleeper’s scores say.' : 'Touchdowns and field goals are described by ESPN (unofficial).';
  if (over) return `Final scores are Sleeper’s. ${plays} Games LIVE didn’t watch show up all at once when they ended.`;
  return `Scores and points are Sleeper’s, about every 30 seconds. ${plays}`;
}

/** A playoff game's name as it reads in a sentence: "third-place game", "Championship". */
export const gameLabel = (label: string | undefined, type: string) => (!label ? (type === 'playoff' ? 'playoff game' : 'consolation game') : /place$/i.test(label) ? `${label.toLowerCase().replace(' ', '-')} game` : /^consolation$/i.test(label) ? 'consolation game' : label.split(' · ')[0]);

/** Nothing on right now: when the next game starts, and what's showing below. */
function NextUp({ now, replay }: { now: NflNow | null; replay: number | null }) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setT(Date.now()), 30_000); return () => clearInterval(id); }, []);
  const n = now?.next;
  return (
    <div className="lv-next">
      {n ? <><span className="lv-next-t"><b>Next up: {kickLabel(n, t)}</b>{n.kick != null && <em>{until(n.kick, t)}</em>}</span><span>{gameNames(n.games)}</span></> : <b>{now ? 'This week’s NFL games are over.' : 'No games on right now.'}</b>}
      {replay != null && <span className="lv-next-r">Showing the Week {replay} replay below.</span>}
    </div>
  );
}

export type Ctx = { T: (r: number) => Team | undefined; players?: Record<string, SPlayer>; status: Map<string, string>; /** every NFL game of the week is over */ final: boolean; myR: number; teamAt?: Map<string, string> };
/** The owner's full name (headings), or a short one that's never ambiguous (cards and lines). */
export const tName = (c: Ctx, r: number | null) => { const t = r == null ? undefined : c.T(r); return t ? teamPeopleLabel(t.people) : r == null ? '—' : `Team ${r}`; };
export const tShort = (c: Ctx, r: number | null) => { const t = r == null ? undefined : c.T(r); return t ? shortPeople(t.people) : tName(c, r); };
export function pInfo(c: Ctx, pid: string) {
  const p = c.players?.[pid], def = /^[A-Z]{2,3}$/.test(pid);
  return { name: playerName(c.players, pid), pos: playerPositions(c.players, pid)[0] ?? (def ? 'DEF' : ''), team: c.teamAt?.get(pid) ?? p?.team ?? (def ? pid : '') };
}
export function Face({ pid }: { pid: string }) {
  const [ok, setOk] = useState(true);
  if (/^[A-Z]{2,3}$/.test(pid) || !ok) return <span className="lv-face none" aria-hidden="true">{/^[A-Z]{2,3}$/.test(pid) ? pid : ''}</span>;
  return <img className="lv-face" src={`https://sleepercdn.com/content/nfl/players/thumb/${pid}.jpg`} alt="" loading="lazy" onError={() => setOk(false)} />;
}
export function gameState(c: Ctx, pid: string) { if (c.final) return 'done'; const t = pInfo(c, pid).team; const s = t ? c.status.get(t) : undefined; return s === 'in_game' ? 'playing' : s === 'complete' ? 'done' : s === 'pre_game' ? 'to play' : '—'; }

function bestTotal(c: Ctx, t: LTeam, slots: string[]) {
  return optimalLineup(Object.keys(t.pp).map((id) => ({ id, positions: playerPositions(c.players, id), points: t.pp[id] ?? 0 })), slots).total;
}

// ---- feed ----
const FILTERS = [['high', 'Highlights'], ['all', 'Every score'], ['mine', 'My matchup'], ['td', 'Touchdowns'], ['lead', 'Lead changes'], ['big', 'Big plays'], ['myp', 'My players'], ['opp', 'Opponent’s players']] as const;
type F = (typeof FILTERS)[number][0];
const PAGE = 20;
function Feed({ events, myR, snap, ctx }: { events: LiveEvent[]; myR: number; snap: Snap; ctx: Ctx }) {
  const [f, setF] = useState<F>(ctx.final ? 'high' : 'all');
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(''); const [team, setTeam] = useState(''); const [bench, setBench] = useState(false);
  const [paused, setPaused] = useState<number | null>(null);
  const [n, setN] = useState(PAGE);
  const opp = oppOf(snap, myR)?.r ?? null;
  const keep = (e: LiveEvent) => {
    const onlyBench = e.parts.length > 0 && e.parts.every((p) => !p.starter);
    if (onlyBench && e.kind !== 'bench' && !bench) return false; // small bench points stay behind their switch
    const ts = teamsOf(e);
    if (f === 'high' && (e.kind === 'small' || e.kind === 'oneposs')) return false;
    if (f === 'mine' && !ts.includes(myR)) return false;
    if (f === 'myp' && !e.parts.some((p) => p.r === myR)) return false;
    if (f === 'opp' && !e.parts.some((p) => p.r === opp)) return false;
    if (f === 'lead' && !isLead(e) && e.kind !== 'tie') return false;
    if (f === 'big' && !['swing', 'forty', 'td', 'play', 'redzone', 'bench'].includes(e.kind)) return false;
    if (f === 'td' && e.kind !== 'td' && !(e.kind === 'bench' && /touchdown/.test(e.text ?? ''))) return false;
    if (pos && !e.parts.some((p) => pInfo(ctx, p.pid).pos === pos)) return false;
    if (team && !ts.includes(Number(team))) return false;
    return true;
  };
  const shown = events.filter(keep).reverse();
  const list = paused != null ? shown.filter((e) => e.ts <= paused) : shown;
  const newer = paused != null ? shown.length - list.length : 0;
  const set = (k: F) => { setF(k); setN(PAGE); };
  const active = Number(!!pos) + Number(!!team) + Number(bench);
  const days = new Set(events.map((e) => new Date(e.ts).toLocaleDateString('en-US', { timeZone: LEAGUE_TZ }))).size > 1;
  return (
    <section>
      <div className="lv-filters">
        <div className="lv-chiprow"><div className="lv-chips row" role="group" aria-label="Show">{FILTERS.map(([k, l]) => <button key={k} aria-pressed={f === k} className={f === k ? 'on' : ''} onClick={() => set(k)}>{l}</button>)}</div>
          <button className={`lv-btn ${open || active ? 'on' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>Filter{active ? ` (${active})` : ''}</button></div>
        {open && <div className="lv-sel">
          <select aria-label="Position" value={pos} onChange={(e) => setPos(e.target.value)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>
          <select aria-label="Fantasy team" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">Everyone</option>{snap.teams.map((t) => <option key={t.r} value={t.r}>{tName(ctx, t.r)}</option>)}</select>
          <label className="lv-check"><input type="checkbox" checked={bench} onChange={(e) => setBench(e.target.checked)} /> Bench points</label>
          {!ctx.final && (paused == null ? <button className="lv-btn" onClick={() => setPaused(events[events.length - 1]?.ts ?? Date.now())}>❚❚ Pause</button> : <button className="lv-btn on" onClick={() => setPaused(null)}>▶ Resume{newer ? `, ${newer} new` : ''}</button>)}
          {active > 0 && <button className="lv-btn" onClick={() => { setPos(''); setTeam(''); setBench(false); }}>Clear</button>}
        </div>}
        {paused != null && newer > 0 && !open && <button className="lv-btn on" onClick={() => { setPaused(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{newer} new, show them</button>}
      </div>
      {!list.length ? <div className="lv-empty">{events.length ? 'Nothing matches this filter.' : 'No scoring yet.'}</div> : <>
        <div className="lv-feed">{list.slice(0, n).map((e) => (e.kind === 'small' ? <SmallLine key={e.id} e={e} ctx={ctx} day={days} /> : <EventCard key={e.id} e={e} ctx={ctx} mine={teamsOf(e).includes(myR)} day={days} />))}</div>
        {list.length > n && <button className="lv-btn lv-more" onClick={() => setN(n + PAGE * 2)}>Show more ({list.length - n} left)</button>}
      </>}
    </section>
  );
}

/** One matchup's score at that moment. Your team is always on the left; otherwise the two sides keep their places. */
function ScoreAt({ g, ctx }: { g: GameAt; ctx: Ctx }) {
  const [l, r, pl, pr] = g.b === ctx.myR ? [g.b, g.a, g.pb, g.pa] : [g.a, g.b, g.pa, g.pb];
  const lead = pl === pr ? null : pl > pr ? l : r;
  return <div className="lv-score"><span className={lead === l ? 'ld' : ''}>{tShort(ctx, l)}</span><b>{vsScore(pl, pr)}</b><i>–</i><b>{vsScore(pr, pl)}</b><span className={`r ${lead === r ? 'ld' : ''}`}>{tShort(ctx, r)}</span>{lead == null && <em>Tied</em>}</div>;
}
/** "J. Gibbs", or "Lions" for a team defense. */
const short = (c: Ctx, pid: string) => { const name = pInfo(c, pid).name; if (/^[A-Z]{2,3}$/.test(pid)) return c.players?.[pid]?.last_name ?? name; const p = name.split(' '); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : name; };

/** A small change on one line: who, what, how much, and the score. */
export function SmallLine({ e, ctx, day }: { e: LiveEvent; ctx: Ctx; day?: boolean }) {
  const g = e.at[0]; const bench = e.parts.every((p) => !p.starter);
  const [l, r, pl, pr] = g ? (g.b === ctx.myR ? [g.b, g.a, g.pb, g.pa] : [g.a, g.b, g.pa, g.pb]) : [0, 0, 0, 0];
  return (
    <div className={`lv-ln ${teamsOf(e).includes(ctx.myR) ? 'mine' : ''}`}>
      <time>{clock(e.ts, day)}</time>
      <span className="lv-ln-w">{e.parts.slice(0, 4).map((p, i) => <span key={p.r + p.pid}>{i > 0 && ', '}<Link to={`/explore/player/${p.pid}`}>{short(ctx, p.pid)}</Link> {p.what && e.parts.length === 1 ? `${p.what} ` : ''}{p.d < 0 && !p.what ? 'points went down ' : ''}<b className={p.d >= 0 ? 'up' : 'dn'}>{sgn(p.d)}</b></span>)}{e.parts.length > 4 && `, and ${e.parts.length - 4} more`}{bench && <i className="bn"> (bench)</i>}</span>
      {g && !bench && <span className="lv-ln-s">{tShort(ctx, l)} {vsScore(pl, pr)}–{vsScore(pr, pl)} {tShort(ctx, r)}</span>}
    </div>
  );
}

/** The lead change on an event: its own, or the one its play caused. */
export function leadOf(e: LiveEvent | undefined): { r: number; opp: number | null; ts: number; text?: string; label?: string } | null {
  if (!e) return null; if (e.kind === 'lead') return { r: e.r, opp: e.opp, ts: e.ts, label: e.label };
  const a = e.also?.find((x) => x.kind === 'lead'); return a ? { r: a.r, opp: a.opp, ts: e.ts, text: e.text, label: e.label } : null;
}
function alsoText(a: Also, e: LiveEvent, ctx: Ctx) {
  const A = tShort(ctx, a.r), B = tShort(ctx, a.opp), g = e.at.find((x) => x.a === a.r || x.b === a.r), m = g ? runLine(g.pa, g.pb).margin : '';
  return a.kind === 'lead' ? `${A} takes the lead over ${B}` : a.kind === 'tie' ? `${A} and ${B} are tied` : a.kind === 'nailbiter' || a.kind === 'oneposs' ? `${A} and ${B} are now ${m} apart` : a.kind === 'club' ? `${A} passes ${a.club} points` : `${pInfo(ctx, a.pid ?? '').name} passes 40 points`;
}
const PartRow = ({ p, ctx, big, said }: { p: EvPart; ctx: Ctx; big?: boolean; said?: string | null }) => {
  const i = pInfo(ctx, p.pid); const what = p.what && !(said ?? '').startsWith(`${i.name} ${p.what}`) ? p.what : null;
  return (
    <div className="lv-ev-p"><Face pid={p.pid} />
      <div><b><Link to={`/explore/player/${p.pid}`}>{i.name}</Link></b><span>{tShort(ctx, p.r)}{p.starter ? '' : ', on the bench'}{what ? ` · ${what}` : [i.team, i.pos].filter(Boolean).length ? ` · ${[i.team, i.pos].filter(Boolean).join(' ')}` : ''}</span></div>
      {p.d !== 0 && <div className={`lv-pts ${big ? 'xl' : ''}`}><b className={p.d >= 0 ? 'up' : 'dn'}>{sgn(p.d)}</b>{p.total != null && <small>{f2(p.total)} total</small>}</div>}
    </div>);
};

export function EventCard({ e, ctx, mine, day }: { e: LiveEvent; ctx: Ctx; mine?: boolean; day?: boolean }) {
  const A = tShort(ctx, e.r), B = tShort(ctx, e.opp);
  const g = e.at.find((x) => x.a === e.r || x.b === e.r);
  const m = g ? runLine(g.pa, g.pb).margin : '';
  const p0 = e.parts[0], n0 = p0 ? pInfo(ctx, p0.pid).name : '';
  const said: string | null =
    e.kind === 'lead' ? `${A} takes the lead over ${B}` : e.kind === 'tie' ? `${A} and ${B} are tied`
    : e.kind === 'nailbiter' ? `${A} and ${B} are ${m} apart` : e.kind === 'oneposs' ? `${A} and ${B} are within one score (${m})`
    : e.kind === 'club' ? `${A} passes ${e.club} points` : e.kind === 'forty' ? `${n0} passes 40 points${p0 && !p0.starter ? ` on ${tShort(ctx, p0.r)}’s bench` : ` for ${tShort(ctx, p0?.r ?? null)}`}`
    : e.kind === 'correction' ? `${n0}’s points were corrected after his game` : e.kind === 'swing' ? `${n0} scores in one update` : e.kind === 'bench' && !e.text ? `${n0} is scoring on ${tShort(ctx, p0?.r ?? null)}’s bench`
    : e.text ?? null;
  // a bench defense only shows up for a play of its own, not for points it allowed
  const rows = e.kind === 'forty' ? [] : e.parts.filter((p) => p.starter || p.d >= 2);
  return (
    <article className={`lv-ev k-${e.kind} ${mine ? 'mine' : ''}`}>
      <div className="lv-ev-top"><span className="lv-kind">{titleOf(e)}</span><time>{e.label && e.kind !== 'window' ? e.label : clock(e.ts, day)}{e.clock ? ` · ${e.clock}` : ''}</time></div>
      {said && <p className="lv-said">{said}</p>}
      {e.kind === 'redzone' ? <div className="lv-line">{e.parts.map((p) => pInfo(ctx, p.pid).name).join(', ')} ({A})</div>
        : rows.map((p) => <PartRow key={p.r + p.pid} p={p} ctx={ctx} big={e.kind === 'td' && Math.abs(p.d) >= 5} said={e.text} />)}
      {e.also?.map((a) => <p key={a.kind + a.r + (a.club ?? '')} className={`lv-also a-${a.kind}`}>{alsoText(a, e, ctx)}</p>)}
      {e.at.map((x) => <ScoreAt key={x.a} g={x} ctx={ctx} />)}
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
  const lastLead = [...events].reverse().find(isLead);
  const remaining = (x: [LTeam, LTeam]) => teamCounts(ctx, x[0]).left + teamCounts(ctx, x[1]).left + teamCounts(ctx, x[0]).playing + teamCounts(ctx, x[1]).playing;
  const most = [...ps].sort((a, b) => remaining(b) - remaining(a))[0];
  const tag = (x: [LTeam, LTeam]) => [x === closest && 'Closest', x === highest && 'Highest scoring', lastLead && (lastLead.r === x[0].r || lastLead.r === x[1].r) && (ctx.final ? 'Last lead change of the week' : 'Latest lead change'), !ctx.final && x === most && remaining(x) > 0 && 'Most players left'].filter(Boolean) as string[];
  const counts = (t: LTeam) => { const c = teamCounts(ctx, t); return ctx.final ? '' : `${c.playing ? `${c.playing} playing · ` : ''}${c.left} to play · ${c.done} done`; };
  const mover = (e: LiveEvent) => (e.kind === 'club' || !e.parts.length ? `${titleOf(e)} · ${tShort(ctx, e.r)}` : `${e.text ?? pInfo(ctx, e.parts[0].pid).name}${e.text ? '' : ` ${sgn(e.parts[0].d)}`}`);
  return (
    <section className="lv-board">
      {ps.map((x) => {
        const [a, b] = x[0].r === myR || x[1].r !== myR ? x : [x[1], x[0]];
        const top = [...a.s.map((p) => [p, a.pp[p] ?? 0, a.r] as const), ...b.s.map((p) => [p, b.pp[p] ?? 0, b.r] as const)].sort((u, v) => v[1] - u[1])[0];
        const about = (e: LiveEvent) => teamsOf(e).some((r) => r === a.r || r === b.r) && e.parts.every((p) => p.starter);
        const latest = [...events].reverse().find((e) => about(e) && e.kind !== 'small' && e.kind !== 'window') ?? [...events].reverse().find(about);
        const turn = ctx.final ? leadOf([...events].reverse().find((e) => { const l = leadOf(e); return !!l && (l.r === a.r || l.r === b.r); })) : null;
        const d = a.p - b.p, s = (ctx.final ? scoreLine : runLine)(a.p, b.p);
        const inner = <>
          <div className="lv-tags">{tag(x).map((t) => <span key={t}>{t}</span>)}</div>
          <div className="lv-mu">
            <div className={d >= 0 && a.p > 0 ? 'lead' : ''}><span className="lv-nm">{tName(ctx, a.r)}</span><small>{ctx.T(a.r)?.teamName}</small><b>{s.a}</b><em>{counts(a)}</em></div>
            <div className="lv-vs">{d === 0 ? 'Tied' : ctx.final ? `Won by ${s.margin}` : `By ${s.margin}`}</div>
            <div className={d <= 0 && b.p > 0 ? 'lead' : ''}><span className="lv-nm">{tName(ctx, b.r)}</span><small>{ctx.T(b.r)?.teamName}</small><b>{s.b}</b><em>{counts(b)}</em></div>
          </div>
          {!ctx.final && <WinBar a={a} b={b} pa={proj.get(a.r)} pb={proj.get(b.r)} ctx={ctx} />}
          {top && top[1] > 0 && <div className="lv-sub">Top scorer: <b>{pInfo(ctx, top[0]).name}</b> {f2(top[1])} ({tShort(ctx, top[2])})</div>}
          {ctx.final ? (turn ? <div className="lv-sub">{tShort(ctx, turn.r)} took the lead for good {turn.label ? `after the ${turn.label.replace(' final', '')}` : clock(turn.ts, true)}{turn.text ? ` on ${turn.text}` : ''}</div> : null) : latest && <div className="lv-sub">Latest: {mover(latest)}, {clock(latest.ts)}</div>}
        </>;
        const cls = `lv-card ${a.r === myR || b.r === myR ? 'mine' : ''}`;
        return a.m == null ? <div key={a.r} className={cls}>{inner}</div> : <Link key={a.r} to={matchupLink(season, week, a.m)} className={cls}>{inner}</Link>;
      })}
      {byes.length > 0 && <div className="lv-card bye">{byes.map((t) => <div key={t.r}><b>{tName(ctx, t.r)}</b>: no game this week{t.p ? ` (${f2(t.p)} points scored)` : ''}</div>)}</div>}
      {!ctx.final && <p className="lv-foot">Win chances and projected finals are estimates: each starter’s Sleeper projection, minus what he has already scored while playing, and nothing more once his game ends.</p>}
    </section>
  );
}

// ---- my matchup ----
function MyMatchup({ snap, events, ctx, myR, slots, proj, stake, projOf, scoring, season, week }: { snap: Snap; events: LiveEvent[]; ctx: Ctx; myR: number; slots: string[]; proj: Map<number, TeamProj>; stake: Stake | null; projOf: (pid: string) => number | undefined; scoring: Record<string, number>; season: string; week: number }) {
  const [n, setN] = useState(20), nem = useNemeses().data;
  const me = snap.teams.find((t) => t.r === myR);
  const op = oppOf(snap, myR);
  if (!me) return <div className="lv-empty">That team isn’t in this week’s data.</div>;
  if (!op) return <div className="lv-empty">{tName(ctx, myR)} {ctx.final ? 'had' : 'has'} no game this week. Pick another team above to follow its game.</div>;
  const d = me.p - op.p, fin = ctx.final, s = (fin ? scoreLine : runLine)(me.p, op.p);
  const mine = events.filter((e) => teamsOf(e).includes(myR) && !(e.parts.length > 0 && e.kind !== 'bench' && e.parts.every((p) => !p.starter))).reverse();
  const cm = teamCounts(ctx, me), co = teamCounts(ctx, op);
  const benchGain = Math.max(0, bestTotal(ctx, me, slots) - me.p);
  const left = (t: LTeam) => t.s.filter((p) => gameState(ctx, p) === 'to play' || gameState(ctx, p) === 'playing');
  const myLeftWR = me.s.filter((p) => gameState(ctx, p) === 'to play' && ['WR', 'TE'].includes(pInfo(ctx, p).pos));
  const sameGame = myLeftWR.length >= 2 && new Set(myLeftWR.map((p) => pInfo(ctx, p).team)).size === 1;
  const recent = (t: LTeam) => events.filter((e) => e.ts >= Date.now() - 15 * 60_000).flatMap((e) => (e.kind === 'forty' ? [] : e.parts)).filter((p) => p.r === t.r && p.starter).reduce((a, p) => a + p.d, 0);
  const who = tShort(ctx, me.r), them = tShort(ctx, op.r);
  // somebody with a history against either side, and what he's done so far
  const foe = (v: LTeam, by: LTeam) => { const T = ctx.T(v.r), x = T && nem?.teams.find((t) => t.m === mKey(T.people))?.list.find((y) => by.s.includes(y.pid) && isNemesis(y)); if (!x) return null; const p = by.pp[x.pid] ?? 0, st = gameState(ctx, x.pid), nm = pInfo(ctx, x.pid).name, vs = tShort(ctx, v.r); return `${nm} averages ${whole(x.avg)} against ${vs} in ${x.n} meetings${x.outs ? ' and has ended a season for him' : ''}. ${st === 'to play' && !fin ? 'He hasn’t played yet.' : fin ? `This time: ${whole(p)}.` : `So far: ${whole(p)}.`}`.replace('for him.', T!.people.length > 1 ? 'for them.' : 'for him.'); };
  const insights = (fin ? [
    d === 0 ? 'It ended in a tie.' : `${d > 0 ? who : them} won by ${s.margin}.`,
    benchGain > 0 ? `${who}’s best lineup would have scored ${margin(benchGain)} more${d < 0 && benchGain > -d ? ', enough to win' : ''}.` : `${who} started his best possible lineup.`, foe(me, op), foe(op, me),
  ] : [
    d < 0 ? `${who} needs more than ${s.margin} more points than ${them} scores from here.` : d > 0 ? `${who} leads by ${s.margin}.` : 'Dead even.',
    `${them} has ${left(op).length} starter${left(op).length === 1 ? '' : 's'} playing or still to play; ${who} has ${left(me).length}.`,
    sameGame ? `${who}’s ${myLeftWR.length} remaining receivers all play in the same NFL game (${pInfo(ctx, myLeftWR[0]).team}).` : null,
    benchGain > 0 ? `${who}’s bench holds ${margin(benchGain)} more points from legal lineup changes.` : `${who} has the best possible lineup in so far.`,
    stake && stake.before !== stake.after ? `If the scores hold, ${who} goes from ${ordinal(stake.before)} to ${ordinal(stake.after)} in the division${stake.after <= 3 && stake.before > 3 ? ' and into a playoff spot' : stake.after > 3 && stake.before <= 3 ? ' and out of a playoff spot' : ''}.` : null,
    recent(op) > 0 ? `${them} has scored ${f2(recent(op))} in the last 15 minutes.` : null, foe(me, op), foe(op, me),
  ]).filter(Boolean) as string[];
  const row = (t: LTeam) => [...t.s].sort((a, b) => (t.pp[b] ?? 0) - (t.pp[a] ?? 0)).map((p) => <div key={p} className={`lv-pl g-${fin ? 'final' : gameState(ctx, p).replace(' ', '')}`}><Face pid={p} /><span><b><Link to={`/explore/player/${p}`}>{pInfo(ctx, p).name}</Link></b><small>{[pInfo(ctx, p).pos, pInfo(ctx, p).team].filter(Boolean).join(' · ')}{fin ? '' : ` · ${gameState(ctx, p)}`}</small></span><em>{f2(t.pp[p] ?? 0)}</em></div>);
  return (
    <section>
      <div className="lv-hero">
        <div><span>{tName(ctx, me.r)}</span><b>{s.a}</b><small>{fin ? '' : `${cm.playing} playing · ${cm.left} to play`}</small></div>
        <div className={`lv-state ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}`}>{d === 0 ? 'Tied' : fin ? (d > 0 ? 'Won' : 'Lost') : d > 0 ? `Up ${s.margin}` : `Down ${s.margin}`}</div>
        <div><span>{tName(ctx, op.r)}</span><b>{s.b}</b><small>{fin ? '' : `${co.playing} playing · ${co.left} to play`}</small></div>
      </div>
      {!fin && <WinBar a={me} b={op} pa={proj.get(me.r)} pb={proj.get(op.r)} ctx={ctx} />}
      <ul className="lv-insights">{insights.map((t) => <li key={t}>{t}</li>)}</ul>
      {!fin && <NeedToWin dark mine={me.s.map((p) => ({ pid: p, pos: pInfo(ctx, p).pos, pts: me.pp[p] ?? 0, proj: projOf(p) ?? null, done: gameState(ctx, p) === 'done' }))} theirs={op.s.map((p) => ({ pid: p, pos: pInfo(ctx, p).pos, pts: op.pp[p] ?? 0, proj: projOf(p) ?? null, done: gameState(ctx, p) === 'done' }))} myName={tName(ctx, me.r)} theirName={tName(ctx, op.r)} scoring={scoring} name={(p) => pInfo(ctx, p).name} />}
      {me.m != null && <p className="lv-note"><Link to={matchupLink(season, week, me.m)}>Open the full matchup page ›</Link></p>}
      <div className="lv-two"><div><h3>{who}’s starters</h3>{row(me)}</div><div><h3>{them}’s starters</h3>{row(op)}</div></div>
      <h3 className="lv-h3">How it {fin ? 'went' : 'is going'}</h3>
      {mine.length ? <><div className="lv-feed">{mine.slice(0, n).map((e) => (e.kind === 'small' ? <SmallLine key={e.id} e={e} ctx={ctx} day={fin} /> : <EventCard key={e.id} e={e} ctx={ctx} mine day={fin} />))}</div>{mine.length > n && <button className="lv-btn lv-more" onClick={() => setN(n + 80)}>Show more ({mine.length - n} left)</button>}</> : <div className="lv-empty">No scoring in this matchup yet.</div>}
    </section>
  );
}

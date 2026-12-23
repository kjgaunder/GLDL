// Team analytics on the team page (league decision, Dec 2026): the nine franchise analytics as sections of the
// team's own page. Each shows this team's headline numbers and one chart, computed by the same code as its full
// page (so the numbers match), with the full page and the league view one tap away.
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useLeague } from '../lib/context';
import { useWeekStats } from './statsData';
import { useStints } from './stintData';
import { usePickRows } from './DraftHindsight';
import { useSeasonLineups } from './ManagerReport';
import { carryTeam, useCarryRows } from './CarryIndex';
import { TdTeamDetail } from './TdDependency';
import { useSeasonContinuity } from './LineupContinuity';
import { useWeekLines } from './Exposure';
import { byImpact, candidates, KIND, POOL, useOnePlayerCtx } from './OnePlayerAway';
import { seasonClaims, type Claim } from './WaiverReturns';
import { luckRows, recordWithSchedule } from '../lib/luck';
import { teamTd, tdKeys } from '../lib/td';
import { exposure } from '../lib/exposure';
import { acquisitions, pointSources, ORIGIN_LABEL, type Origin } from '../lib/origins';
import { playerName } from '../lib/allData';
import { shortTeam, type Team } from '../lib/model';
import { margin, need, ordinal, pct, plural, signed, whole, num } from '../lib/format';
import { Skeleton } from '../components/kit';
import { BarKey, Bars } from '../components/Bars';

interface P { season: string; t: Team }
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

/** The full page for this team, and the league-wide view. */
function More({ full, league, children }: { full: string; league?: string; children?: ReactNode }) {
  return <p className="ta-more">{children}<Link to={full}>Full breakdown ›</Link>{league && <Link to={league}>Every team ›</Link>}</p>;
}
const Empty = ({ children }: { children: ReactNode }) => <div className="card empty">{children}</div>;
/** One horizontal bar per row: a label, a track scaled to the biggest value, the number, and an optional note. */
function HBars({ rows, label }: { rows: { key: string; label: ReactNode; v: number; text: ReactNode; note?: ReactNode; me?: boolean }[]; label: string }) {
  const max = Math.max(1e-9, ...rows.map((r) => r.v));
  return <div className="card bye-bars ta-bars" role="img" aria-label={label}>{rows.map((r) => <div key={r.key} className={`bye-row ${r.me ? 'core' : ''}`}><span>{r.label}</span><span className="bye-trk"><i style={{ width: `${Math.max(0, (r.v / max) * 100)}%` }} /></span><b>{r.text}</b>{r.note && <small>{r.note}</small>}</div>)}</div>;
}
const first = (t: Team) => shortTeam(t.people);
const finalWeeks = (games: { season: string; type: string; final: boolean; weeks: number[] }[], season: string, regularOnly: boolean) =>
  [...new Set(games.filter((g) => g.season === season && g.final && g.weeks.length === 1 && (!regularOnly || g.type === 'regular')).map((g) => g.weeks[0]))].sort((a, b) => a - b);
const withLineups = (raw: Record<number, import('../lib/sleeper').SMatchup[]> | undefined) => Object.values(raw ?? {}).some((ms) => ms.some((m) => (m.starters ?? []).length));

// ---------------- schedule luck ----------------
const fx = (x: number, d: number) => (Math.round(x * 10 ** d) / 10 ** d).toFixed(d);
const rec = (r: { w: number; l: number; t: number }) => `${r.w}–${r.l}${r.t ? `–${r.t}` : ''}`;

export function TeamLuck({ season, t }: P) {
  const all = useAll();
  const d = useMemo(() => {
    if (!all.data) return null;
    const sd = all.data.seasons.find((s) => s.season === season);
    const games = all.data.games.filter((g) => g.season === season && g.type === 'regular' && g.final);
    const me = sd?.teams.find((x) => x.rosterId === t.rosterId);
    if (!sd || !me || !games.length) return 'none' as const;
    const upTo = Math.max(...games.map((g) => g.weeks[0]));
    const rows = luckRows(games, sd.teams.map((x) => x.key), upTo, 'allplay');
    const r = rows.find((x) => x.key === me.key);
    if (!r || !r.weeks.length) return 'none' as const;
    const sched = rows.map((o) => ({ k: o.key, rec: o.key === me.key ? { w: r.wins, l: r.losses, t: r.ties } : recordWithSchedule(games, me.key, o.key, upTo) })).sort((a, b) => (b.rec.w + b.rec.t / 2) - (a.rec.w + a.rec.t / 2) || (a.k === me.key ? -1 : 1));
    return { sd, me, rows, r, sched, upTo, rank: 1 + rows.filter((x) => x.luck > r.luck + 1e-9).length };
  }, [all.data, season, t.rosterId]);
  if (!d) return <Skeleton rows={3} h={50} />;
  if (d === 'none') return <Empty>No finished regular-season games in {season} yet.</Empty>;
  const { sd, me, rows, r, sched, upTo, rank } = d;
  const dd = need([r.wins + r.ties / 2, r.exp, r.luck]);
  const nm = (k: string) => shortTeam(sd.teams.find((x) => x.key === k)?.people ?? []);
  const better = sched.filter((s) => s.k !== me.key && s.rec.w + s.rec.t / 2 > r.wins + r.ties / 2).length;
  return (
    <>
      <div className="lk-cards"><div><span>Actual wins</span><b>{r.wins + r.ties / 2}</b></div><div><span>Expected</span><b>{fx(r.exp, dd)}</b></div><div className={r.luck > 0.05 ? 'up' : r.luck < -0.05 ? 'dn' : ''}><span>Luck</span><b>{signed(r.luck, dd)}</b></div></div>
      <p className="small">{Math.abs(r.luck) < 0.5 ? `${first(t)}’s record is about what the scores earned` : r.luck > 0 ? `${first(t)} has ${fx(r.luck, dd)} more win${Math.abs(r.luck - 1) < 0.05 ? '' : 's'} than the scores earned` : `${first(t)} has ${fx(-r.luck, dd)} fewer win${Math.abs(r.luck + 1) < 0.05 ? '' : 's'} than the scores earned`}: {rank === 1 ? 'the luckiest record in the league' : rank === rows.length ? 'the unluckiest record in the league' : `${ordinal(rank)} luckiest of ${rows.length}`}. {better ? `${plural(better, 'other schedule')} would have given a better record.` : 'No other schedule would have done better.'}</p>
      <h3 className="ta-h">Wins with every schedule</h3>
      <HBars label={`${first(t)}’s record with each manager’s schedule`} rows={sched.map((s) => ({ key: s.k, me: s.k === me.key, label: s.k === me.key ? `${first(t)}’s own` : `${nm(s.k)}’s`, v: s.rec.w + s.rec.t / 2, text: rec(s.rec) }))} />
      <More full={`/teams?tab=luck&luck-tab=mine&season=${season}&team=${encodeURIComponent(me.key)}`} league={`/teams?tab=luck&luck-tab=ranks&season=${season}`}><span className="muted">Same weekly scores, different opponents. Expected wins are all-play, weeks 1–{upTo}.</span></More>
    </>
  );
}

// ---------------- lineup calls (manager report) ----------------
export function TeamLineups({ season, t }: P) {
  const all = useAll(); const players = usePlayers();
  const raw = all.data?.raw[season]?.raw;
  const sd = withLineups(raw) ? all.data?.seasons.find((s) => s.season === season) : undefined;
  const weeks = useMemo(() => (all.data ? finalWeeks(all.data.games, season, true) : []), [all.data, season]);
  const { lineups, noProj } = useSeasonLineups(sd, raw ?? {}, weeks, players.data);
  if (!all.data) return <Skeleton rows={3} h={50} />;
  if (!sd) return <Empty>Sleeper didn’t send lineups for {season}.</Empty>;
  if (!lineups) return <Skeleton rows={3} h={50} />;
  const x = lineups.get(t.rosterId);
  if (!x || !x.weeks.length) return <Empty>No lineups for this team in finished {season} weeks.</Empty>;
  const rank = 1 + [...lineups.values()].filter((o) => o.eff > x.eff + 1e-9).length;
  return (
    <>
      <div className="lk-cards"><div><span>Starter efficiency</span><b>{Math.round(x.eff * 1000) / 10}%</b></div><div><span>Rank</span><b>{ordinal(rank)}</b></div><div><span>Left on the bench</span><b>{num(x.optimal - x.started)}</b></div></div>
      <p className="small">{whole(x.reasonable)} of the points left on the bench were reasonable swaps (a bench player projected within 2 points of the starter, or higher); the other {whole(x.hindsight)} only hindsight would have found.{noProj ? ' Sleeper projections didn’t load, so every miss counts as hindsight.' : ''}</p>
      <h3 className="ta-h">Started and best possible, week by week</h3>
      <Bars label="Points started each week, with the best possible lineup marked" labels={x.weeks.map((w) => String(w.week))} series={[{ name: 'Started', color: 'var(--s1)', values: x.weeks.map((w) => w.started) }]} marks={x.weeks.map((w) => w.optimal)} markName="Best possible" fmt={whole} height={130} />
      <BarKey items={[['Started', 'var(--s1)'], ['Best possible', 'var(--ink)', true]]} />
      <More full={`/explore/report?season=${season}&team=${t.rosterId}`} league={`/explore/report?season=${season}`}><span className="muted">Efficiency = points from the starters picked ÷ points from the best legal lineup, {plural(x.weeks.length, 'week')}.</span></More>
    </>
  );
}

// ---------------- carry index ----------------
export function TeamCarry({ season, t }: P) {
  const all = useAll(); const players = usePlayers();
  const rows = useCarryRows(all.data, players.data);
  const sd = all.data?.seasons.find((s) => s.season === season);
  const C = useMemo(() => (rows && sd ? carryTeam(rows, season, t.rosterId, sd) : null), [rows, sd, season, t.rosterId]);
  if (!all.data || (!rows && !players.error)) return <Skeleton rows={3} h={50} />;
  if (!sd || !C || !C.mine.rs.length) return <Empty>Not enough lineups for {season} (players need 4+ starts).</Empty>;
  const { mine, best, W, tw, league, rank } = C;
  const top = mine.rs.slice(0, 6);
  const last = (pid: string) => playerName(players.data, pid).split(' ').slice(-1)[0];
  return (
    <>
      <div className="lk-cards"><div><span>Top 3 share</span><b>{pct(mine.top3)}</b></div><div><span>Top 5 share</span><b>{pct(mine.top5)}</b></div><div><span>Most dependent</span><b>{rank} of {league.length}</b></div></div>
      {best && <p className="small">Most important player: <Link to={`/explore/player/${best.pid}`}>{playerName(players.data, best.pid)}</Link> (Carry Index {best.index}).{W ? ` Without him the record would have been ${W.w}–${W.l}${W.t ? `–${W.t}` : ''} (hypothetical, ${margin(W.pts - tw.reduce((s, x) => s + x.team, 0))} points).` : ''}</p>}
      <h3 className="ta-h">Share of the team’s points</h3>
      <HBars label="Each top player's share of the team's points" rows={top.map((r) => ({ key: r.pid, me: r.pid === best?.pid, label: <Link to={`/explore/player/${r.pid}`}>{last(r.pid)}</Link>, v: mine.tot ? r.pts / mine.tot : 0, text: pct(mine.tot ? r.pts / mine.tot : 0), note: `${r.pos} · ${plural(r.starts, 'start')} · Carry Index ${r.index}` }))} />
      <More full={`/explore/analytics?tab=carry&season=${season}&team=${t.rosterId}`} league={`/explore/analytics?tab=carry&season=${season}&team=${t.rosterId}&carry-tab=team`}><span className="muted">Starter points, regular season and playoffs. Gold marks the highest Carry Index.</span></More>
    </>
  );
}

// ---------------- touchdown dependency ----------------
export function TeamTd({ season, t }: P) {
  const all = useAll();
  const sd = all.data?.seasons.find((s) => s.season === season);
  const games = useMemo(() => (all.data ? all.data.games.filter((g) => g.season === season && g.final && g.weeks.length === 1) : []), [all.data, season]);
  const weeksAll = [...new Set(games.map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const S = useWeekStats(season, weeksAll);
  const scoring = sd?.league.scoring_settings ?? {};
  const teams = useMemo(() => (S.data && sd ? teamTd(games, all.data?.raw[season]?.raw ?? {}, S.data.stats, scoring) : null), [S.data, sd, games]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.data) return <Skeleton rows={3} h={50} />;
  if (!sd || !games.length) return <Empty>No finished games in {season} yet.</Empty>;
  const keys = tdKeys(scoring);
  if (Object.values(keys).every((k) => !k.length)) return <Empty>{season}’s Sleeper scoring has no touchdown rules, so there’s nothing to measure.</Empty>;
  if (S.loading || (!S.data && !S.error)) return <Skeleton rows={3} h={50} />;
  if (!S.data || !S.data.stats.size) return <Empty>Sleeper’s weekly stats didn’t load, so touchdowns can’t be counted right now.</Empty>;
  const row = teams?.find((r) => r.rosterId === t.rosterId);
  if (!row || !row.weeks.length) return <Empty>No lineups with stats for this team in {season}.</Empty>;
  return (
    <>
      <p className="small"><b>{pct(row.share)}</b> of the points came from touchdowns: the {ordinal(row.rank)} most touchdown-dependent of {teams!.length}.{S.data.missing.length ? ` No Sleeper stats for week${S.data.missing.length === 1 ? '' : 's'} ${S.data.missing.join(', ')}, so ${S.data.missing.length === 1 ? 'it’s' : 'they’re'} left out.` : ''}</p>
      <TdTeamDetail t={row} head={false} />
      <More full={`/explore/analytics?tab=td&season=${season}&team=${t.rosterId}`} league={`/explore/analytics?tab=td&season=${season}`} />
    </>
  );
}

// ---------------- lineup continuity ----------------
export function TeamContinuity({ season, t }: P) {
  const all = useAll(); const players = usePlayers(); const { current } = useLeague();
  const raw = all.data?.raw[season]?.raw;
  const sd = withLineups(raw) ? all.data?.seasons.find((s) => s.season === season) : undefined;
  const weeks = useMemo(() => (all.data ? [...new Set(all.data.games.filter((g) => g.season === season && g.type === 'regular').flatMap((g) => g.weeks))].sort((a, b) => a - b) : []), [all.data, season]);
  const { results } = useSeasonContinuity(sd, raw ?? {}, weeks, current.data?.season === season, players.data);
  if (!all.data) return <Skeleton rows={3} h={50} />;
  if (!sd || !results) return <Empty>Sleeper didn’t send lineups for {season}.</Empty>;
  const R = results.get(t.rosterId);
  if (!R || !R.weeks.length) return <Empty>No lineups for this team in {season}.</Empty>;
  const ranked = sd.teams.map((x) => ({ rid: x.rosterId, R: results.get(x.rosterId) })).filter((x) => x.R?.weeks.length).sort((a, b) => (b.R!.avgReturning ?? -1) - (a.R!.avgReturning ?? -1));
  const rank = ranked.findIndex((x) => x.rid === t.rosterId) + 1;
  const slots = (sd.league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s)).length;
  const name = (pid: string) => playerName(players.data, pid);
  return (
    <>
      <div className="lk-cards"><div><span>Back each week</span><b>{R.avgReturning == null ? '—' : whole(R.avgReturning)}</b></div><div><span>Different starters</span><b>{R.unique}</b></div><div><span>Steadiest lineup</span><b>{rank ? ordinal(rank) : '—'}</b></div></div>
      <p className="small">{R.everyWeek.length ? `Started every week: ${R.everyWeek.slice(0, 6).map(name).join(', ')}${R.everyWeek.length > 6 ? ` and ${R.everyWeek.length - 6} more` : ''}.` : 'Nobody started every week.'}{R.streaks[0] ? ` Longest run: ${name(R.streaks[0].pid)}, ${plural(R.streaks[0].longest, 'straight start')}.` : ''}</p>
      {R.pairs.length > 0 && <>
        <h3 className="ta-h">Starters back from the week before</h3>
        <Bars label="Starters who returned from the previous week" labels={R.pairs.map((p) => String(p.week))} series={[{ name: 'Back', color: 'var(--sea)', values: R.pairs.map((p) => p.returned.length) }]} max={slots || undefined} fmt={(v) => String(v)} height={110} showValues />
      </>}
      <More full={`/explore/analytics?tab=continuity&season=${season}&team=${t.rosterId}`} league={`/explore/analytics?tab=continuity&season=${season}&cont-tab=ranks`}><span className="muted">{slots ? `Out of ${slots} starting spots. ` : ''}Regular season.</span></More>
    </>
  );
}

// ---------------- NFL exposure ----------------
export function TeamExposure({ season, t }: P) {
  const { current, games, week: curWeek } = useLeague();
  const all = useAll(); const players = usePlayers();
  const isCur = current.data?.season === season;
  const sd = isCur ? current.data ?? undefined : all.data?.seasons.find((s) => s.season === season);
  const raw = (isCur ? games.data?.raw : all.data?.raw[season]?.raw) ?? {};
  const weeks = Object.keys(raw).map(Number).filter((w) => raw[w]?.some((m) => (m.starters ?? []).length)).sort((a, b) => a - b);
  const wk = isCur ? Math.min(curWeek, weeks[weeks.length - 1] ?? curWeek) : weeks[weeks.length - 1] ?? 0;
  const lineFor = useWeekLines(sd, wk, isCur, curWeek, players.data);
  if (!sd || (!isCur && !all.data)) return <Skeleton rows={3} h={50} />;
  if (!weeks.length || !wk) return <Empty>No lineups from Sleeper for {season} yet.</Empty>;
  const m = raw[wk]?.find((x) => x.roster_id === t.rosterId);
  if (!m) return <Empty>No Week {wk} lineup for this team.</Empty>;
  if (!lineFor || lineFor.loading || (players.loading && !players.data)) return <Skeleton rows={3} h={50} />;
  const E = exposure((m.starters ?? []).filter((p) => p && p !== '0').map((p) => lineFor.mk(m, p)));
  const live = E.teams.some((x) => x.players.some((p) => !p.actual));
  if (!E.teams.length) return <Empty>No starters in Week {wk}.</Empty>;
  const topT = E.teams[0];
  return (
    <>
      <p className="small">Week {wk}{isCur && wk >= curWeek ? ' (this week)' : ''}: <b>{pct(topT.share)}</b> of the starters’ {live ? 'points (projected where games haven’t started)' : 'points'} {live ? 'ride' : 'rode'} on {topT.nfl || 'one team'}{E.teams[1] ? `, ${pct(E.teams[1].share)} on ${E.teams[1].nfl}` : ''}.</p>
      <h3 className="ta-h">Starting lineup by NFL team</h3>
      <HBars label="Share of starters' points by NFL team" rows={E.teams.slice(0, 8).map((x) => ({ key: x.nfl, label: x.nfl || '—', v: x.share, text: pct(x.share), note: x.players.map((p) => playerName(players.data, p.pid).split(' ').slice(-1)[0]).join(', ') }))} />
      <More full={`/explore/analytics?tab=exposure&season=${season}&expo-week=${wk}&team=${t.rosterId}`} league={`/explore/analytics?tab=exposure&season=${season}&expo-week=${wk}&expo-tab=league`} />
    </>
  );
}

// ---------------- one player away ----------------
export function TeamOnePlayer({ season, t }: P) {
  const all = useAll(); const players = usePlayers(); const D = useStints(); const PR = usePickRows();
  const sd = all.data?.seasons.find((s) => s.season === season && all.data!.games.some((g) => g.season === season && g.final && g.type === 'regular'));
  const games = useMemo(() => (all.data ? all.data.games.filter((g) => g.season === season) : []), [all.data, season]);
  const weeks = useMemo(() => finalWeeks(games, season, false), [games, season]);
  const { S, proj, ctxFor } = useOnePlayerCtx(sd, all.data?.raw[season]?.raw, games, weeks, 'reasonable', players.data, !!sd);
  const list = useMemo(() => (ctxFor && sd && all.data ? [...candidates(ctxFor(t.rosterId), sd, POOL.any, D, PR.rows, all.data.games, 'reasonable')].sort(byImpact) : null), [ctxFor, sd, t.rosterId, D.stints, D.moves.data, PR.rows]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.data) return <Skeleton rows={3} h={50} />;
  if (!sd) return <Empty>No finished regular-season games in {season} yet.</Empty>;
  if (S.data && !S.data.stats.size) return <Empty>Sleeper’s weekly stats didn’t load, so alternatives can’t be scored right now.</Empty>;
  if (!list) return <Skeleton rows={3} h={50} />;
  const noProj = proj.data?.every((x) => !x?.length);
  const top = list.slice(0, 5);
  const posOf = (pid: string) => players.data?.[pid]?.position ?? (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : '');
  return (
    <>
      {noProj && <p className="notice small">No Sleeper projections for these weeks, so “reasonable” decisions can’t be judged here. The full page can switch to perfect hindsight.</p>}
      {!top.length ? <Empty>No single player would have changed a result for {first(t)} in {season}.</Empty> : <>
        <p className="small">The single biggest swing is <Link to={`/explore/player/${top[0].alt}`}>{playerName(players.data, top[0].alt)}</Link> ({KIND[top[0].kind].toLowerCase()}, {top[0].when.replace(/ \(pickup\)$/, '')}): {top[0].title ?? top[0].playoff ?? (top[0].r.flips.length ? `${plural(top[0].r.flips.length, 'game')} flip` : `${margin(top[0].r.gained)} more points`)}{recOf(top[0].r.record) === recOf(top[0].r.newRecord) ? `, and the record stays ${recOf(top[0].r.record)}` : `, and ${recOf(top[0].r.record)} becomes ${recOf(top[0].r.newRecord)}`}.</p>
        <h3 className="ta-h">Points one different player would have added</h3>
        <HBars label="Points gained by each alternative player" rows={top.map((x, i) => ({ key: `${x.alt}${i}`, label: <Link to={`/explore/player/${x.alt}`}>{playerName(players.data, x.alt).split(' ').slice(-1)[0]}</Link>, v: Math.max(0, x.r.gained), text: margin(x.r.gained), note: `${posOf(x.alt)} · ${KIND[x.kind]} · ${x.title ?? x.playoff ?? (x.r.flips.length ? `${plural(x.r.flips.length, 'game')} flip` : 'no result changes')}` }))} />
      </>}
      <More full={`/explore/whatif-rosters?tab=one&season=${season}&team=${t.rosterId}`} league={`/explore/whatif-rosters?tab=one&opa-tab=league&season=${season}`}><span className="muted">Hypothetical: reasonable decisions (projections at kickoff), opponents’ scores as played.</span></More>
    </>
  );
}

const recOf = (r: [number, number, number]) => `${r[0]}–${r[1]}${r[2] ? `–${r[2]}` : ''}`;

// ---------------- roster origins ----------------
const ORDER: Origin[] = ['draft', 'trade', 'fa', 'other'];
const FROM: Record<Origin, string> = { draft: 'drafted players', trade: 'players acquired in trades', fa: 'waiver and free-agent pickups', other: 'startup and other players' };
export function TeamOrigins({ season, t }: P) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const idx = useMemo(() => (moves.data ? acquisitions(moves.data.events) : null), [moves.data]);
  const raw = all.data?.raw[season]?.raw;
  const sd = Object.keys(raw ?? {}).length ? all.data?.seasons.find((s) => s.season === season) : undefined;
  const d = useMemo(() => {
    if (!sd || !raw || !moves.data || !idx) return null;
    const weeksAll = Object.keys(raw).map(Number).sort((a, b) => a - b);
    const reg = (sd.league.settings.playoff_week_start || 15) - 1;
    const upTo = Math.min(reg, weeksAll[weeksAll.length - 1] ?? reg);
    const by = (rid: number) => pointSources(moves.data!.wr, idx, rid, season, (w) => w <= upTo);
    const mine = by(t.rosterId);
    const league = sd.teams.map((x) => by(x.rosterId)).filter((x) => x.total);
    const avg = Object.fromEntries(ORDER.map((o) => [o, league.length ? league.reduce((s, x) => s + x.by[o] / x.total, 0) / league.length : 0])) as Record<Origin, number>;
    return { mine, avg, upTo };
  }, [sd, raw, moves.data, idx, season, t.rosterId]);
  if (!all.data) return <Skeleton rows={3} h={50} />;
  if (!sd) return <Empty>No weekly rosters from Sleeper for {season}.</Empty>;
  if (moves.error && !moves.data) return <Empty>Move history from Sleeper didn’t load, so roster origins can’t be shown right now.</Empty>;
  if (!d) return <Skeleton rows={3} h={50} />;
  const { mine, avg, upTo } = d;
  if (!mine.total) return <Empty>No starter points for this team in {season}.</Empty>;
  const shown = ORDER.filter((o) => mine.by[o] > 0);
  const share = (o: Origin) => mine.by[o] / mine.total;
  const biggest = [...shown].sort((a, b) => mine.by[b] - mine.by[a])[0];
  return (
    <>
      <p className="small">{pct(share(biggest))} of the starting points came from {FROM[biggest]} (league average {pct(avg[biggest])}).</p>
      <div className="ro-bar" role="img" aria-label="Starter points by how each player was acquired">{shown.map((o) => <i key={o} className={`o-${o}`} style={{ flex: mine.by[o] }}>{share(o) >= 0.08 ? pct(share(o)) : ''}</i>)}</div>
      <div className="ta-orig">{shown.map((o) => { const topP = mine.players.filter((p) => p.origin === o).sort((a, b) => b.pts - a.pts)[0]; return (
        <div key={o}><span><i className={`sw o-${o}`} />{ORIGIN_LABEL[o]}</span><b>{whole(mine.by[o])}</b><small>{pct(share(o))} · league {pct(avg[o])}{topP ? ` · top: ${playerName(players.data, topP.pid).split(' ').slice(-1)[0]}` : ''}</small></div>); })}</div>
      <More full={`/explore/movement?tab=origins&season=${season}&team=${t.rosterId}`}><span className="muted">Starter points, weeks 1–{upTo}, by how each player joined this roster.</span></More>
    </>
  );
}

// ---------------- waiver returns ----------------
export function TeamWaivers({ season, t }: P) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const raw = all.data?.raw[season]?.raw;
  const sd = Object.keys(raw ?? {}).length ? all.data?.seasons.find((s) => s.season === season) : undefined;
  const lastW = Math.max(0, ...Object.keys(raw ?? {}).map(Number));
  const claims = useMemo(() => seasonClaims(moves.data, season, lastW), [moves.data, season, lastW]);
  if (!all.data) return <Skeleton rows={3} h={50} />;
  if (!sd) return <Empty>No weekly rosters from Sleeper for {season}.</Empty>;
  if (!moves.data) return moves.error ? <Empty>Transactions from Sleeper didn’t load.</Empty> : <Skeleton rows={3} h={50} />;
  const pts = (c: Claim) => c.early.pts + c.rest.pts;
  const league = sd.teams.map((x) => { const xs = [...claims.waiver, ...claims.free].filter((c) => c.rid === x.rosterId); return { rid: x.rosterId, pts: xs.reduce((s, c) => s + pts(c), 0) }; }).sort((a, b) => b.pts - a.pts);
  const w = claims.waiver.filter((c) => c.rid === t.rosterId), f = claims.free.filter((c) => c.rid === t.rosterId);
  const mineAll = [...w, ...f].sort((a, b) => pts(b) - pts(a));
  const total = mineAll.reduce((s, c) => s + pts(c), 0);
  const rank = league.findIndex((x) => x.rid === t.rosterId) + 1;
  const lost = claims.failed.get(t.rosterId) ?? 0;
  if (!mineAll.length) return <><Empty>No waiver claims or free-agent adds by {first(t)} in {season}{lost ? ` (${plural(lost, 'claim')} lost to other teams)` : ''}.</Empty><More full={`/free-agents?tab=returns&season=${season}&team=${t.rosterId}`} league={`/free-agents?tab=returns&wr-tab=mgr&season=${season}`} /></>;
  const top = mineAll.filter((c) => pts(c) > 0).slice(0, 5);
  return (
    <>
      <div className="lk-cards"><div><span>Claims won</span><b>{w.length}</b></div><div><span>Free adds</span><b>{f.length}</b></div><div><span>Starter points</span><b>{whole(total)}</b></div></div>
      <p className="small">{ordinal(rank)} of {league.length} in points from pickups.{lost ? ` ${plural(lost, 'claim')} lost to other teams.` : ''}</p>
      {top.length > 0 && <>
        <h3 className="ta-h">Best pickups</h3>
        <HBars label="Starter points from each pickup" rows={top.map((c) => ({ key: `${c.pid}${c.e.id}`, label: <Link to={`/explore/player/${c.pid}`}>{playerName(players.data, c.pid).split(' ').slice(-1)[0]}</Link>, v: pts(c), text: whole(pts(c)), note: `${c.e.kind === 'waiver' ? 'Waiver claim' : 'Free agent'}, Week ${c.e.leg || 1} · ${plural(c.early.starts + c.rest.starts, 'start')}` }))} />
      </>}
      <More full={`/free-agents?tab=returns&season=${season}&team=${t.rosterId}`} league={`/free-agents?tab=returns&wr-tab=mgr&season=${season}`}><span className="muted">Starter points from the pickup week through the end of {season}.</span></More>
    </>
  );
}

export type { Pl };

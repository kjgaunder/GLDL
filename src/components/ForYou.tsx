// "This week for you" on Home: up to four things that matter to the signed-in manager right now, most urgent first:
// a lineup problem before kickoff, unfinished weekly picks, the result since the last visit, the Toilet Bowl
// punishment, a nemesis in this week's game, last week's close call or missed bench move, a long stash, new trades.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from '../pages/exploreData';
import { against, allStarts } from '../lib/nemeses';
import { buildStints } from '../lib/stints';
import { memoOn } from '../lib/memo';
import { optimalLineup } from '../lib/analytics';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam, type SeasonData, type SeasonGames } from '../lib/model';
import { margin, whole, plural, scoreLine } from '../lib/format';
import { useAuth } from '../lib/auth';
import { api, backendReady, type WeekPicks } from '../lib/backend';
import { isFixtureMode } from '../lib/fixtures';
import { lockLabel, weekGames } from '../lib/picks';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { kickoffs, type Kick } from '../lib/weather';
import { issueSentence, kickOf, lineupIssues } from '../lib/lineupCheck';
import { daysLeft, punishmentWatch } from '../lib/punishment';
import { usePunishmentStatuses } from '../lib/usePunishment';
import { HISTORY } from '../data/history';
import { standings, weekStarted } from '../lib/model';
import { ordinal } from '../lib/format';

// The visit before this one (read once per page load, then replaced by now): what's new since then.
const VISIT = 'gldl.lastVisit';
interface Visit { t: number; week: number; season: string }
let prevVisit: Visit | null | undefined;
function previousVisit(season: string, week: number): Visit | null {
  if (prevVisit === undefined) {
    try { prevVisit = JSON.parse(localStorage.getItem(VISIT) ?? 'null') as Visit | null; } catch { prevVisit = null; }
    try { localStorage.setItem(VISIT, JSON.stringify({ t: Date.now(), week, season })); } catch { /* storage blocked */ }
  }
  return prevVisit;
}
// kickoff times for a week, fetched once per page load
const kickCache = new Map<string, Promise<Kick[]>>();
const weekKicks = (season: string, week: number) => {
  const k = `${season}|${week}`;
  if (!kickCache.has(k)) kickCache.set(k, sleeper.schedule(season).then((r) => r.data ?? [], () => []).then((sch) => kickoffs(season, week, sch)).catch(() => [] as Kick[]));
  return kickCache.get(k)!;
};

interface Item { k: string; title: string; text: string; to: string }
export function ForYou({ cur, sg, week, me, bare }: { cur: SeasonData; sg: SeasonGames; week: number; me: string; /** inside Home's Your week box: no card of its own */ bare?: boolean }) {
  const all = useAll();
  const moves = useMoves(all.data);
  const players = usePlayers();
  const team = cur.teams.find((t) => t.people.includes(me));
  // this week's picks, for a reminder while they're open (owners only)
  const { member } = useAuth();
  const [pk, setPk] = useState<WeekPicks | null>(null);
  useEffect(() => {
    if (!member || !backendReady || isFixtureMode()) return;
    let alive = true;
    api.weekPicks(cur.season, week).then((x) => { if (alive) setPk(x); }, () => {});
    return () => { alive = false; };
  }, [member?.id, cur.season, week]); // eslint-disable-line react-hooks/exhaustive-deps
  const [visit] = useState(() => previousVisit(cur.season, week));
  const kicks = useAsync(() => weekKicks(cur.season, week), [cur.season, week]);
  const statuses = usePunishmentStatuses();
  const items = useMemo(() => {
    if (!team) return [];
    const out: Item[] = [];
    const ms0 = sg.raw[week] ?? []; const mine0 = ms0.find((m) => m.roster_id === team.rosterId);
    // 0) lineup check before kickoff: an empty spot, or a starter who is out, on bye or without a team
    if (players.data && mine0?.matchup_id != null && mine0.starters?.length) {
      const exact = (kicks.data ?? []).some((k) => k.source === 'espn');
      // without exact kickoff times, only check before the week's first points
      if (kicks.data && (exact || !weekStarted(ms0))) {
        const slots = (cur.league.roster_positions ?? []).filter((x) => !['BN', 'IR', 'TAXI'].includes(x));
        const issues = lineupIssues({ starters: mine0.starters, slots, players: players.data, kick: kickOf(kicks.data) });
        if (issues.length) out.push({ k: 'lineup', title: 'Lineup check', text: `${issueSentence(issues, (p) => playerName(players.data, p))} Fix it in Sleeper before kickoff.`, to: '/kickoff?tab=kickoff&kick-tab=subs' });
      }
    }
    // 0b) weekly picks still open and not all made
    if (pk?.lock_at && !pk.locked && Date.parse(pk.lock_at) > Date.now()) {
      const n = weekGames(sg.games, cur.season, week).length, mine = pk.picks.filter((p) => p.mine).length;
      if (n && mine < n) out.push({ k: 'picks', title: 'Weekly picks', text: mine ? `${mine} of ${n} picked. Week ${week} locks ${lockLabel(pk.lock_at)}.` : `Make your Week ${week} picks before kickoff, ${lockLabel(pk.lock_at)}.`, to: '/picks' });
    }
    // 0c) your result since the last visit, and where it leaves you
    let resultGame: string | null = null;
    if (visit && visit.season === cur.season && visit.week < week) {
      const g = sg.games.filter((x) => x.final && (x.a.key === team.key || x.b.key === team.key) && x.weeks[x.weeks.length - 1] >= visit.week && x.weeks[x.weeks.length - 1] < week).sort((a, b) => b.weeks[0] - a.weeks[0])[0];
      if (g) {
        resultGame = g.id;
        const meS = g.a.key === team.key ? g.a : g.b, op = meS === g.a ? g.b : g.a; const sl = scoreLine(meS.points, op.points); const w = g.weeks[0];
        const verb = meS.points > op.points ? 'won' : meS.points < op.points ? 'lost' : 'tied';
        let tail = '';
        if (g.type === 'regular') {
          const reg = sg.games.filter((x) => x.type === 'regular');
          const rank = (upTo: number) => standings(cur.teams, reg.filter((x) => x.final && x.weeks[0] <= upTo)).overall.findIndex((r) => r.team.key === team.key) + 1;
          const now = rank(w), before = w > 1 ? rank(w - 1) : 0;
          tail = now ? ` You’re ${ordinal(now)}${before && before !== now ? `, ${before > now ? 'up' : 'down'} from ${ordinal(before)}` : ''}.` : '';
        } else if (g.label) tail = ` (${g.label}).`;
        out.push({ k: 'result', title: `Week ${w} final`, text: `You ${verb} against ${shortTeam(op.people)}, ${sl.a}–${sl.b}.${tail}`, to: `/scores?week=${w}` });
      }
    }
    // 0d) the Toilet Bowl punishment: at risk, or owed
    const pw = punishmentWatch(cur.season, sg.games, HISTORY.find((h) => h.season === cur.season), statuses);
    if (pw) {
      const task = pw.task ? pw.task.charAt(0).toLowerCase() + pw.task.slice(1) : 'the punishment the league picked';
      const risk = pw.atRisk.find((x) => x.people.includes(me as never));
      if (risk) out.push({ k: 'pun', title: risk.stage === 'final' ? 'Toilet Bowl Final' : 'Toilet Bowl', text: risk.stage === 'final' ? `Lose this one and you ${task} by ${pw.dueLabel}.` : `Lose this week and you’re in the Toilet Bowl Final, one loss from having to ${task}.`, to: '/league?tab=bracket' });
      else if (pw.loser?.includes(me as never) && !pw.status?.done) { const d = daysLeft(pw); out.push({ k: 'pun', title: 'Punishment due', text: `You owe the ${pw.season} punishment: ${task}, by ${pw.dueLabel}${d >= 0 ? ` (${d} day${d === 1 ? '' : 's'} left)` : ''}.`, to: '/hall' }); }
    }
    const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players.data, p));
    // 1) a nemesis in this week's game
    const ms = sg.raw[week] ?? []; const mine = ms.find((m) => m.roster_id === team.rosterId);
    const opp = mine?.matchup_id != null ? ms.find((m) => m.matchup_id === mine.matchup_id && m.roster_id !== team.rosterId) : undefined;
    if (all.data && opp?.starters?.length) {
      const starts = memoOn([all.data], 'starts', () => allStarts(all.data!.games.filter((g) => g.season < cur.season || g.weeks[0] < week), all.data!.raw));
      const n = against(starts, me).filter((x) => opp.starters!.includes(x.pid) && x.games >= 2 && x.diff != null && x.diff >= 3).sort((a, b) => b.diff! - a.diff!)[0];
      if (n) out.push({ k: 'nem', title: 'Nemesis this week', text: `${playerName(players.data, n.pid)} averages ${whole(n.ppg)} against you (${whole(n.otherPpg!)} against everyone else).`, to: `/explore/heartbreak?tab=nem-against&who=${me}&nem-type=all` });
    }
    // 2) last week: a close one, or a bench move that would have won
    const lw = sg.games.filter((g) => g.final && g.weeks[g.weeks.length - 1] < week && (g.a.key === team.key || g.b.key === team.key)).sort((a, b) => b.weeks[0] - a.weeks[0])[0];
    if (lw) {
      const meS = lw.a.key === team.key ? lw.a : lw.b, op = meS === lw.a ? lw.b : lw.a; const d = meS.points - op.points;
      const m = sg.raw[lw.weeks[0]]?.find((x) => x.roster_id === team.rosterId);
      const best = m?.players?.length && lw.weeks.length === 1 ? optimalLineup(m.players.map((id) => ({ id, positions: posOf(id), points: m.players_points?.[id] ?? 0 })), cur.league.roster_positions ?? []).total : null;
      if (d < 0 && best != null && best > op.points) out.push({ k: 'bench', title: 'Left on the bench', text: (() => { const sl = scoreLine(best, op.points); return `Your best lineup in Week ${lw.weeks[0]} scored ${sl.a}, enough to beat ${shortTeam(op.people)}’s ${sl.b}.`; })(), to: `/explore/whatif-rosters?tab=one&mode=hindsight&team=${team.rosterId}` });
      else if (Math.abs(d) < 5 && d !== 0 && lw.id !== resultGame) out.push({ k: 'close', title: d < 0 ? 'Heartbreaker' : 'Close call', text: `Week ${lw.weeks[0]}: ${d < 0 ? 'lost' : 'won'} by ${margin(Math.abs(d))} against ${shortTeam(op.people)}.`, to: d < 0 ? `/explore/heartbreak?tab=hb-franchise&hb-p=${me}` : `/explore/villains?tab=profile&p=${me}` });
    }
    // 3) a long stash on the bench
    if (moves.data) {
      const st = memoOn([moves.data], 'stints', () => buildStints(moves.data!.wr, moves.data!.events));
      const s = st.filter((x) => x.current && x.roster === team.rosterId && !x.firstStart && x.weeks >= 6 && x.acq && x.acq.kind !== 'import').sort((a, b) => b.weeks - a.weeks)[0];
      if (s) out.push({ k: 'stash', title: 'Still waiting', text: `${playerName(players.data, s.pid)} has sat on your bench ${plural(s.weeks, 'week')} without a start.`, to: `/explore/movement?tab=stash&who=${me}` });
      // 4) trades around the league since the last visit
      if (visit) { const n = moves.data.events.filter((e) => e.kind === 'trade' && e.ts > visit.t).length; if (n) out.push({ k: 'trades', title: 'Around the league', text: `${plural(n, 'trade')} went through since your last visit.`, to: '/explore/trades' }); }
    }
    return out.slice(0, 4);
  }, [team, sg, week, all.data, moves.data, players.data, me, cur, pk, kicks.data, visit, statuses]);
  if (!items.length) return null;
  const list = items.map((x) => <Link key={x.k} to={x.to} className="fy-item"><b>{x.title}</b><span>{x.text}</span><em>›</em></Link>);
  if (bare) return <div className="fy fy-bare"><h3>This week for you</h3>{list}</div>;
  return (
    <section className="card fy">
      <h2>This week for you</h2>
      {list}
    </section>
  );
}

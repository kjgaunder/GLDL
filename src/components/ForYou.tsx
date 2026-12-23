// "Your team" on Home. First whatever needs doing (a lineup problem before kickoff, open weekly picks, a punishment),
// then short facts that always come in the same order: the title, the last result, what's next, your players in the
// news, a nemesis across from you, trades, what you're close to, and your latest move. Each one opens its page.
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from '../pages/exploreData';
import { isNemesis } from '../lib/nemesis';
import { useNemeses } from '../lib/gmData';
import { severity } from '../lib/newsImpact';
import type { TitleChance } from '../lib/titleChance';
import { buildStints } from '../lib/stints';
import { memoOn } from '../lib/memo';
import { optimalLineup } from '../lib/analytics';
import { playerName, playerPositions } from '../lib/allData';
import { shortPerson, shortTeam, teamPeopleLabel, type SeasonData, type SeasonGames } from '../lib/model';
import { margin, plural, scoreLine, scorePair, rate } from '../lib/format';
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
import { standingsAt, weekStarted } from '../lib/model';
import { ordinal } from '../lib/format';
import { useNews } from '../lib/news';
import { milestones } from '../lib/milestones';
import { upNext } from '../lib/upNext';
import { allTime, seasonRows } from '../lib/history';
import { isManagerMove, isPick, parsePick, pickName } from '../lib/moves';
import { fmtDate } from '../lib/time';
import { cap } from '../lib/pronoun';
import { TeamBadge, teamColor } from './kit';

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

const YourTrade = lazy(() => import('./YourTrade'));
interface Item { k: string; title: string; text: string; to: string }
interface Fact { k: string; label: string; lines: { big?: string; text: string; to: string; cls?: string }[] }
const lower = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);

export function ForYou({ cur, sg, week, me, title }: { cur: SeasonData; sg: SeasonGames; /** 0 in the offseason */ week: number; me: string; /** the viewer's chance at the title, once it can be worked out */ title?: TitleChance | null }) {
  const all = useAll(), moves = useMoves(all.data), players = usePlayers(), news = useNews(72).items;
  const team = cur.teams.find((t) => t.people.includes(me));
  // this week's picks, for a reminder while they're open (owners only)
  const { member } = useAuth();
  const [pk, setPk] = useState<WeekPicks | null>(null);
  useEffect(() => {
    if (!member || !week || !backendReady || isFixtureMode()) return;
    let alive = true;
    api.weekPicks(cur.season, week).then((x) => { if (alive) setPk(x); }, () => {});
    return () => { alive = false; };
  }, [member?.id, cur.season, week]); // eslint-disable-line react-hooks/exhaustive-deps
  const [visit] = useState(() => previousVisit(cur.season, week));
  const kicks = useAsync(() => (week ? weekKicks(cur.season, week) : Promise.resolve([] as Kick[])), [cur.season, week]);
  const statuses = usePunishmentStatuses(), nem = useNemeses();
  const { needs, facts } = useMemo(() => {
    const needs: Item[] = [], facts: Fact[] = []; if (!team) return { needs, facts };
    const rid = team.rosterId, P = players.data, nm = (r: number) => shortTeam(cur.teams.find((t) => t.rosterId === r)!.people), fact = (k: string, label: string, text: string, to: string, big?: string) => facts.push({ k, label, lines: [{ big, text, to }] });
    const ms0 = sg.raw[week] ?? [], mine0 = ms0.find((m) => m.roster_id === rid);
    // ---------- what needs doing ----------
    // an empty spot, or a starter who is out, on bye or without a team; only with exact kickoffs, or before the week's first points
    if (P && mine0?.matchup_id != null && mine0.starters?.length && kicks.data && (kicks.data.some((k) => k.source === 'espn') || !weekStarted(ms0))) {
      const slots = (cur.league.roster_positions ?? []).filter((x) => !['BN', 'IR', 'TAXI'].includes(x)), issues = lineupIssues({ starters: mine0.starters, slots, players: P, kick: kickOf(kicks.data) });
      if (issues.length) needs.push({ k: 'lineup', title: 'Lineup check', text: `${issueSentence(issues, (p) => playerName(P, p))} Fix it in Sleeper before kickoff.`, to: '/kickoff?tab=kickoff&kick-tab=subs' });
    }
    if (pk?.lock_at && !pk.locked && Date.parse(pk.lock_at) > Date.now()) {
      const n = weekGames(sg.games, cur.season, week).length, mine = pk.picks.filter((p) => p.mine).length;
      if (n && mine < n) needs.push({ k: 'picks', title: 'Weekly picks', text: mine ? `${mine} of ${n} picked. Week ${week} locks ${lockLabel(pk.lock_at)}.` : `Make your Week ${week} picks before kickoff, ${lockLabel(pk.lock_at)}.`, to: '/picks' });
    }
    const pw = punishmentWatch(cur.season, sg.games, HISTORY.find((h) => h.season === cur.season), statuses);
    if (pw) {
      const task = pw.task ? lower(pw.task) : 'the punishment the league picked', risk = pw.atRisk.find((x) => x.people.includes(me as never));
      if (risk) needs.push({ k: 'pun', title: risk.stage === 'final' ? 'Toilet Bowl Final' : 'Toilet Bowl', text: risk.stage === 'final' ? `Lose this one and you ${task} by ${pw.dueLabel}.` : `Lose this week and you’re in the Toilet Bowl Final, one loss from having to ${task}.`, to: '/league?tab=bracket' });
      else if (pw.loser?.includes(me as never) && !pw.status?.done) { const d = daysLeft(pw); needs.push({ k: 'pun', title: 'Punishment due', text: `You owe the ${pw.season} punishment: ${task}, by ${pw.dueLabel}${d >= 0 ? ` (${plural(d, 'day')} left)` : ''}.`, to: '/hall' }); }
    }
    // ---------- the facts ----------
    if (title) fact('title', 'Title chance', cap(title.text) + '.', '/league?tab=picture', `${Math.round(title.pct * 100)}%`);
    // the last game: your result since the last visit, or a bench that would have won it
    const lw = sg.games.filter((g) => g.final && (!week || g.weeks[g.weeks.length - 1] < week) && (g.a.key === team.key || g.b.key === team.key)).sort((a, b) => b.weeks[0] - a.weeks[0])[0];
    if (lw) {
      const w = lw.weeks[0], us = lw.a.key === team.key ? lw.a : lw.b, op = us === lw.a ? lw.b : lw.a, d = us.points - op.points, sl = d && Math.abs(d) < 5 ? scoreLine(us.points, op.points).pair : scorePair(us.points, op.points), foe = shortTeam(op.people), m = sg.raw[w]?.find((x) => x.roster_id === rid);
      const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(P, p)), best = m?.players?.length && lw.weeks.length === 1 ? optimalLineup(m.players.map((id) => ({ id, positions: posOf(id), points: m.players_points?.[id] ?? 0 })), cur.league.roster_positions ?? []).total : null;
      let text = `You ${d > 0 ? 'beat' : d < 0 ? 'lost to' : 'tied'} ${foe}, ${sl}`, to = `/scores?week=${w}`;
      if (lw.type === 'regular' && visit && visit.season === cur.season && visit.week < week) {
        const reg = sg.games.filter((x) => x.type === 'regular'), rank = (upTo: number) => standingsAt(cur.teams, reg.filter((x) => x.final && x.weeks[0] <= upTo)).overall.findIndex((r) => r.team.key === team.key) + 1, now = rank(w), before = w > 1 ? rank(w - 1) : 0;
        text += now ? `. You’re ${ordinal(now)}${before && before !== now ? `, ${before > now ? 'up' : 'down'} from ${ordinal(before)}` : ''}.` : '.';
      } else if (d < 0 && best != null && best > op.points) { text += `. In hindsight your best lineup scored ${scoreLine(best, op.points).a}, enough to win.`; to = `/explore/whatif-rosters?tab=one&mode=hindsight&team=${rid}`; }
      else text += Math.abs(d) < 5 && d ? `, decided by ${margin(Math.abs(d))}.` : '.';
      if (week) fact('result', `Week ${w}`, text, to);
    }
    // your players: starters with an injury tag first, then the newest reports about anyone on the roster
    if (P) {
      const lineup = (r: number | undefined) => { for (const w of [week, week - 1]) { const s = sg.raw[w]?.find((m) => m.roster_id === r)?.starters?.filter((p) => p && p !== '0'); if (s?.length) return s; } return []; };
      const own = new Set(cur.rosters.find((r) => r.roster_id === rid)?.players ?? []), SEV: Record<string, number> = { out: 0, doubtful: 1, questionable: 2 }, tag = (p: string) => { const x = P[p]; return `${x?.injury_status === 'IR' ? 'IR' : (x?.injury_status ?? '').toLowerCase()}${x?.injury_body_part ? ` (${x.injury_body_part.toLowerCase()})` : ''}`; };
      const hurt = lineup(rid).filter((p) => severity(P[p]) in SEV).sort((x, y) => SEV[severity(P[x])] - SEV[severity(P[y])]), fresh = news.filter((n) => n.pid && own.has(n.pid) && n.kind === 'injury' && !hurt.includes(n.pid)).map((n) => n.pid!), l = [...hurt, ...fresh].slice(0, 3).map((p) => ({ text: `${playerName(P, p)}, ${tag(p)}${hurt.includes(p) ? '' : ', on your bench'}`, to: `/explore/player/${p}`, cls: severity(P[p]) === 'out' ? 'bad' : undefined }));
      const say = news.find((n) => n.pid && own.has(n.pid) && n.kind === 'headline'); if (say && l.length < 3) l.push({ text: say.text, to: `/explore/player/${say.pid}`, cls: undefined });
      if (l.length) facts.push({ k: 'players', label: 'Your players', lines: l });
      // a nemesis in the other lineup this week
      const set = sg.games.find((g) => week > 0 && g.weeks.includes(week) && g.state !== 'tbd' && (g.a.rosterId === rid || g.b.rosterId === rid)), foeId = mine0?.matchup_id != null ? ms0.find((m) => m.matchup_id === mine0.matchup_id && m.roster_id !== rid)?.roster_id : set ? (set.a.rosterId === rid ? set.b : set.a).rosterId : undefined;
      const N = nem.data?.teams.find((t) => t.m === team.people.join('+')), foe = lineup(foeId), n = N?.list.find((x) => isNemesis(x) && foe.includes(x.pid));
      if (n && foeId != null) fact('nem', 'Nemesis', `${playerName(P, n.pid)} is in ${nm(foeId)}’s lineup. He averages ${rate(n.avg)} against you in ${plural(n.n, 'meeting')}${n.outs ? `, ${plural(n.outs, 'playoff exit')} included` : ''}.`, `/explore/heartbreak?tab=nem-against&who=${me}`);
    }
    const next = upNext(cur, sg.games, week || 99, rid); if (next) fact('next', 'Up next', next.text, next.to);
    facts.push({ k: 'trade', label: 'Trades', lines: [] }); // filled in once the player values arrive
    if (all.data) {
      const line = allTime(seasonRows({ season: cur.season, teams: cur.teams, games: sg.games }), all.data.games), post = sg.games.find((g) => week > 0 && g.weeks.includes(week) && g.type === 'playoff' && !g.final && (g.a.rosterId === rid || g.b.rosterId === rid)), lab = post?.label ?? '', toWin = /^Championship/.test(lab) ? 1 : /^Semifinal/.test(lab) ? 2 : /^Wild Card/.test(lab) ? 3 : null;
      const left = sg.games.filter((g) => g.type === 'regular' && !g.final && (g.a.rosterId === rid || g.b.rosterId === rid)).length, gp = team.wins + team.losses + team.ties, M = milestones({ me, season: cur.season, lines: line, champs: HISTORY.flatMap((h) => h.champions.map((c) => ({ season: h.season, people: c.people }))), winsToTitle: toWin, regularLeft: left, ppg: gp ? team.pf / gp : 0, name: (p) => shortPerson(p as never) })[0];
      if (M) fact('mile', 'Milestone', M.text, M.to);
    }
    if (moves.data) {
      // the latest trade, or everything added and dropped the same day
      const ev = moves.data.events.filter((e) => e.season === cur.season && isManagerMove(e) && e.ts > 1e11 && e.legs.some((l) => l.from === rid || l.to === rid)), last = ev.at(-1), label = (x: string) => { if (!isPick(x)) return playerName(P, x.slice(7)); const o = cur.teams.find((t) => t.rosterId === parsePick(x).orig); return pickName(x, o && o.rosterId !== rid ? shortTeam(o.people) : undefined); }, and = (l: string[]) => (l.length < 2 ? l[0] ?? '' : l.length > 3 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more` : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
      if (last && P) {
        const same = last.kind === 'trade' ? [last] : ev.filter((e) => e.kind !== 'trade' && last.ts - e.ts < 432e5), legs = same.flatMap((e) => e.legs), got = [...new Set(legs.filter((l) => l.to === rid).map((l) => label(l.asset)))], gone = [...new Set(legs.filter((l) => l.from === rid).map((l) => label(l.asset)))], other = [...new Set(last.legs.flatMap((l) => [l.from, l.to]).filter((r): r is number => r != null && r !== rid))];
        const what = last.kind === 'trade' ? `Traded ${and(gone)} to ${and(other.map(nm))} for ${and(got)}` : [got.length ? `Added ${and(got)}` : '', gone.length ? `${got.length ? 'dropped' : 'Dropped'} ${and(gone)}` : ''].filter(Boolean).join(', ');
        if (what) fact('move', 'Latest move', `${what}, ${fmtDate(new Date(last.ts), { month: 'short', day: 'numeric' })}.`, last.kind === 'trade' ? `/explore/trade/${last.id}` : `/explore/trades?tab=moves&owner=${me}`);
      }
      if (visit) { const n = moves.data.events.filter((e) => e.kind === 'trade' && e.ts > visit.t).length; if (n) fact('trades', 'New trades', `${plural(n, 'trade')} went through since your last visit.`, '/explore/trades'); }
      // a long stash, only when there's little else to say
      const s = facts.length < 5 ? memoOn([moves.data], 'stints', () => buildStints(moves.data!.wr, moves.data!.events)).filter((x) => x.current && x.roster === rid && !x.firstStart && x.weeks >= 6 && x.acq && x.acq.kind !== 'import').sort((a, b) => b.weeks - a.weeks)[0] : undefined;
      if (s) fact('stash', 'Still waiting', `${playerName(P, s.pid)} has sat on your bench ${plural(s.weeks, 'week')} without a start.`, `/explore/movement?tab=stash&who=${me}`);
    }
    return { needs, facts };
  }, [team, sg, week, moves.data, players.data, me, cur, pk, kicks.data, visit, statuses, title, nem.data, news, all.data]);
  if (!team) return null;
  return (
    <section className="yt" style={{ ['--tc' as string]: teamColor(team.people) }}>
      <header><TeamBadge people={team.people} /><h2>Your team<small>{team.teamName || teamPeopleLabel(team.people)}</small></h2><Link to={`/team/${cur.season}/${team.rosterId}`}>Open</Link></header>
      {needs.map((x) => <Link key={x.k} to={x.to} className="fy-item"><b>{x.title}</b><span>{x.text}</span></Link>)}
      <dl>{facts.map((f) => <div key={f.k} className={`yt-${f.k}`}><dt>{f.label}</dt><dd>{f.k === 'trade' ? <Suspense fallback={<span className="yt-wait">Checking the roster</span>}><YourTrade t={team} /></Suspense> : f.lines.map((l) => <Link key={l.text} to={l.to} className={l.cls}>{l.big && <b>{l.big}</b>}{l.text}</Link>)}</dd></div>)}</dl>
    </section>
  );
}

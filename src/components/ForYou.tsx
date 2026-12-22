// "This week for you" on Home: up to three things from the stats pages that matter to the signed-in manager
// right now (a nemesis in this week's game, last week's close call, a missed bench move, a long stash).
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from '../pages/exploreData';
import { against, allStarts } from '../lib/nemeses';
import { buildStints } from '../lib/stints';
import { memoOn } from '../lib/memo';
import { optimalLineup } from '../lib/analytics';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam, type SeasonData, type SeasonGames } from '../lib/model';
import { margin, whole, plural } from '../lib/format';

interface Item { k: string; title: string; text: string; to: string }
export function ForYou({ cur, sg, week, me }: { cur: SeasonData; sg: SeasonGames; week: number; me: string }) {
  const all = useAll();
  const moves = useMoves(all.data);
  const players = usePlayers();
  const team = cur.teams.find((t) => t.people.includes(me));
  const items = useMemo(() => {
    if (!team) return [];
    const out: Item[] = [];
    const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players.data, p));
    // 1) a nemesis in this week's game
    const ms = sg.raw[week] ?? []; const mine = ms.find((m) => m.roster_id === team.rosterId);
    const opp = mine?.matchup_id != null ? ms.find((m) => m.matchup_id === mine.matchup_id && m.roster_id !== team.rosterId) : undefined;
    if (all.data && opp?.starters?.length) {
      const starts = memoOn([all.data], 'starts', () => allStarts(all.data!.games.filter((g) => g.season < cur.season || g.weeks[0] < week), all.data!.raw));
      const n = against(starts, me).filter((x) => opp.starters!.includes(x.pid) && x.games >= 2 && x.diff != null && x.diff >= 3).sort((a, b) => b.diff! - a.diff!)[0];
      if (n) out.push({ k: 'nem', title: 'Nemesis this week', text: `${playerName(players.data, n.pid)} averages ${whole(n.ppg)} against you (${whole(n.otherPpg!)} against everyone else).`, to: `/explore/nemeses?who=${me}&type=all` });
    }
    // 2) last week: a close one, or a bench move that would have won
    const lw = sg.games.filter((g) => g.final && g.weeks[g.weeks.length - 1] < week && (g.a.key === team.key || g.b.key === team.key)).sort((a, b) => b.weeks[0] - a.weeks[0])[0];
    if (lw) {
      const meS = lw.a.key === team.key ? lw.a : lw.b, op = meS === lw.a ? lw.b : lw.a; const d = meS.points - op.points;
      const m = sg.raw[lw.weeks[0]]?.find((x) => x.roster_id === team.rosterId);
      const best = m?.players?.length && lw.weeks.length === 1 ? optimalLineup(m.players.map((id) => ({ id, positions: posOf(id), points: m.players_points?.[id] ?? 0 })), cur.league.roster_positions ?? []).total : null;
      if (d < 0 && best != null && best > op.points) out.push({ k: 'bench', title: 'Left on the bench', text: `Your best lineup in Week ${lw.weeks[0]} scored ${whole(best)}, enough to beat ${shortTeam(op.people)}.`, to: `/explore/one-player?mode=hindsight&team=${team.rosterId}` });
      else if (Math.abs(d) < 5 && d !== 0) out.push({ k: 'close', title: d < 0 ? 'Heartbreaker' : 'Close call', text: `Week ${lw.weeks[0]}: ${d < 0 ? 'lost' : 'won'} by ${margin(Math.abs(d))} against ${shortTeam(op.people)}.`, to: d < 0 ? `/explore/heartbreak?tab=franchise&p=${me}` : `/explore/villains?tab=profile&p=${me}` });
    }
    // 3) a long stash on the bench
    if (moves.data) {
      const st = memoOn([moves.data], 'stints', () => buildStints(moves.data!.wr, moves.data!.events));
      const s = st.filter((x) => x.current && x.roster === team.rosterId && !x.firstStart && x.weeks >= 6 && x.acq && x.acq.kind !== 'import').sort((a, b) => b.weeks - a.weeks)[0];
      if (s) out.push({ k: 'stash', title: 'Still waiting', text: `${playerName(players.data, s.pid)} has sat on your bench ${plural(s.weeks, 'week')} without a start.`, to: `/explore/stash?who=${me}` });
    }
    return out.slice(0, 3);
  }, [team, sg, week, all.data, moves.data, players.data, me, cur]);
  if (!items.length) return null;
  return (
    <section className="card fy">
      <h2>This week for you</h2>
      {items.map((x) => <Link key={x.k} to={x.to} className="fy-item"><b>{x.title}</b><span>{x.text}</span><em>›</em></Link>)}
    </section>
  );
}

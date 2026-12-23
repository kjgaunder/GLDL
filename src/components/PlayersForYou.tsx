// The player pages through your team's eyes: a tag on anyone who's yours or in the other lineup this week, and on the
// Players page, who would help you: trade targets that are realistic and free agents who'd crack your lineup.
import { rate } from '../lib/format';
import { useDeferredValue, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useMyTeam } from '../lib/myTeam';
import { useBrain, useTradesOpen } from '../pages/brainData';
import { STRATEGY, bestWith, findDeals, strategyFor, worth } from '../lib/tradeBrain';
import { finderHref } from '../lib/tradeLinks';
import { shortTeam } from '../lib/model';
import { usePlayers } from '../pages/exploreData';
import { playerName } from '../lib/allData';
import { severity } from '../lib/newsImpact';

export type Mark = { kind: 'yours' | 'facing'; text: string } | null;
/** 'yours', or the name of this week's opponent when he's in that lineup. */
export function useMarks(): (pid: string) => Mark {
  const { team } = useMyTeam(), { current, games, week } = useLeague(), cur = current.data, sg = games.data;
  return useMemo((): ((pid: string) => Mark) => {
    if (!team || !cur) return () => null; const ros = (rid: number) => { const r = cur.rosters.find((x) => x.roster_id === rid); return new Set([...(r?.players ?? []), ...(r?.reserve ?? []), ...(r?.taxi ?? [])]); }, mine = ros(team.rosterId), ms = sg?.raw[week] ?? [], m = ms.find((x) => x.roster_id === team.rosterId), g = sg?.games.find((x) => x.weeks.includes(week) && x.state !== 'tbd' && (x.a.rosterId === team.rosterId || x.b.rosterId === team.rosterId));
    const foe = m?.matchup_id != null ? ms.find((x) => x.matchup_id === m.matchup_id && x.roster_id !== team.rosterId)?.roster_id : g && !g.final ? (g.a.rosterId === team.rosterId ? g.b : g.a).rosterId : undefined, F = foe != null ? cur.teams.find((t) => t.rosterId === foe) : undefined, set = new Set((ms.find((x) => x.roster_id === foe)?.starters ?? []).filter((p) => p && p !== '0')), theirs = foe != null ? (set.size ? set : ros(foe)) : new Set<string>();
    return (pid) => (mine.has(pid) ? { kind: 'yours', text: 'Yours' } : theirs.has(pid) && F ? { kind: 'facing', text: `Facing you, ${shortTeam(F.people)}` } : null);
  }, [team, cur, sg, week]);
}
export function MineTag({ m }: { m: Mark }) { return m ? <span className={`mk ${m.kind}`}>{m.text}</span> : null; }

export function PlayersForYou() {
  const { team } = useMyTeam(), B = useBrain(), open = useTradesOpen(), late = useDeferredValue(B.L), P = usePlayers().data, V = B.F.A.vals;
  const x = useMemo(() => {
    const T = team && late?.teams.get(team.rosterId); if (!late || !T || !V) return null; const S = STRATEGY[strategyFor(T.dir)], f = findDeals(late, T.rid, { aim: S.aim, pos: T.needs.length ? T.needs.slice(0, 2) : undefined, starters: S.aim === 'build' }, B.name, 60), deals = f.deals.filter((e) => worth(e, S.aim)).slice(0, 3);
    const owned = new Set([...late.teams.values()].flatMap((t) => t.list.map((a) => a.id))), free = [...V.values()].filter((v) => !owned.has(`player:${v.pid}`) && v.team && v.ppg > 5 && severity(P?.[v.pid]) !== 'out').sort((a, b) => b.ppg - a.ppg).slice(0, 40).map((v) => ({ v, adds: bestWith(T, { id: `player:${v.pid}`, label: '', value: v.value, kind: 'player', pos: v.pos, ppg: v.ppg, win: v.win }, late.slots) - T.best.total })).filter((y) => y.adds >= 0.3).sort((a, b) => b.adds - a.adds).slice(0, 3);
    return { deals, free, T };
  }, [late, team, V, P]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!x) return null; const none = !x.deals.length && !x.free.length;
  if (none) return <section><div className="sechead"><h2>Who’d help you</h2></div><p className="calm">Nobody, right now. No free agent or fair trade clearly improves your best lineup. <Link to={finderHref({ mode: 'need' })}>Look anyway</Link></p></section>;
  return (
    <section>
      <div className="sechead"><h2>Who’d help you</h2></div>
      <div className="adv">{x.deals.map((e) => { const a = e.deal.get[0]; return <Link key={a.id} to={finderHref({ mode: 'player', want: a.id })}><span className={`pos ${a.pos ?? 'pick'}`}>{a.pos}</span><span><b>{a.label}</b><small>{B.name(e.deal.them)}’s. A deal around {e.deal.give[0].label} is {e.feas.level === 3 ? 'realistic' : 'worth asking about'}.</small></span><em className="do keep">{e.myPpg >= 0.3 ? `+${e.myPpg.toFixed(1)}` : 'Trade'}</em></Link>; })}
        {x.free.map((f) => <Link key={f.v.pid} to={`/explore/player/${f.v.pid}`}><span className={`pos ${f.v.pos}`}>{f.v.pos}</span><span><b>{playerName(P, f.v.pid)}</b><small>Free agent, {rate(f.v.ppg)} a game</small></span><em className="do package">+{f.adds.toFixed(1)}</em></Link>)}</div>
      <p className="small muted">Points a game each would add to your best lineup.{x.deals.length > 0 && !open ? ' Trades reopen after the Championship.' : ''}</p>
    </section>
  );
}

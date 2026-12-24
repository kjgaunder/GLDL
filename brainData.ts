// Feeds the trade engine (lib/tradeBrain) with what the site already knows: rosters, picks and values from the calculator,
// ages and injuries from Sleeper, how values have moved lately, how players age, and who trades with whom.
import { useMemo } from 'react';
import { useFinder } from './TradeFinder';
import { packageValue } from './TradeLab';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useLeague } from '../lib/context';
import { mKey, mShort, useAging, useValueHistory } from '../lib/gmData';
import { isPick, parsePick } from '../lib/moves';
import { readLeague, type Lg, type TA, type Tend } from '../lib/tradeBrain';
import { useTradeBlocks } from '../lib/useTradeBlocks';
import { teamIdFor } from '../lib/backend';

export const TRADES_CLOSED = 'Trades are closed from the end of Week 14 until the Championship is over. Ideas here are for when they reopen.';
/** Trades stop at the end of NFL Week 14 and start again once the season is over (rulebook E). */
export function useTradesOpen() { const { phase, week, games, current } = useLeague(); const g = games.data?.games ?? [], over = g.some((x) => x.type === 'playoff' && x.final && /championship/i.test(x.label ?? '') && !/semi/i.test(x.label ?? '')); return !((phase === 'playoffs' || (phase === 'regular' && week >= 15)) && !over && current.data?.league.status !== 'complete'); }

export function useBrain(): { L: Lg | null; loading: boolean; name: (rid: number) => string; full: (rid: number) => string; F: ReturnType<typeof useFinder> } {
  const F = useFinder(), { A, teams, slots } = F, cur = A.cur, aging = useAging(), hist = useValueHistory(), all = useAll(), moves = useMoves(all.data), players = usePlayers(), open = useTradesOpen(), blocks = useTradeBlocks().rows;
  // players an owner has marked not for trade, still on that owner's roster
  const locked = useMemo(() => { const s = new Set<string>(); for (const t of cur?.teams ?? []) { const b = blocks.find((r) => r.team_id === teamIdFor(t.people)), on = new Set((teams.get(t.rosterId) ?? []).map((a) => a.id)); for (const pid of b?.keeping ?? []) if (on.has(`player:${pid}`)) s.add(`player:${pid}`); } return s; }, [cur, blocks, teams]);
  const tend = useMemo(() => {
    const m = new Map<number, Tend>(); if (!cur || !all.data) return m;
    const key = new Map(all.data.seasons.flatMap((s) => s.teams.map((t) => [`${s.season}|${t.rosterId}`, mKey(t.people)] as const))), rid = new Map(cur.teams.map((t) => [mKey(t.people), t.rosterId])), of = (s: string, r: number | null) => (r == null ? undefined : rid.get(key.get(`${s}|${r}`) ?? ''));
    for (const t of cur.teams) m.set(t.rosterId, { trades: 0, seasons: all.data.seasons.filter((s) => s.teams.some((x) => mKey(x.people) === mKey(t.people))).length, firstsOut: 0, firstsIn: 0, with: new Map() });
    for (const e of moves.data?.events ?? []) { if (e.kind !== 'trade') continue; const rs = [...new Set(e.legs.flatMap((l) => [of(e.season, l.from), of(e.season, l.to)]))].filter((x): x is number => x != null); for (const r of rs) { const x = m.get(r)!; x.trades++; for (const o of rs) if (o !== r) x.with.set(o, (x.with.get(o) ?? 0) + 1); } for (const l of e.legs) if (isPick(l.asset) && parsePick(l.asset).round === 1) { const f = of(e.season, l.from), t = of(e.season, l.to); if (f != null) m.get(f)!.firstsOut++; if (t != null) m.get(t)!.firstsIn++; } }
    return m;
  }, [cur, all.data, moves.data]);
  const L = useMemo(() => {
    if (!cur || !A.vals || !teams.size) return null; const H = hist.data;
    const rich = new Map([...teams].map(([r, l]) => [r, l.map((a): TA => {
      if (a.kind === 'pick') return a; const pid = a.id.slice(7), v = A.vals!.get(pid), h = H?.p[pid], n = h?.length ?? 0, last = h?.[n - 1] ?? 0, past = h?.[Math.max(0, n - 4)] ?? 0, yr = h ? h.slice(-13, -1) : [], avg = yr.length ? yr.reduce((x, y) => x + y, 0) / yr.length : 0, inj = players.data?.[pid]?.injury_status;
      return { ...a, age: v?.age, dyn: v?.dyn ?? 0, trend: past >= 40 ? last / past - 1 : null, vsYear: avg >= 40 ? last / avg - 1 : null, hurt: inj === 'IR' || inj === 'Out' || inj === 'PUP' };
    })] as const));
    return readLeague(rich, { season: Number(cur.season), slots, size: (cur.league.roster_positions ?? []).filter((s) => s !== 'IR' && s !== 'TAXI').length || 27, aging: aging.data ?? null, tend, open, combine: packageValue, locked });
  }, [cur, A.vals, teams, slots, hist.data, aging.data, tend, open, players.data, locked]);
  const short = (r: number) => { const t = cur?.teams.find((x) => x.rosterId === r); return t ? mShort(mKey(t.people)) : `Team ${r}`; };
  return { L, loading: A.loading || hist.loading || aging.loading, name: short, full: short, F };
}

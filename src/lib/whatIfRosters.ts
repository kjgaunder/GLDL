// "What could have been" for one team: replayed draft picks, free-agent adds and trades.
// Everything here is hindsight. Points come only from Sleeper's weekly GLDL lineups (wr); a player's points
// are known only for weeks he sat on some GLDL roster, so a week we can't see counts as unknown, never zero.
// Values are today's estimates from the shared value model.
import type { MoveEvent, WeekRoster } from './moves';

export interface PlayerWeeks { total: number; weeks: number }

/** Points a player scored on any GLDL roster from a point in time to the end of that season (or all later seasons). */
export function pointsSince(wr: WeekRoster[], pid: string, season: string, week: number, sameSeasonOnly = false): PlayerWeeks {
  const seen = new Set<string>(); let total = 0;
  for (const w of wr) {
    if (!w.players.includes(pid)) continue;
    if (w.season < season || (w.season === season && w.week < week)) continue;
    if (sameSeasonOnly && w.season !== season) continue;
    const k = `${w.season}:${w.week}`; if (seen.has(k)) continue; seen.add(k);
    total += w.pp[pid] ?? 0;
  }
  return { total: Math.round(total * 100) / 100, weeks: seen.size };
}

export interface DraftAlt { event: MoveEvent; pid: string; mine: PlayerWeeks; mineValue: number | null; alt: { pid: string; pickNo: number; pts: PlayerWeeks; value: number | null } | null }

/**
 * For each pick a team made: the player taken later in the same draft (so he was still on the board) who has the
 * most value today. Players nobody drafted aren't considered: we can't prove who else was available.
 */
export function draftAlternatives(events: MoveEvent[], wr: WeekRoster[], isMine: (e: MoveEvent) => boolean, value: (pid: string) => number | null): DraftAlt[] {
  const drafts = events.filter((e) => e.kind === 'draft' && e.draft);
  // (compensation picks can be the better choice someone passed on, but nobody is judged on his own)
  return drafts.filter((e) => e.draft!.round > 0 && isMine(e)).map((e) => {
    const pid = e.legs[0].asset.slice(7);
    const later = drafts.filter((x) => x.season === e.season && x.draft!.pickNo > e.draft!.pickNo);
    let best: DraftAlt['alt'] = null;
    for (const x of later) {
      const p = x.legs[0].asset.slice(7), v = value(p);
      if (v == null) continue;
      if (!best || v > (best.value ?? -1)) best = { pid: p, pickNo: x.draft!.pickNo, pts: pointsSince(wr, p, x.season, 1), value: v };
    }
    const mv = value(pid);
    if (best && mv != null && (best.value ?? 0) <= mv) best = null; // you already took the best one left
    return { event: e, pid, mine: pointsSince(wr, pid, e.season, 1), mineValue: mv, alt: best };
  });
}

export interface FaAlt { event: MoveEvent; pid: string; mine: PlayerWeeks; alt: { pid: string; by: number; event: MoveEvent; pts: PlayerWeeks } | null }

/**
 * For each free-agent or waiver add: a player another GLDL team added from free agency within the next 14 days
 * (so he was free when you made your move) who scored more over the rest of that season.
 */
export function faAlternatives(events: MoveEvent[], wr: WeekRoster[], isMine: (e: MoveEvent) => boolean, windowMs = 14 * 86400000, pos?: (pid: string) => string): FaAlt[] {
  const adds = events.filter((e) => (e.kind === 'waiver' || e.kind === 'free_agent') && e.ts > 1e11);
  // Was he off every GLDL roster at the moment you moved? His last move before then decides it; with no move that
  // season, he was free unless he was already on a roster the week before.
  const freeAt = (pid: string, e: MoveEvent) => {
    const a = `player:${pid}`;
    const last = [...events].filter((x) => x.season === e.season && x.ts <= e.ts && x.legs.some((l) => l.asset === a)).sort((x, y) => y.ts - x.ts)[0];
    if (last) return last.legs.filter((l) => l.asset === a).every((l) => l.to == null);
    const prev = Math.max(0, (e.leg || 1) - 1);
    return !wr.some((w) => w.season === e.season && w.week === prev && w.players.includes(pid));
  };
  return adds.filter(isMine).flatMap((e) => e.legs.filter((l) => l.from == null && l.to != null && l.asset.startsWith('player:')).map((l) => {
    const pid = l.asset.slice(7);
    const mine = pointsSince(wr, pid, e.season, e.leg || 1, true);
    let alt: FaAlt['alt'] = null;
    for (const o of adds) {
      if (o.id === e.id || o.season !== e.season || o.ts < e.ts || o.ts - e.ts > windowMs) continue;
      for (const ol of o.legs) {
        if (ol.from != null || ol.to == null || ol.to === l.to || !ol.asset.startsWith('player:')) continue;
        const p = ol.asset.slice(7); if (p === pid) continue;
        if (pos && pos(p) !== pos(pid)) continue; // same position only, so it's a real either-or
        if (!freeAt(p, e)) continue; // he must have been free when you made your add
        const pts = pointsSince(wr, p, o.season, o.leg || 1, true);
        if (pts.total > mine.total && (!alt || pts.total > alt.pts.total)) alt = { pid: p, by: ol.to, event: o, pts };
      }
    }
    return { event: e, pid, mine, alt };
  }));
}

export interface WeekGame { season: string; weeks: number[]; me: number; opp: number; playoff: boolean; label?: string }
export interface Flip { season: string; weeks: number[]; before: 'W' | 'L' | 'T'; after: 'W' | 'L' | 'T'; delta: number; playoff: boolean; label?: string }

/** Which of a team's games would have gone the other way if it had scored `delta[season:week]` more (or less). */
export function flips(games: WeekGame[], delta: Map<string, number>): Flip[] {
  const res = (a: number, b: number) => (Math.round(a * 100) > Math.round(b * 100) ? 'W' : Math.round(a * 100) < Math.round(b * 100) ? 'L' : 'T');
  const out: Flip[] = [];
  for (const g of games) {
    const d = g.weeks.reduce((s2, w) => s2 + (delta.get(`${g.season}:${w}`) ?? 0), 0); // two-week games add both weeks
    if (!d) continue;
    const before = res(g.me, g.opp), after = res(g.me + d, g.opp);
    if (before !== after) out.push({ season: g.season, weeks: g.weeks, before, after, delta: d, playoff: g.playoff, label: g.label });
  }
  return out;
}

/**
 * Week-by-week points a trade changed for one team, assuming players it gave away would have started for it in
 * the weeks they started for their new team. Received players count only when they started for this team.
 */
export function tradeDelta(e: MoveEvent, roster: number, wr: WeekRoster[]): Map<string, number> {
  const gave = e.legs.filter((l) => l.from === roster && l.to != null && l.asset.startsWith('player:'));
  const got = e.legs.filter((l) => l.to === roster && l.from != null && l.asset.startsWith('player:')).map((l) => l.asset.slice(7));
  const d = new Map<string, number>();
  const add = (k: string, v: number) => d.set(k, (d.get(k) ?? 0) + v);
  for (const w of wr) {
    if (w.season < e.season || (w.season === e.season && w.week < (e.leg || 1))) continue;
    if (w.season !== e.season) continue; // only the trade's own season: later seasons depend on too many other moves
    const k = `${w.season}:${w.week}`;
    for (const l of gave) { const p = l.asset.slice(7); if (w.roster === l.to && w.starters.includes(p)) add(k, w.pp[p] ?? 0); }
    if (w.roster === roster) for (const p of got) if (w.starters.includes(p)) add(k, -(w.pp[p] ?? 0));
  }
  return d;
}

/** Light, honest one-liners. Never mean; always about the decision, never the person. */
export function quip(kind: 'draft' | 'fa' | 'trade' | 'better', gap: number): string {
  if (gap <= 0) return kind === 'trade' ? 'No regrets here. Keep the receipt.' : 'You nailed this one.';
  if (kind === 'draft') return gap > 3000 ? 'The draft room will be hearing about this one.' : gap > 1200 ? 'Hindsight is 20/20, and also a little rude.' : 'Close call. Defensible either way.';
  if (kind === 'fa') return gap > 100 ? 'He was right there on the wire.' : 'A small miss on the waiver wire.';
  if (kind === 'better') return 'Same partner, better ask, by today’s numbers.';
  return gap > 100 ? 'This one stings a bit in hindsight.' : 'A modest what-if.';
}

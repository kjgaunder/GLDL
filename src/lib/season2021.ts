// The 2021 season, reconstructed (4.3). 2021 was played outside Sleeper, so the league's own games, lineups and scores
// from that year don't exist here. What does exist: the rosters as they stood when the league moved to Sleeper in July
// 2022, and every NFL player's real 2021 statistics. This rebuilds an estimate of what each of those rosters scored
// each week, choosing starters the way a manager would (by that week's projection; where there is none, by how the
// player had been scoring). It is a history-book estimate and is labelled as one everywhere: it feeds no record, no
// career total and no all-time list. Who played whom was never recorded, so there are no games, wins or losses here.
import { optimalLineup } from './analytics';

/** The rosters the league really had when it moved to Sleeper (fixed in 4.4). On July 5, 2022 the 2021 rosters were
 *  first loaded through a Sleeper "draft" that put many players on the wrong teams; the commissioner then moved them
 *  to the right ones with 168 transactions the same day. So the import has to be played in order, taking a player
 *  off the team he was moved from: counting only who was added to a team (what 4.3 did) left players on two or three
 *  teams at once. Each player ends on exactly one roster. */
export function importRosters(events: { kind: string; season: string; ts: number; legs: { asset: string; from: number | null; to: number | null }[] }[]): Map<number, string[]> {
  const at = new Map<string, number>();
  for (const e of events.filter((x) => x.kind === 'import' && x.season === '2022').sort((a, b) => a.ts - b.ts)) {
    // within one move the drops come first, so a player traded between two teams lands on the new one
    for (const l of e.legs) if (l.asset.startsWith('player:') && l.to == null && l.from != null && at.get(l.asset.slice(7)) === l.from) at.delete(l.asset.slice(7));
    for (const l of e.legs) if (l.asset.startsWith('player:') && l.to != null) at.set(l.asset.slice(7), l.to);
  }
  const by = new Map<number, string[]>();
  for (const [pid, rid] of at) by.set(rid, [...(by.get(rid) ?? []), pid]);
  return by;
}

export interface R21Team { rid: number; people: string[]; players: string[] }
export interface R21Start { slot: string; pid: string | null; pts: number }
export interface R21Week { w: number; by: 'projection' | 'form'; starters: R21Start[]; total: number }
export interface R21Out { rid: number; people: string[]; /** players on the roster */ size: number; weeks: R21Week[]; total: number; avg: number; top: { pid: string; pts: number; starts: number }[] }
export interface R21 { teams: R21Out[]; skipped: number[]; byProjection: number; byForm: number }
interface In { teams: R21Team[]; slots: string[]; weeks: number[]; /** real points that week; null when he didn't play */ pts: (w: number, pid: string) => number | null; /** that week's projection; null when there is none */ proj: (w: number, pid: string) => number | null; posOf: (pid: string) => string[] }

/** How he had been scoring: the average of his last three games played before week `w`. Null before he has played. */
export function form21(pts: In['pts'], weeks: number[], w: number, pid: string): number | null {
  const got: number[] = [];
  for (const x of [...weeks].filter((k) => k < w).sort((a, b) => b - a)) { const p = pts(x, pid); if (p != null) got.push(p); if (got.length === 3) break; }
  return got.length ? got.reduce((a, b) => a + b, 0) / got.length : null;
}

export function rebuild2021({ teams, slots, weeks, pts, proj, posOf }: In): R21 {
  const everyone = teams.flatMap((t) => t.players), skipped: number[] = []; let byProjection = 0, byForm = 0;
  const basis = new Map<number, 'projection' | 'form' | null>();
  for (const w of weeks) {
    const p = everyone.some((id) => (proj(w, id) ?? 0) > 0), f = !p && everyone.some((id) => form21(pts, weeks, w, id) != null);
    basis.set(w, p ? 'projection' : f ? 'form' : null);
    if (p) byProjection++; else if (f) byForm++; else skipped.push(w); // nothing to choose starters by: the week is left out rather than guessed
  }
  const out = teams.map((t): R21Out => {
    const wk: R21Week[] = [], tally = new Map<string, { pts: number; starts: number }>();
    for (const w of weeks) {
      const by = basis.get(w); if (!by) continue;
      const expect = (id: string) => (by === 'projection' ? proj(w, id) : form21(pts, weeks, w, id)) ?? 0;
      const pick = optimalLineup(t.players.map((id) => ({ id, positions: posOf(id), points: expect(id) })).filter((x) => x.points > 0), slots);
      const starters = pick.lineup.map((s) => ({ slot: s.slot, pid: s.id, pts: s.id ? pts(w, s.id) ?? 0 : 0 }));
      for (const s of starters) if (s.pid) { const x = tally.get(s.pid) ?? { pts: 0, starts: 0 }; x.pts += s.pts; x.starts++; tally.set(s.pid, x); }
      wk.push({ w, by, starters, total: Math.round(starters.reduce((a, s) => a + s.pts, 0) * 100) / 100 });
    }
    const total = Math.round(wk.reduce((a, x) => a + x.total, 0) * 100) / 100;
    return { rid: t.rid, people: t.people, size: t.players.length, weeks: wk, total, avg: wk.length ? total / wk.length : 0, top: [...tally].map(([pid, x]) => ({ pid, ...x })).sort((a, b) => b.pts - a.pts).slice(0, 5) };
  });
  return { teams: out.sort((a, b) => b.total - a.total), skipped, byProjection, byForm };
}

// Who held what, at any moment: every roster and every draft pick replayed from the league's moves, in order, and checked
// against Sleeper's weekly rosters. A few 2022 cuts were never written down as moves; the weekly rosters fill those in.
import type { AssetId, MoveEvent } from './moves';
import { isPick } from './moves';

export interface RosterSnap { ts: number; rid: number; players: string[] }
export interface Ledger { /** players and picks a roster held right after everything up to `ts` */ at: (rid: number, ts: number) => Set<AssetId>; /** the roster that held an asset then, or null */ holder: (a: AssetId, ts: number) => number | null; /** players whose exit was only visible in a weekly roster */ filled: number }

/** Picks start with their own team; each season's picks exist from the start, for the seasons listed. */
export function buildLedger(events: MoveEvent[], pickSeasons: { season: string; rosters: number[]; rounds: number }[], snaps: RosterSnap[] = []): Ledger {
  const track = new Map<AssetId, { ts: number; to: number | null }[]>(), now = new Map<AssetId, number | null>(), held = new Map<number, Set<AssetId>>();
  const set = (a: AssetId, ts: number, to: number | null) => {
    const was = now.get(a) ?? null; if (was === to && track.has(a)) return;
    if (was != null) held.get(was)?.delete(a); if (to != null) { const h = held.get(to); if (h) h.add(a); else held.set(to, new Set([a])); }
    now.set(a, to); const l = track.get(a); if (l) l.push({ ts, to }); else track.set(a, [{ ts, to }]);
  };
  for (const p of pickSeasons) for (let r = 1; r <= p.rounds; r++) for (const o of p.rosters) set(`pick:${p.season}:${r}:${o}`, 0, o);
  let filled = 0;
  const steps = [...events.map((e) => ({ ts: e.ts, e, s: null as RosterSnap | null })), ...snaps.map((s) => ({ ts: s.ts, e: null as MoveEvent | null, s }))].sort((a, b) => a.ts - b.ts);
  for (const { ts, e, s } of steps) {
    if (s) {
      const real = new Set(s.players.map((p) => `player:${p}`));
      for (const a of [...(held.get(s.rid) ?? [])]) if (!isPick(a) && !real.has(a)) { set(a, ts, null); filled++; }
      for (const a of real) if (now.get(a) !== s.rid) { set(a, ts, s.rid); filled++; }
    } else if (e!.kind === 'draft' && e!.draft) { set(e!.draft.pick, ts, null); set(e!.legs[0].asset, ts, e!.legs[0].to); }
    // one move can drop and re-add the same player: the adds count last
    else for (const l of [...e!.legs].sort((a, b) => Number(a.to != null) - Number(b.to != null))) if (l.to != null || now.get(l.asset) === l.from) set(l.asset, ts, l.to);
  }
  const holder = (a: AssetId, ts: number) => { const l = track.get(a); if (!l) return null; let h: number | null = null; for (const x of l) { if (x.ts > ts) break; h = x.to; } return h; };
  const at = (rid: number, ts: number) => { const s = new Set<AssetId>(); for (const a of track.keys()) if (holder(a, ts) === rid) s.add(a); return s; };
  return { at, holder, filled };
}
export const playersIn = (s: Set<AssetId>) => [...s].filter((a) => !isPick(a)).map((a) => a.slice(7));

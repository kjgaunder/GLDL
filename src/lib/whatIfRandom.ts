// "Random timeline": replays a team's history with some decisions made differently at random, but only in
// reasonable ways: a draft pick swaps for a player taken a few picks later in the same draft, a waiver add swaps
// for a same-position player another GLDL team added within two weeks, and a trade sometimes never happens.
// It is not hindsight: choices are random, not best-case, so the result can be better or worse than reality.
import { pickLabel } from './moves';
import type { MoveEvent } from './moves';

export interface RandomChange { kind: 'Draft' | 'Waiver' | 'Trade skipped'; out: string[]; in: string[]; when: string; ts: number; story: string }

/** Small seeded random number generator, so a timeline can be shared and rolled again. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface RandomCtx {
  events: MoveEvent[];
  mine: (season: string, rid: number | null | undefined) => boolean;
  pos: (pid: string) => string;
  live: (pid: string) => boolean;
  name: (pid: string) => string;
  /** chance that each decision goes differently (0–1) */
  chance?: number;
}

export function randomTimeline(actual: string[], ctx: RandomCtx, seed: number) {
  const r = rng(seed);
  const p = ctx.chance ?? 0.35;
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const changes: RandomChange[] = [];
  const drafts = ctx.events.filter((e) => e.kind === 'draft' && e.draft);
  for (const e of drafts) {
    if (!e.draft!.round || !ctx.mine(e.season, e.legs[0].to) || r() > p) continue;
    const pid = e.legs[0].asset.slice(7);
    const near = drafts.filter((x) => x.season === e.season && x.draft!.pickNo > e.draft!.pickNo && x.draft!.pickNo <= e.draft!.pickNo + 5).map((x) => x.legs[0].asset.slice(7)).filter(ctx.live);
    if (!near.length) continue;
    const alt = pick(near);
    changes.push({ kind: 'Draft', out: [pid], in: [alt], when: `${e.season} draft`, ts: e.ts, story: `At pick ${pickLabel(e.draft!)} in ${e.season}, you take ${ctx.name(alt)} instead of ${ctx.name(pid)}.` });
  }
  const adds = ctx.events.filter((e) => (e.kind === 'waiver' || e.kind === 'free_agent') && e.ts > 1e11);
  for (const e of adds) for (const l of e.legs) {
    if (l.from != null || l.to == null || !l.asset.startsWith('player:') || !ctx.mine(e.season, l.to) || r() > p * 0.6) continue;
    const pid = l.asset.slice(7);
    const near = adds.filter((o) => o.id !== e.id && o.season === e.season && o.ts >= e.ts && o.ts - e.ts <= 14 * 86400000)
      .flatMap((o) => o.legs.filter((ol) => ol.from == null && ol.to != null && ol.to !== l.to && ol.asset.startsWith('player:')).map((ol) => ol.asset.slice(7)))
      .filter((x) => x !== pid && ctx.pos(x) === ctx.pos(pid) && ctx.live(x));
    if (!near.length) continue;
    const alt = pick(near);
    changes.push({ kind: 'Waiver', out: [pid], in: [alt], when: `${e.season} Wk ${e.leg}`, ts: e.ts, story: `In ${e.season} Week ${e.leg}, you grab ${ctx.name(alt)} off the wire instead of ${ctx.name(pid)}.` });
  }
  for (const e of ctx.events.filter((x) => x.kind === 'trade')) {
    const rid = e.legs.map((l) => l.from).concat(e.legs.map((l) => l.to)).find((x) => ctx.mine(e.season, x));
    if (rid == null || r() > p * 0.5) continue;
    const back = e.legs.filter((l) => l.from === rid && l.asset.startsWith('player:')).map((l) => l.asset.slice(7)).filter(ctx.live);
    const away = e.legs.filter((l) => l.to === rid && l.from != null && l.asset.startsWith('player:')).map((l) => l.asset.slice(7));
    if (!back.length && !away.length) continue;
    changes.push({ kind: 'Trade skipped', out: away, in: back, when: `${e.season} Wk ${e.leg}`, ts: e.ts, story: `In ${e.season} Week ${e.leg}, the trade${away.length ? ` for ${away.map(ctx.name).join(', ')}` : ''} never happens${back.length ? `, so you keep ${back.map(ctx.name).join(', ')}` : ''}.` });
  }
  changes.sort((a, b) => a.ts - b.ts);
  const S = new Set(actual); const used: RandomChange[] = [];
  for (const c of changes) {
    const outs = c.out.filter((x) => S.has(x)); const ins = c.in.filter((x) => !S.has(x));
    if (!outs.length && !ins.length) continue;
    if (c.kind !== 'Trade skipped' && !outs.length) continue; // the player you'd have passed on isn't on today's roster
    outs.forEach((x) => S.delete(x)); ins.forEach((x) => S.add(x));
    used.push({ ...c, out: outs, in: ins });
  }
  return { roster: [...S], changes: used };
}

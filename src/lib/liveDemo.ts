// GLDL LIVE Demo Mode: simulated snapshots for practicing with the live screens when no games are on.
// Everything stays in memory in this browser. Nothing is saved, sent or mixed with real league records.
import type { LTeam, Snap } from './live';

export interface DemoTeam { r: number; m: number | null; s: string[]; bench: string[] }
export type Rng = () => number;
export function seeded(seed: number): Rng { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 1_000_000) / 1_000_000; }; }

/** Starting snapshot: everyone at zero. Teams come from real rosters when available, otherwise sample teams. */
export function demoStart(teams: DemoTeam[], ts: number): Snap {
  return { ts, teams: teams.map((t) => ({ r: t.r, m: t.m, p: 0, s: [...t.s], pp: Object.fromEntries([...t.s, ...t.bench].map((p) => [p, 0])) })) };
}

const r2 = (x: number) => Math.round(x * 100) / 100;
function withPoints(s: Snap, ts: number, adds: [number, string, number][]): Snap {
  const teams: LTeam[] = s.teams.map((t) => ({ ...t, pp: { ...t.pp } }));
  for (const [r, pid, d] of adds) { const t = teams.find((x) => x.r === r); if (t && pid in t.pp) t.pp[pid] = r2(t.pp[pid] + d); }
  for (const t of teams) t.p = r2(t.s.reduce((a, p) => a + (t.pp[p] ?? 0), 0));
  return { ts, teams };
}

/** One ordinary step: one to three players gain points (bench players sometimes too). */
export function demoStep(s: Snap, ts: number, rng: Rng): { snap: Snap; text?: string } {
  const adds: [number, string, number][] = [];
  const k = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < k; i++) {
    const t = s.teams[Math.floor(rng() * s.teams.length)];
    const pool = rng() < 0.82 ? t.s : Object.keys(t.pp).filter((p) => !t.s.includes(p));
    if (!pool.length) continue;
    const pid = pool[Math.floor(rng() * pool.length)];
    const roll = rng();
    const d = roll < 0.07 ? 6 + Math.round(rng() * 40) / 10 : roll < 0.085 ? -1 : r2(0.3 + rng() * 2.4);
    adds.push([t.r, pid, d]);
  }
  return { snap: withPoints(s, ts, adds) };
}

export type DemoAction = 'td' | 'lead' | 'correction' | 'monday';
/** Scripted moments for the demo buttons. */
export function demoAction(s: Snap, ts: number, a: DemoAction, rng: Rng): { snap: Snap; text: string } {
  const paired = s.teams.filter((t) => t.m != null);
  const byM = new Map<number, LTeam[]>(); for (const t of paired) byM.set(t.m!, [...(byM.get(t.m!) ?? []), t]);
  const games = [...byM.values()].filter((x) => x.length === 2);
  const g = games[Math.floor(rng() * games.length)] ?? [s.teams[0], s.teams[1]];
  const [lead, trail] = g[0].p >= g[1].p ? [g[0], g[1]] : [g[1], g[0]];
  const pick = (t: LTeam) => t.s[Math.floor(rng() * t.s.length)];
  if (a === 'td') { const t = g[Math.floor(rng() * 2)]; const pid = pick(t); return { snap: withPoints(s, ts, [[t.r, pid, 10.2]]), text: 'Simulated touchdown: +10.20' }; }
  if (a === 'lead') { const gap = lead.p - trail.p + 1.5 + rng() * 4; return { snap: withPoints(s, ts, [[trail.r, pick(trail), r2(gap)]]), text: 'Simulated lead change' }; }
  if (a === 'correction') { const t = g[0]; const pid = t.s.find((p) => (t.pp[p] ?? 0) >= 2) ?? pick(t); return { snap: withPoints(s, ts, [[t.r, pid, -1.5]]), text: 'Simulated stat correction: −1.50' }; }
  const gap = lead.p - trail.p; return { snap: withPoints(s, ts, [[trail.r, pick(trail), r2(Math.max(8, gap * 0.6))], [trail.r, pick(trail), r2(Math.max(6, gap * 0.5))]]), text: 'Simulated Monday night comeback' };
}

/** Sample teams for the demo when no real rosters are loaded (preview, offseason). */
export function sampleTeams(rosterIds: number[], matchupOf: (r: number) => number | null): DemoTeam[] {
  const POS = ['QB', 'RB', 'RB', 'WR', 'WR', 'WR', 'TE', 'QB', 'WR', 'K', 'DEF'];
  return rosterIds.map((r) => ({ r, m: matchupOf(r), s: POS.map((p, i) => `demo-${r}-${p}${i}`), bench: ['RB', 'WR', 'TE', 'QB'].map((p, i) => `demo-${r}-B${p}${i}`) }));
}

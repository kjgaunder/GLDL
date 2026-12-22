// Lineup continuity: how much a team's starting lineup changed from week to week.
import type { SMatchup } from './sleeper';

export interface CWeek { week: number; starters: string[]; players: string[]; pp: Record<string, number> }
export interface CChange { slot: string; out: string | null; in: string | null; reason: 'bye' | 'left' | 'bench' | 'zero' | 'new' | null; outPts: number | null }
export interface CPair { week: number; prev: number; returned: string[]; changes: CChange[] }
export interface CStreak { pid: string; starts: number; longest: number; current: number; from: number; to: number }
export interface CResult { weeks: CWeek[]; unique: number; everyWeek: string[]; avgReturning: number | null; pairs: CPair[]; streaks: CStreak[] }

export function teamWeeks(raw: Record<number, SMatchup[]>, rid: number, weeks: number[]): CWeek[] {
  return weeks.map((w) => { const m = raw[w]?.find((x) => x.roster_id === rid); return m && (m.starters ?? []).some((s) => s && s !== '0') ? { week: w, starters: (m.starters ?? []).map((s) => (s && s !== '0' ? s : '')), players: m.players ?? [], pp: m.players_points ?? {} } : null; }).filter((x): x is CWeek => !!x);
}

/** `slots` are the starting slot names in lineup order; `byeOf(pid, week)` says if a player's NFL team was off. */
export function continuity(ws: CWeek[], slots: string[], byeOf?: (pid: string, week: number) => boolean, keep?: (pid: string) => boolean): CResult {
  const ok = (p: string) => !!p && (!keep || keep(p));
  const sets = ws.map((w) => w.starters.filter(ok));
  const all = new Set(sets.flat());
  const everyWeek = ws.length ? [...all].filter((p) => sets.every((s) => s.includes(p))) : [];
  const pairs: CPair[] = [];
  for (let i = 1; i < ws.length; i++) {
    const a = ws[i - 1], b = ws[i];
    const returned = sets[i].filter((p) => sets[i - 1].includes(p));
    const changes: CChange[] = [];
    // slot by slot first, then whatever is left over
    const outs = sets[i - 1].filter((p) => !sets[i].includes(p)), ins = sets[i].filter((p) => !sets[i - 1].includes(p));
    const used = new Set<string>();
    for (let k = 0; k < Math.max(a.starters.length, b.starters.length); k++) {
      const o = a.starters[k], n = b.starters[k];
      if (o && outs.includes(o) && !used.has(o)) {
        const inn = n && ins.includes(n) && !used.has(n) ? n : null;
        used.add(o); if (inn) used.add(inn);
        changes.push({ slot: slots[k] ?? '', out: o, in: inn, reason: why(o, b, byeOf), outPts: b.players.includes(o) ? b.pp[o] ?? 0 : null });
      }
    }
    const leftIn = ins.filter((p) => !used.has(p));
    for (const c of changes) if (!c.in && leftIn.length) c.in = leftIn.shift()!;
    for (const p of leftIn) changes.push({ slot: slots[b.starters.indexOf(p)] ?? '', out: null, in: p, reason: 'new', outPts: null });
    pairs.push({ week: b.week, prev: a.week, returned, changes });
  }
  const streaks: CStreak[] = [...all].map((pid) => {
    let longest = 0, cur = 0, from = 0, to = 0, start = 0;
    ws.forEach((w, i) => { if (sets[i].includes(pid)) { if (!cur) start = w.week; cur++; if (cur > longest) { longest = cur; from = start; to = w.week; } } else cur = 0; });
    return { pid, starts: sets.filter((s) => s.includes(pid)).length, longest, current: cur, from, to };
  }).sort((x, y) => y.longest - x.longest || y.starts - x.starts);
  const avg = pairs.length ? pairs.reduce((s, p) => s + p.returned.length, 0) / pairs.length : null;
  return { weeks: ws, unique: all.size, everyWeek, avgReturning: avg, pairs, streaks };
}

function why(pid: string, next: CWeek, byeOf?: (pid: string, week: number) => boolean): CChange['reason'] {
  if (!next.players.includes(pid)) return 'left';
  if (byeOf?.(pid, next.week)) return 'bye';
  return (next.pp[pid] ?? 0) === 0 ? 'zero' : 'bench';
}

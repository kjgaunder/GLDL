// How a manager actually used a player: points that counted vs points left on the bench,
// and weeks he sat while out (bench + 0) or was started and gave nothing (start + 0).
// Only weeks the team played a game that is final are counted.
import type { Game } from './model';
import type { WeekRoster } from './moves';

export interface Usage {
  key: string; pid: string; season: string; roster: number;
  weeks: number; started: number; counted: number; bench: number;
  benchedOut: number; startedZero: number; benchScoredWeeks: number; best: number; shouldStart: number; missed: number;
}

export function gameWeeks(games: Game[]) {
  const s = new Set<string>();
  for (const g of games) if (g.final) for (const w of g.weeks) { s.add(`${g.season}:${w}:${g.a.rosterId}`); s.add(`${g.season}:${w}:${g.b.rosterId}`); }
  return s;
}

export const SLOT_OK: Record<string, string[]> = { QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], K: ['K'], DEF: ['DEF'], FLEX: ['RB', 'WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'], REC_FLEX: ['WR', 'TE'], WRRB_FLEX: ['WR', 'RB'] };

/** posOf gives a player's fantasy positions; slots gives each season's starting slots (no BN). Both optional. */
export function usage(wr: WeekRoster[], played: Set<string>, posOf?: (pid: string) => string[], slots?: Record<string, string[]>): Usage[] {
  const m = new Map<string, Usage>();
  for (const w of wr) {
    if (!played.has(`${w.season}:${w.week}:${w.roster}`)) continue;
    for (const pid of w.players) {
      const key = `${w.season}:${w.roster}:${pid}`;
      const u = m.get(key) ?? { key, pid, season: w.season, roster: w.roster, weeks: 0, started: 0, counted: 0, bench: 0, benchedOut: 0, startedZero: 0, benchScoredWeeks: 0, best: 0, shouldStart: 0, missed: 0 };
      const pts = w.pp[pid] ?? 0;
      u.weeks++;
      if (w.starters.includes(pid)) { u.started++; u.counted += pts; if (pts === 0) u.startedZero++; }
      else {
        u.bench += pts; if (pts === 0) u.benchedOut++; else u.benchScoredWeeks++;
        const sl = slots?.[w.season];
        if (pts > 0 && sl && posOf) {
          const mine = posOf(pid);
          let low: number | null = null;
          w.starters.forEach((sp, i) => { const ok = SLOT_OK[sl[i]]; if (!ok || !mine.some((p) => ok.includes(p))) return; const v = sp && sp !== '0' ? w.pp[sp] ?? 0 : 0; if (low == null || v < low) low = v; });
          if (low != null && pts > low) { u.shouldStart++; u.missed += pts - low; }
        }
      }
      u.best = Math.max(u.best, pts);
      m.set(key, u);
    }
  }
  for (const u of m.values()) { u.counted = Math.round(u.counted * 100) / 100; u.bench = Math.round(u.bench * 100) / 100; u.missed = Math.round(u.missed * 100) / 100; }
  return [...m.values()];
}

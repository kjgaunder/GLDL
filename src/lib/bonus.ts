// The 50+ yard touchdown bonus: which plays earned it (from Sleeper's long-touchdown stat counts and this
// league's scoring settings), who got the points, and what results would look like with a different bonus.
import type { Game } from './model';
import type { SMatchup } from './sleeper';

export interface BonusRule { key: string; kind: 'pass' | 'rush' | 'rec'; dist: number; value: number }
/** Long-touchdown bonus rules the league really scores, e.g. rec_td_50p = 5. */
export function bonusRules(scoring: Record<string, number>): BonusRule[] {
  return Object.entries(scoring).filter(([k, v]) => v && /td/.test(k) && /(\d+)p$/.test(k) && /(pass|rush|rec)/.test(k)).map(([k, v]) => ({ key: k, kind: (k.match(/pass|rush|rec/)![0]) as BonusRule['kind'], dist: Number(k.match(/(\d+)p$/)![1]), value: v }));
}
/** The stat key for the same kind at another distance (e.g. rec_td_40p), if Sleeper's stats use that pattern. */
export const keyAt = (r: BonusRule, dist: number) => r.key.replace(/\d+p$/, `${dist}p`);

export interface BonusPlay { season: string; week: number; pid: string; kind: BonusRule['kind']; count: number; bonus: number; base: number; total: number; owner: number | null; started: boolean; team?: string; opp?: string; longest: number | null }
type Stats = Map<number, Map<string, Record<string, number>>>;
type Meta = Map<number, Map<string, { team?: string; opp?: string }>>;
/** Every player-week with a qualifying long TD. `rosterAt(week, pid)` gives the GLDL roster (and whether he started). */
export function bonusPlays(season: string, stats: Stats, meta: Meta | undefined, rules: BonusRule[], points: (st: Record<string, number>) => number, rosterAt: (week: number, pid: string) => { roster: number; started: boolean } | null): BonusPlay[] {
  const out: BonusPlay[] = [];
  for (const [w, m] of stats) for (const [pid, st] of m) for (const r of rules) {
    const n = st[r.key] ?? 0; if (!n) continue;
    const total = points(st); const bonus = n * r.value; const own = rosterAt(w, pid); const mt = meta?.get(w)?.get(pid);
    const lng = st[`${r.kind === 'pass' ? 'pass' : r.kind}_lng`] ?? null;
    out.push({ season, week: w, pid, kind: r.kind, count: n, bonus, base: total - bonus, total, owner: own?.roster ?? null, started: own?.started ?? false, team: mt?.team, opp: mt?.opp, longest: lng && lng >= r.dist ? lng : null });
  }
  return out.sort((a, b) => b.week - a.week || b.bonus - a.bonus);
}
/** Distinct plays: a passing bonus and a receiving bonus on the same NFL team in the same week are counted once when the numbers match. */
export function distinctPlays(ps: BonusPlay[]) {
  const rec = new Map<string, number>(); for (const p of ps) if (p.kind === 'rec' && p.team) rec.set(`${p.season}|${p.week}|${p.team}`, (rec.get(`${p.season}|${p.week}|${p.team}`) ?? 0) + p.count);
  let n = 0; for (const p of ps) { if (p.kind === 'pass' && p.team) { const k = `${p.season}|${p.week}|${p.team}`; const r = rec.get(k) ?? 0; const dup = Math.min(r, p.count); rec.set(k, r - dup); n += p.count - dup; } else n += p.count; }
  return n;
}

export interface BonusGame { id: string; season: string; week: number; type: Game['type']; label?: string; a: number; b: number; cur: [number, number]; test: [number, number]; bonus: [number, number]; bench: [number, number] }
/** Finished single-week games rescored with a different bonus value (and distance, if Sleeper has counts for it). */
export function rescore(games: Game[], raw: Record<number, SMatchup[]>, stats: Stats, rules: BonusRule[], value: number, dist: number): BonusGame[] {
  const out: BonusGame[] = [];
  for (const g of games) {
    if (!g.final || g.weeks.length !== 1) continue;
    const w = g.weeks[0]; const st = stats.get(w); if (!st?.size) continue;
    const ms = raw[w] ?? [];
    const side = (rid: number) => {
      const m = ms.find((x) => x.roster_id === rid); let cur = 0, test = 0, bench = 0;
      for (const p of m?.players ?? []) { const s = st.get(p); if (!s) continue; const isS = (m?.starters ?? []).includes(p);
        for (const r of rules) { const now = (s[r.key] ?? 0) * r.value; const alt = (s[keyAt(r, dist)] ?? 0) * value; if (isS) { cur += now; test += alt; } else bench += now; } }
      return { cur, test, bench };
    };
    const A = side(g.a.rosterId), B = side(g.b.rosterId);
    const r2 = (x: number) => Math.round(x * 100) / 100;
    out.push({ id: g.id, season: g.season, week: w, type: g.type, label: g.label, a: g.a.rosterId, b: g.b.rosterId, cur: [g.a.points, g.b.points], test: [r2(g.a.points - A.cur + A.test), r2(g.b.points - B.cur + B.test)], bonus: [A.cur, B.cur], bench: [A.bench, B.bench] });
  }
  return out;
}
export const won = (s: [number, number], i: 0 | 1) => s[i] > s[1 - i];

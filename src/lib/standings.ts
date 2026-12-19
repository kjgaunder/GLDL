// Standings. 2027–28 C4: winning percentage, then head-to-head among tied teams (restart when a team
// separates), Points For, Points Against, recorded coin flip. 2026–27 F7: the same without head-to-head.

export interface StandTeam { key: string; wins: number; losses: number; ties: number; pf: number; pa: number }
export interface H2HGame { a: string; b: string; aPts: number; bPts: number }
export interface Ranked<T extends StandTeam> { team: T; rank: number; note?: string; coinFlipNeeded?: boolean }

export const winPct = (t: StandTeam) => {
  const gp = t.wins + t.losses + t.ties;
  return gp ? (t.wins + t.ties / 2) / gp : 0;
};
const EPS = 1e-9;

type Step = 'h2h' | 'pf' | 'pa';

function h2hPct(key: string, group: Set<string>, games: H2HGame[]): number | null {
  let w = 0, gp = 0;
  for (const g of games) {
    if (!group.has(g.a) || !group.has(g.b)) continue;
    if (g.a !== key && g.b !== key) continue;
    const mine = g.a === key ? g.aPts : g.bPts, theirs = g.a === key ? g.bPts : g.aPts;
    gp++; w += mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
  }
  return gp ? w / gp : null;
}

/**
 * Rank teams under C4. coinFlips: an ordered list of keys recorded by officials for a tie
 * that reaches step 4. Without one, tied teams keep a stable order and are flagged.
 */
export function rankC4<T extends StandTeam>(teams: T[], games: H2HGame[], coinFlips: string[] = [], opts: { headToHead?: boolean } = {}): Ranked<T>[] {
  const useH2H = opts.headToHead !== false;
  const notes = new Map<string, string>();
  const flips = new Set<string>();

  const resolve = (group: T[]): T[] => {
    if (group.length <= 1) return group;
    const keys = new Set(group.map((t) => t.key));
    const steps: Step[] = useH2H ? ['h2h', 'pf', 'pa'] : ['pf', 'pa'];
    for (const step of steps) {
      let vals: (number | null)[];
      if (step === 'h2h') {
        vals = group.map((t) => h2hPct(t.key, keys, games));
        if (vals.some((v) => v === null)) continue; // someone has no games vs the group: cannot compare
      } else vals = group.map((t) => (step === 'pf' ? t.pf : t.pa));
      const max = Math.max(...(vals as number[]));
      const top = group.filter((_, i) => Math.abs((vals[i] as number) - max) < EPS);
      if (top.length === group.length) continue;
      const rest = group.filter((t) => !top.includes(t));
      const label = step === 'h2h' ? 'head-to-head' : step === 'pf' ? 'Points For' : 'Points Against';
      for (const t of top) if (!notes.has(t.key)) notes.set(t.key, `Won ${group.length}-way tie on ${label}`);
      // Restart from head-to-head for every remaining subgroup.
      return [...resolve(top), ...resolve(rest)];
    }
    // Step 4: coin flip
    const ordered = [...group].sort((a, b) => {
      const ia = coinFlips.indexOf(a.key), ib = coinFlips.indexOf(b.key);
      return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib) || a.key.localeCompare(b.key);
    });
    const recorded = group.every((t) => coinFlips.includes(t.key));
    for (const t of group) {
      notes.set(t.key, recorded ? 'Placed by recorded coin flip' : 'Tied through Points Against: coin flip required');
      if (!recorded) flips.add(t.key);
    }
    return ordered;
  };

  const byPct = [...teams].sort((a, b) => winPct(b) - winPct(a));
  const out: T[] = [];
  for (let i = 0; i < byPct.length;) {
    let j = i;
    while (j < byPct.length && Math.abs(winPct(byPct[j]) - winPct(byPct[i])) < EPS) j++;
    out.push(...resolve(byPct.slice(i, j)));
    i = j;
  }
  return out.map((team, i) => ({ team, rank: i + 1, note: notes.get(team.key), coinFlipNeeded: flips.has(team.key) }));
}

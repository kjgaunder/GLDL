// Draft pick outcome labels. Definitions are shown on the page so nobody has to guess what a label means.
export type PickLabel = 'steal' | 'hit' | 'miss' | 'bust' | 'early';
export interface Gradable { season: string; round: number; value: number; expected: number }

export const PICK_LABELS: Record<PickLabel, string> = {
  steal: 'Steal: worth at least 1.5× what picks at that slot usually become, and at least 500 points more on the 0–10,000 Trade scale.',
  hit: 'Hit: worth at least what that slot usually becomes.',
  miss: 'Below slot: worth less than the slot usually becomes, but not a bust.',
  bust: 'Bust: a round 1–2 pick now worth under a quarter of the slot’s usual value, judged after at least one full season.',
  early: 'Too early: drafted this season. Labels wait until the player has had a full season.',
};

export function pickLabel(r: Gradable, currentSeason: string): PickLabel {
  if (Number(r.season) >= Number(currentSeason)) return 'early';
  if (r.expected <= 0) return r.value > 0 ? 'hit' : 'miss';
  if (r.value >= r.expected * 1.5 && r.value - r.expected >= 500) return 'steal';
  if (r.value >= r.expected) return 'hit';
  if (r.round <= 2 && r.value < r.expected * 0.25) return 'bust';
  return 'miss';
}

export interface ClassSummary { season: string; picks: number; steals: number; hits: number; busts: number; early: number; value: number; counted: number; hitRate: number | null; best?: Gradable & { pid: string } }
export function classSummaries<T extends Gradable & { pid: string; counted: number }>(rows: T[], currentSeason: string): ClassSummary[] {
  const by = new Map<string, T[]>();
  for (const r of rows) by.set(r.season, [...(by.get(r.season) ?? []), r]);
  return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([season, list]) => {
    const labels = list.map((r) => pickLabel(r, currentSeason));
    const judged = labels.filter((l) => l !== 'early').length;
    const hitsAll = labels.filter((l) => l === 'hit' || l === 'steal').length;
    return {
      season, picks: list.length,
      steals: labels.filter((l) => l === 'steal').length, hits: hitsAll, busts: labels.filter((l) => l === 'bust').length, early: labels.filter((l) => l === 'early').length,
      value: list.reduce((s, r) => s + r.value, 0), counted: list.reduce((s, r) => s + r.counted, 0),
      hitRate: judged ? hitsAll / judged : null,
      best: [...list].filter((r) => !(r as { specialist?: boolean }).specialist).sort((a, b) => (b.value - b.expected) - (a.value - a.expected))[0], // players only, never K/DEF
    };
  });
}

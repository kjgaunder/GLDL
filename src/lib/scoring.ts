// Fantasy points from raw stat lines using the league's own Sleeper scoring_settings.
// Stats and projections come from Sleeper's public but undocumented endpoints (RotoWire projections).
import type { SStatLine } from './sleeper';

export function fantasyPoints(stats: Record<string, number> | undefined, scoring: Record<string, number>): number {
  if (!stats) return 0;
  let t = 0;
  for (const k in scoring) { const v = stats[k]; if (typeof v === 'number' && Number.isFinite(v)) t += v * scoring[k]; }
  return Math.round(t * 100) / 100;
}

export function indexLines(lines: SStatLine[] | undefined, scoring: Record<string, number>) {
  const m = new Map<string, { pts: number; line: SStatLine }>();
  for (const l of lines ?? []) if (l?.player_id) m.set(l.player_id, { pts: fantasyPoints(l.stats, scoring), line: l });
  return m;
}

/** Win chance from projected totals: normal approximation, 25-point spread per team. */
export function winChance(projA: number, projB: number, sd = 25) {
  const z = (projA - projB) / Math.sqrt(2 * sd * sd);
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

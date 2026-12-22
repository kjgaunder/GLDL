// Win probability for a two-team game, tied to each team so it can never land under the wrong name.
import { winChance } from './scoring';
import { personName } from './model';
import type { PersonId } from '../data/league';

export interface OddsSide { id: string; people: PersonId[]; points?: number; proj?: number }
export interface SideOdds { id: string; pct: number | null; outcome: 'won' | 'lost' | 'tied' | 'clinched' | 'eliminated' | null }

/** A team that is done can only be caught if the leader loses this many points (negative plays) on top. */
export const CLINCH_CUSHION = 10;

/**
 * Live win chance that shrinks the uncertainty as players finish. Each team's spread comes from the points
 * it still has to score (projection minus points so far): about 25 points either way at kickoff, none once
 * everyone has played. A team with nobody left that trails by more than the cushion is eliminated.
 */
export function liveOdds(pointsA: number, projA: number, pointsB: number, projB: number): { pctA: number; decided: 'a' | 'b' | null } {
  const remA = Math.max(0, projA - pointsA), remB = Math.max(0, projB - pointsB);
  const margin = pointsA - pointsB;
  if (remB === 0 && margin > CLINCH_CUSHION) return { pctA: 1, decided: 'a' };
  if (remA === 0 && -margin > CLINCH_CUSHION) return { pctA: 0, decided: 'b' };
  const k = 25 / Math.sqrt(140); // typical full lineup projection ≈ 140 points → 25-point spread
  const sd = Math.sqrt(k * k * (remA + remB)); // combined spread of the two teams' remaining points
  if (sd === 0) return { pctA: margin > 0 ? 1 : margin < 0 ? 0 : 0.5, decided: margin > 0 ? 'a' : margin < 0 ? 'b' : null };
  return { pctA: winChance(Math.max(projA, pointsA), Math.max(projB, pointsB), sd / Math.SQRT2), decided: null };
}

/**
 * Returns one entry per team id. Live/upcoming games use projections; final games report the result.
 * pct is null when projections are missing, so the card can say "unavailable" instead of guessing.
 */
export function gameOdds(a: OddsSide, b: OddsSide, status: 'live' | 'final' | 'scheduled', winnerId?: string | null): Record<string, SideOdds> {
  if (status === 'final') {
    const tie = winnerId === 'tie' || (!winnerId && (a.points ?? 0) === (b.points ?? 0));
    const aw = tie ? null : winnerId ? winnerId === a.id : (a.points ?? 0) > (b.points ?? 0);
    return {
      [a.id]: { id: a.id, pct: tie ? 0.5 : aw ? 1 : 0, outcome: tie ? 'tied' : aw ? 'won' : 'lost' },
      [b.id]: { id: b.id, pct: tie ? 0.5 : aw ? 0 : 1, outcome: tie ? 'tied' : aw ? 'lost' : 'won' },
    };
  }
  const ok = a.proj != null && b.proj != null && Number.isFinite(a.proj) && Number.isFinite(b.proj) && (a.proj! > 0 || b.proj! > 0);
  if (!ok) return { [a.id]: { id: a.id, pct: null, outcome: null }, [b.id]: { id: b.id, pct: null, outcome: null } };
  if (status === 'scheduled' || a.points == null || b.points == null) {
    const pa = winChance(a.proj!, b.proj!);
    return { [a.id]: { id: a.id, pct: pa, outcome: null }, [b.id]: { id: b.id, pct: 1 - pa, outcome: null } };
  }
  const { pctA, decided } = liveOdds(a.points, a.proj!, b.points, b.proj!);
  return {
    [a.id]: { id: a.id, pct: pctA, outcome: decided === 'a' ? 'clinched' : decided === 'b' ? 'eliminated' : null },
    [b.id]: { id: b.id, pct: 1 - pctA, outcome: decided === 'b' ? 'clinched' : decided === 'a' ? 'eliminated' : null },
  };
}

/** Whole-number percentages that always add to 100. */
export function roundedPair(p: number): [number, number] {
  const a = Math.round(p * 100);
  return [a, 100 - a];
}

/** Short owner label: first names ("Kyle", "Curtis & Josiah"); adds last initials when both sides share a first name. */
export function ownerLabel(people: PersonId[], other: PersonId[] = []) {
  const first = (id: PersonId) => personName(id).split(' ')[0];
  const otherFirst = new Set(other.map(first));
  return people.map((id) => { const [f, l] = personName(id).split(' '); return otherFirst.has(f) && l ? `${f} ${l[0]}.` : f; }).join(' & ');
}

// Win probability for a two-team game, tied to each team so it can never land under the wrong name.
import { winChance } from './scoring';
import { personName } from './model';
import type { PersonId } from '../data/league';

export interface OddsSide { id: string; people: PersonId[]; points?: number; proj?: number }
export interface SideOdds { id: string; pct: number | null; outcome: 'won' | 'lost' | 'tied' | null }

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
  const pa = winChance(a.proj!, b.proj!);
  return { [a.id]: { id: a.id, pct: pa, outcome: null }, [b.id]: { id: b.id, pct: 1 - pa, outcome: null } };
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

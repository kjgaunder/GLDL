// Punishment watch (Dec 2026): who could still lose the Toilet Bowl, who owes the season's punishment, and how long
// they have (B3: by the following June 30 keeper deadline). Officials mark it done; the status is kept in the
// league settings ("punishment_status"), so no extra database table is needed.
import type { PersonId } from '../data/league';
import type { HistSeason } from '../data/history';
import type { Game } from './model';

export interface PunishmentStatus { done: boolean; date?: string; note?: string }
export type PunishmentStatuses = Record<string, PunishmentStatus>;
export interface Watch {
  season: string;
  task: string | null;
  /** the deadline, June 30 the year after the season */
  due: Date;
  dueLabel: string;
  /** still able to lose: the Toilet Bowl Final's two teams, or the opening round's four */
  atRisk: { people: PersonId[]; stage: 'opening' | 'final'; game: Game }[];
  loser: PersonId[] | null;
  status: PunishmentStatus | null;
}

const isTB = (g: Game) => /toilet bowl/i.test(g.label ?? '');

export function punishmentWatch(season: string, games: Game[], hist: HistSeason | undefined, statuses?: PunishmentStatuses | null): Watch | null {
  const tb = games.filter((g) => g.season === season && isTB(g));
  const loser = hist?.bottom?.people?.length ? hist.bottom.people : null;
  if (!tb.length && !loser) return null; // the Toilet Bowl hasn't started and nobody owes anything yet
  const y = Number(season) + 1;
  const due = new Date(Date.UTC(y, 6, 1, 3, 59)); // June 30, 11:59 PM Eastern (the keeper deadline)
  const atRisk: Watch['atRisk'] = [];
  if (!loser) {
    const final = tb.find((g) => /final/i.test(g.label ?? ''));
    const opening = tb.filter((g) => g !== final);
    if (final && !final.final) atRisk.push({ people: final.a.people, stage: 'final', game: final }, { people: final.b.people, stage: 'final', game: final });
    else if (!final && opening.length && opening.every((g) => g.final && (g.winner === 'a' || g.winner === 'b')))
      // the opening round is over and next week's Final isn't posted yet: its losers meet in the Final
      for (const g of opening) atRisk.push({ people: (g.winner === 'a' ? g.b : g.a).people, stage: 'final', game: g });
    else if (!final) for (const g of opening.filter((x) => !x.final)) atRisk.push({ people: g.a.people, stage: 'opening', game: g }, { people: g.b.people, stage: 'opening', game: g });
  }
  return { season, task: hist?.punishment ?? null, due, dueLabel: `June 30, ${y}`, atRisk, loser, status: statuses?.[season] ?? null };
}

/** Whole days from now until the deadline (0 on the day, negative once it has passed). */
export const daysLeft = (w: Watch, now = Date.now()) => Math.ceil((w.due.getTime() - now) / 86400e3);

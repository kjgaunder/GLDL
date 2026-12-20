// Roster compliance and duplicate checks against the D1 limits. Counts are plain counts;
// limits are shown separately so a count over a limit reads as a real issue, not a ratio.
import type { SPlayer, SRoster } from './sleeper';

export const D1 = { active: 27, ir: 4, QB: 5, K: 3, DEF: 3 } as const;
export const IR_OK = new Set(['Out', 'IR', 'PUP', 'NA', 'DNR', 'Holdout', 'Doubtful']);

export type Spot = 'active' | 'ir' | 'taxi';
export interface PosCount { total: number; active: number; ir: number; taxi: number; ids: { id: string; spot: Spot }[] }
export interface RosterAudit { rosterId: number; active: number; ir: string[]; taxi: string[]; pos: Record<'QB' | 'K' | 'DEF', PosCount>; issues: string[]; duplicates: string[] }

const posOf = (players: Record<string, SPlayer> | undefined, id: string) => players?.[id]?.position ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '');

/**
 * Sleeper's `players` list already contains IR and taxi players, so each player is counted once,
 * in exactly one spot (IR wins over taxi if Sleeper ever lists both). Position limits count the active roster only:
 * IR and taxi slots don't count against them (league ruling, Dec 2026), so they're listed separately.
 */
export function auditRoster(r: SRoster, players: Record<string, SPlayer> | undefined, name: (id: string) => string = (x) => x): RosterAudit {
  const reserve = new Set(r.reserve ?? []), taxi = new Set(r.taxi ?? []);
  const all = [...new Set([...(r.players ?? []), ...reserve, ...taxi])];
  const listed = [...(r.players ?? [])];
  const duplicates = [...new Set(listed.filter((id, i) => listed.indexOf(id) !== i))];
  const spot = (id: string): Spot => (reserve.has(id) ? 'ir' : taxi.has(id) ? 'taxi' : 'active');
  const pos = {} as RosterAudit['pos'];
  for (const p of ['QB', 'K', 'DEF'] as const) {
    const ids = all.filter((id) => posOf(players, id) === p).map((id) => ({ id, spot: spot(id) }));
    pos[p] = { total: ids.length, active: ids.filter((x) => x.spot === 'active').length, ir: ids.filter((x) => x.spot === 'ir').length, taxi: ids.filter((x) => x.spot === 'taxi').length, ids };
  }
  const active = all.filter((id) => spot(id) === 'active').length;
  const issues: string[] = [];
  if (active > D1.active) issues.push(`${active} active players (D1 allows ${D1.active}).`);
  if (reserve.size > D1.ir) issues.push(`${reserve.size} players on IR (D1 allows ${D1.ir}).`);
  for (const id of reserve) { const st = players?.[id]?.injury_status; if (players && (!st || !IR_OK.has(st))) issues.push(`${name(id)} is on IR with ${st ? `a ${st} designation` : 'no injury designation'}, which doesn’t qualify.`); }
  for (const p of ['QB', 'K', 'DEF'] as const) {
    const counted = pos[p].active;
    const extra = [pos[p].ir ? `${pos[p].ir} on IR` : '', pos[p].taxi ? `${pos[p].taxi} on taxi` : ''].filter(Boolean).join(' and ');
    if (counted > D1[p]) issues.push(`${counted} ${p === 'DEF' ? 'defenses' : p === 'K' ? 'kickers' : 'QBs'} on the active roster (limit ${D1[p]}${extra ? `; ${extra} not counted` : ''}).`);
  }
  for (const d of duplicates) issues.push(`${name(d)} is listed twice on this roster in Sleeper’s data.`);
  return { rosterId: r.roster_id, active, ir: [...reserve], taxi: [...taxi], pos, issues, duplicates };
}

/** Players that appear on more than one roster. */
export function crossRosterDuplicates(rosters: SRoster[]) {
  const where = new Map<string, number[]>();
  for (const r of rosters) for (const id of new Set([...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])])) where.set(id, [...(where.get(id) ?? []), r.roster_id]);
  return [...where.entries()].filter(([, rs]) => rs.length > 1).map(([id, rs]) => ({ id, rosters: rs }));
}

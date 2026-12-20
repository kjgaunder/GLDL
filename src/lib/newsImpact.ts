// Turns a player's news into facts plus a separate, clearly estimated fantasy impact for GLDL.
// Facts come straight from Sleeper (status, injury, depth chart) or the ESPN headline. Impact is reasoning
// from GLDL rosters and the shared value model, and is always labeled as an estimate.
import type { SPlayer } from './sleeper';

export interface Owned { label: string; rid: number }
export type Severity = 'out' | 'doubtful' | 'questionable' | 'healthy' | 'unknown';

export function severity(p?: SPlayer): Severity {
  const s = (p?.injury_status ?? '').toLowerCase();
  if (!s) return p ? 'healthy' : 'unknown';
  if (/^(out|ir|pup|sus|na|dnr|cov)/.test(s)) return 'out';
  if (s.startsWith('doubt')) return 'doubtful';
  if (s.startsWith('quest')) return 'questionable';
  return 'unknown';
}

/** A factual one-line headline for a Sleeper player update, or null if there's nothing worth saying. */
export function factLine(p: SPlayer | undefined, name: string): string | null {
  if (!p) return null;
  const inj = p.injury_status ? `${p.injury_status}${p.injury_body_part ? ` (${p.injury_body_part})` : ''}` : null;
  if (inj) return `${name} listed ${inj}${p.injury_notes ? `: ${p.injury_notes}` : ''}`;
  if (p.injury_notes) return `${name}: ${p.injury_notes}`;
  return null; // a bare "news update" with no content is suppressed
}

export interface Impact {
  sev: Severity; summary: string;
  owner?: Owned; ownerStarter: boolean;
  replacements: { pid: string; value: number }[];     // owner's own bench options at the position
  teammates: { pid: string; owner?: Owned; depth: number | null; value: number }[]; // same NFL team and position
  pickups: { pid: string; value: number }[];          // free agents at the position worth a look
}

const pos = (p?: SPlayer) => (p?.fantasy_positions?.[0] ?? p?.position ?? '') as string;

/**
 * Who in GLDL this affects. `starterSet` is the set of players in each owner's best lineup by value, so
 * "starter" means the model would start him, not that he started last week.
 */
export function impactFor(pid: string, P: Record<string, SPlayer>, owned: Map<string, Owned>, value: (pid: string) => number, starterSet: Set<string>): Impact {
  const p = P[pid];
  const sev = severity(p);
  const position = pos(p);
  const owner = owned.get(pid);
  const ownerStarter = starterSet.has(pid);
  const sameRoster = owner ? [...owned.entries()].filter(([id, o]) => o.rid === owner.rid && id !== pid && pos(P[id]) === position).map(([id]) => ({ pid: id, value: value(id) })) : [];
  const replacements = sameRoster.filter((x) => !starterSet.has(x.pid) && severity(P[x.pid]) !== 'out').sort((a, b) => b.value - a.value).slice(0, 3);
  const teammates = p?.team ? Object.values(P).filter((x) => x.team === p.team && x.player_id !== pid && pos(x) === position && x.active !== false)
    .map((x) => ({ pid: x.player_id, owner: owned.get(x.player_id), depth: x.depth_chart_order ?? null, value: value(x.player_id) }))
    .sort((a, b) => (a.depth ?? 99) - (b.depth ?? 99) || b.value - a.value).slice(0, 4) : [];
  const pickups = Object.values(P).filter((x) => pos(x) === position && !owned.has(x.player_id) && x.team && x.active !== false && severity(x) !== 'out')
    .map((x) => ({ pid: x.player_id, value: value(x.player_id) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 3);
  const who = owner ? owner.label : 'no GLDL team';
  const summary =
    sev === 'out' ? (owner ? `${ownerStarter ? 'A likely starter' : 'A depth piece'} for ${who} is out. ${ownerStarter ? 'Plan a lineup replacement.' : 'Little lineup impact.'}` : `Unrostered in GLDL, so the effect is on his teammates.`)
    : sev === 'doubtful' ? `Doubtful usually means he sits. ${owner ? `${who} should line up a backup.` : ''}`
    : sev === 'questionable' ? `Questionable: check before kickoff. ${owner && ownerStarter ? `${who} may want a fallback ready.` : ''}`
    : owner ? `Affects ${who}${ownerStarter ? ', where he’s a likely starter' : ''}.` : 'Not on a GLDL roster; could be a pickup.';
  return { sev, summary: summary.trim(), owner, ownerStarter, replacements, teammates, pickups };
}

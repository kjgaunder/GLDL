// Lineup check (Dec 2026): starters worth a second look before kickoff — an empty spot, a player ruled out, on bye,
// or without an NFL team. Suggestions only; lineups are set in Sleeper. A player whose game has started is skipped,
// because nothing can change him any more.
import type { SPlayer } from './sleeper';
import type { Kick } from './weather';

export type IssueKind = 'empty' | 'out' | 'doubtful' | 'bye' | 'noteam';
export interface LineupIssue { slot: string; pid: string | null; kind: IssueKind; status?: string }

const OUT = new Set(['Out', 'IR', 'Sus', 'Suspended', 'PUP', 'NFI', 'COV', 'DNR']);
const isTeam = (pid: string) => /^[A-Z]{2,3}$/.test(pid);

/** When each NFL team plays this week: a time (ESPN), 'game' (a game but no exact time), or null (no game: bye).
 *  Without a schedule every answer is undefined, so nothing is called a bye. */
export function kickOf(kicks: Kick[] | undefined) {
  if (!kicks?.length) return () => undefined;
  const m = new Map<string, number | 'game'>();
  for (const k of kicks) { const t = k.source === 'espn' && k.when ? Date.parse(k.when) : NaN; const v = Number.isFinite(t) ? t : 'game'; m.set(k.home, v); m.set(k.away, v); }
  return (team: string): number | 'game' | null => (m.has(team) ? m.get(team)! : null);
}

export function lineupIssues(o: { starters: string[]; slots: string[]; players: Record<string, SPlayer>; kick: (team: string) => number | 'game' | null | undefined; now?: number }): LineupIssue[] {
  const now = o.now ?? Date.now();
  const out: LineupIssue[] = [];
  o.slots.forEach((slot, i) => {
    const pid = o.starters[i];
    if (!pid || pid === '0') { out.push({ slot, pid: null, kind: 'empty' }); return; }
    const p = isTeam(pid) ? undefined : o.players[pid];
    if (!isTeam(pid) && !p) return; // unknown player id: say nothing rather than guess
    const team = isTeam(pid) ? pid : p?.team ?? null;
    if (!team) { out.push({ slot, pid, kind: 'noteam' }); return; }
    const k = o.kick(team);
    if (typeof k === 'number' && k <= now) return; // his game has started: locked
    if (k === null) { out.push({ slot, pid, kind: 'bye' }); return; }
    const st = p?.injury_status ?? undefined;
    if (st && OUT.has(st)) out.push({ slot, pid, kind: 'out', status: st });
    else if (st === 'Doubtful') out.push({ slot, pid, kind: 'doubtful', status: st });
  });
  return out;
}

const SLOT: Record<string, string> = { SUPER_FLEX: 'superflex', FLEX: 'flex', REC_FLEX: 'WR/TE flex', WRRB_FLEX: 'WR/RB flex', DEF: 'defense' };
/** One sentence for the Home card, naming up to three starters. */
export function issueSentence(issues: LineupIssue[], name: (pid: string) => string): string {
  const why: Record<IssueKind, (x: LineupIssue) => string> = {
    empty: (x) => `your ${SLOT[x.slot] ?? x.slot} spot is empty`,
    out: (x) => `${name(x.pid!)} is ${x.status === 'IR' ? 'on IR' : x.status === 'Out' ? 'out' : `listed ${x.status}`}`,
    doubtful: (x) => `${name(x.pid!)} is doubtful`,
    bye: (x) => `${name(x.pid!)} is on bye`,
    noteam: (x) => `${name(x.pid!)} has no NFL team`,
  };
  const order: IssueKind[] = ['empty', 'out', 'bye', 'noteam', 'doubtful'];
  const list = [...issues].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, 3).map((x) => why[x.kind](x));
  const more = issues.length - list.length;
  const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] ?? '';
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}${more > 0 ? `, plus ${more} more` : ''}.`;
}

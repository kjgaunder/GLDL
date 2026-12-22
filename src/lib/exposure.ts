// NFL team exposure: how much of a fantasy lineup's points depend on each NFL team, and the NFL teams two
// opposing lineups share. Points are a projection before a player's game starts and real points after.
export interface ExpPlayer { pid: string; pos: string; nfl: string; pts: number; actual: boolean; missing?: boolean }
export interface ExpTeam { nfl: string; pts: number; share: number; players: ExpPlayer[] }

export function exposure(players: ExpPlayer[]): { total: number; teams: ExpTeam[] } {
  const total = players.reduce((s, p) => s + (p.missing ? 0 : Math.max(0, p.pts)), 0);
  const by = new Map<string, ExpPlayer[]>();
  for (const p of players) { if (!p.nfl) continue; by.set(p.nfl, [...(by.get(p.nfl) ?? []), p]); }
  const teams = [...by.entries()].map(([nfl, ps]) => { const pts = ps.reduce((s, p) => s + (p.missing ? 0 : Math.max(0, p.pts)), 0); return { nfl, pts, share: total ? pts / total : 0, players: ps.sort((a, b) => b.pts - a.pts) }; })
    .sort((a, b) => b.pts - a.pts || b.players.length - a.players.length);
  return { total, teams };
}

const PASS = ['WR', 'TE', 'RB'];
/** Plain notes for NFL teams both lineups use. `name(pid)` gives a short player name. */
export function sharedNotes(mine: ExpPlayer[], theirs: ExpPlayer[], name: (pid: string) => string): { nfl: string; theirs: ExpPlayer[]; note: string; generic: boolean }[] {
  const out: { nfl: string; theirs: ExpPlayer[]; note: string; generic: boolean }[] = [];
  const teams = new Set(mine.map((p) => p.nfl).filter((t) => t && theirs.some((q) => q.nfl === t)));
  for (const t of teams) {
    const a = mine.filter((p) => p.nfl === t), b = theirs.filter((p) => p.nfl === t);
    const qbA = a.find((p) => p.pos === 'QB'), qbB = b.find((p) => p.pos === 'QB');
    const ord = (x: ExpPlayer) => ['WR', 'TE', 'RB'].indexOf(x.pos);
    const recA = a.filter((p) => PASS.includes(p.pos)).sort((x, y) => ord(x) - ord(y)), recB = b.filter((p) => PASS.includes(p.pos)).sort((x, y) => ord(x) - ord(y));
    const notes: string[] = [];
    if (qbB && recA.length) notes.push(`A ${name(qbB.pid)} touchdown to ${name(recA[0].pid)} scores for both sides.`);
    if (qbA && recB.length) notes.push(`A ${name(qbA.pid)} touchdown to ${name(recB[0].pid)} scores for both sides.`);
    const runA = recA.find((p) => p.pos === 'RB');
    if (qbB && runA) notes.push(`A ${name(runA.pid)} rushing TD helps only you.`);
    const generic = !notes.length;
    if (generic) notes.push(`Big ${t} days help both lineups.`);
    out.push({ nfl: t, theirs: b, note: notes.join(' '), generic });
  }
  return out;
}

/** Defense vs offense: your DEF facing NFL teams the opponent starts (and the other way round). */
export function defenseClashes(mine: ExpPlayer[], theirs: ExpPlayer[], oppOf: (nfl: string) => string | null): string[] {
  const out: string[] = [];
  for (const d of mine.filter((p) => p.pos === 'DEF')) { const o = oppOf(d.nfl); const hit = o ? theirs.filter((p) => p.nfl === o) : []; if (hit.length) out.push(`Your ${d.nfl} defense plays ${o}, where they start ${hit.length} player${hit.length === 1 ? '' : 's'}.`); }
  for (const d of theirs.filter((p) => p.pos === 'DEF')) { const o = oppOf(d.nfl); const hit = o ? mine.filter((p) => p.nfl === o) : []; if (hit.length) out.push(`Their ${d.nfl} defense plays ${o}, where you start ${hit.length} player${hit.length === 1 ? '' : 's'}.`); }
  return out;
}

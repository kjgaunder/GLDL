// Home · Recent moves (4.4.10): the league's latest trades, waiver claims and free-agent moves, newest first.
// One line per team per day (a team that adds two players and drops two in one evening is one line, not four);
// a trade is one line for the whole trade. Commissioner fixes and the draft are not manager moves and are left out.
import { isManagerMove, type MoveEvent } from './moves';

export interface RecentMove {
  key: string; ts: number; kind: 'trade' | 'adds';
  /** a trade: every team in it, with what each received. adds: one team, what it added and what it dropped */
  teams: { rid: number; got: string[]; gone: string[] }[];
  /** the trade's id, for its page */
  id?: string; waiver: boolean;
}
const HALF_DAY = 432e5;

export function recentMoves(events: MoveEvent[], season: string, max = 8): RecentMove[] {
  const mine = events.filter((e) => e.season === season && isManagerMove(e) && e.kind !== 'commissioner' && e.ts > 1e11).sort((a, b) => b.ts - a.ts);
  const out: RecentMove[] = [];
  for (const e of mine) {
    if (e.kind === 'trade') {
      const rids = [...new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((r): r is number => r != null))];
      out.push({ key: `t${e.id}`, ts: e.ts, kind: 'trade', id: e.id, waiver: false, teams: rids.map((rid) => ({ rid, got: [...new Set(e.legs.filter((l) => l.to === rid).map((l) => l.asset))], gone: [...new Set(e.legs.filter((l) => l.from === rid).map((l) => l.asset))] })) });
      continue;
    }
    for (const rid of new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((r): r is number => r != null))) {
      const got = e.legs.filter((l) => l.to === rid).map((l) => l.asset), gone = e.legs.filter((l) => l.from === rid).map((l) => l.asset);
      // the same team's other pickups and cuts within half a day belong on its line
      const line = out.find((x) => x.kind === 'adds' && x.teams[0].rid === rid && x.ts - e.ts < HALF_DAY);
      if (line) { const t = line.teams[0]; for (const a of got) if (!t.got.includes(a)) t.got.push(a); for (const a of gone) if (!t.gone.includes(a)) t.gone.push(a); line.waiver = line.waiver || e.kind === 'waiver'; }
      else out.push({ key: `a${e.id}-${rid}`, ts: e.ts, kind: 'adds', waiver: e.kind === 'waiver', teams: [{ rid, got: [...got], gone: [...gone] }] });
    }
  }
  // a player added and cut again the same day is not news on either side
  for (const m of out) if (m.kind === 'adds') { const t = m.teams[0], both = t.got.filter((a) => t.gone.includes(a)); t.got = t.got.filter((a) => !both.includes(a)); t.gone = t.gone.filter((a) => !both.includes(a)); }
  return out.filter((m) => m.teams.some((t) => t.got.length || t.gone.length)).slice(0, max);
}

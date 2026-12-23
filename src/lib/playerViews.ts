// Player versions of the team features (league decision, Dec 2026): Impact, Lineup history, Rivalries and Return on
// investment, all from Sleeper lineups, results and transactions. Every number is per GLDL roster stint.
import type { AllData } from './allData';
import type { MoveEvent, WeekRoster } from './moves';
import type { Game, Side } from './model';

export interface Stint { season: string; roster: number; people: string[] }
export interface Impact { season: string; roster: number; people: string[]; share: number; pts: number; teamPts: number; starts: number; decided: number; withRec: [number, number]; withoutRec: [number, number] }
export interface LineupSeason { season: string; roster: number; people: string[]; weeks: number; starts: number; benchPts: number; benchedBig: number; longestStreak: number; firstStartWeek: number | null; firstWeek: number }
export interface Rival { people: string[]; games: number; pts: number; ppg: number; won: number; revenge: number }
export interface Investment { people: string[]; how: string; cost: string; from: string; to: string; starts: number; pts: number; ev: MoveEvent | null }

const peopleAt = (all: AllData, season: string, rid: number) => all.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === rid)?.people ?? [];
const gameOf = (all: AllData, w: WeekRoster) => all.games.find((g) => g.final && g.season === w.season && g.weeks.length === 1 && g.weeks[0] === w.week && (g.a.rosterId === w.roster || g.b.rosterId === w.roster));
const sides = (g: Game, rid: number): [Side, Side] => (g.a.rosterId === rid ? [g.a, g.b] : [g.b, g.a]);

export function playerViews(all: AllData, events: MoveEvent[], wr: WeekRoster[], pid: string) {
  const mine = wr.filter((w) => w.players.includes(pid)).sort((a, b) => a.season.localeCompare(b.season) || a.week - b.week);
  const key = (w: { season: string; roster: number }) => `${w.season}|${w.roster}`;
  const stints = [...new Map(mine.map((w) => [key(w), { season: w.season, roster: w.roster, people: peopleAt(all, w.season, w.roster) }])).values()];

  // Impact: his share of the team's starting points, wins he decided, and the team's record with and without him starting
  const impact: Impact[] = stints.map((s) => {
    const teamWeeks = wr.filter((w) => w.season === s.season && w.roster === s.roster);
    let pts = 0, teamPts = 0, starts = 0, decided = 0; const withR: [number, number] = [0, 0], withoutR: [number, number] = [0, 0];
    for (const w of teamWeeks) {
      const st = w.starters.includes(pid);
      for (const p of w.starters) if (p && p !== '0') teamPts += w.pp[p] ?? 0;
      const g = gameOf(all, w); const res = g ? (() => { const [me, op] = sides(g, w.roster); return me.points > op.points ? 0 : me.points < op.points ? 1 : -1; })() : -1;
      if (st) { pts += w.pp[pid] ?? 0; starts++; if (res === 0 || res === 1) withR[res]++; if (g && res === 0) { const [me, op] = sides(g, w.roster); if ((w.pp[pid] ?? 0) > me.points - op.points) decided++; } }
      else if (w.players.includes(pid) && (res === 0 || res === 1)) withoutR[res]++;
    }
    return { ...s, share: teamPts ? pts / teamPts : 0, pts, teamPts, starts, decided, withRec: withR, withoutRec: withoutR };
  }).filter((x) => x.starts || x.withoutRec[0] + x.withoutRec[1]);

  // Lineup history: starts, benched points, streaks, and how long he waited for his first start
  const lineup: LineupSeason[] = stints.map((s) => {
    const ws = mine.filter((w) => w.season === s.season && w.roster === s.roster);
    let run = 0, longest = 0, benchPts = 0, benchedBig = 0; let first: number | null = null;
    for (const w of ws) {
      if (w.starters.includes(pid)) { run++; longest = Math.max(longest, run); if (first == null) first = w.week; }
      else { run = 0; const v = w.pp[pid] ?? 0; benchPts += v; if (v >= 15) benchedBig++; }
    }
    return { ...s, weeks: ws.length, starts: ws.filter((w) => w.starters.includes(pid)).length, benchPts, benchedBig, longestStreak: longest, firstStartWeek: first, firstWeek: ws[0]?.week ?? 0 };
  });

  // Rivalries: points against each manager, and revenge games against people who once had him
  const owners = new Set(stints.flatMap((s) => s.people));
  const byOpp = new Map<string, Rival>();
  for (const w of mine.filter((x) => x.starters.includes(pid))) {
    const g = gameOf(all, w); if (!g) continue;
    const [me, op] = sides(g, w.roster); const k = op.people.join('+');
    const r = byOpp.get(k) ?? { people: op.people, games: 0, pts: 0, ppg: 0, won: 0, revenge: 0 };
    r.games++; r.pts += w.pp[pid] ?? 0; if (me.points > op.points) r.won++;
    if (op.people.some((p) => owners.has(p)) && !me.people.some((p) => op.people.includes(p))) r.revenge++;
    byOpp.set(k, r);
  }
  const rivals = [...byOpp.values()].map((r) => ({ ...r, ppg: r.games ? r.pts / r.games : 0 })).sort((a, b) => b.ppg - a.ppg);

  // Return on investment: how each manager got him, what it cost, and what he gave them in starting lineups
  const evs = events.filter((e) => e.legs.some((l) => l.asset === `player:${pid}`));
  const invest: Investment[] = [];
  const byPeople = new Map<string, Stint[]>();
  for (const s of stints) { const k = s.people.join('+'); byPeople.set(k, [...(byPeople.get(k) ?? []), s]); }
  for (const [k, ss] of byPeople) {
    const ppl = k.split('+');
    const got = [...evs].reverse().find((e) => e.legs.some((l) => l.asset === `player:${pid}` && l.to != null && peopleAt(all, e.season, l.to).some((p) => ppl.includes(p)))) ?? null;
    const how = !got ? 'On the roster when the Sleeper data starts' : got.kind === 'draft' ? `Drafted ${got.draft ? `${got.draft.round}.${String(((got.draft.pickNo - 1) % (all.seasons.find((x) => x.season === got.season)?.teams.length || 10)) + 1).padStart(2, '0')}` : ''} in ${got.season}` : got.kind === 'import' ? 'Startup roster (2021)' : got.kind === 'supplemental' ? 'Supplemental draft (2026)' : got.kind === 'trade' ? `Trade, ${got.season}` : got.kind === 'waiver' ? `Waiver claim, ${got.season}` : got.kind === 'free_agent' ? `Free agent, ${got.season}` : `${got.kind}, ${got.season}`;
    const cost = !got ? '—' : got.kind === 'trade' ? `${got.legs.filter((l) => l.from != null && peopleAt(all, got.season, l.from).some((p) => ppl.includes(p))).length} asset(s) sent` : got.kind === 'draft' ? `Pick ${got.draft?.pickNo ?? ''}` : got.kind === 'waiver' || got.kind === 'free_agent' ? 'A roster spot' : '—';
    const ws = mine.filter((w) => ss.some((s) => s.season === w.season && s.roster === w.roster));
    const st = ws.filter((w) => w.starters.includes(pid));
    invest.push({ people: ppl, how, cost, from: `${ws[0]?.season} Wk ${ws[0]?.week}`, to: `${ws[ws.length - 1]?.season} Wk ${ws[ws.length - 1]?.week}`, starts: st.length, pts: st.reduce((t, w) => t + (w.pp[pid] ?? 0), 0), ev: got });
  }
  invest.sort((a, b) => a.from.localeCompare(b.from));
  return { impact, lineup, rivals, invest };
}

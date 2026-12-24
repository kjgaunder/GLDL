// A player's GLDL career (league decision, Dec 2026): every season on every roster, what each manager got from him and
// who he plays well against, all from Sleeper lineups, results and transactions. The regular season and the playoffs are
// counted apart, and a two-week playoff round (2022–2025) counts as one result.
import { pickLabel } from './moves';
import type { AllData } from './allData';
import type { MoveEvent, WeekRoster } from './moves';
import { regularWeeks, type Game, type Side } from './model';
import { lineageOf } from './stories';

/** Starts, points and results in one part of a season (regular season or championship bracket). */
export interface Part { starts: number; pts: number; teamPts: number; share: number; withRec: [number, number]; withoutRec: [number, number]; /** wins by fewer points than he scored */ decided: number }
export interface SeasonLine {
  season: string; roster: number; people: string[]; weeks: number; /** of those, regular-season weeks */ regWeeks: number; starts: number; total: number; started: number; benchPts: number; benchedBig: number; /** bench weeks with no points */ out: number;
  longestStreak: number; firstStartWeek: number | null; firstWeek: number; reg: Part; post: Part | null;
}
export interface Rival { people: string[]; starts: number; pts: number; ppg: number; games: number; won: number; revenge: number }
export interface Investment { people: string[]; how: string; cost: string; from: string; to: string; starts: number; pts: number; share: number; ev: MoveEvent | null }

const peopleAt = (all: AllData, season: string, rid: number) => all.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === rid)?.people ?? [];
const stampOf = (x: Investment) => { const [s, , w] = x.to.split(' '); return Number(s) * 100 + Number(w); };
const sides = (g: Game, rid: number): [Side, Side] => (g.a.rosterId === rid ? [g.a, g.b] : [g.b, g.a]);

export function playerViews(all: AllData, events: MoveEvent[], wr: WeekRoster[], pid: string) {
  const mine = wr.filter((w) => w.players.includes(pid)).sort((a, b) => a.season.localeCompare(b.season) || a.week - b.week);
  const key = (w: { season: string; roster: number }) => `${w.season}|${w.roster}`;
  const stints = [...new Map(mine.map((w) => [key(w), { season: w.season, roster: w.roster, people: peopleAt(all, w.season, w.roster) }])).values()];
  const gamesOf = (season: string, rid: number) => all.games.filter((g) => g.final && g.season === season && (g.a.rosterId === rid || g.b.rosterId === rid));

  const seasons: SeasonLine[] = stints.map((s) => {
    const sd = all.seasons.find((x) => x.season === s.season), regW = sd ? regularWeeks(sd.league) : 14;
    const team = new Map(wr.filter((w) => w.season === s.season && w.roster === s.roster).map((w) => [w.week, w])), ws = mine.filter((w) => key(w) === key(s));
    const part = (games: Game[]): Part => {
      const o: Part = { starts: 0, pts: 0, teamPts: 0, share: 0, withRec: [0, 0], withoutRec: [0, 0], decided: 0 };
      for (const g of games) {
        const wks = g.weeks.map((w) => team.get(w)).filter((w): w is WeekRoster => !!w), [me, op] = sides(g, s.roster), res = me.points > op.points ? 0 : me.points < op.points ? 1 : -1;
        const st = wks.filter((w) => w.starters.includes(pid)), pts = st.reduce((t, w) => t + (w.pp[pid] ?? 0), 0);
        for (const w of wks) for (const p of w.starters) if (p && p !== '0') o.teamPts += w.pp[p] ?? 0;
        o.starts += st.length; o.pts += pts;
        if (st.length) { if (res >= 0) o.withRec[res as 0 | 1]++; if (res === 0 && pts > me.points - op.points) o.decided++; }
        else if (res >= 0 && wks.some((w) => w.players.includes(pid))) o.withoutRec[res as 0 | 1]++;
      }
      o.share = o.teamPts ? o.pts / o.teamPts : 0; return o;
    };
    const gs = gamesOf(s.season, s.roster), post = part(gs.filter((g) => g.type === 'playoff' && g.weeks.some((w) => ws.some((x) => x.week === w))));
    let run = 0, longest = 0, benchPts = 0, benchedBig = 0, out = 0; let first: number | null = null;
    for (const w of ws) {
      const v = w.pp[pid] ?? 0;
      if (w.starters.includes(pid)) { run++; longest = Math.max(longest, run); first ??= w.week; } else { run = 0; benchPts += v; if (v >= 15) benchedBig++; if (v === 0) out++; }
    }
    const started = ws.filter((w) => w.starters.includes(pid));
    return { ...s, weeks: ws.length, regWeeks: ws.filter((w) => w.week <= regW).length, starts: started.length, total: ws.reduce((t, w) => t + (w.pp[pid] ?? 0), 0), started: started.reduce((t, w) => t + (w.pp[pid] ?? 0), 0), benchPts, benchedBig, out, longestStreak: longest, firstStartWeek: first, firstWeek: ws[0]?.week ?? 0,
      reg: part(gs.filter((g) => g.type === 'regular' && g.weeks[0] <= regW)), post: post.starts || post.withoutRec[0] + post.withoutRec[1] ? post : null };
  }).reverse();

  // Rivalries: points against each manager, and revenge games against people who once had him
  const owners = new Set(stints.flatMap((s) => s.people)), byOpp = new Map<string, Rival & { ids: Set<string> }>();
  for (const w of mine.filter((x) => x.starters.includes(pid))) {
    const g = gamesOf(w.season, w.roster).find((x) => x.weeks.includes(w.week)); if (!g) continue;
    const [me, op] = sides(g, w.roster), k = op.people.join('+'), r = byOpp.get(k) ?? { people: op.people, starts: 0, pts: 0, ppg: 0, games: 0, won: 0, revenge: 0, ids: new Set<string>() };
    r.starts++; r.pts += w.pp[pid] ?? 0;
    if (!r.ids.has(g.id)) { r.ids.add(g.id); r.games++; if (me.points > op.points) r.won++; if (op.people.some((p) => owners.has(p)) && !me.people.some((p) => op.people.includes(p))) r.revenge++; }
    byOpp.set(k, r);
  }
  const rivals: Rival[] = [...byOpp.values()].map(({ ids: _, ...r }) => ({ ...r, ppg: r.starts ? r.pts / r.starts : 0 })).sort((a, b) => b.ppg - a.ppg);

  // What each manager got: how he arrived, what he cost, and what he gave them in starting lineups
  const evs = events.filter((e) => e.legs.some((l) => l.asset === `player:${pid}`));
  const byPeople = new Map<string, typeof stints>();
  for (const s of stints) { const k = s.people.join('+'); byPeople.set(k, [...(byPeople.get(k) ?? []), s]); }
  const career = mine.reduce((t, w) => t + (w.starters.includes(pid) ? w.pp[pid] ?? 0 : 0), 0);
  const invest: Investment[] = [...byPeople].map(([k, ss]) => {
    const ppl = k.split('+');
    const got = [...evs].reverse().find((e) => e.legs.some((l) => l.asset === `player:${pid}` && l.to != null && peopleAt(all, e.season, l.to).some((p) => ppl.includes(p)))) ?? null;
    // a manager who took over a team got everyone who was already on it
    const before = !got ? lineageOf(all, ss[0].season, ss[0].roster)[0] : undefined;
    const how = !got ? (before && ss[0].season !== '2022' ? 'Came with the team when it changed hands' : 'On the roster when the Sleeper data starts (2022)') : got.kind === 'draft' ? `Drafted ${got.draft ? pickLabel(got.draft) : ''} in ${got.season}` : got.kind === 'import' ? 'Startup roster (2021)' : got.kind === 'expansion' ? 'Supplemental draft (2026)' : got.kind === 'trade' ? `Trade, ${got.season}` : got.kind === 'waiver' ? `Waiver claim, ${got.season}` : got.kind === 'free_agent' ? `Free agent, ${got.season}` : `${got.season}`;
    const sent = got?.kind === 'trade' ? got.legs.filter((l) => l.from != null && peopleAt(all, got.season, l.from).some((p) => ppl.includes(p))).length : 0;
    const cost = !got ? '' : got.kind === 'trade' ? `${sent} ${sent === 1 ? 'player or pick' : 'players or picks'} sent` : got.kind === 'waiver' || got.kind === 'free_agent' ? 'a roster spot' : '';
    const ws = mine.filter((w) => ss.some((s) => key(s) === key(w))), st = ws.filter((w) => w.starters.includes(pid)), pts = st.reduce((t, w) => t + (w.pp[pid] ?? 0), 0);
    return { people: ppl, how, cost, from: `${ws[0]?.season} Wk ${ws[0]?.week}`, to: `${ws[ws.length - 1]?.season} Wk ${ws[ws.length - 1]?.week}`, starts: st.length, pts, share: career ? pts / career : 0, ev: got };
  }).sort((a, b) => stampOf(b) - stampOf(a));
  const top = mine.filter((w) => w.starters.includes(pid)).sort((a, b) => (b.pp[pid] ?? 0) - (a.pp[pid] ?? 0))[0];
  return { seasons, rivals, invest, career, best: top && (top.pp[pid] ?? 0) > 0 ? { pts: top.pp[pid], season: top.season, week: top.week, people: peopleAt(all, top.season, top.roster) } : null };
}

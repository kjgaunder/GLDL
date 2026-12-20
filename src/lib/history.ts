import { dp } from './format';
// History aggregation: per-manager records, head-to-head and the record book.
import { HISTORY, type HistSeason } from '../data/history';
import { PEOPLE, type PersonId } from '../data/league';
import type { Game, Team } from './model';

export interface ManagerLine {
  person: PersonId; seasons: string[]; wins: number; losses: number; ties: number; pf: number; knownPfSeasons: number;
  titles: string[]; runnerUps: string[]; bottoms: string[]; playoffW: number; playoffL: number; jointSeasons: string[];
}

/** Season-level rows: PDF for completed seasons, live Sleeper teams for the season in progress. */
export function seasonRows(live?: { season: string; teams: Team[] }): HistSeason[] {
  if (!live) return HISTORY;
  return HISTORY.map((h) => {
    if (h.season !== live.season) return h;
    const standings = live.teams.map((t) => ({ rank: null, people: t.people, team: t.teamName, wins: t.wins, losses: t.losses, pf: t.pf, division: (t.division ?? undefined) as 1 | 2 | undefined }));
    return { ...h, standings, source: 'Sleeper (live)' };
  });
}

export function allTime(rows: HistSeason[], games: Game[], liveChampion?: { season: string; people: PersonId[] }): ManagerLine[] {
  const m = new Map<PersonId, ManagerLine>();
  const get = (p: PersonId) => {
    if (!m.has(p)) m.set(p, { person: p, seasons: [], wins: 0, losses: 0, ties: 0, pf: 0, knownPfSeasons: 0, titles: [], runnerUps: [], bottoms: [], playoffW: 0, playoffL: 0, jointSeasons: [] });
    return m.get(p)!;
  };
  for (const s of rows) {
    for (const r of s.standings) for (const p of r.people) {
      const l = get(p);
      l.seasons.push(s.season);
      if (r.people.length > 1) l.jointSeasons.push(s.season);
      if (r.wins != null) { l.wins += r.wins; l.losses += r.losses ?? 0; }
      if (r.pf != null) { l.pf += r.pf; l.knownPfSeasons++; }
    }
    for (const c of s.champions) for (const p of c.people) get(p).titles.push(s.season);
    s.runnerUp?.people.forEach((p) => get(p).runnerUps.push(s.season));
    s.bottom?.people.forEach((p) => get(p).bottoms.push(s.season));
  }
  if (liveChampion) for (const p of liveChampion.people) { const l = get(p); if (!l.titles.includes(liveChampion.season)) l.titles.push(liveChampion.season); }
  for (const g of games) {
    if (g.type !== 'playoff' || !g.final || !g.winner || g.winner === 'tie') continue;
    const w = g.winner === 'a' ? g.a : g.b, l = g.winner === 'a' ? g.b : g.a;
    w.people.forEach((p) => get(p).playoffW++);
    l.people.forEach((p) => get(p).playoffL++);
  }
  return [...m.values()].sort((a, b) => b.titles.length - a.titles.length || pct(b) - pct(a));
}
export const pct = (l: { wins: number; losses: number; ties: number }) => { const g = l.wins + l.losses + l.ties; return g ? (l.wins + l.ties / 2) / g : 0; };

export interface H2H { games: Game[]; reg: [number, number, number]; post: [number, number, number]; pfA: number; pfB: number }

/** Games where person a faced person b. Joint teams count for each co-manager. */
export function headToHead(a: PersonId, b: PersonId, games: Game[]): H2H {
  const out: Game[] = [];
  const reg: [number, number, number] = [0, 0, 0], post: [number, number, number] = [0, 0, 0];
  let pfA = 0, pfB = 0;
  for (const g of games) {
    let mine, theirs;
    if (g.a.people.includes(a) && g.b.people.includes(b)) { mine = g.a; theirs = g.b; }
    else if (g.b.people.includes(a) && g.a.people.includes(b)) { mine = g.b; theirs = g.a; }
    else continue;
    out.push(g);
    if (!g.final) continue;
    pfA += mine.points; pfB += theirs.points;
    const bucket = g.type === 'regular' ? reg : post;
    if (mine.points > theirs.points) bucket[0]++; else if (mine.points < theirs.points) bucket[1]++; else bucket[2]++;
  }
  out.sort((x, y) => x.season.localeCompare(y.season) || x.weeks[0] - y.weeks[0]);
  return { games: out, reg, post, pfA, pfB };
}

export interface RecordEntry { label: string; value: string; who: string; game?: Game; season?: string; detail?: string }

export function recordBook(games: Game[], rows: HistSeason[], name: (p: PersonId[]) => string, limit = 10) {
  const single = games.filter((g) => g.final && g.weeks.length === 1);
  const sides = single.flatMap((g) => [{ g, s: g.a, o: g.b }, { g, s: g.b, o: g.a }]);
  const best = <T,>(arr: T[], f: (x: T) => number) => [...arr].sort((x, y) => f(y) - f(x));
  const scoring = best(sides, (x) => x.s.points);
  const res = (s: { points: number }, o: { points: number }) => (s.points > o.points ? 'won vs' : s.points < o.points ? 'lost to' : 'tied');
  const wl = (g: Game) => (g.a.points >= g.b.points ? [g.a, g.b] : [g.b, g.a]);
  const out: Record<string, RecordEntry[]> = {};
  const fmtG = (g: Game) => `${g.season} Wk ${g.weeks.join('–')}${g.type !== 'regular' ? ` · ${g.label ?? g.type}` : ''}`;
  out['Highest single-week score'] = scoring.slice(0, limit).map((x) => ({ label: fmtG(x.g), value: x.s.points.toFixed(dp()), who: name(x.s.people), game: x.g, detail: `${res(x.s, x.o)} ${name(x.o.people)} (${x.o.points.toFixed(dp())})` }));
  out['Lowest single-week score'] = [...scoring].reverse().filter((x) => x.s.points > 0).slice(0, limit).map((x) => ({ label: fmtG(x.g), value: x.s.points.toFixed(dp()), who: name(x.s.people), game: x.g, detail: `${res(x.s, x.o)} ${name(x.o.people)} (${x.o.points.toFixed(dp())})` }));
  const losers = sides.filter((x) => x.s.points < x.o.points), winners = sides.filter((x) => x.s.points > x.o.points);
  out['Most points in a loss'] = best(losers, (x) => x.s.points).slice(0, limit).map((x) => ({ label: fmtG(x.g), value: x.s.points.toFixed(dp()), who: name(x.s.people), game: x.g, detail: `lost to ${name(x.o.people)} (${x.o.points.toFixed(dp())})` }));
  out['Fewest points in a win'] = [...best(winners, (x) => x.s.points)].reverse().filter((x) => x.s.points > 0).slice(0, limit).map((x) => ({ label: fmtG(x.g), value: x.s.points.toFixed(dp()), who: name(x.s.people), game: x.g, detail: `beat ${name(x.o.people)} (${x.o.points.toFixed(dp())})` }));
  const combined = single.map((g) => ({ g, c: g.a.points + g.b.points }));
  out['Highest combined score'] = best(combined, (x) => x.c).slice(0, limit).map(({ g, c }) => ({ label: fmtG(g), value: c.toFixed(dp()), who: (() => { const [w, l] = wl(g); return g.a.points === g.b.points ? `${name(g.a.people)} tied ${name(g.b.people)}` : `Winner ${name(w.people)} · Loser ${name(l.people)}`; })(), game: g, detail: (() => { const [w, l] = wl(g); return `${w.points.toFixed(dp())}–${l.points.toFixed(dp())}`; })() }));
  // Margins in whole hundredths so floating-point noise can't reorder close games.
  const margins = single.map((g) => ({ g, m: Math.abs(Math.round(g.a.points * 100) - Math.round(g.b.points * 100)) / 100 }));
  out['Biggest blowouts'] = best(margins, (x) => x.m).slice(0, limit).map(({ g, m }) => { const [w, l] = wl(g); return { label: fmtG(g), value: `+${m.toFixed(dp())}`, who: `Winner ${name(w.people)}`, game: g, detail: `${w.points.toFixed(dp())}–${l.points.toFixed(dp())} · Loser ${name(l.people)}` }; });
  out['Closest games'] = [...margins].sort((x, y) => x.m - y.m).slice(0, limit).map(({ g, m }) => { const [w, l] = wl(g); return { label: fmtG(g), value: m === 0 ? 'Tie' : `+${m.toFixed(dp())}`, who: m === 0 ? `${name(w.people)} tied ${name(l.people)}` : `Winner ${name(w.people)}`, game: g, detail: `${w.points.toFixed(dp())}–${l.points.toFixed(dp())}${m === 0 ? '' : ` · Loser ${name(l.people)}`}` }; });

  // Regular-season streaks by manager, chronological across seasons (gaps from missing data break streaks).
  const seq = new Map<PersonId, { r: 'W' | 'L' | 'T'; g: Game }[]>();
  for (const g of [...games].filter((g) => g.type === 'regular' && g.final).sort((x, y) => x.season.localeCompare(y.season) || x.weeks[0] - y.weeks[0])) {
    for (const [s, o] of [[g.a, g.b], [g.b, g.a]] as const) for (const p of s.people) {
      const r = s.points > o.points ? 'W' : s.points < o.points ? 'L' : 'T';
      seq.set(p, [...(seq.get(p) ?? []), { r, g }]);
    }
  }
  const streaks = (kind: 'W' | 'L') => {
    const res: RecordEntry[] = [];
    for (const [p, list] of seq) {
      let run = 0, bestRun = 0, endAt: Game | undefined, startAt: Game | undefined, curStart: Game | undefined;
      for (const x of list) { if (x.r === kind) { if (!run) curStart = x.g; run++; if (run > bestRun) { bestRun = run; endAt = x.g; startAt = curStart; } } else run = 0; }
      if (bestRun) res.push({ label: startAt && endAt ? `${fmtG(startAt)} → ${fmtG(endAt)}` : '', value: String(bestRun), who: name([p]), game: endAt });
    }
    return res.sort((a, b) => +b.value - +a.value).slice(0, limit);
  };
  out['Longest winning streaks'] = streaks('W');
  out['Longest losing streaks'] = streaks('L');

  const seasonLines = rows.flatMap((s) => s.standings.filter((r) => r.pf != null).map((r) => ({ s, r })));
  out['Most Points For in a season'] = best(seasonLines, (x) => x.r.pf!).slice(0, limit).map(({ s, r }) => ({ label: `${s.season} regular season`, value: r.pf!.toFixed(dp()), who: name(r.people), season: s.season, detail: `${r.wins}-${r.losses}` }));
  const wp = (r: { wins: number | null; losses: number | null }) => (r.wins ?? 0) / Math.max(1, (r.wins ?? 0) + (r.losses ?? 0));
  out['Best regular-season record'] = best(seasonLines, (x) => wp(x.r) + x.r.pf! / 1e7).slice(0, limit).map(({ s, r }) => ({ label: `${s.season}`, value: `${r.wins}-${r.losses}`, who: name(r.people), season: s.season, detail: `${r.pf!.toFixed(dp())} PF` }));
  return out;
}

export const peopleSorted = () => [...PEOPLE].sort((a, b) => Number(!!a.former) - Number(!!b.former) || a.name.localeCompare(b.name));

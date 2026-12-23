// GLDL trivia (Dec 2026 refinement): questions written from the league's real history and Sleeper results. A daily
// set is the same for everyone (seeded by the date in Detroit); practice rounds are random. Every answer has a
// one-line explanation and a link to where it comes from.
import type { HistSeason } from '../data/history';
import type { PersonId } from '../data/league';
import { allTime, recordBook, type NoGameScore } from './history';
import type { Game } from './model';
import type { MoveEvent, WeekRoster } from './moves';
import { mulberry32, type Rng } from './schedule';

export interface Question { id: string; q: string; options: string[]; answer: number; why: string; to?: string }
export interface TriviaInput {
  rows: HistSeason[]; games: Game[]; extra?: NoGameScore[];
  name: (p: PersonId[]) => string;
  wr?: WeekRoster[]; player?: (pid: string) => string;
  /** trades and drafts, and who had a roster in a season (for the trade and draft questions) */
  events?: MoveEvent[]; team?: (season: string, roster: number) => PersonId[] | undefined;
}

const shuffle = <T,>(xs: T[], r: Rng) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = <T,>(xs: T[], r: Rng) => xs[Math.floor(r() * xs.length)];
const key = (p: PersonId[]) => [...p].sort().join('&');
const fmt = (x: number) => (Math.round(x * 100) / 100).toFixed(2).replace(/\.?0+$/, '');

/** A question with one right answer among up to three others; null when there aren't enough real options. */
function mc(id: string, q: string, right: string, wrong: string[], why: string, r: Rng, to?: string): Question | null {
  const others = shuffle([...new Set(wrong.filter((w) => w !== right))], r).slice(0, 3);
  if (others.length < 1) return null;
  const options = shuffle([right, ...others], r);
  return { id, q, options, answer: options.indexOf(right), why, to };
}

type Gen = (I: TriviaInput, r: Rng) => Question | null;

const seasonPeople = (s: HistSeason) => s.standings.map((x) => x.people).filter((p) => p.length);

const GENS: Gen[] = [
  // champions
  (I, r) => {
    const s = pick(I.rows.filter((x) => x.champions.length), r); if (!s) return null;
    const right = s.champions.map((c) => I.name(c.people)).join(' and ');
    const wrong = seasonPeople(s).filter((p) => !s.champions.some((c) => key(c.people) === key(p))).map(I.name);
    return mc(`champ-${s.season}`, `Who won the ${s.season} GLDL title?`, right, wrong, `${right} ${s.champions.length > 1 ? 'shared' : 'won'} the ${s.season} championship.`, r, '/hall');
  },
  // runner-up
  (I, r) => {
    const s = pick(I.rows.filter((x) => x.runnerUp), r); if (!s?.runnerUp) return null;
    const right = I.name(s.runnerUp.people);
    const wrong = seasonPeople(s).filter((p) => key(p) !== key(s.runnerUp!.people) && !s.champions.some((c) => key(c.people) === key(p))).map(I.name);
    return mc(`ru-${s.season}`, `Who lost the ${s.season} Championship?`, right, wrong, `${right} finished second in ${s.season}.`, r, '/hall');
  },
  // the Toilet Bowl
  (I, r) => {
    const s = pick(I.rows.filter((x) => x.bottom), r); if (!s?.bottom) return null;
    const right = I.name(s.bottom.people);
    const wrong = seasonPeople(s).filter((p) => key(p) !== key(s.bottom!.people)).map(I.name);
    return mc(`tb-${s.season}`, `Who finished last in ${s.season}?`, right, wrong, `${right}: ${s.bottom.label}.`, r, '/hall');
  },
  // the points leader of a season
  (I, r) => {
    const s = pick(I.rows.filter((x) => x.standings.filter((y) => y.pf != null).length >= 4), r); if (!s) return null;
    const known = s.standings.filter((y) => y.pf != null);
    const top = known.reduce((a, b) => (b.pf! > a.pf! ? b : a));
    const right = I.name(top.people);
    return mc(`pf-${s.season}`, `Who scored the most regular-season points in ${s.season}?`, right, known.filter((y) => y !== top).map((y) => I.name(y.people)), `${right} scored ${fmt(top.pf!)} points.`, r, `/explore/season/${s.season}`);
  },
  // the all-time weekly record
  (I, r) => {
    const book = recordBook(I.games, I.rows.filter((x) => x.coverage !== 'partial'), (p) => I.name(p), 1, I.extra ?? []);
    const e = book['Highest single-week score']?.[0]; if (!e) return null;
    const v = Number(e.value.replace(/,/g, '')); if (!v) return null;
    const right = String(Math.round(v));
    const wrong = [v - 24, v - 13, v + 11, v - 37].map((x) => String(Math.round(x)));
    return mc('rec-high', 'The GLDL record for points in one week is closest to…', right, wrong, `${e.who} scored ${e.value} (${e.label}).`, r, '/explore/records');
  },
  // the longest winning streak
  (I, r) => {
    const book = recordBook(I.games, I.rows.filter((x) => x.coverage !== 'partial'), (p) => I.name(p), 4, I.extra ?? []);
    const list = book['Longest winning streaks'] ?? []; if (list.length < 2) return null;
    const right = list[0].who;
    const people = [...new Set(I.rows.flatMap(seasonPeople).map(I.name))];
    return mc('rec-streak', 'Who holds the GLDL record for the longest winning streak?', right, people, `${right}: ${list[0].value} straight wins (${list[0].label}).`, r, '/explore/records');
  },
  // most career wins
  (I, r) => {
    const lines = allTime(I.rows, I.games).filter((l) => l.seasons.length >= 2).sort((a, b) => b.wins - a.wins);
    if (lines.length < 4 || lines[0].wins === lines[1].wins) return null;
    const right = I.name([lines[0].person]);
    return mc('wins', 'Which manager has the most regular-season wins in GLDL history?', right, lines.slice(1, 7).map((l) => I.name([l.person])), `${right} has ${lines[0].wins} wins.`, r, '/explore/managers#alltime');
  },
  // who won a real game
  (I, r) => {
    const gs = I.games.filter((g) => g.final && g.type === 'regular' && g.a.points !== g.b.points);
    const g = pick(gs, r); if (!g) return null;
    const [w, l] = g.a.points > g.b.points ? [g.a, g.b] : [g.b, g.a];
    const right = I.name(w.people);
    return mc(`game-${g.id}`, `${g.season} Week ${g.weeks[0]}: who won ${I.name(g.a.people)} vs ${I.name(g.b.people)}?`, right, [I.name(l.people)], `${right} won ${fmt(w.points)} to ${fmt(l.points)}.`, r, `/scores?season=${g.season}&week=${g.weeks[0]}`);
  },
  // biggest score of a season
  (I, r) => {
    const seasons = [...new Set(I.games.filter((g) => g.final).map((g) => g.season))];
    const s = pick(seasons, r); if (!s) return null;
    const sides = I.games.filter((g) => g.season === s && g.final && g.weeks.length === 1).flatMap((g) => [{ x: g.a, w: g.weeks[0] }, { x: g.b, w: g.weeks[0] }]);
    if (sides.length < 8) return null;
    const best = sides.reduce((a, b) => (b.x.points > a.x.points ? b : a));
    const right = I.name(best.x.people);
    return mc(`hi-${s}`, `Who put up the biggest single-week score of ${s}?`, right, [...new Set(sides.map((x) => I.name(x.x.people)))], `${right} scored ${fmt(best.x.points)} in Week ${best.w}.`, r, `/explore/records?tab=scores&season=${s}`);
  },
  // the top player of a week (needs lineups and player names)
  (I, r) => {
    if (!I.wr?.length || !I.player) return null;
    const weeks = [...new Set(I.wr.map((w) => `${w.season}|${w.week}`))];
    for (let tries = 0; tries < 6; tries++) {
      const k = pick(weeks, r); const [season, week] = k.split('|');
      const rows = I.wr.filter((w) => w.season === season && w.week === +week);
      const starts = rows.flatMap((w) => w.starters.filter((p) => p && p !== '0').map((p) => ({ p, pts: w.pp[p] ?? 0 }))).sort((a, b) => b.pts - a.pts);
      if (starts.length < 8 || starts[0].pts <= 0 || starts[0].pts === starts[1].pts) continue;
      const right = I.player(starts[0].p);
      return mc(`pow-${k}`, `Who was the highest-scoring GLDL starter in ${season} Week ${week}?`, right, starts.slice(1, 9).map((x) => I.player!(x.p)), `${right} scored ${fmt(starts[0].pts)} points.`, r, `/explore/player/${starts[0].p}`);
    }
    return null;
  },
  // the most trades in a season (only when one team clearly made the most)
  (I, r) => {
    if (!I.events || !I.team) return null;
    const by = new Map<string, Map<number, number>>();
    for (const e of I.events) if (e.kind === 'trade') {
      const m = by.get(e.season) ?? new Map<number, number>();
      new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null)).forEach((x) => m.set(x, (m.get(x) ?? 0) + 1));
      by.set(e.season, m);
    }
    const ok = [...by].map(([season, m]) => [season, [...m].sort((a, b) => b[1] - a[1])] as const).filter(([, l]) => l.length >= 3 && l[0][1] > l[1][1]);
    const got = pick(ok, r); if (!got) return null;
    const team = I.team; const [season, l] = got; const top = team(season, l[0][0]); if (!top) return null;
    const right = I.name(top);
    const wrong = l.slice(1).map(([rid]) => team(season, rid)).filter((p): p is PersonId[] => !!p).map(I.name);
    return mc(`trades-${season}`, `Who made the most trades in ${season}?`, right, wrong, `${right} made ${l[0][1]} trade${l[0][1] === 1 ? '' : 's'} in ${season}, more than anyone else.`, r, '/explore/trades');
  },
  // the first overall pick of a draft (seasons with one draft only, so the question can't be read two ways)
  (I, r) => {
    if (!I.events || !I.player) return null;
    const drafts = I.events.filter((e) => e.kind === 'draft' && e.draft);
    const firsts = drafts.filter((e) => e.draft!.pickNo === 1 && drafts.filter((x) => x.season === e.season && x.draft!.pickNo === 1).length === 1);
    const e = pick(firsts, r); if (!e) return null;
    const pid = (e.legs[0]?.asset ?? '').replace(/^player:/, ''); if (!pid) return null;
    const right = I.player(pid);
    const wrong = drafts.filter((x) => x.season === e.season && x.draft!.pickNo > 1 && x.draft!.pickNo <= 10).map((x) => I.player!((x.legs[0]?.asset ?? '').replace(/^player:/, '')));
    const who = e.legs[0]?.to != null && I.team ? I.team(e.season, e.legs[0].to) : undefined;
    return mc(`first-${e.season}`, `Who went first overall in the ${e.season} GLDL draft?`, right, wrong, `${who ? I.name(who) : 'The first pick'} took ${right} first overall in ${e.season}.`, r, '/draft?tab=history&part=classes');
  },
  // a team's top scorer in a season (starting-lineup points)
  (I, r) => {
    if (!I.wr?.length || !I.player || !I.team) return null;
    const season = pick([...new Set(I.wr.map((w) => w.season))], r); if (!season) return null;
    const rid = pick([...new Set(I.wr.filter((w) => w.season === season).map((w) => w.roster))], r); if (rid == null) return null;
    const tot = new Map<string, number>();
    for (const w of I.wr) if (w.season === season && w.roster === rid) for (const p of w.starters) if (p && p !== '0') tot.set(p, (tot.get(p) ?? 0) + (w.pp[p] ?? 0));
    const l = [...tot].sort((a, b) => b[1] - a[1]);
    if (l.length < 4 || l[0][1] - l[1][1] < 1) return null;
    const ppl = I.team(season, rid); if (!ppl) return null;
    const right = I.player(l[0][0]);
    return mc(`teamtop-${season}-${rid}`, `Who scored the most points in ${I.name(ppl)}'s starting lineups in ${season}?`, right, l.slice(1, 6).map(([p]) => I.player!(p)), `${right} scored ${fmt(l[0][1])} points as a starter for ${I.name(ppl)} in ${season}.`, r, `/team/${season}/${rid}`);
  },
  // who leads an all-time series (at least three meetings and a leader)
  (I, r) => {
    const pairs = new Map<string, { a: PersonId[]; b: PersonId[]; aw: number; bw: number }>();
    for (const g of I.games) {
      if (!g.final || (g.winner !== 'a' && g.winner !== 'b') || !g.a.people.length || !g.b.people.length) continue;
      const [x, y] = key(g.a.people) < key(g.b.people) ? [g.a, g.b] : [g.b, g.a];
      const k = `${key(x.people)}|${key(y.people)}`; const e = pairs.get(k) ?? { a: x.people, b: y.people, aw: 0, bw: 0 };
      if ((g.winner === 'a' ? g.a : g.b) === x) e.aw++; else e.bw++;
      pairs.set(k, e);
    }
    const e = pick([...pairs.values()].filter((p) => p.aw + p.bw >= 3 && p.aw !== p.bw), r); if (!e) return null;
    const lead = e.aw > e.bw ? e.a : e.b, other = lead === e.a ? e.b : e.a;
    const right = I.name(lead);
    return mc(`h2h-${key(e.a)}-${key(e.b)}`, `Who leads the all-time series between ${I.name(e.a)} and ${I.name(e.b)}?`, right, [I.name(other), 'They’re even'], `${right} leads it ${Math.max(e.aw, e.bw)}–${Math.min(e.aw, e.bw)}.`, r, '/explore/h2h');
  },
];

/** A set of distinct questions. The same seed always gives the same set. */
export function makeQuiz(I: TriviaInput, seed: number, n = 8): Question[] {
  const r = mulberry32(seed);
  const out: Question[] = []; const seen = new Set<string>();
  for (let tries = 0; out.length < n && tries < n * 12; tries++) {
    const q = GENS[Math.floor(r() * GENS.length)](I, r);
    if (!q || seen.has(q.id) || q.options.length < 2) continue;
    seen.add(q.id); out.push(q);
  }
  return out;
}

/** Today's date in Detroit as a number, for the daily quiz (everyone gets the same questions that day). */
export function dailySeed(now = new Date()): { seed: number; day: string } {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return { seed: Number(day.replace(/-/g, '')), day };
}

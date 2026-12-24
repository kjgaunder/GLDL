// Bragging rights (Dec 2026 refinement): trophies and badges for managers, team seasons and players, every one
// worked out from real results (the league history and Sleeper's games and lineups). Nothing is awarded for a
// week that hasn't been played, and the records come from the same record book the History pages show.
import type { PersonId } from '../data/league';
import type { HistSeason } from '../data/history';
import { allTime, recordBook, type NoGameScore } from './history';
import { standings, type Game, type SeasonData } from './model';
import type { WeekRoster } from './moves';
import { num } from './format';

export type BadgeTier = 'gold' | 'silver' | 'record' | 'streak' | 'milestone' | 'shame';
export type BadgeIcon = 'trophy' | 'medal' | 'crown' | 'fire' | 'bolt' | 'star' | 'chart' | 'ring' | 'toilet';
export interface Badge { id: string; label: string; detail: string; tier: BadgeTier; icon: BadgeIcon; to?: string; seasons?: string[] }

const list = (xs: string[]) => [...xs].sort().join(', ');
const byOf = (people: PersonId[], p: PersonId) => people.includes(p);
const same = (a: PersonId[], b: PersonId[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The record book's #1 in each category, with who holds it (as person ids, so it can be matched). */
export function recordHolders(games: Game[], rows: HistSeason[], extra: NoGameScore[] = []) {
  // the same seasons the Record book uses (partly recorded seasons don't set season records)
  const book = recordBook(games, rows.filter((r) => r.coverage !== 'partial'), (p) => JSON.stringify(p), 1, extra);
  const who = (w: string) => { try { return JSON.parse(w.replace(/^Winner /, '')) as PersonId[]; } catch { return [] as PersonId[]; } };
  const pick = (cat: string) => { const e = book[cat]?.[0]; return e ? { ...e, people: who(e.who) } : null; };
  return {
    high: pick('Highest single-week score'), blowout: pick('Biggest blowouts'), streak: pick('Longest winning streaks'),
    pf: pick('Most Points For in a season'), record: pick('Best regular-season record'),
  };
}
type Holders = ReturnType<typeof recordHolders>;

/** For each regular-season week, the people whose team had the top score (ties share it). */
function weeklyTops(games: Game[]) {
  const by = new Map<string, Game[]>();
  for (const g of games) if (g.type === 'regular' && g.final && g.weeks.length === 1) { const k = `${g.season}|${g.weeks[0]}`; by.set(k, [...(by.get(k) ?? []), g]); }
  const tops: { season: string; week: number; people: PersonId[]; rid: number; points: number }[] = [];
  for (const [k, gs] of by) {
    const sides = gs.flatMap((g) => [g.a, g.b]);
    const max = Math.max(...sides.map((s) => s.points));
    if (max <= 0) continue;
    const [season, week] = k.split('|');
    for (const s of sides) if (Math.round(s.points * 100) === Math.round(max * 100)) tops.push({ season, week: +week, people: s.people, rid: s.rosterId, points: s.points });
  }
  return tops;
}

function recordBadges(h: Holders, mine: (people: PersonId[], season?: string) => boolean): Badge[] {
  const out: Badge[] = [];
  const add = (e: Holders[keyof Holders], id: string, label: string, value: (v: string) => string) => {
    if (!e || !mine(e.people, e.game?.season ?? e.season)) return;
    out.push({ id: `rec-${id}`, label: `League record: ${label}`, detail: `${value(e.value)} · ${e.label}`, tier: 'record', icon: 'crown', to: '/explore/records' });
  };
  add(h.high, 'high', 'highest score in a week', (v) => `${v} points`);
  add(h.blowout, 'blowout', 'biggest win', (v) => `won by ${v.replace(/^\+/, '')}`);
  add(h.streak, 'streak', 'longest winning streak', (v) => `${v} straight wins`);
  add(h.pf, 'pf', 'most points in a season', (v) => `${v} points`);
  add(h.record, 'record', 'best regular-season record', (v) => v.replace('-', '–'));
  return out;
}

/** A manager's trophy shelf, across every season they've played. */
export function managerBadges(p: PersonId, rows: HistSeason[], games: Game[], extra: NoGameScore[] = [], current?: { season: string }): Badge[] {
  const line = allTime(rows, games).find((l) => l.person === p);
  if (!line) return [];
  const out: Badge[] = [];
  if (line.titles.length) out.push({ id: 'champ', label: line.titles.length > 1 ? `${line.titles.length}× Champion` : 'Champion', detail: list(line.titles), tier: 'gold', icon: 'trophy', to: '/hall', seasons: line.titles });
  if (line.runnerUps.length) out.push({ id: 'runner', label: line.runnerUps.length > 1 ? `${line.runnerUps.length}× Runner-up` : 'Runner-up', detail: list(line.runnerUps), tier: 'silver', icon: 'medal', to: '/hall', seasons: line.runnerUps });
  // points titles: the most points for in a season's regular season
  const pts = rows.filter((s) => { const known = s.standings.filter((r) => r.pf != null); if (known.length < 2) return false; const max = Math.max(...known.map((r) => r.pf!)); return known.some((r) => r.pf === max && byOf(r.people, p)); }).map((s) => s.season);
  if (pts.length) out.push({ id: 'pts', label: pts.length > 1 ? `${pts.length}× Points leader` : 'Points leader', detail: `Most points in the ${list(pts)} regular season${pts.length > 1 ? 's' : ''}`, tier: 'silver', icon: 'chart', seasons: pts });
  out.push(...recordBadges(recordHolders(games, rows, extra), (people) => byOf(people, p)));
  const tops = weeklyTops(games).filter((t) => byOf(t.people, p));
  if (tops.length >= 3) out.push({ id: 'tops', label: `Top score ×${tops.length}`, detail: `The league’s best score in ${tops.length} regular-season weeks`, tier: 'milestone', icon: 'bolt' });
  if (current) { const s = winStreak(games, current.season, (side) => byOf(side.people, p)); if (s >= 3) out.push({ id: 'streak', label: `${s} straight wins`, detail: `On a ${s}-game winning streak in ${current.season}`, tier: 'streak', icon: 'fire' }); }
  const wins = line.wins;
  for (const m of [150, 100, 50]) if (wins >= m) { out.push({ id: 'wins', label: `${m}+ wins`, detail: `${wins} regular-season wins since ${[...line.seasons].sort()[0]}`, tier: 'milestone', icon: 'star' }); break; }
  if (line.seasons.length >= 5) out.push({ id: 'vet', label: `${line.seasons.length} seasons`, detail: `In the league since ${[...line.seasons].sort()[0]}`, tier: 'milestone', icon: 'star' });
  if (line.bottoms.length) out.push({ id: 'tb', label: line.bottoms.length > 1 ? `${line.bottoms.length}× Toilet Bowl` : 'Toilet Bowl', detail: list(line.bottoms), tier: 'shame', icon: 'toilet', to: '/hall', seasons: line.bottoms });
  return out;
}

/** Current regular-season winning streak in one season for the side that matches. */
function winStreak(games: Game[], season: string, mine: (s: Game['a']) => boolean) {
  // the current streak counts every finished game, playoff and placement games too
  const gs = games.filter((g) => g.season === season && g.final && (mine(g.a) || mine(g.b))).sort((a, b) => a.weeks[0] - b.weeks[0]);
  let run = 0;
  for (const g of [...gs].reverse()) { const me = mine(g.a) ? g.a : g.b, op = me === g.a ? g.b : g.a; if (me.points > op.points) run++; else break; }
  return run;
}

/** One team's season: titles that year, the top seed, points, top-score weeks, its best week and records set. */
export function teamSeasonBadges(sd: SeasonData, rid: number, rows: HistSeason[], games: Game[], extra: NoGameScore[] = [], isCurrent = false): Badge[] {
  const t = sd.teams.find((x) => x.rosterId === rid);
  if (!t) return [];
  const out: Badge[] = [];
  const h = rows.find((s) => s.season === sd.season);
  if (h?.champions.some((c) => same(c.people, t.people))) out.push({ id: 'champ', label: `${sd.season} Champion`, detail: 'Won the GLDL title', tier: 'gold', icon: 'trophy', to: '/hall' });
  if (h?.runnerUp && same(h.runnerUp.people, t.people)) out.push({ id: 'runner', label: `${sd.season} Runner-up`, detail: 'Reached the Championship', tier: 'silver', icon: 'medal', to: '/hall' });
  const reg = games.filter((g) => g.season === sd.season && g.type === 'regular');
  const fin = reg.filter((g) => g.final);
  const regDone = fin.length > 0 && fin.length === reg.length;
  if (fin.length) {
    const top = standings(sd.teams, reg).overall[0];
    if (regDone && top?.team.rosterId === rid) out.push({ id: 'seed', label: 'No. 1 overall', detail: `Best regular season in ${sd.season}`, tier: 'silver', icon: 'crown', to: `/league?season=${sd.season}` });
    const maxPf = Math.max(...sd.teams.map((x) => x.pf));
    if (t.pf === maxPf && t.pf > 0) out.push({ id: 'pts', label: regDone ? 'Points leader' : 'Leads the league in points', detail: `${num(t.pf)} points in the ${sd.season} regular season`, tier: regDone ? 'silver' : 'streak', icon: 'chart' });
    const tops = weeklyTops(fin).filter((x) => x.rid === rid);
    if (tops.length) out.push({ id: 'tops', label: tops.length > 1 ? `Top score ×${tops.length}` : 'Top score of the week', detail: `The league’s best score in week${tops.length > 1 ? 's' : ''} ${tops.map((x) => x.week).join(', ')}`, tier: 'milestone', icon: 'bolt' });
    // its best week was the season's best
    const sides = games.filter((g) => g.season === sd.season && g.final && g.weeks.length === 1).flatMap((g) => [{ s: g.a, w: g.weeks[0] }, { s: g.b, w: g.weeks[0] }]);
    const best = sides.reduce<{ s: Game['a']; w: number } | null>((b, x) => (!b || x.s.points > b.s.points ? x : b), null);
    if (best && best.s.rosterId === rid) out.push({ id: 'high', label: 'Season-high score', detail: `${num(best.s.points)} in Week ${best.w}`, tier: 'milestone', icon: 'star' });
    if (isCurrent) { const s = winStreak(games, sd.season, (side) => side.rosterId === rid); if (s >= 3) out.push({ id: 'streak', label: `${s} straight wins`, detail: 'Current winning streak', tier: 'streak', icon: 'fire' }); }
  }
  // all-time records this team set in this season (a league-record week says more than the season-high badge)
  const recs = recordBadges(recordHolders(games, rows, extra), (people, season) => season === sd.season && same(people, t.people));
  if (recs.some((r) => r.id === 'rec-high')) { const i = out.findIndex((b) => b.id === 'high'); if (i >= 0) out.splice(i, 1); }
  out.push(...recs);
  if (h?.bottom && same(h.bottom.people, t.people)) out.push({ id: 'tb', label: `${sd.season} Toilet Bowl`, detail: h.bottom.label, tier: 'shame', icon: 'toilet', to: '/hall' });
  return out;
}

export interface PlayerFeats { rings: Map<string, { season: string; rid: number }[]>; mvps: Map<string, { season: string; week: number; pts: number }[]>; best: { pid: string; season: string; week: number; pts: number } | null }

/** League-wide player feats in one pass: title rings (started in a Championship win), weekly MVPs (the top-scoring
 *  starter of a played week) and the best week any starter has had. */
export function playerFeats(wr: WeekRoster[], games: Game[], champions: (season: string) => PersonId[][] = () => []): PlayerFeats {
  const rings = new Map<string, { season: string; rid: number }[]>();
  for (const g of games) {
    if (g.label !== 'Championship' || !g.final) continue;
    // the league history names the champions (2022 had co-champions); otherwise the game's winner
    const named = champions(g.season);
    const winners = named.length ? [g.a, g.b].filter((s) => named.some((c) => same(c, s.people))) : g.winner && g.winner !== 'tie' ? [g.winner === 'a' ? g.a : g.b] : [];
    for (const w of winners) for (const week of g.weeks) {
      const row = wr.find((x) => x.season === g.season && x.week === week && x.roster === w.rosterId);
      for (const pid of row?.starters ?? []) if (pid && pid !== '0' && !(rings.get(pid) ?? []).some((r) => r.season === g.season)) rings.set(pid, [...(rings.get(pid) ?? []), { season: g.season, rid: w.rosterId }]);
    }
  }
  const mvps = new Map<string, { season: string; week: number; pts: number }[]>();
  const byWeek = new Map<string, WeekRoster[]>();
  for (const x of wr) { const k = `${x.season}|${x.week}`; byWeek.set(k, [...(byWeek.get(k) ?? []), x]); }
  let best: PlayerFeats['best'] = null;
  for (const [k, rs] of byWeek) {
    let top: { pid: string; pts: number }[] = [];
    for (const r of rs) for (const pid of r.starters) {
      if (!pid || pid === '0') continue;
      const pts = r.pp[pid] ?? 0;
      if (!top.length || pts > top[0].pts + 1e-9) top = [{ pid, pts }]; else if (Math.abs(pts - top[0].pts) < 1e-9) top.push({ pid, pts });
    }
    if (!top.length || top[0].pts <= 0) continue; // a week nobody has played yet
    const [season, week] = k.split('|');
    for (const x of top) mvps.set(x.pid, [...(mvps.get(x.pid) ?? []), { season, week: +week, pts: x.pts }]);
    if (!best || top[0].pts > best.pts) best = { pid: top[0].pid, season, week: +week, pts: top[0].pts };
  }
  return { rings, mvps, best };
}

/** A player's badges from the league-wide feats. */
export function playerBadges(pid: string, f: PlayerFeats, teamName: (season: string, rid: number) => string): Badge[] {
  const out: Badge[] = [];
  const rings = f.rings.get(pid) ?? [];
  if (rings.length) out.push({ id: 'ring', label: rings.length > 1 ? `${rings.length}× GLDL title` : 'GLDL title', detail: `Started in the Championship win: ${rings.map((r) => `${r.season} (${teamName(r.season, r.rid)})`).join(', ')}`, tier: 'gold', icon: 'ring', seasons: rings.map((r) => r.season) });
  if (f.best?.pid === pid) out.push({ id: 'rec', label: 'League record: best week by a player', detail: `${num(f.best.pts)} points, ${f.best.season} Week ${f.best.week}`, tier: 'record', icon: 'crown', to: '/explore/records' });
  const m = f.mvps.get(pid) ?? [];
  if (m.length) out.push({ id: 'mvp', label: m.length > 1 ? `Player of the Week ×${m.length}` : 'Player of the Week', detail: m.slice(-3).reverse().map((x) => `${x.season} Wk ${x.week} (${num(x.pts)})`).join(', ') + (m.length > 3 ? ` and ${m.length - 3} more` : ''), tier: 'milestone', icon: 'bolt' });
  return out;
}

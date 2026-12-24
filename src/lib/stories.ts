// The GLDL story engine: one place that turns league data into short, linkable storylines about a team season,
// a franchise (manager), a player or a single game. Every page that shows a storyline gets it from here, so the
// same fact reads the same way everywhere. Only verified data is used: final Sleeper results, lineups and
// transactions. Anything that isn't an official result is marked `basis: 'hypothetical'` or `'estimate'`.
import { him, his } from './pronoun';
import type { Game, SeasonData, Side } from './model';
import { standings, standingsAt, teamPeopleLabel } from './model';
import { gameHref, isSeries, weekly } from './games';
import type { AllData, MovesData } from './allData';
import type { MoveEvent, WeekRoster } from './moves';
import type { SPlayer } from './sleeper';
import { luckRows, recordWithSchedule } from './luck';
import { optimalLineup, SLOT_ELIGIBLE } from './analytics';
import { HISTORY } from '../data/history';
import { acquisitions, originAt, type Origin } from './origins';
import { teamTd, tdOf } from './td';
import { bonusRules, rescore } from './bonus';
import { fantasyPoints } from './scoring';
import { seasonAwards } from './awards';
import { isRookie } from './rookie';
import { margin, ordinal, plural, whole, scorePair, num } from './format';

export type Cat = 'luck' | 'schedule' | 'lineup' | 'clutch' | 'roster' | 'trades' | 'draft' | 'waivers' | 'players' | 'rivals' | 'records' | 'playoffs' | 'history';
export type Basis = 'result' | 'estimate' | 'hypothetical';
export interface Story {
  id: string; cat: Cat; basis: Basis; weight: number; text: string;
  /** where the full analysis lives */
  to?: string; toLabel?: string;
  season?: string; team?: string; people?: string[]; players?: string[]; game?: string;
  /** who the story is about, for lists that mix teams */
  who?: string;
}
export const CAT_LABEL: Record<Cat, string> = { luck: 'Luck', schedule: 'Schedule', lineup: 'Lineup calls', clutch: 'Close games', roster: 'Roster', trades: 'Trades', draft: 'Draft', waivers: 'Waivers', players: 'Players', rivals: 'Rivalries', records: 'Records', playoffs: 'Playoffs', history: 'History' };
export const BASIS_LABEL: Record<Basis, string> = { result: 'Result', estimate: 'Estimate', hypothetical: 'What if' };

export interface Ctx { all: AllData; moves?: MovesData; players?: Record<string, SPlayer> }

// ---------- shared helpers ----------
const nm = (people: string[]) => teamPeopleLabel(people as never);
export const gameLink = gameHref;
const teamLink = (season: string, rid: number) => `/team/${season}/${rid}`;
const pname = (players: Record<string, SPlayer> | undefined, pid: string) => {
  if (/^[A-Z]{2,3}$/.test(pid)) return `${pid} D/ST`;
  const p = players?.[pid]; return p ? p.full_name ?? `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() : 'Unknown player';
};
const posOf = (players: Record<string, SPlayer> | undefined) => (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? ['DEF'] : players?.[pid]?.fantasy_positions ?? (players?.[pid]?.position ? [players[pid].position!] : []));
const sideOf = (g: Game, rid: number): [Side, Side] => (g.a.rosterId === rid ? [g.a, g.b] : [g.b, g.a]);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const cents = (x: number) => Math.round(x * 100);
/** A close game, the same everywhere on the site (Down to the Wire, Carry Index): decided by under 10 points. */
export const CLOSE = 10;
/** Close margins always show hundredths: a 1.04-point loss shouldn't read as 'by 1'. */
const closeM = (x: number) => (Math.abs(x) < 5 ? Math.abs(x).toFixed(2) : margin(Math.abs(x)));
const diff = (a: number, b: number) => (cents(a) - cents(b)) / 100;
const finalReg = (games: Game[], season: string) => games.filter((g) => g.season === season && g.type === 'regular' && g.final && g.weeks.length === 1);
const memo = new WeakMap<object, Map<string, unknown>>();
function cached<T>(owner: object, key: string, f: () => T): T {
  let m = memo.get(owner); if (!m) { m = new Map(); memo.set(owner, m); }
  if (!m.has(key)) m.set(key, f());
  return m.get(key) as T;
}
const wrIndex = (wr: WeekRoster[]) => { const m = new Map<string, WeekRoster>(); for (const w of wr) m.set(`${w.season}|${w.week}|${w.roster}`, w); return m; };
const slotsOf = (sd: SeasonData | undefined) => (sd?.league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s));

/** Best legal lineup for one team-week from Sleeper's lineup data; null when lineups weren't recorded. */
export function bestLineup(w: WeekRoster | undefined, slots: string[], pos: (pid: string) => string[]) {
  if (!w || !w.players.length || !Object.keys(w.pp).length || !slots.length) return null;
  return optimalLineup(w.players.map((id) => ({ id, positions: pos(id), points: w.pp[id] ?? 0 })), slots).total;
}
/** The single bench-for-starter swap worth the most points (legal for the starter's slot). */
export function bestSwap(w: WeekRoster | undefined, slots: string[], pos: (pid: string) => string[]) {
  if (!w || !Object.keys(w.pp).length) return null;
  let best: { in: string; out: string; gain: number } | null = null;
  const bench = w.players.filter((p) => !w.starters.includes(p));
  w.starters.forEach((out, i) => {
    if (!out || out === '0') return;
    const elig = SLOT_ELIGIBLE[slots[i]] ?? [slots[i]];
    for (const b of bench) { if (!pos(b).some((x) => elig.includes(x))) continue; const g = (w.pp[b] ?? 0) - (w.pp[out] ?? 0); if (g > 0 && (!best || g > best.gain)) best = { in: b, out, gain: g }; }
  });
  return best as { in: string; out: string; gain: number } | null;
}
/** Which manager(s) held a roster in a season. */
const peopleAt = (all: AllData, season: string, rid: number | null) => (rid == null ? [] : all.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === rid)?.people ?? []);

// ---------- team season ----------
interface TeamCalc { key: string; rid: number; people: string[]; wins: number; losses: number; ties: number; pf: number; pa: number }
export function teamSeasonStories(C: Ctx, season: string): Map<number, Story[]> {
  return cached(C.all, `ts:${season}:${C.moves ? 1 : 0}:${C.players ? 1 : 0}`, () => buildTeamSeason(C, season));
}
function buildTeamSeason(C: Ctx, season: string): Map<number, Story[]> {
  const { all, moves, players } = C;
  const sd = all.seasons.find((s) => s.season === season);
  const out = new Map<number, Story[]>();
  if (!sd) return out;
  const reg = finalReg(all.games, season);
  const push = (rid: number, s: Story) => out.set(rid, [...(out.get(rid) ?? []), { ...s, season, team: `${season}:${rid}`, who: nm(T.get(rid)?.people ?? []) }]);
  const T = new Map<number, TeamCalc>(sd.teams.map((t) => [t.rosterId, { key: t.key, rid: t.rosterId, people: t.people, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0 }]));
  for (const g of reg) for (const [me, op] of [[g.a, g.b], [g.b, g.a]] as [Side, Side][]) { const x = T.get(me.rosterId); if (!x) continue; x.pf += me.points; x.pa += op.points; if (me.points > op.points) x.wins++; else if (me.points < op.points) x.losses++; else x.ties++; }
  const teams = [...T.values()];
  if (!reg.length || teams.length < 2) return out;
  const upTo = Math.max(...reg.map((g) => g.weeks[0]));
  const regWeeks = sd.league.settings.playoff_week_start ? sd.league.settings.playoff_week_start - 1 : 14;
  const sofar = upTo < regWeeks;
  const S = sofar ? ' so far' : '';
  const rec = (w: number, l: number, t = 0) => `${w}–${l}${t ? `–${t}` : ''}`;
  const L = (rid: number) => nm(T.get(rid)!.people);
  const luckTo = `/teams?tab=luck&season=${season}`;

  // luck: actual wins vs all-play expected wins
  const lr = luckRows(reg, teams.map((t) => t.key), upTo, 'allplay').sort((a, b) => b.luck - a.luck);
  lr.forEach((r, i) => {
    const t = teams.find((x) => x.key === r.key)!;
    const exp = margin(r.exp);
    if (i === 0 && r.luck >= 1) push(t.rid, { id: `luck-top`, cat: 'luck', basis: 'estimate', weight: 62 + r.luck * 6, to: `${luckTo}&team=${encodeURIComponent(t.key)}`, text: `Luckiest record in the league${S}: ${rec(r.wins, r.losses, r.ties)} from scores worth about ${exp} wins.`, toLabel: 'Schedule luck' });
    else if (i === lr.length - 1 && r.luck <= -1) push(t.rid, { id: `luck-bottom`, cat: 'luck', basis: 'estimate', weight: 62 - r.luck * 6, to: `${luckTo}&team=${encodeURIComponent(t.key)}`, text: `The league’s hard-luck team${S}: scores worth about ${exp} wins, but only ${rec(r.wins, r.losses, r.ties)} to show for it.`, toLabel: 'Schedule luck' });
    else if (Math.abs(r.luck) >= 1.5) push(t.rid, { id: `luck`, cat: 'luck', basis: 'estimate', weight: 40 + Math.abs(r.luck) * 6, to: `${luckTo}&team=${encodeURIComponent(t.key)}`, text: r.luck > 0 ? `${plural(Math.round(r.luck), 'more win')} than ${his(t.people)} scores deserved${S} (about ${exp} expected).` : `${plural(Math.round(-r.luck), 'fewer win', 'fewer wins')} than ${his(t.people)} scores deserved${S} (about ${exp} expected).`, toLabel: 'Schedule luck' });
  });

  // schedule swap: the schedule that would have helped (or hurt) most
  for (const t of teams) {
    let best: { o: TeamCalc; w: number; l: number; t: number } | null = null;
    for (const o of teams) { if (o === t) continue; const r = recordWithSchedule(reg, t.key, o.key, upTo); if (!best || r.w > best.w) best = { o, ...r }; }
    if (best && best.w - t.wins >= 2) push(t.rid, { id: 'swap', cat: 'schedule', basis: 'hypothetical', weight: 44 + (best.w - t.wins) * 6, text: `With ${L(best.o.rid)}’s schedule, ${L(t.rid)} would have gone ${rec(best.w, best.l, best.t)} instead of ${rec(t.wins, t.losses, t.ties)}.`, to: `${luckTo}&team=${encodeURIComponent(t.key)}`, toLabel: 'Every schedule swap' });
  }

  // points vs standings
  const st = standings(sd.teams, reg).overall;
  const rankOf = (rid: number) => st.findIndex((r) => r.team.rosterId === rid) + 1;
  const pfRank = (rid: number) => 1 + teams.filter((x) => x.pf > T.get(rid)!.pf).length;
  const paRank = (rid: number) => 1 + teams.filter((x) => x.pa > T.get(rid)!.pa).length;
  for (const t of teams) {
    const r = rankOf(t.rid), p = pfRank(t.rid);
    if (r - p >= 3) push(t.rid, { id: 'pf-vs-rank', cat: 'schedule', basis: 'result', weight: 52 + (r - p) * 4, text: `${ordinal(p)} in points${S}, but ${ordinal(r)} in the standings. The scoreboard and the schedule disagree.`, to: `/league`, toLabel: 'Standings' });
    else if (p - r >= 3) push(t.rid, { id: 'rank-vs-pf', cat: 'schedule', basis: 'result', weight: 50 + (p - r) * 4, text: `${ordinal(r)} in the standings with only the ${ordinal(p)}-most points${S}. Every point went a long way.`, to: `/league`, toLabel: 'Standings' });
  }
  const avgPa = teams.reduce((s, t) => s + t.pa, 0) / teams.length;
  const hardest = teams.find((t) => paRank(t.rid) === 1), easiest = teams.find((t) => paRank(t.rid) === teams.length);
  if (hardest && hardest.pa - avgPa > 20) push(hardest.rid, { id: 'pa-most', cat: 'schedule', basis: 'result', weight: 48, text: `The cruelest schedule${S}: ${whole(hardest.pa)} points against, ${num(hardest.pa - avgPa)} more than the league average. That’s what the Unluckiest Team award measures.`, to: luckTo, toLabel: 'Schedule luck' });
  if (easiest && avgPa - easiest.pa > 20) push(easiest.rid, { id: 'pa-least', cat: 'schedule', basis: 'result', weight: 42, text: `The softest schedule${S}: opponents scored ${num(avgPa - easiest.pa)} fewer points than average against them.`, to: luckTo, toLabel: 'Schedule luck' });

  // close games and the narrowest loss
  for (const t of teams) {
    const mine = reg.filter((g) => g.a.rosterId === t.rid || g.b.rosterId === t.rid).map((g) => { const [me, op] = sideOf(g, t.rid); return { g, me, op, m: diff(me.points, op.points) }; });
    const close = mine.filter((x) => Math.abs(x.m) < CLOSE && x.m !== 0);
    const cw = close.filter((x) => x.m > 0).length, cl = close.length - cw;
    if (close.length >= 4 && cw - cl >= 3) push(t.rid, { id: 'clutch', cat: 'clutch', basis: 'result', weight: 50 + (cw - cl) * 4, text: `${rec(cw, cl)} in games decided by under ${CLOSE} points${S}. Ice in the veins, or a horseshoe somewhere.`, to: `/explore/heartbreak?season=${season}`, toLabel: 'Close games' });
    if (close.length >= 4 && cl - cw >= 3) push(t.rid, { id: 'heartbreak', cat: 'clutch', basis: 'result', weight: 52 + (cl - cw) * 4, text: `${rec(cw, cl)} in games decided by under ${CLOSE} points${S}. The coin flips did not go ${his(t.people)} way.`, to: `/explore/heartbreak?season=${season}`, toLabel: 'Heartbreak Index' });
    const worst = mine.filter((x) => x.m < 0).sort((a, b) => b.m - a.m)[0];
    if (worst && -worst.m < 2) push(t.rid, { id: `narrow-${worst.g.id}`, cat: 'clutch', basis: 'result', weight: 46 + (2 + worst.m) * 10, game: worst.g.id, text: `Lost to ${nm(worst.op.people)} by ${closeM(worst.m)} in Week ${worst.g.weeks[0]}.`, to: gameLink(worst.g), toLabel: 'The matchup' });
    // week's top score
    const tops = mine.filter((x) => !reg.some((g) => g.weeks[0] === x.g.weeks[0] && (g.a.points > x.me.points || g.b.points > x.me.points))).length;
    if (tops >= 3) push(t.rid, { id: 'tops', cat: 'records', basis: 'result', weight: 40 + tops * 4, text: `Had the league’s top score in ${plural(tops, 'week')}${S}.`, to: `/explore/records`, toLabel: 'Score records' });
  }

  // best scoring seasons, compared only with seasons played under the same lineup and scoring format
  const era = (x: SeasonData) => JSON.stringify([slotsOf(x), Object.entries(x.league.scoring_settings ?? {}).sort()]);
  const peers = all.seasons.filter((x) => era(x) === era(sd));
  const ppg = (pf: number, n: number) => (n ? pf / n : 0);
  const allRows = peers.flatMap((s) => { const rg = finalReg(all.games, s.season); return s.teams.map((t) => { const gs = rg.filter((g) => g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId); return { season: s.season, rid: t.rosterId, n: gs.length, v: ppg(gs.reduce((a, g) => a + sideOf(g, t.rosterId)[0].points, 0), gs.length) }; }); }).filter((r) => r.n >= 6).sort((a, b) => b.v - a.v);
  const since = peers.map((x) => x.season).sort()[0];
  const scope = peers.length === all.seasons.length ? 'in GLDL history' : peers.length > 1 ? `since the current format (${since})` : `this season`;
  if (peers.length > 1 || all.seasons.length === 1) allRows.slice(0, 3).forEach((r, i) => { if (r.season === season) push(r.rid, { id: 'ppg-alltime', cat: 'records', basis: 'result', weight: 70 - i * 5, text: `${margin(r.v)} points a game${S}: the ${i ? `${ordinal(i + 1)}-` : ''}best scoring season ${scope}.`, to: `/explore/records`, toLabel: 'Record book' }); });

  // lineup-driven results and roster stories need weekly lineups
  if (!moves) return out;
  const idx = wrIndex(moves.wr.filter((w) => w.season === season));
  const slots = slotsOf(sd), pos = posOf(players);
  for (const t of teams) {
    let lost = 0, bench = 0, weeksWith = 0; let example: Game | null = null;
    for (const g of reg.filter((x) => x.a.rosterId === t.rid || x.b.rosterId === t.rid)) {
      const [me, op] = sideOf(g, t.rid);
      const opt = players ? bestLineup(idx.get(`${season}|${g.weeks[0]}|${t.rid}`), slots, pos) : null;
      if (opt == null) continue; weeksWith++;
      bench += Math.max(0, opt - me.points);
      if (me.points < op.points && opt > op.points) { lost++; if (!example || diff(op.points, me.points) < diff(example.a.points, example.b.points)) example = g; }
    }
    if (weeksWith && lost >= 2) push(t.rid, { id: 'lineup-losses', cat: 'lineup', basis: 'hypothetical', weight: 50 + lost * 6, text: `${plural(lost, 'loss', 'losses')}${S} that the best possible lineup from the same roster would have won.`, to: `/explore/report?season=${season}&team=${t.rid}`, toLabel: 'The Perfect GM' });
    else if (weeksWith >= 6 && lost === 0 && t.losses >= 3) push(t.rid, { id: 'lineup-clean', cat: 'lineup', basis: 'hypothetical', weight: 34, text: `No loss${S} came down to lineup calls: the best possible lineup wouldn’t have won any of them.`, to: `/explore/report?season=${season}&team=${t.rid}`, toLabel: 'The Perfect GM' });
    if (weeksWith) (t as TeamCalc & { bench?: number }).bench = bench;
  }
  const withBench = teams.filter((t) => (t as TeamCalc & { bench?: number }).bench != null).sort((a, b) => ((b as TeamCalc & { bench?: number }).bench ?? 0) - ((a as TeamCalc & { bench?: number }).bench ?? 0));
  if (withBench.length >= 4) {
    const top = withBench[0] as TeamCalc & { bench?: number };
    push(top.rid, { id: 'bench-most', cat: 'lineup', basis: 'hypothetical', weight: 47, text: `Left ${whole(top.bench!)} points on the bench${S}, the most in the league.`, to: `/explore/report?season=${season}&team=${top.rid}`, toLabel: 'The Perfect GM' });
  }

  // dependency on one player (share of starting points)
  const share = teams.map((t) => {
    const by = new Map<string, number>(); let tot = 0;
    for (const w of idx.values()) if (w.roster === t.rid && w.week <= upTo) for (const p of w.starters) { if (!p || p === '0') continue; const v = w.pp[p] ?? 0; by.set(p, (by.get(p) ?? 0) + v); tot += v; }
    const top = [...by].sort((a, b) => b[1] - a[1])[0];
    return { t, pid: top?.[0], s: top && tot ? top[1] / tot : 0, pts: top?.[1] ?? 0, by, tot };
  }).filter((x) => x.pid).sort((a, b) => b.s - a.s);
  share.forEach((x, i) => {
    if (i === 0 && x.s >= 0.14) push(x.t.rid, { id: 'carry-top', cat: 'players', basis: 'result', weight: 56, players: [x.pid!], text: `The league’s most one-man team${S}: ${pname(players, x.pid!)} scored ${pct(x.s)} of the starting points.`, to: `/explore/analytics?tab=carry&season=${season}&team=${x.t.rid}`, toLabel: 'Carry Index' });
    else if (x.s >= 0.17) push(x.t.rid, { id: 'carry', cat: 'players', basis: 'result', weight: 44, players: [x.pid!], text: `${pname(players, x.pid!)} carried ${pct(x.s)} of the starting points${S}.`, to: `/explore/analytics?tab=carry&season=${season}&team=${x.t.rid}`, toLabel: 'Carry Index' });
  });

  // where the points came from: drafted by another franchise / trades / waivers
  const draftedBy = new Map<string, { season: string; rid: number }>();
  for (const e of moves.events) if (e.kind === 'draft' || e.kind === 'import' || e.kind === 'expansion') for (const l of e.legs) if (l.asset.startsWith('player:') && l.to != null) { const pid = l.asset.slice(7); if (!draftedBy.has(pid)) draftedBy.set(pid, { season: e.season, rid: l.to }); }
  // the manager's latest acquisition of the player up to this season (events are in time order)
  const lastAdd = (pid: string, rid: number): MoveEvent | null => {
    const ppl = T.get(rid)!.people; let found: MoveEvent | null = null;
    for (const e of moves.events) { if (e.season > season) break; if (e.legs.some((l) => l.asset === `player:${pid}` && l.to != null && peopleAt(all, e.season, l.to).some((p) => ppl.includes(p)))) found = e; }
    return found;
  };
  const viaCount = teams.map((x) => ({ t: x, trade: 0, fa: 0, tot: 0, topFa: null as null | { pid: string; pts: number } , topTrade: null as null | { pid: string; pts: number }, others: 0 }));
  for (const v of viaCount) {
    const sh = share.find((s) => s.t === v.t); if (!sh) continue;
    v.tot = sh.tot;
    const top5 = [...sh.by].sort((a, b) => b[1] - a[1]).slice(0, 5);
    for (const [pid, pts] of sh.by) {
      const e = lastAdd(pid, v.t.rid);
      if (e?.kind === 'trade') { v.trade += pts; if (!v.topTrade || pts > v.topTrade.pts) v.topTrade = { pid, pts }; }
      if (e?.kind === 'waiver' || e?.kind === 'free_agent') { v.fa += pts; if (!v.topFa || pts > v.topFa.pts) v.topFa = { pid, pts }; }
    }
    v.others = top5.filter(([pid]) => { const d = draftedBy.get(pid); return d && !peopleAt(all, d.season, d.rid).some((p) => v.t.people.includes(p)); }).length;
  }
  const byTrade = [...viaCount].filter((v) => v.tot).sort((a, b) => b.trade / b.tot - a.trade / a.tot)[0];
  if (byTrade && byTrade.trade / byTrade.tot >= 0.25) push(byTrade.t.rid, { id: 'built-trades', cat: 'trades', basis: 'result', weight: 50, text: `Built through trades: ${pct(byTrade.trade / byTrade.tot)} of starting points${S} came from players acquired by trade, the most in the league.`, to: `/explore/movement?tab=origins&season=${season}&team=${byTrade.t.rid}`, toLabel: 'Roster origins' });
  const byFa = [...viaCount].filter((v) => v.tot).sort((a, b) => b.fa / b.tot - a.fa / a.tot)[0];
  if (byFa && byFa.fa / byFa.tot >= 0.15) push(byFa.t.rid, { id: 'built-waivers', cat: 'waivers', basis: 'result', weight: 48, text: `Waiver-wire built: ${pct(byFa.fa / byFa.tot)} of starting points${S} came from free-agent and waiver adds, the most in the league.`, to: `/free-agents?tab=returns&season=${season}`, toLabel: 'Waiver returns' });
  for (const v of viaCount) {
    if (v.topFa && v.topFa.pts >= 80) push(v.t.rid, { id: 'best-fa', cat: 'waivers', basis: 'result', weight: 40 + Math.min(20, v.topFa.pts / 20), players: [v.topFa.pid], text: `Best pickup${S}: ${pname(players, v.topFa.pid)}, a free-agent add, started for ${whole(v.topFa.pts)} points.`, to: `/explore/player/${v.topFa.pid}`, toLabel: 'Player' });
    if (v.topTrade && v.topTrade.pts >= 100) push(v.t.rid, { id: 'best-trade-player', cat: 'trades', basis: 'result', weight: 42 + Math.min(20, v.topTrade.pts / 25), players: [v.topTrade.pid], text: `${pname(players, v.topTrade.pid)}, acquired by trade, started for ${whole(v.topTrade.pts)} points${S}.`, to: `/explore/player/${v.topTrade.pid}?tab=trades`, toLabel: 'Trades' });
    if (v.others >= 3) push(v.t.rid, { id: 'others-drafted', cat: 'draft', basis: 'result', weight: 46 + v.others * 3, text: `${v.others} of ${his(v.t.people)} 5 top scorers${S} were originally drafted by another franchise.`, to: `/explore/movement?tab=origins&season=${season}&team=${v.t.rid}`, toLabel: 'Roster origins' });
  }
  return out;
}

// ---------- games ----------
export function gameStories(C: Ctx, gameId: string): Story[] {
  return cached(C.all, `g:${gameId}:${C.moves ? 1 : 0}:${C.players ? 1 : 0}`, () => buildGame(C, gameId));
}
function buildGame(C: Ctx, gameId: string): Story[] {
  const { all, moves, players } = C;
  const g = all.games.find((x) => x.id === gameId);
  if (!g || !g.final || g.a.points === g.b.points) return [];
  const out: Story[] = [];
  const add = (s: Omit<Story, 'game' | 'season'>) => out.push({ ...s, game: g.id, season: g.season });
  const [W, Lo] = g.a.points > g.b.points ? [g.a, g.b] : [g.b, g.a];
  const m = diff(W.points, Lo.points);
  const sd = all.seasons.find((s) => s.season === g.season);
  const week = g.weeks[0];
  const nW = nm(W.people), nL = nm(Lo.people);
  // history between the two managers (by person, every game type)
  const same = (x: Side, y: Side) => x.people.some((p) => W.people.includes(p)) && y.people.some((p) => Lo.people.includes(p));
  const meet = all.games.filter((x) => x.final && (same(x.a, x.b) || same(x.b, x.a))).sort((a, b) => a.season.localeCompare(b.season) || a.weeks[0] - b.weeks[0]);
  const before = meet.slice(0, meet.findIndex((x) => x.id === g.id));
  const wOf = (x: Game) => { const a = x.a.people.some((p) => W.people.includes(p)) ? x.a : x.b; const b = a === x.a ? x.b : x.a; return a.points > b.points ? 1 : a.points < b.points ? -1 : 0; };
  const h2h = `/explore/h2h?a=${W.people[0]}&b=${Lo.people[0]}`;
  if (!before.length) add({ id: 'first', cat: 'rivals', basis: 'result', weight: 30, text: `The first time ${nW} and ${nL} ever met.`, to: h2h, toLabel: 'Head-to-head' });
  else {
    const ww = before.filter((x) => wOf(x) > 0).length + 1, ll = before.filter((x) => wOf(x) < 0).length;
    let streak = 0; for (const x of [...before, g].reverse()) { if (wOf(x) > 0 || x === g) streak++; else break; }
    const margins = meet.filter((x) => isSeries(x) === isSeries(g)).map((x) => Math.abs(diff(x.a.points, x.b.points)));
    const closest = Math.min(...margins.filter((x) => x > 0));
    if (meet.length >= 3 && m === closest) add({ id: 'closest-ever', cat: 'rivals', basis: 'result', weight: 66, text: `The closest game ${nW} and ${nL} have ever played (${plural(meet.length, 'meeting')}).`, to: h2h, toLabel: 'Head-to-head' });
    if (streak >= 3) add({ id: 'streak', cat: 'rivals', basis: 'result', weight: 48 + streak * 3, text: `${nW} has now beaten ${nL} ${streak} straight times.`, to: h2h, toLabel: 'Head-to-head' });
    else add({ id: 'series', cat: 'rivals', basis: 'result', weight: 26, text: `${nW} leads the all-time series ${ww}–${ll} after this one.`.replace(/leads the all-time series (\d+)–(\d+)/, (s, a, b) => (Number(a) > Number(b) ? s : Number(a) === Number(b) ? `evened the all-time series at ${a}–${b}` : `pulled to ${a}–${b} in the all-time series`)), to: h2h, toLabel: 'Head-to-head' });
    const po = meet.filter((x) => x.type === 'playoff' && (x.season < g.season || x === g));
    if (g.type === 'playoff' && po.length >= 2) add({ id: 'playoff-meetings', cat: 'playoffs', basis: 'result', weight: 58, text: `Their ${ordinal(po.length)} playoff meeting. ${po.length >= 3 ? 'This rivalry lives in January.' : ''}`.trim(), to: h2h, toLabel: 'Head-to-head' });
  }
  // records: all-time single-week score and margin (the old two-week playoff rounds never count as one score)
  const one = !isSeries(g);
  const allScores = weekly(all.games.filter((x) => x.final)).flatMap((x) => [x.a.points, x.b.points]).sort((a, b) => b - a);
  const rankHi = 1 + allScores.filter((x) => x > W.points).length;
  if (one && rankHi <= 5 && allScores.length > 40) add({ id: 'record-score', cat: 'records', basis: 'result', weight: 72 - rankHi * 3, text: `${whole(W.points)} is the ${rankHi === 1 ? 'highest score' : `${ordinal(rankHi)}-highest score`} in GLDL history.`, to: '/hall?tab=records', toLabel: 'Record book' });
  const lowS = [...allScores].reverse().filter((x) => x > 0); const rankLo = 1 + lowS.filter((x) => x < Lo.points).length;
  if (one && rankLo <= 5 && allScores.length > 40) add({ id: 'record-low', cat: 'records', basis: 'result', weight: 64 - rankLo * 3, text: `${nL}’s ${whole(Lo.points)} is the ${rankLo === 1 ? 'lowest score' : `${ordinal(rankLo)}-lowest score`} in GLDL history.`, to: '/hall?tab=records', toLabel: 'Record book' });
  const margins = all.games.filter((x) => x.final && !isSeries(x)).map((x) => Math.abs(diff(x.a.points, x.b.points))).sort((a, b) => b - a);
  const rankM = 1 + margins.filter((x) => x > m).length;
  if (one && rankM <= 5 && margins.length > 20) add({ id: 'record-blowout', cat: 'records', basis: 'result', weight: 66 - rankM * 3, text: `A ${whole(m)}-point win: the ${rankM === 1 ? 'biggest blowout' : `${ordinal(rankM)}-biggest blowout`} in league history.`, to: '/hall?tab=records', toLabel: 'Record book' });
  // all-play that week (regular season)
  if (g.type === 'regular') {
    const wk = finalReg(all.games, g.season).filter((x) => x.weeks[0] === week).flatMap((x) => [x.a, x.b]);
    if (wk.length >= 6) {
      const beatL = wk.filter((s) => s.rosterId !== Lo.rosterId && s.points < Lo.points).length;
      const lostW = wk.filter((s) => s.rosterId !== W.rosterId && s.points > W.points).length;
      if (beatL >= Math.ceil((wk.length - 1) / 2) + 1) add({ id: 'wrong-opp', cat: 'luck', basis: 'estimate', weight: 50 + beatL * 2, text: `Wrong opponent: ${nL}’s ${whole(Lo.points)} would have beaten ${beatL} of the other ${wk.length - 1} teams this week.`, to: `/teams?tab=luck&season=${g.season}`, toLabel: 'Schedule luck' });
      if (lostW >= Math.ceil((wk.length - 1) / 2) + 1) add({ id: 'right-opp', cat: 'luck', basis: 'estimate', weight: 48 + lostW * 2, text: `Right opponent: ${nW}’s ${whole(W.points)} would have lost to ${lostW} of the other ${wk.length - 1} teams this week.`, to: `/teams?tab=luck&season=${g.season}`, toLabel: 'Schedule luck' });
    }
    // standings before and after
    if (sd) {
      const reg = finalReg(all.games, g.season);
      const rk = (games: Game[], rid: number) => standingsAt(sd.teams, games).overall.findIndex((r) => r.team.rosterId === rid) + 1;
      const bef = reg.filter((x) => x.weeks[0] < week), aft = reg.filter((x) => x.weeks[0] <= week);
      if (bef.length) for (const s of [W, Lo]) { const a = rk(bef, s.rosterId), b = rk(aft, s.rosterId); const pt = sd.league.settings.playoff_teams ?? 6; if (a !== b && ((a > pt) !== (b > pt))) add({ id: `playoff-line-${s.rosterId}`, cat: 'playoffs', basis: 'result', weight: 60, text: b <= pt ? `${nm(s.people)} moved into a playoff spot (${ordinal(a)} → ${ordinal(b)}).` : `${nm(s.people)} fell out of the playoff spots (${ordinal(a)} → ${ordinal(b)}).`, to: '/league?tab=picture', toLabel: 'Playoff picture' }); }
    }
  }
  if (!moves) return out.sort((a, b) => b.weight - a.weight);
  const idx = wrIndex(moves.wr.filter((w) => w.season === g.season && g.weeks.includes(w.week)));
  const slots = slotsOf(sd), pos = posOf(players);
  const wW = g.weeks.length === 1 ? idx.get(`${g.season}|${week}|${W.rosterId}`) : undefined, wL = g.weeks.length === 1 ? idx.get(`${g.season}|${week}|${Lo.rosterId}`) : undefined;
  if (wW && wL && players) {
    const optL = bestLineup(wL, slots, pos);
    if (optL != null && optL > W.points) add({ id: 'should-have', cat: 'lineup', basis: 'hypothetical', weight: 70, text: `${nL} had the players to win: ${his(Lo.people)} best possible lineup scored ${whole(optL)}.`, to: gameLink(g) + '?tab=decisions', toLabel: 'Lineup decisions' });
    const sw = bestSwap(wL, slots, pos);
    if (sw && sw.gain > m) add({ id: 'one-swap', cat: 'lineup', basis: 'hypothetical', weight: 74, players: [sw.in, sw.out], text: `One lineup change flips it: starting ${pname(players, sw.in)} over ${pname(players, sw.out)} was worth +${margin(sw.gain)}.`, to: gameLink(g) + '?tab=whatif', toLabel: 'What if' });
    const topW = wW.starters.filter((p) => p && p !== '0').sort((a, b) => (wW.pp[b] ?? 0) - (wW.pp[a] ?? 0))[0];
    if (topW && (wW.pp[topW] ?? 0) > m) add({ id: 'diff-maker', cat: 'players', basis: 'result', weight: 54, players: [topW], text: `${pname(players, topW)} scored ${whole(wW.pp[topW] ?? 0)} for ${nW}, more than the ${closeM(m)}-point margin.`, to: `/explore/player/${topW}`, toLabel: 'Player' });
    // former players and trades that came back around
    for (const p of wW.starters) {
      if (!p || p === '0' || (wW.pp[p] ?? 0) < 12) continue;
      const leftLoser = moves.events.filter((e) => (e.season < g.season || (e.season === g.season && e.leg <= week)) && e.legs.some((l) => l.asset === `player:${p}` && l.from != null && peopleAt(all, e.season, l.from).some((x) => Lo.people.includes(x)))).pop();
      if (leftLoser) add({ id: `revenge-${p}`, cat: 'trades', basis: 'result', weight: 62 + Math.min(10, (wW.pp[p] ?? 0) / 4), players: [p], text: leftLoser.kind === 'expansion_cut' || leftLoser.kind === 'offseason_cut' ? `Revenge game: ${pname(players, p)}, cut from ${nL}’s roster in the 2026 ${leftLoser.kind === 'offseason_cut' ? 'offseason cuts' : 'expansion'}, scored ${whole(wW.pp[p] ?? 0)} against ${him(Lo.people)}.` : `Revenge game: ${pname(players, p)}, ${leftLoser.kind === 'trade' ? 'traded away' : 'let go'} by ${nL} in ${leftLoser.season}, scored ${whole(wW.pp[p] ?? 0)} against ${him(Lo.people)}.`, to: `/explore/player/${p}?tab=trades`, toLabel: 'GLDL history' });
    }
  }
  return out.sort((a, b) => b.weight - a.weight);
}

/** Before (or during) a game: the series, the last meeting, form and the stakes. Nothing projected is stated as fact. */
export function previewStories(C: Ctx, season: string, week: number, ridA: number, ridB: number): Story[] {
  const { all } = C; const out: Story[] = [];
  const sd = all.seasons.find((x) => x.season === season); if (!sd) return out;
  const ta = sd.teams.find((t) => t.rosterId === ridA), tb = sd.teams.find((t) => t.rosterId === ridB); if (!ta || !tb) return out;
  const isA = (x: Side) => x.people.some((p) => ta.people.includes(p)), isB = (x: Side) => x.people.some((p) => tb.people.includes(p));
  const meet = all.games.filter((g) => g.final && ((isA(g.a) && isB(g.b)) || (isA(g.b) && isB(g.a))) && (g.season < season || (g.season === season && g.weeks[0] < week))).sort((a, b) => a.season.localeCompare(b.season) || a.weeks[0] - b.weeks[0]);
  const h2h = `/explore/h2h?a=${ta.people[0]}&b=${tb.people[0]}`;
  const nA = nm(ta.people), nB = nm(tb.people);
  if (!meet.length) out.push({ id: 'pv-first', cat: 'rivals', basis: 'result', weight: 40, text: `First meeting between ${nA} and ${nB}.`, to: h2h, toLabel: 'Head-to-head' });
  else {
    const aw = meet.filter((g) => { const [me, op] = isA(g.a) ? [g.a, g.b] : [g.b, g.a]; return me.points > op.points; }).length, bw = meet.filter((g) => { const [me, op] = isA(g.a) ? [g.a, g.b] : [g.b, g.a]; return me.points < op.points; }).length;
    out.push({ id: 'pv-series', cat: 'rivals', basis: 'result', weight: 50, text: aw === bw ? `All square: ${aw}–${bw} all-time.` : `${aw > bw ? nA : nB} leads the all-time series ${Math.max(aw, bw)}–${Math.min(aw, bw)}.`, to: h2h, toLabel: 'Head-to-head' });
    const last = meet[meet.length - 1]; const [lw, ll] = last.a.points > last.b.points ? [last.a, last.b] : [last.b, last.a];
    out.push({ id: 'pv-last', cat: 'rivals', basis: 'result', weight: 44, game: last.id, text: `Last time (${last.season} Week ${last.weeks[0]}): ${nm(lw.people)} won ${scorePair(lw.points, ll.points)}${Math.abs(diff(lw.points, ll.points)) < 5 ? `, by ${closeM(diff(lw.points, ll.points))}` : ''}.`, to: gameLink(last), toLabel: 'That game' });
    const po = meet.filter((g) => g.type === 'playoff').length;
    if (po >= 2) out.push({ id: 'pv-playoffs', cat: 'playoffs', basis: 'result', weight: 52, text: `They’ve met ${po} times in the playoffs.`, to: h2h, toLabel: 'Head-to-head' });
  }
  // form: last three results each
  // every finished game counts, playoff and placement games too: a team that just won its playoff game is not on a
  // losing streak, and the W/L strip above the story already counts them this way
  const form = (rid: number) => all.games.filter((g) => g.season === season && g.final && g.weeks[g.weeks.length - 1] < week && (g.a.rosterId === rid || g.b.rosterId === rid)).sort((a, b) => b.weeks[0] - a.weeks[0]).slice(0, 3).map((g) => { const [me, op] = sideOf(g, rid); return me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T'; });
  const fa = form(ridA), fb = form(ridB);
  if (fa.length === 3 && fa.every((x) => x === fa[0])) out.push({ id: 'pv-form-a', cat: 'history', basis: 'result', weight: 42, text: `${nA} has ${fa[0] === 'W' ? 'won' : 'lost'} 3 straight.`, to: teamLink(season, ridA), toLabel: 'Team' });
  if (fb.length === 3 && fb.every((x) => x === fb[0])) out.push({ id: 'pv-form-b', cat: 'history', basis: 'result', weight: 42, text: `${nB} has ${fb[0] === 'W' ? 'won' : 'lost'} 3 straight.`, to: teamLink(season, ridB), toLabel: 'Team' });
  return out.sort((a, b) => b.weight - a.weight);
}

// ---------- players ----------
export function playerStories(C: Ctx, pid: string): Story[] {
  return cached(C.all, `p:${pid}:${C.moves ? 1 : 0}`, () => buildPlayer(C, pid));
}
function buildPlayer(C: Ctx, pid: string): Story[] {
  const { all, moves, players } = C; const out: Story[] = [];
  if (!moves) return out;
  const add = (s: Omit<Story, 'players'>) => out.push({ ...s, players: [pid] });
  const name = pname(players, pid);
  const starts = moves.wr.filter((w) => w.starters.includes(pid) && w.pp[pid] != null);
  if (!starts.length) return out;
  const gameFor = (w: WeekRoster) => all.games.find((g) => g.season === w.season && g.weeks.includes(w.week) && (g.a.rosterId === w.roster || g.b.rosterId === w.roster) && g.final);
  // per manager
  const byPerson = new Map<string, number>(); let total = 0;
  for (const w of starts) { const ppl = peopleAt(all, w.season, w.roster); const k = ppl.join('+'); byPerson.set(k, (byPerson.get(k) ?? 0) + (w.pp[pid] ?? 0)); total += w.pp[pid] ?? 0; }
  if (byPerson.size >= 3) add({ id: 'journeyman', cat: 'history', basis: 'result', weight: 52 + byPerson.size * 2, text: `Started for ${byPerson.size} different GLDL managers: ${[...byPerson].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${nm(k.split('+'))} (${whole(v)})`).join(', ')}.`, to: `/explore/revolving?tab=journey&p=${pid}`, toLabel: 'Every team' });
  // decided games: started in a win and outscored the margin
  let decided = 0; const champs: string[] = [];
  for (const w of starts) { const g = gameFor(w); if (!g) continue; const [me, op] = sideOf(g, w.roster); if (me.points > op.points && (w.pp[pid] ?? 0) > diff(me.points, op.points)) decided++; }
  if (decided >= 5) add({ id: 'decided', cat: 'players', basis: 'result', weight: 44 + Math.min(16, decided), text: `In ${plural(decided, 'win')}, ${name} alone scored more than the margin of victory.`, to: `/explore/analytics?tab=carry`, toLabel: 'Carry Index' });
  // titles
  for (const h of HISTORY) for (const c of h.champions) {
    const g = all.games.find((x) => x.season === h.season && x.type === 'playoff' && x.final && (x.label ?? '').toLowerCase().includes('champ') && [x.a, x.b].some((s) => s.people.some((p) => c.people.includes(p))));
    if (!g) continue;
    const side = [g.a, g.b].find((s) => s.people.some((p) => c.people.includes(p)))!;
    if (starts.some((w) => w.season === h.season && w.roster === side.rosterId && g.weeks.includes(w.week))) champs.push(`${h.season} (${nm(c.people)})`);
  }
  if (champs.length) add({ id: 'rings', cat: 'playoffs', basis: 'result', weight: 64 + champs.length * 6, text: `Started in ${champs.length === 1 ? 'a championship win' : `${champs.length} championship wins`}: ${champs.join(', ')}.`, to: `/hall?tab=titles`, toLabel: 'Championship DNA' });
  // biggest single game in GLDL
  const best = [...starts].sort((a, b) => (b.pp[pid] ?? 0) - (a.pp[pid] ?? 0))[0];
  const g = gameFor(best);
  if (best && (best.pp[pid] ?? 0) >= 30) add({ id: 'best-game', cat: 'records', basis: 'result', weight: 40 + Math.min(20, (best.pp[pid] ?? 0) - 30), text: `Best GLDL game: ${whole(best.pp[pid] ?? 0)} in ${best.season} Week ${best.week} for ${nm(peopleAt(all, best.season, best.roster))}.`, to: g ? gameLink(g) : undefined, toLabel: 'The matchup' });
  // villain: points scored against one manager
  const vs = new Map<string, { pts: number; n: number }>();
  for (const w of starts) { const gg = gameFor(w); if (!gg) continue; const [, op] = sideOf(gg, w.roster); const k = op.people.join('+'); const v = vs.get(k) ?? { pts: 0, n: 0 }; v.pts += w.pp[pid] ?? 0; v.n++; vs.set(k, v); }
  const vill = [...vs].filter(([, v]) => v.n >= 3).sort((a, b) => b[1].pts / b[1].n - a[1].pts / a[1].n)[0];
  const avg = total / starts.length;
  if (vill && vill[1].pts / vill[1].n >= avg * 1.4 && vill[1].pts / vill[1].n >= 15) add({ id: 'villain', cat: 'rivals', basis: 'result', weight: 50, text: `${nm(vill[0].split('+'))}’s nemesis: ${margin(vill[1].pts / vill[1].n)} points a game against ${him(vill[0].split('+'))} in ${plural(vill[1].n, 'start')}, ${margin(avg)} against everyone else combined.`.replace(/, [\d.]+ against everyone else combined/, `, versus ${margin(avg)} overall`), to: `/explore/heartbreak?tab=nemeses`, toLabel: 'Fantasy nemeses' });
  // carried a team season: his share of that team's starting points
  const teamTot = new Map<string, number>(), mineTot = new Map<string, number>();
  for (const w of moves.wr) { const k = `${w.season}|${w.roster}`; if (!starts.some((x) => x.season === w.season && x.roster === w.roster)) continue; for (const p of w.starters) { if (!p || p === '0') continue; teamTot.set(k, (teamTot.get(k) ?? 0) + (w.pp[p] ?? 0)); if (p === pid) mineTot.set(k, (mineTot.get(k) ?? 0) + (w.pp[p] ?? 0)); } }
  const carried = [...mineTot].map(([k, v]) => ({ k, s: v / (teamTot.get(k) || 1) })).sort((a, b) => b.s - a.s)[0];
  if (carried && carried.s >= 0.15) { const [season, rid] = carried.k.split('|'); add({ id: 'carry', cat: 'players', basis: 'result', weight: 48 + carried.s * 40, text: `Carried ${nm(peopleAt(all, season, Number(rid)))}’s ${season} team: ${pct(carried.s)} of its starting points.`, to: `/explore/analytics?tab=carry&season=${season}&team=${rid}`, toLabel: 'Carry Index' }); }
  // trades
  const trades = moves.events.filter((e) => e.kind === 'trade' && e.legs.some((l) => l.asset === `player:${pid}`));
  if (trades.length >= 2) add({ id: 'traded', cat: 'trades', basis: 'result', weight: 42 + trades.length * 3, text: `Traded ${plural(trades.length, 'time')} in GLDL.`, to: `/explore/player/${pid}?tab=trades`, toLabel: 'Trade history' });
  return out.sort((a, b) => b.weight - a.weight);
}

// ---------- franchise (a manager's whole history) ----------
export function personStories(C: Ctx, person: string): Story[] {
  return cached(C.all, `m:${person}:${C.moves ? 1 : 0}:${C.players ? 1 : 0}`, () => buildPerson(C, person));
}
function buildPerson(C: Ctx, person: string): Story[] {
  const { all } = C; const out: Story[] = [];
  const add = (s: Story) => out.push({ ...s, people: [person] });
  const mine = (s: Side) => s.people.includes(person as never);
  const games = all.games.filter((g) => g.final && (mine(g.a) || mine(g.b)));
  if (!games.length) return out;
  // nemesis and favorite opponent (4+ games)
  const vs = new Map<string, { w: number; l: number }>();
  for (const g of games) { const [me, op] = mine(g.a) ? [g.a, g.b] : [g.b, g.a]; for (const o of op.people) { const r = vs.get(o) ?? { w: 0, l: 0 }; if (me.points > op.points) r.w++; else if (me.points < op.points) r.l++; vs.set(o, r); } }
  const rows = [...vs].filter(([, r]) => r.w + r.l >= 4);
  const worst = [...rows].sort((a, b) => a[1].w / (a[1].w + a[1].l) - b[1].w / (b[1].w + b[1].l))[0];
  const best = [...rows].sort((a, b) => b[1].w / (b[1].w + b[1].l) - a[1].w / (a[1].w + a[1].l))[0];
  if (worst && worst[1].l - worst[1].w >= 2) add({ id: 'nemesis', cat: 'rivals', basis: 'result', weight: 58, text: `Kryptonite: ${worst[1].w}–${worst[1].l} all-time against ${nm([worst[0]])}.`, to: `/explore/h2h?a=${person}&b=${worst[0]}`, toLabel: 'Head-to-head' });
  if (best && best[1].w - best[1].l >= 3) add({ id: 'favorite', cat: 'rivals', basis: 'result', weight: 52, text: `Owns ${nm([best[0]])}: ${best[1].w}–${best[1].l} all-time.`, to: `/explore/h2h?a=${person}&b=${best[0]}`, toLabel: 'Head-to-head' });
  // closest to a title without winning it / finals record
  const finals = games.filter((g) => g.type === 'playoff' && (g.label ?? '').toLowerCase().includes('champ'));
  const lostFinals = finals.filter((g) => { const [me, op] = mine(g.a) ? [g.a, g.b] : [g.b, g.a]; return me.points < op.points; });
  const titles = HISTORY.filter((h) => h.champions.some((c) => c.people.includes(person as never))).map((h) => h.season);
  if (lostFinals.length) {
    const near = [...lostFinals].sort((a, b) => Math.abs(diff(a.a.points, a.b.points)) - Math.abs(diff(b.a.points, b.b.points)))[0];
    const co = HISTORY.find((h) => h.season === near.season)?.champions.some((c) => c.people.includes(person as never));
    if (!co) add({ id: 'final-near', cat: 'playoffs', basis: 'result', weight: 50 + (Math.abs(diff(near.a.points, near.b.points)) < 10 ? 12 : 0), game: near.id, text: `Closest call: lost the ${near.season} championship by ${closeM(diff(near.a.points, near.b.points))}.`, to: gameLink(near), toLabel: 'The final' });
  }
  if (titles.length >= 2) add({ id: 'titles', cat: 'playoffs', basis: 'result', weight: 70, text: `${titles.length}-time champion (${titles.sort().join(', ')}).`, to: '/hall', toLabel: 'Trophy room' });
  // all-time luck across seasons (all-play)
  let luck = 0, seasons = 0;
  for (const sd of all.seasons) {
    const t = sd.teams.find((x) => x.people.includes(person as never)); if (!t) continue;
    const reg = finalReg(all.games, sd.season); if (!reg.length) continue;
    const upTo = Math.max(...reg.map((g) => g.weeks[0]));
    const r = luckRows(reg, [t.key], upTo, 'allplay')[0]; if (r) { luck += r.luck; seasons++; }
  }
  if (seasons >= 2 && Math.abs(luck) >= 2) add({ id: 'luck-career', cat: 'luck', basis: 'estimate', weight: 48 + Math.abs(luck) * 3, text: luck > 0 ? `Lucky career: about ${plural(Math.round(luck), 'more win')} than ${his([person])} scores deserved over ${seasons} Sleeper seasons.` : `Snakebitten: about ${plural(Math.round(-luck), 'fewer win', 'fewer wins')} than ${his([person])} scores deserved over ${seasons} Sleeper seasons.`, to: '/teams?tab=luck', toLabel: 'Schedule luck' });
  // every season's team storylines roll up
  for (const sd of all.seasons) { const t = sd.teams.find((x) => x.people.includes(person as never)); if (!t) continue; for (const s of teamSeasonStories(C, sd.season).get(t.rosterId) ?? []) if (s.weight >= 62) out.push({ ...s, text: `${sd.season}: ${s.text}`, weight: s.weight - 8 }); }
  return out.sort((a, b) => b.weight - a.weight);
}

/** Stories for one team season, highest weight first. */
export function forTeam(C: Ctx, season: string, rid: number) { return [...(teamSeasonStories(C, season).get(rid) ?? [])].sort((a, b) => b.weight - a.weight); }
/** League-wide: the best stories across every team in a season. */
export function forSeason(C: Ctx, season: string) { return [...teamSeasonStories(C, season).values()].flat().map((s) => (s.who && !s.text.includes(s.who) ? { ...s, text: `${s.who} · ${s.text}` } : s)).sort((a, b) => b.weight - a.weight); }
export { teamLink };

/** Franchise lineage: earlier managers of the same Sleeper roster (Sleeper keeps roster ids when a league
 *  renews), newest first. Records stay with each person; this only shows whose roster was inherited. */
export function lineageOf(all: AllData, season: string, rid: number): { people: string[]; from: string; to: string }[] {
  const seasons = [...all.seasons].sort((a, b) => b.season.localeCompare(a.season)).filter((s) => s.season < season);
  const me = all.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === rid);
  if (!me) return [];
  const out: { people: string[]; from: string; to: string }[] = [];
  let prev = me.people.join('+');
  for (const s of seasons) {
    const t = s.teams.find((x) => x.rosterId === rid); if (!t) break;
    const k = t.people.join('+');
    if (k !== prev && !t.people.some((p) => me.people.includes(p))) {
      const last = out[out.length - 1];
      if (last && last.people.join('+') === k) last.from = s.season; else out.push({ people: t.people, from: s.season, to: s.season });
    } else if (out.length) { const last = out[out.length - 1]; if (last.people.join('+') === k) last.from = s.season; }
    prev = k;
  }
  return out;
}

// ---------- franchise report: the questions members actually ask ----------
export interface Answer { q: string; a: string; to?: string; toLabel?: string; basis: Basis; pending?: boolean }
export function franchiseReport(C: Ctx, person: string): Answer[] {
  return cached(C.all, `fr:${person}:${C.moves ? 1 : 0}:${C.players ? 1 : 0}`, () => buildReport(C, person));
}
function buildReport(C: Ctx, person: string): Answer[] {
  const { all, moves, players } = C; const out: Answer[] = [];
  const pos = posOf(players);
  const isMe = (ppl: string[]) => ppl.includes(person as never);
  const mySeasons = all.seasons.filter((s) => s.teams.some((t) => isMe(t.people))).sort((a, b) => a.season.localeCompare(b.season));
  const teamOf = (sd: SeasonData) => sd.teams.find((t) => isMe(t.people))!;
  const need = 'Needs lineups and transactions, still loading.';

  // 1. Why did I miss the playoffs?
  {
    const missed = [...mySeasons].reverse().map((sd) => {
      const reg = finalReg(all.games, sd.season); if (!reg.length) return null;
      const regWeeks = sd.league.settings.playoff_week_start ? sd.league.settings.playoff_week_start - 1 : 14;
      const done = Math.max(...reg.map((g) => g.weeks[0])) >= regWeeks;
      if (!done) return null;
      const st = standings(sd.teams, reg).overall; const t = teamOf(sd);
      const pt = sd.league.settings.playoff_teams || 4; const rank = st.findIndex((r) => r.team.rosterId === t.rosterId) + 1;
      const inPlayoffs = all.games.some((g) => g.season === sd.season && g.type === 'playoff' && (g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId));
      return inPlayoffs || rank <= pt ? null : { sd, t, rank, cut: st[pt - 1], reg };
    }).find(Boolean);
    if (!missed) out.push({ q: 'Why did I miss the playoffs?', a: mySeasons.length ? 'You haven’t: playoffs every finished Sleeper season.' : 'No finished seasons yet.', basis: 'result' });
    else {
      const { sd, t, rank, cut, reg } = missed;
      const mine = reg.filter((g) => g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId).map((g) => sideOf(g, t.rosterId));
      const close = mine.filter(([me, op]) => me.points < op.points && diff(op.points, me.points) < CLOSE).length;
      const gb = (cut.team.wins - t.wins + (t.losses - cut.team.losses)) / 2;
      const luck = luckRows(reg, [t.key], Math.max(...reg.map((g) => g.weeks[0])), 'allplay')[0];
      let lineup = 0;
      if (moves && players) { const idx = wrIndex(moves.wr.filter((w) => w.season === sd.season)); for (const g of reg.filter((x) => x.a.rosterId === t.rosterId || x.b.rosterId === t.rosterId)) { const [me, op] = sideOf(g, t.rosterId); const opt = bestLineup(idx.get(`${sd.season}|${g.weeks[0]}|${t.rosterId}`), slotsOf(sd), pos); if (opt != null && me.points < op.points && opt > op.points) lineup++; } }
      const bits = [close ? `${plural(close, 'loss', 'losses')} by under ${CLOSE}` : '', lineup ? `${plural(lineup, 'loss', 'losses')} your best lineup would have won` : '', luck ? `scores worth about ${margin(luck.exp)} wins` : ''].filter(Boolean);
      out.push({ q: 'Why did I miss the playoffs?', a: `${sd.season}: ${ordinal(rank)} at ${t.wins}–${t.losses}, ${gb > 0 ? `${margin(gb)} game${gb === 1 ? '' : 's'} behind` : 'on the wrong side of the tiebreaker with'} ${nm(cut.team.people)} for the last spot.${bits.length ? ` Along the way: ${bits.join(', ')}.` : ''}`, to: `/team/${sd.season}/${t.rosterId}`, toLabel: `${sd.season} team page`, basis: 'result' });
    }
  }
  // 2. Who gets the best of me?
  {
    const vs = new Map<string, { w: number; l: number }>();
    for (const g of all.games.filter((x) => x.final && (isMe(x.a.people) || isMe(x.b.people)))) { const [me, op] = isMe(g.a.people) ? [g.a, g.b] : [g.b, g.a]; const k = op.people.join('+'); const r = vs.get(k) ?? { w: 0, l: 0 }; if (me.points > op.points) r.w++; else if (me.points < op.points) r.l++; vs.set(k, r); }
    const worst = [...vs].filter(([, r]) => r.w + r.l >= 3 && r.l > r.w).sort((a, b) => a[1].w / (a[1].w + a[1].l) - b[1].w / (b[1].w + b[1].l) || b[1].l - a[1].l)[0];
    out.push(worst ? { q: 'Who has gotten the best of me?', a: `${nm(worst[0].split('+'))}: you’re ${worst[1].w}–${worst[1].l} against ${him(worst[0].split('+'))}, every game type included.`, to: `/explore/h2h?a=${person}&b=${worst[0].split('+')[0]}`, toLabel: 'Head-to-head', basis: 'result' } : { q: 'Who has gotten the best of me?', a: [...vs.values()].some((r) => r.w + r.l >= 3) ? 'Nobody: you have a .500 or better record against every manager you’ve played at least 3 times.' : 'Not enough games against any one manager yet (3 needed).', basis: 'result' });
  }
  if (!moves) { for (const q of ['What was the best trade I ever made?', 'Which player has meant the most to my franchise?', 'How many games have lineup calls cost me?', 'Which draft picks still matter today?']) out.push({ q, a: need, basis: 'result', pending: true }); }
  else {
    const ownsAt = (season: string, rid: number | null) => isMe(peopleAt(all, season, rid));
    // started points by player for this franchise, keyed by when they were earned
    const startedFor = (pid: string, mineSide: boolean, other?: string[], after?: MoveEvent) => moves.wr.filter((w) => (!after || w.season > after.season || (w.season === after.season && w.week >= after.leg)) && w.starters.includes(pid) && (mineSide ? ownsAt(w.season, w.roster) : peopleAt(all, w.season, w.roster).some((p) => other?.includes(p)))).reduce((s, w) => s + (w.pp[pid] ?? 0), 0);
    // 3. best trade: starting points of what came in, minus what the partner started from what went out
    const trades = moves.events.filter((e) => e.kind === 'trade' && e.legs.some((l) => ownsAt(e.season, l.to) || ownsAt(e.season, l.from)));
    let best: { e: MoveEvent; net: number; got: string[]; partner: string[] } | null = null;
    for (const e of trades) {
      const got = e.legs.filter((l) => ownsAt(e.season, l.to) && l.asset.startsWith('player:')).map((l) => l.asset.slice(7));
      const gave = e.legs.filter((l) => ownsAt(e.season, l.from) && l.asset.startsWith('player:')).map((l) => l.asset.slice(7));
      const partner = [...new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((r): r is number => r != null && !ownsAt(e.season, r)).flatMap((r) => peopleAt(all, e.season, r)))];
      const net = got.reduce((s, p) => s + startedFor(p, true, undefined, e), 0) - gave.reduce((s, p) => s + startedFor(p, false, partner, e), 0);
      if (!best || net > best.net) best = { e, net, got, partner };
    }
    out.push(best && best.net > 0 ? { q: 'What was the best trade I ever made?', a: `${best.e.season}${best.e.leg ? `, Week ${best.e.leg}` : ''} with ${nm(best.partner)}: ${best.got.map((p) => pname(players, p)).join(', ') || 'picks'} came in. In starting lineups since, that’s +${whole(best.net)} points for you over what ${nm(best.partner)} started from your side (the History view; the trade page also shows value today).`, to: `/explore/trade/${best.e.id}`, toLabel: 'That trade', basis: 'result' } : { q: 'What was the best trade I ever made?', a: trades.length ? `None of your ${plural(trades.length, 'trade')} has paid off in starting-lineup points yet.` : 'You haven’t made a trade in Sleeper.', to: `/explore/trades?owner=${person}`, toLabel: 'Trades', basis: 'result' });
    // 4. most valuable player to the franchise
    const by = new Map<string, { pts: number; seasons: Set<string> }>();
    for (const w of moves.wr) if (ownsAt(w.season, w.roster)) for (const p of w.starters) { if (!p || p === '0') continue; const e = by.get(p) ?? { pts: 0, seasons: new Set() }; e.pts += w.pp[p] ?? 0; e.seasons.add(w.season); by.set(p, e); }
    const top = [...by].sort((a, b) => b[1].pts - a[1].pts).slice(0, 3);
    out.push(top.length ? { q: 'Which player has meant the most to my franchise?', a: `${pname(players, top[0][0])}: ${whole(top[0][1].pts)} starting points over ${plural(top[0][1].seasons.size, 'season')}.${top[1] ? ` Then ${top.slice(1).map(([p, e]) => `${pname(players, p)} (${whole(e.pts)})`).join(' and ')}.` : ''}`, to: `/explore/player/${top[0][0]}`, toLabel: 'Player', basis: 'result' } : { q: 'Which player has meant the most to my franchise?', a: 'No lineup data yet.', basis: 'result' });
    // 5. lineup calls
    let lost = 0, games = 0; const worstSeason = new Map<string, number>();
    if (players) for (const sd of mySeasons) { const t = teamOf(sd); const idx = wrIndex(moves.wr.filter((w) => w.season === sd.season)); for (const g of finalReg(all.games, sd.season).filter((x) => x.a.rosterId === t.rosterId || x.b.rosterId === t.rosterId)) { const [me, op] = sideOf(g, t.rosterId); const opt = bestLineup(idx.get(`${sd.season}|${g.weeks[0]}|${t.rosterId}`), slotsOf(sd), pos); if (opt == null) continue; games++; if (me.points < op.points && opt > op.points) { lost++; worstSeason.set(sd.season, (worstSeason.get(sd.season) ?? 0) + 1); } } }
    const ws = [...worstSeason].sort((a, b) => b[1] - a[1])[0];
    out.push({ q: 'How many games have lineup calls cost me?', a: games ? `${plural(lost, 'regular-season loss', 'regular-season losses')} in ${plural(games, 'game')} with lineup data that the best possible lineup from your own roster would have won${ws ? ` (worst: ${ws[0]}, ${ws[1]})` : ''}. Hindsight, not a grade: nobody sets the perfect lineup.` : 'No lineup data yet.', to: `/explore/report?season=${mySeasons[mySeasons.length - 1]?.season ?? ''}&team=${mySeasons.length ? teamOf(mySeasons[mySeasons.length - 1]).rosterId : ''}`, toLabel: 'The Perfect GM', basis: 'hypothetical' });
    // 6. draft picks that still matter
    const cur = all.seasons[0]; const ct = cur?.teams.find((t) => isMe(t.people));
    const roster = new Set(cur?.rosters.find((r) => r.roster_id === ct?.rosterId)?.players ?? []);
    const mine = moves.events.filter((e) => e.kind === 'draft' && e.legs.some((l) => ownsAt(e.season, l.to))).map((e) => e.legs.find((l) => ownsAt(e.season, l.to))!.asset.slice(7)).filter((p) => roster.has(p));
    const curPts = (p: string) => moves.wr.filter((w) => w.season === cur.season && ct && w.roster === ct.rosterId && w.starters.includes(p)).reduce((s, w) => s + (w.pp[p] ?? 0), 0);
    const ranked = mine.map((p) => ({ p, v: curPts(p) })).sort((a, b) => b.v - a.v);
    out.push(ct ? { q: 'Which of my draft picks still matter today?', a: ranked.length ? `${plural(ranked.length, 'player')} you drafted ${ranked.length === 1 ? 'is' : 'are'} still on your roster${ranked[0].v > 0 ? `; ${pname(players, ranked[0].p)} leads with ${whole(ranked[0].v)} starting points in ${cur.season}` : ''}.` : 'None of the players you drafted in Sleeper are still on your roster.', to: `/explore/movement?tab=origins&season=${cur.season}&team=${ct.rosterId}`, toLabel: 'Roster origins', basis: 'result' } : { q: 'Which of my draft picks still matter today?', a: 'Not in the current season.', basis: 'result' });
    // 7. what makes my team different: where its starting points came from, against the league
    const mixAll = cached(all, `mix:${moves.events.length}`, () => {
      const idx = acquisitions(moves.events); const by = new Map<string, Record<Origin, number> & { tot: number }>();
      for (const w of moves.wr) { const k = peopleAt(all, w.season, w.roster).join('+'); const o = by.get(k) ?? { draft: 0, trade: 0, fa: 0, other: 0, tot: 0 }; for (const p of w.starters) { if (!p || p === '0') continue; const v = w.pp[p] ?? 0; o[originAt(idx, p, w.roster, w.season, w.week).origin] += v; o.tot += v; } by.set(k, o); }
      return by;
    });
    const meMix = [...mixAll].filter(([k]) => isMe(k.split('+'))).reduce((o, [, v]) => ({ draft: o.draft + v.draft, trade: o.trade + v.trade, fa: o.fa + v.fa, other: o.other + v.other, tot: o.tot + v.tot }), { draft: 0, trade: 0, fa: 0, other: 0, tot: 0 });
    const lg = [...mixAll.values()].reduce((o, v) => ({ draft: o.draft + v.draft, trade: o.trade + v.trade, fa: o.fa + v.fa, tot: o.tot + v.tot }), { draft: 0, trade: 0, fa: 0, tot: 0 });
    if (meMix.tot && lg.tot) {
      const LBL: Record<'draft' | 'trade' | 'fa', string> = { draft: 'the draft (including the startup roster)', trade: 'trades', fa: 'waivers and free agency' };
      const gap = (['draft', 'trade', 'fa'] as const).map((k) => ({ k, me: meMix[k] / meMix.tot, lg: lg[k] / lg.tot })).sort((a, b) => Math.abs(b.me - b.lg) - Math.abs(a.me - a.lg))[0];
      out.push({ q: 'What makes my team different from everyone else’s?', a: `How it’s built: ${pct(gap.me)} of your starting points came from ${LBL[gap.k]}, against ${pct(gap.lg)} league-wide. ${gap.me > gap.lg ? 'That’s your signature.' : 'You lean on it less than anyone would guess.'}`, to: `/explore/movement?tab=origins`, toLabel: 'Roster origins', basis: 'result' });
    }
  }
  // 8. luck
  {
    let luck = 0, n = 0, w = 0, exp = 0;
    for (const sd of mySeasons) { const reg = finalReg(all.games, sd.season); if (!reg.length) continue; const t = teamOf(sd); const r = luckRows(reg, [t.key], Math.max(...reg.map((g) => g.weeks[0])), 'allplay')[0]; if (!r) continue; luck += r.luck; n++; w += r.wins; exp += r.exp; }
    out.push({ q: 'How much has luck affected my record?', a: n ? `Over ${plural(n, 'Sleeper season')}: ${w} regular-season wins from scores worth about ${margin(exp)}. ${Math.abs(luck) < 1 ? 'Luck has basically evened out.' : luck > 0 ? `Luck has handed you about ${plural(Math.round(luck), 'extra win')}.` : `Bad luck has cost you about ${plural(Math.round(-luck), 'win')}.`}` : 'No finished games yet.', to: '/teams?tab=luck', toLabel: 'Schedule luck', basis: 'estimate' });
  }
  // 9. how close to a title
  {
    const titles = HISTORY.filter((h) => h.champions.some((c) => isMe(c.people))).map((h) => h.season).sort();
    const finals = all.games.filter((g) => g.final && g.type === 'playoff' && (g.label ?? '').toLowerCase().includes('champ') && (isMe(g.a.people) || isMe(g.b.people)));
    const lostF = finals.filter((g) => { const [me, op] = isMe(g.a.people) ? [g.a, g.b] : [g.b, g.a]; return me.points < op.points && !titles.includes(g.season); });
    const closest = [...lostF].sort((a, b) => Math.abs(diff(a.a.points, a.b.points)) - Math.abs(diff(b.a.points, b.b.points)))[0];
    out.push({ q: 'How close have I come to a championship?', a: titles.length ? `${titles.length === 1 ? 'Champion' : `${titles.length}-time champion`}: ${titles.join(', ')}.${lostF.length ? ` Plus ${plural(lostF.length, 'lost final')}${closest ? `, the closest by ${closeM(diff(closest.a.points, closest.b.points))} in ${closest.season}` : ''}.` : ''}` : closest ? `${plural(lostF.length, 'trip')} to the final, the closest a ${closeM(diff(closest.a.points, closest.b.points))}-point loss in ${closest.season}.` : 'No championship game appearance in the Sleeper era yet.', to: closest ? gameLink(closest) : '/hall', toLabel: closest ? 'The final' : 'Trophy room', basis: 'result' });
  }
  // 10. roster without trades
  out.push({ q: 'What would my roster look like if I had never traded?', a: 'The What could have been page rebuilds your lineups with every trade undone and shows what each deal changed.', to: `/explore/whatif-rosters?tab=could&wir-tab=trades&owner=${person}`, toLabel: 'Trades undone', basis: 'hypothetical' });
  return out;
}

// ---------- storylines that need every week's NFL stat lines (touchdowns, 50+ yard bonus) ----------
type WStats = Map<number, Map<string, Record<string, number>>>;
/** Team season stories from full weekly stats. The caller loads the stats in the background. */
export function statTeamStories(C: Ctx, season: string, stats: WStats): Map<number, Story[]> {
  return cached(stats, `st:${season}`, () => {
    const { all } = C; const out = new Map<number, Story[]>();
    const sd = all.seasons.find((s) => s.season === season); const raw = all.raw[season]?.raw;
    if (!sd || !raw) return out;
    const games = all.games.filter((g) => g.season === season);
    const scoring = sd.league.scoring_settings ?? {};
    const push = (rid: number, s: Story) => out.set(rid, [...(out.get(rid) ?? []), { ...s, season, team: `${season}:${rid}`, who: nm(sd.teams.find((t) => t.rosterId === rid)?.people ?? []) }]);
    const td = teamTd(games, raw, stats, scoring);
    if (td.length >= 4) {
      const hi = td[0], lo = td[td.length - 1];
      push(hi.rosterId, { id: 'td-most', cat: 'players', basis: 'result', weight: 52, text: `Lives and dies by the end zone: ${pct(hi.share)} of starting points came from touchdowns, the most in the league.`, to: `/explore/analytics?tab=td&season=${season}&team=${hi.rosterId}`, toLabel: 'TD dependency' });
      push(lo.rosterId, { id: 'td-least', cat: 'players', basis: 'result', weight: 44, text: `Yardage grinders: only ${pct(lo.share)} of starting points came from touchdowns, the fewest in the league.`, to: `/explore/analytics?tab=td&season=${season}&team=${lo.rosterId}`, toLabel: 'TD dependency' });
      for (const r of td) if (r.tdWins >= 2) push(r.rosterId, { id: 'td-wins', cat: 'players', basis: 'hypothetical', weight: 46 + r.tdWins * 3, text: `${plural(r.tdWins, 'win')} that would have been losses with every touchdown taken off both sides.`, to: `/explore/analytics?tab=td&season=${season}&team=${r.rosterId}`, toLabel: 'TD dependency' });
    }
    const rules = bonusRules(scoring);
    if (rules.length) {
      const flips = rescore(games, raw, stats, rules, 0, rules[0].dist).filter((g) => g.cur[0] !== g.cur[1] && (g.cur[0] > g.cur[1]) !== (g.test[0] > g.test[1]));
      const gained = new Map<number, number>(), lost = new Map<number, number>();
      for (const g of flips) { const w = g.cur[0] > g.cur[1] ? g.a : g.b, l = w === g.a ? g.b : g.a; gained.set(w, (gained.get(w) ?? 0) + 1); lost.set(l, (lost.get(l) ?? 0) + 1); }
      for (const [rid, n] of gained) push(rid, { id: 'bonus-won', cat: 'records', basis: 'hypothetical', weight: 48 + n * 4, text: `The 50+ yard bonus decided ${plural(n, 'game')} in ${his(sd.teams.find((t) => t.rosterId === rid)?.people ?? [])} favor: without it, ${n === 1 ? 'that one' : 'those'} would have been ${n === 1 ? 'a loss' : 'losses'}.`, to: `/explore/analytics?tab=bonus&season=${season}`, toLabel: '50+ yard bonus' });
      for (const [rid, n] of lost) push(rid, { id: 'bonus-lost', cat: 'records', basis: 'hypothetical', weight: 48 + n * 4, text: `Lost ${plural(n, 'game')} to the 50+ yard bonus: without it, ${n === 1 ? 'that one is a win' : 'those are wins'}.`, to: `/explore/analytics?tab=bonus&season=${season}`, toLabel: '50+ yard bonus' });
    }
    return out;
  });
}
/** A player's touchdown share and bonus plays from the same stat lines. */
export function statPlayerStories(C: Ctx, pid: string, season: string, stats: WStats): Story[] {
  const { all } = C; const out: Story[] = [];
  const sd = all.seasons.find((s) => s.season === season); if (!sd) return out;
  const scoring = sd.league.scoring_settings ?? {};
  let pts = 0, tdp = 0, games = 0, bonusN = 0;
  const rules = bonusRules(scoring);
  for (const [, m] of stats) { const st = m.get(pid); if (!st || !Object.keys(st).length) continue; const t = tdOf(st, scoring); pts += fantasyPoints(st, scoring); tdp += t.pts; games++; for (const r of rules) bonusN += st[r.key] ?? 0; }
  if (games >= 4 && pts > 40 && tdp / pts >= 0.4) out.push({ id: `td-${season}`, cat: 'players', basis: 'result', weight: 42, season, players: [pid], text: `${season}: ${pct(tdp / pts)} of the fantasy points came from touchdowns. Boom or bust by design.`, to: `/explore/analytics?tab=td&season=${season}`, toLabel: 'TD dependency' });
  if (bonusN >= 3) out.push({ id: `bonus-${season}`, cat: 'records', basis: 'result', weight: 44, season, players: [pid], text: `${season}: ${plural(bonusN, '50+ yard bonus play')}.`, to: `/explore/analytics?tab=bonus&season=${season}`, toLabel: '50+ yard bonus' });
  return out;
}

// ---------- award races (B2), as storylines on player and team pages ----------
export function awardStories(C: Ctx, season: string, nflSeason?: string): { players: Map<string, Story[]>; teams: Map<number, Story[]> } {
  return cached(C.all, `aw:${season}:${C.moves ? 1 : 0}:${C.players ? 1 : 0}`, () => {
    const players = new Map<string, Story[]>(), teams = new Map<number, Story[]>();
    const { all, moves } = C; const sd = all.seasons.find((s) => s.season === season);
    if (!sd || !moves) return { players, teams };
    const i = all.seasons.findIndex((s) => s.season === season); const prev = all.seasons[i + 1];
    const regW = sd.league.settings.playoff_week_start ? sd.league.settings.playoff_week_start - 1 : 14;
    const hasPP = moves.wr.some((w) => w.season === season && Object.keys(w.pp).length);
    const aw = seasonAwards({ season, sd, prev, games: all.games, regW, wr: moves.wr, events: moves.events, hasPP, isRookie: (pid) => isRookie(C.players?.[pid], season, nflSeason ?? season), posOf: (pid) => C.players?.[pid]?.position ?? undefined, n: 3 });
    const done = finalReg(all.games, season).length && Math.max(...finalReg(all.games, season).map((g) => g.weeks[0])) >= regW;
    // the playoff race isn't finished until the championship is
    const over = all.games.some((g) => g.season === season && g.type === 'playoff' && /^championship/i.test(g.label ?? '') && g.final);
    const lead = done ? 'Finished' : 'Running';
    const P = (pid: string, s: Omit<Story, 'players' | 'season'>) => players.set(pid, [...(players.get(pid) ?? []), { ...s, season, players: [pid] }]);
    const T = (rid: number, s: Omit<Story, 'team' | 'season'>) => teams.set(rid, [...(teams.get(rid) ?? []), { ...s, season, team: `${season}:${rid}` }]);
    const to = '/league/around';
    for (const [key, label] of [['mvp', 'MVP'], ['rookie', 'Rookie of the Year'], ['freeAgent', 'Free Agent Acquisition'], ['playoffMvp', 'Playoff MVP']] as const)
      for (const r of (aw[key] as { x: { pid: string }; rank: number; v: number }[])) P(r.x.pid, { id: `aw-${key}`, cat: 'records', basis: (key === 'playoffMvp' ? over : done) ? 'result' : 'estimate', weight: 66 - r.rank * 6, text: `${season} ${label} race: ${key === 'playoffMvp' ? (over ? 'Finished' : 'Running') : lead} ${ordinal(r.rank)} (${whole(r.v)} points).`, to, toLabel: 'Award leaders' });
    for (const [key, label] of [['moty', 'Manager of the Year'], ['unlucky', 'Unluckiest Team'], ['improved', 'Most Improved Team']] as const)
      for (const r of (aw[key] as { x: { t: { rosterId: number } }; rank: number }[])) T(r.x.t.rosterId, { id: `aw-${key}`, cat: 'records', basis: done ? 'result' : 'estimate', weight: 60 - r.rank * 6, text: `${season} ${label} race: ${lead} ${ordinal(r.rank)}.`, to, toLabel: 'Award leaders' });
    return { players, teams };
  });
}
/** One finished game rescored without the 50+ yard bonus (stat lines for that week only). */
export function statGameStories(C: Ctx, gameId: string, stats: WStats): Story[] {
  const g = C.all.games.find((x) => x.id === gameId); const sd = C.all.seasons.find((s) => s.season === g?.season);
  const raw = g ? C.all.raw[g.season]?.raw : undefined;
  if (!g || !sd || !raw || !g.final || g.a.points === g.b.points) return [];
  const rules = bonusRules(sd.league.scoring_settings ?? {}); if (!rules.length) return [];
  const r = rescore([g], raw, stats, rules, 0, rules[0].dist)[0]; if (!r) return [];
  const bA = diff(r.cur[0], r.test[0]), bB = diff(r.cur[1], r.test[1]);
  const flipped = (r.cur[0] > r.cur[1]) !== (r.test[0] > r.test[1]);
  const [W, L] = g.a.points > g.b.points ? [g.a, g.b] : [g.b, g.a];
  if (flipped) return [{ id: 'bonus-flip', cat: 'records', basis: 'hypothetical', weight: 72, game: g.id, season: g.season, text: `Decided by the 50+ yard bonus: without it, ${nm(L.people)} wins ${scorePair(L === g.a ? r.test[0] : r.test[1], W === g.a ? r.test[0] : r.test[1])}.`, to: `/explore/analytics?tab=bonus&season=${g.season}`, toLabel: '50+ yard bonus' }];
  if (bA + bB >= 6) return [{ id: 'bonus-points', cat: 'records', basis: 'result', weight: 36, game: g.id, season: g.season, text: `${whole(bA + bB)} bonus points from 50+ yard touchdowns in this one (${nm(g.a.people)} ${whole(bA)}, ${nm(g.b.people)} ${whole(bB)}). The result stands either way.`, to: `/explore/analytics?tab=bonus&season=${g.season}`, toLabel: '50+ yard bonus' }];
  return [];
}

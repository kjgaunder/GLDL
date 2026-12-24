// The Perfect GM: every draft pick, trade, pickup, cut and lineup in league history, looked at two ways that never mix:
//  what was known that day (market value, projections, who was available), and how it turned out.
// Run by the data job (scripts/data) and saved, so every page shows the same numbers. Values are the weekly market values in
// lib/valueBook; "since" is a player's average market value from that day to today, so one hot month doesn't decide it.
import { sidesValue } from './dealValue';
import { optimalLineup } from './analytics';
import { judge, type Call } from './decide';
import type { Ledger } from './ledger';
import { gameHref } from './games';
import { playersIn } from './ledger';
import { EXPANSION, isPick, parsePick, pickLabel, production, type AssetId, type MoveEvent, type WeekRoster } from './moves';
import type { Game, SeasonData } from './model';
import { regularWeeks } from './model';
import type { NflFile, ProjFile } from './nfl';
import type { ValueBook } from './valueBook';
import { playSeason, type UniInput } from './universe';

export interface GmIn {
  seasons: SeasonData[]; games: Game[]; events: MoveEvent[]; wr: WeekRoster[]; ledger: Ledger; book: ValueBook; now: number;
  nfl: Map<string, NflFile>; proj: Map<string, ProjFile>; /** each season ready to replay (lib/universe) */ uni: Map<string, UniInput>;
  pos: (pid: string) => string[]; born: (pid: string) => number | null;
  /** first and last kickoff of an NFL week */ week: (season: string, w: number) => { from: number; to: number } | null;
}
export type Verdict = 'good' | 'fair' | Call;
export interface DraftCall { id: string; season: string; label: string; n: number; supp?: true; pid: string; m: string; rid: number; then: number; since: number; /** what this spot has usually turned into in GLDL drafts */ usual: number; /** GLDL points he scored in every NFL game since, and the ones that counted for this manager */ pts: number; started: number; /** the manager's thinnest position that day */ need: string | null; /** players still on the board, taken later in the same draft: the most valuable that day, and the ones who turned out best */ best: Alt[]; hind: Alt[]; call: Verdict; why: string }
export interface Alt { pid: string; label: string; m: string; then: number; since: number }
export interface TradeSide { id: string; season: string; leg: number; ts: number; m: string; rid: number; withM: string[]; got: string[]; gave: string[]; then: [number, number]; since: [number, number]; started: number; open: boolean; call: Verdict; why: string }
export interface Exit { id: string; kind: 'cut' | 'keeper' | 'forced' | 'expansion' | 'trade'; season: string; leg: number; ts: number; m: string; rid: number; pid: string; then: number; since: number; peak: number; peakTs: number; now: number; /** points he started for this manager before, and points over a replacement he scored (for anyone) after */ before: number; after: number; /** the lowest-valued player who kept his spot */ kept: { pid: string; then: number; since: number } | null; /** hurt when he left: ruled out or on injured reserve that week */ hurt?: true; /** who picked him up next, and when */ next: { m: string; ts: number } | null; call: Verdict; why: string }
export interface WireSeason { season: string; m: string; rid: number; adds: number; /** points his pickups started for him, and how much of that was better than a replacement */ started: number; par: number; hits: number; best: { pid: string; pts: number; week: number } | null; empty: number; /** projected points a week left on the wire by the best single pickup */ left: number; top: { week: number; pid: string; gain: number; real: number }[] }
export interface LineSeason { season: string; m: string; rid: number; games: number; actual: number; best: number; /** what the projections' own lineup would have scored */ paper: number; /** projected points a game left on the bench */ left: number; lostHind: number; lostFair: number; wonBold: number; calls: Record<Call, number>; /** points left on the bench by position */ pos: Record<string, number>; /** the season as it was, with the lineups the projections pointed to, and with his best lineups (everyone else's scores unchanged) */ alt: { real: AltSeason; fair: AltSeason; best: AltSeason } | null; /** playoff games he lost that his best lineup would have won, and whether the projections' own lineup would have too */ po: { /** the game's page */ to: string; label: string; opp: string; weeks: number[]; by: number; fair: boolean }[] }
export interface AltSeason { w: number; l: number; rank: number; made: boolean; title: boolean | null }
export interface BuildSeason { season: string; m: string; rid: number; /** his usual best projected lineup, as a share of the league's */ power: number; /** how much of a lost key starter's projected points the bench makes up, on average */ cover: number; youth: number; picks: number; youthRank: number; pickRank: number; n: number }
export const GRADES = ['draft', 'trade', 'wire', 'lineup', 'keep', 'build', 'future'] as const;
export type GradeKey = (typeof GRADES)[number];
export interface Grade { key: GradeKey | 'overall'; letter: string; score: number; rank: number; of: number; /** how it turned out, and how it looked at the time, on one scale (0 is a league-average manager) */ results: number; judgment: number; n: number }
export interface GmFile { v: 1; built: string; week: { season: string; week: number }; managers: { m: string; seasons: string[]; grades: Grade[] }[]; drafts: DraftCall[]; trades: TradeSide[]; exits: Exit[]; wire: WireSeason[]; lines: LineSeason[]; build: BuildSeason[]; repl: Record<string, Record<string, number>> }

const r0 = Math.round, r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const median = (xs: number[]) => { const l = [...xs].sort((a, b) => a - b); return l.length ? (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2 : 0; };
const POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
/** Starters a team really uses at each position: how far down the list a "replacement" sits. */
const DEEP: Record<string, number> = { QB: 2, RB: 3, WR: 4, TE: 1.4, K: 1.1, DEF: 1.1 };

/** Shared look-ups for the engines (decisions, regrets, injuries, rebuilt rosters). */
export function gmTools(G: GmIn) {
  const bySeason = new Map(G.seasons.map((s) => [s.season, s]));
  const mgr = (season: string, rid: number | null) => (rid == null ? '' : bySeason.get(season)?.teams.find((t) => t.rosterId === rid)?.people.join('+') ?? '');
  const pos = (pid: string) => G.pos(pid)[0] ?? '';
  // replacement level: the points a game of the best player a league this size leaves without a regular spot
  const repl: Record<string, Record<string, number>> = {};
  for (const s of G.seasons) {
    const f = G.nfl.get(s.season), o: Record<string, number> = {}; if (!f) { repl[s.season] = o; continue; }
    for (const p of POS) { const l = Object.values(f.p).filter((x) => x.pos === p).map((x) => { const v = x.pts.filter((_, i) => x.st[i] === 'p').map((y) => y ?? 0); return v.length >= Math.min(5, Math.ceil(f.week / 2)) ? mean(v) : -1; }).filter((v) => v >= 0).sort((a, b) => b - a); o[p] = r1(l[Math.min(l.length - 1, Math.round(s.teams.length * DEEP[p]))] ?? 0); }
    repl[s.season] = o;
  }
  /** points over a replacement player in every NFL week between two moments */
  const par = (pid: string, from: number, to: number) => { const p = pos(pid); let s = 0; for (const [season, f] of G.nfl) { const x = f.p[pid]; if (!x) continue; const base = repl[season]?.[p] ?? 0; for (let w = 1; w <= f.week; w++) { const k = G.week(season, w); if (!k || k.from < from || k.from > to) continue; if (x.st[w - 1] === 'p') s += Math.max(0, (x.pts[w - 1] ?? 0) - base); } } return r1(s); };
  /** every point he scored between two moments, and the ones that counted for somebody */
  const startedBy = (pid: string, from: number, to: number, who?: (w: WeekRoster) => boolean) => { let s = 0; for (const w of G.wr) { if (!w.starters.includes(pid) || (who && !who(w))) continue; const k = G.week(w.season, w.week); if (k && k.from >= from && k.from <= to) s += w.pp[pid] ?? 0; } return r1(s); };
  const drafted = new Map(G.events.filter((e) => e.kind === 'draft' && e.draft).map((e) => [e.draft!.pick, { pid: e.legs[0].asset.slice(7), ts: e.ts, n: e.draft!.n, no: e.draft!.pickNo }]));
  const teams = (season: string) => bySeason.get(season)?.teams.length ?? 10;
  // how many teams were in the league that day: a season counts from its first move
  const began = G.seasons.map((s) => ({ n: s.teams.length, ts: G.events.reduce((m, e) => (e.season === s.season ? Math.min(m, e.ts) : m), Infinity) })).sort((a, b) => a.ts - b.ts), sizeAt = (ts: number) => began.reduce((n, x) => (x.ts <= ts ? x.n : n), began[0]?.n ?? 10);
  /** what an asset was worth on the market that day. A pick whose draft was coming up next is priced at its real spot. */
  const thenOf = (a: AssetId, ts: number) => { if (!isPick(a)) return G.book.at(a.slice(7), ts); const p = parsePick(a), d = drafted.get(a), known = !!d && d.ts - ts < 210 * 864e5; return p.round ? G.book.pick(p.season, p.round, known ? (d!.n > 0 ? d!.n : null) : null, ts, sizeAt(ts)) : 0; };
  /** what it turned out to be worth: average market value since (a used pick is the player taken with it) */
  const sinceOf = (a: AssetId, ts: number): number => { if (!isPick(a)) return G.book.mean(a.slice(7), ts, G.now); const d = drafted.get(a); return d ? G.book.mean(d.pid, d.ts, G.now) : thenOf(a, G.now); };
  /** a roster's thinnest spot that day, against the league */
  const needAt = (season: string, rid: number, ts: number): string | null => {
    const N: Record<string, number> = { QB: 2, RB: 3, WR: 4, TE: 1 }, tot = (r: number) => { const o: Record<string, number> = {}; const ps = playersIn(G.ledger.at(r, ts)); for (const p of Object.keys(N)) o[p] = ps.filter((x) => pos(x) === p).map((x) => G.book.at(x, ts)).sort((a, b) => b - a).slice(0, N[p]).reduce((a, b) => a + b, 0); return o; };
    const all = (bySeason.get(season)?.teams ?? []).map((t) => tot(t.rosterId)), me = tot(rid); if (!all.length) return null;
    return Object.keys(N).map((p) => ({ p, k: me[p] / Math.max(1, mean(all.map((x) => x[p]))) })).sort((a, b) => a.k - b.k)[0]?.p ?? null;
  };
  /** every GLDL point he scored in an NFL game between two moments, started or not */
  const scored = (pid: string, from: number, to: number) => { let s = 0; for (const [season, f] of G.nfl) { const x = f.p[pid]; if (!x) continue; for (let w = 1; w <= f.week; w++) { const k = G.week(season, w); if (k && k.from >= from && k.from <= to && x.st[w - 1] === 'p') s += x.pts[w - 1] ?? 0; } } return r1(s); };
  return { bySeason, mgr, pos, repl, par, scored, startedBy, drafted, teams, thenOf, sinceOf, needAt };
}
export type GmTools = ReturnType<typeof gmTools>;

const fmt = (x: number) => r0(x).toLocaleString('en-US');

export function draftCalls(G: GmIn, T: GmTools): DraftCall[] {
  const out: DraftCall[] = [], by = new Map<string, MoveEvent[]>();
  for (const e of G.events) if (e.kind === 'draft' && e.draft) by.set(e.season, [...(by.get(e.season) ?? []), e]);
  const all = [...by].flatMap(([season, list]) => { const L = [...list].sort((a, b) => a.draft!.pickNo - b.draft!.pickNo), ts = L[0].ts; return L.map((e, i) => { const pid = e.legs[0].asset.slice(7); return { e, season, ts, i, pid, then: r0(G.book.at(pid, ts)), since: r0(G.book.mean(pid, ts, G.now)), label: pickLabel(e.draft!), rid: e.legs[0].to! }; }); });
  // what a spot usually turns into: the other GLDL picks made at or right around it, closest first
  const graded = all.filter((x) => x.e.draft!.round !== 0), usual = (x: (typeof all)[number]) => { let s = 0, w = 0; for (const y of graded) { if (y === x) continue; const k = Math.exp(-0.5 * ((Math.log(y.e.draft!.n + 1) - Math.log(x.e.draft!.n + 1)) / 0.22) ** 2); s += k * y.since; w += k; } return w ? s / w : 0; };
  for (const x of all) {
    const later = all.filter((y) => y.season === x.season && y.i > x.i), alt = (y: typeof x): Alt => ({ pid: y.pid, label: y.label, m: T.mgr(y.season, y.rid), then: y.then, since: y.since }), supp = x.e.draft!.round === 0;
    const bests = [...later].sort((a, b) => b.then - a.then).slice(0, 3), hinds = [...later].sort((a, b) => b.since - a.since).slice(0, 3), best = bests[0], hind = hinds[0], gap = (best?.then ?? 0) - x.then, us = supp ? 0 : r0(usual(x));
    // good or bad is about what was on the board that day; a pick that simply didn't work out is hindsight
    let call: Verdict = 'fair', why = ''; const over = !supp && x.since >= us + 400 && x.since >= us * 1.2, beat = !!best && x.since >= best.since;
    // kickers and defenses have no market value, so there's nothing to hold a pick of one against
    if (T.pos(x.pid) === 'K' || T.pos(x.pid) === 'DEF') why = 'Kickers and defenses have no market value to compare.';
    else if (gap >= 1500 && gap >= x.then * 0.35) { call = beat || over ? 'good' : 'mistake'; why = beat ? `A reach that day (the market had another player at ${fmt(best!.then)} and him at ${fmt(x.then)}), and he has been the better one since.` : over ? `A reach that day (${fmt(x.then)}, with a ${fmt(best!.then)} player still there), but he has been worth far more than this spot usually brings.` : `The market had him at ${fmt(x.then)} that day, with a ${fmt(best!.then)} player still there.`; }
    else if (gap >= 800 && gap >= x.then * 0.15) { call = over ? 'good' : beat ? 'fair' : 'questionable'; why = beat ? `The market liked another player more that day (${fmt(best!.then)} to ${fmt(x.then)}), and this one has been better since.` : over ? `The market liked another player more that day (${fmt(best!.then)} to ${fmt(x.then)}), but he has been worth far more than this spot usually brings.` : `Another player still there was valued higher that day, ${fmt(best!.then)} to ${fmt(x.then)}.`; }
    else if (over) { call = 'good'; why = `Worth ${fmt(x.since)} on average since. This spot has usually turned into about ${fmt(us)}.`; }
    else if (hind && hind.since - x.since >= 1500) { call = 'hindsight'; why = gap > 0 ? 'About the best value on the board that day; someone later turned out better.' : 'The most valuable player on the board that day; someone later turned out better.'; }
    else why = gap <= 0 ? 'The most valuable player on the board that day.' : 'In line with the board that day.';
    out.push({ id: x.e.id, season: x.season, label: x.label, n: x.e.draft!.n, ...(supp ? { supp: true as const } : {}), pid: x.pid, m: T.mgr(x.season, x.rid), rid: x.rid, then: x.then, since: x.since, usual: us, pts: r0(T.scored(x.pid, x.ts, G.now)), started: r1(production(G.wr, x.pid, x.rid, x.e).started), need: supp ? null : T.needAt(x.season, x.rid, x.ts - 1), best: bests.map(alt), hind: hinds.map(alt), call, why });
  }
  return out;
}

export function tradeCalls(G: GmIn, T: GmTools): TradeSide[] {
  const out: TradeSide[] = [];
  for (const e of G.events) {
    if (e.kind !== 'trade') continue;
    const rids = [...new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null))];
    for (const rid of rids) {
      const got = e.legs.filter((l) => l.to === rid).map((l) => l.asset), gave = e.legs.filter((l) => l.from === rid).map((l) => l.asset), // 4.4: each side is a package (lib/dealValue), not a straight sum, so several small pieces don't outweigh a star
      pair = (f: (a: string, ts: number) => number): [number, number] => { const [a, b] = sidesValue([got.map((x) => f(x, e.ts)), gave.map((x) => f(x, e.ts))]); return [a, b]; };
      const then = pair(T.thenOf), since = pair(T.sinceOf), d = then[0] - then[1], s = since[0] - since[1], big = Math.max(...then, 500);
      const started = r1(got.reduce((t, a) => { const pid = isPick(a) ? T.drafted.get(a)?.pid : a.slice(7); return pid ? t + production(G.wr, pid, rid, e).started : t; }, 0)), open = [...got, ...gave].some((a) => isPick(a) && !T.drafted.has(a));
      let call: Verdict = 'fair', why = `Close to even on the market that day (${fmt(then[0])} for ${fmt(then[1])}).`;
      const price = `${fmt(then[1])} for ${fmt(then[0])}`;
      if (d <= -800 && d <= -big * 0.25) { call = s >= 0 ? 'good' : 'mistake'; why = s >= 0 ? `Paid well over the market price that day (${price}), and it has come out ahead since.` : `Gave up far more than he got by the market that day: ${price}.`; }
      else if (d <= -400 && d <= -big * 0.12) { call = s >= 0 ? (s >= 700 ? 'good' : 'fair') : 'questionable'; why = s >= 0 ? `Paid over the market price that day (${price}), and it has come out even or better since.` : `Gave up more than he got by the market that day: ${price}.`; }
      else if (s >= 700 && s >= big * 0.15) { call = 'good'; why = `What he got has been worth ${fmt(s)} more than what he gave up.`; }
      else if (s <= -1000 && s <= -big * 0.2) { call = 'hindsight'; why = `Fair that day (${fmt(then[0])} for ${fmt(then[1])}); what he gave up has been worth ${fmt(-s)} more since.`; }
      out.push({ id: e.id, season: e.season, leg: e.leg, ts: e.ts, m: T.mgr(e.season, rid), rid, withM: rids.filter((x) => x !== rid).map((x) => T.mgr(e.season, x)), got, gave, then, since, started, open, call, why });
    }
  }
  return out;
}

/** Every player who left a roster by a manager's own choice (cut or traded), and the ones taken in the supplemental draft.
 *  Left out: commissioner fixes, a cut undone within three days, the 2025 roster released when its manager left, and small
 *  names that never came to anything. */
export function exits(G: GmIn, T: GmTools): Exit[] {
  const out: Exit[] = [], drafts = new Map<string, number>(); for (const e of G.events) if (e.kind === 'draft') drafts.set(e.season, Math.min(drafts.get(e.season) ?? Infinity, e.ts));
  const gone = new Set(EXPANSION.rosters);
  for (const e of G.events) {
    if (e.kind === 'import' || e.kind === 'draft' || e.kind === 'commissioner' || e.kind === 'admin_pick') continue;
    const back = new Set(e.legs.filter((l) => l.to != null).map((l) => `${l.asset}|${l.to}`)), dropped = e.legs.filter((l) => l.from != null && !isPick(l.asset) && l.to !== l.from && !back.has(`${l.asset}|${l.from}`) && (e.kind === 'trade' || e.kind === 'expansion' || l.to == null));
    for (const l of dropped) {
      const pid = l.asset.slice(7), rid = l.from!, m = T.mgr(e.season, rid); if (!m || (e.season === EXPANSION.season && e.ts < EXPANSION.to && gone.has(rid))) continue;
      const kind: Exit['kind'] = e.kind === 'trade' ? 'trade' : e.kind === 'expansion' ? 'expansion' : e.kind === 'expansion_cut' ? 'forced' : e.kind === 'offseason_cut' || e.ts < (drafts.get(e.season) ?? 0) ? 'keeper' : 'cut';
      // gone until he came back to the same manager, if he ever did
      const after = G.events.filter((x) => x.ts > e.ts || (x.ts === e.ts && x !== e)), again = after.find((x) => x.legs.some((y) => y.asset === l.asset && y.to != null && T.mgr(x.season, y.to) === m)), end = again?.ts ?? G.now; if (kind !== 'trade' && again && again.ts - e.ts < 3 * 864e5) continue;
      const taker = kind === 'trade' ? { m: T.mgr(e.season, l.to), ts: e.ts } : (() => { const n = [e, ...after].find((x) => x.legs.some((y) => y.asset === l.asset && y.to != null)); const y = n?.legs.find((z) => z.asset === l.asset && z.to != null); return n && y ? { m: T.mgr(n.season, y.to), ts: n.ts } : null; })();
      const then = r0(G.book.at(pid, e.ts)), since = r0(G.book.mean(pid, e.ts, end)), pk = G.book.peak(pid, e.ts, end), par = T.par(pid, e.ts, end);
      if (then < 300 && pk.v < 1500 && par < 60) continue;
      const f = G.nfl.get(e.season), wk = f && [...Array(f.week).keys()].map((i) => i + 1).find((w) => (G.week(e.season, w)?.to ?? 0) >= e.ts), st = wk ? f.p[pid]?.st[wk - 1] : undefined, hurt = st === 'o' || st === 'r';
      let kept: Exit['kept'] = null, call: Verdict = 'fair', why = '';
      if (kind !== 'trade' && kind !== 'expansion') {
        // the players who kept their spots: through every cut of that offseason, or two days later during a season
        const until = kind === 'cut' ? e.ts + 2 * 864e5 : Math.max(e.ts, (drafts.get(e.season) ?? e.ts) - 1), later = G.ledger.at(rid, until);
        const stay = playersIn(G.ledger.at(rid, e.ts)).filter((x) => later.has(`player:${x}`) && POS.slice(0, 4).includes(T.pos(x))).map((x) => ({ pid: x, then: r0(G.book.at(x, e.ts)), since: r0(G.book.mean(x, e.ts, end)) })).sort((a, b) => a.then - b.then)[0]; if (stay && stay.then < then) kept = stay;
        const gap = kept ? then - kept.then : 0, right = !!kept && kept.since >= since, faded = since < then * 0.6 && par < 40, must = kind === 'forced' ? ' Every team had to cut players for the expansion.' : '';
        if (then >= 500 && gap >= 350 && faded) why = `Worth ${fmt(then)} that day, more than a player who stayed (${fmt(kept!.then)}), but he has lost most of that value since.${must}`;
        else if (then >= 1200 && gap >= 900) { call = right ? 'good' : 'mistake'; why = `Worth ${fmt(then)} on the market that day, with a ${fmt(kept!.then)} player kept${right ? ', who has been worth more since' : ''}.${must}`; }
        else if (then >= 500 && gap >= 350) { call = right ? 'fair' : 'questionable'; why = `Worth ${fmt(then)} that day, more than a player who stayed (${fmt(kept!.then)})${right ? ', but that one has been worth more since' : ''}.${must}`; }
        else if (pk.v >= then + 1500 || par >= 80) { call = 'hindsight'; why = (then ? `Worth only ${fmt(then)} that day; nobody was asking for him yet.` : 'Not on the market’s list that day; nobody was asking for him yet.') + must; }
        else why = 'Little value then or since.' + must;
      } else if (kind === 'expansion') why = 'Taken by a new team in the 2026 supplemental draft.';
      out.push({ id: e.id, kind, season: e.season, leg: e.leg, ts: e.ts, m, rid, pid, then, since, peak: pk.v, peakTs: pk.ts, now: G.book.at(pid, G.now), before: T.startedBy(pid, 0, e.ts, (w) => T.mgr(w.season, w.roster) === m), after: par, kept, ...(hurt ? { hurt: true as const } : {}), next: taker?.m ? taker : null, call, why });
    }
  }
  return out;
}

/** Lineups and the waiver wire, week by week, with the projections as the measure of what could be known. */
export function weeklyCalls(G: GmIn, T: GmTools): { lines: LineSeason[]; wire: WireSeason[]; build: BuildSeason[] } {
  const lines: LineSeason[] = [], wire: WireSeason[] = [], build: BuildSeason[] = [];
  for (const sd of G.seasons) {
    const S = sd.season, nf = G.nfl.get(S), pf = G.proj.get(S); if (!nf || !pf) continue;
    const U = G.uni.get(S), fairPts = new Map<string, number>(), bestPts = new Map<string, number>(), slots = sd.league.roster_positions, regW = regularWeeks(sd.league), P = (pid: string, w: number) => pf.p[pid]?.[w - 1] ?? null, A = (pid: string, w: number) => nf.p[pid]?.pts[w - 1] ?? 0;
    const opt = (ids: string[], v: (p: string) => number) => optimalLineup(ids.map((id) => ({ id, positions: G.pos(id), points: v(id) })), slots);
    const weeks = new Map<number, WeekRoster[]>(); for (const w of G.wr) if (w.season === S) weeks.set(w.week, [...(weeks.get(w.week) ?? []), w]);
    const L = new Map(sd.teams.map((t) => [t.rosterId, { season: S, m: T.mgr(S, t.rosterId), rid: t.rosterId, games: 0, actual: 0, best: 0, paper: 0, left: 0, lostHind: 0, lostFair: 0, wonBold: 0, calls: { hindsight: 0, questionable: 0, mistake: 0 }, pos: {}, alt: null, po: [] } as LineSeason])), power = new Map<number, number[]>(), cover = new Map<number, number[]>(), left = new Map<number, WireSeason['top']>();
    for (const [w, list] of [...weeks].sort((a, b) => a[0] - b[0])) {
      const taken = new Set(list.flatMap((x) => x.players));
      // the best few free agents at each position by that week's projection
      const free = POS.flatMap((p) => Object.keys(pf.p).filter((id) => nf.p[id]?.pos === p && !taken.has(id) && (P(id, w) ?? 0) > 0).sort((a, b) => P(b, w)! - P(a, w)!).slice(0, 3)), str: number[] = [];
      for (const x of list) {
        const t = L.get(x.roster); if (!t) continue; const pts = (id: string) => x.pp[id] ?? 0, st = x.starters.filter((id) => id && id !== '0'), own = new Set(st), pr = (id: string) => P(id, w) ?? 0;
        const paper = opt(x.players, pr), ids = paper.lineup.map((l) => l.id).filter((v): v is string => !!v), base = paper.total; str.push(base); power.set(x.roster, [...(power.get(x.roster) ?? []), base]);
        // depth: take away the best starter at quarterback, running back, receiver and tight end, one at a time
        if (w <= regW) cover.set(x.roster, [...(cover.get(x.roster) ?? []), ...POS.slice(0, 4).flatMap((p) => { const top = ids.filter((id) => T.pos(id) === p).sort((a, b) => pr(b) - pr(a))[0]; return top && pr(top) >= 5 ? [Math.max(0, 1 - (base - opt(x.players.filter((id) => id !== top), pr).total) / pr(top))] : []; })]);
        const actual = st.reduce((s, id) => s + pts(id), 0), top = opt(x.players, pts), best = top.total, sat = opt(x.players, (id) => pr(id) + (own.has(id) ? 1 : 0)).lineup.map((l) => l.id).filter((v): v is string => !!v), fair = sat.reduce((s, id) => s + pts(id), 0);
        fairPts.set(`${w}|${x.roster}`, r2(fair)); bestPts.set(`${w}|${x.roster}`, r2(best));
        const g = G.games.find((y) => y.season === S && y.final && y.weeks.includes(w) && (y.a.rosterId === x.roster || y.b.rosterId === x.roster)); if (!g || (g.type === 'consolation')) continue;
        t.games++; t.actual += actual; t.best += best; t.paper += fair; t.left += Math.max(0, sat.reduce((s, id) => s + pr(id), 0) - st.reduce((s, id) => s + pr(id), 0));
        // calls: each starter the best lineup would have replaced, against the player who would have come in
        const bestIds = new Set(top.lineup.map((l) => l.id)), out = st.filter((id) => !bestIds.has(id)).sort((a, b) => pts(a) - pts(b)), inn = [...bestIds].filter((id): id is string => !!id && !own.has(id)).sort((a, b) => pts(b) - pts(a));
        out.forEach((o, i) => { const n = inn[i]; if (!n) return; t.pos[T.pos(o)] = (t.pos[T.pos(o)] ?? 0) + Math.max(0, pts(n) - pts(o)); if (pts(n) - pts(o) < 3) return; t.calls[judge({ startProj: P(o, w), benchProj: P(n, w), startSt: nf.p[o]?.st[w - 1], pos: T.pos(o) }).call]++; });
        if (g.weeks.length === 1) {
          const opp = g.a.rosterId === x.roster ? g.b : g.a, me = g.a.rosterId === x.roster ? g.a : g.b;
          if (me.points < opp.points) { if (best > opp.points) t.lostHind++; if (fair > opp.points) t.lostFair++; } else if (me.points > opp.points && fair < opp.points && actual > opp.points) t.wonBold++;
        }
        // the wire: the one pickup that would have helped most on paper
        if (w <= regW) { let top: WireSeason['top'][number] | null = null; for (const f of free) { if (pr(f) <= Math.min(...paper.lineup.map((l) => l.points))) continue; const n = opt([...x.players, f], pr), gain = n.total - base; if (gain > (top?.gain ?? 1.5)) top = { week: w, pid: f, gain: r1(gain), real: r1(n.lineup.reduce((s, l) => s + (l.id ? (l.id === f ? A(f, w) : pts(l.id)) : 0), 0) - ids.reduce((s, id) => s + pts(id), 0)) }; } if (top) left.set(x.roster, [...(left.get(x.roster) ?? []), top]); }
      }
      const avg = mean(str) || 1; for (const x of list) { const l = power.get(x.roster); if (l) l[l.length - 1] = l[l.length - 1] / avg; }
    }
    for (const g of G.games) if (g.season === S && g.final && g.type === 'playoff' && g.winner && g.winner !== 'tie') {
      const me = g.winner === 'a' ? g.b : g.a, op = g.winner === 'a' ? g.a : g.b, t = L.get(me.rosterId), sum = (m: Map<string, number>) => g.weeks.reduce((s, w) => s + (m.get(`${w}|${me.rosterId}`) ?? 0), 0);
      if (t && sum(bestPts) > op.points) t.po.push({ to: gameHref(g), label: g.label ?? 'Playoffs', opp: op.people.join('+'), weeks: g.weeks, by: r2(op.points - me.points), fair: sum(fairPts) > op.points });
    }
    // the season again with one team's lineups changed: same schedule, everyone else's real scores
    if (U) { const k = (P0: ReturnType<typeof playSeason>, id: string): AltSeason => { const r = P0.table.find((x) => x.id === id)!; return { w: r.w, l: r.l, rank: r.rank, made: P0.playoffs.includes(id), title: P0.champion ? P0.champion === id : null }; }, real = playSeason(U, U.real);
      for (const t of L.values()) { const id = String(t.rid), swap = (m: Map<string, number>) => playSeason({ ...U, reg: U.reg.map((o, i) => ({ ...o, [id]: m.get(`${i + 1}|${id}`) ?? o[id] })), post: U.post.map((o, i) => ({ ...o, [id]: m.get(`${U.regWeeks + 1 + i}|${id}`) ?? o[id] })) }, U.real); t.alt = { real: k(real, id), fair: k(swap(fairPts), id), best: k(swap(bestPts), id) }; } }
    for (const t of L.values()) if (t.games) lines.push({ ...t, pos: Object.fromEntries(Object.entries(t.pos).map(([p, v]) => [p, r1(v)])), actual: r1(t.actual), best: r1(t.best), paper: r1(t.paper), left: r1(t.left / t.games) });
    const ended = G.week(S, Math.max(...weeks.keys()))?.to ?? G.now, kid = (pid: string) => { const b = G.born(pid); return b != null && ended - b < 25 * 365.25 * 864e5; };
    const young = new Map(sd.teams.map((t) => [t.rosterId, playersIn(G.ledger.at(t.rosterId, ended)).filter(kid).reduce((s, p) => s + G.book.at(p, ended), 0)]));
    // the next two drafts' picks each team held when the season ended
    const caps = new Map(sd.teams.map((t) => [t.rosterId, [1, 2].flatMap((k) => [1, 2, 3, 4].flatMap((r) => sd.teams.map((o) => `pick:${Number(S) + k}:${r}:${o.rosterId}`))).filter((a) => G.ledger.holder(a, ended) === t.rosterId).reduce((s, a) => { const p = parsePick(a); return s + G.book.pick(p.season, p.round, null, ended, sd.teams.length); }, 0)])), rank = (m: Map<number, number>, rid: number) => 1 + [...m.values()].filter((v) => v > (m.get(rid) ?? 0) + 0.5).length;
    for (const t of sd.teams) {
      const m = T.mgr(S, t.rosterId), adds = G.events.filter((e) => e.season === S && (e.kind === 'waiver' || e.kind === 'free_agent')).flatMap((e) => e.legs.filter((l) => l.to === t.rosterId && l.from == null && !isPick(l.asset)).map((l) => ({ e, pid: l.asset.slice(7) }))).map((x) => { const gone = G.events.find((y) => y.ts > x.e.ts && y.legs.some((l) => l.asset === `player:${x.pid}` && l.from === t.rosterId)); const from = x.e.ts, to = gone?.ts ?? Infinity; return { ...x, ...production(G.wr.filter((w) => w.season === S), x.pid, t.rosterId, x.e, gone), par: G.wr.reduce((s, w) => { const k = G.week(S, w.week); return w.season === S && w.roster === t.rosterId && k && k.to >= from && k.from < to && w.starters.includes(x.pid) ? s + Math.max(0, (w.pp[x.pid] ?? 0) - (T.repl[S]?.[T.pos(x.pid)] ?? 0)) : s; }, 0) }; });
      const tops = (left.get(t.rosterId) ?? []).sort((a, b) => b.gain - a.gain), best = [...adds].sort((a, b) => b.started - a.started)[0];
      wire.push({ season: S, m, rid: t.rosterId, adds: adds.length, started: r1(adds.reduce((s, a) => s + a.started, 0)), par: r1(adds.reduce((s, a) => s + a.par, 0)), hits: adds.filter((a) => a.startedWeeks >= 3).length, best: best && best.started > 0 ? { pid: best.pid, pts: r1(best.started), week: best.e.leg } : null, empty: adds.filter((a) => a.startedWeeks === 0).length, left: r1(tops.reduce((s, x) => s + x.gain, 0) / Math.max(1, Math.min(regW, weeks.size))), top: tops.slice(0, 4) });
      build.push({ season: S, m, rid: t.rosterId, power: r2(median(power.get(t.rosterId) ?? [])), cover: r2(mean(cover.get(t.rosterId) ?? [])), youth: r0(young.get(t.rosterId) ?? 0), picks: r0(caps.get(t.rosterId) ?? 0), youthRank: rank(young, t.rosterId), pickRank: rank(caps, t.rosterId), n: sd.teams.length });
    }
  }
  return { lines, wire, build };
}

const LETTERS: [number, string][] = [[1.3, 'A+'], [0.9, 'A'], [0.6, 'A−'], [0.3, 'B+'], [0, 'B'], [-0.3, 'B−'], [-0.6, 'C+'], [-0.95, 'C'], [-1.3, 'C−'], [-1.8, 'D'], [-99, 'F']];
export const letterFor = (z: number) => LETTERS.find(([m]) => z >= m)![1];
/** How much each part counts toward the overall grade. */
export const WEIGHT: Record<GradeKey, number> = { draft: 0.2, trade: 0.2, wire: 0.1, lineup: 0.1, keep: 0.1, build: 0.2, future: 0.1 };

/** Grades against the league: 0 is an average GLDL manager, 1 is a clear step above. Half is how things turned out, half is
 *  how the choices looked when they were made. Schedule luck and injuries never enter. */
export function gradeAll(d: Pick<GmFile, 'drafts' | 'trades' | 'exits' | 'wire' | 'lines' | 'build'>, managers: { m: string; seasons: string[] }[]): { m: string; seasons: string[]; grades: Grade[] }[] {
  const mine = <X extends { m: string }>(xs: X[], m: string) => xs.filter((x) => x.m === m), years = (m: string) => managers.find((x) => x.m === m)!.seasons.length;
  const clamp = (x: number, k: number) => Math.max(-k, Math.min(k, x));
  type Raw = { results: number; judgment: number; n: number } | null;
  const raw: Record<GradeKey, (m: string) => Raw> = {
    // each pick against what its spot usually turns into, and against the best value on the board; early picks count for more
    draft: (m) => { const l = mine(d.drafts, m).filter((x) => !x.supp && x.n <= 50); if (l.length < 4) return null; const w = (x: DraftCall) => 1 / Math.sqrt(x.n + 2), W = l.reduce((s, x) => s + w(x), 0); return { results: l.reduce((s, x) => s + w(x) * clamp(x.since - x.usual, 3000), 0) / W, judgment: -l.reduce((s, x) => s + w(x) * clamp(Math.max(0, (x.best[0]?.then ?? 0) - x.then), 2500), 0) / W, n: l.length }; },
    trade: (m) => { const l = mine(d.trades, m); if (!l.length) return null; const k = l.length / (l.length + 3); return { results: k * mean(l.map((x) => clamp(x.since[0] - x.since[1], 5000))), judgment: k * mean(l.map((x) => clamp(x.then[0] - x.then[1], 4000))), n: l.length }; },
    wire: (m) => { const l = mine(d.wire, m); if (!l.length) return null; return { results: mean(l.map((x) => x.par)), judgment: -mean(l.map((x) => x.left)), n: l.reduce((s, x) => s + x.adds, 0) }; },
    lineup: (m) => { const l = mine(d.lines, m); if (!l.length) return null; const g = l.reduce((s, x) => s + x.games, 0); return { results: l.reduce((s, x) => s + x.actual, 0) / Math.max(1, l.reduce((s, x) => s + x.best, 0)), judgment: -l.reduce((s, x) => s + x.left * x.games, 0) / Math.max(1, g), n: g }; },
    keep: (m) => { const l = mine(d.exits, m).filter((x) => x.kind === 'cut' || x.kind === 'keeper' || x.kind === 'forced'), y = years(m); if (l.length < 3) return null; return { results: -l.reduce((s, x) => s + Math.min(4000, x.since), 0) / y, judgment: -l.reduce((s, x) => s + (x.kept ? Math.max(0, x.then - x.kept.then) : 0), 0) / y, n: l.length }; },
    build: (m) => { const l = mine(d.build, m); if (!l.length) return null; return { results: mean(l.map((x) => x.power)), judgment: mean(l.map((x) => x.cover)), n: l.length }; },
    future: (m) => { const l = mine(d.build, m); if (!l.length) return null; return { results: -mean(l.map((x) => (x.youthRank - 1) / (x.n - 1))), judgment: -mean(l.map((x) => (x.pickRank - 1) / (x.n - 1))), n: l.length }; },
  };
  const z = (vals: (number | null)[]) => { const xs = vals.filter((v): v is number => v != null), mu = mean(xs), sd = Math.sqrt(mean(xs.map((v) => (v - mu) ** 2))) || 1; return vals.map((v) => (v == null ? null : clamp((v - mu) / sd, 2.5))); };
  const scored = new Map(managers.map((x) => [x.m, [] as Grade[]]));
  for (const key of GRADES) {
    const rows = managers.map((x) => raw[key](x.m)), a = z(rows.map((r) => r?.results ?? null)), b = z(rows.map((r) => r?.judgment ?? null)), score = a.map((v, i) => (v == null || b[i] == null ? null : (v + b[i]!) / 2)), s2 = z(score), of = s2.filter((v) => v != null).length;
    managers.forEach((x, i) => { if (s2[i] == null) return; scored.get(x.m)!.push({ key, letter: letterFor(s2[i]!), score: r2(s2[i]!), rank: 1 + s2.filter((v) => v != null && v > s2[i]! + 1e-9).length, of, results: r2(a[i]!), judgment: r2(b[i]!), n: rows[i]!.n }); });
  }
  const over = managers.map((x) => { const g = scored.get(x.m)!; const W = g.reduce((s, y) => s + WEIGHT[y.key as GradeKey], 0); return W > 0.5 ? { score: g.reduce((s, y) => s + WEIGHT[y.key as GradeKey] * y.score, 0) / W, results: g.reduce((s, y) => s + WEIGHT[y.key as GradeKey] * y.results, 0) / W, judgment: g.reduce((s, y) => s + WEIGHT[y.key as GradeKey] * y.judgment, 0) / W } : null; }), zo = z(over.map((o) => o?.score ?? null)), of = zo.filter((v) => v != null).length;
  return managers.map((x, i) => ({ ...x, grades: [...(over[i] && zo[i] != null ? [{ key: 'overall' as const, letter: letterFor(zo[i]!), score: r2(zo[i]!), rank: 1 + zo.filter((v) => v != null && v > zo[i]! + 1e-9).length, of, results: r2(over[i]!.results), judgment: r2(over[i]!.judgment), n: scored.get(x.m)!.length }] : []), ...scored.get(x.m)!] }));
}

export function managersOf(seasons: SeasonData[]) { const m = new Map<string, string[]>(); for (const s of [...seasons].sort((a, b) => a.season.localeCompare(b.season))) for (const t of s.teams) { const k = t.people.join('+'); if (k) m.set(k, [...(m.get(k) ?? []), s.season]); } return [...m].map(([k, ss]) => ({ m: k, seasons: ss })); }

export function buildGm(G: GmIn, built: string): GmFile {
  const T = gmTools(G), drafts = draftCalls(G, T), trades = tradeCalls(G, T), ex = exits(G, T), { lines, wire, build } = weeklyCalls(G, T), cur = G.seasons[0], d = { drafts, trades, exits: ex, wire, lines, build };
  return { v: 1, built, week: { season: cur.season, week: G.nfl.get(cur.season)?.week ?? 0 }, managers: gradeAll(d, managersOf(G.seasons)), ...d, repl: T.repl };
}

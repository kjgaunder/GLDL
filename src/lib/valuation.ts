import { dp } from './format';
// GLDL valuation engine, model v2. One place computes every player's three ratings on a fixed 0–10,000 scale:
//   Win-Now  — how much he helps a contender this season
//   Dynasty  — how useful he should be over the next six seasons
//   Trade    — a neutral exchange price: 0.45·D + 0.30·W + 0.20·Market + 0.05·GLDL market, re-weighted over the
//              inputs that exist (today D and W only → 0.60·D + 0.40·W)
// Weights and curves live in MODEL so they can be tuned without touching the logic. Nothing is tuned to any
// named player. Everything shown on the site (rankings, profiles, trade lab, team strength, picks) reads these.
import type { SPlayer, SStatLine } from './sleeper';
import { fantasyPoints } from './scoring';

export const MODEL = {
  version: '2.3.0',
  scale: { max: 10000, surplusAtMax: 15, curve: 0.85 }, // score = 10000 · min(1, surplus/15)^0.85 (fixed, so the scale is stable)
  seasonWeights: [0.55, 0.3, 0.15], // this season (scaled by games, full at 8), last season, two seasons ago
  recentWeight: 0.25,               // last five GLDL weeks, when at least three are known
  shrinkGames: 3,                   // small samples pulled toward the position's roster-replacement level
  futureWeights: [1, 0.9, 0.8, 0.65, 0.5, 0.35],
  trade: { dynasty: 0.45, winNow: 0.3, market: 0.2, gldl: 0.05 },
  // players with little NFL history lean much harder on the market (rookies especially): share by recent games
  marketByGames: [[8, 0.85], [17, 0.7]] as [number, number][],
  // with an outside market connected: Dynasty = 45% GLDL model + 55% market; Trade = 25% model Dynasty + 20% Win-Now + 55% market
  withMarket: { dynModel: 0.45, dynMarket: 0.55, tradeDyn: 0.25, tradeWin: 0.2, tradeMarket: 0.55 },
  noTeam: { win: 0.15, dyn: 0.3 },   // no NFL team (free agent or retired): most of the value goes
  missedSeasonWeight: 0.5,          // a healthy player with a team who hasn't played this season: half-weight zero
  injuryTradeFloor: 0.5,            // an injury-only drop in Win-Now keeps half its healthy value inside Trade
  waiverRank: 3,                    // waiver replacement = the 3rd-best free agent with 4+ games
  prospectBlend: [[0, 1], [4, 0.8], [8, 0.6], [17, 0.35], [34, 0.1]] as [number, number][], // games → prospect share
  availability: { Questionable: 0.97, Doubtful: 0.9, Out: 0.85, IR: 0.25, PUP: 0.4, Sus: 0.6, NA: 0.5, COV: 0.85 } as Record<string, number>,
  // [development start, prime start, prime end, decline rate per year past prime, yearly retirement risk past prime+2]
  aging: { QB: [21, 25, 32, 0.045, 0.06], RB: [20, 23, 26, 0.09, 0.12], WR: [20, 24, 28, 0.06, 0.08], TE: [21, 25, 29, 0.06, 0.08], K: [21, 26, 34, 0.03, 0.05], DEF: [0, 0, 99, 0, 0] } as Record<string, number[]>,
};

export const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'] as const;
export type Pos = typeof POSITIONS[number];

export const TIERS: [number, string][] = [[9500, 'Generational Asset'], [9000, 'Franchise Cornerstone'], [8000, 'Elite Asset'], [7000, 'High-End Starter'], [6000, 'Established Starter'], [5000, 'Quality Starter'], [4000, 'Flex Asset'], [3000, 'Valuable Depth'], [2000, 'Depth / Developmental'], [1000, 'Fringe Keeper'], [500, 'Roster Bubble'], [1, 'Replacement Level'], [0, 'No Current Value']];
export const tierOf = (v: number) => TIERS.find(([min]) => Math.round(v) >= min)?.[1] ?? 'No Current Value';
// Tiers come from where a player ranks among all GLDL-relevant players (Trade rating), so a franchise cornerstone
// reads as one even when values are compressed. Young players high on the list are called prospects.
export const RANK_TIERS: [number, string][] = [[12, 'Franchise Cornerstone'], [30, 'Elite Asset'], [55, 'High-End Starter'], [85, 'Established Starter'], [120, 'Quality Starter'], [160, 'Flex Asset'], [210, 'Valuable Depth'], [270, 'Depth / Developmental'], [330, 'Fringe Keeper'], [420, 'Roster Bubble']];
export const TIER_LABELS = ['Generational Asset', 'Franchise Cornerstone', 'Elite Asset', 'Top Prospect', 'High-End Starter', 'Established Starter', 'Quality Starter', 'Prospect', 'Flex Asset', 'Valuable Depth', 'Depth / Developmental', 'Fringe Keeper', 'Roster Bubble', 'Top Specialist', 'Specialist', 'Replacement Level'];
export function rankTier(rank: number, value: number, young: boolean): string {
  if (value <= 0) return 'No Current Value';
  if (rank <= 3 && value >= 9000) return 'Generational Asset';
  const base = RANK_TIERS.find(([max]) => rank <= max)?.[1] ?? 'Replacement Level';
  if (young && rank > 30 && rank <= 120) return 'Top Prospect';
  if (young && rank > 120 && rank <= 230) return 'Prospect';
  return base;
}
export type Confidence = 'Very High' | 'High' | 'Moderate' | 'Low' | 'Very Low';

export interface Diag {
  seasons: { season: string; games: number; ppg: number | null }[]; blend: number | null; recent: { n: number; ppg: number } | null; ppg: number;
  waiver: { ppg: number; pool: number; fallback: boolean; pid?: string }; surplus: number; availability: number; status: string | null;
  ageNow?: number; ageMults: number[]; seasonSurplus: number[]; dynSurplus: number; prospectShare: number; prospectSurplus: number | null;
  keeperScore: number; healthyWin: number; consistency: { sd: number; mean: number; n: number } | null; missing: string[];
  market?: number | null; dynModel?: number;
}
export interface Valuation {
  pid: string; pos: Pos; win: number; dyn: number; trade: number; tier: string; conf: Confidence; confWhy: string;
  drivers: { text: string; dir: 'up' | 'down' | 'info' }[]; games: number; ppg: number; age?: number; rookie: boolean; team?: string | null; diag: Diag; rank?: number;
}

export const scoreOf = (surplus: number) => (surplus <= 0 ? 0 : Math.round(MODEL.scale.max * Math.pow(Math.min(1, surplus / MODEL.scale.surplusAtMax), MODEL.scale.curve)));

/** Production multiplier by age: gradual development, a flat prime, then a smooth position-specific decline. */
export function ageMult(pos: string, age: number | undefined): number {
  const a = MODEL.aging[pos]; if (!a || age == null || pos === 'DEF') return 1;
  const [dev, start, end, rate] = a;
  if (age < start) return Math.max(0.7, 1 - (start - age) * 0.25 / Math.max(1, start - dev));
  if (age <= end) return 1;
  return Math.max(0.15, 1 - rate * Math.pow(age - end, 1.3));
}
/** Chance he's still an active fantasy contributor `years` from now. */
export function stillActive(pos: string, age: number | undefined, years: number): number {
  const a = MODEL.aging[pos]; if (!a || age == null || pos === 'DEF') return 1;
  let p = 1; for (let y = 1; y <= years; y++) if (age + y > a[2] + 2) p *= 1 - a[4];
  return p;
}
export function prospectShare(games: number): number {
  const t = MODEL.prospectBlend;
  if (games >= t[t.length - 1][0]) return t[t.length - 1][1];
  for (let i = 1; i < t.length; i++) if (games <= t[i][0]) { const [g0, s0] = t[i - 1], [g1, s1] = t[i]; return s0 + (s1 - s0) * ((games - g0) / (g1 - g0)); }
  return 0;
}
const CONF: Confidence[] = ['Very High', 'High', 'Moderate', 'Low', 'Very Low'];

export interface EngineInput {
  players: Record<string, SPlayer>; stats: (SStatLine[] | undefined)[]; seasons: string[]; scoring: Record<string, number>;
  rostered: Set<string>; weekly?: Map<string, number[]>; ageOffset?: number; teams?: number; ownerOf?: Map<string, number>;
  market?: { values: Map<string, number>; label: string };
}

export function runValuation(inp: EngineInput): Map<string, Valuation> {
  const { players: P, scoring } = inp;
  const posOf = (p: SPlayer) => (p.fantasy_positions?.find((x) => (POSITIONS as readonly string[]).includes(x)) ?? p.position) as Pos;
  const lines = inp.stats.map((ls) => { const m = new Map<string, { pts: number; gp: number }>(); for (const l of ls ?? []) { const gp = l.stats?.gp ?? 0; if (gp > 0) m.set(l.player_id, { pts: fantasyPoints(l.stats, scoring), gp }); } return m; });
  const ageOf = (p: SPlayer) => (p.age == null ? undefined : p.age - (inp.ageOffset ?? 0));
  type Row = { pid: string; pos: Pos; seasons: Diag['seasons']; games: number; blend: number | null };
  const seasonUnderway = lines[0].size >= 200;
  const rows: Row[] = [];
  for (const [pid, p] of Object.entries(P)) {
    const pos = posOf(p); if (!(POSITIONS as readonly string[]).includes(pos)) continue;
    const seasons = lines.map((m, i) => { const x = m.get(pid); return { season: inp.seasons[i], games: x?.gp ?? 0, ppg: x ? x.pts / x.gp : null }; });
    const games = seasons.reduce((s, x) => s + x.games, 0);
    let wsum = 0, acc = 0;
    seasons.forEach((x, i) => { if (x.ppg == null) return; const w = MODEL.seasonWeights[i] * (i === 0 ? Math.min(1, x.games / 8) : 1); wsum += w; acc += w * x.ppg; });
    // a healthy player who hasn't played at all this season doesn't get to coast on old seasons
    if (wsum > 0 && seasonUnderway && seasons[0].games === 0 && !p.injury_status && pos !== 'DEF') wsum += MODEL.seasonWeights[0] * MODEL.missedSeasonWeight;
    rows.push({ pid, pos, seasons, games, blend: wsum ? acc / wsum : null });
  }
  // replacement benchmarks per position from actual GLDL ownership
  const bench = new Map<Pos, { waiver: number; pool: number; fallback: boolean; pid?: string; rosterRepl: number }>();
  for (const pos of POSITIONS) {
    const prod = rows.filter((r) => r.pos === pos && r.games >= 4 && r.blend != null);
    const fa = prod.filter((r) => !inp.rostered.has(r.pid)).sort((a, b) => b.blend! - a.blend!);
    const rost = prod.filter((r) => inp.rostered.has(r.pid)).map((r) => r.blend!).sort((a, b) => a - b);
    const med = prod.map((r) => r.blend!).sort((a, b) => a - b)[Math.floor(prod.length / 2)] ?? 0;
    const rosterRepl = rost.length ? rost[Math.floor(rost.length * 0.15)] : med;
    // the waiver line uses the same small-sample shrink as everyone else, so players are compared like for like
    const shrunk = (r: Row) => (r.blend! * r.games + rosterRepl * MODEL.shrinkGames) / (r.games + MODEL.shrinkGames);
    const faS = [...fa].sort((a, b) => shrunk(b) - shrunk(a));
    const pick = faS[Math.min(MODEL.waiverRank, faS.length) - 1];
    bench.set(pos, pick ? { waiver: shrunk(pick), pool: fa.length, fallback: false, pid: pick.pid, rosterRepl } : { waiver: rosterRepl, pool: 0, fallback: true, rosterRepl });
  }
  const pre = new Map<string, { surplus: number; dynSurplus: number; healthy: number; d: Partial<Diag> }>();
  for (const r of rows) {
    const p = P[r.pid]; const b = bench.get(r.pos)!; const age = ageOf(p);
    const wk = inp.weekly?.get(r.pid) ?? [];
    const recent = wk.length >= 3 ? { n: Math.min(5, wk.length), ppg: wk.slice(-5).reduce((s, x) => s + x, 0) / Math.min(5, wk.length) } : null;
    let ppg = r.blend ?? 0;
    if (r.blend != null) {
      if (recent) ppg = ppg * (1 - MODEL.recentWeight) + recent.ppg * MODEL.recentWeight;
      ppg = (ppg * r.games + b.rosterRepl * MODEL.shrinkGames) / (r.games + MODEL.shrinkGames);
    }
    const status = p.injury_status ?? null;
    const availability = status ? MODEL.availability[status] ?? 0.9 : 1;
    const healthySurplus = r.blend != null ? Math.max(0, ppg - b.waiver) : 0;
    const surplus = healthySurplus * availability;
    const m0 = ageMult(r.pos, age);
    const ageMults = MODEL.futureWeights.map((_, y) => ageMult(r.pos, age == null ? undefined : age + y));
    const seasonSurplus = MODEL.futureWeights.map((_, y) => healthySurplus * (ageMults[y] / Math.max(0.5, m0)) * stillActive(r.pos, age, y) * (y === 0 ? availability : 1));
    const dynSurplus = seasonSurplus.reduce((s, x, y) => s + x * MODEL.futureWeights[y], 0) / MODEL.futureWeights.reduce((a, c) => a + c, 0);
    const consistency = wk.length >= 4 ? (() => { const mean = wk.reduce((a, c) => a + c, 0) / wk.length; return { mean, n: wk.length, sd: Math.sqrt(wk.reduce((a, c) => a + (c - mean) ** 2, 0) / wk.length) }; })() : null;
    pre.set(r.pid, { surplus, dynSurplus, healthy: healthySurplus, d: { seasons: r.seasons, blend: r.blend, recent, ppg, waiver: { ppg: b.waiver, pool: b.pool, fallback: b.fallback, pid: b.pid }, surplus, availability, status, ageNow: age, ageMults, seasonSurplus, dynSurplus, consistency } });
  }
  // prospect estimate: established players' dynasty surplus by Sleeper rank, used for players with few NFL games
  // (same position only, so a kicker prospect is placed among kickers)
  const estBy = new Map<Pos, { rank: number; s: number }[]>(); const sortedBy = new Map<Pos, number[]>();
  for (const pos of POSITIONS) {
    const e = rows.filter((r) => r.pos === pos && r.games >= 17 && (P[r.pid].search_rank ?? 9999) < 9999).map((r) => ({ rank: P[r.pid].search_rank!, s: pre.get(r.pid)!.dynSurplus })).sort((a, b) => a.rank - b.rank);
    estBy.set(pos, e); sortedBy.set(pos, e.map((x) => x.s).sort((a, b) => b - a));
  }
  // keeper economics: a player no GLDL team would keep (beyond 20 per team league-wide) loses a little dynasty value
  const keepCut = (inp.teams ?? 10) * 20;
  const dynOrder = [...pre.entries()].sort((a, b) => b[1].dynSurplus - a[1].dynSurplus).map(([pid]) => pid);
  const dynRank = new Map(dynOrder.map((pid, i) => [pid, i + 1]));
  const out = new Map<string, Valuation>();
  for (const r of rows) {
    const p = P[r.pid]; const x = pre.get(r.pid)!; const d = x.d as Diag; const age = ageOf(p);
    const missing: string[] = [...(inp.market ? [] : ['Outside dynasty market (didn’t load)']), 'GLDL trade-market premiums (too few trades yet)', 'Usage and snap share', 'Remaining schedule'];
    if (!inp.weekly?.get(r.pid)?.length) missing.push('Weekly scores (only known while on a GLDL roster)');
    const share = r.games >= 34 ? 0 : prospectShare(r.games);
    const rank = p.search_rank ?? 9999;
    let prospectSurplus: number | null = null;
    if (share > 0 && rank < 9999 && p.team) prospectSurplus = sortedBy.get(r.pos)![estBy.get(r.pos)!.filter((e) => e.rank < rank).length] ?? 0;
    const dynBlend = prospectSurplus == null ? x.dynSurplus : x.dynSurplus * (1 - share) + prospectSurplus * share;
    const keeperScore = Math.max(0, Math.min(1, (keepCut * 1.25 - (dynRank.get(r.pid) ?? keepCut * 2)) / (keepCut * 0.5)));
    const gone = p.active === false ? 0 : !p.team && r.pos !== 'DEF' ? 1 : 2; // 0 inactive, 1 no NFL team, 2 normal
    const nt = MODEL.noTeam;
    const win = gone === 0 ? 0 : Math.round(scoreOf(x.surplus) * (gone === 1 ? nt.win : 1));
    const dynModel = gone === 0 ? 0 : Math.round(scoreOf(dynBlend) * (0.95 + 0.05 * keeperScore) * (gone === 1 ? nt.dyn : 1));
    const healthyWin = scoreOf(x.healthy);
    const wForTrade = x.surplus < x.healthy && gone === 2 ? Math.max(win, healthyWin * MODEL.injuryTradeFloor) : win;
    const t = MODEL.trade; const tw = t.dynasty + t.winNow;
    // outside market: K and DEF aren't priced by dynasty markets, so they stay model-only
    const mk = inp.market && r.pos !== 'K' && r.pos !== 'DEF' ? (inp.market.values.get(r.pid) ?? 0) : null;
    const wm = MODEL.withMarket;
    const ms = MODEL.marketByGames.find(([g]) => r.games < g)?.[1] ?? wm.dynMarket; // market share
    const dyn = mk == null ? dynModel : Math.round((1 - ms) * dynModel + ms * mk);
    const tm = Math.max(wm.tradeMarket, ms - 0.05), rest = 1 - tm; // trade: same idea; the rest splits Dynasty 5:4 Win-Now
    const trade = mk == null ? Math.round((t.dynasty * dynModel + t.winNow * wForTrade) / tw) : Math.round(rest * (5 / 9) * dynModel + rest * (4 / 9) * wForTrade + tm * mk);
    // confidence
    let ci = r.games >= 34 ? 0 : r.games >= 17 ? 1 : r.games >= 8 ? 2 : r.games >= 1 ? 3 : 4;
    let why = r.games >= 34 ? 'Lots of recent NFL games.' : r.games >= 17 ? 'About a season of recent games.' : r.games >= 8 ? 'Under a season of recent games.' : r.games >= 1 ? 'Only a few NFL games; much of the value is a prospect estimate.' : 'No recent NFL games; value is a prospect estimate or nothing.';
    if (d.status && (d.availability ?? 1) < 0.9) { ci = Math.min(4, ci + 1); why += ` Injury status (${d.status}) adds uncertainty.`; }
    if (age == null && r.pos !== 'DEF') { ci = Math.min(4, ci + 1); why += ' Age unknown.'; }
    // drivers, only from actual inputs
    const drivers: Valuation['drivers'] = [];
    if (r.blend != null) drivers.push({ dir: d.surplus > 3 ? 'up' : 'info', text: `${d.ppg.toFixed(dp())} GLDL points a game, ${(d.ppg - d.waiver.ppg).toFixed(dp())} ${d.ppg >= d.waiver.ppg ? 'above' : 'below'} the best realistic free-agent ${r.pos} (${d.waiver.ppg.toFixed(dp())})${d.waiver.fallback ? ' — no free agents qualified, so the lowest rostered starters set the line' : ''}.` });
    if (d.recent) drivers.push({ dir: d.recent.ppg > (r.blend ?? 0) ? 'up' : 'down', text: `Last ${d.recent.n} GLDL weeks: ${d.recent.ppg.toFixed(dp())} a game (25% of the production estimate).` });
    if (age != null && r.pos !== 'DEF') { const a = MODEL.aging[r.pos]; drivers.push({ dir: age < a[1] ? 'up' : age <= a[2] ? 'info' : 'down', text: age < a[1] ? `Age ${age}: still developing; ${r.pos}s usually peak from ${a[1]} to ${a[2]}.` : age <= a[2] ? `Age ${age}: in the usual ${r.pos} prime (${a[1]}–${a[2]}).` : `Age ${age}: past the usual ${r.pos} prime (ends ${a[2]}), so future seasons count for less.` }); }
    if (d.status) drivers.push({ dir: 'down', text: `Listed ${d.status}: this season’s availability set to ${Math.round(d.availability * 100)}%. Dynasty only discounts the current season.` });
    if (prospectSurplus != null && share > 0.05) drivers.push({ dir: 'info', text: `${r.games} recent NFL games, so ${Math.round(share * 100)}% of Dynasty comes from a prospect estimate (Sleeper player rank placed against established players at his position).` });
    if (mk != null) drivers.push({ dir: mk >= dynModel ? 'up' : 'down', text: `Outside dynasty market: ${mk.toLocaleString()} (${inp.market!.label}). It makes up ${Math.round(ms * 100)}% of Dynasty${r.games < 17 ? ' because he has little NFL history' : ''}; GLDL’s own model says ${dynModel.toLocaleString()}.` });
    if (gone === 1) drivers.push({ dir: 'down', text: 'No NFL team right now (free agent or retired), so most of his value is removed.' });
    if (gone === 0) drivers.push({ dir: 'down', text: 'Sleeper lists him as inactive.' });
    if (r.pos === 'K' || r.pos === 'DEF') drivers.push({ dir: 'down', text: `Replaceable position: the free-agent ${r.pos} scores close to most starters, so the edge is small.` });
    if (keeperScore < 0.5 && r.blend != null) drivers.push({ dir: 'down', text: 'Outside the group GLDL teams would likely keep under the 20-player limit.' });
    out.set(r.pid, {
      pid: r.pid, pos: r.pos, win, dyn, trade, tier: tierOf(trade), conf: CONF[ci], confWhy: why, drivers, games: r.games, ppg: d.ppg, age, rookie: p.years_exp === 0, team: p.team,
      diag: { ...d, prospectShare: share, prospectSurplus, keeperScore, healthyWin, missing, market: mk, dynModel } as Diag,
    });
  }
  // rank tiers (skill positions together; kickers and defenses ranked on their own)
  const skill = [...out.values()].filter((v) => v.pos !== 'K' && v.pos !== 'DEF').sort((a, b) => b.trade - a.trade);
  skill.forEach((v, i) => { const yrs = P[v.pid]?.years_exp ?? 9; v.tier = rankTier(i + 1, v.trade, yrs <= 2 && (v.age ?? 30) <= 24); v.rank = i + 1; });
  // Kickers and defenses are nearly interchangeable and nobody trades for them: only the very best few keep a
  // small value (top 2 kickers, top 4 defenses, capped at 600); everyone else is worth nothing in a trade.
  // This-season help is scaled down but kept, so lineup strength can still tell a good kicker from a bad one.
  for (const [pos, keep] of [['K', 2], ['DEF', 4]] as const) [...out.values()].filter((v) => v.pos === pos).sort((a, b) => b.trade - a.trade || b.win - a.win).forEach((v, i) => {
    const f = i < keep ? (keep - i) / keep : 0;
    v.win = Math.round(Math.min(1500, v.win * 0.35)); v.dyn = Math.round(Math.min(600, v.dyn * 0.25) * f); v.trade = Math.round(Math.min(600, v.trade * 0.25) * f);
    v.tier = v.trade > 0 ? 'Top Specialist' : 'Replacement Level';
  });
  return out;
}

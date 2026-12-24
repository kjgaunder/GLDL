// One engine behind every trade tool: the finder, the calculator and the Rebuild builder. It knows each team's lineup,
// depth, direction, picks and trade history, and judges a deal six ways instead of one: market value, starting lineup,
// depth if someone goes down, long-term value, why the other owner would say yes, and whether the same pieces could do
// more elsewhere. Pure functions over plain lists, so a made-up deal can be played forward and everything re-ranked.
//
// Values are the site's trade ratings. Points are per game, this season blended with last. What players will be worth in
// a year comes from five years of market history by position and age (lib/aging). Nothing here is a probability.
import { ahead, agingLine, pickAhead, type AgingFile } from './aging';
import { direction, type Direction } from './direction';
import { bestLineup, lineupFit, NEED_SLOTS, type BestLineup, type FAsset } from './tradeFinder';
import { ordinal, rate } from './format';

export interface TA extends FAsset { age?: number; dyn?: number; /** change in market value over the last three months, as a share */ trend?: number | null; /** against his average over the last year */ vsYear?: number | null; hurt?: boolean }
export interface Tend { trades: number; seasons: number; firstsOut: number; firstsIn: number; with: Map<number, number> }
export interface Ranks { win: number; long: number; picks: number; young: number; depth: number }
export interface TeamInfo { rid: number; list: TA[]; best: BestLineup; /** best lineup's points when the top man at one position is out, averaged over the four */ short: number; rk: Ranks; dir: Direction; core: number | null; needs: string[]; strong: string[]; posRank: Record<string, number>; qbs: number; players: number; value: number; pickValue: number }
export interface Lg { /** assets an owner has marked not for trade: never offered, never asked for */ locked?: Set<string>; season: number; n: number; slots: string[]; /** active roster spots */ size: number; teams: Map<number, TeamInfo>; aging: AgingFile | null; tend: Map<number, Tend>; /** trades open right now? */ open: boolean; combine: (vals: number[], top?: number) => number }
export interface Deal { me: number; them: number; give: TA[]; get: TA[] }

const POS = ['QB', 'RB', 'WR', 'TE'], sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0), topSum = (xs: number[], k: number) => sum([...xs].sort((a, b) => b - a).slice(0, k)), isP = (a: TA) => a.kind === 'player';
export const pickOf = (a: { id: string }) => { const [, s, r, o] = a.id.split(':'); return { season: Number(s), round: Number(r), orig: Number(o) }; };
const infoOf = (list: TA[]) => { const m = new Map(list.filter(isP).map((a) => [a.id, a])); return (id: string) => { const a = m.get(id); return a ? { pos: a.pos, ppg: a.ppg ?? 0 } : undefined; }; };
/** A quarterback worth starting in superflex. */
export const STARTABLE_QB = 13;
/** GLDL's limit on the active roster. */
export const QB_CAP = 5;
const dot = (x: string) => (x.endsWith('.') ? x : `${x}.`);

/** Points per game with one key starter out: the four positions' best men, one at a time, averaged. */
export function shorthanded(list: TA[], slots: string[], best?: BestLineup): number {
  const ids = list.filter(isP).map((a) => a.id), info = infoOf(list), b = best ?? bestLineup(ids, info, slots);
  return sum(POS.map((p) => { const top = b.spots.filter((s) => info(s.id)?.pos === p).sort((x, y) => y.ppg - x.ppg)[0]; return top ? bestLineup(ids.filter((x) => x !== top.id), info, slots).total : b.total; })) / 4;
}

/** Everything about every team, ranked against each other. Runs again after each make-believe trade. */
export function readLeague(teams: Map<number, TA[]>, o: Pick<Lg, 'season' | 'slots' | 'size' | 'aging' | 'tend' | 'open' | 'combine' | 'locked'>): Lg {
  const n = teams.size, raw = [...teams].map(([rid, list]) => {
    const pl = list.filter(isP), best = bestLineup(pl.map((a) => a.id), infoOf(list), o.slots), field = pl.filter((a) => a.pos !== 'K' && a.pos !== 'DEF'), ages = [...field].sort((a, b) => (b.win ?? 0) - (a.win ?? 0)).slice(0, 9).map((a) => a.age).filter((x): x is number => x != null);
    return { rid, list, best, short: shorthanded(list, o.slots, best), core: ages.length >= 6 ? sum(ages) / ages.length : null, pos: Object.fromEntries(POS.map((p) => [p, topSum(pl.filter((a) => a.pos === p).map((a) => a.win ?? 0), NEED_SLOTS[p])])) as Record<string, number>,
      win: topSum(pl.map((a) => a.win ?? 0), 11), long: topSum(pl.map((a) => a.dyn ?? 0), 20), picks: sum(list.filter((a) => a.kind === 'pick').map((a) => a.value)), young: sum(pl.filter((a) => (a.age ?? 99) <= 25).map((a) => a.dyn ?? 0)), depth: topSum(pl.filter((a) => !best.ids.has(a.id)).map((a) => a.win ?? 0), 8), qbs: pl.filter((a) => a.pos === 'QB' && (a.ppg ?? 0) >= STARTABLE_QB).length, players: pl.length, value: sum(pl.map((a) => a.value)) };
  });
  const rank = (k: 'win' | 'long' | 'picks' | 'young' | 'depth', v: number) => 1 + raw.filter((r) => r[k] > v).length;
  return { ...o, n, teams: new Map(raw.map((r) => {
    const rk: Ranks = { win: rank('win', r.win), long: rank('long', r.long), picks: rank('picks', r.picks), young: rank('young', r.young), depth: rank('depth', r.depth) }, posRank = Object.fromEntries(POS.map((p) => [p, 1 + raw.filter((x) => x.pos[p] > r.pos[p]).length]));
    return [r.rid, { rid: r.rid, list: r.list, best: r.best, short: r.short, core: r.core, rk, posRank, dir: direction({ n, win: rk.win, long: rk.long, picks: rk.picks, young: rk.young, coreAge: r.core }), needs: POS.filter((p) => posRank[p] > n / 2).sort((a, b) => posRank[b] - posRank[a]), strong: POS.filter((p) => posRank[p] <= 3).sort((a, b) => posRank[a] - posRank[b]), qbs: r.qbs, players: r.players, value: r.value, pickValue: r.picks }];
  })) };
}
/** The league after a deal, with everything ranked again. */
export function play(L: Lg, d: Pick<Deal, 'me' | 'them' | 'give' | 'get'>): Lg {
  const t = new Map([...L.teams].map(([r, x]) => [r, x.list])), out = new Set(d.give.map((a) => a.id)), inn = new Set(d.get.map((a) => a.id));
  t.set(d.me, [...t.get(d.me)!.filter((a) => !out.has(a.id)), ...d.get]); t.set(d.them, [...t.get(d.them)!.filter((a) => !inn.has(a.id)), ...d.give]); return readLeague(t, L);
}

/** What an asset is likely to be worth in a year or two: the average of players his age, with the usual range. */
export function later(a: TA, L: Pick<Lg, 'aging' | 'season'>, years: 1 | 2 = 1) {
  if (a.kind === 'pick') { const p = pickOf(a), off = p.season - L.season, w = pickAhead(L.aging, p.round, off), z = years === 2 ? pickAhead(L.aging, p.round, off >= 2 ? off - 1 : 1) : null, k = z && off >= 2 ? z.mean : 1; return { mean: a.value * w.mean * k, low: a.value * w.low * (z && off >= 2 ? z.low : 1), high: a.value * w.high * (z && off >= 2 ? z.high : 1) }; }
  const x = ahead(L.aging, a.pos, a.age, years); return x ? { mean: a.value * x.mean, low: a.value * x.low, high: a.value * x.high } : { mean: a.value * 0.85, low: a.value * 0.6, high: a.value * 1.05 };
}

export type Tone = 'good' | 'ok' | 'bad';
export interface Look { tone: Tone; head: string; text: string }
export interface Eval {
  deal: Deal; sent: number; got: number; /** share of the bigger side he is ahead (+) or behind (−) */ edge: number; myPpg: number; theirPpg: number; myShort: number; theirShort: number;
  /** expected value a year from now, in less out, from age history */ nextYear: number; /** best 20 by long-term value plus picks */ long: number; qbsLeft: number; myCuts: number; theirCuts: number;
  looks: { value: Look; lineup: Look; depth: Look; dynasty: Look; partner: Look; cost: Look }; feas: { level: 3 | 2 | 1; label: string; why: string[]; against: string[] }; score: number; pushed: string[]; lines: string[];
}
export type Aim = 'win' | 'build' | 'between';
const g1 = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`, n0 = (x: number) => Math.round(x).toLocaleString('en-US'), and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const side = (x: number) => `${n0(Math.abs(x))} ${x >= 0 ? 'better' : 'worse'}`;
const WORD: Record<string, string> = { QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end' };

/** One deal, judged from my side for what I'm trying to do. `names` gives a team's short name. */
export function judgeDeal(L: Lg, deal: Deal, aim: Aim, names: (rid: number) => string): Eval {
  const A = L.teams.get(deal.me)!, B = L.teams.get(deal.them)!, top = Math.max(0, ...deal.give.map((a) => a.value), ...deal.get.map((a) => a.value)), sent = L.combine(deal.give.map((a) => a.value), top), got = L.combine(deal.get.map((a) => a.value), top), big = Math.max(sent, got, 1), edge = (got - sent) / big;
  const yrOf = (l: TA[]) => { const x = l.map((a) => later(a, L)); return { mid: sum(x.map((y) => y.mean)), v: sum(x.map((y) => ((y.high - y.low) / 1.35) ** 2)) }; }, yIn = yrOf(deal.get), yOut = yrOf(deal.give), spread = Math.sqrt(yIn.v + yOut.v);
  const all = [...A.list, ...B.list], info = infoOf(all), label = new Map(all.map((a) => [a.id, a.label])), nm = (id: string) => label.get(id) ?? 'A player', ids = (l: TA[]) => l.filter(isP).map((a) => a.id);
  const mf = lineupFit(ids(A.list), ids(deal.give), ids(deal.get), info, nm, L.slots), tf = lineupFit(ids(B.list), ids(deal.get), ids(deal.give), info, nm, L.slots);
  const mine = [...A.list.filter((a) => !deal.give.includes(a)), ...deal.get], theirs = [...B.list.filter((a) => !deal.get.includes(a)), ...deal.give], myShort = shorthanded(mine, L.slots) - A.short, theirShort = shorthanded(theirs, L.slots) - B.short;
  const long20 = (l: TA[]) => topSum(l.filter(isP).map((a) => a.dyn ?? 0), 20) + sum(l.filter((a) => a.kind === 'pick').map((a) => a.value)), long = long20(mine) - long20(A.list), nextYear = yIn.mid - yOut.mid;
  const qb = (l: TA[]) => l.filter((a) => isP(a) && a.pos === 'QB' && (a.ppg ?? 0) >= STARTABLE_QB).length, qbsLeft = qb(mine), gaveQb = deal.give.some((a) => a.pos === 'QB' && (a.ppg ?? 0) >= STARTABLE_QB), cuts = (l: TA[]) => Math.max(0, l.filter(isP).length - L.size), over = (l: TA[]) => Math.max(0, l.filter((a) => a.pos === 'QB').length - QB_CAP), myCuts = Math.max(0, cuts(mine) - cuts(A.list), over(mine) - over(A.list)), theirCuts = Math.max(0, cuts(theirs) - cuts(B.list), over(theirs) - over(B.list)), capped = over(mine) > over(A.list);
  const age = (l: TA[]) => { const p = l.filter((a) => isP(a) && a.age != null && a.value > 0), w = sum(p.map((a) => a.value)); return w ? sum(p.map((a) => a.age! * a.value)) / w : null; }, inA = age(deal.get), outA = age(deal.give);
  const them = names(deal.them), whyYes: string[] = [], whyNo: string[] = [], T = B.dir.side; let fit = 0;
  // ---- would the other owner do it? ----
  const givePicks = deal.give.filter((a) => a.kind === 'pick'), getPicks = deal.get.filter((a) => a.kind === 'pick'), kids = deal.give.filter((a) => isP(a) && (a.age ?? 99) <= 24 && a.value >= 400), vets = deal.get.filter((a) => isP(a) && (a.age ?? 0) >= 27), needHit = [...new Set(deal.give.filter((a) => a.pos && B.needs.includes(a.pos) && !tf.lines.some((l) => l.id === a.id && !l.starts)).map((a) => a.pos!))];
  if (needHit.length) { fit += 1; whyYes.push(`${needHit.map((p) => `${WORD[p]} is ${ordinal(B.posRank[p])} of ${L.n} for them`).join(' and ')}, and this helps now`); }
  if (T !== 'build' && tf.change >= 0.5) { fit += Math.min(1.8, 0.8 + tf.change / 3); whyYes.push(`their lineup gains ${tf.change.toFixed(1)} points a game while they’re ${T === 'win' ? 'contending' : 'trying to climb'}`); }
  if (T !== 'build' && tf.change <= -1) { fit -= Math.min(3, 1 + -tf.change / 2); whyNo.push(`it costs their lineup ${(-tf.change).toFixed(1)} points a game`); }
  if (T === 'build') { const young = givePicks.length + kids.length; if (young && vets.length) { fit += 1.6; whyYes.push(`they’re building, and this turns ${and(vets.slice(0, 2).map((a) => a.label))} into ${givePicks.length ? (kids.length ? 'picks and youth' : givePicks.length > 1 ? 'picks' : 'a pick') : 'younger players'}`); } else if (!young) { fit -= 1.6; whyNo.push('they’re building and get no picks or young players back'); } else { fit += 0.4; } }
  if (deal.get.some((a) => a.pos === 'QB') && qb(theirs) < 2) { fit -= 1.8; whyNo.push(`it leaves them with ${qb(theirs) === 1 ? 'one startable quarterback' : 'no startable quarterback'} in a superflex league`); }
  fit += Math.max(-2, Math.min(1.5, -edge * 9)); if (edge > 0.07) whyNo.push('they give up more than they get by market value'); else if (edge < -0.05) whyYes.push('they come out ahead on market value');
  if (theirCuts) { fit -= 0.3 * theirCuts; whyNo.push(`they’d have to cut ${theirCuts === 1 ? 'a player' : `${theirCuts} players`} to make room`); }
  const h = L.tend.get(deal.them), pair = h?.with.get(deal.me) ?? 0; if (pair >= 2) { fit += 0.5; whyYes.push(`the two of you have made ${pair} trades`); } if (h && h.seasons && h.trades / h.seasons < 1.5) { fit -= 0.5; whyNo.push('they rarely trade'); }
  const firsts = getPicks.filter((a) => pickOf(a).round === 1).length; if (firsts && h) { if (h.firstsOut >= 2) { fit += 0.4; whyYes.push(`they’ve traded away ${h.firstsOut} first-round picks before`); } else if (!h.firstsOut) { fit -= 0.7; whyNo.push('they’ve never traded away a first-round pick'); } }
  const stars = deal.get.filter((a) => isP(a) && a.value >= 5500 && (a.age ?? 99) <= 26 && a.pos !== 'QB').length; if (stars && deal.get.length < deal.give.length) { fit -= 0.8; whyNo.push('owners rarely split a young star into pieces'); }
  const level: 3 | 2 | 1 = fit >= 1.6 && edge < 0.12 ? 3 : fit >= 0 && edge < 0.18 ? 2 : 1;
  // ---- the six looks ----
  const value: Look = Math.abs(edge) <= 0.05 ? { tone: 'ok', head: 'Balanced', text: `${n0(sent)} out, ${n0(got)} in.` } : edge > 0 ? { tone: edge > 0.15 ? 'ok' : 'good', head: edge > 0.15 ? 'Lopsided your way' : 'Slightly your way', text: `${n0(sent)} out, ${n0(got)} in${edge > 0.15 ? '. Expect to add something' : ''}.` } : { tone: edge < -0.12 ? 'bad' : 'ok', head: edge < -0.12 ? 'You overpay' : 'You pay a little extra', text: `${n0(sent)} out, ${n0(got)} in.` };
  const lineup: Look = { tone: mf.change >= 0.8 ? 'good' : mf.change <= -0.8 ? 'bad' : 'ok', head: `${g1(mf.change)} points a game`, text: mf.lines.length ? mf.lines.map((l) => l.text).join(' ') : mf.change < -0.05 ? 'Nobody coming back would start.' : 'No change to who starts.' };
  const depth: Look = { tone: gaveQb && qbsLeft < 3 ? 'bad' : myShort >= 0.5 ? 'good' : myShort <= -0.8 ? 'bad' : 'ok', head: gaveQb && qbsLeft < 3 ? (qbsLeft === 2 ? 'Two startable quarterbacks left' : 'Not enough quarterbacks') : `${g1(myShort)} with a star out`, text: gaveQb && qbsLeft < 3 ? `Superflex starts two, so one injury or bye leaves a hole. With a key starter out, your lineup changes by ${g1(myShort)} points a game.` : `When a key starter is out, your best lineup changes by ${g1(myShort)} points a game${capped ? '. You’d also be over the five-quarterback limit and have to cut one' : myCuts ? `. You’d also have to cut ${myCuts === 1 ? 'a player' : `${myCuts} players`}` : ''}.` };
  const dynasty: Look = { tone: nextYear >= 250 && long >= -200 ? 'good' : nextYear <= -600 || long <= -700 ? 'bad' : 'ok', head: nextYear >= 0 ? `${n0(nextYear)} better in a year` : `${n0(-nextYear)} worse in a year`, text: `${inA != null && outA != null && Math.abs(inA - outA) >= 0.8 ? `You get ${inA < outA ? 'younger' : 'older'}: ${outA.toFixed(0)} out, ${inA.toFixed(0)} in. ` : ''}Based on how players these ages have held their value, usually between ${side(nextYear - spread * 0.67)} and ${side(nextYear + spread * 0.67)}${givePicks.length ? `; you give up ${and(givePicks.map((a) => a.label))}` : getPicks.length ? `; you add ${and(getPicks.map((a) => a.label))}` : ''}.` };
  const LABEL = { 3: 'They’d likely listen', 2: 'Worth asking', 1: 'A long shot' } as const, partner: Look = { tone: level === 3 ? 'good' : level === 2 ? 'ok' : 'bad', head: LABEL[level], text: `${whyYes.length ? `For ${them}: ${whyYes.slice(0, 2).join('; ')}.` : `Nothing here fills a clear need for ${dot(them)}`}${whyNo.length ? ` Against: ${whyNo.slice(0, 2).join('; ')}.` : ''}` };
  const cost: Look = { tone: 'ok', head: 'No better use found', text: 'Nothing similar gets this for less.' };
  // ---- how good it is for what I'm trying to do ----
  const w = aim === 'win' ? { p: 1, d: 0.45, l: 1 / 1400, n: 1 / 2200 } : aim === 'build' ? { p: 0.12, d: 0.08, l: 1 / 500, n: 1 / 450 } : { p: 0.6, d: 0.35, l: 1 / 900, n: 1 / 900 };
  const score = w.p * mf.change + w.d * myShort + w.l * long + w.n * nextYear + fit * 0.35 - (gaveQb && qbsLeft < 3 ? (qbsLeft < 2 ? 4 : 1.8) : 0) - Math.max(0, -edge - 0.05) * 14 - (deal.give.length + deal.get.length - 2) * 0.18 - myCuts * 0.35 - (level === 1 ? 1.5 : 0);
  return { deal, sent, got, edge, myPpg: mf.change, theirPpg: tf.change, myShort, theirShort, nextYear, long, qbsLeft, myCuts, theirCuts, looks: { value, lineup, depth, dynasty, partner, cost }, feas: { level, label: LABEL[level], why: whyYes, against: whyNo }, score, pushed: mf.pushed.map(nm), lines: mf.lines.map((l) => l.text) };
}
/** Fills in "could these pieces do more?" by comparing a deal with the others that were looked at. */
export function compareCosts(list: Eval[], names: (rid: number) => string): void {
  const say = (e: Eval) => `${and(e.deal.get.map((a) => a.label))} from ${names(e.deal.them)} for ${and(e.deal.give.map((a) => a.label))}`;
  for (const e of list) {
    const real = list.filter((x) => x !== e && x.feas.level >= 2), cheap = real.filter((x) => x.sent <= e.sent * 0.65 && x.myPpg >= Math.max(0.6, e.myPpg * 0.7) && x.nextYear >= e.nextYear - 600).sort((a, b) => a.sent - b.sent)[0], more = real.filter((x) => x.sent <= e.sent * 1.04 && x.myPpg >= e.myPpg + 0.9 && x.nextYear >= e.nextYear - 400 && x.qbsLeft >= Math.min(3, e.qbsLeft)).sort((a, b) => b.myPpg - a.myPpg)[0];
    if (cheap && e.myPpg >= 0.8) e.looks.cost = { tone: 'bad', head: 'A cheaper deal does most of it', text: `${say(cheap)} adds ${cheap.myPpg.toFixed(1)} points a game for ${n0(cheap.sent)} in value instead of ${n0(e.sent)}.` };
    else if (more) e.looks.cost = { tone: 'bad', head: 'These pieces could do more', text: `${say(more)} would ${more.myPpg >= 0 ? `add ${more.myPpg.toFixed(1)} points a game` : `cost your lineup ${(-more.myPpg).toFixed(1)} points a game`} instead of ${e.myPpg >= 0 ? e.myPpg.toFixed(1) : `${(-e.myPpg).toFixed(1)}`}, for about the same price.` };
    else e.looks.cost = { tone: 'good', head: 'A good use of these pieces', text: 'Nothing else we looked at gets as much for the same price, or most of it for less.' };
    if (e.looks.cost.tone === 'bad') e.score -= cheap ? 1.2 : 0.9;
  }
}

// ---------- finding deals ----------
export const packs = (L: Lg, target: number, pool: TA[], max: number, most = 3): TA[][] => {
  const P = pool.filter((a) => a.value > target * 0.07 && a.value < target * 1.15).sort((a, b) => b.value - a.value).slice(0, 26), out: { l: TA[]; s: number }[] = [];
  const see = (l: TA[]) => { const v = L.combine(l.map((a) => a.value), target); if (v >= target * 0.93 && v <= target * 1.1) out.push({ l, s: Math.abs(v / target - 1.0) + (l.length - 1) * 0.05 }); };
  for (let i = 0; i < P.length; i++) { see([P[i]]); if (most > 1) for (let j = i + 1; j < P.length; j++) { see([P[i], P[j]]); if (most > 2) for (let k = j + 1; k < P.length; k++) see([P[i], P[j], P[k]]); } }
  out.sort((a, b) => a.s - b.s); const lead = new Map<string, number>(), r: TA[][] = []; for (const x of out) { const k = x.l[0].id; if ((lead.get(k) ?? 0) >= 2) continue; lead.set(k, (lead.get(k) ?? 0) + 1); r.push(x.l); if (r.length >= max) break; } return r;
};
export interface Ask { aim: Aim; /** positions to get better at */ pos?: string[]; /** the player wanted */ want?: string; /** assets to move */ sell?: string[]; keep?: Set<string>; /** offer my starters too */ starters?: boolean; /** what I'd like back when selling */ back?: 'picks' | 'youth' | 'both' | 'any' }
export interface Found { deals: Eval[]; /** nothing beats standing pat, and why */ hold: string | null; looked: number }

function holdText(deals: Eval[]): string {
  const r = deals.filter((e) => e.feas.level > 1).sort((a, b) => b.myPpg - a.myPpg)[0]; if (!r || r.myPpg < 0.1) return 'Nothing realistic would make your lineup better. Standing pat is the move.';
  return r.myPpg < 1 ? `The best realistic deal adds only ${r.myPpg.toFixed(1)} points a game. Standing pat is better than paying for that.` : `The best realistic deal adds ${r.myPpg.toFixed(1)} points a game but costs about ${n0(-r.nextYear)} of next year’s value. That’s a steep price for it.`;
}
/** The league with every not-for-trade asset taken out of what can move (rosters and lineups stay whole). */
export const free = (L: Lg, list: TA[]) => (L.locked?.size ? list.filter((a) => !L.locked!.has(a.id)) : list);
/** The best deals for one team, each judged six ways, with one partner shown once per player. */
export function findDeals(L: Lg, me: number, ask: Ask, names: (rid: number) => string, limit = 90): Found {
  const M = L.teams.get(me)!, keep = new Set<string>([...(ask.keep ?? []), ...(L.locked ?? [])]), raw: Deal[] = [];
  const mineOk = M.list.filter((a) => a.value > 0 && !keep.has(a.id) && a.pos !== 'K' && a.pos !== 'DEF' && (ask.starters || !M.best.ids.has(a.id)));
  if (ask.sell?.length) {
    const S = M.list.filter((a) => ask.sell!.includes(a.id)), target = L.combine(S.map((a) => a.value));
    for (const [rid, T] of L.teams) {
      if (rid === me || !S.length) continue; const ok = (a: TA) => a.value > 0 && a.pos !== 'K' && a.pos !== 'DEF' && (a.kind === 'pick' ? ask.back !== 'youth' : ask.back === 'picks' ? false : ask.back === 'youth' || ask.back === 'both' ? (a.age ?? 99) <= 24 : true);
      const pool = free(L, T.list).filter((a) => ok(a) && !(T.dir.side === 'win' && T.best.ids.has(a.id) && ask.aim === 'build' && (a.ppg ?? 0) > 0 && a.value > target * 0.9));
      for (const get of packs(L, target, pool, 6)) raw.push({ me, them: rid, give: S, get });
      // a better asset for this one and a little more
      const sweet = mineOk.filter((a) => !S.includes(a) && a.value <= target * 0.45).slice(0, 10), ups = pool.filter((a) => a.value > target * 1.12 && a.value < target * 1.5).sort((a, b) => a.value - b.value).slice(0, 3);
      for (const up of ups) { const add = sweet.map((a) => ({ a, v: L.combine([...S, a].map((x) => x.value), up.value) })).filter((x) => x.v >= up.value * 0.94 && x.v <= up.value * 1.08).sort((x, y) => Math.abs(x.v - up.value) - Math.abs(y.v - up.value))[0]; if (add) raw.push({ me, them: rid, give: [...S, add.a], get: [up] }); }
    }
  } else {
    const pos = ask.pos?.length ? ask.pos : M.needs.length ? M.needs.slice(0, 2) : POS, info = infoOf(M.list), bar = (p: string) => { const s = M.best.spots.filter((x) => { const q = info(x.id)?.pos; return q === p || (['RB', 'WR', 'TE'].includes(p) && ['RB', 'WR', 'TE'].includes(q ?? '')); }).sort((a, b) => a.ppg - b.ppg)[0]; return s?.ppg ?? 0; };
    for (const [rid, T] of L.teams) {
      if (rid === me) continue; const targets = ask.want ? free(L, T.list).filter((a) => a.id === ask.want) : free(L, T.list).filter((a) => isP(a) && pos.includes(a.pos ?? '') && a.value > 0 && (ask.aim === 'build' ? (a.age ?? 99) <= 25 && a.value >= 600 : (a.ppg ?? 0) > bar(a.pos!) + 0.4)).sort((a, b) => (ask.aim === 'build' ? b.value - a.value : (b.ppg ?? 0) - (a.ppg ?? 0))).slice(0, 5);
      for (const t of targets) for (const give of packs(L, t.value, mineOk, ask.want ? 14 : 4)) raw.push({ me, them: rid, give, get: [t] });
    }
  }
  // a quick sort before the full look: fewer pieces, closer to even, and pieces the other side needs
  const quick = raw.map((d) => { const T = L.teams.get(d.them)!; return { d, s: (d.give.length + d.get.length) * 0.35 + (d.give.some((a) => a.pos === 'QB') && M.qbs <= 3 ? 1.2 : 0) - (ask.aim === 'build' ? 0 : Math.min(3, (d.get[0].ppg ?? 0) / 8)) - (d.give.some((a) => a.pos && T.needs.includes(a.pos)) ? 0.5 : 0) - (T.dir.side === 'build' && d.give.some((a) => a.kind === 'pick') ? 0.4 : 0) }; }).sort((a, b) => a.s - b.s).slice(0, limit).map((x) => x.d);
  const evs = quick.map((d) => judgeDeal(L, d, ask.aim, names)); compareCosts(evs, names); evs.sort((a, b) => b.score - a.score);
  const seen = new Set<string>(), per = new Map<number, number>(), deals: Eval[] = []; for (const e of evs) { const k = `${e.deal.them}|${ask.sell ? e.deal.get.map((a) => a.id).sort()[0] : e.deal.get[0].id}`; if (seen.has(k) || (per.get(e.deal.them) ?? 0) >= (ask.want ? 5 : 2)) continue; seen.add(k); per.set(e.deal.them, (per.get(e.deal.them) ?? 0) + 1); deals.push(e); if (deals.length >= 8) break; }
  const good = deals.filter((e) => worth(e, ask.aim)), hold = good.length ? null : !deals.length ? 'No fair package turned up with these settings.' : ask.sell ? 'Nothing out there clearly beats keeping him right now.' : ask.aim === 'build' ? 'Nothing out there clearly improves the future at a fair price.' : holdText(deals);
  // holding: the ones someone might really say yes to come first, led by the one the advice talks about
  const real = deals.filter((e) => e.feas.level > 1).sort((x, y) => (ask.sell || ask.aim === 'build' ? y.score - x.score : y.myPpg - x.myPpg)), shown = [...real, ...deals.filter((e) => e.feas.level === 1)].slice(0, 3);
  return { deals: good.length ? [...good, ...deals.filter((e) => !good.includes(e))].slice(0, 6) : shown, hold, looked: raw.length };
}
/** The most next-year value a team chasing a title should give up for each point a game: about a first-round pick for three. */
export const PRICE = 900;
/** Is this deal actually an improvement, for this aim, that the other side might take? */
export const worth = (e: Eval, aim: Aim) => e.feas.level >= 2 && helps(e, aim);
export const helps = (e: Eval, aim: Aim) => e.edge > -0.12 && !(e.qbsLeft < 2 && e.deal.give.some((a) => a.pos === 'QB')) && (aim === 'build' ? e.nextYear >= 150 || e.long >= 250 : aim === 'win' ? e.myPpg >= 1 && e.nextYear >= -PRICE * e.myPpg : (e.myPpg >= 0.8 && e.nextYear >= -1200) || (e.nextYear >= 400 && e.myPpg >= -2.5));

// ---------- three teams ----------
/** A trade through a third team: I send x to b, b sends y to a, and a sends t to me. It doesn't have to be a circle
 *  (4.3): when what b sends isn't quite enough for a, I can add z straight to a as well. */
export interface Trio { a: number; b: number; t: TA; x: TA[]; y: TA[]; /** what I also send straight to a; empty in a plain loop */ z: TA[]; mine: Eval; aSide: Eval; bSide: Eval; score: number }
/** What a team would want back: picks and youth when it's building, otherwise someone who'd start or fills a thin spot. */
export function wants(T: TeamInfo): (a: TA) => boolean {
  if (T.dir.side === 'build') return (a) => (a.kind === 'pick' ? pickOf(a).round <= 2 : (a.age ?? 99) <= 24 && a.value >= 400);
  const info = infoOf(T.list), low = (p: string) => Math.min(...T.best.spots.filter((x) => { const q = info(x.id)?.pos; return q === p || (p !== 'QB' && q !== 'QB' && POS.includes(q ?? '')); }).map((x) => x.ppg), 99);
  return (a) => isP(a) && POS.includes(a.pos ?? '') && (a.ppg ?? 0) > low(a.pos!) + 0.3;
}
/** Three-team trades, and only where they earn it: the owner of the player I want has no realistic deal with me directly,
 *  a third team has what he'd take, and that team wants something I can spare. Both have to come out at "worth asking". */
export function findTrios(L: Lg, me: number, ask: Ask, names: (rid: number) => string, limit = 3): { trios: Trio[]; looked: number } {
  const M = L.teams.get(me)!, keep = new Set<string>([...(ask.keep ?? []), ...(L.locked ?? [])]), out: Trio[] = []; let looked = 0; if (ask.sell?.length) return { trios: [], looked };
  const mineOk = M.list.filter((a) => a.value > 0 && !keep.has(a.id) && a.pos !== 'K' && a.pos !== 'DEF' && (ask.starters || !M.best.ids.has(a.id))), pos = ask.pos?.length ? ask.pos : M.needs.length ? M.needs.slice(0, 2) : POS, good = wants(M), build = ask.aim === 'build';
  const targets = [...L.teams.values()].filter((T) => T.rid !== me).flatMap((T) => free(L, T.list).filter((a) => (ask.want ? a.id === ask.want : isP(a) && pos.includes(a.pos ?? '') && a.value >= 800 && (build ? (a.age ?? 99) <= 25 : good(a) || (M.dir.side === 'build' && (a.ppg ?? 0) > 8)))).map((t) => ({ t, T }))).sort((x, y) => (build ? y.t.value - x.t.value : (y.t.ppg ?? 0) - (x.t.ppg ?? 0))).slice(0, 9);
  for (const { t, T: A } of targets) {
    if (packs(L, t.value, mineOk, 4).some((give) => worth(judgeDeal(L, { me, them: A.rid, give, get: [t] }, ask.aim, names), ask.aim))) continue; // two teams are enough
    for (const B of L.teams.values()) {
      if (B.rid === me || B.rid === A.rid) continue; const toA = wants(A), toB = wants(B), poolY = free(L, B.list).filter((a) => a.value > 0 && a.pos !== 'K' && a.pos !== 'DEF' && toA(a)), poolX = mineOk.filter(toB); if (!poolY.length || !poolX.length) continue;
      for (const y of packs(L, t.value, poolY, 2, 2)) {
        looked++; let aSide = judgeDeal(L, { me: B.rid, them: A.rid, give: y, get: [t] }, 'between', names), z: TA[] = [];
        if (aSide.feas.level < 2) {
          // not a circle: b's pieces alone don't get a yes from a, so I add the smallest piece of my own that a would want
          const add = mineOk.filter((q) => toA(q)).sort((p, q) => p.value - q.value).find((q) => judgeDeal(L, { me: B.rid, them: A.rid, give: [...y, q], get: [t] }, 'between', names).feas.level >= 2);
          if (!add) continue; z = [add]; aSide = judgeDeal(L, { me: B.rid, them: A.rid, give: [...y, add], get: [t] }, 'between', names);
        }
        for (const x of packs(L, L.combine(y.map((q) => q.value)), poolX.filter((q) => !z.includes(q)), 2)) {
          const bSide = judgeDeal(L, { me, them: B.rid, give: x, get: y }, 'between', names); if (bSide.feas.level < 2) continue;
          const mine = judgeDeal(L, { me, them: A.rid, give: [...x, ...z], get: [t] }, ask.aim, names); if (!helps(mine, ask.aim)) continue;
          out.push({ a: A.rid, b: B.rid, t, x, y, z, mine, aSide, bSide, score: (build ? mine.nextYear / 450 + mine.long / 500 : mine.myPpg + mine.myShort * 0.45 + mine.nextYear / 2200 + mine.long / 1400) + (aSide.feas.level + bSide.feas.level) * 0.4 - (x.length + y.length - 2) * 0.3 - z.length * 0.5 }); // a plain loop is simpler, so it is preferred when both work
        }
      }
    }
  }
  const seen = new Set<string>(), trios = out.sort((p, q) => q.score - p.score).filter((r) => !seen.has(r.t.id) && !!seen.add(r.t.id)).slice(0, limit); return { trios, looked };
}
/** The league after a three-team trade. */
export const playTrio = (L: Lg, r: Trio, me: number): Lg => play(play(L, { me, them: r.b, give: r.x, get: r.y }), { me, them: r.a, give: [...r.y, ...(r.z ?? [])], get: [r.t] });

// ---------- what each asset is, and what to do with it ----------
export type Kind = 'cornerstone' | 'key' | 'block' | 'future' | 'premium' | 'high' | 'fading' | 'recover' | 'prospect' | 'sweet' | 'depth' | 'cut' | 'starter' | 'pick1' | 'pick2' | 'pick3';
export const KIND: Record<Kind, { label: string; tone: Tone }> = {
  cornerstone: { label: 'Untouchable cornerstone', tone: 'good' }, key: { label: 'Key starter', tone: 'good' }, block: { label: 'Long-term building block', tone: 'good' }, future: { label: 'Potential cornerstone', tone: 'good' }, premium: { label: 'Premium trade asset', tone: 'ok' }, high: { label: 'Sell high', tone: 'ok' }, fading: { label: 'Losing value', tone: 'bad' }, recover: { label: 'Hold for a rebound', tone: 'ok' },
  prospect: { label: 'Developmental prospect', tone: 'ok' }, sweet: { label: 'Trade sweetener', tone: 'ok' }, depth: { label: 'Expendable depth', tone: 'ok' }, cut: { label: 'Potential cut', tone: 'bad' }, starter: { label: 'Useful starter', tone: 'ok' }, pick1: { label: 'Premium pick', tone: 'good' }, pick2: { label: 'Useful pick', tone: 'ok' }, pick3: { label: 'Sweetener pick', tone: 'ok' },
};
export type Do = 'keep' | 'sell' | 'package' | 'wait' | 'use' | 'cut';
export const DO: Record<Do, string> = { keep: 'Keep', sell: 'Sell', package: 'Package', wait: 'Wait', use: 'Spend it', cut: 'Cut' };
export interface Advice { a: TA; kind: Kind; why: string; act: Do; how: string; starts: boolean }

/** What an asset is to a team with this aim, in one word and one reason, and what to do with it. */
export function advise(L: Lg, rid: number, a: TA, aim: Aim, years: number): Advice {
  const T = L.teams.get(rid)!, starts = T.best.ids.has(a.id), y = later(a, L), drop = a.value ? y.mean / a.value - 1 : 0, age = a.age ?? 26, up = a.trend ?? 0, wait = !L.open;
  const done = (kind: Kind, why: string, act: Do, how: string): Advice => ({ a, kind, why, act, how, starts });
  if (a.kind === 'pick') {
    const p = pickOf(a), when = p.season - L.season;
    if (p.round === 1) return done('pick1', `A ${p.season} first${when >= 2 ? ', which gains as the draft gets closer' : ''}.`, aim === 'win' ? 'use' : 'keep', aim === 'win' ? 'This is what buys a starter from a rebuilding team.' : when >= 2 ? 'Average first-round prices have climbed every year the draft gets closer.' : 'The base of the plan.');
    return p.round === 2 ? done('pick2', `A ${p.season} second.`, aim === 'win' ? 'use' : 'keep', aim === 'win' ? 'Enough to get a veteran who fills a hole.' : 'Pair two to move up.') : done('pick3', `A ${p.season} round ${p.round} pick.`, 'package', 'Closes a gap in a bigger deal.');
  }
  if (a.pos === 'K' || a.pos === 'DEF') return done('depth', 'No trade value.', 'keep', 'Replace from waivers as needed.');
  const hist = agingLine(a.pos ?? '', ahead(L.aging, a.pos, a.age)), older = age >= (a.pos === 'RB' ? 25 : a.pos === 'QB' ? 32 : a.pos === 'TE' ? 28 : 27), sale = wait ? 'Trades reopen after the Championship; that’s the time.' : 'Trades are open now.';
  if (a.value >= 5500 && age <= (a.pos === 'QB' ? 30 : a.pos === 'RB' ? 24 : 26)) return done('cornerstone', `${age} years old and one of the most valuable players in the league.`, 'keep', aim === 'build' ? 'Only for an offer that’s hard to believe.' : 'Build around him.');
  if (a.hurt && age <= 27 && a.value >= 500) return done('recover', 'Hurt right now, so the price is down.', 'wait', 'Selling an injured player means selling at a discount.');
  if ((a.vsYear ?? 0) <= -0.28 && age <= 25 && a.value >= 500) return done('recover', `Worth ${Math.round(-(a.vsYear ?? 0) * 100)}% less than his average over the last year, and still young.`, 'wait', 'A few good weeks change the price more than any trade does.');
  if (a.value >= 2600 && age <= (a.pos === 'QB' ? 28 : a.pos === 'RB' ? 23 : 25)) return done('block', `${age} and already valuable.`, 'keep', aim === 'win' && !starts ? 'Not starting for you, so he’s the piece a rebuilding team would want.' : 'The kind of player a next contender is built from.');
  if (aim === 'win' && starts && a.value >= 1500) return done('key', `${rate(a.ppg ?? 0)} points a game in your best lineup.${older && hist && drop <= -0.18 ? ` ${hist}` : ''}`, 'keep', older ? 'Worth more to you as a starter than to anyone as a trade chip.' : 'Hard to replace.');
  if (up >= 0.22 && (older || (aim === 'build' && age >= (a.pos === 'QB' ? 27 : a.pos === 'RB' ? 24 : 26))) && a.value >= 800) return done('high', `Up ${Math.round(up * 100)}% in three months.${hist ? ` ${hist}` : ''}`, aim === 'win' && starts ? 'keep' : 'sell', aim === 'win' && starts ? 'He’s helping you win now.' : `The price has rarely been better. ${sale}`);
  if (older && drop <= -0.18 && a.value >= 500) return done('fading', hist ?? 'Older players lose value fast.', aim === 'win' && starts ? 'keep' : years >= 1 && aim !== 'win' ? 'sell' : 'package', aim === 'win' && starts ? 'Worth more to you as a starter than to anyone as a trade chip.' : `Every month he stays costs value. Contenders pay most for him. ${sale}`);
  if (a.value >= 2600) return done('premium', 'Big enough to be the center of a deal.', aim === 'build' ? 'sell' : 'keep', aim === 'build' ? `One for a first and a young player is the classic rebuild trade. ${sale}` : starts ? 'Hard to replace in the lineup.' : 'Turn him into a starter where you’re thin.');
  if (age <= (a.pos === 'RB' ? 23 : 24) && a.value >= 1000) return done('future', `Only ${age}${up >= 0.22 ? ` and up ${Math.round(up * 100)}% in three months` : ', with room to grow'}.`, 'keep', 'Players this young have the widest range of outcomes, up and down.');
  if (age <= 24 && a.value >= 200) return done('prospect', `${age} years old and unproven.`, 'keep', 'Cheap to hold and the upside is real.');
  if (starts) return done('starter', `In your best lineup at ${rate(a.ppg ?? 0)} points a game.`, aim === 'build' ? 'sell' : 'keep', aim === 'build' ? `More useful to a contender than to you. ${sale}` : 'Replacing his points would cost more than he’d bring.');
  if (a.value >= 650) return done('sweet', 'Not in your lineup, but others would want him.', 'package', 'Two of these for one better player saves a roster spot too.');
  if (a.value >= 180) return done('depth', 'Bench depth with a little value.', 'package', 'The piece that closes a small gap.');
  return done('cut', 'Little value and not in your lineup.', 'cut', 'First to go when you need a spot.');
}

/** Who should want an asset, best first, with the reasons. */
export interface Partner { rid: number; score: number; why: string[]; not: string[]; firsts: number; kids: number }
export function partnersFor(L: Lg, me: number, a: TA | null): Partner[] {
  return [...L.teams.values()].filter((t) => t.rid !== me).map((T): Partner => {
    const why: string[] = [], not: string[] = [], firsts = T.list.filter((x) => x.kind === 'pick' && pickOf(x).round === 1).length, kids = T.list.filter((x) => x.kind === 'player' && (x.age ?? 99) <= 24 && x.value >= 1000).length, h = L.tend.get(T.rid); let s = 0;
    if (a?.kind === 'player') {
      const r = T.posRank[a.pos ?? ''] ?? 5, gain = bestWith(T, a, L.slots) - T.best.total, vet = (a.age ?? 0) >= 26;
      if (gain >= 0.6) { s += Math.min(3, gain * 0.7); why.push(`He’d add ${gain.toFixed(1)} points a game to their lineup.`); } else not.push('He wouldn’t start for them.');
      const out = T.list.find((x) => x.pos === a.pos && x.hurt && T.best.ids.has(x.id)); if (out) { s += 0.7; why.push(`Their ${out.label} is hurt right now.`); }
      if (r > L.n / 2) { s += 0.9; why.push(`They rank ${ordinal(r)} of ${L.n} at ${WORD[a.pos ?? ''] ?? a.pos}.`); }
      if (vet) { if (T.dir.side === 'win') { s += 1.4; why.push(T.dir.key === 'aging' ? 'Their core is getting old, so this window matters more to them.' : `${T.dir.label}, so a proven player is worth more to them.`); } else if (T.dir.side === 'build') { s -= 1.6; not.push('They’re building, and he doesn’t fit that.'); } } else if (T.dir.side === 'build') { s += 0.8; why.push('Young enough to fit what they’re building.'); }
    } else if (a) { if (T.dir.side === 'build') { s += 1.8; why.push('They’re building, and picks are what they want.'); } const v = T.list.filter((x) => x.kind === 'player' && (x.age ?? 0) >= 27 && x.value >= 1200).length; if (v) { s += Math.min(1.2, v * 0.4); why.push(`They have ${v} veteran${v === 1 ? '' : 's'} worth asking about.`); } }
    if (firsts >= 3) { s += 0.6; why.push(`They own ${firsts} future firsts.`); } else if (!firsts) { s -= 0.5; not.push('They have no first-round picks to send.'); }
    if (h?.with.get(me)) { s += Math.min(0.8, 0.25 * h.with.get(me)!); why.push(`You’ve made ${h.with.get(me)} trade${h.with.get(me) === 1 ? '' : 's'} together.`); }
    if (h && h.seasons && h.trades / h.seasons >= 4) { s += 0.4; why.push(`They trade often: ${(h.trades / h.seasons).toFixed(0)} a season.`); } else if (h && h.seasons && h.trades / h.seasons < 1.5) { s -= 0.6; not.push('They rarely trade.'); }
    return { rid: T.rid, score: s, why, not, firsts, kids };
  }).sort((a, b) => b.score - a.score);
}

// ---------- the plan ----------
export type Strategy = 'now' | 'retool' | 'one' | 'two' | 'sell' | 'custom';
export const STRATEGY: Record<Strategy, { label: string; what: string; aim: Aim; years: number }> = {
  now: { label: 'Win now', what: 'Spend picks and youth on starters while the window is open.', aim: 'win', years: 0 },
  retool: { label: 'Quick retool', what: 'Stay competitive while swapping aging players for younger ones.', aim: 'between', years: 1 },
  one: { label: 'One-year rebuild', what: 'Give up some points now to compete next season.', aim: 'build', years: 1 },
  two: { label: 'Two- to three-year rebuild', what: 'Young players and first-round picks above everything else.', aim: 'build', years: 2 },
  sell: { label: 'Full sell-off', what: 'See the most a complete teardown could bring back.', aim: 'build', years: 2 },
  custom: { label: 'My own plan', what: 'Pick the season, the positions and who stays.', aim: 'between', years: 1 },
};
/** The strategy that fits where a team is. */
export const strategyFor = (d: Direction): Strategy => (d.side === 'win' ? (d.key === 'aging' ? 'retool' : 'now') : d.key === 'reset' ? 'two' : d.side === 'build' ? 'two' : d.key === 'emerging' ? 'one' : 'retool');

export interface Snapshot { /** rank now, next season and the one after */ path: [number, number, number]; ppg: number; short: number; rk: Ranks; dir: Direction; core: number | null; age: number | null; firsts: number; value: number; pickValue: number; /** total value in one or two years: cautious, expected, optimistic */ ahead: [number, number, number] }
export function snapshot(L: Lg, rid: number, years: 1 | 2 = 1): Snapshot {
  const T = L.teams.get(rid)!, w = T.list.filter((a) => isP(a) && a.age != null && a.value > 0), tv = sum(w.map((a) => a.value)), x = T.list.filter((a) => a.value > 0).map((a) => later(a, L, years)), mid = sum(x.map((y) => y.mean));
  // players don't all boom or bust together: the ranges combine like independent surprises
  const sd = Math.sqrt(sum(x.map((y) => ((y.high - y.low) / 1.35) ** 2)));
  return { path: windows(L).get(rid)!, ppg: T.best.total, short: T.short, rk: T.rk, dir: T.dir, core: T.core, age: tv ? sum(w.map((a) => a.age! * a.value)) / tv : null, firsts: T.list.filter((a) => a.kind === 'pick' && pickOf(a).round === 1).length, value: T.value, pickValue: T.pickValue, ahead: [mid - sd, mid, mid + sd] };
}

/** Where every team would rank by its best 12 assets now, next season and the season after, once players age the way
 *  players their age usually have and the picks due by then are rookies. */
export function windows(L: Lg): Map<number, [number, number, number]> {
  const at = (T: TeamInfo, y: 1 | 2) => topSum(T.list.filter((a) => a.pos !== 'K' && a.pos !== 'DEF' && (isP(a) || pickOf(a).season - L.season <= y)).map((a) => later(a, L, y).mean), 12), raw = [...L.teams.values()].map((T) => ({ rid: T.rid, now: T.rk.win, y1: at(T, 1), y2: at(T, 2) }));
  return new Map(raw.map((r) => [r.rid, [r.now, 1 + raw.filter((x) => x.y1 > r.y1).length, 1 + raw.filter((x) => x.y2 > r.y2).length]]));
}
/** A team's window in words: the seasons it projects in the top four. */
export function windowText(w: [number, number, number], season: number): string {
  const y = [season, season + 1, season + 2].filter((_, i) => w[i] <= 4); if (y.length === 3) return `Open now and through ${season + 2}, at least`; if (!y.length) return 'Not open yet: outside the top four now and for the next two seasons';
  return y.length === 2 && y[1] - y[0] === 2 ? `Open in ${y[0]} and again in ${y[1]}` : y[0] === season ? (y.length === 1 ? `Open now and closing: top four in ${season} only` : `Open now through ${y[1]}`) : y.length === 1 ? `Opens in ${y[0]}` : `Opens in ${y[0]}`;
}
/** What a normal year costs a roster: the share of its players' value that age usually takes. */
export const agingCost = (L: Lg, T: TeamInfo) => { const l = T.list.filter((a) => isP(a) && a.value > 0), v = sum(l.map((a) => a.value)); return v ? 1 - sum(l.map((a) => later(a, L).mean)) / v : 0; };

/** The one small piece that would even up a deal, or the thing the other side is most likely to ask for. */
export function counterOffer(L: Lg, e: Eval): string | null {
  const used = new Set([...e.deal.give, ...e.deal.get].map((a) => a.id)), gap = e.got - e.sent, A = L.teams.get(e.deal.me)!, B = L.teams.get(e.deal.them)!, big = Math.max(e.got, e.sent);
  if (Math.abs(gap) < big * 0.03) return null; const from = gap > 0 ? A : B, build = gap > 0 ? B.dir.side === 'build' : A.dir.side === 'build', want = Math.abs(gap);
  const l = from.list.filter((a) => !used.has(a.id) && a.pos !== 'K' && a.pos !== 'DEF' && a.value >= want * 0.6 && a.value <= want * 1.9 && !from.best.ids.has(a.id)).sort((x, y) => Number(build && y.kind === 'pick') - Number(build && x.kind === 'pick') || Math.abs(x.value - want * 1.15) - Math.abs(y.value - want * 1.15))[0]; if (!l) return null;
  return gap > 0 ? `Expect a counter: adding ${l.label} would even it up.` : `You could ask for ${l.label} back to even it up.`;
}

/** The best next moves for a plan: what to sell when building, who to get when winning now, and both in between. */
export function nextMoves(L: Lg, me: number, o: { aim: Aim; years: number; keep: Set<string>; pos?: string[]; back?: Ask['back'] }, names: (rid: number) => string, n = 3): Found {
  const T = L.teams.get(me)!, out: Eval[] = []; let looked = 0, hold: string | null = null;
  if (o.aim !== 'win') {
    const l = T.list.filter((a) => !o.keep.has(a.id) && a.kind === 'player' && a.pos !== 'K' && a.pos !== 'DEF' && a.value >= 400).map((a) => advise(L, me, a, o.aim, o.years)).filter((x) => x.act === 'sell').sort((a, b) => b.a.value - a.a.value).slice(0, 5);
    for (const x of l) { const f = findDeals(L, me, { aim: o.aim, sell: [x.a.id], back: o.back ?? (o.aim === 'build' ? 'both' : 'any'), keep: o.keep }, names, 45); looked += f.looked; if (!f.hold) out.push(...f.deals.filter((e) => worth(e, o.aim)).slice(0, 2)); else hold ??= f.hold; }
  }
  if (o.aim !== 'build' || o.pos?.length) { const f = findDeals(L, me, { aim: o.aim, pos: o.pos, keep: o.keep, starters: o.aim === 'build' }, names); looked += f.looked; if (!f.hold) out.push(...f.deals.filter((e) => worth(e, o.aim)).slice(0, 4)); else hold ??= f.hold; }
  const seen = new Set<string>(), deals = out.sort((a, b) => b.score - a.score).filter((e) => { const k = [...e.deal.give, ...e.deal.get].map((a) => a.id).sort(); const lead = [...e.deal.give].sort((a, b) => b.value - a.value)[0].id; if (seen.has(k.join()) || seen.has(lead)) return false; seen.add(k.join()); seen.add(lead); return true; }).slice(0, n);
  return { deals, hold: deals.length ? null : hold ?? 'Nothing out there clearly helps this plan right now.', looked };
}

export interface Step { them: number; give: string[]; get: string[] }
/** Plays a list of trades in order. A step whose pieces have already moved, or that no longer exist, is skipped and named. */
export function runPlan(L: Lg, me: number, steps: Step[]): { L: Lg; done: { step: Step; deal: Deal }[]; bad: number[] } {
  let cur = L; const done: { step: Step; deal: Deal }[] = [], bad: number[] = [];
  steps.forEach((s, i) => { const A = cur.teams.get(me), B = cur.teams.get(s.them), give = s.give.map((id) => A?.list.find((a) => a.id === id)), get = s.get.map((id) => B?.list.find((a) => a.id === id)); if (!A || !B || !give.length || !get.length || give.some((x) => !x) || get.some((x) => !x)) { bad.push(i); return; } const deal: Deal = { me, them: s.them, give: give as TA[], get: get as TA[] }; done.push({ step: s, deal }); cur = play(cur, deal); });
  return { L: cur, done, bad };
}
export const stepOf = (d: Deal): Step => ({ them: d.them, give: d.give.map((a) => a.id), get: d.get.map((a) => a.id) });
/** Plans travel in the address: them~give,give~get,get with trades split by "_"; players by id, picks as 2027.1.7. */
const short = (id: string) => (id.startsWith('pick:') ? id.slice(5).replace(/:/g, '.') : id.slice(7)), long = (x: string) => (x.split('.').length === 3 ? `pick:${x.replace(/\./g, ':')}` : `player:${x}`);
export const encodePlan = (l: Step[]) => l.map((s) => [s.them, s.give.map(short).join(','), s.get.map(short).join(',')].join('~')).join('_');
export function decodePlan(x: string | null | undefined): Step[] { return (x ?? '').split('_').map((p) => p.split('~')).filter((p) => p.length === 3 && Number(p[0]) > 0 && p[1] && p[2]).map(([t, g, r]) => ({ them: Number(t), give: g.split(',').filter(Boolean).map(long), get: r.split(',').filter(Boolean).map(long) })); }

/** Veterans on teams that aren't chasing this season: what each adds to a lineup, for how much. */
export interface Bargain { a: TA; rid: number; adds: number; /** the most a fair deal should cost */ most: number }
export function bargains(L: Lg, me: number, n = 6): Bargain[] {
  const T = L.teams.get(me)!, base = T.best.total; return [...L.teams.values()].filter((t) => t.rid !== me && t.dir.side !== 'win').flatMap((t) => t.list.filter((a) => isP(a) && (a.age ?? 0) >= 26 && a.value > 100 && a.value <= 5500 && a.pos !== 'K' && a.pos !== 'DEF' && (a.ppg ?? 0) >= 9).map((a) => { return { a, rid: t.rid, adds: bestWith(T, a, L.slots) - base, most: a.value * 1.12 }; })).filter((x) => x.adds >= 0.8).sort((x, y) => y.adds / (y.a.value + 700) - x.adds / (x.a.value + 700)).slice(0, n);
}

/** Three teams, each with a reason: my player goes to a contender, one of theirs goes to a third team, and that team's picks
 *  or youth come to me. Only looked for when asked, and only shown when both others clear the same bar as a normal deal. */
export interface Three { sell: TA; c: number; x: TA; r: number; back: TA[]; mine: Eval; cSide: Eval; rSide: Eval }
export function threeWay(L: Lg, me: number, id: string, aim: Aim, names: (rid: number) => string, beat = -Infinity, n = 2): Three[] {
  const S = L.teams.get(me)!.list.find((a) => a.id === id); if (!S) return []; const out: Three[] = [], twoOk = new Set<number>();
  const buyers = partnersFor(L, me, S).filter((p) => p.why.length).slice(0, 4);
  for (const c of buyers) for (const x of L.teams.get(c.rid)!.list.filter((a) => a.value >= S.value * 0.9 && a.value <= S.value * 1.12 && a.pos !== 'K' && a.pos !== 'DEF')) {
    const cSide = judgeDeal(L, { me, them: c.rid, give: [S], get: [x] }, aim, names); if (cSide.feas.level < 2 || !cSide.feas.why.length) continue;
    for (const R of L.teams.values()) { if (R.rid === me || R.rid === c.rid) continue; const pool = R.list.filter((a) => a.pos !== 'K' && a.pos !== 'DEF' && a.value > 0 && (a.kind === 'pick' || (a.age ?? 99) <= 24) && !(R.best.ids.has(a.id) && R.dir.side === 'win'));
      for (const back of packs(L, x.value, pool, 2)) { const rSide = judgeDeal(L, { me: c.rid, them: R.rid, give: [x], get: back }, aim, names); if (rSide.feas.level < 2 || !rSide.feas.why.length) continue; const mine = judgeDeal(L, { me, them: R.rid, give: [S], get: back }, aim, names); if (!(aim === 'build' ? mine.nextYear >= 150 : mine.myPpg >= 0.8 || mine.nextYear >= 400) || mine.edge < -0.1 || mine.score < beat) continue; out.push({ sell: S, c: c.rid, x, r: R.rid, back, mine, cSide, rSide }); }
    }
  }
  const val = (t: Three) => t.mine.score + t.cSide.feas.level + t.rSide.feas.level; return out.sort((a, b) => val(b) - val(a)).filter((t) => { if (twoOk.has(t.r * 100 + t.c)) return false; twoOk.add(t.r * 100 + t.c); return true; }).slice(0, n);
}
/** A team's best lineup, in points a game, with one more player on it. */
export const bestWith = (T: TeamInfo, a: TA, slots: string[]) => { const l = T.list.concat(a); return bestLineup(l.filter(isP).map((x) => x.id), infoOf(l), slots).total; };

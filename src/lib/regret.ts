// The one that got away: players each manager passed up, cut, or traded, and what that turned out to cost. Built on the same
// decisions as the Perfect GM (lib/gm), so the two can never disagree.
//
// The regret score (0–100) is about how much it hurt, not whose fault it was:
//   Value lost        up to 35   his average market value since, less what the manager got or kept instead
//   Points lost       up to 30   points over a replacement he's scored since, less the return's
//   Damage done       up to 25   losses with him in the other lineup, playoff exits he was part of, titles he won elsewhere
//   Could be seen     up to 10   what the market already thought of him that day
// Whether it was a bad decision is said separately, using only what was known then (lib/decide's three classes).
import type { DraftCall, Exit, GmIn, GmTools, TradeSide, Verdict } from './gm';
import { isPick, type MoveEvent } from './moves';
import { gameHref } from './games';

export type RegretType = 'draft' | 'trade' | 'cut' | 'keeper' | 'expansion' | 'wire';
export const REGRET_TYPE: Record<RegretType, string> = { draft: 'Passed over in the draft', trade: 'Traded away', cut: 'Cut', keeper: 'Cut before a draft', expansion: 'Lost in the supplemental draft', wire: 'Left on waivers' };
export interface Regret {
  id: string; type: RegretType; m: string; season: string; leg: number; ts: number; pid: string; /** the draft pick, for a pass */ label?: string;
  then: number; since: number; peak: number; peakTs: number; now: number; /** started points for this manager before, and in other GLDL lineups after */ before: number; after: number; /** points over a replacement since, in every NFL game */ par: number;
  /** weeks until his value took off (null if it never did) */ weeks: number | null; /** what the manager took or got instead */ instead: { assets: string[]; since: number; par: number }; hurt?: true;
  /** who gained: started points for each later manager, most first */ to: { m: string; pts: number }[]; titles: { season: string; m: string }[];
  vs: { n: number; l: number; pts: number; outs: number; best: { /** the game's page */ to: string; season: string; week: number; pts: number } | null };
  score: number; parts: [number, number, number, number]; call: Verdict; why: string;
}
const r0 = Math.round, r1 = (x: number) => Math.round(x * 10) / 10;

export function regrets(G: GmIn, T: GmTools, d: { drafts: DraftCall[]; trades: TradeSide[]; exits: Exit[] }): Regret[] {
  const out: Regret[] = [], DAY = 864e5;
  const make = (x: { id: string; type: RegretType; m: string; season: string; leg: number; ts: number; pid: string; label?: string; then: number; hurt?: true; instead: Regret['instead']; call: Verdict; why: string; /** share of the return that was for him */ part?: number }) => {
    const back = G.events.find((e) => e.ts > x.ts && e.legs.some((l) => l.asset === `player:${x.pid}` && l.to != null && T.mgr(e.season, l.to) === x.m)), end = back?.ts ?? G.now, since = r0(G.book.mean(x.pid, x.ts, end)), pk = G.book.peak(x.pid, x.ts, end), par = T.par(x.pid, x.ts, end), k = x.part ?? 1;
    // where he played next, and what he did to the manager who let him go
    const to = new Map<string, number>(), titles = new Map<string, string>(), vs: Regret['vs'] = { n: 0, l: 0, pts: 0, outs: 0, best: null }; let after = 0;
    for (const w of G.wr) {
      const t = G.week(w.season, w.week); if (!t || t.from < x.ts || t.from > end || !w.starters.includes(x.pid)) continue; const m = T.mgr(w.season, w.roster), p = w.pp[x.pid] ?? 0; if (m === x.m) continue; after += p; to.set(m, (to.get(m) ?? 0) + p);
      const g = G.games.find((y) => y.season === w.season && y.final && y.weeks.includes(w.week) && (y.a.rosterId === w.roster || y.b.rosterId === w.roster)); if (!g) continue;
      const his = g.a.rosterId === w.roster ? g.a : g.b, opp = his === g.a ? g.b : g.a, won = his.points > opp.points;
      if (won && g.type === 'playoff' && /championship/i.test(g.label ?? '')) titles.set(w.season, m);
      if (opp.people.join('+') === x.m && g.type !== 'consolation') { vs.n++; vs.pts += p; if (won) { vs.l++; if (g.type === 'playoff') vs.outs++; } if (!vs.best || p > vs.best.pts) vs.best = { to: gameHref(g), season: g.season, week: w.week, pts: r1(p) }; }
    }
    const lost = Math.max(0, since - x.instead.since * k), pts = Math.max(0, par - x.instead.par * k), hurt = vs.l * 3 + vs.outs * 8 + titles.size * 7;
    const parts: Regret['parts'] = [r0(35 * Math.min(1, lost / 4500)), r0(30 * Math.min(1, pts / 350)), r0(Math.min(25, hurt)), r0(10 * Math.min(1, x.then / 4000))], score = parts.reduce((a, b) => a + b, 0);
    // only real losses: he has to have been worth something, or hurt them
    if (score < 14 || (since < 700 && par < 60 && !vs.outs && !titles.size) || (lost < 300 && pts < 50 && !vs.outs)) return;
    const hit = G.book.reached(x.pid, x.ts, Math.max(2500, x.then + 1500));
    out.push({ id: x.id, type: x.type, m: x.m, season: x.season, leg: x.leg, ts: x.ts, pid: x.pid, ...(x.label ? { label: x.label } : {}), then: x.then, since, peak: pk.v, peakTs: pk.ts, now: G.book.at(x.pid, G.now), before: T.startedBy(x.pid, 0, x.ts, (w) => T.mgr(w.season, w.roster) === x.m), after: r1(after), par, weeks: hit && hit <= end ? Math.max(1, r0((hit - x.ts) / (7 * DAY))) : null, instead: { ...x.instead, since: r0(x.instead.since), par: r1(x.instead.par) }, ...(x.hurt ? { hurt: true as const } : {}), to: [...to].map(([m, p]) => ({ m, pts: r1(p) })).sort((a, b) => b.pts - a.pts), titles: [...titles].map(([season, m]) => ({ season, m })), vs: { ...vs, pts: r1(vs.pts) }, score, parts, call: x.call, why: x.why });
  };
  // trades: each player given up, against his share of the return
  for (const t of d.trades) {
    const all = t.gave.reduce((s, a) => s + T.thenOf(a, t.ts), 0) || 1, par = t.got.reduce((s, a) => { const pid = isPick(a) ? T.drafted.get(a)?.pid : a.slice(7); return pid ? s + T.par(pid, isPick(a) ? T.drafted.get(a)!.ts : t.ts, G.now) : s; }, 0);
    for (const a of t.gave) if (!isPick(a)) { const pid = a.slice(7), then = r0(G.book.at(pid, t.ts)), part = Math.max(0.1, then / all); make({ id: `${t.id}|${pid}`, type: 'trade', m: t.m, season: t.season, leg: t.leg, ts: t.ts, pid, then, instead: { assets: t.got, since: t.since[0], par }, part, call: t.call === 'good' ? 'fair' : t.call, why: t.why }); }
  }
  // cuts, and players the new teams took
  for (const e of d.exits) if (e.kind !== 'trade') make({ id: `${e.id}|${e.pid}`, type: e.kind === 'expansion' ? 'expansion' : e.kind === 'keeper' || e.kind === 'forced' ? 'keeper' : 'cut', m: e.m, season: e.season, leg: e.leg, ts: e.ts, pid: e.pid, then: e.then, ...(e.hurt ? { hurt: true as const } : {}), instead: { assets: e.kept ? [`player:${e.kept.pid}`] : [], since: e.kept?.since ?? 0, par: e.kept ? T.par(e.kept.pid, e.ts, G.now) : 0 }, call: e.call, why: e.why });
  // draft passes: the player taken within the next ten picks who turned out best, once per player and manager
  const passed = new Map<string, { x: DraftCall; y: { pid: string; label: string; then: number; since: number } }>();
  for (const x of d.drafts) {
    if (x.supp) continue; const D = d.drafts.filter((y) => y.season === x.season), i = D.indexOf(x), near = D.slice(i + 1, i + 11).filter((y) => y.m !== x.m).sort((a, b) => b.since - a.since)[0]; if (!near || near.since - x.since < 1000) continue;
    // someone he ended up with anyway isn't one that got away
    if (D.some((y) => y.m === x.m && y.pid === near.pid)) continue; const k = `${x.season}|${x.m}|${near.pid}`, old = passed.get(k); if (!old || x.since < old.x.since) passed.set(k, { x, y: near });
  }
  for (const { x, y } of passed.values()) { const e = G.events.find((z) => z.id === x.id)!, gap = y.then - x.then, call: Verdict = gap >= 1500 && gap >= x.then * 0.35 ? 'mistake' : gap >= 800 && gap >= x.then * 0.15 ? 'questionable' : 'hindsight'; make({ id: `${x.id}|${y.pid}`, type: 'draft', m: x.m, season: x.season, leg: 0, ts: e.ts, pid: y.pid, label: `${x.label}`, then: y.then, instead: { assets: [`player:${x.pid}`], since: x.since, par: T.par(x.pid, e.ts, G.now) }, call, why: call === 'hindsight' ? (gap > 0 ? 'The market had them about even that day.' : 'The market liked the player he took more that day.') : `The market had him higher that day, ${y.then.toLocaleString('en-US')} to ${x.then.toLocaleString('en-US')}.` }); }
  // the wire: someone else picked him up, and this manager had added a different player in the week before while he sat there
  const adds = G.events.filter((e) => (e.kind === 'waiver' || e.kind === 'free_agent') && e.leg >= 1).flatMap((e) => e.legs.filter((l) => l.to != null && l.from == null && !isPick(l.asset)).map((l) => ({ e, pid: l.asset.slice(7), rid: l.to! })));
  const seen = new Set<string>();
  for (const a of adds) {
    if (G.book.mean(a.pid, a.e.ts, G.now) < 1500 && T.par(a.pid, a.e.ts, a.e.ts + 370 * DAY) < 130) continue; const who = T.mgr(a.e.season, a.rid);
    for (const b of adds) {
      const m = T.mgr(b.e.season, b.rid); if (b.e.ts >= a.e.ts || a.e.ts - b.e.ts > 8 * DAY || m === who || !m || b.pid === a.pid || G.ledger.holder(`player:${a.pid}`, b.e.ts) != null) continue;
      const last = adds.filter((c) => c.e.ts < a.e.ts && c.e.ts > a.e.ts - 8 * DAY && T.mgr(c.e.season, c.rid) === m).pop()!; if (last !== b || !['QB', 'RB', 'WR', 'TE'].includes(T.pos(b.pid)) || seen.has(`${m}|${a.pid}`)) continue; seen.add(`${m}|${a.pid}`);
      const then = r0(G.book.at(a.pid, b.e.ts)), mine = r0(G.book.at(b.pid, b.e.ts)), wk = G.proj.get(b.e.season)?.p, w = Math.max(1, b.e.leg), pa = wk?.[a.pid]?.[w - 1] ?? 0, pb = wk?.[b.pid]?.[w - 1] ?? 0, clear = then - mine >= 700 || pa - pb >= 5;
      make({ id: `${b.e.id}|${a.pid}`, type: 'wire', m, season: b.e.season, leg: b.e.leg, ts: b.e.ts, pid: a.pid, then, instead: { assets: [`player:${b.pid}`], since: G.book.mean(b.pid, b.e.ts, G.now), par: T.par(b.pid, b.e.ts, G.now) }, call: clear ? 'questionable' : 'hindsight', why: clear ? 'He looked like the better pickup that week, on the market or in the projections.' : 'Nothing that week said he was about to take off.' });
    }
  }
  return out.sort((a, b) => b.score - a.score || b.since - a.since);
}

export interface League { draft?: string; trade?: string; wire?: string; keeper?: string; fast?: string; dear?: string; /** the player who has hurt his old managers most */ hurt?: { pid: string; l: number; outs: number; pts: number; by: string[] }; /** started points each manager got from players others let go */ gain: { m: string; pts: number; n: number }[] }
/** The league's biggest regrets, by kind (ids into the list). */
export function regretLeague(list: Regret[], events: MoveEvent[], T: GmTools): League {
  void events; void T; const top = (f: (x: Regret) => boolean, by: (x: Regret) => number = (x) => x.score) => [...list].filter(f).sort((a, b) => by(b) - by(a))[0]?.id;
  const hurt = new Map<string, { pid: string; l: number; outs: number; pts: number; by: string[] }>(), gain = new Map<string, { m: string; pts: number; n: number }>();
  const own = list.filter((x) => x.type !== 'draft' && x.type !== 'wire');
  for (const x of own) { const h = hurt.get(x.pid) ?? { pid: x.pid, l: 0, outs: 0, pts: 0, by: [] }; if (!h.by.includes(x.m)) { h.l += x.vs.l; h.outs += x.vs.outs; h.pts = r1(h.pts + x.vs.pts); h.by.push(x.m); } hurt.set(x.pid, h); for (const t of x.to) { const g = gain.get(t.m) ?? { m: t.m, pts: 0, n: 0 }; g.pts = r1(g.pts + t.pts); g.n++; gain.set(t.m, g); } }
  return { draft: top((x) => x.type === 'draft'), trade: top((x) => x.type === 'trade'), wire: top((x) => x.type === 'wire'), keeper: top((x) => x.type === 'keeper'), fast: top((x) => x.weeks != null, (x) => 1000 - x.weeks! + x.score / 1000), dear: top(() => true, (x) => x.since - x.instead.since), hurt: [...hurt.values()].sort((a, b) => b.outs * 3 + b.l - (a.outs * 3 + a.l) || b.pts - a.pts)[0], gain: [...gain.values()].sort((a, b) => b.pts - a.pts) };
}

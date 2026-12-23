// The injury tax: what injuries cost each team, week by week, after counting what its bench could do about it.
// Only confirmed injuries count (ruled out, or on injured reserve): byes, suspensions, benchings and players away from their
// team are other things. A player picked up while already hurt isn't an injury his new team suffered.
//
//  Expected points: what he'd have been projected for if healthy. That is his last few healthy projections (this season, or
//  the end of last season if he hadn't played yet) and his own recent scoring, 60/40. A player with neither has no estimate
//  and is left out rather than guessed.
//  Cost in a week:  the team's best lineup on paper with its hurt players back, less its best lineup without them.
//  Healthy score:   his real lineup, with a hurt player put back wherever he'd have been projected above the man who started.
// Everything here is an estimate, so it always comes with a cautious and a generous version (75% and 125% of expected).
import { optimalLineup } from './analytics';
import type { WeekRoster } from './moves';
import type { Game, SeasonData } from './model';
import { regularWeeks } from './model';
import type { NflFile, ProjFile } from './nfl';
import { injuryOn, wasHurt } from './nfl';
import { playSeason, simulateUniverse, type UniInput } from './universe';
import type { ValueBook } from './valueBook';

export interface InjuryIn {
  seasons: SeasonData[]; games: Game[]; wr: WeekRoster[]; nfl: Map<string, NflFile>; proj: Map<string, ProjFile>; uni: Map<string, UniInput>; book: ValueBook;
  pos: (pid: string) => string[]; week: (season: string, w: number) => { from: number; to: number } | null; mgr: (season: string, rid: number) => string;
}
/** One player hurt on one roster, from the first week he missed to his return. */
export interface Spell { pid: string; from: number; to: number; /** weeks missed, not counting a bye */ missed: number; /** weeks he'd have been in the best lineup */ starts: number; what?: string; /** expected points a week */ exp: number; /** points it cost, after replacements */ cost: number; /** the game before, he left early (well under his usual share of snaps) */ early?: number; /** the market's value of him the week before, and at the end */ value: [number, number] | null; /** he was already hurt when the season began */ pre?: true }
/** Someone added after a starter went down, who then started in his place. */
export interface StandIn { pid: string; /** the player who was out */ out: string; from: number; starts: number; pts: number; /** share of what the injured player was expected to score in those games */ share: number }
export interface HurtWeek { w: number; cost: number; /** real score and healthy score (cautious, expected, generous) */ real: number; healthy: [number, number, number]; opp: number | null; /** won, lost or neither, really and healthy */ won: boolean | null; would: [boolean, boolean, boolean] | null; out: string[] }
export interface Finish { w: number; l: number; rank: number; made: boolean; title: boolean | null }
export interface TaxTeam {
  rid: number; m: string; /** every game missed by a hurt player on the roster, and the ones by players who'd have started */ games: number; starts: number;
  /** share of the healthy lineup's expected points that was out hurt */ share: number; cost: number; per: number;
  /** what the men who came in scored, against what the hurt starters were expected to */ fill: number | null;
  weeks: HurtWeek[]; spells: Spell[]; /** the best one, in seasons that had one */ stand?: StandIn; real: Finish; /** same schedule, this team healthy: cautious, expected, generous */ healthy: [Finish, Finish, Finish];
  /** over every schedule the season could have had: share of seasons that made the playoffs and won it all, as it was and healthy. Each is the whole season played again, never two estimates added together */ odds: { po: [number, number]; title: [number, number] | null; /** healthy, and with the lineups the projections pointed to */ both: { po: number; title: number | null; at: Finish } };
}
export interface TaxSeason { season: string; weeks: number; full: boolean; teams: TaxTeam[]; /** nobody hurt, league-wide: who would have finished where, and won it all */ all: { table: { rid: number; w: number; l: number; rank: number; made: boolean }[]; champion: number | null }; none: string[] }
export interface TaxFile { v: 1; built: string; seasons: TaxSeason[] }

const r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100, mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const RANGE = [0.75, 1, 1.25] as const;

/** The best stand-in: same position, not on the roster the week before the injury, added within three weeks of it, and
 *  started at least twice while the other man was out. */
export function standIn(list: WeekRoster[], spells: Spell[], pos: (pid: string) => string[]): StandIn | undefined {
  const all: StandIn[] = [];
  for (const s of spells) {
    const prev = list.find((x) => x.week === s.from - 1); if (!s.starts || !prev) continue;
    const by = new Map<string, { n: number; pts: number }>(), first = (id: string) => list.find((x) => x.week >= s.from && x.players.includes(id))?.week ?? 99;
    for (const x of list) if (x.week >= s.from && x.week <= s.to) for (const id of x.starters) if (id && id !== '0' && pos(id)[0] === pos(s.pid)[0] && !prev.players.includes(id) && first(id) <= s.from + 2) { const o = by.get(id) ?? { n: 0, pts: 0 }; o.n++; o.pts += x.pp[id] ?? 0; by.set(id, o); }
    for (const [pid, o] of by) if (o.n >= 2 && o.pts >= 20) all.push({ pid, out: s.pid, from: s.from, starts: o.n, pts: r1(o.pts), share: r2(o.pts / Math.max(1, s.exp * o.n)) });
  }
  return all.sort((a, b) => b.pts - a.pts || b.share - a.share)[0];
}

export function injuryTax(I: InjuryIn, built: string, sims = 2000): TaxFile {
  const order = [...I.seasons].sort((a, b) => a.season.localeCompare(b.season)), out: TaxSeason[] = [];
  /** a healthy player's last few projections and scores before a week, newest first */
  const before = (pid: string, si: number, w: number) => {
    const pr: number[] = [], pt: number[] = [];
    for (let s = si; s >= Math.max(0, si - 1) && (pr.length < 5 || pt.length < 6); s--) {
      const f = I.nfl.get(order[s].season), p = I.proj.get(order[s].season), x = f?.p[pid], q = p?.p[pid]; if (!f || !x) continue;
      for (let k = s === si ? w - 1 : f.week; k >= 1; k--) if (x.st[k - 1] === 'p') { const v = q?.[k - 1]; if (v != null && v > 0 && pr.length < 5) pr.push(v); if (pt.length < 6) pt.push(x.pts[k - 1] ?? 0); }
      if (s === si && pr.length >= 3) break; // enough from this season
    }
    return { pr, pt };
  };
  order.forEach((sd, si) => {
    const S = sd.season, nf = I.nfl.get(S), pf = I.proj.get(S), U = I.uni.get(S); if (!nf || !pf || !U) return;
    const slots = sd.league.roster_positions, regW = regularWeeks(sd.league), P = (pid: string, w: number) => pf.p[pid]?.[w - 1] ?? 0, st = (pid: string, w: number) => nf.p[pid]?.st[w - 1];
    const opt = (ids: string[], v: (p: string) => number) => optimalLineup(ids.map((id) => ({ id, positions: I.pos(id), points: v(id) })), slots), none = new Set<string>();
    const mine = new Map<number, WeekRoster[]>(); for (const w of I.wr) if (w.season === S) mine.set(w.roster, [...(mine.get(w.roster) ?? []), w].sort((a, b) => a.week - b.week));
    const teams: (TaxTeam & { H: Record<number, [number, number, number]>; B: Record<number, number> })[] = [];
    for (const [rid, list] of mine) {
      const spells: (Spell & { sum: number })[] = [], open = new Map<string, Spell & { sum: number }>(), weeks: HurtWeek[] = [], H: Record<number, [number, number, number]> = {}, ideal: Record<number, number> = {}; let games = 0, starts = 0, needPts = 0, allPts = 0, filled = 0, wanted = 0;
      list.forEach((x, i) => {
        const w = x.week, pts = (id: string) => x.pp[id] ?? 0, hurt: { id: string; e: number; sp: Spell & { sum: number } }[] = [];
        for (const id of x.players) {
          const s = st(id, w), pos = I.pos(id)[0]; if (!wasHurt(s)) { if (s !== 'b') open.delete(id); continue; }
          let sp = open.get(id);
          if (!sp) {
            // on this roster before he was hurt? otherwise he arrived hurt, which was his new team's choice
            const prev = list[i - 1], was = prev ? prev.players.includes(id) && !wasHurt(st(id, prev.week)) : true; if (prev && !was) continue;
            const { pr, pt } = before(id, si, w), e = pr.length ? 0.6 * mean(pr) + 0.4 * (pt.length ? mean(pt) : mean(pr)) : pt.length >= 3 ? mean(pt) : null;
            if (e == null || !['QB', 'RB', 'WR', 'TE', 'K'].includes(pos)) { if (e == null && pos !== 'DEF') none.add(id); continue; }
            const sn = nf.p[id]?.sn ?? [], last = [...Array(w - 1).keys()].reverse().find((k) => st(id, k + 1) === 'p'), usual = mean(sn.slice(0, last ?? 0).filter((v): v is number => v != null)), t0 = I.week(S, Math.max(1, w - 1))?.from, v0 = t0 ? I.book.at(id, w === 1 ? t0 - 7 * 864e5 : t0) : 0;
            sp = { pid: id, from: w, to: w, missed: 0, starts: 0, what: injuryOn(nf, id, w), exp: r1(e), cost: 0, sum: 0, value: v0 ? [v0, v0] : null, ...(w === 1 ? { pre: true as const } : {}), ...(last != null && usual >= 25 && (sn[last] ?? 99) < usual * 0.5 ? { early: last + 1 } : {}) };
            open.set(id, sp); spells.push(sp);
          }
          sp.to = w; sp.missed++; sp.what ??= injuryOn(nf, id, w); const t1 = I.week(S, w)?.to; if (sp.value && t1) sp.value[1] = I.book.at(id, t1); games++;
          hurt.push({ id, e: sp.exp, sp });
        }
        const E = new Map(hurt.map((h) => [h.id, h.e])), v = (id: string) => E.get(id) ?? P(id, w), fit = x.players.filter((id) => !E.has(id)), base = opt(fit, v).total, full = opt([...fit, ...E.keys()], v), inn = full.lineup.map((l) => l.id).filter((id): id is string => !!id && E.has(id)), cost = Math.max(0, full.total - base);
        allPts += full.total; needPts += inn.reduce((s, id) => s + E.get(id)!, 0); starts += inn.length;
        // each hurt player's share: what the lineup would gain from him alone, scaled to the whole
        const solo = inn.map((id) => ({ id, g: opt([...fit, id], v).total - base })), sg = solo.reduce((s, y) => s + y.g, 0); for (const y of solo) { const sp = open.get(y.id)!; sp.starts++; sp.sum += sg ? (cost * y.g) / sg : 0; }
        // his real lineup, with hurt players back wherever they'd have been projected above a starter
        const own = x.starters.filter((id) => id && id !== '0'), real = r2(own.reduce((s, id) => s + pts(id), 0));
        const healthy = RANGE.map((k) => { const vv = (id: string) => (E.has(id) ? E.get(id)! * k : P(id, w)), B = opt([...own, ...E.keys()], vv).lineup.map((l) => l.id).filter((id): id is string => !!id); return r2(B.reduce((s, id) => s + (E.has(id) ? E.get(id)! * k : pts(id)), 0)); }) as [number, number, number];
        const B = new Set(opt([...own, ...E.keys()], v).lineup.map((l) => l.id)), sat = own.filter((id) => !B.has(id)), came = [...B].filter((id): id is string => !!id && E.has(id)); if (came.length) { filled += sat.reduce((s, id) => s + pts(id), 0); wanted += came.reduce((s, id) => s + E.get(id)!, 0); }
        H[w] = healthy;
        const g = I.games.find((y) => y.season === S && y.final && y.weeks.length === 1 && y.weeks[0] === w && (y.a.rosterId === rid || y.b.rosterId === rid)), opp = g ? (g.a.rosterId === rid ? g.b.points : g.a.points) : null, me = g ? (g.a.rosterId === rid ? g.a.points : g.b.points) : real;
        // Sleeper's own total can differ from the starters' sum by a stat correction; keep the difference
        const fix = healthy.map((h) => r2(h + me - real)) as [number, number, number]; H[w] = fix;
        // healthy, and with the lineup the projections pointed to (his own starters win anything within a point)
        const paper = opt([...fit, ...E.keys()], (id) => v(id) + (own.includes(id) || E.has(id) ? 1 : 0)).lineup.map((l) => l.id).filter((id): id is string => !!id); ideal[w] = r2(paper.reduce((s, id) => s + (E.get(id) ?? pts(id)), 0) + me - real);
        if (cost >= 0.05 || g) weeks.push({ w, cost: r1(cost), real: me, healthy: fix, opp, won: opp == null || me === opp ? null : me > opp, would: opp == null ? null : (fix.map((h) => h > opp) as [boolean, boolean, boolean]), out: inn });
      });
      for (const s of spells) s.cost = r1(s.sum); const cost = r1(weeks.reduce((s, x) => s + x.cost, 0)); const stand = standIn(list, spells, I.pos);
      teams.push({ rid, m: I.mgr(S, rid), games, starts, share: allPts ? r2(needPts / allPts) : 0, cost, per: r1(cost / Math.max(1, list.length)), fill: wanted >= 20 ? r2(filled / wanted) : null, weeks: weeks.filter((x) => x.cost > 0 || x.opp != null), spells: spells.map(({ sum: _, ...s }) => s).sort((a, b) => b.cost - a.cost), ...(stand ? { stand } : {}), real: null as never, healthy: null as never, odds: null as never, H, B: ideal });
    }
    // the season again: this team healthy, everyone else as they were
    const n = U.reg.length, swap = (who: Set<number>, k: number): UniInput => { const put = (o: Record<string, number>, w: number) => Object.fromEntries(Object.entries(o).map(([id, p]) => { const t = who.has(Number(id)) ? teams.find((x) => x.rid === Number(id)) : undefined; return [id, (k === 3 ? t?.B[w] : t?.H[w]?.[k]) ?? p]; })); return { ...U, reg: U.reg.map((o, i) => put(o, i + 1)), post: U.post.map((o, i) => put(o, U.regWeeks + 1 + i)) }; };
    const fin = (V: UniInput, rid: number): Finish => { const p = playSeason(V, V.real), t = p.table.find((x) => x.id === String(rid))!; return { w: t.w, l: t.l, rank: t.rank, made: p.playoffs.includes(t.id), title: p.champion ? p.champion === t.id : null }; };
    const asWas = simulateUniverse(U, sims);
    for (const t of teams) {
      t.real = fin(U, t.rid); t.healthy = [0, 1, 2].map((k) => fin(swap(new Set([t.rid]), k), t.rid)) as TaxTeam['healthy'];
      const h = t.cost > 0 ? simulateUniverse(swap(new Set([t.rid]), 1), sims) : asWas, a = asWas.teams.find((x) => x.id === String(t.rid))!, b = h.teams.find((x) => x.id === String(t.rid))!;
      const V = swap(new Set([t.rid]), 3), q = simulateUniverse(V, sims), c = q.teams.find((x) => x.id === String(t.rid))!;
      t.odds = { po: [r2(a.po / asWas.sims), r2(b.po / h.sims)], title: asWas.post ? [r2(a.ti / asWas.sims), r2(b.ti / h.sims)] : null, both: { po: r2(c.po / q.sims), title: q.post ? r2(c.ti / q.sims) : null, at: fin(V, t.rid) } };
    }
    const every = playSeason(swap(new Set(teams.map((t) => t.rid)), 1), U.real);
    out.push({ season: S, weeks: Math.max(...I.wr.filter((w) => w.season === S).map((w) => w.week)), full: n === regW, teams: teams.map(({ H: _, B: __, ...t }) => t).sort((a, b) => b.cost - a.cost), all: { table: every.table.map((x) => ({ rid: Number(x.id), w: x.w, l: x.l, rank: x.rank, made: every.playoffs.includes(x.id) })), champion: every.champion ? Number(every.champion) : null }, none: [...none] });
  });
  return { v: 1, built, seasons: out.reverse() };
}

// The look-back and trade engines on small made-up inputs where the right answer is plain.
import { describe, expect, it } from 'vitest';
import { valueBook } from '../lib/valueBook';
import { ahead, agingLine, pickAhead, type AgingFile } from '../lib/aging';
import { buildLedger, playersIn } from '../lib/ledger';
import { judge, projectedLineup } from '../lib/decide';
import { WEIGHT, gradeAll, letterFor } from '../lib/gm';
import { isNemesis, nemesisOf, rolesFor, sure } from '../lib/nemesis';
import { pickFor, type Discovery } from '../lib/discover';
import { titleChance } from '../lib/titleChance';
import { decodePlan, encodePlan, findDeals, findTrios, judgeDeal, playTrio, later, play, QB_CAP, readLeague, runPlan, stepOf, windowText, windows, type TA } from '../lib/tradeBrain';
import { biggestRival, franchiseLines } from '../lib/franchiseLines';
import { cellFacts } from '../lib/cellInfo';
import { partFor, tabFor } from '../components/PageTabs';
import { isMyRow, rowNames } from '../components/MyRows';
import { seedText } from '../components/MySeed';
import { winChance } from '../lib/scoring';
import type { Game, SeasonData, Team } from '../lib/model';
import type { MoveEvent, WeekRoster } from '../lib/moves';
import { standIn, type Spell } from '../lib/injuryTax';

const DAY = 864e5, T0 = Date.UTC(2025, 7, 1);
const game = (id: string, week: number, a: [number, string, number], b: [number, string, number], o: Partial<Game> = {}): Game => ({ id, season: '2026', weeks: [week], type: 'regular', final: true, winner: a[2] === b[2] ? 'tie' : a[2] > b[2] ? 'a' : 'b', a: { rosterId: a[0], key: `r${a[0]}`, people: [a[1]] as never, teamName: a[1], points: a[2] }, b: { rosterId: b[0], key: `r${b[0]}`, people: [b[1]] as never, teamName: b[1], points: b[2] }, ...o });

describe('past market values', () => {
  const dates = [T0, T0 + 7 * DAY, T0 + 14 * DAY], spots = new Map<string, (number | null)[]>();
  for (let o = 1; o <= 60; o++) spots.set(`2025 Pick ${Math.ceil(o / 12)}.${String(((o - 1) % 12) + 1).padStart(2, '0')}`, [6000 - o * 90, 6000 - o * 90, 6000 - o * 90]);
  spots.set('2026 1st', [4000, 4000, 4000]); spots.set('2027 1st', [3200, 3200, 3200]);
  const B = valueBook(dates, new Map([['p', [100, 300, 200]]]), spots), spot = (o: number) => 6000 - o * 90, avg = (a: number, n: number) => Array.from({ length: n }, (_, i) => spot(a + i)).reduce((s, x) => s + x, 0) / n;
  it('reads the latest price published by that day', () => { expect(B.at('p', T0 + 3 * DAY)).toBe(100); expect(B.at('p', T0 + 8 * DAY)).toBe(300); expect(B.at('nobody', T0)).toBe(0); });
  it('a known spot has its own price, and a round is the average of the spots it covers in a league this size', () => {
    expect(B.pick('2025', 1, 4, T0)).toBe(spot(4)); expect(B.pick('2025', 2, null, T0, 10)).toBe(Math.round(avg(11, 10))); expect(B.pick('2025', 2, null, T0, 8)).toBe(Math.round(avg(9, 8)));
  });
  it('later drafts are worth less, by the market’s own discount', () => { const a = B.pick('2025', 1, null, T0), b = B.pick('2026', 1, null, T0), c = B.pick('2027', 1, null, T0); expect(a).toBeGreaterThan(b); expect(b).toBeGreaterThan(c); expect(b / a).toBeCloseTo(4000 / avg(1, 12), 2); });
  it('peaks, averages and the first day a price was reached', () => { expect(B.peak('p', T0, T0 + 20 * DAY)).toEqual({ v: 300, ts: dates[1] }); expect(B.mean('p', T0, T0 + 20 * DAY)).toBeCloseTo(200); expect(B.reached('p', T0, 250)).toBe(dates[1]); expect(B.reached('p', T0, 999)).toBeNull(); });
});

const AGE: AgingFile = { v: 1, built: '', one: { RB: { 24: [1, 0.8, 1.2, 60], 28: [0.7, 0.5, 0.9, 40] }, WR: { 23: [1.1, 0.8, 1.4, 50] }, QB: { 25: [1, 0.8, 1.2, 40] }, TE: { 25: [1, 0.8, 1.2, 30] } }, two: { RB: { 24: [0.9, 0.6, 1.2, 50], 28: [0.4, 0.2, 0.7, 30] } }, near: { 1: [1000, 600, 1500, 30] }, far: { 1: [1000, 800, 1200, 30] } };
describe('how value ages', () => {
  it('uses the closest age it has', () => { expect(ahead(AGE, 'RB', 28)!.mean).toBe(0.7); expect(ahead(AGE, 'RB', 33)!.mean).toBe(0.7); expect(ahead(AGE, 'RB', 28, 2)!.mean).toBe(0.4); expect(ahead(AGE, 'K', 28)).toBeNull(); expect(ahead(null, 'RB', 28)).toBeNull(); });
  it('says it in words only with enough history', () => { expect(agingLine('RB', ahead(AGE, 'RB', 28))).toContain('lost about 30%'); expect(agingLine('RB', { mean: 0.5, low: 0, high: 1, n: 4 })).toBeNull(); });
  it('the next draft’s picks hold, later ones gain back a year of waiting', () => { expect(pickAhead(AGE, 1, 1).mean).toBe(1); expect(pickAhead(AGE, 1, 2).mean).toBeCloseTo(1 / 0.9); });
});

describe('who held what', () => {
  const ev = (id: string, ts: number, kind: MoveEvent['kind'], legs: [string, number | null, number | null][], draft?: MoveEvent['draft']) => ({ id, season: '2025', leg: 1, ts, kind, legs: legs.map(([asset, from, to]) => ({ asset, from, to })), draft }) as unknown as MoveEvent;
  const L = buildLedger([
    ev('t', 10, 'trade', [['pick:2025:1:1', 1, 2], ['player:9', 2, 1]]), ev('d', 20, 'draft', [['player:50', null, 2]], { round: 1, pickNo: 1, slot: 1, pick: 'pick:2025:1:1', orig: 1, n: 1 } as never), ev('w', 30, 'waiver', [['player:50', 2, null], ['player:51', null, 2]]),
  ], [{ season: '2025', rosters: [1, 2], rounds: 1 }], [{ ts: 1, rid: 2, players: ['9'] }]);
  it('picks start at home, move in a trade and turn into a player', () => { expect(L.holder('pick:2025:1:1', 5)).toBe(1); expect(L.holder('pick:2025:1:1', 10)).toBe(2); expect(L.holder('pick:2025:1:1', 20)).toBeNull(); expect(L.holder('player:50', 25)).toBe(2); expect(L.holder('player:50', 30)).toBeNull(); });
  it('every asset has one owner at a time', () => { for (const ts of [1, 10, 20, 30]) { const a = L.at(1, ts), b = L.at(2, ts); for (const x of a) expect(b.has(x)).toBe(false); } expect(playersIn(L.at(2, 40))).toEqual(['51']); expect(playersIn(L.at(1, 40))).toEqual(['9']); });
});

describe('hindsight, questionable or mistake', () => {
  it('sits a healthy star only in hindsight', () => { expect(judge({ startProj: 18, benchProj: 7, startSt: 'p' }).call).toBe('hindsight'); expect(judge({ startProj: 10, benchProj: 10.6, startSt: 'p' }).call).toBe('hindsight'); });
  it('a bench player projected higher is questionable', () => { expect(judge({ startProj: 10, benchProj: 12, startSt: 'p' }).call).toBe('questionable'); });
  it('starting someone ruled out, or projected far behind, is a mistake', () => { expect(judge({ startProj: 0, benchProj: 9, startSt: 'o' }).call).toBe('mistake'); expect(judge({ startProj: 8, benchProj: 14, startSt: 'p' }).call).toBe('mistake'); });
  it('kickers and defenses need a clearer edge', () => { expect(judge({ startProj: 7, benchProj: 8.5, startSt: 'p', pos: 'K' }).call).toBe('hindsight'); });
  it('the projections’ lineup keeps a starter over a coin flip', () => {
    const x = projectedLineup({ players: ['a', 'b'], starters: ['a'], slots: ['QB'], positions: () => ['QB'], proj: (p) => (p === 'a' ? 15 : 15.6), pts: (p) => (p === 'a' ? 9 : 30) }); expect(x).toEqual({ ids: ['a'], projected: 15, actual: 9 });
    expect(projectedLineup({ players: ['a', 'b'], starters: ['a'], slots: ['QB'], positions: () => ['QB'], proj: (p) => (p === 'a' ? 15 : 19), pts: (p) => (p === 'a' ? 9 : 30) }).actual).toBe(30);
  });
});

describe('manager grades', () => {
  it('the weights add to one and a better score never earns a worse letter', () => { expect(Object.values(WEIGHT).reduce((a, b) => a + b, 0)).toBeCloseTo(1); const l = ['F', 'D', 'C-', 'C−', 'C', 'C+', 'B-', 'B−', 'B', 'B+', 'A-', 'A−', 'A', 'A+']; let last = -1; for (let z = -3; z <= 3; z += 0.1) { const i = l.indexOf(letterFor(z)); if (i < 0) continue; expect(i).toBeGreaterThanOrEqual(last); last = i; } expect(last).toBe(l.length - 1); });
  it('nobody is graded on something he never did', () => { const g = gradeAll({ drafts: [], trades: [], exits: [], wire: [], lines: [], build: [] }, [{ m: 'x', seasons: ['2026'] }]); expect(g[0].grades.filter((x) => x.key !== 'overall').every((x) => !Number.isNaN(x.score))).toBe(true); });
});

describe('nemeses', () => {
  const nfl = new Map([['2026', { p: { star: { pts: [20, 20, 20, 20, 20, 20], st: 'pppppp' }, foe: { pts: [30, 4, 4, 30, 4, 30], st: 'pppppp' } } } as never]]);
  const start = (pid: string, week: number, pts: number, mine: number, opp: number, type: Game['type'] = 'regular') => ({ gameId: `g${week}`, season: '2026', week, type, pid, pts, by: 2, byPeople: ['bob'], vs: 1, vsPeople: ['ann'], byScore: opp, vsScore: mine });
  const games = new Map([1, 4, 6].map((w) => [`g${w}`, game(`g${w}`, w, [1, 'ann', 100], [2, 'bob', 110], w === 6 ? { type: 'playoff', label: 'Semifinal' } : {})]));
  it('a star who scores what he always scores isn’t one; somebody who saves it for you is', () => {
    const l = nemesisOf('ann', [start('star', 1, 20, 100, 110), start('star', 4, 20, 100, 110), start('foe', 1, 30, 100, 110), start('foe', 4, 30, 100, 110), start('foe', 6, 30, 100, 110, 'playoff')] as never, games as never, nfl as never, () => null), s = l.find((x) => x.pid === 'star')!, f = l.find((x) => x.pid === 'foe')!;
    expect(l[0].pid).toBe('foe'); expect(Math.abs(s.over)).toBeLessThan(0.1); expect(isNemesis(s)).toBe(false); expect(f.over).toBeGreaterThan(10); expect(f.outs).toBe(1); expect(f.decided).toBeGreaterThanOrEqual(1); expect([f.w, f.l]).toEqual([0, 3]); expect(isNemesis(f)).toBe(true); expect(rolesFor(l).executioner).toBe('foe');
  });
  it('a few meetings count for less than many', () => { for (let n = 1; n < 8; n++) expect(sure(n + 1)).toBeGreaterThanOrEqual(sure(n)); expect(sure(1)).toBeLessThan(0.5); expect(sure(6)).toBe(1); });
});

// ---------- the trade engine ----------
const SLOTS = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'SUPER_FLEX'];
const P = (id: string, pos: string, value: number, ppg: number, age = 25): TA => ({ id: `player:${id}`, label: id, kind: 'player', pos, value, ppg, win: ppg * 10, dyn: value, age });
const Pk = (s: number, r: number, o: number, value: number): TA => ({ id: `pick:${s}:${r}:${o}`, label: `${s} round ${r}`, kind: 'pick', value });
const roster = (t: string, k: number, age: number): TA[] => [P(`${t}q1`, 'QB', 5000 * k, 20 * k, age), P(`${t}q2`, 'QB', 3500 * k, 16 * k, age), P(`${t}q3`, 'QB', 1200 * k, 13.5 * k, age), P(`${t}r1`, 'RB', 4000 * k, 16 * k, age), P(`${t}r2`, 'RB', 1800 * k, 9 * k, age), P(`${t}w1`, 'WR', 4500 * k, 16 * k, age), P(`${t}w2`, 'WR', 2500 * k, 11 * k, age), P(`${t}w3`, 'WR', 1500 * k, 8 * k, age), P(`${t}t1`, 'TE', 2000 * k, 9 * k, age)];
const sum = (vals: number[]) => vals.reduce((a, b) => a + b, 0), nm = (r: number) => `Team ${r}`;
const L0 = readLeague(new Map([[1, [...roster('a', 1.2, 28), Pk(2027, 1, 1, 2000)]], [2, [...roster('b', 1, 25), Pk(2027, 1, 2, 2400)]], [3, [...roster('c', 0.8, 23), Pk(2027, 1, 3, 3000), Pk(2027, 1, 4, 3000)]], [4, roster('d', 0.7, 27)]]), { season: 2026, slots: SLOTS, size: 12, aging: AGE, tend: new Map(), open: true, combine: sum });
const at = (L: typeof L0, r: number, id: string) => L.teams.get(r)!.list.find((a) => a.id === id)!;

describe('trades judged six ways', () => {
  it('ranks every team from 1 to 4 on each measure', () => { expect([...L0.teams.values()].map((t) => t.rk.win).sort()).toEqual([1, 2, 3, 4]); expect(L0.teams.get(1)!.rk.win).toBe(1); expect(L0.teams.get(3)!.rk.picks).toBe(1); });
  it('sees the same deal from both sides', () => {
    const x = { me: 1, them: 3, give: [at(L0, 1, 'player:aw2')], get: [at(L0, 3, 'player:cw1')] }, a = judgeDeal(L0, x, 'win', nm), b = judgeDeal(L0, { me: 3, them: 1, give: x.get, get: x.give }, 'build', nm);
    expect(a.myPpg).toBeCloseTo(b.theirPpg); expect(a.theirPpg).toBeCloseTo(b.myPpg); expect(a.edge).toBeCloseTo(-b.edge); expect(a.nextYear).toBeCloseTo(-b.nextYear); expect(Object.keys(a.looks)).toEqual(['value', 'lineup', 'depth', 'dynasty', 'partner', 'cost']);
  });
  it('plays a deal forward without touching the real league, and undoes cleanly', () => {
    const d = { me: 1, them: 3, give: [at(L0, 1, 'player:ar1')], get: [at(L0, 3, 'pick:2027:1:3')] }, n = play(L0, d); expect(at(n, 1, 'pick:2027:1:3')).toBeTruthy(); expect(at(n, 3, 'player:ar1')).toBeTruthy(); expect(at(L0, 1, 'player:ar1')).toBeTruthy(); expect(at(L0, 1, 'pick:2027:1:3')).toBeUndefined();
    const back = play(n, { me: 1, them: 3, give: [at(n, 1, 'pick:2027:1:3')], get: [at(n, 3, 'player:ar1')] }); expect(back.teams.get(1)!.best.total).toBeCloseTo(L0.teams.get(1)!.best.total); expect(back.teams.get(1)!.rk).toEqual(L0.teams.get(1)!.rk);
  });
  it('never uses the same player or pick twice in a plan', () => {
    const s = stepOf({ me: 1, them: 3, give: [at(L0, 1, 'player:ar1')], get: [at(L0, 3, 'pick:2027:1:3')] }), again = { them: 2, give: ['player:ar1'], get: ['player:br1'] }, r = runPlan(L0, 1, [s, again]); expect(r.done).toHaveLength(1); expect(r.bad).toEqual([1]);
    const all = [...r.L.teams.values()].flatMap((t) => t.list.map((a) => a.id)); expect(new Set(all).size).toBe(all.length); expect(all).toHaveLength([...L0.teams.values()].flatMap((t) => t.list).length);
  });
  it('a plan survives the trip through its link', () => { const s = [{ them: 3, give: ['player:ar1', 'pick:2027:1:1'], get: ['pick:2027:1:3'] }, { them: 2, give: ['player:aw3'], get: ['player:br2'] }]; expect(decodePlan(encodePlan(s))).toEqual(s); expect(decodePlan('nonsense')).toEqual([]); expect(decodePlan(null)).toEqual([]); });
  it('points out a deal that would leave someone over the quarterback limit', () => {
    const many = readLeague(new Map([...L0.teams].map(([r, t]) => [r, r === 4 ? [...t.list, P('x1', 'QB', 900, 5), P('x2', 'QB', 800, 4)] : t.list])), L0); expect(many.teams.get(4)!.qbs).toBeLessThanOrEqual(QB_CAP + 1);
    const e = judgeDeal(many, { me: 1, them: 4, give: [at(many, 1, 'player:aq3')], get: [at(many, 4, 'player:dr1')] }, 'win', nm); expect([e.looks.partner.text, ...e.feas.against, ...e.lines].join(' ')).toMatch(/quarterback|QB/i);
  });
  it('says hold when nothing out there helps', () => { const f = findDeals(L0, 1, { aim: 'win', pos: ['TE'], keep: new Set(L0.teams.get(1)!.list.map((a) => a.id)) }, nm); expect(f.deals).toHaveLength(0); expect(f.hold).toBeTruthy(); });
  it('goes through a third team only when two can’t do it, and every piece moves once', () => {
    // 1 contends and is thin at running back with a first to spare but no spare quarterback; 2 has a spare back but needs a quarterback; 3 is rebuilding with a veteran quarterback
    const a = roster('a', 1.2, 28).filter((x) => x.pos !== 'RB' && x.id !== 'player:aq3'), b = roster('b', 1, 27).filter((x) => x.pos !== 'QB'), W = readLeague(new Map([
      [1, [...a, P('ar1', 'RB', 700, 6, 28), P('ar2', 'RB', 500, 5, 28), Pk(2027, 1, 1, 4000)]], [2, [...b, P('bq1', 'QB', 2000, 13, 29), P('bq2', 'QB', 600, 7, 29), P('target', 'RB', 4000, 15, 27)]],
      [3, [...roster('c', 0.5, 23), P('vet', 'QB', 4000, 19, 31), P('kid1', 'QB', 2500, 14, 23), P('kid2', 'QB', 2400, 14, 24), Pk(2027, 1, 3, 3500), Pk(2028, 1, 3, 3000)]], [4, roster('d', 0.8, 27)]]), L0);
    const { trios } = findTrios(W, 1, { aim: 'win', pos: ['RB'] }, nm), r = trios.find((x) => x.t.id === 'player:target')!; expect(r).toBeTruthy(); expect([r.a, r.b]).toEqual([2, 3]);
    expect(r.x.every((q) => at(W, 1, q.id))).toBe(true); expect(r.y.every((q) => at(W, 3, q.id))).toBe(true); expect(at(W, 2, r.t.id)).toBeTruthy(); expect(Math.min(r.aSide.feas.level, r.bSide.feas.level)).toBeGreaterThanOrEqual(2); expect(r.mine.myPpg).toBeGreaterThan(1);
    const n = playTrio(W, r, 1), ids = (L: typeof W) => [...L.teams.values()].flatMap((t) => t.list.map((q) => q.id)).sort(); expect(ids(n)).toEqual(ids(W)); expect(at(n, 1, r.t.id)).toBeTruthy(); expect(r.z.every((q) => at(n, 2, q.id))).toBe(true); expect(r.y.every((q) => at(n, 2, q.id))).toBe(true); expect(r.x.every((q) => at(n, 3, q.id))).toBe(true);
    // the same league where the owner of the back simply wants my first: no third team needed
    const E = readLeague(new Map([[1, W.teams.get(1)!.list], [3, W.teams.get(2)!.list], [2, W.teams.get(4)!.list], [4, [...roster('c', 0.5, 23), P('back', 'RB', 4000, 15, 27), Pk(2028, 1, 3, 3000)]]]), L0); expect(findTrios(E, 1, { aim: 'win', pos: ['RB'] }, nm).trios.some((x) => x.t.id === 'player:back')).toBe(false);
  });
  it('old backs lose value and young receivers gain it', () => { expect(later(P('o', 'RB', 1000, 10, 28), L0).mean).toBeCloseTo(700); expect(later(P('y', 'WR', 1000, 10, 23), L0).mean).toBeCloseTo(1100); });
  it('windows are ranks, said in seasons', () => {
    const w = windows(L0); for (const i of [0, 1, 2]) expect(Math.min(...[...w.values()].map((x) => x[i]))).toBe(1);
    expect(windowText([1, 1, 1], 2026)).toContain('through 2028'); expect(windowText([3, 7, 9], 2026)).toContain('closing'); expect(windowText([9, 5, 3], 2026)).toBe('Opens in 2028'); expect(windowText([9, 9, 9], 2026)).toContain('Not open yet');
  });
});

describe('where a team’s outlook meets the rest', () => {
  const rec = { wins: 8, losses: 6 }, sd = [{ rosterId: 1, people: ['ann'] }, { rosterId: 2, people: ['bob'] }, { rosterId: 3, people: ['cat'] }];
  it('names a closing window only when it is one', () => { expect(franchiseLines(L0, 1, [1, 4, 8], rec, null, null, nm).map((x) => x.id)).toContain('closing'); expect(franchiseLines(L0, 1, [1, 1, 2], rec, null, null, nm).map((x) => x.id)).not.toContain('closing'); });
  it('a poor record over a good young roster', () => { const y = readLeague(new Map([...L0.teams].map(([r, t]) => [r, t.list])), L0), id = [...y.teams.values()].find((t) => t.rk.young === 1)!.rid; expect(franchiseLines(y, id, [4, 4, 4], { wins: 4, losses: 10 }, null, null, nm).map((x) => x.id)).toContain('hidden'); expect(franchiseLines(y, id, [4, 4, 4], { wins: 10, losses: 4 }, null, null, nm)).toHaveLength(0); });
  it('the biggest rival is the current team faced most, playoffs breaking ties', () => { const g = [...Array.from({ length: 9 }, (_, i) => game(`a${i}`, i + 1, [1, 'ann', 100 + i], [2, 'bob', 104])), ...Array.from({ length: 9 }, (_, i) => game(`c${i}`, i + 1, [1, 'ann', 90], [3, 'cat', 80], i ? {} : { type: 'playoff' }))]; expect(biggestRival(g, ['ann'], sd)).toEqual({ rid: 3, games: 9, w: 9, l: 0, po: 1 }); expect(biggestRival(g.slice(0, 5), ['ann'], sd)).toBeNull(); });
});

describe('what Home says', () => {
  const list: Discovery[] = Array.from({ length: 8 }, (_, i) => ({ id: `d${i}`, text: `Fact ${i}.`, to: '/x', who: [i % 2 ? 'ann' : 'bob+cat'], w: 60, s: 'fact' }));
  it('discoveries hold still for a day, change the next, and lean toward the viewer', () => { expect(pickFor(list, null, 5)).toEqual(pickFor(list, null, 5)); expect(new Set([1, 2, 3, 4, 5, 6].map((d) => pickFor(list, null, d)[0].id)).size).toBeGreaterThan(1); expect(pickFor(list, null, 5, 'cat').every((d) => d.who[0] === 'bob+cat')).toBe(true); const top = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((d) => pickFor(list, 'ann', d)[0].who[0] === 'ann').length; expect(top).toBeGreaterThan(5); });
  it('the title chance is this week’s chance times the final’s, over both possible opponents', () => {
    const s = (p: string, pct: number, proj: number) => ({ t: { people: [p] }, pct, proj, pts: null, left: null, on: 0 }), g = [{ id: '1', label: 'Semifinal', type: 'playoff', mine: true, a: s('ann', 0.7, 150), b: s('bob', 0.3, 130) }, { id: '2', label: 'Semifinal', type: 'playoff', mine: false, a: s('cat', 0.4, 128), b: s('dan', 0.6, 140) }] as never[];
    expect(titleChance({} as never, g, 'ann')!.pct).toBeCloseTo(0.7 * (0.4 * winChance(150, 128) + 0.6 * winChance(150, 140))); expect(titleChance({} as never, g, 'cat')!.pct).toBeCloseTo(0.4 * (0.7 * winChance(128, 150) + 0.3 * winChance(128, 130))); const four = ['ann', 'bob', 'cat', 'dan'].map((p) => titleChance({} as never, g, p)!.pct); expect(four.reduce((x, y) => x + y, 0)).toBeCloseTo(1); expect(titleChance({} as never, g, null)).toBeNull(); expect(titleChance({} as never, g, 'eve')).toBeNull();
  });
});

describe('standings, explained', () => {
  const names: [string, 1 | 2][] = [['kyle-gaunder', 1], ['lucas-meyer', 1], ['alex-warman', 1], ['colin-brushwyler', 1], ['ryan-gaunder', 2], ['creighton-lee', 2]], teams = names.map(([p, d], i) => ({ rosterId: i + 1, key: `r${i + 1}`, people: [p], teamName: p, division: d, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0 })) as unknown as Team[];
  const gs = [game('1', 1, [1, names[0][0], 120], [2, names[1][0], 100]), game('2', 2, [1, names[0][0], 120], [3, names[2][0], 100]), game('3', 3, [2, names[1][0], 120], [4, names[3][0], 90]), game('4', 4, [3, names[2][0], 120], [4, names[3][0], 90])];
  for (const g of gs) { const w = g.winner === 'a' ? g.a : g.b, l = w === g.a ? g.b : g.a; teams[w.rosterId - 1].wins++; teams[l.rosterId - 1].losses++; for (const [s, o] of [[g.a, g.b], [g.b, g.a]]) { teams[s.rosterId - 1].pf += s.points; teams[s.rosterId - 1].pa += o.points; } }
  const sd = { season: '2026', teams, league: { settings: {} } } as unknown as SeasonData;
  it('names the seed, the gap and who holds the last spot', () => {
    const top = seedText(sd, gs, teams[0])!; expect(top.head).toBe('You finished as the No. 1 seed in Division 1'); expect(top.lines[0]).toMatch(/one game clear/);
    const out = seedText(sd, gs, teams[3])!; expect(out.head).toContain('4th in Division 1, out of the playoffs'); expect(out.lines.join(' ')).toMatch(/behind/); expect(seedText(sd, [], teams[0])).toBeNull();
  });
});

describe('small things every page uses', () => {
  it('a tapped number: rank, average and a gap that adds up', () => {
    const v = [2669, 1898, 2182, 1998, 1795]; expect(cellFacts('2669', 2669, v)).toEqual({ rank: 'highest of 5', avg: '2108', diff: '561 above' }); expect(cellFacts('1898', 1898, v)).toEqual({ rank: '4th highest of 5', avg: '2108', diff: '210 below' });
    expect(cellFacts('90%', 0.9, [0.9, 0.8, 0.7])).toEqual({ rank: 'highest of 3', avg: '80%', diff: '10% above' }); expect(cellFacts('.786', 0.786, [0.786, 0.5, 0.214]).avg).toBe('.500');
  });
  it('records and words have a rank at most, never a made-up average', () => { expect(cellFacts('11–3', 11, [11, 8, 6, 3])).toEqual({ rank: 'highest of 4', avg: null, diff: null }); expect(cellFacts('RB', 'RB', ['RB', 'QB', 'WR'])).toEqual({ rank: null, avg: null, diff: null }); expect(cellFacts('5', 5, [5, 5, 5])).toEqual({ rank: null, avg: null, diff: null }); });
  it('an old link opens the tab and part it lives in now', () => {
    const tabs = [{ id: 'overview', title: 'Overview', parts: [{ id: 'story', title: 'Story' }] }, { id: 'performance', title: 'Performance', split: true, parts: [{ id: 'scoring', title: 'Scoring' }, { id: 'range', title: 'Schedule luck', also: ['luck'] }] }];
    expect(tabFor(tabs, 'luck').id).toBe('performance'); expect(partFor(tabs[1], 'luck')).toBe('range'); expect(partFor(tabs[1], 'performance')).toBe('scoring'); expect(partFor(tabs[1], 'range')).toBe('range'); expect(partFor(tabs[0], 'story')).toBeNull(); expect(tabFor(tabs, 'nope').id).toBe('overview');
  });
  it('your row is the one that names you, not one that mentions you', () => { const n = rowNames({ people: ['kyle-gaunder'], teamName: '- Revenge of the Smith' }); expect(n).toContain('Kyle G.'); expect(isMyRow([['1'], ['KG', 'Kyle Gaunder', '- Revenge of the Smith']], n)).toBe(true); expect(isMyRow([['1'], ['KK', 'Kyle Krager']], n)).toBe(false); expect(isMyRow([['Traded by Kyle Gaunder']], n)).toBe(false); });
});

describe('the best stand-in for an injured player', () => {
  const pos = (id: string) => [id.startsWith('q') ? 'QB' : 'RB'], wk = (week: number, players: string[], starters: string[], pp: Record<string, number>): WeekRoster => ({ season: '2026', week, roster: 1, players, starters, pp });
  const spell = (o: Partial<Spell>): Spell => ({ pid: 'star', from: 3, to: 6, missed: 4, starts: 4, exp: 20, cost: 30, value: null, ...o });
  const list = [wk(2, ['star', 'old'], ['star'], {}), wk(3, ['star', 'old', 'new'], ['new'], { new: 15 }), wk(4, ['star', 'old', 'new', 'q1'], ['new', 'q1'], { new: 12, q1: 30 }), wk(5, ['star', 'old', 'new'], ['old'], { old: 40 }), wk(6, ['star', 'old', 'late'], ['late'], { late: 50 })];
  it('counts only starts by someone new at the same position while the other man was out', () => {
    expect(standIn(list, [spell({})], pos)).toEqual({ pid: 'new', out: 'star', from: 3, starts: 2, pts: 27, share: 0.68 }); // not the old bench back, the quarterback, or a week 6 pickup
  });
  it('nobody without a real absence to fill', () => { expect(standIn(list, [spell({ starts: 0 })], pos)).toBeUndefined(); expect(standIn(list, [spell({ from: 1 })], pos)).toBeUndefined(); });
});

describe('three-team trades that are not a circle (4.3)', () => {
  it('the calculator link sends the extra piece straight to the owner, and leaves a plain loop as it was', async () => {
    const { trioLink } = await import('../lib/tradeLinks');
    expect(trioLink(1, 2, 3, 'player:t', ['player:y'], ['player:x'], ['player:z'])).toContain('player:t~1,player:y~2,player:x~3,player:z~2');
    expect(trioLink(1, 2, 3, 'player:t', ['player:y'], ['player:x'])).toMatch(/m=player:t~1,player:y~2,player:x~3$/);
  });
});

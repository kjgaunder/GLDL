// Second website audit (Dec 22, 2026): game status, scores that agree with their margins, trade weeks, byes.
import { describe, expect, it } from 'vitest';
import { projGap, scoreLine, scorePair } from '../lib/format';
import { buildBracket, type Seeded } from '../lib/bracket';
import { weekStarted, type Game } from '../lib/model';
import { normalize, weekAt, weekStarts } from '../lib/moves';
import { noGameScores, recordBook } from '../lib/history';
import { scoreRecords } from '../lib/scoreRecords';
import type { SMatchup } from '../lib/sleeper';

describe('scores shown with a margin agree with it (item 8)', () => {
  it('adds a decimal only when whole numbers would make the margin look wrong', () => {
    expect(scoreLine(168.4, 162.9)).toMatchObject({ pair: '168.4–162.9', margin: '5.5' }); // was 168–162, margin 5
    expect(scoreLine(120, 100)).toMatchObject({ pair: '120–100', margin: '20' });
    expect(scoreLine(121.3, 98.7)).toMatchObject({ pair: '121.3–98.7', margin: '22.6' });
    expect(scoreLine(124.2, 101.1)).toMatchObject({ pair: '124–101', margin: '23' });
  });
  it('a sub-point margin shows its hundredths, and never a fake tie', () => {
    expect(scoreLine(136.16, 136.0)).toMatchObject({ pair: '136.16–136.00', margin: '0.16' }); // was 136–136, margin 0.16
    expect(scoreLine(143.0, 142.55)).toMatchObject({ margin: '0.45' });
    expect(projGap(126.4, 123.6)).toBe('2'); // shown as 126 and 124: never "by 3"
    expect(projGap(126.4, 125.6)).toBe('less than a point');
    expect(scorePair(136.16, 136.0)).toBe('136.2–136.0');
    expect(scorePair(121.3, 98.7)).toBe('121–99');
  });
});

describe('one game status everywhere (item 1)', () => {
  const seeds: Seeded[] = [];
  ['K', 'L', 'A', 'C', 'J'].forEach((k, i) => seeds.push({ key: k, div: 1, seed: i + 1, overallRank: [1, 4, 6, 7, 10][i] }));
  ['CR', 'R', 'KK', 'F', 'JT'].forEach((k, i) => seeds.push({ key: k, div: 2, seed: i + 1, overallRank: [2, 3, 5, 8, 9][i] }));
  const wk15: Record<string, [number, number]> = { 'L:A': [120, 110], 'R:KK': [100, 130], 'C:J': [90, 95], 'F:JT': [101, 99] };
  const score = (posted: boolean) => (w: number, a: string, b: string) => {
    if (w === 15) { const s = wk15[`${a}:${b}`]; return s ? { a: s[0], b: s[1], matchupVerified: true } : undefined; }
    if (w === 16) return { a: 0, b: 0, matchupVerified: posted };
    return undefined;
  };
  it('before kickoff a game is anticipated (not posted) or scheduled (posted), never live', () => {
    const notPosted = buildBracket({ seeds, startWeek: 15, currentWeek: 16, seasonComplete: false, score: score(false), started: () => false });
    const sf1 = notPosted.games.find((g) => g.id === 'sf1')!;
    expect(sf1.status).toBe('awaiting');
    expect(notPosted.games.some((g) => g.status === 'live')).toBe(false);
    const posted = buildBracket({ seeds, startWeek: 15, currentWeek: 16, seasonComplete: false, score: score(true), started: () => false });
    expect(posted.games.find((g) => g.id === 'sf1')!.status).toBe('scheduled');
    const kicked = buildBracket({ seeds, startWeek: 15, currentWeek: 16, seasonComplete: false, score: score(true), started: (w) => w === 16 });
    expect(kicked.games.find((g) => g.id === 'sf1')!.status).toBe('live');
    expect(kicked.games.find((g) => g.id === 'wc1')!.status).toBe('final');
    expect(kicked.games.find((g) => g.id === 'ch')!.status).toBe('tbd');
  });
  it('a week has kicked off once any roster has points', () => {
    const m = (points: number, pp: Record<string, number> = {}) => ({ roster_id: 1, matchup_id: null, points, players_points: pp }) as unknown as SMatchup;
    expect(weekStarted([m(0, { a: 0 }), m(0)])).toBe(false);
    expect(weekStarted([m(0, { a: 0.5 })])).toBe(true);
    expect(weekStarted([m(-2)])).toBe(true);
    expect(weekStarted(undefined)).toBe(false);
  });
});

describe('trades belong to the week they completed (item 3)', () => {
  const at = (mo: number, d: number, h = 12) => Date.UTC(2026, mo, d, h);
  const tx = (id: string, type: string, leg: number, created: number, updated?: number) => ({ transaction_id: id, type, status: 'complete', leg, created, status_updated: updated ?? created, roster_ids: [1, 2], adds: { [`p${id}`]: 2 }, drops: type === 'trade' ? { [`p${id}`]: 1 } : null, draft_picks: [] });
  // one free-agent move per week: Week 1 from Sep 10, Week 2 from Sep 16 (Wednesday), and so on
  const weekly = [tx('w1', 'free_agent', 1, at(8, 10)), tx('w2', 'free_agent', 2, at(8, 16)), tx('w3', 'free_agent', 3, at(8, 23)), tx('w4', 'free_agent', 4, at(8, 30)), tx('w5', 'free_agent', 5, at(9, 7))];
  it('finds where each week begins from the moves themselves', () => {
    const s = weekStarts(weekly);
    expect(weekAt(s, at(8, 15))).toBe(1); // Tuesday after Week 1
    expect(weekAt(s, at(8, 16))).toBe(2);
    expect(weekAt(s, at(9, 9))).toBe(5); // Friday Oct 9
  });
  it('a trade offered in Week 1 and accepted Oct 9 is a Week 5 trade (the Barkley trade)', () => {
    const ev = normalize([{ season: '2026', drafts: [], transactions: [...weekly, tx('barkley', 'trade', 1, at(8, 12), at(9, 9))] } as never]);
    const t = ev.find((e) => e.id === 'barkley')!;
    expect(t.leg).toBe(5);
    expect(t.sourceLeg).toBe(1);
    // a trade completed in the week it was offered keeps its week, and waivers are untouched
    const same = normalize([{ season: '2026', drafts: [], transactions: [...weekly, tx('quick', 'trade', 3, at(8, 24), at(8, 25))] } as never]);
    expect(same.find((e) => e.id === 'quick')!.leg).toBe(3);
    expect(same.find((e) => e.id === 'quick')!.sourceLeg).toBeUndefined();
  });
});

describe('bye weeks count for weekly scores (item 6, league decision: every team, byes too)', () => {
  const side = (rosterId: number, points: number) => ({ rosterId, key: `2026:${rosterId}`, people: [`p${rosterId}`] as never, teamName: `T${rosterId}`, points });
  const g = (id: string, week: number, a: ReturnType<typeof side>, b: ReturnType<typeof side>, type: Game['type'] = 'playoff'): Game => ({ id, season: '2026', weeks: [week], type, a, b, winner: a.points > b.points ? 'a' : 'b', final: true });
  const games = [g('wc1', 15, side(2, 120), side(3, 110)), g('wc2', 15, side(4, 100), side(5, 130)), g('sf1', 16, side(1, 150), side(2, 140)), g('sf2', 16, side(6, 101), side(5, 99))];
  const raw = { '2026': { raw: { 15: [1, 2, 3, 4, 5, 6].map((r) => ({ roster_id: r, matchup_id: [1, 6].includes(r) ? null : 1, points: r === 1 ? 187 : r === 6 ? 90 : 100, players: ['x'] })) as unknown as SMatchup[] } } };
  const teams = [1, 2, 3, 4, 5, 6].map((r) => ({ rosterId: r, key: `2026:${r}`, people: [`p${r}`] as never, teamName: `T${r}` }));
  it('finds the bye teams and their scores', () => {
    const x = noGameScores(games, raw, () => teams);
    expect(x.map((y) => [y.s.rosterId, y.s.points, y.bye])).toEqual([[1, 187, true], [6, 90, true]]);
  });
  it('a bye score can be the week’s high score in the record book', () => {
    const book = recordBook(games, [], (p) => p.join(), 10, noGameScores(games, raw, () => teams));
    expect(book['Highest single-week score'][0]).toMatchObject({ value: '187', detail: 'playoff bye week (no game)' });
    const recs = scoreRecords(games, { extra: noGameScores(games, raw, () => teams) });
    const high = recs.find((c) => c.key === 'high')!;
    expect(high.rows[0].first.rosterId).toBe(1);
    expect(high.rows[0].game).toBeUndefined();
  });
});

import { bestLineup, lineupFit, startersOf, slotList, GLDL_SLOTS } from '../lib/tradeFinder';
describe('trade ideas use GLDL’s real lineup', () => {
  // Purdy's team after a Hampton + Tuten package: strong WRs take the Flex spots, so only one RB starts
  const info: Record<string, { pos: string; ppg: number }> = {
    q1: { pos: 'QB', ppg: 20 }, purdy: { pos: 'QB', ppg: 18 }, q2: { pos: 'QB', ppg: 16 }, r1: { pos: 'RB', ppg: 15 },
    w1: { pos: 'WR', ppg: 14 }, w2: { pos: 'WR', ppg: 13 }, w3: { pos: 'WR', ppg: 12 }, w4: { pos: 'WR', ppg: 11 }, w5: { pos: 'WR', ppg: 10 }, t: { pos: 'TE', ppg: 9 },
    hampton: { pos: 'RB', ppg: 12 }, tuten: { pos: 'RB', ppg: 8 },
  };
  const nm = (id: string) => id[0].toUpperCase() + id.slice(1);
  it('fills Flex spots with whoever scores more, not a fixed count per position', () => {
    const lu = bestLineup(['r1', 'hampton', 'tuten', 'w1', 'w2', 'w3', 'w4', 't', 'q1', 'q2'], (id) => info[id]);
    expect([...lu.ids].sort()).toEqual(['hampton', 'q1', 'q2', 'r1', 't', 'w1', 'w2', 'w3', 'w4']);
    expect(lu.total).toBe(20 + 16 + 15 + 14 + 9 + 13 + 12 + 12 + 11);
  });
  it('says one RB starts and the other sits, naming who he’d have to beat', () => {
    const f = lineupFit(['q1', 'purdy', 'q2', 'r1', 'w1', 'w2', 'w3', 'w4', 'w5', 't'], ['purdy'], ['hampton', 'tuten'], (id) => info[id], nm);
    expect(f.lines.find((l) => l.id === 'hampton')!.text).toBe('Hampton would start at Flex (12.0 a game).');
    expect(f.lines.find((l) => l.id === 'tuten')!.text).toBe('Tuten would sit: the lowest starter he could replace, W4, scores 11.0 a game to his 8.0.');
    expect(f.pushed).toEqual(['w5']);
    // Superflex drops from Purdy's 18 to Q2's 16, and Hampton's 12 replaces W5's 10 in a Flex spot: no net change
    expect(f.change).toBeCloseTo(0, 5);
  });
  it('names the lineup the way people say it', () => {
    expect(slotList(GLDL_SLOTS)).toBe('QB, RB, WR, TE, 4 Flex, Superflex, K and DEF');
  });
  it('starters never number more than the lineup has spots', () => {
    const list = Object.entries(info).map(([id, v]) => ({ id: `player:${id}`, label: id, value: 1, kind: 'player' as const, pos: v.pos, ppg: v.ppg }));
    expect(startersOf(list).size).toBe(9); // QB, RB, WR, TE, 4 Flex, Superflex (no K or DEF here)
  });
});

import { tradeLenses, UNRESOLVED_SHARE } from '../lib/tradeLenses';
import { normalize as norm2, tradeTree as tree2 } from '../lib/moves';
import type { STransaction as STx2 } from '../lib/sleeper';
describe('trade lenses', () => {
  const tx = (id: string, ts: number, adds: Record<string, number> | null, drops: Record<string, number> | null, picks: STx2['draft_picks'] = [], leg = 3): STx2 =>
    ({ transaction_id: id, type: 'trade', status: 'complete', created: ts, status_updated: ts, leg, roster_ids: [], adds, drops, draft_picks: picks });
  // roster 1 sends P1 to roster 2 for roster 2's 2028 1st and player P2
  const events = norm2([{ season: '2026', drafts: [], transactions: [tx('T1', 100, { P1: 2, P2: 1 }, { P1: 1, P2: 2 }, [{ season: '2028', round: 1, roster_id: 2, previous_owner_id: 2, owner_id: 1 }])] }]);
  const tt = tree2({ events, completedDrafts: new Set() }, 'T1')!;
  const wr = [3, 4, 5, 6, 7, 8].flatMap((w) => [
    { season: '2026', week: w, roster: 1, players: ['P2'], starters: ['P2'], pp: { P2: 10 } },
    { season: '2026', week: w, roster: 2, players: ['P1'], starters: ['P1'], pp: { P1: 15 } },
  ]);
  const base = { e: tt.event, sides: tt.sides, wr, games: [], developing: () => false };
  it('reads each lens on its own and never crowns a winner while picks are a big share', () => {
    const ev = tradeLenses({ ...base, valueNow: (a) => (a.startsWith('pick') ? 3000 : a === 'player:P2' ? 2000 : 4000) });
    const by = (k: string) => ev.lenses.find((l) => l.key === k)!;
    expect(by('immediate').by.find((x) => x.roster === 2)!.v).toBe(60); // weeks 3–6
    expect(by('realized').leader).toBe(2); // 90 points to 60
    expect(by('value').leader).toBe(1); // 5,000 held to 4,000
    expect(ev.picksOut[0].share).toBeCloseTo(0.6, 5);
    expect(ev.unresolved).toBe(true);
  });
  it('settles once the unused picks are under a quarter of the value', () => {
    const ev = tradeLenses({ ...base, valueNow: (a) => (a.startsWith('pick') ? 500 : a === 'player:P2' ? 3000 : 4000) });
    expect(ev.picksOut[0].share!).toBeLessThan(UNRESOLVED_SHARE);
    expect(ev.unresolved).toBe(false);
  });
  it('keeps the trade open when the picks can’t be valued', () => {
    const ev = tradeLenses({ ...base, valueNow: () => null });
    expect(ev.lenses.find((l) => l.key === 'value')!.leader).toBeNull();
    expect(ev.unresolved).toBe(true);
  });
});

// The Dec 23, 2026 refinement: title chances for everyone still alive, running scores, dates by the calendar and safe links.
import { SAVED, savedCheck } from '../lib/diagnostics';
import { describe, expect, it } from 'vitest';
import { titleChance, titleRace } from '../lib/titleChance';
import { inDays, runLine, scoreLine } from '../lib/format';
import { known } from '../lib/query';
import { leadStory, type LeadGame } from '../lib/leadStory';
import { teamProjection as liveProjection } from '../lib/liveMore';
import { teamProjection, type LineIndex } from '../lib/weekdata';
import { starterState } from '../lib/gameday';
import { tradeStory, type TellSide } from '../lib/tradeStory';
import { startedByWeek, type TradeEval } from '../lib/tradeLenses';
import type { SMatchup } from '../lib/sleeper';
import type { SeasonData } from '../lib/model';
import type { HGame, HSide } from '../pages/homeWeek';

const side = (id: string, proj: number | null, pct: number | null): HSide => ({ t: { key: id, people: [id] } as unknown as HSide['t'], pts: null, proj, pct, left: null, on: 0 });
const game = (label: string, a: HSide, b: HSide): HGame => ({ id: label + a.t.key, label, type: 'playoff', status: 'scheduled', a, b, to: '/', mine: false });

describe('who wins it', () => {
  const semis = [game('Semifinal, Division 1', side('kyle-gaunder', 172, 0.74), side('alex-warman', 149, 0.26)), game('Semifinal, Division 2', side('creighton-lee', 152, 0.25), side('ryan-gaunder', 176, 0.75)), game('Fifth-place game', side('lucas-meyer', 153, 0.49), side('kyle-krager', 154, 0.51))];
  it('gives every semifinalist a chance, and they add up to one', () => {
    const r = titleRace(semis); expect(r).toHaveLength(4);
    expect(r.reduce((s, x) => s + x.pct, 0)).toBeCloseTo(1, 6);
    expect(r.every((x) => x.pct < x.reach)).toBe(true);
    expect(r.map((x) => x.pct)).toEqual([...r.map((x) => x.pct)].sort((a, b) => b - a));
  });
  it('is the same number as the Your team box', () => { const r = titleRace(semis), me = titleChance({} as never, semis, 'kyle-gaunder')!; expect(me.pct).toBe(r.find((x) => x.t.key === 'kyle-gaunder')!.pct); });
  it('is just the two of them once the Championship is set', () => { const r = titleRace([game('Championship', side('a', 150, 0.4), side('b', 160, 0.6)), game('Third-place game', side('c', 150, 0.5), side('d', 150, 0.5))]); expect(r.map((x) => x.t.key)).toEqual(['b', 'a']); });
  it('stays empty without projections, before the semifinals, or for a team that is out', () => {
    expect(titleRace([game('Semifinal, Division 1', side('a', null, null), side('b', 150, null)), semis[1]])).toEqual([]);
    expect(titleRace([game('Wild Card, Division 1', side('a', 150, 0.5), side('b', 150, 0.5))])).toEqual([]);
    expect(titleChance({} as never, semis, 'lucas-meyer')).toBeNull();
  });
});

describe('a score that is still moving', () => {
  it('stays whole, with a gap that matches the two numbers shown', () => {
    expect(runLine(85.7, 133.5)).toMatchObject({ a: '86', b: '134', margin: '48' });
    expect(runLine(160.88, 135.45)).toMatchObject({ a: '161', b: '135', margin: '26' });
  });
  it('shows the hundredths when the lead is under a point', () => { expect(runLine(135.68, 135.45)).toMatchObject({ margin: '0.23' }); expect(runLine(135.68, 135.45)).toEqual(scoreLine(135.68, 135.45)); });
});

describe('how far off a date is', () => {
  const at = (s: string) => Date.parse(s);
  it('goes by the calendar in league time, not by hours', () => {
    expect(inDays(at('2026-12-24T20:15:00-05:00'), at('2026-12-23T08:00:00-05:00'))).toBe('tomorrow');
    expect(inDays(at('2026-12-24T20:15:00-05:00'), at('2026-12-24T00:10:00-05:00'))).toBe('today');
    expect(inDays(at('2026-12-31T20:15:00-05:00'), at('2026-12-23T23:59:00-05:00'))).toBe('in 8 days');
  });
});

describe('links with a value that isn’t real', () => {
  it('fall back once the list is known, and are trusted until then', () => { expect(known('2024', ['2026', '2025', '2024'])).toBe('2024'); expect(known('1999', ['2026'])).toBeUndefined(); expect(known('2024', undefined)).toBe('2024'); expect(known(null, ['2026'])).toBeUndefined(); });
});

describe('one live projection for the whole site', () => {
  const idx = new Map([['1', { pts: 20 }], ['2', { pts: 15 }], ['3', { pts: 10 }], ['DAL', { pts: 8 }]]) as unknown as LineIndex;
  const m = { roster_id: 1, matchup_id: 1, points: 34, starters: ['1', '2', '3', 'DAL'], starters_points: [25, 9, 0, 0], players_points: { 1: 25, 2: 9, 3: 0, DAL: 0 } } as unknown as SMatchup;
  const state = (p: string) => (p === '1' ? 'done' as const : p === '2' ? 'playing' as const : 'to play' as const);
  it('counts what a player in the middle of his game still has coming, the same way GLDL LIVE does', () => {
    // done: his 25; playing: 9 now and 6 to come; to play: 10 and 8
    expect(teamProjection(m, idx, true, false, state).projected).toBe(34 + 6 + 10 + 8);
    expect(liveProjection({ r: 1, m: 1, p: 34, s: ['1', '2', '3', 'DAL'], pp: { 1: 25, 2: 9, 3: 0, DAL: 0 } } as never, (p) => idx.get(p)?.pts, state).final).toBe(58);
  });
  it('knows whose games are on from the schedule, and counts a bye as done', () => {
    const f = starterState({ 1: { team: 'KC' }, 2: { team: 'DAL' }, 3: { team: 'NYJ' }, 4: { team: null } } as never, new Map([['KC', 'done'], ['DAL', 'live'], ['NYJ', 'pre']]))!;
    expect([f('1'), f('2'), f('3'), f('4'), f('DAL')]).toEqual(['done', 'playing', 'to play', 'done', 'playing']);
    expect(starterState(undefined, new Map([['KC', 'done']]))).toBeUndefined(); expect(starterState({}, new Map())).toBeUndefined();
  });
});

describe('the homepage story follows the game', () => {
  const T = (rosterId: number, p: string) => ({ rosterId, key: `r${rosterId}`, people: [p], teamName: p, division: 1, wins: 11, losses: 3, ties: 0, pf: 2000 - rosterId, pa: 1800 });
  const cur = { season: '2026', teams: [T(7, 'kyle-gaunder'), T(1, 'alex-warman')], league: { settings: {} } } as unknown as SeasonData;
  const lead = (g: Partial<LeadGame>, me = 'kyle-gaunder') => leadStory({ cur, games: [], every: [], week: 16, me, next: [{ a: 7, b: 1, label: 'Semifinal, Division 1', type: 'playoff', state: 'live', pct: 0.97, pts: [110.55, 64.46], proj: [200, 149], left: [7, 5], to: '/', ...g }] })!;
  it('says who leads, by the gap between the two numbers shown, and what is left', () => {
    const l = lead({}); expect(l.head).toBe('Up 47 with seven left to play'); expect(l.text).toBe('Kyle Gaunder leads Alex Warman in the semifinals, with a 97% chance to win from here. Alex has five left.');
    const d = lead({}, 'alex-warman'); expect(d.head).toBe('Down 47 with five left to play'); expect(d.text).toContain('trails Kyle Gaunder in the semifinals, with a 3% chance');
    expect(lead({ left: [0, 2] }).head).toBe('Up 47, nobody left to play'); expect(lead({ pct: 1, left: [0, 0] }).text).toContain('>99%');
  });
  it('says what the result means once it is over', () => {
    const w = lead({ state: 'final', pct: 1, left: null }); expect(w.head).toBe('On to the Championship'); expect(w.text).toContain('beat Alex Warman'); expect(w.text).toContain('for $875');
    const l = lead({ state: 'final', pct: 1, left: null }, 'alex-warman'); expect(l.head).toBe('Out in the semifinals'); expect(l.text).toContain('third-place game is next, for $125');
    expect(lead({ label: 'Championship', state: 'final', pct: 1 }).head).toBe('That’s the title');
  });
  it('still looks ahead before kickoff', () => { const l = lead({ state: 'scheduled', pts: null, pct: 0.74 }); expect(l.head).toBe('One win from the Championship'); expect(l.text).toContain('as a 74% favorite'); });
});

describe('a trade in one paragraph', () => {
  const ev = (o: { value?: [number, number]; out?: { roster: number; assets: string[]; value: number; share: number | null }[]; open?: boolean }): TradeEval => ({ lenses: [{ key: 'value', label: '', purpose: '', unit: 'value', by: [{ roster: 1, v: o.value?.[0] ?? null }, { roster: 2, v: o.value?.[1] ?? null }], leader: o.value && Math.abs(o.value[0] - o.value[1]) >= 100 ? (o.value[0] > o.value[1] ? 1 : 2) : null }], unresolved: !!o.open, picksOut: o.out ?? [] });
  const S = (p1: number, p2: number, t1: [number, number] = [1000, 1000]): TellSide[] => [{ roster: 1, name: 'Kyle G.', joint: false, points: p1, then: t1 }, { roster: 2, name: 'Curtis & Josiah', joint: true, points: p2, then: [t1[1], t1[0]] }];
  it('says who has had more from it, on both counts, without naming a winner', () => {
    const t = tradeStory(ev({ value: [5000, 900] }), S(800, 200, [2000, 5000]), String);
    expect(t.head).toBe('More for Kyle G. so far'); expect(t.text).toBe('The market liked Curtis & Josiah’s side that day, by 3,000. Kyle G. has had more points from it, counting later trades (800 to 200), and more left from it today (5,000 to 900 in trade value).'); expect(t.text).not.toMatch(/won|winner/);
  });
  it('keeps points and value apart when they disagree', () => { const t = tradeStory(ev({ value: [100, 4000] }), S(800, 200), String); expect(t.head).toBe('Points for Kyle G., value for Curtis & Josiah'); expect(t.text).toContain('Curtis & Josiah have more left from it today'); expect(t.text).toContain('close to even that day'); });
  it('stays open while unused picks are a big part of it, and counts the ones still to come', () => {
    const t = tradeStory(ev({ value: [2716, 2207], open: true, out: [{ roster: 1, assets: ['a first'], value: 2716, share: 1 }] }), S(0, 64), String); expect(t.head).toBe('Still open'); expect(t.text).toContain('Kyle G.’s side (a first), so it can still swing');
    expect(tradeStory(ev({ value: [9000, 100], out: [{ roster: 1, assets: ['a', 'b'], value: 300, share: 0.03 }] }), S(10, 0), String).text).toContain('Two picks from it are still to come');
  });
  it('says so when nothing separates them, or nothing is priced', () => { expect(tradeStory(ev({}), S(5, 5), String)).toEqual({ head: 'About even so far', text: 'The market had it close to even that day. Nobody has gotten clearly more from it so far.' }); expect(tradeStory(ev({}), S(5, 5).map(({ then: _then, ...x }) => x), String).text).not.toContain('market'); });
});

describe('points from a trade', () => {
  const st = (season: string, leg: number, ts: number) => ({ season, leg, ts });
  const wr = [1, 2, 3, 4, 5].map((week) => ({ season: '2026', week, roster: 1, players: ['p'], starters: ['p'], pp: { p: 10 } }));
  it('counts the week he left, once, and nothing after; an offseason cut counts nothing that season', () => {
    const gone = (leg: number) => [{ asset: 'player:p', holder: 1, since: st('2026', 2, 1), outcome: { kind: 'dropped', event: { ...st('2026', leg, 9), id: 'x', kind: 'free_agent', legs: [] } }, sharedWith: 0 }] as never;
    const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    expect(sum(startedByWeek(wr, 1, gone(4)))).toBe(30); expect(sum(startedByWeek(wr, 1, [...gone(4) as never[], ...gone(4) as never[]] as never))).toBe(30); expect(sum(startedByWeek(wr, 1, gone(0)))).toBe(0);
  });
});

describe('the database tables the site only reads', () => {
  const [live, hist] = SAVED;
  it('says so when they work, with the last day saved', () => {
    expect(savedCheck(live, { data: [{}], error: null }, 'Dec 21')).toMatchObject({ ok: 'ok', text: 'Working: scores saved during games. Last saved Dec 21.' });
    expect(savedCheck(hist, { data: [], error: null }).text).toContain('Nothing saved yet');
  });
  it('gives the one line to run when the site isn’t allowed to read one, and the file when it isn’t there', () => {
    expect(savedCheck(hist, { data: null, error: { code: '42501', message: 'permission denied for table history_snapshots' } }).text).toContain('grant select on public.history_snapshots to anon, authenticated;');
    expect(savedCheck(live, { data: null, error: { code: 'PGRST205', message: 'Could not find the table' } }).text).toContain('supabase/UPDATE-6-LIVE.sql');
  });
});

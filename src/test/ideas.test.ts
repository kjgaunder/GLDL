// Dec 2026 ideas round: lineup check, punishment watch, picks baseline and upsets, new trivia questions.
import { describe, it, expect } from 'vitest';
import { issueSentence, kickOf, lineupIssues } from '../lib/lineupCheck';
import { daysLeft, punishmentWatch } from '../lib/punishment';
import { chalkScore, upsetOf } from '../lib/picks';
import { makeQuiz } from '../lib/trivia';
import type { Game, Side } from '../lib/model';
import type { SPlayer } from '../lib/sleeper';
import type { HistSeason } from '../data/history';
import type { MoveEvent } from '../lib/moves';

const P = (id: string, team: string | null, injury_status?: string): SPlayer => ({ player_id: id, full_name: `Player ${id}`, team, injury_status } as SPlayer);
const side = (rosterId: number, points: number, people = [`p${rosterId}`]): Side => ({ rosterId, key: `2026:${rosterId}`, people: people as Side['people'], teamName: `Team ${rosterId}`, points });
const game = (week: number, a: Side, b: Side, opts: Partial<Game> = {}): Game => ({ id: `g${week}-${a.rosterId}-${b.rosterId}`, season: '2026', weeks: [week], type: 'regular', a, b, final: true, winner: a.points > b.points ? 'a' : b.points > a.points ? 'b' : 'tie', ...opts });

describe('lineup check', () => {
  const players = { '1': P('1', 'MIN', 'Out'), '2': P('2', 'PIT'), '3': P('3', 'KC', 'Doubtful'), '4': P('4', null), '5': P('5', 'BUF', 'Questionable') };
  const kicks = [{ home: 'MIN', away: 'GB', when: '2026-12-27T18:00:00Z', source: 'espn' as const }, { home: 'KC', away: 'LV', when: '2026-12-25T21:30:00Z', source: 'espn' as const }, { home: 'BUF', away: 'NYJ', when: '2026-12-27T18:00:00Z', source: 'espn' as const }];
  const now = Date.parse('2026-12-24T12:00:00Z');
  it('flags an empty spot, a starter who is out, on bye, doubtful or without a team, and leaves questionable alone', () => {
    const issues = lineupIssues({ starters: ['1', '0', '2', '3', '4', '5'], slots: ['QB', 'RB', 'WR', 'TE', 'FLEX', 'SUPER_FLEX'], players, kick: kickOf(kicks), now });
    expect(issues.map((x) => [x.slot, x.kind])).toEqual([['QB', 'out'], ['RB', 'empty'], ['WR', 'bye'], ['TE', 'doubtful'], ['FLEX', 'noteam']]);
    expect(issueSentence(issues, (p) => `Player ${p}`)).toBe('Your RB spot is empty, Player 1 is out and Player 2 is on bye, plus 2 more.');
  });
  it('skips a starter whose game has already started, and calls nobody on bye without a schedule', () => {
    expect(lineupIssues({ starters: ['3'], slots: ['TE'], players, kick: kickOf(kicks), now: Date.parse('2026-12-26T00:00:00Z') })).toEqual([]);
    expect(lineupIssues({ starters: ['2'], slots: ['WR'], players, kick: kickOf(undefined), now })).toEqual([]);
  });
  it('with only dates from Sleeper, still finds byes but never treats a game as started', () => {
    const k = kickOf([{ home: 'MIN', away: 'GB', when: '2026-12-27T18:00:00Z', source: 'sleeper' }]);
    expect(k('MIN')).toBe('game'); expect(k('PIT')).toBeNull();
  });
});

describe('punishment watch', () => {
  const hist = { season: '2026', punishment: 'Sign up for and run in a 5K', champions: [], standings: [] } as unknown as HistSeason;
  const o1 = game(15, side(7, 90), side(10, 80), { type: 'consolation', label: 'Toilet Bowl opening round · Division 1' });
  const o2 = game(15, side(8, 70), side(9, 95), { type: 'consolation', label: 'Toilet Bowl opening round · Division 2' });
  it('nobody is at risk before the Toilet Bowl starts', () => {
    expect(punishmentWatch('2026', [game(14, side(1, 100), side(2, 90))], hist, {})).toBeNull();
  });
  it('the opening round: all four teams are in danger', () => {
    const w = punishmentWatch('2026', [{ ...o1, final: false, winner: null }, { ...o2, final: false, winner: null }], hist, {})!;
    expect(w.atRisk.map((x) => [x.people[0], x.stage])).toEqual([['p7', 'opening'], ['p10', 'opening'], ['p8', 'opening'], ['p9', 'opening']]);
    expect(w.dueLabel).toBe('June 30, 2027');
  });
  it('after the opening round, its two losers meet in the Final', () => {
    const w = punishmentWatch('2026', [o1, o2], hist, {})!;
    expect(w.atRisk.map((x) => [x.people[0], x.stage])).toEqual([['p10', 'final'], ['p8', 'final']]);
  });
  it('once decided, the loser owes it until an official marks it done', () => {
    const owed = { ...hist, bottom: { label: 'Toilet Bowl loser', people: ['p8'] } } as unknown as HistSeason;
    const w = punishmentWatch('2026', [o1, o2], owed, { '2026': { done: true, date: '2027-05-01' } })!;
    expect(w.loser).toEqual(['p8']); expect(w.atRisk).toEqual([]); expect(w.status?.done).toBe(true);
    expect(daysLeft(w, Date.parse('2027-06-29T12:00:00Z'))).toBe(2);
  });
});

describe('picks baseline and upsets', () => {
  const games = [game(1, side(1, 120), side(2, 90)), game(1, side(3, 100), side(4, 110)), game(2, side(1, 80), side(4, 100)), game(2, side(2, 130), side(3, 90))];
  it('always picking the better record: week 2 favorites are team 1 (1–0) and team 3 vs 2 by points', () => {
    // team 1 (1-0) vs team 4 (1-0): equal records, team 1 has more points → picks 1, loses; team 2 (0-1, 90) vs team 3 (0-1, 100) → picks 3, loses
    expect(chalkScore(games, '2026', [2])).toEqual({ right: 0, decided: 2 });
  });
  it('an upset is a winner a third of pickers or fewer took', () => {
    const picks = [{ game: '1-4', pick: 1 }, { game: '1-4', pick: 1 }, { game: '1-4', pick: 4 }, { game: '2-3', pick: 3 }, { game: '2-3', pick: 3 }];
    const u = upsetOf(picks, games.filter((g) => g.weeks[0] === 2))!;
    expect([u.side.rosterId, u.count, u.total]).toEqual([4, 1, 3]);
  });
});

describe('new trivia questions', () => {
  const name = (p: string[]) => p.join(' & ');
  const ev = (id: string, season: string, kind: MoveEvent['kind'], legs: MoveEvent['legs'], draft?: MoveEvent['draft']): MoveEvent => ({ id, season, leg: 1, ts: 1, kind, legs, draft } as MoveEvent);
  const events: MoveEvent[] = [
    ev('t1', '2026', 'trade', [{ asset: 'player:1', from: 1, to: 2 }, { asset: 'player:2', from: 2, to: 1 }]),
    ev('t2', '2026', 'trade', [{ asset: 'player:3', from: 1, to: 3 }]),
    ev('t3', '2026', 'trade', [{ asset: 'player:4', from: 1, to: 4 }]),
    ev('d1', '2026', 'draft', [{ asset: 'player:900', from: null, to: 5 }], { round: 1, pickNo: 1, slot: 1, pick: 'pick:x' as never }),
    ev('d2', '2026', 'draft', [{ asset: 'player:901', from: null, to: 6 }], { round: 1, pickNo: 2, slot: 2, pick: 'pick:y' as never }),
    ev('d3', '2026', 'draft', [{ asset: 'player:902', from: null, to: 7 }], { round: 1, pickNo: 3, slot: 3, pick: 'pick:z' as never }),
  ];
  const games = [game(1, side(1, 100), side(2, 90)), game(2, side(1, 100), side(2, 90)), game(3, side(2, 100), side(1, 90))];
  const team = (_s: string, rid: number) => [`p${rid}`] as never;
  const input = { rows: [], games, name, events, team, player: (pid: string) => `Player ${pid}` };
  it('every question has its right answer among the options, and the same seed gives the same set', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) for (const q of makeQuiz(input as never, seed, 8)) {
      expect(q.options[q.answer]).toBeTruthy(); expect(new Set(q.options).size).toBe(q.options.length);
      seen.add(q.id.split('-')[0]);
      if (q.id === 'trades-2026') expect(q.options[q.answer]).toBe('p1');
      if (q.id === 'first-2026') expect(q.options[q.answer]).toBe('Player 900');
      if (q.id.startsWith('h2h-')) expect(q.options[q.answer]).toBe('p1');
    }
    expect([...seen]).toEqual(expect.arrayContaining(['trades', 'first', 'h2h']));
    expect(makeQuiz(input as never, 7, 8)).toEqual(makeQuiz(input as never, 7, 8));
  });
});

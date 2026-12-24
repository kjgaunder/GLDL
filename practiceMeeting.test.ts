import { describe, expect, it } from 'vitest';
import * as PM from '../lib/practiceMeeting';

const teams: PM.PracticeTeam[] = [
  ...Array.from({ length: 9 }, (_, i) => ({ id: `t${i + 1}`, label: `T${i + 1}`, people: [{ id: `m${i + 1}`, name: `M${i + 1}` }] })),
  { id: 'duo', label: 'A & B', people: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] },
];
const everyone = teams.flatMap((t) => t.people.map((p) => p.id));
const voteAll = (s: PM.PracticeState, id: string, pick: (i: number) => 'a' | 'b') => teams.reduce((x, t, i) => PM.castVote(PM.voteAs(x, t.people[0].id), teams, id, pick(i)), s);

describe('practice meeting: the same rules as the real night, on this device only', () => {
  it('a rule needs six Pass votes; totals stay hidden until the vote is closed', () => {
    let s = PM.setBallot(PM.newPractice(teams), 'b1', 'open');
    s = voteAll(s, 'b1', (i) => (i < 6 ? 'a' : 'b'));
    const open = PM.ballotRows(s, teams).find((b) => b.id === 'b1')!;
    expect([open.teams_voted, open.result]).toEqual([10, null]);
    s = PM.closeBallot(s, 'b1');
    expect(PM.ballotRows(s, teams).find((b) => b.id === 'b1')!.result).toMatchObject({ a: 6, b: 4, outcome: 'passed' });
    let f = PM.setBallot(PM.newPractice(teams), 'b2', 'open');
    f = PM.closeBallot(voteAll(f, 'b2', (i) => (i < 5 ? 'a' : 'b')), 'b2');
    expect(f.ballots.find((b) => b.id === 'b2')!.result).toMatchObject({ a: 5, b: 5, outcome: 'failed' });
  });
  it('one vote a team: co-managers share it, and a closed or unopened vote takes none', () => {
    let s = PM.newPractice(teams);
    expect(() => PM.castVote(s, teams, 'b1', 'a')).toThrow('not open');
    s = PM.castVote(PM.voteAs(PM.setBallot(s, 'b1', 'open'), 'a'), teams, 'b1', 'a');
    expect(() => PM.castVote(PM.voteAs(s, 'b'), teams, 'b1', 'b')).toThrow('already voted');
    expect(PM.ballotRows(PM.voteAs(s, 'b'), teams)[0].my_team_voted).toBe(true);
  });
  it('two options: six wins, 5–5 is a coin flip, anything else is no decision', () => {
    const open = PM.setBallot(PM.newPractice(teams), 'b3', 'open');
    expect(PM.closeBallot(voteAll(open, 'b3', (i) => (i < 3 ? 'a' : 'b')), 'b3').ballots[2].result).toMatchObject({ outcome: 'b', coin_flip: null });
    expect(PM.closeBallot(voteAll(open, 'b3', (i) => (i < 5 ? 'a' : 'b')), 'b3', () => 0.9).ballots[2].result).toMatchObject({ outcome: 'b', coin_flip: 'b' });
    const part = teams.slice(0, 8).reduce((x, t, i) => PM.castVote(PM.voteAs(x, t.people[0].id), teams, 'b3', i < 4 ? 'a' : 'b'), open);
    expect(PM.closeBallot(part, 'b3').ballots[2].result).toMatchObject({ outcome: 'no_decision' });
  });
  it('punishment: three votes each, top three advance, one is voted out, Madden decides', () => {
    let s = PM.startRound1(PM.newPractice(teams));
    expect(PM.punishmentRow(PM.newPractice(teams))).toBeNull();
    expect(() => PM.castPunishment(s, ['p1', 'p1', 'p2'])).toThrow('different');
    expect(() => PM.castPunishment(s, ['p1'])).toThrow('exactly 3');
    for (const m of everyone) s = PM.castPunishment(PM.voteAs(s, m), ['p1', 'p2', 'p3']);
    expect(() => PM.castPunishment(s, ['p1', 'p2', 'p3'])).toThrow('already voted');
    expect(PM.punishmentRow(s)!.voters).toEqual({ 1: 11 }); // all eleven managers, and no running tally while the round is open
    expect(PM.punishmentRow(s)!.round.tally).toBeUndefined();
    s = PM.advancePunishment(s);
    expect([s.pun.stage, [...s.pun.advanced].sort()]).toEqual(['round2', ['p1', 'p2', 'p3']]);
    for (const m of everyone) s = PM.castPunishment(PM.voteAs(s, m), [m === 'm1' ? 'p1' : 'p2']);
    s = PM.advancePunishment(s);
    expect([s.pun.stage, s.pun.eliminated, [...s.pun.finalists].sort()]).toEqual(['round3', 'p2', ['p1', 'p3']]);
    const [t1, t2] = Object.values(s.pun.nfl_teams!); expect(t1).not.toBe(t2);
    expect(() => PM.maddenWinner(s, 'p2')).toThrow();
    s = PM.maddenWinner(s, 'p3');
    expect([s.pun.stage, s.pun.winner]).toEqual(['done', 'p3']);
  });
  it('a tie at the cut is drawn at random and written down', () => {
    let s = PM.startRound1(PM.newPractice(teams));
    for (const m of everyone) s = PM.castPunishment(PM.voteAs(s, m), m < 'm5' || m === 'a' || m === 'b' ? ['p1', 'p2', 'p3'] : ['p1', 'p2', 'p4']);
    const n = PM.advancePunishment(s, () => 0);
    expect(n.pun.advanced.slice(0, 2)).toEqual(['p1', 'p2']);
    expect(n.pun.advanced).toHaveLength(3);
  });
  it('the schedule reveals a week at a time, and a practice schedule has every team once a week', () => {
    const s = PM.newPractice(teams);
    expect(s.weeks).toHaveLength(14);
    for (const w of s.weeks) expect(new Set(w.flat()).size).toBe(10);
    expect(PM.revealWeeks(PM.revealWeeks(s, 1), 99).revealedWeeks).toBe(14);
  });
  it('"everyone else votes at random" fills open votes without touching yours', () => {
    let s = PM.setBallot(PM.newPractice(teams), 'b1', 'open');
    s = PM.castVote(s, teams, 'b1', 'a');
    s = PM.fillRest(PM.startRound1(s), teams);
    expect([Object.keys(s.ballots[0].choices).length, s.ballots[0].choices.t1, Object.keys(s.pun.votes[1]).length, s.as]).toEqual([10, 'a', 11, 'm1']);
  });
});

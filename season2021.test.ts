import { describe, expect, it } from 'vitest';
import { form21, rebuild2021 } from '../lib/season2021';

const P: Record<string, Record<number, number | null>> = { q: { 1: 20, 2: 10, 3: 30 }, q2: { 1: 5, 2: 40, 3: 2 }, r: { 1: 8, 2: null, 3: 12 }, r2: { 1: 3, 2: 9, 3: 1 }, z: { 1: 7, 2: 7, 3: 7 } };
const pts = (w: number, pid: string) => P[pid]?.[w] ?? null, posOf = (pid: string) => [pid.startsWith('q') ? 'QB' : 'RB'];
const teams = [{ rid: 1, people: ['a'], players: ['q', 'q2', 'r', 'r2'] }, { rid: 2, people: ['b'], players: ['z'] }], slots = ['QB', 'RB', 'BN'];

describe('the 2021 season, reconstructed', () => {
  it('starts whoever was projected highest that week, and scores what he really did', () => {
    const proj = (w: number, pid: string) => ({ q: 18, q2: w === 2 ? 25 : 12, r: w === 2 ? 0 : 10, r2: 6 }[pid] ?? null);
    const R = rebuild2021({ teams, slots, weeks: [1, 2, 3], pts, proj, posOf }), t = R.teams.find((x) => x.rid === 1)!;
    expect(t.weeks.map((w) => w.starters.map((s) => s.pid))).toEqual([['q', 'r'], ['q2', 'r2'], ['q', 'r']]); // the week-2 projections flip both spots
    expect(t.weeks.map((w) => w.total)).toEqual([28, 49, 42]);
    expect([t.total, R.byProjection, R.byForm, R.skipped]).toEqual([119, 3, 0, []]);
    expect(t.top[0]).toEqual({ pid: 'q', pts: 50, starts: 2 });
  });
  it('with no projections it starts whoever had been scoring, and leaves out a week with nothing to go on', () => {
    const R = rebuild2021({ teams, slots, weeks: [1, 2, 3], pts, proj: () => null, posOf }), t = R.teams.find((x) => x.rid === 1)!;
    expect(R.skipped).toEqual([1]); // before anyone has played there is no honest way to pick starters
    expect(t.weeks.map((w) => [w.w, w.by, w.starters.map((s) => s.pid)])).toEqual([[2, 'form', ['q', 'r']], [3, 'form', ['q2', 'r']]]);
    expect(t.weeks[0].total).toBe(10); // r didn't play in week 2: he was started on form and scored nothing
  });
  it('form is the last three games he played, skipping weeks he missed', () => {
    expect(form21(pts, [1, 2, 3], 3, 'r')).toBe(8);
    expect(form21(pts, [1, 2, 3], 1, 'q')).toBeNull();
  });
  it('an empty spot scores nothing, and teams come out ordered by estimated points', () => {
    const R = rebuild2021({ teams, slots, weeks: [1], pts, proj: (_w, pid) => (pid === 'z' ? 5 : pid === 'q' ? 9 : null), posOf });
    expect(R.teams.map((t) => [t.rid, t.total])).toEqual([[1, 20], [2, 7]]);
    expect(R.teams[1].weeks[0].starters).toEqual([{ slot: 'QB', pid: null, pts: 0 }, { slot: 'RB', pid: 'z', pts: 7 }]);
  });
});

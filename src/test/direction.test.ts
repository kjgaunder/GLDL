import { describe, expect, it } from 'vitest';
import { direction } from '../lib/direction';

describe('which way a team is headed', () => {
  const d = (win: number, long: number, picks: number, young: number, coreAge = 26) => direction({ n: 10, win, long, picks, young, coreAge }).key;
  it('calls a weak team with picks a rebuild, never a reset (league note, Dec 2026)', () => {
    expect(d(8, 8, 1, 3)).toBe('rebuild'); expect(d(9, 9, 2, 10)).toBe('rebuild');
    expect(direction({ n: 10, win: 9, long: 9, picks: 2, young: 10 })).toMatchObject({ label: 'Rebuilding', cls: 'plum', side: 'build' });
  });
  it('keeps "Needs a reset" for teams short on everything', () => { expect(d(10, 10, 10, 8)).toBe('reset'); expect(d(10, 10, 5, 8)).toBe('early'); });
  it('sorts the top and the middle', () => {
    expect(d(1, 1, 4, 4)).toBe('favorite'); expect(d(2, 8, 9, 9, 29)).toBe('aging'); expect(d(4, 4, 8, 6)).toBe('contender'); expect(d(3, 7, 7, 9)).toBe('aging');
    expect(d(5, 3, 6, 1)).toBe('emerging'); expect(d(6, 5, 5, 5)).toBe('fringe'); expect(d(6, 7, 2, 6)).toBe('retool'); expect(d(7, 7, 9, 7)).toBe('middle');
  });
  it('says why in plain words', () => { expect(direction({ n: 10, win: 8, long: 8, picks: 1, young: 3 }).why).toBe('8th in win-now strength, 8th long term, 1st in draft picks and 3rd in young talent.'); });
});

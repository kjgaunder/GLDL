import { describe, expect, it } from 'vitest';
import { verdict } from '../pages/CouldIHaveWon';

const base = { name: 'Alex', champion: false, titleMove: null, playoffMove: null, made: false, ti: 0, po: 0, sims: 10000 };
describe('could I have won the championship: the plain answer never claims more than the numbers show', () => {
  it('the champion did', () => expect(verdict({ ...base, champion: true, ti: 2400 }).answer).toBe('He did.'));
  it('one move that wins the title is a yes', () => { const v = verdict({ ...base, titleMove: 'One different starter: X (Week 16). Wins the title.', ti: 300 }); expect(v.answer).toBe('Yes, with one change.'); expect(v.text).toContain('3%'); });
  it('a schedule that wins it one time in ten or more is a yes on a different schedule', () => { const v = verdict({ ...base, ti: 1500, po: 6000 }); expect(v.answer).toBe('Yes, on a different schedule.'); expect(v.text).toContain('15%'); expect(v.text).toContain('60%'); });
  it('a move that only gets further says so, and does not promise a title', () => expect(verdict({ ...base, playoffMove: 'One different waiver pickup: Y (Week 3). Makes the playoffs.', ti: 200 }).answer).toBe('Not the title, but further.'));
  it('nothing that changes anything is a no', () => { expect(verdict({ ...base, ti: 40 }).answer).toBe('Not this year.'); expect(verdict({ ...base, ti: 40 }).text).toContain('under 1%'); });
  it('without the 10,000 schedules it only speaks about moves', () => expect(verdict({ ...base, sims: 0 }).text).not.toContain('10,000'));
});

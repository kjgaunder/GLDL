import { describe, expect, it } from 'vitest';
import { PACE, spinTimes } from '../components/LotteryStage';

describe('the draw is slow enough to watch', () => {
  it('the drum spins fast, slows down, and has stopped half a second before the reveal', () => {
    const t = spinTimes(PACE.ticket), gaps = t.slice(1).map((x, i) => x - t[i]);
    expect(t[0]).toBe(0);
    expect(t[t.length - 1]).toBeLessThan(PACE.ticket - 400);
    expect(gaps[gaps.length - 1]).toBeGreaterThan(gaps[0] * 3); // the last numbers hang far longer than the first
    expect(t.length).toBeGreaterThan(15);
  });
  it('one pick takes about nine seconds, the last two about twelve (it used to be 1.4 and 3)', () => {
    expect(PACE.ticket + PACE.beat + PACE.names).toBeGreaterThanOrEqual(9000);
    expect(PACE.ticket + PACE.beat + PACE.lastNames).toBeGreaterThanOrEqual(11000);
  });
});

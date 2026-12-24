import { describe, expect, it } from 'vitest';
import { addBall, ballRadius, countIn, drain, exitPoint, hold, makeMachine, nearestBall, PACE, snapshot, step } from '../lib/lotteryMachine';
import { seeded } from '../lib/mockDraft';

// a full drum: four picks with 14, 13, 13 and 11 entries, the way a real GLDL lottery starts
const ENTRIES = [14, 13, 13, 11];
function loaded(seed = 3) {
  const rng = seeded(seed), m = makeMachine(51);
  ENTRIES.forEach((n, p) => { for (let i = 0; i < n; i++) { addBall(m, p, rng); step(m, 0.05, 0, rng); } });
  for (let i = 0; i < 180; i++) step(m, 1 / 60, 0, rng); // three seconds to settle
  return { m, rng };
}
const inside = (m: ReturnType<typeof makeMachine>) => m.balls.filter((b) => b.state === 'in').every((b) => Math.hypot(b.x, b.y) <= 1 - m.r + 1e-6);

describe('the lottery machine', () => {
  it('holds one ball per entry, all inside the glass, resting at the bottom once it settles', () => {
    const { m } = loaded();
    expect(m.balls.length).toBe(51); expect(ENTRIES.map((_, p) => countIn(m, p))).toEqual(ENTRIES);
    expect(inside(m)).toBe(true);
    const speed = m.balls.reduce((s, b) => s + Math.hypot(b.vx, b.vy), 0) / 51, mid = m.balls.reduce((s, b) => s + b.y, 0) / 51;
    expect(speed).toBeLessThan(0.5); expect(mid).toBeGreaterThan(0.15); // y grows downward: the pile is in the lower half
    // no two balls sit on top of each other
    let worst = Infinity; m.balls.forEach((a, i) => m.balls.forEach((b, j) => { if (j > i) worst = Math.min(worst, Math.hypot(a.x - b.x, a.y - b.y)); }));
    expect(worst).toBeGreaterThan(m.r * 1.5);
  });
  it('the blower throws the balls around the whole drum without one escaping', () => {
    const { m, rng } = loaded(); let top = 0, fast = 0;
    for (let i = 0; i < 300; i++) { step(m, 1 / 60, 1, rng); expect(inside(m)).toBe(true); top = Math.max(top, m.balls.filter((b) => b.y < -0.3).length); fast += m.balls.reduce((s, b) => s + Math.hypot(b.vx, b.vy), 0) / 51; }
    expect(top).toBeGreaterThan(5); // balls reach the top third
    expect(fast / 300).toBeGreaterThan(0.6); // and keep moving
    for (const b of m.balls) expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true);
  });
  it('sends up a ball of the pick it is told to, never another team’s', () => {
    const { m, rng } = loaded(11); for (let i = 0; i < 120; i++) step(m, 1 / 60, 1, rng);
    for (const p of [3, 0, 2]) { const i = nearestBall(m, p); expect(m.balls[i].pick).toBe(p); expect(m.balls[i].state).toBe('in'); }
    // the one chosen is that pick's nearest to the tube
    const i = nearestBall(m, 1), e = exitPoint(m), d = (k: number) => Math.hypot(m.balls[k].x - e.x, m.balls[k].y - e.y);
    m.balls.forEach((b, k) => { if (b.pick === 1 && b.state === 'in') expect(d(i)).toBeLessThanOrEqual(d(k) + 1e-9); });
    // a held ball stays where the screen puts it while the others keep flying
    hold(m, i); m.balls[i].x = e.x; m.balls[i].y = e.y;
    for (let k = 0; k < 60; k++) step(m, 1 / 60, 1, rng);
    expect([m.balls[i].x, m.balls[i].y]).toEqual([e.x, e.y]); expect(inside(m)).toBe(true);
    expect(nearestBall(m, 1)).not.toBe(i);
  });
  it('drops only the drawn pick’s balls through the floor, and they are gone within two seconds', () => {
    const { m, rng } = loaded(5);
    drain(m, 2); expect(countIn(m, 2)).toBe(0);
    for (let i = 0; i < 120; i++) step(m, 1 / 60, 0, rng);
    expect(m.balls.filter((b) => b.pick === 2).every((b) => b.state === 'gone')).toBe(true);
    expect([0, 1, 3].map((p) => countIn(m, p))).toEqual([14, 13, 11]); expect(inside(m)).toBe(true);
    expect(nearestBall(m, 2)).toBe(-1);
  });
  it('sizes the balls to the drum: 51 fill about two fifths of it, and a small lottery does not get beach balls', () => {
    const r = ballRadius(51); expect(51 * r * r).toBeGreaterThan(0.3); expect(51 * r * r).toBeLessThan(0.5);
    expect(ballRadius(8)).toBeLessThanOrEqual(0.11); expect(ballRadius(400)).toBeGreaterThanOrEqual(0.06);
  });
  it('is slow enough to watch: about nine seconds a pick, about twelve for the last', () => {
    expect(PACE.mix + PACE.pull + PACE.tube + PACE.show).toBeGreaterThanOrEqual(9000);
    expect(PACE.lastMix + PACE.pull + PACE.tube + PACE.show).toBeGreaterThanOrEqual(11000);
  });
  it('the drawing on Draft Central is the same machine caught in mid-mix, identical on every visit', () => {
    const a = snapshot(ENTRIES), b = snapshot(ENTRIES);
    expect(a.balls.map((x) => [x.x, x.y])).toEqual(b.balls.map((x) => [x.x, x.y]));
    expect(ENTRIES.map((_, p) => countIn(a, p))).toEqual(ENTRIES); expect(inside(a)).toBe(true);
    // in the air, not a pile: balls in the top and the bottom of the drum
    expect(a.balls.filter((x) => x.y < -0.3).length).toBeGreaterThan(4); expect(a.balls.filter((x) => x.y > 0.3).length).toBeGreaterThan(4);
  });
});

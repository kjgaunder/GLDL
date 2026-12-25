// The lottery machine (4.4.2, Kyle: "completely redesign it so it was more fun to watch"): a drum of balls, one ball
// for every lottery entry, all alike since 4.5.1. This file is only the balls' movement, kept
// apart from the screen so it can be tested: it draws nothing and decides nothing. Which pick comes out is the saved
// result, handed to the screen; the machine only acts it out.
//
// Units: the drum is a circle of radius 1 centred on (0, 0); y grows downward, like the screen. Time is in seconds.
import type { Rng } from './schedule';

export type BallState = 'in' | 'held' | 'drain' | 'gone';
export interface Ball { x: number; y: number; vx: number; vy: number; /** which lottery pick this entry belongs to */ pick: number; state: BallState; /** 1 = solid, fades while it drains */ alpha: number }
export interface Machine { balls: Ball[]; /** ball radius, in drum radii */ r: number }

/** Ball size for a drum of n entries: about 45% of the drum filled, never tiny, never huge. */
export const ballRadius = (n: number) => Math.max(0.06, Math.min(0.11, 0.62 / Math.sqrt(Math.max(1, n))));
export const makeMachine = (total: number): Machine => ({ balls: [], r: ballRadius(total) });
/** Where a drawn ball leaves: the mouth of the tube at the top of the drum. */
export const exitPoint = (m: Machine) => ({ x: 0, y: -(1 - m.r) });

/** Drop one new ball in under the tube. */
export function addBall(m: Machine, pick: number, rng: Rng) {
  m.balls.push({ x: (rng() - 0.5) * 0.5, y: -(1 - m.r) * 0.72, vx: (rng() - 0.5) * 1.6, vy: 0.6 + rng() * 0.8, pick, state: 'in', alpha: 1 });
}

const GRAVITY = 3.4, MAX_SPEED = 3.3, WALL_BOUNCE = 0.82, BALL_BOUNCE = 0.9;

/** Move every ball on by dt. blow: 0 lets them settle, 1 is the blower at full (they fly). */
export function step(m: Machine, dt: number, blow: number, rng: Rng) {
  const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  for (let k = 0; k < n; k++) tick(m, h, blow, rng);
}

function tick(m: Machine, h: number, blow: number, rng: Rng) {
  const { balls, r } = m, lim = 1 - r;
  for (const b of balls) {
    if (b.state === 'gone' || b.state === 'held') continue;
    if (b.state === 'drain') { // falls out through the floor, past everything, and fades
      b.vy += GRAVITY * 2.2 * h; b.x += b.vx * h; b.y += b.vy * h; b.alpha = Math.max(0, b.alpha - h * 0.9);
      if (b.y > 1.5) b.state = 'gone';
      continue;
    }
    b.vy += GRAVITY * h;
    if (blow > 0) {
      // a jet of air up the middle, strongest near the floor: balls ride it up, spill outward at the top and fall
      // down the sides, where the floor's slope feeds them back in. That loop is what makes it look like a machine.
      const jet = Math.max(0, 1 - Math.abs(b.x) / 0.42), floor = Math.max(0, b.y - 0.1);
      b.vy -= blow * 15 * jet * (0.45 + floor) * h;
      b.vx += blow * ((rng() - 0.5) * 14 + (b.y > 0.25 ? -b.x * 5 : b.y < -0.35 ? (b.x >= 0 ? 4.5 : -4.5) : 0)) * h;
      b.vy += blow * (rng() - 0.5) * 8 * h;
    }
    const drag = Math.exp(-(blow > 0 ? 0.55 : 1.5) * h); b.vx *= drag; b.vy *= drag;
    const sp = Math.hypot(b.vx, b.vy); if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
    b.x += b.vx * h; b.y += b.vy * h;
  }
  // ball against ball (a held ball does not give way)
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]; if (a.state !== 'in' && a.state !== 'held') continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j]; if (b.state !== 'in' && b.state !== 'held') continue;
      if (a.state === 'held' && b.state === 'held') continue;
      let dx = b.x - a.x, dy = b.y - a.y; const d2 = dx * dx + dy * dy, min = 2 * r;
      if (d2 >= min * min) continue;
      let d = Math.sqrt(d2); if (d < 1e-6) { dx = rng() - 0.5; dy = rng() - 0.5; d = Math.hypot(dx, dy) || 1; }
      const nx = dx / d, ny = dy / d, over = min - d, wa = a.state === 'held' ? 0 : b.state === 'held' ? 1 : 0.5, wb = 1 - wa;
      a.x -= nx * over * wa; a.y -= ny * over * wa; b.x += nx * over * wb; b.y += ny * over * wb;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) { const imp = -(1 + BALL_BOUNCE) * rel; a.vx -= nx * imp * wa; a.vy -= ny * imp * wa; b.vx += nx * imp * wb; b.vy += ny * imp * wb; }
    }
  }
  // the glass
  for (const b of balls) {
    if (b.state !== 'in') continue;
    const d = Math.hypot(b.x, b.y);
    if (d > lim) { const nx = b.x / d, ny = b.y / d; b.x = nx * lim; b.y = ny * lim; const vn = b.vx * nx + b.vy * ny; if (vn > 0) { b.vx -= (1 + WALL_BOUNCE) * vn * nx; b.vy -= (1 + WALL_BOUNCE) * vn * ny; } }
  }
}

/** The ball to send up the tube for a pick: of that pick's balls still in the drum, the one nearest the tube. */
export function nearestBall(m: Machine, pick: number): number {
  const e = exitPoint(m); let best = -1, bd = Infinity;
  m.balls.forEach((b, i) => { if (b.state !== 'in' || b.pick !== pick) return; const d = Math.hypot(b.x - e.x, b.y - e.y); if (d < bd) { bd = d; best = i; } });
  return best;
}
/** Take hold of a ball: from here the screen moves it (to the tube and out) and the others make way. */
export function hold(m: Machine, i: number) { const b = m.balls[i]; if (b) { b.state = 'held'; b.vx = 0; b.vy = 0; } }
/** Open the floor under one pick's balls: they fall out, the rest stay. */
export function drain(m: Machine, pick: number) { for (const b of m.balls) if (b.pick === pick && b.state === 'in') { b.state = 'drain'; b.vy = Math.max(b.vy, 0.4); } }
export const countIn = (m: Machine, pick?: number) => m.balls.filter((b) => b.state === 'in' && (pick == null || b.pick === pick)).length;

/** 0 → 1, slow at both ends. */
export const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/** How long each part of one draw lasts, in ms. One pick is about nine seconds, the last about twelve. */
export const PACE = { load: 650, mix: 4400, lastMix: 7000, pull: 1200, tube: 700, /** the drawn ball, out but nameless */ blank: 1300, show: 2800 };

/** A fixed picture of the machine in mid-mix, for the drawing on Draft Central: the same balls and the same
 *  movement as the show, run for a moment from a fixed seed, so the picture is identical on every visit. */
export function snapshot(entries: number[], seed = 7): Machine {
  let a = seed >>> 0;
  const rng: Rng = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const m = makeMachine(entries.reduce((s, n) => s + n, 0));
  entries.forEach((n, p) => { for (let i = 0; i < n; i++) { addBall(m, p, rng); step(m, 0.04, 0, rng); } });
  for (let i = 0; i < 60; i++) step(m, 1 / 60, 0, rng);
  for (let i = 0; i < 80; i++) step(m, 1 / 60, 1, rng);
  return m;
}

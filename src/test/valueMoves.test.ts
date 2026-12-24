import { describe, expect, it } from 'vitest';
import { fallers, monthBack, monthlyMoves, risers } from '../lib/valueMoves';

const months = ['2023-12', '2024-01', '2025-11', '2025-12', '2026-10', '2026-11', '2026-12'];
describe('risers and fallers from the monthly value history', () => {
  it('finds the month a window starts in, or the nearest saved one before it', () => {
    expect(months[monthBack(months, 1)!]).toBe('2026-11');
    expect(months[monthBack(months, 12)!]).toBe('2025-12');
    expect(months[monthBack(months, 36)!]).toBe('2023-12');
    expect(months[monthBack(months, 2)!]).toBe('2026-10');
    expect(months[monthBack(months, 9)!]).toBe('2025-12'); // 2026-03 was never saved: the nearest month before it
    expect(monthBack(months, 48)).toBeNull(); // the file doesn't reach back that far
  });
  it('ranks the biggest changes and leaves out players with no value at the start', () => {
    const f = { v: 1 as const, built: '', valued: '', months, p: { up: [10, 10, 20, 30, 50, 60, 90], down: [80, 80, 70, 60, 40, 30, 10], rookie: [0, 0, 0, 0, 10, 20, 50], flat: [5, 5, 5, 5, 5, 5, 5] } };
    const y = monthlyMoves(f, 12)!;
    expect([y.from, y.to]).toEqual(['2025-12', '2026-12']);
    expect(risers(y.moves).map((m) => [m.pid, m.then, m.now, m.d])).toEqual([['up', 300, 900, 600]]);
    expect(fallers(y.moves).map((m) => m.pid)).toEqual(['down']);
    expect(monthlyMoves(f, 1)!.moves.map((m) => m.pid).sort()).toEqual(['down', 'rookie', 'up']); // the rookie had a value a month ago
  });
});

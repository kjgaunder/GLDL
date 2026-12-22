import { describe, it, expect } from 'vitest';
import { lateSwap, backups } from '../lib/kickoff';
const pos: Record<string, string[]> = { higgins: ['WR'], wilson: ['WR'], spears: ['RB'], kmet: ['TE'] };
const kick: Record<string, number> = { wilson: 1, higgins: 3, spears: 3, kmet: 4 };
describe('kickoff planner', () => {
  it('moves the early player out of the flex so the flex holds the later game', () => {
    const r = lateSwap([{ slot: 'WR', pid: 'higgins' }, { slot: 'FLEX', pid: 'wilson' }], (p) => pos[p], (p) => kick[p]);
    expect(r).toEqual([{ slot: 'WR', pid: 'wilson' }, { slot: 'FLEX', pid: 'higgins' }]);
    const same = lateSwap([{ slot: 'WR', pid: 'wilson' }, { slot: 'FLEX', pid: 'higgins' }], (p) => pos[p], (p) => kick[p]);
    expect(same[1].pid).toBe('higgins');
  });
  it('backups are legal for the slot and kick off after the starter, latest first', () => {
    expect(backups(['spears', 'kmet', 'wilson'], 'FLEX', (p) => pos[p], (p) => kick[p], 3)).toEqual(['kmet', 'spears']);
    expect(backups(['spears', 'kmet'], 'WR', (p) => pos[p], (p) => kick[p], null)).toEqual([]);
  });
});

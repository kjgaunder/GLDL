import { describe, it, expect } from 'vitest';
import { exposure, sharedNotes, defenseClashes, type ExpPlayer } from '../lib/exposure';
const P = (pid: string, pos: string, nfl: string, pts: number): ExpPlayer => ({ pid, pos, nfl, pts, actual: false });
describe('exposure', () => {
  it('groups by NFL team with shares', () => {
    const e = exposure([P('gibbs', 'RB', 'DET', 27), P('arsb', 'WR', 'DET', 21), P('chase', 'WR', 'CIN', 32), P('x', 'TE', 'MIN', 0)]);
    expect(e.total).toBe(80);
    expect(e.teams[0]).toMatchObject({ nfl: 'DET', pts: 48, share: 0.6 });
  });
  it('explains plays that score for both sides', () => {
    const n = sharedNotes([P('gibbs', 'RB', 'DET', 27), P('arsb', 'WR', 'DET', 21)], [P('goff', 'QB', 'DET', 20), P('laporta', 'TE', 'DET', 9)], (p) => ({ gibbs: 'Gibbs', arsb: 'St. Brown', goff: 'Goff', laporta: 'LaPorta' } as Record<string, string>)[p]);
    expect(n[0].note).toContain('A Goff touchdown to St. Brown scores for both sides.');
    expect(n[0].note).toContain('A Gibbs rushing TD helps only you.');
    expect(defenseClashes([P('BUF', 'DEF', 'BUF', 8)], [P('goff', 'QB', 'DET', 20)], (t) => (t === 'BUF' ? 'DET' : null))[0]).toContain('plays DET');
  });
});

// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { drawDue, markShown, nextLook, shouldShow } from '../lib/officialLottery';
import type { LotteryRow } from '../lib/backend';

const T = Date.parse('2027-02-14T22:00:00Z'); // 5 PM ET
const row = (o: Partial<LotteryRow>): LotteryRow => ({ season: '2027', status: 'locked', inputs: { picks: [] }, flags: [], flags_cleared_note: null, draw_at: '2027-02-14T22:00:00Z', locked_at: '2027-02-10T12:00:00Z', drawn_at: null, results: null, ...o });
const drawn = row({ status: 'drawn', drawn_at: '2027-02-14T22:00:01Z', results: [{ slot: '1.01', pick_id: 'a', original_team: 'x', current_team: 'x', entries: 11, pool_total: 50, ticket: 1 }] });

describe('the lottery draws itself', () => {
  beforeEach(() => localStorage.clear());
  it('is due only when locked, with a time set, and that time reached', () => {
    expect(drawDue(row({}), T - 1)).toBe(false); expect(drawDue(row({}), T)).toBe(true);
    expect(drawDue(row({ status: 'prepared' }), T)).toBe(false); expect(drawDue(row({ draw_at: null }), T)).toBe(false);
    expect(drawDue(row({ draw_at: undefined }), T)).toBe(false); expect(drawDue(drawn, T)).toBe(false); expect(drawDue(null, T)).toBe(false);
    expect(drawDue(row({ locked_at: '2027-02-14T23:00:00Z' }), T + 9e6)).toBe(false); // locked after its time: waits for the button
  });
  it('an open page looks right at the draw time, keeps trying once due, and stops when drawn', () => {
    expect(nextLook(row({}), T - 10_000)).toBe(10_300); expect(nextLook(row({}), T - 9e8)).toBe(60_000);
    expect(nextLook(row({}), T + 1)).toBe(4000); expect(nextLook(row({ draw_at: null }), T)).toBe(60_000);
    expect(nextLook(drawn, T)).toBeNull(); expect(nextLook(null, T)).toBeNull();
  });
  it('the show opens by itself once per device, within a week', () => {
    expect(shouldShow(row({}), T)).toBe(false); expect(shouldShow(drawn, T + 5000)).toBe(true);
    expect(shouldShow(drawn, T + 8 * 86400000)).toBe(false);
    markShown('2027'); expect(shouldShow(drawn, T + 5000)).toBe(false);
  });
  it('no ball in the drum is drawn in a team colour', () => {
    const s = readFileSync('src/components/LotteryStage.tsx', 'utf8'), paint = s.slice(s.indexOf('function paint('), s.indexOf('type Phase'));
    expect(paint).toContain('BALL'); expect(paint).not.toMatch(/teamColor|\.color|\.ring|pick/);
  });
});

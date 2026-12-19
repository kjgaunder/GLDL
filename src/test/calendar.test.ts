import { describe, it, expect } from 'vitest';
import { etToDate } from '../lib/time';
import { resolveEvent, upcoming } from '../lib/calendar';

describe('calendar', () => {
  it('converts ET wall clock with DST', () => {
    expect(etToDate('2027-08-01', '23:59').toISOString()).toBe('2027-08-02T03:59:00.000Z'); // EDT
    expect(etToDate('2027-02-14', '17:00').toISOString()).toBe('2027-02-14T22:00:00.000Z'); // EST
  });
  it('labels NFL-relative events as approximate and never invents a kickoff time', () => {
    const r = resolveEvent({ id: 'x', season: '2026', title: 't', certainty: 'approximate', nfl: { week: 16, anchor: 'first-kickoff' } });
    expect(r.exact).toBe(false);
    expect(r.whenLabel).toMatch(/NFL Week 16 · First kickoff · ≈ Thu, Dec 24/);
    const u = resolveEvent({ id: 'y', season: '2030', title: 't', certainty: 'approximate', nfl: { week: 1, anchor: 'opening-day' } });
    expect(u.at).toBeNull();
  });
  it('orders upcoming events', () => {
    const list = upcoming(new Date('2026-12-19T18:00:00Z'), 3);
    expect(list.map((e) => e.id)).toEqual(['26-w16', '26-w17-waiver', '26-w17']); // final waiver run: Wed of Week 17
    expect(list[1].whenLabel).toMatch(/Wed, Dec 30, 2026 · 3 AM ET/);
    expect(list[0].whenLabel).toMatch(/Thu, Dec 24, 2026 · 8:15 PM ET/);
  });
});

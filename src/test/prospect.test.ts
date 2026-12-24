import { describe, expect, it } from 'vitest';
import { draftSpot, findProspect, prospectHref, prospectSlug } from '../pages/Prospect';
import { PROSPECTS_2027 } from '../data/prospects2027';
import { PROSPECT_FACTS } from '../data/prospectFacts';

describe('rookie profiles', () => {
  it('every rookie in the class has an address of his own that finds him again', () => {
    const slugs = PROSPECTS_2027.map((p) => prospectSlug(p.name));
    expect(new Set(slugs).size).toBe(PROSPECTS_2027.length);
    for (const p of PROSPECTS_2027) expect(findProspect(prospectSlug(p.name))?.name).toBe(p.name);
    expect(prospectHref('Jeremiah Smith')).toBe('/explore/prospect/jeremiah-smith');
    expect(findProspect('nobody')).toBeUndefined();
  });
  it('straight down the list, the 1st goes 1.01, the 10th 1.10 and the 11th 2.01', () => { expect([1, 10, 11, 23].map((r) => draftSpot(r, 10))).toEqual(['1.01', '1.10', '2.01', '3.03']); });
  it('a looked-up fact always names its source and the day it was checked, and belongs to a rookie in the class', () => {
    // 4.3: the whole list is filled in, and nobody's line is empty or malformed
    expect(PROSPECTS_2027.filter((p) => !PROSPECT_FACTS[p.name]).map((p) => p.name)).toEqual([]);
    expect(Object.values(PROSPECT_FACTS).filter((f) => f.stats?.some((x) => x.season === '2026')).length).toBeGreaterThanOrEqual(70);
    for (const f of Object.values(PROSPECT_FACTS)) { for (const x of f.stats ?? []) expect(x.line).toMatch(/^\d[\d,]* (catches|carries|of \d+ passing)/); if (f.height) expect(f.height).toMatch(/^[5-6]-\d{1,2}$/); if (f.weight) expect(f.weight).toMatch(/^[12]\d\d lb$/); if (f.classYear) expect(['Freshman', 'Sophomore', 'Junior', 'Senior']).toContain(f.classYear); }
    for (const [name, f] of Object.entries(PROSPECT_FACTS)) { expect(PROSPECTS_2027.some((p) => p.name === name), name).toBe(true); expect(f.source.length).toBeGreaterThan(3); expect(f.checked).toMatch(/\d{4}/); }
  });
});

import { describe, expect, it } from 'vitest';
import { toSectionQuery } from '../components/ToSection';

describe('old addresses land on the merged page part', () => {
  it('keeps shared filters as they are and prefixes the hosted page’s own', () => {
    expect(toSectionQuery('?tab=journey&p=tas1', 'revolving', 'rev')).toBe('rev-p=tas1&tab=rev-journey');
    expect(toSectionQuery('?season=2025&who=kyle&pos=WR', 'stash', 'stash')).toBe('season=2025&who=kyle&stash-pos=WR&tab=stash');
    expect(toSectionQuery('?season=2025&asof=6', 'odds', 'odds')).toBe('season=2025&odds-asof=6&tab=odds');
  });
  it('opens the section when the old address named no tab', () => {
    expect(toSectionQuery('', 'luck', 'luck')).toBe('tab=luck');
    expect(toSectionQuery('?team=2025-3', 'luck', 'luck')).toBe('team=2025-3&tab=luck');
  });
  it('renames an old key to a shared one (Villains followed `p`, now the shared manager)', () => {
    expect(toSectionQuery('?tab=profile&p=kyle', 'villains', 'vil', { p: 'who' })).toBe('who=kyle&tab=vil-profile');
  });
  it('two hosted pages never share a filter by accident', () => {
    const churn = new URLSearchParams(toSectionQuery('?a=open&b=final', 'churn', 'churn'));
    const rev = new URLSearchParams(toSectionQuery('?a=kyle&b=ryan', 'revolving', 'rev'));
    expect(churn.get('churn-a')).toBe('open');
    expect(rev.get('rev-a')).toBe('kyle');
    expect(churn.has('a') || rev.has('a')).toBe(false);
  });
});

import { signed } from '../lib/format';
describe('signed amounts', () => {
  it('shows a plus or a real minus, and no sign for zero', () => {
    expect(signed(1.04, 0)).toBe('+1');
    expect(signed(-0.4, 1)).toBe('−0.4');
    expect(signed(0.01, 0)).toBe('0');
    expect(signed(-1.8, 0)).toBe('−2');
  });
});

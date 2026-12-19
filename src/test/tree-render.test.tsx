// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NodeView } from '../pages/Insights';
import { normalize, tradeTree, type TreeCtx } from '../lib/moves';

describe('trade tree renders (isolated test data)', () => {
  it('draws nested outcomes without crashing', () => {
    const events = normalize([{ season: '2026', drafts: [], transactions: [
      { transaction_id: 'T1', type: 'trade', status: 'complete', created: 1, status_updated: 1, leg: 3, roster_ids: [1, 2], adds: { A: 2 }, drops: { A: 1 }, draft_picks: [{ season: '2028', round: 1, roster_id: 2, previous_owner_id: 2, owner_id: 1 }] },
      { transaction_id: 'T2', type: 'trade', status: 'complete', created: 2, status_updated: 2, leg: 5, roster_ids: [2, 3], adds: { A: 3, B: 2 }, drops: { A: 2, B: 3 }, draft_picks: [] },
    ] }]);
    const ctx: TreeCtx = { events, completedDrafts: new Set() };
    const tt = tradeTree(ctx, 'T1')!;
    const m = { seasonMoves: [], events, wr: [], ctx, errors: [], missing: [] };
    const { container } = render(<MemoryRouter><ul>{tt.sides.flatMap((s) => s.received).map((n) => <NodeView key={n.asset} n={n} m={m} players={undefined} season="2026" />)}</ul></MemoryRouter>);
    expect(container.textContent).toContain('2028 round 1 pick');
    expect(container.textContent).toContain('Still owned');
    expect(container.textContent).toContain('Traded');
    expect(container.textContent).toContain('Player B');
  });
});

import { describe, it, expect } from 'vitest';
import { teamNeeds } from '../pages/FreeAgentsFits';
import type { SPlayer } from '../lib/sleeper';

const P = (id: string, position: string, team: string | null, injury_status: string | null = null): SPlayer => ({ player_id: id, full_name: `P ${id}`, position, team, injury_status, fantasy_positions: [position] });
const players = Object.fromEntries([P('q1', 'QB', 'KC'), P('q2', 'QB', 'BUF'), P('r1', 'RB', 'ATL'), P('r2', 'RB', 'DET', 'Out'), P('w1', 'WR', 'CIN'), P('w2', 'WR', 'MIA'), P('w3', 'WR', 'SF'), P('t1', 'TE', 'KC'), P('k1', 'K', 'BUF'), P('r3', 'RB', 'LAR'), P('w4', 'WR', 'NYJ')].map((p) => [p.player_id, p]));

describe('waiver wire needs', () => {
  it('flags a starter on bye or out, and an empty position', () => {
    const ids = Object.keys(players).concat('KC');
    const needs = teamNeeds(ids, [], ['r1', 'r2', 'q1'], players, new Set(['ATL']), 16);
    const rb = needs.find((n) => n.pos === 'RB')!;
    expect(rb.urgent).toBe(false);
    expect(rb.text).toContain('on bye');
    expect(rb.text).toContain('listed Out');
    const noK = teamNeeds(ids.filter((x) => x !== 'k1'), [], [], players, null, 16);
    expect(noK.find((n) => n.pos === 'K')?.urgent).toBe(true);
  });
  it('superflex: fewer than two QBs is a need', () => {
    const n = teamNeeds(['q1', 'r1', 'r3', 'w1', 'w2', 'w3', 'w4', 't1', 'k1', 'KC'], [], [], players, null, 16);
    expect(n.find((x) => x.pos === 'QB')?.urgent).toBe(true);
  });
});

import { byePlan } from '../pages/FreeAgentsFits';
describe('bye planner', () => {
  it('lists roster players on bye and the holes they leave', () => {
    const sched = [{ week: 9, home: 'KC', away: 'BUF', status: 'pre_game' }, { week: 9, home: 'CIN', away: 'MIA', status: 'pre_game' }, { week: 10, home: 'KC', away: 'ATL', status: 'pre_game' }, { week: 10, home: 'BUF', away: 'DET', status: 'pre_game' }, { week: 10, home: 'CIN', away: 'MIA', status: 'pre_game' }, { week: 9, home: 'SF', away: 'NYJ', status: 'pre_game' }, { week: 10, home: 'SF', away: 'NYJ', status: 'pre_game' }, { week: 9, home: 'LAR', away: 'DAL', status: 'pre_game' }, { week: 10, home: 'LAR', away: 'DAL', status: 'pre_game' }] as never;
    const plan = byePlan(['q1', 'q2', 'r1', 'k1'], [], players, sched, 9);
    // week 9: ATL and DET off → r1 (ATL) out; QB q1 KC, q2 BUF play
    expect(plan[0].week).toBe(9);
    expect(plan[0].out.map((o) => o.pid)).toEqual(['r1']);
    expect(plan[0].short).toContain('no RB');
    expect(plan.find((p) => p.week === 10)).toBeUndefined();
  });
});

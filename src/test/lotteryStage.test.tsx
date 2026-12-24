// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LotteryStage } from '../components/LotteryStage';
import type { DrawResult } from '../lib/lottery';

const R: DrawResult[] = [
  { slot: '1.01', pick_id: '2027-1-4', original_team: 'curtis-josiah', current_team: 'curtis-josiah', entries: 13, pool_total: 51, ticket: 20 },
  { slot: '1.02', pick_id: '2027-1-9', original_team: 'colin-brushwyler', current_team: 'john-baird', entries: 11, pool_total: 38, ticket: 30 },
  { slot: '1.03', pick_id: '2027-1-7', original_team: 'john-baird', current_team: 'john-baird', entries: 14, pool_total: 27, ticket: 3 },
  { slot: '1.04', pick_id: '2027-1-2', original_team: 'jake-taylor', current_team: 'kyle-gaunder', entries: 13, pool_total: 13, ticket: 5 },
];
const PEOPLE: Record<string, string[]> = { 'curtis-josiah': ['curtis-elliot', 'josiah-goff'], 'john-baird': ['john-baird'], 'kyle-gaunder': ['kyle-gaunder'], 'colin-brushwyler': ['colin-brushwyler'], 'jake-taylor': ['jake-taylor'] };
const motion = (reduce: boolean) => { window.matchMedia = ((q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as never; };
const show = () => render(<LotteryStage results={R} title="Practice draw" label={(t) => t} people={(t) => PEOPLE[t] ?? []} onClose={() => {}} />);

describe('the lottery machine screen', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  it('lists the picks in the drum with one ball count each, most balls first, and marks a traded pick', () => {
    motion(false); show();
    const key = [...document.querySelectorAll('.lm-key li')].map((li) => li.textContent);
    expect(key).toEqual(['John14', 'Curtis & Josiah13', 'Kyle G.via Jake T.13', 'Johnvia Colin11']);
    // nothing is revealed before a draw, and the first draw is for the last pick
    expect(document.querySelectorAll('.lm-slots li.in').length).toBe(0); expect(document.querySelectorAll('.lm-slots u').length).toBe(4);
    expect(screen.getByRole('button', { name: 'Loading the drum…' })).toHaveProperty('disabled', true);
    expect(screen.getByText(/The draw is already saved/)).toBeTruthy();
    expect(document.querySelector('canvas.lm-cv')).toBeTruthy();
    // no numbered balls and no ticket numbers on this screen any more
    expect(document.body.textContent).not.toMatch(/ticket/i); expect(document.querySelector('.kit-ball')).toBeNull();
  });
  it('with motion turned off there is no machine: the four picks are simply listed, in pick order', () => {
    motion(true); const onClose = vi.fn();
    render(<LotteryStage results={R} title="2027 lottery" label={(t) => t} people={(t) => PEOPLE[t] ?? []} onClose={onClose} />);
    expect(document.querySelector('canvas')).toBeNull();
    expect([...document.querySelectorAll('.lm-slots li')].map((li) => li.textContent)).toEqual(['1.01Curtis & Josiah', '1.02Johnvia Colin', '1.03John', '1.04Kyle G.via Jake T.']);
    fireEvent.click(screen.getByRole('button', { name: 'Done' })); expect(onClose).toHaveBeenCalled();
  });
  it('still works for a team it has no people for', () => {
    motion(true); render(<LotteryStage results={R} title="x" label={(t) => `Team ${t}`} onClose={() => {}} />);
    expect(screen.getAllByText('Team john-baird').length).toBe(4); // twice in the drum's key (one traded pick), twice in the picks
  });
});

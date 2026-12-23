import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { DealExtras, IdeaCard } from '../pages/TradeCenter';

const A = (id: string, label: string, value: number, pos?: string) => ({ id, label, value, kind: id.startsWith('pick') ? 'pick' as const : 'player' as const, pos, win: value });
describe('trade center pieces', () => {
  it('shows both teams, the value split, lineup impact and roster fit', () => {
    const lists = new Map([[1, [A('player:a', 'DeVonta Smith', 78, 'WR'), A('player:b', 'WR Two', 40, 'WR'), A('player:c', 'RB One', 30, 'RB')]], [2, [A('player:d', 'James Cook', 82, 'RB'), A('player:e', 'RB Two', 20, 'RB')]]]);
    const vals = new Map([['a', { pos: 'WR', ppg: 15 }], ['b', { pos: 'WR', ppg: 10 }], ['c', { pos: 'RB', ppg: 8 }], ['d', { pos: 'RB', ppg: 17 }], ['e', { pos: 'RB', ppg: 6 }]]);
    const html = renderToString(<MemoryRouter><DealExtras sides={[{ r: 1, out: [lists.get(1)![0]], inn: [lists.get(2)![0]], vin: 82, vout: 78 }, { r: 2, out: [lists.get(2)![0]], inn: [lists.get(1)![0]], vin: 78, vout: 82 }]} lists={lists} vals={vals} name={(r) => (r === 1 ? 'Kyle Gaunder' : 'Ryan Gaunder')} /></MemoryRouter>);
    expect(html).toContain('Close deal'); expect(html).toContain('Lineup impact'); expect(html).toContain('James Cook would start at RB (17.0 a game).'); expect(html).toContain('+2.0');
  });
  it('renders an idea with both PPG changes and a calculator link', () => {
    const html = renderToString(<MemoryRouter><IdeaCard i={{ me: 1, them: 2, get: [A('player:d', 'James Cook', 82, 'RB')], give: [A('player:a', 'DeVonta Smith', 78, 'WR')], myPpg: 2.4, theirPpg: 1.1, style: 'best', value: 78 }} name={() => 'Ryan Gaunder'} /></MemoryRouter>);
    expect(html).toContain('+2.4'); expect(html).toContain('+1.1'); expect(html).toContain('/trade-center?tab=calc&amp;lab-teams=1,2');
  });
});

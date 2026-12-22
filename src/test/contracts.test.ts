import { describe, it, expect } from 'vitest';
import { lastContractSeason, norm, type ContractFile } from '../lib/contracts';
// @ts-expect-error plain JS build script
import { lastSeason, summarize } from '../../scripts/contracts.mjs';

const file: ContractFile = { source: 't', fetched: '2026-12-21', byGsis: { '00-1': 2026 }, byName: { 'davante adams|WR': 2027 } };

describe('contract year', () => {
  it('matches by Sleeper gsis id first, then exact name and position', () => {
    expect(lastContractSeason({ player_id: '1', gsis_id: '00-1', full_name: 'X', position: 'QB' }, file)).toBe(2026);
    expect(lastContractSeason({ player_id: '2', full_name: 'Davante Adams', position: 'WR' }, file)).toBe(2027);
    expect(lastContractSeason({ player_id: '3', full_name: 'Davante Adams', position: 'TE' }, file)).toBeNull();
    expect(lastContractSeason({ player_id: '4', full_name: 'Nobody' }, null)).toBeNull();
  });
  it('normalizes suffixes and punctuation', () => { expect(norm("Marvin Harrison Jr.")).toBe('marvin harrison'); expect(norm("Ja'Marr Chase")).toBe('jamarr chase'); });
  it('uses the last paid season and skips void years', () => {
    const r = { year_signed: 2024, years: 3, season_history: [{ year: '2024', base_salary: 1 }, { year: '2026', base_salary: 2 }, { year: '2027', base_salary: 0 }, { year: 'Total', base_salary: 9 }] };
    expect(lastSeason(r)).toBe(2026);
    expect(lastSeason({ year_signed: 2025, years: 2 })).toBe(2026);
  });
  it('drops inactive deals and names with two different active deals', () => {
    const s = summarize([
      { player: 'A B', position: 'WR', is_active: true, gsis_id: 'g1', year_signed: 2025, years: 2 },
      { player: 'A B', position: 'WR', is_active: true, gsis_id: 'g2', year_signed: 2025, years: 4 },
      { player: 'C D', position: 'RB', is_active: false, gsis_id: 'g3', year_signed: 2020, years: 2 },
    ]);
    expect(s.byGsis).toEqual({ g1: 2026, g2: 2028 });
    expect(s.byName['a b|WR']).toBeUndefined();
  });
});

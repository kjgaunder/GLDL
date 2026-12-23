// Every server action the browser calls must exist in the migration with the same parameter names.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const api = readFileSync(new URL('../lib/backend.ts', import.meta.url), 'utf8');
const sql = ['20261219000001_gldl.sql', '20261219000002_join_code.sql', '20261220000003_officials.sql', '20261220000004_value_snapshots.sql', '20261220000005_rebuilt_values.sql', '20261223000008_awards_picks_alerts.sql'].map((f) => readFileSync(new URL('../../supabase/migrations/' + f, import.meta.url), 'utf8')).join('\n');

describe('browser ↔ database contract', () => {
  const calls = [...api.matchAll(/rpc<[^>]*>\('(\w+)', \{([^}]*)\}/g)].map((m) => ({ fn: m[1], params: [...m[2].matchAll(/(p_\w+):/g)].map((x) => x[1]) }));
  it('finds the calls', () => expect(calls.length).toBeGreaterThan(30));
  for (const c of calls) it(`${c.fn}(${c.params.join(', ')})`, () => {
    const m = sql.match(new RegExp(`function public\\.${c.fn}\\(([^)]*)\\)`));
    expect(m, `missing function ${c.fn}`).toBeTruthy();
    const declared = [...m![1].matchAll(/(p_\w+)/g)].map((x) => x[1]);
    expect(declared.sort()).toEqual([...c.params].sort());
    expect(sql).toMatch(new RegExp(`grant execute on function[^;]*public\\.${c.fn}\\b`));
  });
  const tables = [...api.matchAll(/table<[^>]*>\('(\w+)'/g)].map((m) => m[1]);
  for (const t of new Set(tables)) it(`table ${t} is readable by someone`, () => expect(sql).toMatch(new RegExp(`grant select on [^;]*public\\.${t}\\b`)));
});

// Every server action the browser calls must exist in the migration with the same parameter names.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const api = readFileSync(new URL('../lib/backend.ts', import.meta.url), 'utf8');
const sql = ['20261219000001_gldl.sql', '20261219000002_join_code.sql', '20261220000003_officials.sql', '20261220000004_value_snapshots.sql', '20261220000005_rebuilt_values.sql', '20261223000008_awards_picks_alerts.sql', '20261224000009_untradeables.sql', '20261224000010_remove_ballot.sql', '20261225000011_auto_lottery.sql'].map((f) => readFileSync(new URL('../../supabase/migrations/' + f, import.meta.url), 'utf8')).join('\n');

describe('browser ↔ database contract', () => {
  const calls = [...api.matchAll(/rpc<[^>]*>\('(\w+)', \{([^}]*)\}/g)].map((m) => ({ fn: m[1], params: [...m[2].matchAll(/(p_\w+):/g)].map((x) => x[1]) }));
  it('finds the calls', () => expect(calls.length).toBeGreaterThan(30));
  for (const c of calls) it(`${c.fn}(${c.params.join(', ')})`, () => {
    // a function can be declared more than once (a later update adds a value): one of them has to take exactly what the browser sends
    const all = [...sql.matchAll(new RegExp(`create or replace function public\\.${c.fn}\\(([^)]*)\\)`, 'g'))].map((m) => [...m[1].matchAll(/(p_\w+)/g)].map((x) => x[1]).sort().join());
    expect(all.length, `missing function ${c.fn}`).toBeGreaterThan(0);
    expect(all).toContain([...c.params].sort().join());
    expect(sql).toMatch(new RegExp(`grant execute on function[^;]*public\\.${c.fn}\\b`));
  });
  const tables = [...api.matchAll(/table<[^>]*>\('(\w+)'/g)].map((m) => m[1]);
  for (const t of new Set(tables)) it(`table ${t} is readable by someone`, () => expect(sql).toMatch(new RegExp(`grant select on [^;]*public\\.${t}\\b`)));
});

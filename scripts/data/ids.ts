// Matches NFL player ids (gsis, PFR) to Sleeper ids: nflverse's weekly rosters first, then the DynastyProcess id list,
// then Sleeper's own player list. A player who can't be matched is left out, never guessed.
import { readCsv } from './csv.ts';
import { nflFile, sleeper } from './source.ts';

const plain = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/[^a-z]+/g, ' ').trim();

export interface Ids { gsis: Map<string, string>; pfr: Map<string, string>; name: Map<string, string>; pos: Map<string, string> }
export async function loadIds(years: string[]): Promise<Ids> {
  const gsis = new Map<string, string>(), pfr = new Map<string, string>(), name = new Map<string, string>(), pos = new Map<string, string>();
  const sl = (await sleeper<Record<string, { gsis_id?: string | null; full_name?: string; first_name?: string; last_name?: string; position?: string }>>('/players/nfl')) ?? {};
  for (const [id, p] of Object.entries(sl)) {
    if (p.gsis_id) gsis.set(p.gsis_id.trim(), id);
    name.set(id, p.full_name ?? [p.first_name, p.last_name].filter(Boolean).join(' ')); if (p.position) pos.set(id, p.position);
  }
  const dp = await nflFile('ids');
  if (dp) for (const r of readCsv(dp, ['gsis_id', 'sleeper_id', 'pfr_id'] as const)) {
    if (!r.sleeper_id || r.sleeper_id === 'NA') continue;
    if (r.gsis_id && r.gsis_id !== 'NA') gsis.set(r.gsis_id, r.sleeper_id);
    if (r.pfr_id && r.pfr_id !== 'NA') pfr.set(r.pfr_id, r.sleeper_id);
  }
  // players the lists don't connect yet (mostly rookies): the same name and position on exactly one Sleeper player
  const byName = new Map<string, string[]>();
  for (const [id, n] of name) { const k = `${plain(n)}|${pos.get(id) ?? ''}`; byName.set(k, [...(byName.get(k) ?? []), id]); }
  const taken = new Set(gsis.values());
  for (const y of years) {
    const b = await nflFile('rosters', y); if (!b) continue;
    for (const r of readCsv(b, ['gsis_id', 'sleeper_id', 'pfr_id', 'full_name', 'position'] as const)) {
      let sid = r.sleeper_id;
      if (!sid && r.gsis_id && !gsis.has(r.gsis_id)) { const c = (byName.get(`${plain(r.full_name)}|${r.position}`) ?? []).filter((x) => !taken.has(x)); if (c.length === 1) { sid = c[0]; taken.add(sid); } }
      if (!sid) continue;
      if (r.gsis_id) gsis.set(r.gsis_id, sid); if (r.pfr_id) pfr.set(r.pfr_id, sid);
    }
  }
  return { gsis, pfr, name, pos };
}

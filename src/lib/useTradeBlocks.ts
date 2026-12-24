// The trade block (Dec 2026): every team's list of players it would move and what it's looking for, loaded once and
// shared by the Trade block page, team pages and player pages. In the preview a block is kept in this browser only.
import { useEffect, useState } from 'react';
import { api, backendReady, type TradeBlockRow } from './backend';
import { isFixtureMode } from './fixtures';

export const WANTS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'Picks', 'Youth', 'Win now', 'Depth'] as const;
const PREVIEW = 'gldl.preview.block';
let cache: Promise<TradeBlockRow[]> | null = null;
const listeners = new Set<() => void>();
export function refreshTradeBlocks() { cache = null; listeners.forEach((f) => f()); }

const previewRows = (): TradeBlockRow[] => { try { return JSON.parse(localStorage.getItem(PREVIEW) ?? '[]') as TradeBlockRow[]; } catch { return []; } };
export const MAX_KEEP = 10;
/** True when the league database hasn't had update 9 yet: it has no not-for-trade list to save into. */
export const needsUpdate9 = (message: string) => /could not find the function|schema cache|p_keeping/i.test(message);
/** Save this team's block and its not-for-trade list (the database decides which team that is; the preview uses the
 *  team given). Returns 'no-keep' when the block saved but the database is too old to hold the not-for-trade list. */
export async function saveTradeBlock(teamId: string, offering: string[], wants: string[], picks: boolean, note: string | null, keeping: string[] = []): Promise<'ok' | 'no-keep'> {
  let out: 'ok' | 'no-keep' = 'ok';
  if (isFixtureMode()) {
    const rows = previewRows().filter((r) => r.team_id !== teamId);
    if (offering.length || wants.length || picks || note?.trim() || keeping.length) rows.push({ team_id: teamId, offering, wants, picks, note: note?.trim() || null, keeping, updated_at: new Date().toISOString() });
    try { localStorage.setItem(PREVIEW, JSON.stringify(rows)); } catch { /* storage blocked */ }
  } else {
    try { await api.setTradeBlock(offering, wants, picks, note?.trim() || null, keeping); }
    catch (e) { if (!needsUpdate9((e as Error).message)) throw e; await api.setTradeBlock(offering, wants, picks, note?.trim() || null); if (keeping.length) out = 'no-keep'; }
  }
  refreshTradeBlocks();
  return out;
}

/** Every team's block ([] before they load, before update 8, or when nobody has one). error: the table isn't there. */
export function useTradeBlocks(): { rows: TradeBlockRow[]; ready: boolean; missing: boolean } {
  const [s, set] = useState<{ rows: TradeBlockRow[]; ready: boolean; missing: boolean }>({ rows: [], ready: false, missing: false });
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((t) => t + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  useEffect(() => {
    let alive = true;
    if (isFixtureMode()) { set({ rows: previewRows(), ready: true, missing: false }); return; }
    if (!backendReady) { set({ rows: [], ready: true, missing: false }); return; }
    (cache ??= api.tradeBlocks()).then((rows) => { if (alive) set({ rows, ready: true, missing: false }); }, () => { cache = null; if (alive) set({ rows: [], ready: true, missing: true }); });
    return () => { alive = false; };
  }, [tick]);
  return s;
}

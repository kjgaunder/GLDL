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
/** Save this team's block (the database decides which team that is; the preview uses the team given). */
export async function saveTradeBlock(teamId: string, offering: string[], wants: string[], picks: boolean, note: string | null) {
  if (isFixtureMode()) {
    const rows = previewRows().filter((r) => r.team_id !== teamId);
    if (offering.length || wants.length || picks || note?.trim()) rows.push({ team_id: teamId, offering, wants, picks, note: note?.trim() || null, updated_at: new Date().toISOString() });
    try { localStorage.setItem(PREVIEW, JSON.stringify(rows)); } catch { /* storage blocked */ }
  } else await api.setTradeBlock(offering, wants, picks, note?.trim() || null);
  refreshTradeBlocks();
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

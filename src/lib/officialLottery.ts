// The official lottery row, kept up to date while a page is open (4.5.1, Kyle: "I like it doing it on its own").
// When the entries are locked and the set time comes, the page asks the server to draw. The server checks its own clock
// and draws once; every other page that asks gets the saved result.
import { useEffect } from 'react';
import { api, backendReady, type LotteryRow } from './backend';
import { useAfter, type AsyncState } from './hooks';

/** The set time has come, on this device's clock, for a locked lottery (and it was locked before that time). */
export const drawDue = (r: LotteryRow | null | undefined, now: number) => !!r && r.status === 'locked' && !!r.draw_at && Date.parse(r.draw_at) <= now && !(r.locked_at && Date.parse(r.locked_at) >= Date.parse(r.draw_at));

/** How long until a page should look again, in ms: right at the draw time, every few seconds once it is due, once a
 *  minute while locked (an official may press the button), never otherwise. */
export function nextLook(r: LotteryRow | null | undefined, now: number): number | null {
  if (!r || r.status !== 'locked') return null;
  if (drawDue(r, now)) return 4000;
  const at = r.draw_at ? Date.parse(r.draw_at) - now : Infinity;
  return at > 0 ? Math.min(60_000, at + 300) : 60_000;
}

export async function loadLottery(season: string): Promise<LotteryRow | null> {
  const get = () => api.lottery(season).then((r) => r[0] ?? null);
  const row = await get();
  if (!drawDue(row, Date.now())) return row;
  try { await api.lotteryDrawDue(season); } catch { return row; } // the next look tries again
  return get();
}

export function useOfficialLottery(up: { error?: Error; loading: boolean }, season: string | undefined): AsyncState<LotteryRow | null> {
  const s = useAfter(up, season || !backendReady, () => (backendReady ? loadLottery(season!) : Promise.resolve(null)), [season]);
  const { data, refresh, updatedAt } = s;
  useEffect(() => {
    const ms = nextLook(data, Date.now()); if (ms == null) return;
    const t = setTimeout(() => refresh(true), ms); return () => clearTimeout(t);
  }, [data, refresh, updatedAt]);
  return s;
}

const SEEN = 'gldl.lottery.seen', WEEK = 7 * 86400000;
/** Show the lottery by itself? Once per device, in the week after the draw. */
export function shouldShow(r: LotteryRow | null | undefined, now: number): boolean {
  if (!r || r.status !== 'drawn' || !r.results || !r.drawn_at || now - Date.parse(r.drawn_at) > WEEK) return false;
  try { return localStorage.getItem(SEEN) !== r.season; } catch { return false; }
}
export const markShown = (season: string) => { try { localStorage.setItem(SEEN, season); } catch { /* storage blocked */ } };

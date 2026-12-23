// When team pages (and search) show keepers: the offseason, until the cut-down deadline. Kept light (no player data)
// so the search box can use it.
import type { SeasonData } from './model';
import { useLeague } from './context';
import { useAsync } from './hooks';
import { api, backendReady } from './backend';

/** The season the next cut-down is for (the same year the Keeper tracker uses). */
export function cutYearOf(cur: SeasonData) {
  return cur.league.status === 'pre_draft' || cur.league.status === 'drafting' ? cur.season : String(Number(cur.season) + 1);
}

/** When team pages show keepers: the offseason, until the cut-down deadline (June 30, 11:59 PM ET, unless the
 *  officials set another one). */
export function useKeeperWindow(cur?: SeasonData) {
  const { phase } = useLeague();
  const cutYear = cur ? cutYearOf(cur) : '';
  const fallback = `${cutYear}-06-30T23:59:00-04:00`;
  const dl = useAsync(() => (backendReady && cutYear ? api.keeperDeadline(cutYear) : Promise.resolve(fallback)), [cutYear]);
  const deadline = dl.data ?? fallback;
  const open = phase === 'offseason' && !!cutYear && Date.now() < new Date(deadline).getTime();
  return { open, cutYear, deadline };
}

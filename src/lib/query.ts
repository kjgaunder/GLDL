// The address's query string as it is right now. React Router's setSearchParams doesn't queue updates, so two
// changes in one click (say, season and then week) would otherwise start from the same stale copy and the first
// change would be lost. With the hash router the address updates at once, so reading it each time is safe.
export function liveParams(fallback: URLSearchParams | string = ''): URLSearchParams {
  try {
    const h = window.location.hash;
    // the query ends where an anchor starts (#/trade-block?f=young#spare)
    if (h.startsWith('#/')) { const i = h.indexOf('?'); const q = i >= 0 ? h.slice(i + 1) : ''; const j = q.indexOf('#'); return new URLSearchParams(j >= 0 ? q.slice(0, j) : q); }
  } catch { /* no window */ }
  return new URLSearchParams(fallback);
}
/** A season (or any other choice) from a link, if it's a real one. While the list is still loading the link is trusted. */
export const known = (want: string | null, list: readonly string[] | undefined): string | undefined => (want != null && (!list || list.includes(want)) ? want : undefined);

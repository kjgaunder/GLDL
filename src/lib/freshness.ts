// Keeping an open copy of the site current (Dec 2026). The site is one page that stays loaded, so a phone that left it
// open keeps showing the version it opened with, even days after an update. When the site comes back to the front,
// this asks for the newest front page and, if its built file has a new name, loads the new version. It never
// reloads while someone is typing, and never more than once a minute.
const KEY = 'gldl.fresh';
/** The name of the built script a front page loads: it changes with every version. Null when there isn't one (dev). */
export const builtFile = (html: string): string | null => html.match(/assets\/index-[\w-]+\.js/)?.[0] ?? null;
const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a as HTMLElement).isContentEditable); };

export function startFreshness() {
  const mine = builtFile([...document.scripts].map((s) => s.src).join(' '));
  if (!mine) return; // not a built copy
  let asked = 0;
  const check = async () => {
    if (document.visibilityState !== 'visible' || Date.now() - asked < 5 * 60_000) return;
    asked = Date.now();
    try {
      const res = await fetch('./index.html', { cache: 'no-store' });
      const theirs = res.ok ? builtFile(await res.text()) : null;
      if (!theirs || theirs === mine || typing()) return;
      const last = Number(sessionStorage.getItem(KEY) ?? 0);
      if (Date.now() - last < 60_000) return; // a reload that didn't take: don't loop
      sessionStorage.setItem(KEY, String(Date.now()));
      location.reload();
    } catch { /* offline: the open copy carries on */ }
  };
  document.addEventListener('visibilitychange', () => void check());
  window.addEventListener('focus', () => void check());
}

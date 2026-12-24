// The home-screen icon wears the wall colour the site is set to (Kyle, Dec 24, 2026).
// A phone copies the icon at the moment the site is added to the home screen and keeps that copy, so this can only decide
// what gets copied: the page points at the icon and install file for the wall in use, and follows the wall when it changes.
// (iPhone: the icon never changes afterwards; remove it and add it again to get a new colour. Android re-reads the
// install file now and then, so it can catch up by itself.)
import { currentWall, type Wall } from '../components/kit';

export const appIconFiles = (w: Wall) => ({ touch: `./icons/wall/${w}-180.png`, manifest: `./manifest-${w}.webmanifest` });

export function applyAppIcon(w: Wall = currentWall()) {
  if (typeof document === 'undefined') return;
  const f = appIconFiles(w);
  const set = (rel: string, href: string) => {
    let l = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!l) { l = document.createElement('link'); l.rel = rel; document.head.appendChild(l); }
    if (l.getAttribute('href') !== href) l.setAttribute('href', href);
  };
  set('apple-touch-icon', f.touch);
  set('manifest', f.manifest);
}

export function startAppIcon() {
  if (typeof window === 'undefined') return;
  applyAppIcon();
  window.addEventListener('gldl-wall', () => applyAppIcon());
}

// Display preferences kept in this browser only (like the decimals setting).
const PROJ_KEY = 'gldl.proj';
const AWARDS_KEY = 'gldl.awards';

/** Projections and the win chances built on them. On unless the viewer turned them off. */
export function showProj(): boolean {
  try { return localStorage.getItem(PROJ_KEY) !== 'off'; } catch { return true; }
}
export function setShowProj(on: boolean) {
  try { if (on) localStorage.removeItem(PROJ_KEY); else localStorage.setItem(PROJ_KEY, 'off'); } catch { /* private mode */ }
  location.reload();
}

/** Award leaders on Home: shown unless the viewer hid them. */
export function awardsHidden(): boolean {
  try { return localStorage.getItem(AWARDS_KEY) === 'hidden'; } catch { return false; }
}
export function setAwardsHidden(hidden: boolean) {
  try { if (hidden) localStorage.setItem(AWARDS_KEY, 'hidden'); else localStorage.removeItem(AWARDS_KEY); } catch { /* private mode */ }
}

/** Text size on this device (Dec 2026): standard, larger or largest. The whole site scales, like zooming in, and the
 *  choice is applied before the first paint (index.html) so pages never jump. */
export type TextSize = 0 | 1 | 2;
const TEXT_KEY = 'gldl.text';
const TEXT_ATTR = ['', 'lg', 'xl'] as const;
export const TEXT_LABELS = ['Standard', 'Larger', 'Largest'] as const;
export function textSize(): TextSize {
  try { const v = localStorage.getItem(TEXT_KEY); return v === 'lg' ? 1 : v === 'xl' ? 2 : 0; } catch { return 0; }
}
export function setTextSize(n: TextSize) {
  try { if (n) localStorage.setItem(TEXT_KEY, TEXT_ATTR[n]); else localStorage.removeItem(TEXT_KEY); } catch { /* private mode: this visit only */ }
  if (n) document.documentElement.dataset.text = TEXT_ATTR[n]; else delete document.documentElement.dataset.text;
}

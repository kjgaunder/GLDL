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

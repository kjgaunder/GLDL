// One switch for former members (4.3). Former managers are left out of manager lists, leaderboards, versus tables and
// pickers until "Show former members" is turned on, and the choice holds across the whole site on this device.
// Records and championship banners are never trimmed: who won a year, or who holds a record, is not a matter of taste.
import { useSyncExternalStore } from 'react';

const KEY = 'gldl.pref.showFormer';
const subs = new Set<() => void>();
export const showFormerNow = () => { try { return localStorage.getItem(KEY) === 'true'; } catch { return false; } };
export function setShowFormer(v: boolean) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked: the switch still works until the page is left */ mem = v; } subs.forEach((f) => f()); }
let mem: boolean | null = null;
const read = () => mem ?? showFormerNow();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function useShowFormer(): [boolean, (v: boolean) => void] { return [useSyncExternalStore(subscribe, read, () => false), setShowFormer]; }
/** Keep this person in a list or picker? `keep` is the one already chosen, which always stays. */
export const formerOk = (p: { id?: string; former?: boolean }, keep?: string | null) => read() || !p.former || (!!keep && p.id === keep);

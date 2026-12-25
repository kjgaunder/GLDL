// The "two rows" rule (4.5, Kyle: "too many pages and menus"): a page shows the section buttons and ONE row of tabs.
// Every level of choice below that is a drop-down here, and all of a page's drop-downs sit together on one line
// (the slot, right under the tab row) instead of each stacking another row of tabs on the page.
import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface PickOption { key: string; label: string }

// the slots on the page right now (one, except while one page hands over to the next) and who wants to hear of changes
const slots = new Set<HTMLElement>(), heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
/** The page's slot: the first one in the page, top to bottom. */
const first = (): HTMLElement | null => { let top: HTMLElement | null = null; slots.forEach((s) => { if (!top || (s.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING)) top = s; }); return top; };
/** The line a page's drop-downs gather on, or null on a page with no row of tabs. */
export function useNavSlot(): HTMLElement | null { return useSyncExternalStore(listen, first, () => null); }

/** Where a page's drop-downs gather. Drawn once, under the page's row of tabs; empty, it takes no room. */
export function NavSlot({ children }: { children?: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const e = el.current; if (!e) return; slots.add(e); tell(); return () => { slots.delete(e); tell(); }; }, []);
  return <div ref={el} className="navpicks" data-navslot="">{children}</div>;
}

/** One level of choice as a drop-down. `level` orders the page's drop-downs left to right, outermost first. */
export function NavPick({ label, options, value, onPick, level = 1 }: { label: string; options: PickOption[]; value: string; onPick: (key: string) => void; level?: number }) {
  const slot = useNavSlot();
  const pick = (
    <label className="navpick" style={{ order: level }}>
      <span className="sr-only">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)}>{options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
    </label>
  );
  return slot ? createPortal(pick, slot) : pick;
}

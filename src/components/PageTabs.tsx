// Real tabs for the longest pages (team, player and matchup, Dec 2026): only the chosen tab's sections are on the page.
// The bar sticks under the menu. Every section keeps its old name, so an old link (?tab=luck, a jump from another page)
// opens the tab it lives in now and goes to it; a section that was merged away points at the one that took it in (alias).
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { liveParams } from '../lib/query';
import { jumpTo } from './JumpCards';
import { OPEN, TabContext, type TabCtx } from './tabCtx';
import { NavPick, NavSlot } from './navPick';
import { useHubViews } from './hubs';

export interface PTab { id: string; title: string; parts: { id: string; title: string; /** smaller parts inside it with names of their own */ also?: string[] }[]; /** a long tab: its parts take turns instead of stacking up */ split?: boolean }

const holds = (t: PTab, s: string) => t.parts.some((p) => p.id === s || p.also?.includes(s));
/** The tab a name belongs to: a tab, a section, a part of one, or an old name. */
export function tabFor(tabs: PTab[], want: string | null, alias: Record<string, string> = {}): PTab {
  const w = want ? alias[want] ?? want : null;
  return (w && (tabs.find((t) => t.id === w) ?? tabs.find((t) => holds(t, w)) ?? (w.includes('-') ? tabs.find((t) => holds(t, w.split('-')[0])) : undefined))) || tabs[0];
}

/** Which part of a split tab is showing: the one the address names (or a smaller piece of it), else the first. */
export function partFor(t: PTab, want: string | null, alias: Record<string, string> = {}): string | null {
  if (!t.split) return null; const w = want ? alias[want] ?? want : null;
  return (w ? t.parts.find((p) => p.id === w || p.also?.includes(w)) ?? (w.includes('-') ? t.parts.find((p) => p.id === w.split('-')[0]) : undefined) : undefined)?.id ?? t.parts[0].id;
}

/** `param`: the address key that names the tab; tabs inside another page's tab use their own key and don't stick. */
export function PageTabs({ tabs, alias = {}, label, children, param = 'tab', extra }: { tabs: PTab[]; alias?: Record<string, string>; label: string; children: ReactNode; param?: string; /** a link at the end of the row to a page of its own (4.1: Front Office on your team page) */ extra?: ReactNode }) {
  const [sp, setSp] = useSearchParams();
  const under = useHubViews(); // the section bar already shows a row of views: these tabs are a drop-down
  const want = sp.get(param), inner = param !== 'tab', cur = tabFor(tabs, want, alias);
  const part = partFor(cur, want, alias), tapped = useRef<string | null>(null);
  const top = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), at = useRef(cur.id), on = useRef(part); at.current = cur.id; on.current = part;
  const go = (id: string, keep?: boolean) => {
    tapped.current = keep ? null : id;
    setSp((p) => { const n = liveParams(p); if (id === tabs[0].id) n.delete(param); else n.set(param, id); return n; }, { replace: true });
    // already reading down the page: start the new tab at its top
    if (!keep) requestAnimationFrame(() => { const t = top.current, b = bar.current; if (t && b && t.getBoundingClientRect().top < b.getBoundingClientRect().top - 2) window.scrollTo(0, window.scrollY + t.getBoundingClientRect().top - (document.querySelector('.mast')?.getBoundingClientRect().height ?? 60)); });
  };
  // a link that names a section opens its tab and lands on it
  useEffect(() => { const w = want ? alias[want] ?? want : null; if (tapped.current && tapped.current === want) { tapped.current = null; return; } if (w && !tabs.some((t) => t.id === w) && tabs.some((t) => holds(t, w))) jumpTo(w, undefined, false); }, [want]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const hear = (e: Event) => { const d = String((e as CustomEvent).detail), t = tabFor(tabs, d, alias); if (!holds(t, alias[d] ?? d)) return; if (t.split) { const q = partFor(t, d, alias)!; if (t.id !== at.current || q !== on.current) go(q === t.parts[0].id ? t.id : q, true); } else if (t.id !== at.current) go(t.id, true); };
    window.addEventListener(OPEN, hear); return () => window.removeEventListener(OPEN, hear);
  }); // the newest tabs and address each time
  useEffect(() => { bar.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [cur.id]);
  const ctx = useMemo<TabCtx>(() => ({ has: (s) => (part ? part === s : holds(cur, s)), bare: (s) => !!part || (cur.parts[0]?.id === s && (cur.parts.length === 1 || cur.parts[0].title === cur.title)) }), [cur, part]);
  return (
    <>
      <div ref={top} />
      {inner || under
        ? <><NavPick label={label} level={inner ? 2 : 0} value={cur.id} options={tabs.map((t) => ({ key: t.id, label: t.title }))} onPick={(id) => go(id)} />{extra && <div className="ptabs-extra">{extra}</div>}</>
        : <div ref={bar} className="ptabs" role="tablist" aria-label={label}
          onKeyDown={(e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const i = (tabs.indexOf(cur) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length; go(tabs[i].id); (bar.current?.children[i] as HTMLElement | undefined)?.focus(); }}>
          {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t === cur} tabIndex={t === cur ? 0 : -1} className={t === cur ? 'on' : ''} onClick={() => go(t.id)}>{t.title}</button>)}{extra}
        </div>}
      {!inner && <NavSlot />}
      {part ? <NavPick label={`Parts of ${cur.title}`} level={1} value={part} options={cur.parts.map((p) => ({ key: p.id, label: p.title }))} onPick={(id) => go(id === cur.parts[0].id ? cur.id : id)} />
        : cur.parts.length > 2 && <nav className="ptabs-in" aria-label={`Parts of ${cur.title}`}>{cur.parts.map((p) => <a key={p.id} href={`#sec-${p.id}`} onClick={(e) => { e.preventDefault(); jumpTo(p.id); }}>{p.title}</a>)}</nav>}
      <TabContext.Provider value={ctx}><div role="tabpanel" aria-label={cur.title} className="ptab-panel" data-tab={cur.id}>{children}</div></TabContext.Provider>
    </>
  );
}

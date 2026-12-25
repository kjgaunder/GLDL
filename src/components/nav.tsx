import { liveParams } from '../lib/query';
// Navigation helpers shared by the detail pages: tabs inside a page, "Related" cards at the bottom,
// and a Sleeper-style player row.
import { createContext, useContext, useEffect, useRef, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { pagePath } from '../lib/merged';
import { jumpTo } from './JumpCards';
import { NavPick, NavSlot } from './navPick';
import { useHubViews } from './hubs';
import { playerName } from '../lib/allData';

export interface TabDef { key: string; label: string; count?: number; /** heading when the parts are stacked on a merged page */ title?: string }

/** Tabs kept in the address (?tab=) so the back button and shared links land on the same tab. */
/** Set by a merged page around each page it hosts, so the hosted page's tabs use their own address key. */
export const EmbedCtx = createContext('');
/** On a merged page, a hosted page either stacks its parts (the default) or keeps its own row of tabs (`tabs`),
 *  with the tab kept in the address under the page's own key. */
export const EmbedTabsCtx = createContext(false);
export function Embedded({ name, children, tabs }: { name: string; children: ReactNode; tabs?: boolean }) {
  return <EmbedCtx.Provider value={name}><EmbedTabsCtx.Provider value={!!tabs}><div className="embedded">{children}</div></EmbedTabsCtx.Provider></EmbedCtx.Provider>;
}
/** The address key a page uses for its own tab: "tab" alone, or "<name>-tab" when a merged page hosts it. */
export function useTabParam(paramIn = 'tab') { const embed = useContext(EmbedCtx); return embed ? `${embed}-${paramIn}` : paramIn; }
/** A filter's address key: its own name, or "<name>-<key>" on a merged page that hosts two pages using the same
 *  names (season, manager and team stay shared on purpose). */
export function useParamKey() { const embed = useContext(EmbedCtx); return (k: string) => (embed && !SHARED_KEYS.has(k) ? `${embed}-${k}` : k); }
/** A link to one of this page's own tabs that keeps the rest of the address. On a combined page the hosted page's
 *  tab has its own key, so the combined page stays on this part. `u` changes filters too. */
export function useTabHref(paramIn = 'tab') {
  const key = useTabParam(paramIn);
  const [sp] = useSearchParams();
  return (tab: string, u: Record<string, string | null> = {}) => {
    const n = new URLSearchParams(sp);
    n.set(key, tab);
    for (const [k, v] of Object.entries(u)) { if (v == null) n.delete(k); else n.set(k, v); }
    return `?${n.toString()}`;
  };
}
/** Start the page's filters over (a new season or draft picked). Alone on its page this replaces the whole address
 *  query; hosted on a merged page it only changes this page's keys (its tab under its own key), so the other parts
 *  and the merged page's own place are kept. */
export function useResetParams(map: (k: string) => string = (k) => k) {
  const embed = useContext(EmbedCtx);
  const [, setSp] = useSearchParams();
  return (u: Record<string, string | null | undefined>) => setSp((p) => {
    const n = embed ? liveParams(p) : new URLSearchParams();
    for (const [k, v] of Object.entries(u)) { const key = k === 'tab' ? (embed ? `${embed}-tab` : 'tab') : map(k); if (v == null) n.delete(key); else n.set(key, v); }
    return n;
  }, { replace: true });
}
/** A row of tabs: the main look when it's the page's own, the small one inside another page's tab. The one that's open is
 *  always in view, even when there are more than fit. */
export function TabRow({ tabs, cur, pick, main, label }: { tabs: TabDef[]; cur: string; pick: (key: string) => void; main?: boolean; label?: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const under = useHubViews();
  useEffect(() => { const b = bar.current, t = b?.querySelector<HTMLElement>('[aria-selected="true"]'); if (!b || !t || b.scrollWidth <= b.clientWidth) return; const x = b.getBoundingClientRect(), y = t.getBoundingClientRect(); b.scrollLeft += y.left - x.left - (x.width - y.width) / 2; }, [cur]);
  // 4.5, the two-rows rule: only a page's own first row of tabs is a row. Tabs inside another page's tab, or under the
  // section bar's row of views, are a drop-down on the page's one line of drop-downs.
  if (!main || under) return <>{main && <NavSlot />}<NavPick label={label ?? 'View'} level={main ? 0 : 3} value={cur} options={tabs.map((t) => ({ key: t.key, label: t.count != null ? `${t.label} (${t.count})` : t.label }))} onPick={pick} /></>;
  return (
    <>
      <div ref={bar} className="ptabs" role="tablist" onKeyDown={(e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const i = (tabs.findIndex((t) => t.key === cur) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length; pick(tabs[i].key); (bar.current?.children[i] as HTMLElement | undefined)?.focus(); }}>
        {tabs.map((t) => <button key={t.key} type="button" role="tab" aria-selected={cur === t.key} tabIndex={cur === t.key ? 0 : -1} className={cur === t.key ? 'on' : ''} onClick={() => pick(t.key)}>{t.label}{t.count != null && <span className="pt-count">{t.count}</span>}</button>)}
      </div>
      <NavSlot />
    </>
  );
}
/** Tabs, or (when the page is hosted on a merged page) every part stacked in one scroll with its own heading.
 *  panel(key, node): the part's content; besides(key): "every part except key" (filters, notes);
 *  on(key): "this part is showing" (a control that belongs to one part). */
export function usePageTab(tabs: TabDef[], paramIn = 'tab'): [string, ReactNode, (key: string, node: ReactNode, fold?: boolean, heading?: ReactNode) => ReactNode, (key: string) => boolean, (key: string) => boolean] {
  const embed = useContext(EmbedCtx);
  const keepTabs = useContext(EmbedTabsCtx);
  const param = embed ? `${embed}-${paramIn}` : paramIn;
  const stacked = !!embed && !keepTabs; // hosted and stacking its parts
  const [sp, setSp] = useSearchParams();
  const cur = tabs.some((t) => t.key === sp.get(param)) ? sp.get(param)! : tabs[0].key;
  const bar = <TabRow tabs={tabs} cur={cur} main={!embed} pick={(k) => setSp((p) => { const n = liveParams(p); if (k === tabs[0].key) n.delete(param); else n.set(param, k); return n; }, { replace: true })} />;
  // stacked: every part draws with its own heading; "how it works" parts fold up at the end
  const panel = (key: string, node: ReactNode, fold?: boolean, heading?: ReactNode): ReactNode => {
    if (!stacked) return cur === key ? node : null;
    if (!node) return null;
    const t = tabs.find((x) => x.key === key); const title = heading ?? t?.title ?? t?.label ?? key;
    return fold
      ? <details className="emb-how jump-target" id={`sec-${embed}-${key}`}><summary>{title}</summary>{node}</details>
      : <div className="emb-panel jump-target" id={`sec-${embed}-${key}`}><h3 className="emb-h">{title}</h3>{node}</div>;
  };
  const besides = (key: string) => (stacked ? true : cur !== key);
  const on = (key: string) => (stacked ? true : cur === key);
  return [cur, stacked ? null : bar, panel, besides, on];
}

/** Address parameters for a page that may be hosted on a merged page: its own keys get the host's prefix so two
 *  hosted pages never share a filter by accident; season, manager (who) and team stay shared on purpose, so the
 *  viewing bar and every part of a merged page follow one choice. */
export const SHARED_KEYS = new Set(['season', 'who', 'team']);
export interface Params { get: (k: string) => string | null; has: (k: string) => boolean }
/** `scope` reads and writes another hosted page's filters on the same merged page (a link from one part to another). */
export function useScopedParams(scope?: string) {
  const ctx = useContext(EmbedCtx); const embed = scope ?? ctx;
  const [sp, setSp] = useSearchParams();
  const key = (k: string) => (embed && !SHARED_KEYS.has(k) ? `${embed}-${k}` : k);
  const apply = (n: URLSearchParams, u: Record<string, string | null>) => { for (const [k, v] of Object.entries(u)) { if (v == null) n.delete(key(k)); else n.set(key(k), v); } return n; };
  const setMany = (u: Record<string, string | null>) => setSp((p) => apply(liveParams(p), u), { replace: true });
  const set = (k: string, v: string | null) => setMany({ [k]: v });
  const partTab = (part: string) => (embed ? `${embed}-${part}` : part);
  /** this page's address with some filters changed, opening one part (a link that also works in a new tab) */
  const href = (u: Record<string, string | null>, part?: string) => { const n = apply(new URLSearchParams(sp), u); if (part) n.set('tab', partTab(part)); return `?${n.toString()}`; };
  /** change filters and bring one part into view (stacked parts scroll; tabs switch) */
  const show = (u: Record<string, string | null>, part?: string) => {
    setSp((p) => { const n = apply(liveParams(p), u); if (part) n.set('tab', partTab(part)); return n; }, { replace: !part });
    if (part && embed) jumpTo(`${embed}-${part}`);
  };
  const P: Params = { get: (k) => sp.get(key(k)), has: (k) => sp.has(key(k)) };
  return { P, get: P.get, set, setMany, href, show, embed };
}
/** A section's season picker that follows the page's season (the address's ?season=, which the viewing bar sets):
 *  two sections on one page can never show different seasons by accident. */
export function useUrlSeason(def: string, allowed?: string[]): [string, (s: string) => void] {
  const S = useScopedParams();
  const want = S.get('season');
  const season = want && (!allowed || allowed.includes(want)) ? want : def;
  return [season, (v: string) => S.set('season', v === def ? null : v)];
}

/** A link inside a hosted page: changes filters, keeps the rest of the address, and scrolls to the part. */
export function PartLink({ u, part, scope, children, onClick, ...rest }: { u: Record<string, string | null>; part?: string; scope?: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const S = useScopedParams(scope);
  return <Link {...rest} to={S.href(u, part)} onClick={(e) => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); S.show(u, part); }}>{children}</Link>;
}

export interface RelatedItem { to: string; title: string; sub?: string }
/** "Related" at the end of a page: the obvious next places to go from here, as one row of links. */
export function Related({ items, title = 'Related' }: { items: (RelatedItem | null | undefined | false)[]; title?: string }) {
  const { pathname } = useLocation();
  // a card for the page you're already on (a part of a combined page, say) is left out
  const list = (items.filter(Boolean) as RelatedItem[]).filter((r) => pagePath(r.to) !== pathname);
  if (!list.length) return null;
  return (
    <nav className="nextup" aria-label={title}>
      <b>{title}</b>
      {list.map((r) => <Link key={r.to + r.title} to={r.to} title={r.sub}>{r.title}</Link>)}
    </nav>
  );
}

/** A player row like Sleeper's: position pill, name with team underneath, one big number on the right. */
export function PlayerRow({ pid, name, pos, sub, value, valueLabel, tag, slot }: { pid: string; name: string; pos: string; sub?: ReactNode; value?: ReactNode; valueLabel?: string; tag?: ReactNode; slot?: string }) {
  return (
    <Link to={`/explore/player/${pid}`} className="prow">
      <span className={`pos ${slot ?? pos}`}>{slot === 'SUPER_FLEX' ? 'WRTQ' : slot === 'FLEX' ? 'WRT' : slot ?? pos}</span>
      <span className="prow-main"><span className="prow-name">{name}{tag}</span>{sub && <span className="prow-sub">{sub}</span>}</span>
      {value != null && <span className="prow-val"><b>{value}</b>{valueLabel && <span>{valueLabel}</span>}</span>}
    </Link>
  );
}

/** A player in a table: his position, his name, and one quiet line under it (NFL team, owner, injury). */
export function PlayerCell({ pid, name, pos, line, tag, hurt, to }: { pid: string; name: string; pos: string; line?: ReactNode; tag?: ReactNode; hurt?: string | null; /** another page to open instead of his player page (an incoming rookie's profile) */ to?: string }) {
  return <span className="pcell"><span className={`pos ${pos}`}>{pos || '?'}</span><span><Link to={to ?? `/explore/player/${pid}`}>{name}</Link>{tag}{(line || hurt) && <small>{line}{hurt ? <em>{line ? ', ' : ''}{/^ir$/i.test(hurt) ? 'IR' : hurt.toLowerCase()}</em> : null}</small>}</span></span>;
}

/** A player's name that opens his page. */
export function PLink({ pid, players }: { pid: string; players?: Record<string, { full_name?: string; first_name?: string; last_name?: string; position?: string }> }) {
  return <Link to={`/explore/player/${pid}`} className="plink">{playerName(players as never, pid)}</Link>;
}

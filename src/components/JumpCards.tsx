// One page, jump cards on top (league decision, Dec 2026): a grid of colored cards, each with a one-line summary,
// that scroll to its section. Sections draw when they come near the screen, so long pages stay fast. Old ?tab=
// links scroll to the matching section. On merged pages a card can point at one part inside a section (`at` is the
// section that holds it): the section draws first, then the page scrolls to the part.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { OPEN, useTabCtx } from './tabCtx';

export interface Jump { id: string; title: string; sub?: ReactNode; /** the section that holds this part */ at?: string; /** cards with the same group sit together under its name */ group?: string; /** an old section now inside another one (`at`): no card of its own, but its old links still land on it */ hidden?: boolean }
/** The jump cards' nine colors, in the order the stylesheet gives them (home-tiles nth-child 9n+1 … 9n+9). */
const CARD_COLORS = ['var(--ink)', 'var(--s1)', 'var(--gold)', 'var(--s2)', 'var(--s4)', 'var(--s5)', 'var(--sea)', 'var(--muted)', 'var(--plum)'];
const el = (id: string) => document.getElementById(`sec-${id}`);
const settle = (id: string) => { const e = el(id); if (e instanceof HTMLDetailsElement) e.open = true; e?.scrollIntoView({ block: 'start' }); };

/** Scroll to a section or a part of one. A part whose section hasn't drawn yet (or whose data is still loading)
 *  is waited for, up to about ten seconds; sections above it draw as the page passes them, so it settles twice. */
let jumpSeq = 0;
/** Stop a jump that's still settling (another jump, or the rail's back-to-top, takes over). */
export function cancelJump() { jumpSeq++; }
export function jumpTo(id: string, at?: string, smooth = true) {
  const section = at ?? (id.includes('-') ? null : id);
  let n = 0;
  const my = ++jumpSeq;
  const settleIf = (x: string) => { if (my === jumpSeq) settle(x); };
  const t = setInterval(() => {
    if (my !== jumpSeq) { clearInterval(t); return; }
    if (section) window.dispatchEvent(new CustomEvent(OPEN, { detail: section }));
    const e = el(id);
    if (!e && n === 2 && section) el(section)?.scrollIntoView({ block: 'start' }); // bring the section near so it draws
    if (e || n++ > 80) {
      clearInterval(t);
      if (!e) return;
      if (e instanceof HTMLDetailsElement) e.open = true;
      // a part below the fold of a long section: open the section first so the part is on screen
      const cap = e.closest('.capped.is-capped');
      if (cap && cap !== e) cap.querySelector<HTMLButtonElement>(':scope > .capped-btn')?.click();
      // a long jump goes straight there, so the heavy sections in between don't all draw on the way past
      const far = Math.abs(e.getBoundingClientRect().top) > window.innerHeight * 2.5;
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      e.scrollIntoView({ behavior: smooth && !far && !still ? 'smooth' : 'auto', block: 'start' });
      setTimeout(() => settleIf(id), 800); setTimeout(() => settleIf(id), 1800);
    }
  }, 120);
}

export function JumpCards({ items, label = 'Jump to', param = 'tab' }: { items: Jump[]; label?: string; /** the address key that names the part to open (a page's tab can host jump cards: Draft Central's History uses ?part=) */ param?: string }) {
  const [sp] = useSearchParams();
  const want = sp.get(param);
  // an old tab link (?tab=roster) or a part link (?tab=rev-journey) lands there once it exists
  useEffect(() => {
    if (!want) return;
    const card = items.find((i) => i.id === want);
    // a part with no card of its own (a folded "how it works") still belongs to its page's section
    const prefix = want.includes('-') ? want.split('-')[0] : null;
    const at = card?.at ?? (items.some((i) => i.at === want) ? undefined : prefix ? items.find((i) => i.id.startsWith(`${prefix}-`))?.at : undefined);
    if (!card && !items.some((i) => i.at === want) && !at) return;
    jumpTo(want, at, false);
  }, [want]); // eslint-disable-line react-hooks/exhaustive-deps
  const card = (i: Jump) => <a key={i.id} href={`#sec-${i.id}`} className="card home-tile" onClick={(e) => { e.preventDefault(); jumpTo(i.id, i.at); }}><b>{i.title}</b>{i.sub != null && <span>{i.sub}</span>}</a>;
  // the cards, their colors and the rail leave hidden items out; old links (above) use every item
  const shown = items.filter((i) => !i.hidden);
  const groups = [...new Set(shown.map((i) => i.group ?? ''))];
  const navRef = useRef<HTMLElement>(null);
  // each section's heading marker wears its card's color (the cards cycle through nine colors per group)
  useEffect(() => {
    const t = setInterval(() => {
      let missing = 0;
      for (const g of groups) shown.filter((i) => (i.group ?? '') === g).forEach((i, k) => { const e = document.getElementById(`sec-${i.id}`); if (e) e.style.setProperty('--sec-c', CARD_COLORS[k % 9]); else missing++; });
      if (!missing) clearInterval(t);
    }, 400);
    const stop = setTimeout(() => clearInterval(t), 12000);
    return () => { clearInterval(t); clearTimeout(stop); };
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {groups.length < 2
        ? <nav ref={navRef} className="home-tiles jc" aria-label={label}>{shown.map(card)}</nav>
        : <nav ref={navRef} className="jc jc-grouped" aria-label={label}>
          {groups.map((g) => <div key={g} className="jc-g">{g && <h2 className="jc-gh">{g}</h2>}<div className="home-tiles">{shown.filter((i) => (i.group ?? '') === g).map(card)}</div></div>)}
        </nav>}
      <SectionRail items={shown} cards={navRef} label={label} />
    </>
  );
}

/**
 * Once the jump cards scroll away, a slim row of the same sections slides in under the masthead, with the one
 * you're reading lit up. One tap moves anywhere on the page; ↑ goes back to the top (Dec 2026 refinement:
 * replaces the "↑ Top" button that every section used to carry).
 */
/** The page's zoom from the Text size setting: the rail sits inside the zoomed page, so its top is in zoomed pixels. */
const pageZoom = () => { try { return parseFloat(getComputedStyle(document.querySelector('main') as Element).zoom) || 1; } catch { return 1; } };

/** Where the bar goes: under the menu, and under the Time Machine's own bar when that's showing. */
const barTop = () => Math.round((['.mast', '.tm-banner'].reduce((n, q) => n + (document.querySelector(q)?.getBoundingClientRect().height ?? 0), 0) || 60) / pageZoom());

function SectionRail({ items, cards, label }: { items: Jump[]; cards: React.RefObject<HTMLElement | null>; label: string }) {
  const [show, setShow] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [top, setTop] = useState(60);
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const measure = () => setTop(barTop());
    measure(); addEventListener('resize', measure);
    document.body.classList.add('has-rail');
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0));
    if (cards.current) io.observe(cards.current);
    let raf = 0;
    const spy = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        let cur: string | null = null;
        for (const i of items) { const e = document.getElementById(`sec-${i.id}`); if (e && e.getBoundingClientRect().top < innerHeight * 0.3) cur = i.id; }
        setActive(cur);
      });
    };
    addEventListener('scroll', spy, { passive: true }); spy();
    return () => { io.disconnect(); removeEventListener('scroll', spy); removeEventListener('resize', measure); cancelAnimationFrame(raf); document.body.classList.remove('has-rail'); };
  }, [items, cards]);
  // keep the lit chip in view inside the rail
  useEffect(() => { if (!show || !active) return; rail.current?.querySelector<HTMLElement>(`[data-id="${active}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [active, show]);
  return (
    <nav ref={rail} className={`jc-rail ${show ? 'on' : ''}`} style={{ top }} aria-label={`${label}: sections`} aria-hidden={!show} inert={!show ? true : undefined}>
      <button type="button" className="jc-rail-top" aria-label="Back to the top" onClick={() => { cancelJump(); scrollTo({ top: 0, behavior: matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }}>↑</button>
      {items.map((i) => <a key={i.id} data-id={i.id} href={`#sec-${i.id}`} className={active === i.id ? 'on' : ''} aria-current={active === i.id ? 'true' : undefined} onClick={(e) => { e.preventDefault(); jumpTo(i.id, i.at); }}>{i.title}</a>)}
    </nav>
  );
}

/**
 * A long section shows its first screenful with a "Show all" button, so pages stay short and scannable; nothing is
 * removed, and anything you tab to further down opens it (Dec 2026 refinement).
 */
export function Capped({ max = 620, children, what }: { max?: number; children: ReactNode; /** the button: "Show all games", or a whole label ("Show the full report") when it starts with Show */ what?: string }) {
  const inner = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const e = inner.current; if (!e || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setOver(e.scrollHeight > max + 120));
    ro.observe(e);
    return () => ro.disconnect();
  }, [max]);
  const capped = over && !open;
  return (
    <div ref={box} className={`capped ${capped ? 'is-capped' : ''}`}
      onFocusCapture={(ev) => { if (capped && box.current && (ev.target as HTMLElement).getBoundingClientRect().top > box.current.getBoundingClientRect().top + max - 40) setOpen(true); }}>
      <div ref={inner} className="capped-in" style={capped ? { maxHeight: max } : undefined}>{children}</div>
      {over && <button type="button" className="capped-btn" aria-expanded={open} onClick={() => { setOpen(!open); if (open) box.current?.scrollIntoView({ block: 'start' }); }}>{open ? 'Show less' : what?.startsWith('Show') ? what : `Show all${what ? ` ${what}` : ''}`}</button>}
    </div>
  );
}

/** A page section that renders once it's within a screen or two of view (or right away when `eager`). */
export function JSection({ id, title, children, eager, extra, cap, capWhat }: { id: string; title: string; children: ReactNode; eager?: boolean; extra?: ReactNode; /** long sections open to their first screenful */ cap?: number; capWhat?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [sp] = useSearchParams();
  const [on, setOn] = useState(!!eager || sp.get('tab') === id);
  const tab = useTabCtx(), shown = !tab || tab.has(id);
  useEffect(() => {
    if (on || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { rootMargin: '900px 0px' });
    io.observe(ref.current);
    // a jump card for a part inside this section opens it straight away
    const open = (e: Event) => { if ((e as CustomEvent).detail === id) setOn(true); };
    window.addEventListener(OPEN, open);
    return () => { io.disconnect(); window.removeEventListener(OPEN, open); };
  }, [on, id, shown]);
  if (!shown) return null; // another tab's section
  return (
    <section id={`sec-${id}`} ref={ref} className="jsec jump-target" aria-label={tab?.bare(id) ? title : undefined}>
      {!tab?.bare(id) && <div className="jsec-head"><h2>{title}</h2>{extra}</div>}
      {on ? (cap ? <Capped max={cap} what={capWhat}>{children}</Capped> : children) : <div className="jsec-wait" />}
    </section>
  );
}

/**
 * The section bar for pages without jump cards (Home, Standings, the Rulebook, Draft Central, GLDL LIVE and the
 * rest): it reads the page's own section headings once they've drawn and, on a page that's long enough to need
 * it, slides in under the masthead after the first screen, with the section you're reading lit (Dec 2026).
 */
export function AutoRail({ path }: { path: string }) {
  const [heads, setHeads] = useState<{ id: string; title: string }[]>([]);
  const [show, setShow] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [top, setTop] = useState(60);
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    setHeads([]); setShow(false); if (path.split('?')[0] === '/') return; // Home is meant to be read down
    let tries = 0, last = '';
    const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'section';
    const scan = () => {
      const main = document.querySelector('main');
      if (!main || main.querySelector('.jc, .jc-grouped, .ptabs')) { setHeads([]); return; } // these pages have their own bar
      // section headings: every h2 outside cards, tables, dialogs and heroes; pages built from smaller section
      // headings (the standings) use those when they have too few h2s. A page hosted inside another (the calendar on
      // the League office page) keeps its own headings out of the host's rail: its section is the rail's stop.
      const pick = (sel: string) => [...main.querySelectorAll<HTMLElement>(sel)]
        .filter((h, i, a) => a.indexOf(h) === i && h.offsetParent !== null && !h.closest('table, dialog, .tq, .pagehead, [class*="hero"], .jc-rail, .embedded')
          && (!h.closest('.card') || !!h.parentElement?.classList.contains('jump-target'))); // a record card is its own section
      let els = pick('h2');
      if (els.length < 3) els = pick('h2, .sechead > h3, .jump-target > h3');
      const seen = new Set<string>();
      const list = els.flatMap((h) => {
        // a heading's parts (a rule letter and its title) read with a space between them
        const title = [...h.childNodes].filter((n) => !(n instanceof Element && n.matches('.tag, .dtag, .tm-src'))).map((n) => (n.textContent ?? '').trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
        if (!title || seen.has(title)) return [];
        seen.add(title);
        if (!h.id) { let id = `h-${slug(title)}`, n = 2; while (document.getElementById(id)) id = `h-${slug(title)}-${n++}`; h.id = id; }
        return [{ id: h.id, title: title.length > 28 ? `${title.slice(0, 26)}…` : title }];
      });
      const long = document.body.scrollHeight > innerHeight * 2.5;
      const sig = list.map((x) => x.id).join('|');
      if (sig !== last) { last = sig; setHeads(list.length >= 3 && long ? list : []); }
    };
    const t = setInterval(() => { scan(); if (++tries > 16) clearInterval(t); }, 500);
    scan();
    return () => clearInterval(t);
  }, [path]);
  useEffect(() => {
    if (!heads.length) return;
    const measure = () => setTop(barTop());
    measure(); addEventListener('resize', measure);
    document.body.classList.add('has-rail');
    let raf = 0;
    const spy = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setShow(scrollY > innerHeight * 0.9);
        let cur: string | null = null;
        for (const h of heads) { const e = document.getElementById(h.id); if (e && e.getBoundingClientRect().top < innerHeight * 0.3) cur = h.id; }
        setActive(cur);
      });
    };
    addEventListener('scroll', spy, { passive: true }); spy();
    return () => { removeEventListener('scroll', spy); removeEventListener('resize', measure); cancelAnimationFrame(raf); document.body.classList.remove('has-rail'); };
  }, [heads]);
  useEffect(() => { if (!show || !active) return; rail.current?.querySelector<HTMLElement>(`[data-id="${active}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [active, show]);
  if (!heads.length) return null;
  const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <nav ref={rail} className={`jc-rail ${show ? 'on' : ''}`} style={{ top }} aria-label="Sections of this page" aria-hidden={!show} inert={!show ? true : undefined}>
      <button type="button" className="jc-rail-top" aria-label="Back to the top" onClick={() => scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' })}>↑</button>
      {heads.map((h) => <a key={h.id} data-id={h.id} href={`#${h.id}`} className={active === h.id ? 'on' : ''} aria-current={active === h.id ? 'true' : undefined} onClick={(e) => { e.preventDefault(); document.getElementById(h.id)?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' }); }}>{h.title}</a>)}
    </nav>
  );
}

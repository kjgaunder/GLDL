// The shared "viewing" bar (league decision, Dec 2026): one place under the header for Season and Team.
// It takes over each page's own season and team pickers (same options, same effect), hides them, and remembers the
// last choice so the next page opens on the same season and team. Pages whose picker has an "All" choice keep their
// own default until you change it here.
import { createPortal } from 'react-dom';
import { useNavSlot } from './navPick';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMyTeam } from '../lib/myTeam';
import { PEOPLE } from '../data/league';
import { shortLabel } from '../lib/model';

type Kind = 'season' | 'team';
const LABELS: Record<Kind, string[]> = { season: ['Season'], team: ['Team', 'Manager', 'Owner', 'Who'] };
const KEY = 'gldl.view';
interface Saved { season?: string; team?: string }
const load = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
const save = (v: Saved) => { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...v })); } catch { /* blocked */ } };
interface Found { el: HTMLSelectElement; opts: { value: string; text: string }[]; value: string; hasAll: boolean; twins: HTMLSelectElement[] }

function find(kind: Kind): Found | null {
  const main = document.querySelector('main'); if (!main) return null;
  const ok = (x: HTMLSelectElement | null): x is HTMLSelectElement => !!x && !x.closest('.vb, [data-no-viewbar]');
  const el = LABELS[kind].map((l) => main.querySelector<HTMLSelectElement>(`select[aria-label="${l}"]`)).find(ok) ?? null;
  if (!el) return null;
  const opts = [...el.options].map((o) => ({ value: o.value, text: o.text.trim() }));
  // on a merged page every part reads the same season and manager, so the same picker repeated in another part
  // (same choices) is the bar's too
  const sig = (x: HTMLSelectElement) => [...x.options].map((o) => o.value).sort().join('|');
  // (pickers inside merged pages, and section pickers marked data-page-season, all read the page's one season)
  const shared = (x: HTMLSelectElement) => !!x.closest('.embedded') || x.hasAttribute('data-page-season');
  const twins = shared(el) ? LABELS[kind].flatMap((l) => [...main.querySelectorAll<HTMLSelectElement>(`select[aria-label="${l}"]`)]).filter((x) => x !== el && ok(x) && shared(x) && sig(x) === sig(el)) : [];
  return { el, opts, value: el.value, hasAll: opts.some((o) => o.value === '' || o.value === 'all' || /^all\b/i.test(o.text)), twins };
}
function pick(el: HTMLSelectElement, value: string) {
  if (el.value === value) return;
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function ViewBar() {
  const loc = useLocation(), { me } = useMyTeam();
  const [found, setFound] = useState<Record<Kind, Found | null>>({ season: null, team: null });
  const applied = useRef({ season: '', team: '' });
  useEffect(() => {
    let n = 0; const route = loc.pathname;
    const scan = () => {
      const f = { season: find('season'), team: find('team') };
      const keep = new Set<Element>([f.season?.el, ...(f.season?.twins ?? []), f.team?.el, ...(f.team?.twins ?? [])].filter((x): x is HTMLSelectElement => !!x));
      document.querySelector('main')?.querySelectorAll('select.vb-hidden').forEach((x) => { if (!keep.has(x)) x.classList.remove('vb-hidden'); });
      for (const k of ['season', 'team'] as Kind[]) { f[k]?.el.classList.add('vb-hidden'); f[k]?.twins.forEach((t) => t.classList.add('vb-hidden')); }
      // open the page on the remembered season and team (only where the page needs a single choice)
      // only while this page is still the one on screen (a late scan must never act on the next page)
      const here = () => { const h = window.location.hash.slice(1).split('?')[0] || '/'; return h === route; };
      if (here()) {
        const sv = load();
        // a picker belongs to the page it was first seen on; the page we're leaving can stay up while the next loads
        const fresh = (x: Found | null) => { if (!x) return null; if (!x.el.dataset.vbRoute) x.el.dataset.vbRoute = route; return x.el.dataset.vbRoute === route ? x : null; };
        const fs = fresh(f.season), ft = fresh(f.team);
        // each picker gets the remembered choice once, when it first appears on this page
        if (fs && applied.current.season !== route) { applied.current.season = route; if (sv.season && !fs.hasAll && fs.opts.some((o) => o.value === sv.season)) pick(fs.el, sv.season); }
        if (ft && applied.current.team !== route) { applied.current.team = route; if (sv.team && !ft.hasAll) { const o = ft.opts.find((x) => x.text.includes(sv.team!)); if (o) pick(ft.el, o.value); } }
      }
      setFound({ season: f.season && { ...f.season, value: f.season.el.value }, team: f.team && { ...f.team, value: f.team.el.value } });
    };
    applied.current = { season: '', team: '' };
    scan();
    const main = document.querySelector('main');
    let alive = true; let raf = 0;
    // parts of a long page draw as it scrolls, so keep watching (at most one scan a frame)
    const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (alive) scan(); }); };
    const mo = new MutationObserver(() => { if (alive && n++ < 4000) queue(); });
    if (main) mo.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['value'] });
    const onChange = (e: Event) => { if ((e.target as HTMLElement).tagName === 'SELECT') setTimeout(() => { if (alive) scan(); }, 0); };
    document.addEventListener('change', onChange, true);
    return () => { alive = false; cancelAnimationFrame(raf); mo.disconnect(); document.removeEventListener('change', onChange, true); };
  }, [loc.pathname]);
  const slot = useNavSlot();
  if (!found.season && !found.team) return null;
  const nameOf = (text: string) => (text.match(/\(([^)]+)\)\s*$/)?.[1] ?? text).trim();
  // the choice reads as a short button ("2026", "Kyle G."); the real picker lies on top of it, so it opens the phone's own list
  const box = (kind: Kind, f: Found, onPick: (v: string) => void) => {
    const at = f.opts.find((o) => o.value === f.value)?.text ?? '', text = kind === 'season' ? at.replace(/^Season (?=\d{4}$)/, '') : nameOf(at).split(' & ').every((n) => PEOPLE.some((p) => p.name === n)) ? shortLabel(nameOf(at)) : at;
    return <span className="vb-pick"><b aria-hidden="true">{text}</b><select aria-label={`Viewing ${kind}`} value={f.value} onChange={(e) => onPick(e.target.value)}>{f.opts.map((o) => <option key={o.value} value={o.value}>{o.text}</option>)}</select></span>;
  };
  const bar = (
    <div className="vb" role="group" aria-label="Viewing">
      {found.season && box('season', found.season, (v) => { pick(found.season!.el, v); save({ season: v }); })}
      {found.team && box('team', found.team, (v) => { pick(found.team!.el, v); const o = found.team!.opts.find((x) => x.value === v); if (o && !/^all\b/i.test(o.text)) save({ team: nameOf(o.text) }); })}
      {/* until the site knows whose team to show, tools open on the first one in the list; ask once, right where it matters */}
      {found.team && !me && <Link to="/my" className="vb-my">Set your team</Link>}
    </div>
  );
  // 4.5: on a page with a line of drop-downs these two join it, so the section buttons keep the whole row
  return slot ? createPortal(bar, slot) : bar;
}

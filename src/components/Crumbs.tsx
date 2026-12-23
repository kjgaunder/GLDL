// Breadcrumbs that follow the path you actually took (league decision, Dec 2026): Standings › Kyle Gaunder ›
// Week 6 › Josh Allen. Kept for this browser tab only. Back trims the trail; following a link to a team, game,
// player, trade, manager or season extends it; any other page starts a new trail.
import { seenText } from '../lib/seen';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';

interface Crumb { path: string; base: string; label: string }
const KEY = 'gldl.trail';
const read = (): Crumb[] => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
const write = (c: Crumb[]) => { try { sessionStorage.setItem(KEY, JSON.stringify(c.slice(-8))); } catch { /* storage blocked */ } };
/** What a page is headed while it's still loading; never kept as its name. */
const LOADING = /^(Team|Trade|Matchup|Manager|Player( \w+)?|Season|Loading.*)$/;
/** Pages deep enough to need a trail. */
const DETAIL = /^\/(team\/|matchup\/|explore\/player\/|explore\/trade\/|explore\/manager\/|explore\/season\/|wrapped\/)/;

export function Crumbs() {
  const loc = useLocation(); const nav = useNavigationType();
  const [trail, setTrail] = useState<Crumb[]>(read);
  useEffect(() => {
    const path = loc.pathname + loc.search, base = loc.pathname;
    let t = read(); if (nav === 'REPLACE' && t[t.length - 1]?.base === '/my') t = t.slice(0, -1); // My Team only passes through
    const at = t.findIndex((c) => c.base === base);
    if (nav === 'REPLACE' && t.length && t[t.length - 1].base === base) t[t.length - 1] = { ...t[t.length - 1], path };
    else if (at >= 0) t = t.slice(0, at + 1).map((c, i) => (i === at ? { ...c, path } : c)); // back, or a page already in the trail
    else if (base === '/') t = [];
    // a page you reach from the menus, search or a hub starts a new trail, so the crumbs only show the pages
    // that led here (Standings › Kyle Gaunder 2026 › Week 6 › Josh Allen), not everything visited before
    else if (!DETAIL.test(base)) t = [{ path, base, label: '' }];
    else t = [...t, { path, base, label: '' }];
    write(t); setTrail(t);
    // label each page with its heading once it has drawn, and keep correcting it until it holds still for three
    // looks (a heading can arrive late, or the old page's can linger), up to about three seconds
    let n = 0, seen = '', still = 0; let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      const h = (document.querySelector('main [data-crumb]')?.getAttribute('data-crumb') ?? seenText(document.querySelector('main h1'))).trim();
      if (h && !LOADING.test(h)) {
        if (h === seen) still++;
        else { seen = h; still = 0; const cur = read(); const i = cur.findIndex((c) => c.base === base); if (i >= 0 && cur[i].label !== h) { cur[i] = { ...cur[i], label: h }; write(cur); setTrail(cur); } }
      }
      if (n++ < 20 && still < 3) timer = setTimeout(look, 150);
    };
    timer = setTimeout(look, 80);
    return () => clearTimeout(timer);
  }, [loc.pathname, loc.search, nav]);
  if (!DETAIL.test(loc.pathname)) return null;
  const here = trail[trail.length - 1]?.label, prev = trail.slice(0, -1).filter((c) => c.label && c.label !== here).slice(-3);
  if (!prev.length) return null;
  return (
    <nav className="crumbs" aria-label="Where you came from">
      <Link to="/">Home</Link>
      {prev.map((c) => <span key={c.base}><i aria-hidden="true">›</i><Link to={c.path}>{c.label}</Link></span>)}
      <span><i aria-hidden="true">›</i><b aria-current="page">{trail[trail.length - 1]?.label || '…'}</b></span>
    </nav>
  );
}

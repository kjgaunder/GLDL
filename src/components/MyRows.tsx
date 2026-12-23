// Picks the viewer's own row out of every table and bar list on the site: any row whose first few cells (or whose label)
// name his team or him. One place for it, so a new table gets it for free. Rows are looked at again only when they change.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useMyTeam } from '../lib/myTeam';
import { shortTeam, teamPeopleLabel } from '../lib/model';

/** The names a table may use for a team, exactly as they'd stand alone in a cell. */
export const rowNames = (t: { people: string[]; teamName: string }) => [...new Set([teamPeopleLabel(t.people as never), shortTeam(t.people as never), t.teamName.trim()])].filter(Boolean);
export function isMyRow(cells: string[][], names: string[]): boolean { return cells.slice(0, 3).some((c) => c.some((x) => names.includes(x.trim()))); }

export function MyRows() {
  const { team } = useMyTeam(), { pathname } = useLocation(), key = team ? rowNames(team).join('|') : '';
  useEffect(() => {
    const main = document.querySelector('main'); if (!main || !key) return; const names = key.split('|'), seen = new WeakMap<Element, string>(); let raf = 0;
    const texts = (td: Element) => { const w = document.createTreeWalker(td, NodeFilter.SHOW_TEXT), l: string[] = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue?.trim()) l.push(n.nodeValue); return l; };
    // an attribute React doesn't manage, so a re-render can't wipe it; only tables whose text changed are looked at again
    const run = () => { raf = 0; main.querySelectorAll<HTMLTableElement>('table.tbl').forEach((tb) => {
      const rows = [...(tb.tBodies[0]?.rows ?? [])], cells = rows.map((tr) => [...tr.cells].slice(0, 3).map(texts)), sig = cells.map((c) => c.join()).join('\n'); if (seen.get(tb) === sig) return; seen.set(tb, sig);
      const hit = cells.map((c) => isMyRow(c, names)), all = hit.filter(Boolean).length > Math.max(2, rows.length / 2); // a table that's all about him has nothing to pick out
      rows.forEach((tr, i) => { if (hit[i] && !all) tr.dataset.me = ''; else delete tr.dataset.me; });
    });
      main.querySelectorAll<HTMLElement>('.bye-bars > div, .bye-bars > a, .bye-bars > button, .bye-bars > div > .bye-row, .gm-bars > div, .sob-mh').forEach((r) => { const l = r.firstElementChild; if (!l || r.matches('div:has(> .bye-row)')) return; const t = l.textContent ?? ''; if (seen.get(r) === t) return; seen.set(r, t); if (texts(l).some((x) => names.includes(x.trim()))) r.dataset.me = ''; else delete r.dataset.me; });
    };
    const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(run); }); mo.observe(main, { childList: true, subtree: true, characterData: true }); run();
    return () => { mo.disconnect(); cancelAnimationFrame(raf); main.querySelectorAll<HTMLElement>('[data-me]').forEach((x) => { delete x.dataset.me; }); };
  }, [key, pathname]);
  return null;
}

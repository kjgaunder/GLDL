import { commas, dp } from '../lib/format';
// Shared building blocks: theme toggle, team badges, sortable data tables with column explanations, count-up numbers.
import { hasTeamMark, teamAccent, TeamMarkArt } from './art';
import { Children, Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePrefersReducedMotion } from '../lib/hooks';
import { personName, shortTeam, teamPeopleLabel, type Team } from '../lib/model';
import { cellFacts } from '../lib/cellInfo';
import { seenText } from '../lib/seen';

// ---------- wall color (4.0): black walnut by default, lake green, graphite or light ----------
export type Wall = 'walnut' | 'lake' | 'graphite' | 'navy' | 'plum' | 'brick' | 'forest' | 'black' | 'light' | 'mist';
/** Ten walls (4.3). Black walnut is the default; Light and Mist are the two light ones. */
export const WALLS: [Wall, string][] = [['walnut', 'Black walnut'], ['lake', 'Lake green'], ['graphite', 'Graphite'], ['navy', 'Deep navy'], ['plum', 'Plum'], ['brick', 'Brick'], ['forest', 'Forest'], ['black', 'True black'], ['light', 'Light'], ['mist', 'Mist']];
const LIGHT_WALLS: Wall[] = ['light', 'mist'];
/** The swatch shown on each wall's button: the wall's own background color. */
export const WALL_SWATCH: Record<Wall, string> = { walnut: '#1c1814', lake: '#0a2623', graphite: '#15161a', navy: '#0d1524', plum: '#1c111f', brick: '#22110e', forest: '#102014', black: '#000000', light: '#efe7d8', mist: '#e6eaee' };
export function currentWall(): Wall {
  if (typeof document === 'undefined') return 'walnut';
  const d = document.documentElement.dataset, w = d.wall as Wall | undefined, known = !!w && WALLS.some(([k]) => k === w);
  if (d.theme === 'light') return known && LIGHT_WALLS.includes(w!) ? w! : 'light';
  return known && !LIGHT_WALLS.includes(w!) ? w! : 'walnut';
}
export function setWall(w: Wall) {
  const d = document.documentElement.dataset;
  d.theme = LIGHT_WALLS.includes(w) ? 'light' : 'dark';
  if (w === 'walnut' || w === 'light') delete d.wall; else d.wall = w; // the two originals are the plain dark and light themes
  try { localStorage.setItem('gldl.theme', d.theme); if (d.wall) localStorage.setItem('gldl.wall', d.wall); else localStorage.removeItem('gldl.wall'); } catch { /* private mode: this visit only */ }
  window.dispatchEvent(new Event('gldl-wall'));
}
export function useWall() {
  const [w, setW] = useState<Wall>(currentWall);
  useEffect(() => { const on = () => setW(currentWall()); window.addEventListener('gldl-wall', on); return () => window.removeEventListener('gldl-wall', on); }, []);
  return [w, setWall] as const;
}
/** Light or dark, for anything that only needs to know which (charts). */
export function useTheme() {
  const [w, set] = useWall();
  return [w === 'light' ? 'light' : 'dark', (v: 'dark' | 'light') => set(v === 'light' ? 'light' : 'walnut')] as const;
}
/** The header button: each tap moves to the next wall color. The full list is under Display in the Commissioner's Office. */
export function ThemeToggle() {
  const [w, set] = useWall();
  const name = WALLS.find(([k]) => k === w)![1], next = WALLS[(WALLS.findIndex(([k]) => k === w) + 1) % WALLS.length];
  return (
    <button className="theme-btn wall-btn" onClick={() => set(next[0])} aria-label={`Wall color: ${name}. Tap for ${next[1]}.`} title={`Wall color: ${name}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M4 20L20 4v16z" fill="currentColor" /></svg>
    </button>
  );
}

// ---------- team badges ----------
const TEAM_ORDER = ['kyle-gaunder', 'ryan-gaunder', 'alex-warman', 'kyle-krager', 'lucas-meyer', 'jake-taylor', 'john-baird', 'colin-brushwyler', 'creighton-lee', 'curtis-elliot', 'josh-bushu', 'jake-bushu', 'jacob-gaunder', 'josiah-goff'];
const PALETTE = ['#007eae', '#c93624', '#d99a1e', '#1f8a57', '#7a5cc4', '#e0602f', '#2f62c9', '#b8427c', '#5f7f1f', '#14928f', '#8a6d4a', '#5a6b80', '#a04a2a', '#14928f'];
/** A team's colour. The ten current teams use the colour of their mark in the league's graphics kit (4.4), so bars,
 *  borders and chips match the logo beside them; a former member, or a pairing that no longer exists,
 *  has no mark and keeps a colour from the older palette. */
export function teamColor(people: string[]) {
  const own = teamAccent(people);
  if (own) return own;
  const i = TEAM_ORDER.indexOf(people[0]);
  if (i >= 0) return PALETTE[i];
  let h = 0; for (const c of people.join()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
/** The text colour that reads on a team's colour: navy on the kit's bright colours, white on the older, darker ones. */
export function teamInk(people: string[]) {
  const c = teamColor(people), n = parseInt(c.slice(1), 16), f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
  return (L + 0.05) / 0.061 > 1.05 / (L + 0.05) ? '#0b1931' : '#fff';
}
/** Both at once for a block painted in a team's colour: --tc for the fill, --tci for words on it. */
export const teamPaint = (people: string[]) => ({ ['--tc' as string]: teamColor(people), ['--tci' as string]: teamInk(people) });
export function initials(people: string[]) {
  if (people.length > 1) return people.map((p) => personName(p)[0]).join('');
  const parts = personName(people[0] ?? '?').split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}
/** The letters in a team's square on a score card or the header: its mark from the graphics kit, or initials for
 *  anyone without one. The square loses its colour fill when it holds a mark, so both letters read. */
export function TeamLetters({ people }: { people: string[] }) {
  return hasTeamMark(people) ? <b className="mk"><TeamMarkArt people={people} /></b> : <b>{initials(people)}</b>;
}
export function TeamBadge({ people, size }: { people: string[]; size?: 'sm' | 'lg' }) {
  // the ten current teams have their own two-letter marks (Kyle's graphics kit); anyone else keeps initials on his colour
  if (hasTeamMark(people)) return <span className={`tb mark ${size ?? ''}`} aria-hidden="true"><TeamMarkArt people={people} /></span>;
  return <span className={`tb ${size ?? ''}`} style={{ ['--tb' as string]: teamColor(people) }} aria-hidden="true">{initials(people)}</span>;
}

/** Every team in one row of badges, to pick who a chart or comparison shows, or to open each one's page (names join
 *  them on wide screens). */
export function TeamPick<T extends { rosterId: number; people: Team['people'] }>({ teams, on, pick, to, label = 'Show team' }: { teams: T[]; on: (t: T) => boolean; pick?: (t: T) => void; to?: (t: T) => string; label?: string }) {
  const face = (t: T) => <><TeamBadge people={t.people} size="sm" /><span aria-hidden="true">{shortTeam(t.people)}</span></>, full = (t: T) => ({ 'aria-label': teamPeopleLabel(t.people), title: teamPeopleLabel(t.people) });
  return <div className="tpk" role="group" aria-label={label} style={{ ['--n' as string]: teams.length }}>{teams.map((t) => (to ? <Link key={t.rosterId} to={to(t)} {...full(t)}>{face(t)}</Link> : <button key={t.rosterId} type="button" aria-pressed={on(t)} {...full(t)} onClick={() => pick?.(t)}>{face(t)}</button>))}</div>;
}

// ---------- count-up number ----------
export function Num({ value, decimals, duration = 700 }: { value: number; decimals?: number; duration?: number }) {
  const reduce = usePrefersReducedMotion();
  // the real number from the first look; only a change (a live score moving) counts up
  const [v, setV] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduce || from.current === value) { from.current = value; setV(value); return; }
    const start = performance.now(), a = from.current, b = value;
    let raf = 0;
    const step = (t: number) => { const k = Math.min(1, (t - start) / duration); const e = 1 - Math.pow(1 - k, 3); setV(a + (b - a) * e); if (k < 1) raf = requestAnimationFrame(step); else from.current = b; };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduce]);
  return <>{commas(v.toFixed(decimals ?? dp()))}</>;
}

// ---------- skeleton ----------
export function Skeleton({ rows = 4, h = 44 }: { rows?: number; h?: number }) {
  return <div className="grid" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="skel" style={{ height: h }} />)}</div>;
}

// ---------- info popover ----------
export function Info({ title, text, light, more }: { title: string; text: string; light?: boolean; /** a link for the full explanation (the stat glossary) */ more?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const left = Math.min(Math.max(8, r.left - 130), window.innerWidth - 290);
    setPos({ top: r.bottom + 8, left });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!(e.target as HTMLElement).closest?.('.pop') && e.target !== btn.current) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', esc); window.addEventListener('scroll', () => setOpen(false), { once: true });
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <>
      <button ref={btn} type="button" className="info-i" style={light ? { borderColor: 'var(--muted)', color: 'var(--muted)' } : undefined} aria-label={`What is ${title}?`} aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>i</button>
      {open && <div className="pop" role="dialog" style={{ top: pos.top, left: pos.left }}><b>{title}</b>{text}{more && <Link className="pop-more" to={more} onClick={() => setOpen(false)}>How it’s worked out ›</Link>}</div>}
    </>
  );
}

// ---------- sortable data table ----------
export interface Col<T> {
  key: string; label: string; info?: string; /** stat glossary key: adds the full-explanation link to the ⓘ */ stat?: string;
  value?: (r: T) => number | string | null | undefined; // sort value
  render?: (r: T, i: number) => ReactNode;
  num?: boolean; hideMobile?: boolean; sortable?: boolean; desc?: boolean; // desc: sort high→low first
  className?: string;
}
// a leading rank column: on phones the name column next to it stays visible too
const isRank = (c: { key: string; label: ReactNode }) => c.label === '#' || c.key === 'rank' || c.key === 'rk';
// "Tap a column to sort" shows under tables until you've done it once on this device, then never again
const TIP = 'gldl.tabletip';
const tableTip = () => { try { return localStorage.getItem(TIP) !== '1'; } catch { return true; } };
const learned = () => { try { localStorage.setItem(TIP, '1'); } catch { /* storage blocked */ } };

export function DataTable<T>({ rows, cols, rowKey, initial, rowClass, caption, legend, limit, pool }: {
  rows: T[]; cols: Col<T>[]; rowKey: (r: T) => string; initial?: { key: string; dir: 'asc' | 'desc' };
  rowClass?: (r: T, i: number, sorted: boolean) => string | undefined; caption?: string; legend?: ReactNode; /** long lists start with this many rows and a button for more */ limit?: number; /** everyone to rank and average against, when the table shows only some of them (a division) */ pool?: T[];
}) {
  const [more, setMore] = useState(1), [wide, setWide] = useState(false), [tip, setTip] = useState(tableTip), [cell, setCell] = useState<{ row: string; col: string; text: string; who: string } | null>(null);
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(initial ?? null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const c = cols.find((x) => x.key === sort.key);
    if (!c?.value) return rows;
    const v = c.value;
    return [...rows].sort((a, b) => {
      const x = v(a), y = v(b);
      if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.dir === 'asc' ? d : -d;
    });
  }, [rows, cols, sort]);
  const isDefault = !sort || (initial && sort.key === initial.key && sort.dir === initial.dir);
  const click = (c: Col<T>) => {
    if (c.sortable === false || !c.value) return; learned(); setTip(false);
    setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: c.desc === false ? 'asc' : (c.num || c.desc ? 'desc' : 'asc') }));
  };
  // tap a number: what it is, where it ranks here, and how far it sits from the average
  const tap = (e: MouseEvent<HTMLTableCellElement>, r: T, c: Col<T>) => {
    if ((e.target as HTMLElement).closest('a,button,input,select,label,summary')) return; const k = rowKey(r); if (cell && cell.row === k && cell.col === c.key) { setCell(null); return; }
    const text = seenText(e.currentTarget), tr = e.currentTarget.parentElement as HTMLTableRowElement, first = [...tr.cells].find((x) => !x.classList.contains('rk')), n = first?.cloneNode(true) as HTMLElement | undefined; n?.querySelectorAll('.tb,.sub,.pos,.tag,.mk,.ns,small,input').forEach((x) => x.remove());
    if (!text || text === '—') return; learned(); setTip(false); setCell({ row: k, col: c.key, text, who: first === e.currentTarget ? '' : (n?.textContent ?? '').replace(/\s+/g, ' ').trim() });
  };
  const facts = (r: T, c: Col<T>) => { const f = cellFacts(cell!.text, c.value?.(r), (pool ?? rows).map((x) => c.value?.(x))), league = !!pool || (rows.length >= 8 && rows.length <= 10 && /team|manager/i.test(cols.find((x) => !isRank(x))?.label ?? '')); return <tr className="cellx"><td colSpan={cols.length}><div role="status"><p><b>{cell!.who ? `${cell!.who}: ` : ''}{typeof c.label === 'string' ? c.label : ''} {cell!.text}</b>{f.rank && <span>{f.rank.charAt(0).toUpperCase() + f.rank.slice(1)}</span>}{f.avg && <span>{league ? 'League average' : 'Average here'} {f.avg} ({f.diff})</span>}</p>{c.info && <p className="small">{c.info}</p>}<button type="button" aria-label="Close" onClick={() => setCell(null)}>×</button></div></td></tr>; };
  const extra = cols.some((c) => c.hideMobile), nums = cols.some((c) => c.num && (c.value || c.info));
  return (
    <>
      <div className={`tbl-wrap card ${wide ? 'allcols' : ''}`}>
        <table className="tbl dt">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead><tr>{cols.map((c) => (
            <th key={c.key} scope="col" className={`${c.num ? 'num' : ''} ${c.hideMobile ? 'hide-m' : ''} ${isRank(c) ? 'rk' : ''}`} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
              {c.sortable !== false && c.value
                ? <button className={`thbtn ${c.info ? 'has-info' : ''}`} title={c.info} onClick={() => click(c)} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>{c.label}<span className="arr">{sort?.key === c.key ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span></button>
                : <span className={c.info ? 'has-info' : undefined} title={c.info}>{c.label}</span>}
            </th>
          ))}</tr></thead>
          <tbody>{(limit ? sorted.slice(0, limit * more) : sorted).map((r, i) => { const k = rowKey(r), open = cell?.row === k ? cols.find((c) => c.key === cell.col) : undefined; return (
            <Fragment key={k}><tr className={rowClass?.(r, i, !isDefault)}>
              {cols.map((c) => <td key={c.key} onClick={c.num && (c.value || c.info) ? (e) => tap(e, r, c) : undefined} className={`${c.num ? 'num' : ''} ${c.hideMobile ? 'hide-m' : ''} ${isRank(c) ? 'rk' : ''} ${c.className ?? ''} ${open === c ? 'cell-on' : ''}`}>{c.render ? c.render(r, i) : String(c.value?.(r) ?? '—')}</td>)}
            </tr>{open && facts(r, open)}{open && <tr hidden />}</Fragment>
          ); })}</tbody>
        </table>
      </div>
      {limit && sorted.length > limit * more && <div className="tbl-more"><button type="button" className="capped-btn" onClick={() => setMore(more * 2)}>Show more</button><span className="small muted">{Math.min(sorted.length, limit * more).toLocaleString()} of {sorted.length.toLocaleString()}</span></div>}
      {/* one guide to the columns under the table, instead of an ⓘ beside every header (narrower tables on phones) */}
      <div className="tbl-legend">
        {extra && <button type="button" className="tbl-all" aria-pressed={wide} onClick={() => setWide(!wide)}>{wide ? 'Fewer columns' : 'All columns'}</button>}
        {cols.some((c) => c.info) && (
          <details className="tbl-guide">
            <summary>What the columns mean</summary>
            <dl>{cols.filter((c) => c.info).map((c) => <div key={c.key}><dt>{c.label}</dt><dd>{c.info}{c.stat && <> <Link to={`/explore/glossary#${c.stat}`}>More ›</Link></>}</dd></div>)}</dl>
          </details>
        )}
        {tip && cols.some((c) => c.sortable !== false && c.value) && <span>Tap a column to sort{nums ? ', a number for more' : ''}</span>}
        {legend ? <span>{legend}</span> : null}
      </div>
    </>
  );
}

/** A long list a few at a time. Give it a new key when a filter changes, and it starts over. */
export function More({ first = 10, step = 10, className, style, children }: { first?: number; step?: number; className?: string; style?: React.CSSProperties; children: ReactNode }) {
  const l = Children.toArray(children), [n, setN] = useState(first);
  return <><div className={className} style={style}>{l.slice(0, n)}</div>{l.length > n && <div className="tbl-more"><button type="button" className="capped-btn" onClick={() => setN(n + step)}>Show more</button><span className="small muted">{n} of {l.length}</span></div>}</>;
}

/** Long explanations collapse to one line with an info button, so pages lead with the numbers. */
export function Fold({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`fold muted ${open ? 'open' : ''}`} style={style}>
      <button className="fold-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Hide explanation' : 'Show explanation'}>{open ? '−' : 'ⓘ'}</button>
      <div className="fold-body" onClick={() => setOpen(true)}>{children}</div>
    </div>
  );
}

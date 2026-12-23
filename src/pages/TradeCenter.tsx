// Pieces the trade tools share: deals saved on this device, and the calculator's picture of a trade (what each side
// sends, the value split, lineup impact and roster fit). Ideas themselves come from lib/tradeBrain.
import { shortLabel } from '../lib/model';
import { useState } from 'react';
import { lineupFit, slotList, GLDL_SLOTS, type FAsset } from '../lib/tradeFinder';
import { whole } from '../lib/format';

export { calcLink } from '../lib/tradeLinks';

// ---- saved deals (this device only) ----
const SAVED = 'gldl.savedDeals';
export interface Saved { link: string; title: string; at: number }
export function savedDeals(): Saved[] { try { return JSON.parse(localStorage.getItem(SAVED) ?? '[]'); } catch { return []; } }
export function toggleSaved(d: Omit<Saved, 'at'>) { const cur = savedDeals(); const has = cur.some((x) => x.link === d.link); const next = has ? cur.filter((x) => x.link !== d.link) : [{ ...d, at: Date.now() }, ...cur].slice(0, 30); try { localStorage.setItem(SAVED, JSON.stringify(next)); } catch { /* blocked */ } return !has; }
export function SaveBtn({ link, title }: { link: string; title: string }) {
  const [on, setOn] = useState(() => savedDeals().some((x) => x.link === link));
  return <button className={`save-btn ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? 'Remove from saved deals' : 'Save this deal'} title={on ? 'Saved on this device' : 'Save deal'} onClick={() => setOn(toggleSaved({ link, title }))}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg></button>;
}

const shot = (id: string) => (id.startsWith('player:') ? `https://sleepercdn.com/content/nfl/players/${id.slice(7)}.jpg` : null);
function Face({ a }: { a: FAsset }) {
  const [ok, setOk] = useState(true); const s = shot(a.id);
  return s && ok ? <img className="tc-face" src={s} alt="" loading="lazy" onError={() => setOk(false)} /> : <span className="tc-face tc-ticket" aria-hidden="true">{a.kind === 'pick' ? `${a.id.split(':')[1]} R${a.id.split(':')[2]}` : a.pos ?? '?'}</span>;
}

// ---- calculator extras ----
type Side = { r: number; out: FAsset[]; inn: FAsset[]; vin: number; vout: number };
/** Photo cards of what each side sends, the value split, lineup impact and roster fit. */
export function DealExtras({ sides, lists, vals, name, slots = GLDL_SLOTS }: { sides: Side[]; lists: Map<number, FAsset[]>; vals: Map<string, { pos: string; ppg: number }>; name: (r: number) => string; slots?: string[] }) {
  if (!sides.some((s) => s.out.length)) return null;
  const info = (id: string) => vals.get(id.slice(7));
  const ids = (l: FAsset[]) => l.filter((a) => a.kind === 'player').map((a) => a.id);
  const short = (id: string) => [...lists.values()].flat().find((a) => a.id === id)?.label ?? 'A player';
  if (!slots.length) slots = GLDL_SLOTS;
  const fits = new Map(sides.map((s) => [s.r, lineupFit(ids(lists.get(s.r) ?? []), ids(s.out), ids(s.inn), info, short, slots)]));
  const imp = sides.map((s) => ({ s, before: fits.get(s.r)!.before, after: fits.get(s.r)!.after }));
  const tot = sides.reduce((t, s) => t + s.vin, 0) || 1;
  const two = sides.length === 2;
  const gap = two ? Math.abs(sides[0].vin - sides[1].vin) / Math.max(sides[0].vin, sides[1].vin, 1) : 0;
  const verdict = gap <= 0.05 ? 'Close deal' : gap <= 0.15 ? 'Slight edge' : 'Lopsided';
  const fit = (s: Side) => {
    const list = lists.get(s.r) ?? []; const lines: string[] = [];
    const after = [...list.filter((a) => !s.out.some((o) => o.id === a.id)), ...s.inn];
    const lf = fits.get(s.r)!;
    lines.push(...lf.lines.map((l) => l.text));
    if (lf.pushed.length) lines.push(`Goes to the bench: ${lf.pushed.map(short).join(', ')}.`);
    for (const pos of new Set(s.out.filter((x) => x.kind === 'player').map((x) => x.pos))) { const left = after.filter((a) => a.kind === 'player' && a.pos === pos).length; lines.push(`${pos} depth gets thinner (${left} left).`); }
    if (s.out.some((x) => x.kind === 'pick')) lines.push(`Gives up ${s.out.filter((x) => x.kind === 'pick').length} pick${s.out.filter((x) => x.kind === 'pick').length > 1 ? 's' : ''}.`);
    return lines;
  };
  const f = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`;
  return (
    <>
      <div className={two ? 'grid g2e' : 'g3e'}>{sides.map((s) => <section key={s.r} className="card tc-sends"><div className="tc-sends-h">{name(s.r)}</div><span className="tc-tag">Sends</span>{s.out.length ? s.out.map((a) => <div key={a.id} className="tc-asset"><Face a={a} /><b>{a.label}</b></div>) : <div className="small muted">Nothing yet</div>}</section>)}</div>
      {two && <section className="tc-value"><div className="tc-value-top"><h3>Dynasty value</h3><span className="dtag gold">{verdict}</span></div>
        <div className="tc-split"><i style={{ width: `${(sides[0].vin / tot) * 100}%` }}>{Math.round((sides[0].vin / tot) * 100)}%</i><i style={{ width: `${(sides[1].vin / tot) * 100}%` }}>{Math.round((sides[1].vin / tot) * 100)}%</i></div>
        <div className="small">{name(sides[0].r)} receives {whole(sides[0].vin)} · {name(sides[1].r)} receives {whole(sides[1].vin)}.</div></section>}
      <section><div className="sechead"><h3>Lineup impact</h3><span className="eyebrow">Points per game · estimate</span></div>
        <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed"><thead><tr><th>Starter points</th>{imp.map((x) => <th key={x.s.r} className="num">{name(x.s.r)}</th>)}</tr></thead>
          <tbody><tr><td>Before</td>{imp.map((x) => <td key={x.s.r} className="num">{x.before.toFixed(1)}</td>)}</tr><tr><td>After</td>{imp.map((x) => <td key={x.s.r} className="num">{x.after.toFixed(1)}</td>)}</tr>
            <tr className="hl"><td>Change</td>{imp.map((x) => <td key={x.s.r} className={`num ${x.after - x.before >= 0 ? 'g' : 'r2'}`}><b>{f(x.after - x.before)}</b></td>)}</tr></tbody></table></div>
        <div className="small muted" style={{ marginTop: 4 }}>The best lineup each roster makes in GLDL’s lineup slots ({slotList(slots)}), by points per game this season blended with last, before and after. Flex spots go to whoever scores more.</div></section>
      <section><div className="sechead"><h3>Roster fit</h3></div><div className="card pad">{sides.map((s) => <div key={s.r} className="bd-row"><b>{shortLabel(name(s.r))}</b><span>{fit(s).join(' ') || 'No change to the lineup.'}</span></div>)}</div></section>
    </>
  );
}

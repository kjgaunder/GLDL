import { useShowFormer } from '../lib/former';
import { liveParams } from '../lib/query';
import { plural, num, scorePair, scoreLine } from '../lib/format';
// Head-to-head for everyone at once: the record grid between every pair of managers, plus each head-to-head
// stat (averages, biggest wins, closest games, highest combined, streaks, recent form) ranked across all pairs.
import { Link, useSearchParams } from 'react-router-dom';
import { useAll } from './exploreData';
import { headToHead } from '../lib/history';
import { personName, type Game } from '../lib/model';
import { PEOPLE } from '../data/league';
import { gameHref, gameTag, isSeries, weekly } from '../lib/games';
import { Skeleton } from '../components/kit';

type PersonId = string;
const STATS: [string, string][] = [['record', 'Records'], ['avg', 'Average score'], ['big', 'Biggest wins'], ['close', 'Closest games'], ['high', 'Highest combined'], ['streak', 'Longest streaks'], ['form', 'Last 5']];

export default function H2HLeague() {
  const [sp, setSp] = useSearchParams();
  const stat = sp.get('stat') ?? 'record';
  const [siteFormer] = useShowFormer();
  const showFormer = sp.get('former') === '1' || (siteFormer && sp.get('former') !== '0');
  const all = useAll();
  const games = (all.data?.games ?? []).filter((g) => g.final);
  const people = PEOPLE.filter((p) => (showFormer || !p.former) && games.some((g) => g.a.people.includes(p.id as never) || g.b.people.includes(p.id as never))).map((p) => p.id as PersonId);
  const pairs = people.flatMap((a, i) => people.slice(i + 1).map((b) => ({ a, b, h: headToHead(a as never, b as never, games) }))).filter((x) => x.h.games.length);
  const rowsOf = (a: PersonId, _b: PersonId, gs: Game[]) => gs.filter((g) => g.final).map((g) => { const A = g.a.people.includes(a as never) ? g.a : g.b, B = A === g.a ? g.b : g.a; return { g, pa: A.points, pb: B.points, d: A.points - B.points }; });
  const nm = (p: PersonId) => personName(p as never);
  const link = (g: Game) => gameHref(g);
  const set = (k: string, v: string | null) => setSp((prev) => { const n = liveParams(prev); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  type Item = { key: string; who: string; text: string; sub?: string; to?: string; score: number };
  const items: Item[] = [];
  for (const { a, b, h } of pairs) {
    const r = rowsOf(a, b, h.games), w1 = rowsOf(a, b, weekly(h.games)), one = r.filter((x) => !isSeries(x.g)); // w1: single weeks; one: games one week decided
    if (!r.length) continue;
    const pairLink = `/explore/h2h?a=${a}&b=${b}`;
    if (stat === 'avg') { const ma = w1.reduce((s, x) => s + x.pa, 0) / w1.length, mb = w1.reduce((s, x) => s + x.pb, 0) / w1.length; items.push({ key: a + b, who: `${nm(a)} vs ${nm(b)}`, text: `${num(ma)} – ${num(mb)}`, sub: `${plural(r.length, 'game')}`, to: pairLink, score: ma + mb }); }
    if (stat === 'big') for (const x of one) items.push({ key: x.g.id, who: x.d > 0 ? `${nm(a)} over ${nm(b)}` : `${nm(b)} over ${nm(a)}`, text: `+${scoreLine(Math.max(x.pa, x.pb), Math.min(x.pa, x.pb)).margin}`, sub: `${x.g.season} ${gameTag(x.g)} · ${scoreLine(Math.max(x.pa, x.pb), Math.min(x.pa, x.pb)).pair}`, to: link(x.g), score: Math.abs(x.d) });
    if (stat === 'close') for (const x of one) items.push({ key: x.g.id, who: x.d >= 0 ? `${nm(a)} over ${nm(b)}` : `${nm(b)} over ${nm(a)}`, text: scoreLine(Math.max(x.pa, x.pb), Math.min(x.pa, x.pb)).margin, sub: `${x.g.season} ${gameTag(x.g)} · ${scoreLine(Math.max(x.pa, x.pb), Math.min(x.pa, x.pb)).pair}`, to: link(x.g), score: -Math.abs(x.d) });
    if (stat === 'high') for (const x of w1) items.push({ key: x.g.id, who: `${nm(a)} & ${nm(b)}`, text: num((x.pa + x.pb)), sub: `${x.g.season} ${gameTag(x.g)} · ${scorePair(x.pa, x.pb)}`, to: link(x.g), score: x.pa + x.pb });
    if (stat === 'streak') { let best = { who: '', n: 0 }, run = { who: '', n: 0 }; for (const x of r) { const w = x.d > 0 ? a : x.d < 0 ? b : ''; run = w && w === run.who ? { who: w, n: run.n + 1 } : { who: w, n: w ? 1 : 0 }; if (run.n > best.n) best = run; } if (best.n > 1) items.push({ key: a + b, who: `${nm(best.who)} over ${nm(best.who === a ? b : a)}`, text: `${best.n} straight`, to: pairLink, score: best.n }); }
    if (stat === 'form') { const last = r.slice(-5); const w = last.filter((x) => x.d > 0).length, l = last.filter((x) => x.d < 0).length; items.push({ key: a + b, who: `${nm(a)} vs ${nm(b)}`, text: last.map((x) => (x.d > 0 ? 'W' : x.d < 0 ? 'L' : 'T')).join(' '), sub: `${w}–${l} in the last ${last.length}, from ${nm(a)}’s side`, to: pairLink, score: Math.abs(w - l) }); }
  }
  items.sort((x, y) => y.score - x.score);
  const rec = (a: PersonId, b: PersonId) => { const h = headToHead(a as never, b as never, games); const w = h.reg[0] + h.post[0], l = h.reg[1] + h.post[1]; return { w, l, n: h.games.length }; };
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Head-to-head</div><h1>Every matchup</h1></div><Link className="btn ghost" to="/explore/h2h">One pair ›</Link></div>
      <div className="sortbar" role="tablist">{STATS.map(([k, l]) => <button key={k} role="tab" aria-selected={stat === k} className={`chip ${stat === k ? 'on' : ''}`} onClick={() => set('stat', k === 'record' ? null : k)}>{l}</button>)}
        <label className="small" style={{ whiteSpace: 'nowrap', marginLeft: 6 }}><input type="checkbox" checked={showFormer} onChange={(e) => set('former', e.target.checked ? '1' : siteFormer ? '0' : null)} /> Former managers</label></div>
      {!all.data ? <Skeleton rows={8} /> : stat === 'record' ? (
        <>
          <div className="tbl-wrap card"><table className="tbl h2h-matrix" data-nosort>
            <thead><tr><th>Record of ↓ vs →</th>{people.map((p) => <th key={p} className="num" title={nm(p)}>{nm(p).split(' ').map((w) => w[0]).join('')}</th>)}</tr></thead>
            <tbody>{people.map((a) => <tr key={a}><td className="mgr"><Link to={`/explore/manager/${a}`} style={{ color: 'inherit' }}>{nm(a)}</Link></td>{people.map((b) => { if (a === b) return <td key={b} className="num muted">—</td>; const r = rec(a, b); return <td key={b} className="num" style={{ background: r.n ? `hsl(${r.w > r.l ? 140 : r.w < r.l ? 5 : 45} 55% 45% / ${0.08 + Math.min(0.3, Math.abs(r.w - r.l) * 0.06)})` : undefined }}>{r.n ? <Link to={`/explore/h2h?a=${a}&b=${b}`} style={{ color: 'inherit' }}>{r.w}–{r.l}</Link> : <span className="muted">·</span>}</td>; })}</tr>)}</tbody>
          </table></div>
          <p className="muted small">Each cell is the row manager’s record against the column manager (columns use initials), regular season and playoffs together (2022 on). Tap a cell for that rivalry.</p>
        </>
      ) : (
        <div className="card pad">
          {items.slice(0, 25).map((x, i) => (
            <div key={x.key} className="ev"><div><div className="what"><span className="rk">{i + 1}</span> {x.to ? <Link to={x.to} style={{ color: 'inherit' }}>{x.who}</Link> : x.who}</div>{x.sub && <div className="muted small">{x.sub}</div>}</div><b className="mono">{x.text}</b></div>
          ))}
          {!items.length && <div className="empty">Nothing to show.</div>}
        </div>
      )}
    </>
  );
}

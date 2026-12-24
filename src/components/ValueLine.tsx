// What the market has thought of a player since the end of 2021, month by month, with every GLDL move marked on it.
// Values come from the data job's saved history (DynastyProcess, built from FantasyPros rankings), which is its own scale;
// the site's trade value is a different number.
import { useMemo } from 'react';
import { mKey, mShort, monthOf, onDay, useValueHistory } from '../lib/gmData';
import { LineChart, type LineMark } from './LineChart';
import type { AllData } from '../lib/allData';
import { playerTimeline, type MoveEvent } from '../lib/moves';
import { plural } from '../lib/format';

const num = (n: number) => Math.round(n).toLocaleString('en-US');
const lab = (m: string) => { const [y, mo] = m.split('-'); return `${new Date(Date.UTC(Number(y), Number(mo) - 1, 15)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })} ’${y.slice(2)}`; };
const monthKey = (ts: number) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).slice(0, 7);

export function ValueLine({ pid, events, all }: { pid: string; events: MoveEvent[] | undefined; all?: AllData }) {
  const H = useValueHistory(), v = H.data?.p[pid];
  const X = useMemo(() => {
    if (!H.data || !v) return null; const from = Math.max(0, v.findIndex((x) => x > 0)), months = H.data.months.slice(from), vals = v.slice(from).map((x) => x * 10); if (months.length < 4 || Math.max(...vals) < 100) return null;
    const who = (s: string, r: number | null) => { const t = all?.seasons.find((x) => x.season === s)?.teams.find((y) => y.rosterId === r); return t ? mShort(mKey(t.people)) : null; };
    const moves = playerTimeline(events ?? [], pid).filter((e) => e.kind !== 'import').flatMap((e) => { const l = e.legs.find((k) => k.asset === `player:${pid}`)!, a = who(e.season, l.from), b = who(e.season, l.to), i = months.indexOf(monthKey(e.ts)); const text = e.kind === 'draft' ? `Drafted by ${b}` : e.kind === 'expansion' ? `Taken by ${b} in the supplemental draft` : e.kind === 'trade' ? `Traded from ${a} to ${b}` : b ? `Picked up by ${b}` : a ? `Let go by ${a}` : null; return i >= 0 && text ? [{ i, text, ts: e.ts, id: e.id }] : []; }).sort((a, b) => a.ts - b.ts);
    const best = vals.indexOf(Math.max(...vals)); return { months, vals, moves, best };
  }, [H.data, v, events, pid, all]);
  if (!X) return null; const now = X.vals[X.vals.length - 1], top = X.vals[X.best], last = X.moves[X.moves.length - 1], then = last ? X.vals[last.i] : null;
  const marks: LineMark[] = X.moves.map((m) => ({ i: m.i, id: 'v', title: `${m.text}, ${onDay(m.ts)}`, big: true })), drop = top > 0 ? Math.round((1 - now / top) * 100) : 0;
  return (
    <section className="card pad">
      <div className="ms-head"><h3>What he’s been worth</h3></div>
      <p style={{ margin: '0 0 8px' }}>{X.best === X.vals.length - 1 ? `At his highest price yet: ${num(now)}.` : drop < 5 ? `Close to his peak of ${num(top)} in ${monthOf(Date.parse(`${X.months[X.best]}-15T12:00:00Z`))}.` : `Peaked at ${num(top)} in ${monthOf(Date.parse(`${X.months[X.best]}-15T12:00:00Z`))}; ${now > 0 ? `${num(now)} now, down ${drop}%` : 'no market value now'}.`}{last && then != null && then > 0 && X.months.length - 1 - last.i >= 2 ? ` ${last.text} at ${num(then)}.` : ''}</p>
      <LineChart labels={X.months.map(lab)} series={[{ id: 'v', name: 'Market value', values: X.vals, color: 'var(--c1)' }]} fmt={(n) => (n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : num(n))} label="Market value by month" min={0} marks={marks} tip={(i) => X.moves.filter((m) => m.i === i).map((m) => <span key={m.id}>{m.text}</span>)} plain height={190} ticks={X.months.length > 26 ? X.months.map((m, i) => (m.endsWith('-01') && i > 3 && i < X.months.length - 2 ? i : -1)).filter((i) => i >= 0) : undefined} />
      {X.moves.length > 0 && <details className="emb-how"><summary>His price at {plural(X.moves.length, 'GLDL move')}</summary><div className="tbl-wrap"><table className="tbl"><thead><tr><th>When</th><th>Move</th><th className="num">Worth then</th></tr></thead><tbody>{[...X.moves].reverse().map((m) => <tr key={m.id}><td>{onDay(m.ts)}</td><td>{m.text}</td><td className="num">{num(X.vals[m.i])}</td></tr>)}</tbody></table></div></details>}
      <p className="small muted" style={{ margin: '8px 0 0' }}>Superflex market values from DynastyProcess (FantasyPros rankings), one a month. They’re a different scale from the site’s trade value, so compare the shape, not the number.</p>
    </section>
  );
}

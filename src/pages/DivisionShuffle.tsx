import { liveParams } from '../lib/query';
// Division shuffle: swap two teams' divisions with every score and record kept, and see who makes the
// playoffs. Hypothetical only; real standings never change.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll } from './exploreData';
import { DIVISIONAL_FROM, shortTeam, teamPeopleLabel } from '../lib/model';
import { ctxFor, field, swapDivisions, type Field } from '../lib/replay';
import { usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';

export default function DivisionShuffle() {
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'swap', label: 'Try a swap' }, { key: 'splits', label: 'All splits' }, { key: 'rules', label: 'Rules' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => Number(s.season) >= DIVISIONAL_FROM && all.data!.games.some((g) => g.season === s.season && g.type === 'regular' && g.final));
  const season = sp.get('season') ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const ctx = useMemo(() => (sd && all.data ? ctxFor(sd, all.data.games) : null), [sd, all.data]);
  const weeks = ctx ? [...new Set(ctx.reg.map((g) => g.weeks[0]))].sort((a, b) => a - b) : [];
  const week = Number(sp.get('week') ?? weeks[weeks.length - 1] ?? 0);
  if (!all.data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  if (!sd || !ctx) return <><Head />{bar}<div className="card empty">Divisions started in {DIVISIONAL_FROM}. Division shuffle works once that season has finished games.</div></>;
  const reg = ctx.reg.filter((g) => g.weeks[0] <= week);
  const base = field(ctx, reg);
  const nm = (k: string, short = false) => (short ? shortTeam : teamPeopleLabel)(sd.teams.find((t) => t.key === k)?.people ?? []);
  const d1 = sd.teams.filter((t) => t.division === 1), d2 = sd.teams.filter((t) => t.division === 2);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/league">League tools</Link></div><h1>Division shuffle</h1></div>
        <div className="pp-sel"><select aria-label="Season" value={season} onChange={(e) => setSp({ season: e.target.value, tab }, { replace: true })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select><select aria-label="Through week" value={week} onChange={(e) => set('week', e.target.value)}>{[...weeks].reverse().map((w) => <option key={w} value={w}>Week {w}</option>)}</select></div></div>
      {bar}
      {tab === 'swap' && <Swap key={season + week} ctx={ctx} reg={reg} base={base} d1={d1.map((t) => t.key)} d2={d2.map((t) => t.key)} nm={nm} a={sp.get('a')} b={sp.get('b')} set={set} />}
      {tab === 'splits' && <Splits ctx={ctx} reg={reg} base={base} d1={d1.map((t) => t.key)} d2={d2.map((t) => t.key)} nm={nm} />}
      {tab === 'rules' && <div className="card sc-how"><h3>How the swap works</h3><ul><li>Two teams trade divisions. Every score, win and loss stays exactly as played, including head-to-head results.</li><li>Seeds are redone inside each division with the 2027 rulebook tiebreakers (C4): record, then head-to-head, then points for.</li><li>The top three in each division make the playoffs. The division winner gets the first-round bye.</li><li>Through week: only games up to that week count, so you can check the race mid-season.</li><li>Hypothetical only. Nothing here changes the real standings.</li></ul><Link to="/rules">Rulebook ›</Link></div>}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/league">League tools</Link></div><h1>Division shuffle</h1></div></div>; }
type Ctx = ReturnType<typeof ctxFor>;

function Swap({ ctx, reg, base, d1, d2, nm, a, b, set }: { ctx: Ctx; reg: Ctx['reg']; base: Field; d1: string[]; d2: string[]; nm: (k: string, short?: boolean) => string; a: string | null; b: string | null; set: (k: string, v: string | null) => void }) {
  const [A, setA] = useState(a ?? d1[0]), [B, setB] = useState(b ?? d2[0]);
  const [run, setRun] = useState(!!(a && b));
  const alt = run ? swapDivisions(ctx, A, B, reg) : null;
  const ins = alt ? [...alt.inKeys].filter((k) => !base.inKeys.has(k)) : [], outs = alt ? [...base.inKeys].filter((k) => !alt.inKeys.has(k)) : [];
  const rec = (k: string, f: Field) => { const s = f.seed.get(k)!; return `${s.w}–${s.l}${s.t ? `–${s.t}` : ''}`; };
  return (
    <>
      <h2 className="ww-h">Swap two teams</h2>
      <div className="ds-pick"><span>Division 1</span><select aria-label="Team from Division 1" value={A} onChange={(e) => { setA(e.target.value); setRun(false); }}>{d1.map((k) => <option key={k} value={k}>{nm(k)}</option>)}</select></div>
      <div className="ds-pick"><span>Division 2</span><select aria-label="Team from Division 2" value={B} onChange={(e) => { setB(e.target.value); setRun(false); }}>{d2.map((k) => <option key={k} value={k}>{nm(k)}</option>)}</select></div>
      <p className="small">Every score and record stays as played.</p>
      <button className="btn ds-go" onClick={() => { setRun(true); set('a', A); set('b', B); }}>Update playoff field</button>
      {alt && <>
        <h2 className="ww-h">Who gets in?</h2>
        {!ins.length && !outs.length ? <p className="sob-say">Same six playoff teams.{[...alt.byeKeys].some((k) => !base.byeKeys.has(k)) ? ` The bye moves to ${[...alt.byeKeys].filter((k) => !base.byeKeys.has(k)).map((k) => nm(k)).join(' and ')}.` : ''}</p> :
          <div className="ds-io">{ins.map((k) => <div key={k} className="in"><b>IN</b><span>{nm(k)}</span><small>{rec(k, alt)}</small></div>)}{outs.map((k) => <div key={k} className="out"><b>OUT</b><span>{nm(k)}</span><small>{rec(k, alt)}</small></div>)}</div>}
        {[1, 2].map((d) => <DivTable key={d} d={d} alt={alt} base={base} nm={nm} cut={ctx.cut} />)}
        <div className="sob-h"><Link to="/league?tab=bracket">Compare with the real bracket ›</Link><button className="linkish" onClick={() => { setRun(false); set('a', null); set('b', null); }}>Reset swap</button></div>
      </>}
    </>
  );
}

function DivTable({ d, alt, base, nm, cut }: { d: number; alt: Field; base: Field; nm: (k: string, short?: boolean) => string; cut: number }) {
  const rows = [...alt.seed].filter(([, s]) => s.div === d).sort((a, b) => a[1].rank - b[1].rank);
  const changed = rows.some(([k]) => alt.inKeys.has(k) !== base.inKeys.has(k));
  const [open, setOpen] = useState(changed);
  return (
    <div className={`card ${open ? 'open' : ''} ds-div`}>
      <button className="sob-mh" onClick={() => setOpen(!open)}><b>Division {d} · {changed ? 'After swap' : 'No new qualifiers'}</b><span /><em>{open ? '▲' : '▼'}</em></button>
      {open && <div className="sob-mb">
        <div className="ds-tbl"><span className="hd">Seed</span><span className="hd">Team</span><span className="hd">Record</span>
          {rows.map(([k, s]) => <span key={k} className={`ds-r ${s.rank === cut ? 'cut' : ''} ${alt.inKeys.has(k) !== base.inKeys.has(k) ? 'moved' : ''}`}><span>{s.rank}</span><b>{nm(k)}</b><span>{s.w}–{s.l}{s.t ? `–${s.t}` : ''}</span></span>)}
        </div>
        <p className="bye-foot">Top three advance. The division winner gets a bye.</p>
      </div>}
    </div>
  );
}

function Splits({ ctx, reg, base, d1, d2, nm }: { ctx: Ctx; reg: Ctx['reg']; base: Field; d1: string[]; d2: string[]; nm: (k: string, short?: boolean) => string }) {
  const all = d1.flatMap((a) => d2.map((b) => { const f = swapDivisions(ctx, a, b, reg); const ins = [...f.inKeys].filter((k) => !base.inKeys.has(k)); return { a, b, ins, outs: [...base.inKeys].filter((k) => !f.inKeys.has(k)), byes: [...f.byeKeys].filter((k) => !base.byeKeys.has(k)) }; }));
  const changing = all.filter((x) => x.ins.length || x.byes.length).sort((x, y) => y.ins.length - x.ins.length || y.byes.length - x.byes.length);
  const luck = ctx.sd.teams.map((t) => ({ k: t.key, gain: all.filter((x) => x.ins.includes(t.key)).length, lose: all.filter((x) => x.outs.includes(t.key)).length })).sort((a, b) => b.lose - b.gain - (a.lose - a.gain));
  return (
    <>
      <h2 className="ww-h">All {all.length} one-for-one swaps</h2>
      <p className="sob-say">{changing.length} of {all.length} swaps change the playoff field or a bye.</p>
      {changing.length > 0 && <div className="card nm-lgl">{changing.map((x) => <div key={x.a + x.b} className="nm-lg"><span><b>{nm(x.a, true)} ⇄ {nm(x.b, true)}</b><small>{[x.ins.length ? `In: ${x.ins.map((k) => nm(k, true)).join(', ')}` : '', x.outs.length ? `Out: ${x.outs.map((k) => nm(k, true)).join(', ')}` : '', x.byes.length ? `New bye: ${x.byes.map((k) => nm(k, true)).join(', ')}` : ''].filter(Boolean).join(' · ')}</small></span><span /><Link to={`?tab=swap&a=${x.a}&b=${x.b}`}>Try ›</Link></div>)}</div>}
      <h2 className="ww-h">Who the divisions helped</h2>
      <div className="card nm-lgl">{luck.map((x) => <div key={x.k} className="nm-lg"><span><b>{nm(x.k)}</b><small>{base.inKeys.has(x.k) ? 'In the playoffs as played' : 'Out as played'}</small></span><span className="small">{x.lose ? `out in ${x.lose} swap${x.lose === 1 ? '' : 's'}` : ''}{x.lose && x.gain ? ' · ' : ''}{x.gain ? `in with ${x.gain}` : ''}</span><em>{x.lose > x.gain ? 'Helped' : x.gain > x.lose ? 'Hurt' : '—'}</em></div>)}</div>
      <p className="small muted">“Helped” means more swaps would have knocked the team out than let it in; “Hurt” is the reverse.</p>
    </>
  );
}

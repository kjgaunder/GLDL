// The plan: where a team stands, which way to go, what to do with every asset, and a whole rebuild (or run at a title)
// played out one make-believe trade at a time. After each trade the entire league is ranked again. The plan lives in the
// address, so it can be sent to someone; saved plans and protected players stay on this device. Nothing touches Sleeper.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { liveParams } from '../lib/query';
import { TRADES_CLOSED, useBrain } from './brainData';
import { useMyPerson } from '../lib/gameday';
import { usePref } from '../lib/hooks';
import { teamPeopleLabel } from '../lib/model';
import { ordinal, rate } from '../lib/format';
import { useParamKey } from '../components/nav';
import { Skeleton } from '../components/kit';
import { DataStatus } from '../components/ui';
import { Assets, DealCard, DealsHow } from '../components/DealCard';
import { finderHref } from '../lib/tradeLinks';
import { DO, KIND, STRATEGY, advise, agingCost, bargains, decodePlan, encodePlan, findDeals, nextMoves, partnersFor, play, runPlan, snapshot, stepOf, strategyFor, threeWay, windowText, windows, type Advice, type Ask, type Deal, type Kind, type Lg, type Snapshot, type Step, type Strategy, type TA, type Three } from '../lib/tradeBrain';

const n0 = (x: number) => Math.round(x).toLocaleString('en-US'), POS = ['QB', 'RB', 'WR', 'TE'];
interface Saved { name: string; team: number; plan: string; at: number }
type Opts = { aim: Ask['aim']; years: number; keep: Set<string>; pos?: string[]; back?: Ask['back'] };

export default function Planner() {
  const B = useBrain(), { L, name, F } = B, cur = F.A.cur, [sp, setSp] = useSearchParams(), [me, setMe] = useMyPerson(), K = useParamKey(), get = (k: string) => sp.get(K(k));
  const set = (u: Record<string, string | null>, push = false) => setSp((p) => { const n = liveParams(p); for (const [k, v] of Object.entries(u)) { if (v == null || v === '') n.delete(K(k)); else n.set(K(k), v); } return n; }, { replace: !push });
  if (!cur || !F.A.vals || !L) return <><Head /><DataStatus states={F.A.states} />{B.loading ? <Skeleton rows={10} /> : <div className="card empty">Plans need player values, which didn’t load.</div>}</>;
  const mine = cur.teams.find((t) => me && t.people.includes(me as never)), rid = L.teams.has(Number(get('team'))) ? Number(get('team')) : mine?.rosterId ?? cur.teams[0].rosterId, T = L.teams.get(rid) ?? [...L.teams.values()][0];
  return (
    <>
      <Head />
      <div className="tf-me"><label>Planning for <select aria-label="My team" value={T.rid} onChange={(e) => { const r = Number(e.target.value), t = cur.teams.find((x) => x.rosterId === r); set({ team: String(r), plan: null, shop: null, go: null }); if (!me && t) setMe(t.people[0]); }}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label></div>
      <Plan key={T.rid} L={L} rid={T.rid} name={name} get={get} set={set} />
    </>
  );
}
function Head() { return <div className="pagehead"><div><div className="eyebrow">Front Office</div><h1>Plan</h1></div></div>; }

function Plan({ L, rid, name, get, set }: { L: Lg; rid: number; name: (r: number) => string; get: (k: string) => string | null; set: (u: Record<string, string | null>, push?: boolean) => void }) {
  const T = L.teams.get(rid)!, W = useMemo(() => windows(L), [L]), fits = strategyFor(T.dir), strat = (get('go') as Strategy | null) ?? fits, S = STRATEGY[strat] ?? STRATEGY[fits];
  const [locks, setLocks] = usePref<string[]>(`gldl.keep.${rid}`, []), [saved, setSaved] = usePref<Saved[]>('gldl.plans', []);
  const cPos = (get('pos') ?? '').split(',').filter(Boolean), cBack = (get('back') as Ask['back'] | null) ?? undefined, target = Number(get('by') ?? L.season + S.years), years = strat === 'custom' ? Math.max(0, target - L.season) : S.years, aim: Ask['aim'] = strat === 'custom' ? (years === 0 ? 'win' : years === 1 ? 'between' : 'build') : S.aim;
  const steps = useMemo(() => decodePlan(get('plan')), [get('plan')]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = useMemo(() => runPlan(L, rid, steps), [L, rid, steps]), now = run.L, N = now.teams.get(rid)!;
  // what came in from an earlier step is part of the plan, so it isn't offered straight back out
  const keep = useMemo(() => new Set([...locks, ...run.done.flatMap((d) => d.deal.get.map((a) => a.id))]), [locks, run]);
  const opts: Opts = { aim, years, keep, pos: strat === 'custom' && cPos.length ? cPos : undefined, back: strat === 'custom' ? cBack : strat === 'now' ? undefined : aim === 'build' ? 'both' : undefined };
  const write = (l: Step[]) => set({ plan: l.length ? encodePlan(l) : null, shop: null }), add = (d: Deal) => { write([...run.done.map((x) => x.step), stepOf(d)]); document.getElementById('plan-now')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const horizon: 1 | 2 = years >= 2 ? 2 : 1, before = useMemo(() => snapshot(L, rid, horizon), [L, rid, horizon]), after = useMemo(() => (run.done.length ? snapshot(now, rid, horizon) : null), [now, rid, run, horizon]);
  const w = W.get(rid)!, cost = agingCost(L, T), hurt = T.list.filter((a) => a.hurt && T.best.ids.has(a.id)), shop = (get('shop') ?? '').split(',').filter((id) => N.list.some((a) => a.id === id));
  return (
    <>
      {/* 1 · where the team stands */}
      <section className="asm pln-d">
        <div className="asm-h"><span className={`dtag ${T.dir.cls}`}>{T.dir.label}</span><h3>{windowText(w, L.season)}</h3></div>
        <p>{T.dir.advice}</p>
        <div className="pln-w" role="img" aria-label={`Projected rank: ${w.map((x, i) => `${L.season + i}, ${ordinal(x)}`).join('; ')}`}>{w.map((x, i) => <div key={i} className={x <= 4 ? 'in' : ''}><b>{ordinal(x)}</b><span>{i === 0 ? `${L.season} lineup` : `${L.season + i}`}</span></div>)}</div>
        <details><summary>What that’s based on</summary>
          <div className="pln-r">{([['Starting lineup', T.rk.win, `${rate(T.best.total)} points a game`], ['Depth', T.rk.depth, `${rate(T.short)} with a star out`], ['Long-term value', T.rk.long, `${n0(T.value)} in players`], ['Players 25 and under', T.rk.young, ''], ['Draft picks', T.rk.picks, `${T.list.filter((a) => a.kind === 'pick' && a.id.split(':')[2] === '1').length} future firsts`]] as [string, number, string][]).map(([l, r, s]) => <div key={l}><span>{l}{s && <small>{s}</small>}</span><i aria-hidden="true">{Array.from({ length: L.n }, (_, k) => <u key={k} className={k + 1 === r ? 'on' : ''} />)}</i><b>{ordinal(r)}</b></div>)}</div>
          <ul className="gm-pts"><li>{T.needs.length ? `Thin at ${T.needs.map((p) => `${p} (${ordinal(T.posRank[p])} of ${L.n})`).join(', ')}.` : 'No thin positions.'}{T.strong.length ? ` Strong at ${T.strong.join(', ')}.` : ''}</li>{T.core != null && <li>The lineup’s core averages {T.core.toFixed(1)} years old. A normal year would take about {Math.round(cost * 100)}% of this roster’s value.</li>}<li>{hurt.length ? `Hurt right now: ${hurt.map((a) => a.label).join(', ')}.` : 'No starters are out right now.'}</li><li className="muted">Next season and the one after count each team’s best 12 assets, aged the way players their age usually have been, with picks due by then as rookies.</li></ul>
        </details>
      </section>
      {!L.open && <div className="notice">{TRADES_CLOSED}</div>}
      {/* 2 · which way to go */}
      <h3 className="gm-h">Which way do you want to go?</h3>
      <div className="pln-s" role="radiogroup" aria-label="Strategy">{(Object.keys(STRATEGY) as Strategy[]).map((k) => <button key={k} type="button" role="radio" aria-checked={strat === k} className={strat === k ? 'on' : ''} onClick={() => set({ go: k === fits ? null : k, shop: null })}><b>{STRATEGY[k].label}{k === fits && <em>Fits you</em>}</b><span>{STRATEGY[k].what}</span></button>)}</div>
      {strat === 'custom' && <Custom L={L} by={target} pos={cPos} back={cBack} set={set} />}
      {/* 3 · the plan so far */}
      <div id="plan-now" />
      <PlanNow L={L} now={now} rid={rid} run={run} name={name} before={before} after={after} horizon={horizon} opts={opts} write={write} saved={saved.filter((s) => s.team === rid)} save={(s) => setSaved([s, ...saved.filter((x) => !(x.team === s.team && x.name === s.name))].slice(0, 12))} drop={(s) => setSaved(saved.filter((x) => x !== s))} load={(s) => set({ plan: s.plan, shop: null }, true)} />
      {/* 4 · what to do next */}
      {shop.length > 0 ? <Shop L={now} rid={rid} ids={shop} opts={opts} name={name} onTry={add} close={() => set({ shop: null })} />
        : <Moves L={now} rid={rid} opts={opts} name={name} onTry={add} first={!run.done.length} />}
      {aim === 'win' && shop.length === 0 && <Bargains L={now} rid={rid} name={name} />}
      {/* 5 · every asset */}
      <AssetList L={now} rid={rid} opts={opts} locks={locks} lock={(id) => setLocks(locks.includes(id) ? locks.filter((x) => x !== id) : [...locks, id])} shop={shop} pick={(ids) => { set({ shop: ids.join(',') || null }); if (ids.length === 1 && !shop.length) document.getElementById('plan-next')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
      <details className="emb-how"><summary>How the plan works</summary><ul className="small">
        <li>Every trade you add is played out for both teams, then all ten rosters are ranked again. Nobody can be used twice: a traded player leaves your list, and what you get stays with the plan.</li>
        <li><b>Values</b> are the site’s trade ratings. <b>What they’ll be worth later</b> comes from what players that position and age were really worth a year or two after, {L.aging ? `from market history through ${new Date(L.aging.built).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}` : 'when that history has loaded'}. Cautious and optimistic are the usual spread around it, not the best and worst case.</li>
        <li><b>Advice on each asset</b> looks at age, whether he starts for you, how his price has moved lately, injuries and which way you’re going. A young player who’s down or hurt is usually worth waiting on.</li>
        <li><b>Picks</b> are priced at what GLDL’s own picks from that spot have become. Slots for next year’s draft use the standings today.</li>
        <li>These are make-believe trades. Real ones still happen in Sleeper.</li>
      </ul></details>
      <DealsHow />
    </>
  );
}

function Custom({ L, by, pos, back, set }: { L: Lg; by: number; pos: string[]; back?: Ask['back']; set: (u: Record<string, string | null>) => void }) {
  const flip = (p: string) => (pos.includes(p) ? pos.filter((x) => x !== p) : [...pos, p]).join(',');
  return <div className="card pad pln-c"><div className="tf-aim"><span>Ready to win in</span>{[0, 1, 2, 3].map((k) => <button key={k} type="button" className={`chip ${by === L.season + k ? 'on' : ''}`} aria-pressed={by === L.season + k} onClick={() => set({ by: String(L.season + k) })}>{L.season + k}</button>)}</div>
    <div className="tf-aim"><span>Looking for</span>{POS.map((p) => <button key={p} type="button" className={`chip ${pos.includes(p) ? 'on' : ''}`} aria-pressed={pos.includes(p)} onClick={() => set({ pos: flip(p) })}>{p}</button>)}</div>
    <div className="tf-aim"><span>Get back</span>{([[undefined, 'Anything'], ['picks', 'Picks'], ['youth', 'Young players'], ['both', 'Either']] as const).map(([k, l]) => <button key={l} type="button" className={`chip ${back === k ? 'on' : ''}`} aria-pressed={back === k} onClick={() => set({ back: k ?? null })}>{l}</button>)}</div>
    <p className="small muted">Protect anyone you won’t trade in the list below.</p></div>;
}

/** The plan so far, the team before and after it, and saved plans to compare with. */
function PlanNow({ L, now, rid, run, name, before, after, horizon, opts, write, saved, save, drop, load }: { L: Lg; now: Lg; rid: number; run: ReturnType<typeof runPlan>; name: (r: number) => string; before: Snapshot; after: Snapshot | null; horizon: 1 | 2; opts: Opts; write: (l: Step[]) => void; saved: Saved[]; save: (s: Saved) => void; drop: (s: Saved) => void; load: (s: Saved) => void }) {
  const [vs, setVs] = useState<string>(''), [auto, setAuto] = useState<number | null>(null), [naming, setNaming] = useState(false), [label, setLabel] = useState(''), [said, setSaid] = useState(''), stop = useRef(false), steps = run.done.map((d) => d.step);
  useEffect(() => () => { stop.current = true; }, []);
  const other = saved.find((s) => s.name === vs), cmp = useMemo(() => (other ? snapshot(runPlan(L, rid, decodePlan(other.plan)).L, rid, horizon) : null), [other, L, rid, horizon]);
  // one step at a time, so the page can draw between them
  const build = async () => { stop.current = false; const most = opts.aim === 'win' ? 3 : opts.years >= 2 ? 6 : 4; let cur = now, l = [...steps]; const kept = new Set(opts.keep); for (let i = 0; i < most && !stop.current; i++) { setAuto(i + 1); await new Promise((r) => setTimeout(r, 30)); const e = nextMoves(cur, rid, { ...opts, keep: kept }, name, 1).deals[0]; if (!e) { if (!i) setSaid('Nothing clears the bar right now, so the best plan is to hold.'); break; } e.deal.get.forEach((a) => kept.add(a.id)); cur = play(cur, e.deal); l = [...l, stepOf(e.deal)]; } setAuto(null); if (l.length > steps.length) write(l); };
  const share = async () => { try { await navigator.clipboard.writeText(window.location.href); setSaid('Link copied. Anyone who opens it sees this plan.'); } catch { setSaid('Couldn’t copy. The address bar has the link.'); } };
  return (
    <section>
      <h3 className="gm-h">{steps.length ? `Your plan: ${steps.length} trade${steps.length === 1 ? '' : 's'}` : 'Your plan'}</h3>
      {!steps.length && <p className="small" style={{ margin: '0 0 10px' }}>Nothing in it yet. Try any deal below and the whole league updates around it, or have a first draft built from the best move, then the next best after that.</p>}
      {run.done.map((d, i) => <div key={i} className="pln-t"><b className="num">{i + 1}</b><div><span>To {name(d.deal.them)}: <b>{d.deal.give.map((a) => a.label).join(', ')}</b></span><span>Back: <b>{d.deal.get.map((a) => a.label).join(', ')}</b></span></div><button type="button" className="x" aria-label={`Take out trade ${i + 1}`} onClick={() => write(steps.filter((_, k) => k !== i))}>✕</button></div>)}
      {run.bad.length > 0 && <p className="small muted">{run.bad.length === 1 ? 'One trade was' : `${run.bad.length} trades were`} left out because someone in it has already moved.</p>}
      <div className="alts-acts">
        <button type="button" className="btn-gold" onClick={build} disabled={auto != null}>{auto != null ? `Working on trade ${steps.length + auto}…` : steps.length ? 'Add the next best moves' : 'Build one for me'}</button>
        {steps.length > 0 && <><button type="button" className="chip" onClick={() => write(steps.slice(0, -1))}>Undo last</button><button type="button" className="chip" onClick={() => { write([]); setSaid(''); }}>Start over</button><button type="button" className="chip" onClick={() => setNaming(!naming)}>Save</button><button type="button" className="chip" onClick={share}>Copy link</button></>}
      </div>
      {naming && <form className="pln-sv" onSubmit={(e) => { e.preventDefault(); const nm = label.trim() || `Plan ${saved.length + 1}`; save({ name: nm, team: rid, plan: encodePlan(steps), at: Date.now() }); setNaming(false); setLabel(''); setSaid(`Saved as “${nm}” on this device.`); }}><input type="text" value={label} maxLength={30} placeholder={`Plan ${saved.length + 1}`} aria-label="Name this plan" onChange={(e) => setLabel(e.target.value)} /><button className="btn" type="submit">Save</button></form>}
      {said && <p className="small" role="status">{said}</p>}
      {after && <Compare season={L.season} horizon={horizon} a={before} b={after} c={cmp} cName={other?.name} />}
      {saved.length > 0 && <div className="alts-saved"><h4>Saved plans</h4>{saved.map((s) => <div key={s.name}><button type="button" className="linkish" onClick={() => load(s)}>{s.name}</button><span>{after && <button type="button" className={`chip ${vs === s.name ? 'on' : ''}`} onClick={() => setVs(vs === s.name ? '' : s.name)}>Compare</button>}<button type="button" className="x" aria-label={`Delete ${s.name}`} onClick={() => drop(s)}>✕</button></span></div>)}</div>}
    </section>
  );
}

function Compare({ season, horizon, a, b, c, cName }: { season: number; horizon: 1 | 2; a: Snapshot; b: Snapshot; c: Snapshot | null; cName?: string }) {
  // [label, how to show it, which way is better (0 = neither)]
  const rows: [string, (s: Snapshot) => string, (s: Snapshot) => number, 1 | -1 | 0][] = [
    ['Points a game', (s) => rate(s.ppg), (s) => s.ppg, 1], ['With a star out', (s) => rate(s.short), (s) => s.short, 1], [`${season} strength`, (s) => ordinal(s.path[0]), (s) => s.path[0], -1], [`${season + 1} projection`, (s) => ordinal(s.path[1]), (s) => s.path[1], -1], [`${season + 2} projection`, (s) => ordinal(s.path[2]), (s) => s.path[2], -1],
    ['Average age', (s) => s.age?.toFixed(1) ?? '—', (s) => s.age ?? 0, 0], ['Players 25 and under', (s) => ordinal(s.rk.young), (s) => s.rk.young, -1], ['Future firsts', (s) => String(s.firsts), (s) => s.firsts, 1], ['Draft picks', (s) => ordinal(s.rk.picks), (s) => s.rk.picks, -1], ['Depth', (s) => ordinal(s.rk.depth), (s) => s.rk.depth, -1], ['Total value today', (s) => n0(s.value + s.pickValue), (s) => s.value + s.pickValue, 1],
  ];
  const all = [a, b, ...(c ? [c] : [])], top = Math.max(...all.map((s) => s.ahead[2])), tone = (s: Snapshot, f: (s: Snapshot) => number, d: number) => { const x = (f(s) - f(a)) * d; return !d || Math.abs(x) < 0.05 ? '' : x > 0 ? 'up2' : 'dn2'; };
  return (
    <div className="pln-cmp">
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>{a.dir.label === b.dir.label ? b.dir.label : `${a.dir.label} to ${b.dir.label.toLowerCase()}`}</th><th className="num">Now</th><th className="num">After</th>{c && <th className="num">{cName}</th>}</tr></thead><tbody>{rows.map(([l, show, f, d]) => <tr key={l}><td>{l}</td><td className="num">{show(a)}</td><td className={`num ${tone(b, f, d)}`}>{show(b)}</td>{c && <td className={`num ${tone(c, f, d)}`}>{show(c)}</td>}</tr>)}</tbody></table></div>
      <h4>What it could all be worth {horizon === 2 ? 'in two years' : 'in a year'}</h4>
      <div className="pln-o">{([['Now', a], ['After', b], ...(c ? [[cName ?? 'Saved', c]] : [])] as [string, Snapshot][]).map(([l, s]) => <div key={l}><span>{l}</span><i><u style={{ left: `${(s.ahead[0] / top) * 100}%`, width: `${((s.ahead[2] - s.ahead[0]) / top) * 100}%` }} /><s style={{ left: `${(s.ahead[1] / top) * 100}%` }} /></i><b>{n0(s.ahead[1])}</b><small>cautious {n0(s.ahead[0])}, optimistic {n0(s.ahead[2])}</small></div>)}</div>
    </div>
  );
}

/** Finding moves takes a moment, so it runs after the page has drawn. */
function Moves({ L, rid, opts, name, onTry, first }: { L: Lg; rid: number; opts: Opts; name: (r: number) => string; onTry: (d: Deal) => void; first: boolean }) {
  const key = JSON.stringify([rid, opts.aim, opts.years, opts.pos, opts.back, [...opts.keep].sort()]), late = useDeferredValue(key), lateL = useDeferredValue(L), f = useMemo(() => nextMoves(lateL, rid, opts, name, 4), [lateL, late]); // eslint-disable-line react-hooks/exhaustive-deps
  const [n, setN] = useState(2), busy = late !== key || lateL !== L;
  return <section id="plan-next" className={busy ? 'busy' : ''}><h3 className="gm-h">{first ? 'Best first moves' : 'Best next moves'}</h3>{f.hold && <div className="hold"><b>The advice: hold</b><p>{f.hold}</p></div>}{f.deals.slice(0, n).map((e, i) => <DealCard key={e.deal.them + e.deal.give.map((a) => a.id).join() + e.deal.get.map((a) => a.id).join()} e={e} L={L} name={name} best={!i} onTry={() => onTry(e.deal)} />)}{f.deals.length > n && <button type="button" className="capped-btn" onClick={() => setN(n + 2)}>Show more moves</button>}</section>;
}

/** Offers for one asset, or a few sold together. */
function Shop({ L, rid, ids, opts, name, onTry, close }: { L: Lg; rid: number; ids: string[]; opts: Opts; name: (r: number) => string; onTry: (d: Deal) => void; close: () => void }) {
  const T = L.teams.get(rid)!, l = ids.map((id) => T.list.find((a) => a.id === id)!), [back, setBack] = useState<NonNullable<Ask['back']>>(opts.back ?? 'any'), keep = new Set([...opts.keep].filter((x) => !ids.includes(x))), key = ids.join() + back + opts.aim, late = useDeferredValue(key);
  const f = useMemo(() => findDeals(L, rid, { aim: opts.aim, sell: ids, back, keep }, name), [L, late]), v = advise(L, rid, l[0], opts.aim, opts.years), ps = useMemo(() => partnersFor(L, rid, l[0]).slice(0, 3), [L, ids.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const [three, setThree] = useState<Three[] | null>(null); useEffect(() => setThree(null), [ids.join(), L]); // eslint-disable-line react-hooks/exhaustive-deps
  return <section id="plan-next"><h3 className="gm-h">Offers for {l.map((a) => a.label).join(' and ')}</h3>
    <div className="card pad"><Assets l={l} />{l.length === 1 && <p style={{ margin: '4px 0 0' }}>{v.why} {v.how}</p>}</div>
    {l.length === 1 && <><h4 className="pln-h">Who should want {l[0].kind === 'pick' ? 'it' : 'him'}</h4><ol className="ptn">{ps.map((p) => <li key={p.rid}><b>{name(p.rid)}:</b> {[...p.why, ...p.not].slice(0, 4).join(' ')}</li>)}</ol></>}
    <div className="tf-aim"><span>Want back</span>{([['any', 'Anything'], ['both', 'Picks & youth'], ['picks', 'Picks'], ['youth', 'Young players']] as const).map(([k, t]) => <button key={k} type="button" className={`chip ${back === k ? 'on' : ''}`} aria-pressed={back === k} onClick={() => setBack(k)}>{t}</button>)}</div>
    {f.hold && <div className="hold"><b>{f.deals.length ? 'The advice: hold' : 'Nothing found'}</b><p>{f.hold}{f.deals.length ? ' These are the closest, for reference.' : ''}</p></div>}
    {f.deals.slice(0, 3).map((e, i) => <DealCard key={e.deal.them + e.deal.get.map((a) => a.id).join() + e.deal.give.map((a) => a.id).join()} e={e} L={L} name={name} best={!i && !f.hold} onTry={() => onTry(e.deal)} />)}
    {l.length === 1 && l[0].kind === 'player' && (three == null ? <button type="button" className="capped-btn" onClick={() => setThree(threeWay(L, rid, ids[0], opts.aim, name, f.hold ? -Infinity : (f.deals[0]?.score ?? -Infinity)))}>Look for a three-team trade</button> : !three.length ? <p className="small muted">No three-team trade beats dealing with one team directly.</p> : three.map((t, i) => <ThreeCard key={i} t={t} rid={rid} name={name} />))}
    <button type="button" className="chip" style={{ marginTop: 10 }} onClick={close}>Back to the best moves</button></section>;
}
function ThreeCard({ t, rid, name }: { t: Three; rid: number; name: (r: number) => string }) {
  const row = (r: number, gets: TA[], why: string) => <li><b>{name(r)} gets {gets.map((a) => a.label).join(' + ')}.</b> {why}</li>;
  return <article className="card pad tr3"><h4>Three teams</h4><ul className="gm-pts">{row(rid, t.back, `${n0(t.mine.sent)} out, ${n0(t.mine.got)} in.`)}{row(t.c, [t.sell], `${t.cSide.feas.label}: ${t.cSide.feas.why[0]}.`)}{row(t.r, [t.x], `${t.rSide.feas.label}: ${t.rSide.feas.why[0].replace('the two of you have', `${name(t.c)} and ${name(t.r)} have`)}.`)}</ul><p className="small muted">Three-team trades are harder to finish, so this only shows when it beats the best two-team deal.</p></article>;
}

function Bargains({ L, rid, name }: { L: Lg; rid: number; name: (r: number) => string }) {
  const l = useMemo(() => bargains(L, rid), [L, rid]); if (!l.length) return <><h3 className="gm-h">Veterans worth asking about</h3><p className="small">None right now: nobody 26 or older on a team that isn’t chasing this season would add a point a game to this lineup at a fair price.</p></>;
  return <><h3 className="gm-h">Veterans worth asking about</h3><p className="small">On teams that aren’t chasing this season, by what they’d add for the price.</p><div className="adv">{l.map((b) => <Link key={b.a.id} to={finderHref({ mode: 'player', want: b.a.id, team: rid, aim: 'win' })}><span className={`pos ${b.a.pos}`}>{b.a.pos}</span><span><b>{b.a.label}</b><small>{name(b.rid)}, {b.a.age}. Worth {n0(b.a.value)}; paying past {n0(b.most)} is too much.</small></span><em className="do keep">+{b.adds.toFixed(1)}</em></Link>)}</div></>;
}

const GROUPS: [string, Kind[]][] = [['Build around', ['cornerstone', 'key', 'block', 'future', 'pick1']], ['Worth moving', ['high', 'fading', 'premium', 'starter']], ['Wait on', ['recover', 'prospect']], ['Use to finish a deal', ['sweet', 'pick2', 'pick3', 'depth']], ['Could be cut', ['cut']]];
/** Every asset with what it is, what to do with it, and a lock to keep it out of ideas. Tick a few to sell them together. */
function AssetList({ L, rid, opts, locks, lock, shop, pick }: { L: Lg; rid: number; opts: Opts; locks: string[]; lock: (id: string) => void; shop: string[]; pick: (ids: string[]) => void }) {
  const T = L.teams.get(rid)!, list = useMemo(() => T.list.filter((a) => a.value >= 100 && a.pos !== 'K' && a.pos !== 'DEF').map((a) => advise(L, rid, a, opts.aim, opts.years)), [L, rid, opts.aim, opts.years]); // eslint-disable-line react-hooks/exhaustive-deps
  // the same kind can call for different things: a fading starter on a contender stays, so it's listed by what to do with it
  const where = (x: Advice) => (x.act === 'sell' ? 1 : x.act === 'keep' && ['fading', 'high', 'premium', 'starter', 'key'].includes(x.kind) ? 0 : x.act === 'package' || x.act === 'use' ? 3 : GROUPS.findIndex(([, k]) => k.includes(x.kind)));
  return <section><h3 className="gm-h">Everything {T.players ? 'you have' : ''}</h3><p className="small">Tap one to see offers. Tick two or three to sell them together. The lock keeps someone out of every idea.</p>
    {GROUPS.map(([t], g) => { const l = list.filter((x) => where(x) === g).sort((a, b) => b.a.value - a.a.value); if (!l.length) return null; return <Group key={t} title={g === 0 && opts.aim === 'win' ? 'Keep' : t} l={l} locks={locks} lock={lock} shop={shop} pick={pick} open={g < 2} />; })}
  </section>;
}
function Group({ title, l, locks, lock, shop, pick, open }: { title: string; l: Advice[]; locks: string[]; lock: (id: string) => void; shop: string[]; pick: (ids: string[]) => void; open: boolean }) {
  return <details className="pln-g" open={open}><summary>{title}<span>{l.length}</span></summary><div className="adv two">{l.map((x) => { const id = x.a.id, on = shop.includes(id), kept = locks.includes(id); return <div key={id} className={`${on ? 'on' : ''} ${kept ? 'kept' : ''}`}><input type="checkbox" checked={on} disabled={!on && shop.length >= 3} aria-label={`Sell ${x.a.label}`} onChange={() => pick(on ? shop.filter((s) => s !== id) : [...shop, id])} /><button type="button" onClick={() => pick([id])}><span className={`pos ${x.a.pos ?? 'pick'}`}>{x.a.pos ?? 'Pick'}</span><span><b>{x.a.label}</b><small>{KIND[x.kind].label}, {n0(x.a.value)}{x.act === 'keep' || x.a.kind === 'pick' ? '' : `. ${x.why}`}</small></span><em className={`do ${x.act}`}>{DO[x.act]}</em></button><button type="button" className="lock" aria-pressed={kept} aria-label={kept ? `${x.a.label} is protected` : `Protect ${x.a.label}`} onClick={() => lock(id)}><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d={kept ? 'M7 10V7a5 5 0 0 1 10 0v3' : 'M7 10V7a5 5 0 0 1 9.6-2'} fill="none" stroke="currentColor" strokeWidth="2.4" /><rect x="4.5" y="10" width="15" height="10.5" fill="currentColor" /></svg></button></div>; })}</div></details>;
}

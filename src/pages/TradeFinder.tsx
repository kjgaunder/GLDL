// Trade finder: say what you want, and get deals judged six ways by the shared trade engine (lib/tradeBrain). It would
// rather say "hold" than show a trade that doesn't help. Everything is an estimate; trades still happen in Sleeper.
import { ExactTeamIdeas, ManyTeamIdeas } from '../components/TrioCard';
import { usePref } from '../lib/hooks';
import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { liveParams } from '../lib/query';
import { useAssets } from './TradeLab';
import { savedDeals, toggleSaved } from './TradeCenter';
import { TRADES_CLOSED, useBrain } from './brainData';
import { useMyPerson } from '../lib/gameday';
import { teamPeopleLabel } from '../lib/model';
import { teamStrengths, GLDL_SLOTS, type FAsset } from '../lib/tradeFinder';
import { DO, KIND, advise, findDeals, partnersFor, strategyFor, STRATEGY, type Aim, type Ask, type Lg, type TA } from '../lib/tradeBrain';
import { DealCard, DealsHow } from '../components/DealCard';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { ordinal, rate } from '../lib/format';
import { useKept, useOnBlock } from '../components/TradeBlockBits';
import { useLeague } from '../lib/context';
import { Related, useParamKey } from '../components/nav';
import { blockHref } from '../lib/tradeLinks';

export function useFinder() {
  const A = useAssets();
  const teams = useMemo(() => {
    const m = new Map<number, FAsset[]>();
    for (const [rid, list] of A.assets) m.set(rid, list.map((a) => ({ id: a.id, label: a.label, value: a.value, kind: a.kind, pos: a.pos, win: a.kind === 'player' ? A.vals?.get(a.id.slice(7))?.win ?? 0 : 0, ppg: a.kind === 'player' ? A.vals?.get(a.id.slice(7))?.ppg ?? 0 : undefined })));
    return m;
  }, [A.assets, A.vals]);
  const strengths = useMemo(() => teamStrengths(teams), [teams]);
  // the league's real starting slots (QB, RB, WR, TE, 4 Flex, Superflex, K, DEF in 2026)
  const slots = useMemo(() => { const r = (A.cur?.league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s)); return r.length ? r : GLDL_SLOTS; }, [A.cur]);
  return { A, teams, strengths, slots };
}
export { startersOf } from '../lib/tradeFinder';

const MODES = [['need', 'Get better at a spot'], ['player', 'Get a player'], ['sell', 'Move someone'], ['partners', 'Best partners']] as const, POS = ['QB', 'RB', 'WR', 'TE'];
const AIMS: [Aim, string][] = [['win', 'Win now'], ['between', 'A bit of both'], ['build', 'Build']];

export default function TradeFinder() {
  const B = useBrain(), { L, name, F } = B, { A } = F, [sp0, setSp] = useSearchParams(), [me, setMe] = useMyPerson(), cur = A.cur;
  // on the Trade center its own filters get its prefix (the team whose roster the packages come from stays shared)
  const K = useParamKey(), get = (k: string) => sp0.get(K(k)), set = (u: Record<string, string | null>) => setSp((p) => { const n = liveParams(p); for (const [k, v] of Object.entries(u)) { if (v == null) n.delete(K(k)); else n.set(K(k), v); } return n; }, { replace: true });
  if (!cur || !A.vals || !L) return <><Head /><DataStatus states={A.states} />{B.loading ? <Skeleton rows={8} /> : <div className="card empty">The trade finder needs player values, which didn’t load.</div>}</>;
  const mine = cur.teams.find((t) => me && t.people.includes(me as never)), rid = L.teams.has(Number(get('team'))) ? Number(get('team')) : mine?.rosterId ?? cur.teams[0].rosterId, T = L.teams.get(rid) ?? [...L.teams.values()][0], mode = (get('mode') ?? (get('want') ? 'player' : 'need')) as (typeof MODES)[number][0], aim = (get('aim') as Aim | null) ?? STRATEGY[strategyFor(T.dir)].aim;
  return (
    <>
      <Head />
      <div className="tf-me">
        <label>Trading as <select aria-label="My team" value={rid} onChange={(e) => { const r = Number(e.target.value); set({ team: String(r), want: null, sell: null }); const t = cur.teams.find((x) => x.rosterId === r); if (!me && t) setMe(t.people[0]); }}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label>
        <p><span className={`dtag ${T.dir.cls}`}>{T.dir.label}</span> {T.needs.length ? <>Thin at {T.needs.map((p) => `${p} (${ordinal(T.posRank[p])})`).join(', ')}.</> : 'No thin spots.'}{T.strong.length ? <> Strong at {T.strong.join(', ')}.</> : null}</p>
      </div>
      {!L.open && <div className="notice">{TRADES_CLOSED}</div>}
      <div className="page-tabs" role="tablist">{MODES.map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => set({ mode: k === 'need' ? null : k })}>{l}</button>)}</div>
      {mode !== 'partners' && <div className="tf-aim" role="group" aria-label="What you’re trying to do"><span>Trying to</span>{AIMS.map(([k, l]) => <button key={k} type="button" className={`chip ${aim === k ? 'on' : ''}`} aria-pressed={aim === k} onClick={() => set({ aim: k })}>{l}</button>)}</div>}
      {mode === 'need' && <Need L={L} rid={rid} aim={aim} name={name} pos={POS.find((p) => p === get('pos')) ?? T.needs[0] ?? 'RB'} setPos={(p) => set({ pos: p })} />}
      {mode === 'player' && <GetPlayer L={L} rid={rid} aim={aim} name={name} want={get('want')} setWant={(id) => set({ want: id })} />}
      {mode === 'sell' && <Sell L={L} rid={rid} aim={aim} name={name} sell={get('sell')} pos={get('pos')} setSell={(id) => set({ sell: id })} />}
      {mode === 'partners' && <Partners L={L} rid={rid} name={name} go={(p) => set({ mode: null, pos: p })} />}
      <Saved />
      <DealsHow />
      <Related items={[{ to: '/players/values', title: 'Player values' }, { to: '/explore/trades?tab=partners', title: 'Who trades with whom' }]} />
    </>
  );
}
function Head() { return <div className="pagehead"><div><div className="eyebrow">Front Office</div><h1>Trade finder</h1></div></div>; }

/** Runs the search a moment after the page draws, so changing a setting never freezes the screen. */
function useDeals(L: Lg, rid: number, ask: Ask, name: (r: number) => string) { const key = JSON.stringify([rid, ask.aim, ask.pos, ask.want, ask.sell, ask.back, ask.starters, [...(ask.keep ?? [])]]), later = useDeferredValue(key), found = useMemo(() => findDeals(L, rid, ask, name), [L, later]); /* eslint-disable-line react-hooks/exhaustive-deps */ return { found, busy: later !== key }; }
function Results({ L, rid, ask, name }: { L: Lg; rid: number; ask: Ask; name: (r: number) => string }) {
  // 4.4: pick how many teams are in the deal (two to six) and the search is for exactly that many
  const { found, busy } = useDeals(L, rid, ask, name), [n, setN] = useState(3), [saved, setSize] = usePref('finder.teams', 2), max = Math.min(6, L.n), size = Math.max(2, Math.min(max, Number(saved) || 2));
  const two = <>
    {found.hold && <div className="hold"><b>{found.deals.length ? 'The advice: hold' : 'Nothing found'}</b><p>{found.hold}</p></div>}
    {/* when two teams can't get it done, a third is looked for without being asked, as before */}
    {found.hold && size === 2 && <ManyTeamIdeas L={L} rid={rid} ask={ask} name={name} auto upTo={3} />}
    {found.hold && found.deals.length > 0 && <h3 className="gm-h">The closest two-team deals</h3>}
    {found.deals.slice(0, n).map((e, i) => <DealCard key={e.deal.them + e.deal.get.map((a) => a.id).join() + e.deal.give.map((a) => a.id).join()} e={e} L={L} name={name} best={i === 0 && !found.hold && size === 2} />)}
    {found.deals.length > n && <button type="button" className="capped-btn" onClick={() => setN(n + 3)}>Show more ideas</button>}
    {found.looked > 0 && <p className="small muted">{found.looked.toLocaleString('en-US')} packages looked at.</p>}
  </>;
  return (
    <div className={busy ? 'busy' : ''} aria-busy={busy}>
      <div className="tf-g tf-many"><span id="tf-size">Teams in the deal</span><span className="chips" role="radiogroup" aria-labelledby="tf-size">{Array.from({ length: max - 1 }, (_, i) => i + 2).map((k) => <button key={k} type="button" role="radio" aria-checked={size === k} className={`chip ${size === k ? 'on' : ''}`} onClick={() => setSize(k)}>{k}</button>)}</span></div>
      {size === 2 ? two : <>
        <ExactTeamIdeas L={L} rid={rid} ask={ask} name={name} size={size} />
        {found.deals.length > 0 && <details className="tf-two"><summary>Two-team deals for the same thing ({found.deals.length})</summary>{two}</details>}
      </>}
    </div>
  );
}
function Guards({ firsts, setFirsts, starters, setStarters }: { firsts: boolean; setFirsts: (b: boolean) => void; starters: boolean; setStarters: (b: boolean) => void }) { return <div className="tf-g"><label><input type="checkbox" checked={firsts} onChange={(e) => setFirsts(e.target.checked)} /> Keep my first-round picks</label><label><input type="checkbox" checked={starters} onChange={(e) => setStarters(e.target.checked)} /> My starters can be offered</label></div>; }
const firstsOf = (L: Lg, rid: number) => L.teams.get(rid)!.list.filter((a) => a.kind === 'pick' && a.id.split(':')[2] === '1').map((a) => a.id);
interface P { L: Lg; rid: number; aim: Aim; name: (r: number) => string }

function Need({ L, rid, aim, name, pos, setPos }: P & { pos: string; setPos: (p: string) => void }) {
  const [firsts, setFirsts] = useState(aim !== 'win'), [starters, setStarters] = useState(aim === 'build'), T = L.teams.get(rid)!, flex = ['RB', 'WR', 'TE'], low = T.best.spots.map((s) => ({ s, a: T.list.find((a) => a.id === s.id)! })).filter((x) => x.a?.pos === pos || (flex.includes(pos) && flex.includes(x.a?.pos ?? ''))).sort((a, b) => a.s.ppg - b.s.ppg)[0];
  return <section><div className="chips" style={{ marginBottom: 6 }}>{POS.map((p) => <button key={p} type="button" className={`chip ${pos === p ? 'on' : ''}`} aria-pressed={pos === p} onClick={() => setPos(p)}>{p} <span className="muted">{ordinal(T.posRank[p])}</span></button>)}</div>
    <p className="small">Your {pos}s rank <b>{ordinal(T.posRank[pos])} of {L.n}</b>{low ? `. A new ${pos} would take ${low.a.label}’s spot (${rate(low.s.ppg)} a game)` : ''}.</p>
    <Guards firsts={firsts} setFirsts={setFirsts} starters={starters} setStarters={setStarters} /><Results L={L} rid={rid} name={name} ask={{ aim, pos: [pos], starters, keep: new Set(firsts ? firstsOf(L, rid) : []) }} /></section>;
}
function GetPlayer({ L, rid, aim, name, want, setWant }: P & { want: string | null; setWant: (id: string | null) => void }) {
  const [q, setQ] = useState(''), [firsts, setFirsts] = useState(false), [starters, setStarters] = useState(false), onBlock = useOnBlock(useLeague().current.data?.teams), kept = useKept(useLeague().current.data?.teams), all = [...L.teams.values()].filter((t) => t.rid !== rid).flatMap((t) => t.list.filter((a) => a.kind === 'player').map((a) => ({ a, r: t.rid }))), hits = q.trim().length >= 2 ? all.filter((x) => x.a.label.toLowerCase().includes(q.trim().toLowerCase())).sort((x, y) => y.a.value - x.a.value).slice(0, 8) : [], t = all.find((x) => x.a.id === want), O = t && L.teams.get(t.r);
  return <section>
    <input type="search" className="rulesearch" placeholder="Search any player on another team" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search players" />
    {hits.length > 0 && <div className="card" style={{ marginTop: 4 }}>{hits.map((x) => <button key={x.a.id} type="button" className="qa-hit" onClick={() => { setWant(x.a.id); setQ(''); }}><span className={`pos ${x.a.pos}`}>{x.a.pos}</span> <b>{x.a.label}</b> <span className="muted small">{name(x.r)}</span> <span className="mono">{Math.round(x.a.value).toLocaleString('en-US')}</span></button>)}</div>}
    {!t || !O ? <div className="card empty" style={{ marginTop: 8 }}>Search for a player you want, and the finder builds offers from your roster and picks.</div> : <>
      <div className="card pad tf-target"><span className={`pos ${t.a.pos}`}>{t.a.pos}</span><div><Link to={`/explore/player/${t.a.id.slice(7)}`}><b>{t.a.label}</b></Link>{onBlock(t.r, t.a.id.slice(7)) && <> <Link className="tag gold" to={blockHref()}>On the trade block</Link></>}{kept(t.r, t.a.id.slice(7)) && <> <Link className="tag" to={blockHref()}>Not for trade</Link></>}<div className="small muted">{name(t.r)}, {O.dir.label.toLowerCase()} · value {Math.round(t.a.value).toLocaleString('en-US')}{O.needs.length ? ` · thin at ${O.needs.join(', ')}` : ''}</div></div><button type="button" className="chip" onClick={() => setWant(null)}>Change</button></div>
      {L.locked?.has(t.a.id) ? <div className="hold"><b>Not for trade</b><p>{name(t.r)} has marked {t.a.label} as a player they won’t trade, so the finder doesn’t build offers for him. You can still try one yourself in the calculator.</p></div>
        : <><Guards firsts={firsts} setFirsts={setFirsts} starters={starters} setStarters={setStarters} /><Results L={L} rid={rid} name={name} ask={{ aim, want: t.a.id, starters, keep: new Set(firsts ? firstsOf(L, rid) : []) }} /></>}</>}
  </section>;
}
/** Everyone on the roster with what to do about him; tap one to see who'd want him and what he could bring. */
function Sell({ L, rid, aim, name, sell, pos, setSell }: P & { sell: string | null; pos: string | null; setSell: (id: string | null) => void }) {
  const T = L.teams.get(rid)!, a = T.list.find((x) => x.id === sell), [back, setBack] = useState<NonNullable<Ask['back']>>(aim === 'build' ? 'both' : 'any'), [all, setAll] = useState(false), years = STRATEGY[strategyFor(T.dir)].years, list = T.list.filter((x) => x.value >= 150 && x.pos !== 'K' && x.pos !== 'DEF' && !L.locked?.has(x.id)).map((x) => advise(L, rid, x, aim, years)).sort((x, y) => Number(y.a.pos === pos) - Number(x.a.pos === pos) || Number(y.act === 'sell') - Number(x.act === 'sell') || Number(y.act === 'package' || y.act === 'use') - Number(x.act === 'package' || x.act === 'use') || y.a.value - x.a.value);
  if (!a) return <section><p className="small">Tap anyone to see who would want him and what he could bring back. The ones worth moving are first.</p><div className="adv">{list.slice(0, all ? 99 : 12).map((x) => <button key={x.a.id} type="button" onClick={() => setSell(x.a.id)}><span className={`pos ${x.a.pos ?? 'pick'}`}>{x.a.pos ?? 'Pick'}</span><span><b>{x.a.label}</b><small>{KIND[x.kind].label}. {x.why}</small></span><em className={`do ${x.act}`}>{DO[x.act]}</em></button>)}</div>{list.length > 12 && !all && <button type="button" className="capped-btn" onClick={() => setAll(true)}>Show all {list.length}</button>}</section>;
  const v = advise(L, rid, a, aim, years), ps = partnersFor(L, rid, a).slice(0, 3);
  return <section>
    <div className="card pad tf-target"><span className={`pos ${a.pos ?? 'pick'}`}>{a.pos ?? 'Pick'}</span><div><b>{a.label}</b><div className="small muted">{KIND[v.kind].label} · value {Math.round(a.value).toLocaleString('en-US')}</div></div><button type="button" className="chip" onClick={() => setSell(null)}>Change</button></div>
    <p>{v.why} {v.how}</p>
    <h3 className="gm-h">Who should want {a.kind === 'pick' ? 'it' : 'him'}</h3><ol className="ptn">{ps.map((p) => <li key={p.rid}><b>{name(p.rid)}:</b> {[...p.why, ...p.not].slice(0, 3).join(' ')}</li>)}</ol>
    <div className="tf-aim"><span>Want back</span>{([['any', 'Anything'], ['both', 'Picks & youth'], ['picks', 'Picks'], ['youth', 'Young players']] as const).map(([k, l]) => <button key={k} type="button" className={`chip ${back === k ? 'on' : ''}`} aria-pressed={back === k} onClick={() => setBack(k)}>{l}</button>)}</div>
    <Results L={L} rid={rid} name={name} ask={{ aim, sell: [a.id], back, keep: new Set() }} />
  </section>;
}
function Partners({ L, rid, name, go }: Omit<P, 'aim'> & { go: (pos: string) => void }) {
  const M = L.teams.get(rid)!, rows = [...L.teams.values()].filter((t) => t.rid !== rid).map((T) => { const give = M.strong.filter((p) => T.needs.includes(p)), get = T.strong.filter((p) => M.needs.includes(p)), h = L.tend.get(T.rid), n = h?.with.get(rid) ?? 0, op = (M.dir.side === 'win' && T.dir.side === 'build') || (M.dir.side === 'build' && T.dir.side === 'win'), s = give.length + get.length * 1.2 + (op ? 1.4 : 0) + Math.min(0.8, n * 0.2) + (h && h.seasons ? Math.min(0.8, h.trades / h.seasons / 6) : 0); return { T, give, get, n, h, op, s }; }).sort((a, b) => b.s - a.s);
  return <section><p className="small">Best first: teams with what you’re short on, short on what you have, or headed the opposite way.</p>{rows.map(({ T, give, get, n, h, op }) => <article key={T.rid} className="card pad ptn-c"><header><b>{name(T.rid)}</b><span className={`dtag ${T.dir.cls}`}>{T.dir.label}</span></header><p>{get.length ? `Deep at ${get.join(', ')}, where you’re thin. ` : ''}{give.length ? `Thin at ${give.join(', ')}, where you’re deep. ` : ''}{op ? (M.dir.side === 'win' ? 'Building, so your picks and youth buy their veterans. ' : 'Contending, so your veterans are worth most here. ') : ''}{!get.length && !give.length && !op ? 'No obvious match. ' : ''}{h && h.seasons ? `${(h.trades / h.seasons).toFixed(1)} trades a season` : ''}{n ? `, ${n} of them with you all time` : ''}.</p>{get[0] && <button type="button" className="chip" onClick={() => go(get[0])}>Find a {get[0]}</button>}</article>)}</section>;
}
function Saved() {
  const [l, setL] = useState(savedDeals); if (!l.length) return null;
  return <section id="saved"><h3 className="gm-h">Saved deals</h3><div className="card pad">{l.map((d) => <div key={d.link} className="ev"><Link to={d.link}>{d.title}</Link><button type="button" className="chip" onClick={() => { toggleSaved(d); setL(savedDeals()); }} aria-label="Remove saved deal">✕</button></div>)}</div></section>;
}
export type { TA };

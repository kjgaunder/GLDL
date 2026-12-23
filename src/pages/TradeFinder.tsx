import { liveParams } from '../lib/query';
// Trade finder: pick a player you want or a position you need, and get fair packages from your own roster,
// shaped around what the other team is short on. Everything is an estimate; trades still happen in Sleeper.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAssets, packageValue } from './TradeLab';
import { FinderIdeas, IdeasHow, TeamTradeSnapshot } from './TradeCenter';
import { useMyPerson } from '../lib/gameday';
import { teamPeopleLabel } from '../lib/model';
import { findPackages, needsOf, NEED_SLOTS, teamStrengths, startersOf, bestLineup, GLDL_SLOTS, slotName, type FAsset, type Package } from '../lib/tradeFinder';
import { SLOT_ELIGIBLE } from '../lib/analytics';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { whole } from '../lib/format';
import { useOnBlock } from '../components/TradeBlockBits';
import { useLeague } from '../lib/context';
import { useParamKey } from '../components/nav';
import { blockHref, calcHref, calcLink, finderHref } from '../lib/tradeLinks';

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


export default function TradeFinder() {
  const { A, teams, strengths, slots } = useFinder();
  const [sp0, setSp] = useSearchParams();
  const [me, setMe] = useMyPerson();
  const cur = A.cur;
  // on the Trade center its own filters get its prefix (the team whose roster the packages come from stays shared)
  const K = useParamKey();
  const sp = { get: (k: string) => sp0.get(K(k)) };
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(K(k)); else n.set(K(k), v); return n; }, { replace: true });
  const mode = sp.get('mode') ?? 'player';
  if (!cur || !A.vals) return <><Head /><DataStatus states={A.states} />{A.loading ? <Skeleton rows={8} /> : <div className="card empty">The trade finder needs player values, which didn’t load.</div>}</>;
  const mine = cur.teams.find((t) => me && t.people.includes(me as never));
  const myRid = Number(sp.get('team') ?? mine?.rosterId ?? cur.teams[0].rosterId);
  const name = (r: number) => teamPeopleLabel(cur.teams.find((t) => t.rosterId === r)?.people ?? []);
  const myNeeds = needsOf(strengths.get(myRid), cur.teams.length);
  return (
    <>
      <Head />
      <div className="chips" style={{ alignItems: 'center', marginBottom: 6 }}>
        <label className="small">My team <select aria-label="My team" value={myRid} onChange={(e) => { const r = Number(e.target.value); set('team', String(r)); const t = cur.teams.find((x) => x.rosterId === r); if (!me && t) setMe(t.people[0]); }}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label>
        {myNeeds.length > 0 && <span className="small muted">Your thinnest spots: {myNeeds.join(', ')}</span>}
      </div>
      <TeamTradeSnapshot rid={myRid} A={A} strengths={strengths} />
      <FinderIdeas myRid={myRid} name={name} />
      <div className="page-tabs" role="tablist">{[['player', 'Get a player'], ['need', 'Fill a need'], ['partners', 'Best partners']].map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => set('mode', k === 'player' ? null : k)}>{l}</button>)}</div>
      {mode === 'player' && <GetPlayer myRid={myRid} teams={teams} strengths={strengths} n={cur.teams.length} name={name} slots={slots} sp={sp} set={set} />}
      {mode === 'need' && <FillNeed myRid={myRid} teams={teams} strengths={strengths} n={cur.teams.length} name={name} slots={slots} pos={sp.get('pos') ?? myNeeds[0] ?? 'RB'} setPos={(p) => set('pos', p)} />}
      {mode === 'partners' && <Partners myRid={myRid} strengths={strengths} n={cur.teams.length} name={name} />}
      <p className="muted small">Packages come from today's trade values and are within about 10% of even. The other team's needs are their bottom-half positions by starting strength. Every trade still happens in Sleeper.</p>
      {/* from the old Trade center hub (Dec 2026): one place to find a deal */}
      <div className="tc-links"><Link to={blockHref()}>Trade block & Expendables</Link><Link to="/players/values?tab=monopoly">Positional monopoly</Link><Link to="/players/values">Market values</Link><Link to="/explore/trades">Trade history</Link><Link to={calcHref()}>Trade calculator</Link><Link to="/explore/trades?tab=partners">Trade partners</Link></div>
      <IdeasHow />
    </>
  );
}

function Head() {
  return <div className="pagehead"><div><div className="eyebrow">Trades</div><h1>Trade finder</h1></div></div>;
}

type Common = { myRid: number; teams: Map<number, FAsset[]>; strengths: ReturnType<typeof teamStrengths>; n: number; name: (r: number) => string; slots: string[] };

function PackageCard({ p, target, myRid, them, extra }: { p: Package; target: FAsset[]; myRid: number; them: number; extra?: string }) {
  return (
    <div className="tf-pkg card pad">
      <div className="small muted">You send</div>
      <div className="tf-assets">{p.assets.map((a) => <span key={a.id} className="tf-asset">{a.pos && <span className={`pos ${a.pos}`}>{a.pos}</span>}{a.label} <span className="mono muted">{whole(a.value)}</span></span>)}</div>
      <div className="row-between small" style={{ marginTop: 6 }}>
        <span>Package {whole(p.value)} · <span className={p.diff > 0 ? 'down' : 'up'}>{Math.abs(p.diff) < 1 ? 'even' : p.diff > 0 ? `you add ${whole(p.diff)}` : `${whole(-p.diff)} in your favor`}</span>{extra ? ` · ${extra}` : ''}</span>
        <Link to={calcLink(myRid, them, target.map((t) => t.id), p.assets.map((a) => a.id))}>Open in calculator ›</Link>
      </div>
    </div>
  );
}

function GetPlayer({ myRid, teams, strengths, n, name, slots, sp, set }: Common & { sp: { get: (k: string) => string | null }; set: (k: string, v: string | null) => void }) {
  const [q, setQ] = useState('');
  const [keep, setKeep] = useState(true);
  const onBlock = useOnBlock(useLeague().current.data?.teams);
  const all = [...teams].filter(([r]) => r !== myRid).flatMap(([r, l]) => l.filter((a) => a.kind === 'player').map((a) => ({ a, r })));
  const hits = q.trim().length >= 2 ? all.filter((x) => x.a.label.toLowerCase().includes(q.trim().toLowerCase())).sort((x, y) => y.a.value - x.a.value).slice(0, 8) : [];
  const tid = sp.get('want');
  const target = all.find((x) => x.a.id === tid);
  const my = teams.get(myRid) ?? [];
  const theirNeeds = target ? needsOf(strengths.get(target.r), n) : [];
  const pk = target ? findPackages(target.a.value, my, (v) => packageValue(v), { needs: theirNeeds, exclude: keep ? startersOf(my, slots) : undefined, max: 4 }) : [];
  return (
    <section>
      <input type="search" className="rulesearch" placeholder="Search any player on another team…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search players" />
      {hits.length > 0 && <div className="card" style={{ marginTop: 4 }}>{hits.map((x) => <button key={x.a.id} className="qa-hit" onClick={() => { set('want', x.a.id); setQ(''); }}><span className={`pos ${x.a.pos}`}>{x.a.pos}</span> <b>{x.a.label}</b> <span className="muted small">{name(x.r)}</span> <span className="mono">{whole(x.a.value)}</span></button>)}</div>}
      {!target ? <div className="card empty" style={{ marginTop: 8 }}>Search for a player you want. The finder builds offers from your roster and picks.</div> : <>
        <div className="card pad tf-target">
          <span className={`pos ${target.a.pos}`}>{target.a.pos}</span>
          <div><Link to={`/explore/player/${target.a.id.slice(7)}`}><b>{target.a.label}</b></Link>{onBlock(target.r, target.a.id.slice(7)) && <> <Link className="tag gold" to={blockHref()}>On the trade block</Link></>}<div className="small muted">On {name(target.r)} · value {whole(target.a.value)}{theirNeeds.length ? ` · they're thin at ${theirNeeds.join(', ')}` : ''}</div></div>
        </div>
        <label className="small"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep my starters out of offers</label>
        {pk.length ? pk.map((p, i) => <PackageCard key={i} p={p} target={[target.a]} myRid={myRid} them={target.r} extra={p.assets.some((a) => a.pos && theirNeeds.includes(a.pos)) ? 'fills a need for them' : undefined} />)
          : <div className="card empty">No fair package of up to three pieces{keep ? ' without your starters' : ''}. {keep ? 'Try letting starters in.' : 'This player may be worth more than any three of your pieces.'}</div>}
      </>}
    </section>
  );
}

function FillNeed({ myRid, teams, strengths, n, name, slots, pos, setPos }: Common & { pos: string; setPos: (p: string) => void }) {
  const onBlock = useOnBlock(useLeague().current.data?.teams);
  const my = teams.get(myRid) ?? [];
  // the weakest starter a player at this position could replace: the lowest scorer in a lineup spot he's allowed in
  const byId = new Map(my.filter((a) => a.kind === 'player').map((a) => [a.id, a]));
  const lu = bestLineup([...byId.keys()], (id) => ({ pos: byId.get(id)!.pos, ppg: byId.get(id)!.ppg ?? 0 }), slots);
  const weakest = lu.spots.filter((s) => (SLOT_ELIGIBLE[s.slot] ?? [s.slot]).includes(pos)).sort((a, b) => a.ppg - b.ppg)[0];
  const bar = weakest?.ppg ?? 0;
  const ex = lu.ids;
  const options = [...teams].filter(([r]) => r !== myRid).flatMap(([r, l]) => l.filter((a) => a.kind === 'player' && a.pos === pos && (a.ppg ?? 0) > bar * 1.1 && a.value > 0).map((a) => ({ a, r })))
    .sort((x, y) => (y.a.ppg ?? 0) - (x.a.ppg ?? 0)).slice(0, 14)
    .map((x) => { const needs = needsOf(strengths.get(x.r), n); return { ...x, needs, pk: findPackages(x.a.value, my, (v) => packageValue(v), { needs, exclude: ex, max: 1 })[0] }; })
    .filter((x) => x.pk).slice(0, 6);
  const st = strengths.get(myRid)?.find((s) => s.pos === pos);
  return (
    <section>
      <div className="chips" style={{ marginBottom: 6 }}>{Object.keys(NEED_SLOTS).map((p) => <button key={p} className={`chip ${pos === p ? 'on' : ''}`} onClick={() => setPos(p)}>{p}</button>)}</div>
      {st && <p className="small" style={{ marginTop: 0 }}>Your {pos} group ranks <b>#{st.rank} of {n}</b>. Shown: {pos}s who score at least 10% more per game than the weakest starter they could replace{weakest ? ` (${byId.get(weakest.id)?.label}, ${weakest.ppg.toFixed(1)} a game at ${slotName(weakest.slot)})` : ''}, with an offer that leaves your starters alone.</p>}
      {options.length ? options.map((x) => (
        <div key={x.a.id}>
          <div className="tf-target small"><span className={`pos ${x.a.pos}`}>{x.a.pos}</span><span><Link to={`/explore/player/${x.a.id.slice(7)}`}><b>{x.a.label}</b></Link>{onBlock(x.r, x.a.id.slice(7)) && <> <Link className="tag gold" to={blockHref()}>On the trade block</Link></>} <span className="muted">· {name(x.r)} · value {whole(x.a.value)}</span></span></div>
          <PackageCard p={x.pk!} target={[x.a]} myRid={myRid} them={x.r} extra={x.pk!.assets.some((a) => a.pos && x.needs.includes(a.pos)) ? 'fills a need for them' : undefined} />
        </div>
      )) : <div className="card empty">No upgrades found that your bench and picks can pay for fairly.</div>}
    </section>
  );
}

function Partners({ myRid, strengths, n, name }: Omit<Common, 'teams' | 'slots'>) {
  const mine = strengths.get(myRid) ?? [];
  const myNeeds = needsOf(mine, n); const myStrong = mine.filter((s) => s.rank <= 3).map((s) => s.pos);
  const rows = [...strengths].filter(([r]) => r !== myRid).map(([r, s]) => {
    const theirNeeds = needsOf(s, n); const theirStrong = s.filter((x) => x.rank <= 3).map((x) => x.pos);
    const iHelp = myStrong.filter((p) => theirNeeds.includes(p)); const theyHelp = theirStrong.filter((p) => myNeeds.includes(p));
    return { r, iHelp, theyHelp, score: iHelp.length + theyHelp.length + (iHelp.length && theyHelp.length ? 1 : 0) };
  }).sort((a, b) => b.score - a.score);
  return (
    <section>
      <p className="small" style={{ marginTop: 0 }}>The best partners are strong where you're thin and thin where you're strong. Your strong spots (top 3): {myStrong.join(', ') || 'none'}. Thin spots: {myNeeds.join(', ') || 'none'}.</p>
      <div className="card pad">{rows.map((x) => (
        <div key={x.r} className="ev">
          <div><div className="what">{name(x.r)} {x.score >= 3 && <span className="tag ok-tag"> great fit</span>}</div>
            <div className="small muted">{x.theyHelp.length ? `They can spare ${x.theyHelp.join(', ')}` : 'Nothing you need in surplus'} · {x.iHelp.length ? `they need your ${x.iHelp.join(', ')}` : 'no clear need you fill'}</div></div>
          {x.theyHelp[0] && <Link className="small" to={finderHref({ mode: 'need', pos: x.theyHelp[0], team: myRid })}>Find a {x.theyHelp[0]} ›</Link>}
        </div>
      ))}</div>
    </section>
  );
}

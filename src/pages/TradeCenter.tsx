// Trade Center: the Hub page, trade ideas with both teams' lineup change, saved deals, and pieces the
// Calculator, Finder and Trade history pages share. Values are the site's RosterAudit-based estimates;
// PPG changes use this season's real points per game. Ideas are suggestions, not offers anyone has made.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFinder, startersOf } from './TradeFinder';
import { packageValue } from './TradeLab';
import { findPackages, needsOf, type FAsset } from '../lib/tradeFinder';
import { lineupPpg } from './PlayerDeals';
import { useMyPerson } from '../lib/gameday';
import { useTeamRanks } from '../components/teamRanks';
import { teamPeopleLabel } from '../lib/model';
import { whole } from '../lib/format';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';

export const calcLink = (me: number, them: number, get: string[], give: string[]) => `/trade-lab?teams=${me},${them}&m=${[...get.map((id) => `${id}~${me}`), ...give.map((id) => `${id}~${them}`)].join(',')}`;

// ---- saved deals (this device only) ----
const SAVED = 'gldl.savedDeals';
export interface Saved { link: string; title: string; at: number }
export function savedDeals(): Saved[] { try { return JSON.parse(localStorage.getItem(SAVED) ?? '[]'); } catch { return []; } }
export function toggleSaved(d: Omit<Saved, 'at'>) { const cur = savedDeals(); const has = cur.some((x) => x.link === d.link); const next = has ? cur.filter((x) => x.link !== d.link) : [{ ...d, at: Date.now() }, ...cur].slice(0, 30); try { localStorage.setItem(SAVED, JSON.stringify(next)); } catch { /* blocked */ } return !has; }
export function SaveBtn({ link, title }: { link: string; title: string }) {
  const [on, setOn] = useState(() => savedDeals().some((x) => x.link === link));
  return <button className={`save-btn ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? 'Remove from saved deals' : 'Save this deal'} title={on ? 'Saved on this device' : 'Save deal'} onClick={() => setOn(toggleSaved({ link, title }))}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg></button>;
}

// ---- ideas ----
export interface Idea { me: number; them: number; get: FAsset[]; give: FAsset[]; myPpg: number; theirPpg: number; style: 'best' | 'win' | 'depth' | 'value'; value: number; fit?: string }

export function useIdeas(myRid: number | undefined, opts: { goal?: string; offer?: string; protect1sts?: boolean } = {}) {
  const { A, teams, strengths } = useFinder();
  return useMemo(() => {
    if (myRid == null || !A.vals || !teams.size) return null;
    const n = teams.size;
    const info = (id: string) => { const v = A.vals!.get(id.slice(7)); return v ? { pos: v.pos, ppg: v.ppg } : undefined; };
    const ids = (l: FAsset[]) => l.filter((a) => a.kind === 'player').map((a) => a.id);
    const mine = teams.get(myRid) ?? [];
    const needs = opts.goal ? [opts.goal] : needsOf(strengths.get(myRid), n);
    const myBefore = lineupPpg(ids(mine), info);
    const pool = mine.filter((a) => !startersOf(mine).has(a.id) && (!opts.offer || (opts.offer === 'picks' ? a.kind === 'pick' : a.pos === opts.offer)) && !(opts.protect1sts && a.kind === 'pick' && a.id.split(':')[2] === '1'));
    const out: Idea[] = [];
    for (const [rid, list] of teams) {
      if (rid === myRid) continue;
      const theirBefore = lineupPpg(ids(list), info);
      const targets = list.filter((a) => a.kind === 'player' && needs.includes(a.pos ?? '') && (A.vals!.get(a.id.slice(7))?.ppg ?? 0) > 0).sort((a, b) => (b.win ?? 0) - (a.win ?? 0)).slice(0, 4);
      for (const t of targets) {
        const pk = findPackages(t.value, pool, (v) => packageValue(v), { needs: needsOf(strengths.get(rid), n), max: 2 });
        for (const p of pk) {
          const myAfter = lineupPpg([...ids(mine).filter((x) => !p.assets.some((a) => a.id === x)), t.id], info);
          const theirAfter = lineupPpg([...ids(list).filter((x) => x !== t.id), ...p.assets.filter((a) => a.kind === 'player').map((a) => a.id)], info);
          const myAfterList = [...mine.filter((x) => !p.assets.some((a) => a.id === x.id)), t];
          const theirAfterList = [...list.filter((x) => x.id !== t.id), ...p.assets];
          const ms = startersOf(myAfterList), ts = startersOf(theirAfterList);
          const first = (n: string) => n.split(' ').slice(-1)[0];
          const fitBits = [ms.has(t.id) ? `${first(t.label)} starts at ${t.pos}.` : `${first(t.label)} adds ${t.pos} depth.`,
            ...p.assets.filter((a) => a.kind === 'player').map((a) => (ts.has(a.id) ? `${first(a.label)} starts for them at ${a.pos}.` : `${first(a.label)} is ${a.pos} depth for them.`)),
            ...(p.assets.some((a) => a.kind === 'pick') ? ['They add draft capital.'] : [])];
          out.push({ me: myRid, them: rid, get: [t], give: p.assets, myPpg: myAfter - myBefore, theirPpg: theirAfter - theirBefore, style: 'best', value: p.value, fit: fitBits.join(' ') });
        }
      }
    }
    // best fit: both lineups gain (or lose least); keep one idea per partner and per target
    const fit = (i: Idea) => Math.min(i.myPpg, i.theirPpg) * 2 + i.myPpg;
    const seen = new Set<string>(); const res: Idea[] = [];
    for (const i of out.sort((a, b) => fit(b) - fit(a))) { const k = `${i.them}|${i.get[0].id}`; if (seen.has(k) || seen.has(String(i.them))) continue; seen.add(k); seen.add(String(i.them)); res.push(i); }
    res.forEach((i, k) => { i.style = k === 0 ? 'best' : i.myPpg >= 2 ? 'win' : i.give.some((a) => a.kind === 'pick') ? 'value' : 'depth'; });
    return { ideas: res, needs, myBefore };
  }, [myRid, A.vals, teams, strengths, opts.goal, opts.offer, opts.protect1sts]);
}

const STYLE_LBL: Record<Idea['style'], string> = { best: 'Best fit', win: 'Win now', depth: 'Depth', value: 'Value' };
const shot = (id: string) => (id.startsWith('player:') ? `https://sleepercdn.com/content/nfl/players/${id.slice(7)}.jpg` : null);
function Face({ a }: { a: FAsset }) {
  const [ok, setOk] = useState(true); const s = shot(a.id);
  return s && ok ? <img className="tc-face" src={s} alt="" loading="lazy" onError={() => setOk(false)} /> : <span className="tc-face tc-ticket" aria-hidden="true">{a.kind === 'pick' ? `${a.id.split(':')[1]} R${a.id.split(':')[2]}` : a.pos ?? '?'}</span>;
}

export function IdeaCard({ i, name, big }: { i: Idea; name: (rid: number) => string; big?: boolean }) {
  const link = calcLink(i.me, i.them, i.get.map((a) => a.id), i.give.map((a) => a.id));
  const f = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`;
  return (
    <article className={`tc-idea ${big ? 'big' : ''}`}>
      <div className="tc-idea-top"><span className={`tc-style s-${i.style}`}>{STYLE_LBL[i.style]} · {name(i.them)}</span><SaveBtn link={link} title={`Get ${i.get.map((a) => a.label).join(' + ')} for ${i.give.map((a) => a.label).join(' + ')}`} /></div>
      <div className="tc-swap">
        <div><span className="tc-tag">You send</span>{i.give.map((a) => <div key={a.id} className="tc-asset"><Face a={a} /><b>{a.label}</b></div>)}</div>
        <span className="tc-arrow" aria-hidden="true">⇄</span>
        <div><span className="tc-tag">You get</span>{i.get.map((a) => <div key={a.id} className="tc-asset"><Face a={a} /><b>{a.label}</b></div>)}</div>
      </div>
      <div className="tc-ppg"><span>You <b className={i.myPpg >= 0 ? 'g' : 'r2'}>{f(i.myPpg)}</b></span><span>{name(i.them).split(' ')[0]} <b className={i.theirPpg >= 0 ? 'g' : 'r2'}>{f(i.theirPpg)}</b></span></div>
      {i.fit && <div className="small tc-fit">{i.fit}</div>}
      <div className="small muted">Estimated change to each starting lineup’s points per game. Package value {whole(i.value)}.</div>
      <Link className="btn" to={link}>Analyze in calculator ›</Link>
    </article>
  );
}

export default function TradeHub() {
  const { A } = useFinder();
  const [me] = useMyPerson();
  const cur = A.cur;
  const myT = cur?.teams.find((t) => me && t.people.includes(me));
  const [pick, setPick] = useState<number | null>(null);
  const rid = pick ?? myT?.rosterId ?? cur?.teams[0]?.rosterId;
  const I = useIdeas(rid);
  const { R } = useTeamRanks();
  const { strengths } = useFinder();
  if (!cur) return <><HubHead /><DataStatus states={A.states} /><Skeleton rows={6} /></>;
  const name = (r: number) => { const t = cur.teams.find((x) => x.rosterId === r); return t ? teamPeopleLabel(t.people) : `Team ${r}`; };
  const anyVal = [...strengths.values()].some((x) => x.some((y) => y.score > 0));
  const s = rid != null && anyVal ? strengths.get(rid) : undefined;
  const need = s ? [...s].sort((a, b) => b.rank - a.rank)[0] : null, surplus = s ? [...s].sort((a, b) => a.rank - b.rank)[0] : null;
  const nextYear = String(Number(cur.season) + (cur.league.status !== 'pre_draft' && cur.league.status !== 'drafting' ? 1 : 0));
  const firsts = (A.assets.get(rid ?? -1) ?? []).filter((a) => a.kind === 'pick' && a.id.startsWith(`pick:${nextYear}:1:`)).length;
  const tag = R?.rows.find((r) => r.t.rosterId === rid)?.tag;
  const saved = savedDeals();
  return (
    <>
      <HubHead />
      <section className="tc-team">
        <div className="tc-team-top"><select aria-label="Team" value={rid} onChange={(e) => setPick(Number(e.target.value))}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>{tag && <span className={`dtag ${tag[1]}`}>{tag[0]}</span>}</div>
        <div className="tc-team-grid"><div><span>Need</span><b>{need?.pos ?? '—'}</b></div><div><span>Surplus</span><b>{surplus?.pos ?? '—'}</b></div><div><span>{nextYear} firsts</span><b>{firsts}</b></div></div>
      </section>
      <div className="sechead"><h2>Trade idea</h2><Link className="eyebrow" to="/trade-finder">See more ›</Link></div>
      {!A.vals || !anyVal ? (A.loading ? <Skeleton rows={2} h={120} /> : <div className="card empty">Trade ideas need player values, which didn’t load.</div>) : !I?.ideas.length ? <div className="card empty">No fair idea found that helps both lineups right now.</div> : <IdeaCard i={I.ideas[0]} name={name} big />}
      {saved.length > 0 && <section><div className="sechead"><h2>Saved deals</h2><span className="eyebrow">This device</span></div><div className="card pad">{saved.slice(0, 5).map((d) => <div key={d.link} className="ev"><Link to={d.link}>{d.title}</Link></div>)}</div></section>}
      <div className="tc-links"><Link to="/explore/expendables">The Expendables</Link><Link to="/explore/monopoly">Positional monopoly</Link><Link to="/trade-finder#saved">Saved deals</Link><Link to="/players/values">Market values</Link><Link to="/explore/trades">Trade trees</Link></div>
      <p className="small muted">Ideas use the site’s RosterAudit-based values and this season’s real points per game. They’re suggestions, not offers.</p>
    </>
  );
}
function HubHead() { return <div className="pagehead"><div><div className="eyebrow">Trades & Draft</div><h1>Trade center</h1></div></div>; }

// ---- calculator extras ----
type Side = { r: number; out: FAsset[]; inn: FAsset[]; vin: number; vout: number };
/** Photo cards of what each side sends, the value split, lineup impact and roster fit. */
export function DealExtras({ sides, lists, vals, name }: { sides: Side[]; lists: Map<number, FAsset[]>; vals: Map<string, { pos: string; ppg: number }>; name: (r: number) => string }) {
  if (!sides.some((s) => s.out.length)) return null;
  const info = (id: string) => vals.get(id.slice(7));
  const ids = (l: FAsset[]) => l.filter((a) => a.kind === 'player').map((a) => a.id);
  const imp = sides.map((s) => { const list = lists.get(s.r) ?? []; const before = lineupPpg(ids(list), info); const after = lineupPpg([...ids(list).filter((x) => !s.out.some((o) => o.id === x)), ...ids(s.inn)], info); return { s, before, after }; });
  const tot = sides.reduce((t, s) => t + s.vin, 0) || 1;
  const two = sides.length === 2;
  const gap = two ? Math.abs(sides[0].vin - sides[1].vin) / Math.max(sides[0].vin, sides[1].vin, 1) : 0;
  const verdict = gap <= 0.05 ? 'Close deal' : gap <= 0.15 ? 'Slight edge' : 'Lopsided';
  const fit = (s: Side) => {
    const list = lists.get(s.r) ?? []; const lines: string[] = [];
    const after = [...list.filter((a) => !s.out.some((o) => o.id === a.id)), ...s.inn];
    const st = startersOf(after);
    for (const a of s.inn.filter((x) => x.kind === 'player')) lines.push(st.has(a.id) ? `${a.label} would start at ${a.pos}.` : `${a.label} would be ${a.pos} depth, not a starter.`);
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
        <div className="small muted" style={{ marginTop: 4 }}>The best lineup this season’s points per game allow (QB 2, RB 3, WR 4, TE 2), before and after.</div></section>
      <section><div className="sechead"><h3>Roster fit</h3></div><div className="card pad">{sides.map((s) => <div key={s.r} className="bd-row"><b>{name(s.r).split(' ')[0]}</b><span>{fit(s).join(' ') || 'No change to the lineup.'}</span></div>)}</div></section>
    </>
  );
}

/** Finder top section: goal and offering pickers, protect firsts, sorted ideas with both PPG changes. */
export function FinderIdeas({ myRid, name }: { myRid: number; name: (r: number) => string }) {
  const [goal, setGoal] = useState('');
  const [offer, setOffer] = useState('');
  const [protect, setProtect] = useState(true);
  const [sort, setSort] = useState<'fit' | 'me' | 'value'>('fit');
  const [compare, setCompare] = useState(false);
  const I = useIdeas(myRid, { goal: goal || undefined, offer: offer || undefined, protect1sts: protect });
  const list = (I?.ideas ?? []).slice().sort((a, b) => (sort === 'me' ? b.myPpg - a.myPpg : sort === 'value' ? b.value - a.value : 0)).slice(0, 3);
  const saved = savedDeals();
  return (
    <section className="tc-finder">
      <div className="tc-finder-ctl">
        <label>Goal <select value={goal} onChange={(e) => setGoal(e.target.value)}><option value="">Upgrade my thinnest spot{I?.needs.length ? ` (${I.needs[0]})` : ''}</option>{['QB', 'RB', 'WR', 'TE'].map((p) => <option key={p} value={p}>Upgrade {p}</option>)}</select></label>
        <label>Offering <select value={offer} onChange={(e) => setOffer(e.target.value)}><option value="">Any depth</option>{['QB', 'RB', 'WR', 'TE'].map((p) => <option key={p} value={p}>{p} depth</option>)}<option value="picks">Picks</option></select></label>
        <label className="tc-check"><input type="checkbox" checked={protect} onChange={(e) => setProtect(e.target.checked)} /> Protect my 1sts</label>
      </div>
      <div className="sechead"><h2>{list.length} trade idea{list.length === 1 ? '' : 's'}</h2><select aria-label="Sort ideas" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="fit">Best fit</option><option value="me">Most help for me</option><option value="value">Biggest deal</option></select></div>
      <p className="small muted" style={{ marginTop: -6 }}>Estimated starter points-per-game change for both teams.</p>
      {!I ? <Skeleton rows={2} h={120} /> : list.length ? <div className="tc-ideas">{list.map((i) => <IdeaCard key={i.them + i.get[0].id} i={i} name={name} />)}</div> : <div className="card empty">No fair ideas with these filters. Try another goal or offering.</div>}
      {list.length > 1 && <button className="btn ghost" style={{ width: '100%', marginTop: 8 }} onClick={() => setCompare(!compare)}>{compare ? 'Hide comparison' : `Compare all ${list.length} deals`}</button>}
      {compare && <div className="card" style={{ overflowX: 'auto', marginTop: 8 }}><table className="tbl missed"><thead><tr><th>Deal</th><th className="num">You PPG</th><th className="num">Them PPG</th><th className="num">Value</th></tr></thead>
        <tbody>{list.map((i) => <tr key={i.them + i.get[0].id}><td>Get {i.get.map((a) => a.label).join(' + ')} from {name(i.them)}<small>Send {i.give.map((a) => a.label).join(' + ')}</small></td><td className={`num ${i.myPpg >= 0 ? 'g' : 'r2'}`}>{i.myPpg >= 0 ? '+' : '−'}{Math.abs(i.myPpg).toFixed(1)}</td><td className={`num ${i.theirPpg >= 0 ? 'g' : 'r2'}`}>{i.theirPpg >= 0 ? '+' : '−'}{Math.abs(i.theirPpg).toFixed(1)}</td><td className="num">{whole(i.value)}</td></tr>)}</tbody></table></div>}
      <div id="saved" className="sechead" style={{ marginTop: 16 }}><h2>Saved deals</h2><span className="eyebrow">This device</span></div>
      {saved.length ? <div className="card pad">{saved.map((d) => <div key={d.link} className="ev"><Link to={d.link}>{d.title}</Link><button className="chip" onClick={() => { toggleSaved(d); location.reload(); }} aria-label="Remove saved deal">✕</button></div>)}</div> : <div className="card empty">Tap the bookmark on any idea, or Save scenario in the calculator.</div>}
      <div className="sechead" style={{ marginTop: 16 }}><h2>More ways to search</h2></div>
    </section>
  );
}

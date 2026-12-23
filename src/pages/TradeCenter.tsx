// Trade Center: the Hub page, trade ideas with both teams' lineup change, saved deals, and pieces the
// Calculator, Finder and Trade history pages share. Values are the site's RosterAudit-based estimates;
// PPG changes use this season's real points per game. Ideas are suggestions, not offers anyone has made.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFinder } from './TradeFinder';
import { packageValue } from './TradeLab';
import { findPackages, needsOf, startersOf, lineupPpg, lineupFit, slotList, GLDL_SLOTS, type FAsset } from '../lib/tradeFinder';
import { useMyPerson } from '../lib/gameday';
import { useTeamRanks } from '../components/teamRanks';
import { teamPeopleLabel } from '../lib/model';
import { whole } from '../lib/format';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';

export { calcLink } from '../lib/tradeLinks';
import { calcLink } from '../lib/tradeLinks';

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
export interface Idea { me: number; them: number; get: FAsset[]; give: FAsset[]; myPpg: number; theirPpg: number; style: 'best' | 'win' | 'depth' | 'value'; value: number; why?: string[] }

/**
 * Trade ideas for one team. For each position the team is thin at, the best fits on other rosters are matched
 * with packages of the team's non-starters and picks worth about the same (−5% to +12% by the site's values).
 * Each idea carries plain reasons: the need, where every player would really line up (GLDL's own lineup slots,
 * by points per game), who'd go to the bench, and the value on each side, so a suggestion can be checked.
 */
export function useIdeas(myRid: number | undefined, opts: { goal?: string; offer?: string; protect1sts?: boolean } = {}) {
  const { A, teams, strengths, slots } = useFinder();
  return useMemo(() => {
    if (myRid == null || !A.vals || !teams.size) return null;
    const n = teams.size;
    const info = (id: string) => { const v = A.vals!.get(id.slice(7)); return v ? { pos: v.pos, ppg: v.ppg } : undefined; };
    const labels = new Map([...teams.values()].flat().map((a) => [a.id, a.label]));
    const short = (id: string) => labels.get(id) ?? 'A player';
    const ids = (l: FAsset[]) => l.filter((a) => a.kind === 'player').map((a) => a.id);
    const mine = teams.get(myRid) ?? [];
    const myStrength = strengths.get(myRid) ?? [];
    const needs = opts.goal ? [opts.goal] : needsOf(myStrength, n);
    const myStarters = startersOf(mine, slots);
    const myBefore = lineupPpg(ids(mine), info, slots);
    const pool = mine.filter((a) => !myStarters.has(a.id) && (!opts.offer || (opts.offer === 'picks' ? a.kind === 'pick' : a.pos === opts.offer)) && !(opts.protect1sts && a.kind === 'pick' && a.id.split(':')[2] === '1'));
    const out: Idea[] = [];
    for (const [rid, list] of teams) {
      if (rid === myRid) continue;
      const theirNeeds = needsOf(strengths.get(rid), n);
      const targets = list.filter((a) => a.kind === 'player' && needs.includes(a.pos ?? '') && (A.vals!.get(a.id.slice(7))?.ppg ?? 0) > 0).sort((a, b) => (b.win ?? 0) - (a.win ?? 0)).slice(0, 4);
      for (const t of targets) {
        const pk = findPackages(t.value, pool, (v) => packageValue(v), { needs: theirNeeds, max: 2 });
        for (const p of pk) {
          const sentPlayers = ids(p.assets);
          const meFit = lineupFit(ids(mine), sentPlayers, [t.id], info, short, slots);
          const themFit = lineupFit(ids(list), [t.id], sentPlayers, info, short, slots);
          const rank = myStrength.find((x) => x.pos === t.pos)?.rank;
          const theirThin = p.assets.filter((a) => a.pos && theirNeeds.includes(a.pos)).map((a) => a.pos!);
          const picks = p.assets.filter((a) => a.kind === 'pick');
          const why = [
            opts.goal ? `You asked for ${t.pos} help${rank ? ` (your ${t.pos} group ranks ${rank} of ${n})` : ''}.` : rank ? `${t.pos} is one of your thinner groups: ${rank} of ${n} in the league.` : `${t.pos} help for you.`,
            `For you: ${meFit.lines[0]?.text ?? `${short(t.id)} joins your roster.`}${meFit.pushed.length ? ` Goes to your bench: ${meFit.pushed.map(short).join(', ')}.` : ''}`,
            `For them: ${[...themFit.lines.map((l) => l.text), ...(picks.length ? [`They add ${picks.map((a) => a.label).join(' and ')}.`] : [])].join(' ')}${themFit.pushed.length ? ` Goes to their bench: ${themFit.pushed.map(short).join(', ')}.` : ''}`,
            ...(theirThin.length ? [`They’re thin at ${[...new Set(theirThin)].join(' and ')}, so the package fills a need for them.`] : []),
            `Value (site estimates): you send ${whole(p.value)}, you get ${whole(t.value)}.`,
          ];
          out.push({ me: myRid, them: rid, get: [t], give: p.assets, myPpg: meFit.change, theirPpg: themFit.change, style: 'best', value: p.value, why });
        }
      }
    }
    // best fit: both lineups gain (or lose least); keep one idea per partner and per target
    const fit = (i: Idea) => Math.min(i.myPpg, i.theirPpg) * 2 + i.myPpg;
    const seen = new Set<string>(); const res: Idea[] = [];
    for (const i of out.sort((a, b) => fit(b) - fit(a))) { const k = `${i.them}|${i.get[0].id}`; if (seen.has(k) || seen.has(String(i.them))) continue; seen.add(k); seen.add(String(i.them)); res.push(i); }
    res.forEach((i, k) => { i.style = k === 0 ? 'best' : i.myPpg >= 2 ? 'win' : i.give.some((a) => a.kind === 'pick') ? 'value' : 'depth'; });
    return { ideas: res, needs, myBefore };
  }, [myRid, A.vals, teams, strengths, slots, opts.goal, opts.offer, opts.protect1sts]);
}

/** How ideas are picked, in plain words, under the finder and the hub's idea. */
export function IdeasHow() {
  return (
    <details className="tc-how small">
      <summary>How trade ideas are picked</summary>
      <ol>
        <li>Your thinner position groups come first: each team’s best QB, RB, WR and TE are added up and ranked against the league.</li>
        <li>For each one, the best fits on other rosters are matched with packages of up to three of your players and picks worth about the same by the site’s values (5% under to 12% over). Your starters stay out of offers.</li>
        <li>Every player is placed in GLDL’s real lineup (QB, RB, WR, TE, four Flex, Superflex, K, DEF) by points per game, this season blended with last. A player “would start” only if he’d beat someone for one of those spots; Flex spots go to whoever scores more, whatever the position.</li>
        <li>Ideas where both lineups gain, or lose the least, rank first. Only one idea per team is shown.</li>
      </ol>
      <p>Injuries, byes and what managers want aren’t known to the site. Open any idea in the calculator to check it.</p>
    </details>
  );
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
      {i.why?.length ? <ul className="small tc-why" aria-label="Why this idea">{i.why.map((w) => <li key={w}>{w}</li>)}</ul> : null}
      <div className="small muted">Estimated change to each starting lineup’s points per game. Package value {whole(i.value)}.</div>
      <Link className="btn" to={link}>Analyze in calculator ›</Link>
    </article>
  );
}

/** A team's trade snapshot (from the old Trade center hub, now on the Trade finder, Dec 2026): its identity tag, its
 *  thinnest and deepest positions, and next year's first-round picks. */
export function TeamTradeSnapshot({ rid, A, strengths }: { rid: number } & Pick<ReturnType<typeof useFinder>, 'A' | 'strengths'>) {
  const { R } = useTeamRanks();
  const cur = A.cur;
  if (!cur) return null;
  const anyVal = [...strengths.values()].some((x) => x.some((y) => y.score > 0));
  const s = anyVal ? strengths.get(rid) : undefined;
  const need = s ? [...s].sort((a, b) => b.rank - a.rank)[0] : null, surplus = s ? [...s].sort((a, b) => a.rank - b.rank)[0] : null;
  const nextYear = String(Number(cur.season) + (cur.league.status !== 'pre_draft' && cur.league.status !== 'drafting' ? 1 : 0));
  const firsts = (A.assets.get(rid) ?? []).filter((a) => a.kind === 'pick' && a.id.startsWith(`pick:${nextYear}:1:`)).length;
  const tag = R?.rows.find((r) => r.t.rosterId === rid)?.tag;
  return (
    <section className="tc-team" aria-label="Your team at a glance">
      {tag && <div className="tc-team-top"><span className="small">{teamPeopleLabel(cur.teams.find((t) => t.rosterId === rid)?.people ?? [])}</span><span className={`dtag ${tag[1]}`}>{tag[0]}</span></div>}
      <div className="tc-team-grid"><div><span>Need</span><b>{need?.pos ?? '—'}</b></div><div><span>Surplus</span><b>{surplus?.pos ?? '—'}</b></div><div><span>{nextYear} firsts</span><b>{firsts}</b></div></div>
    </section>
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
      <div className="sechead"><h2>Trade idea</h2><Link className="eyebrow" to="/trade-center?tab=finder">See more ›</Link></div>
      {!A.vals || !anyVal ? (A.loading ? <Skeleton rows={2} h={120} /> : <div className="card empty">Trade ideas need player values, which didn’t load.</div>) : !I?.ideas.length ? <div className="card empty">No fair idea found that helps both lineups right now.</div> : <IdeaCard i={I.ideas[0]} name={name} big />}
      {saved.length > 0 && <section><div className="sechead"><h2>Saved deals</h2><span className="eyebrow">This device</span></div><div className="card pad">{saved.slice(0, 5).map((d) => <div key={d.link} className="ev"><Link to={d.link}>{d.title}</Link></div>)}</div></section>}
      <div className="tc-links"><Link to="/trade-center?tab=block">Trade block & Expendables</Link><Link to="/players/values?tab=monopoly">Positional monopoly</Link><Link to="/trade-center#saved">Saved deals</Link><Link to="/players/values">Market values</Link><Link to="/explore/trades">Trade trees</Link></div>
      <IdeasHow />
      <p className="small muted">Ideas use the site’s RosterAudit-based values and real points per game. They’re suggestions, not offers.</p>
    </>
  );
}
function HubHead() { return <div className="pagehead"><div><div className="eyebrow">Trades & Draft</div><h1>Trade center</h1></div></div>; }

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
    <section className="tc-finder jump-target" id="ideas">
      <div className="tc-finder-ctl">
        <label>Goal <select value={goal} onChange={(e) => setGoal(e.target.value)}><option value="">Upgrade my thinnest spot{I?.needs.length ? ` (${I.needs[0]})` : ''}</option>{['QB', 'RB', 'WR', 'TE'].map((p) => <option key={p} value={p}>Upgrade {p}</option>)}</select></label>
        <label>Offering <select value={offer} onChange={(e) => setOffer(e.target.value)}><option value="">Any depth</option>{['QB', 'RB', 'WR', 'TE'].map((p) => <option key={p} value={p}>{p} depth</option>)}<option value="picks">Picks</option></select></label>
        <label className="tc-check"><input type="checkbox" checked={protect} onChange={(e) => setProtect(e.target.checked)} /> Protect my 1sts</label>
      </div>
      <div className="sechead"><h2>{list.length} trade idea{list.length === 1 ? '' : 's'}</h2><select aria-label="Sort ideas" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="fit">Best fit</option><option value="me">Most help for me</option><option value="value">Biggest deal</option></select></div>
      <p className="small muted" style={{ marginTop: -6 }}>Estimated change to both starting lineups’ points per game. Each idea says why it was picked.</p>
      <IdeasHow />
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

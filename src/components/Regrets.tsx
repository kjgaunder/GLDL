// The one that got away, wherever it shows up: a manager's own list, a player's page, a trade, the league's worst.
import { kdefLast } from '../lib/kdef';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePlayers, useAll } from '../pages/exploreData';
import { playerName } from '../lib/allData';
import { isPick, pickName } from '../lib/moves';
import { useRegrets, mName, mPeople, mShort, onDay, monthOf } from '../lib/gmData';
import { REGRET_TYPE, type Regret, type RegretType } from '../lib/regret';
import { VerdictTag } from './Calls';
import { Skeleton } from './kit';
import { dot, plural } from '../lib/format';
import { he, pw } from '../lib/pronoun';

const n0 = (x: number) => Math.round(x).toLocaleString('en-US');
const PART = ['Value lost', 'Points lost', 'Damage done', 'Could be seen'], MAX = [35, 30, 25, 10];

/** The sentence that says what happened. */
export function regretLine(x: Regret, name: (p: string) => string): string {
  const who = mShort(x.m), W = pw(x.pid), end = [x.titles.length ? `won ${x.titles.length === 1 ? `the ${x.titles[0].season} title` : `${x.titles.length} titles`} elsewhere` : '', x.vs.outs ? `knocked ${who} out of the playoffs${x.vs.outs > 1 ? ` ${x.vs.outs === 2 ? 'twice' : `${x.vs.outs} times`}` : ''}` : ''].filter(Boolean).join(' and ');
  const start = x.type === 'draft' ? `${who} passed on ${W.him} at ${x.label} in ${x.season}` : x.type === 'wire' ? `${who} added ${x.instead.assets[0] ? name(x.instead.assets[0].slice(7)) : 'someone else'} while ${W.he} was a free agent` : x.type === 'trade' ? `${who} traded ${W.him} away in ${x.season}` : x.type === 'expansion' ? `The supplemental draft took ${W.him} from ${who}` : `${who} cut ${W.him} in ${x.season}`;
  return `${dot(start)}${x.after >= 40 ? ` ${W.He} has started for ${n0(x.after)} points on other GLDL teams since${end ? `, ${end.startsWith('won') ? end : `and ${end}`}` : ''}.` : end ? ` ${W.He} ${end}.` : ''}`;
}
export function RegretCard({ x, showWho, open: o0 }: { x: Regret; showWho?: boolean; open?: boolean }) {
  const players = usePlayers(), name = (p: string) => playerName(players.data, p), [open, setOpen] = useState(!!o0), W = pw(x.pid);
  return (
    <article className="card rg">
      <button type="button" className="rg-h" aria-expanded={open} onClick={() => setOpen(!open)}><b className="rg-s">{x.score}</b><span className="rg-n"><b>{name(x.pid)}</b><small>{showWho ? `${mShort(x.m)} · ` : ''}{REGRET_TYPE[x.type]}, {x.type === 'draft' ? `${x.season} ${x.label}` : onDay(x.ts)}</small></span><VerdictTag v={x.call} /></button>
      <p className="rg-t">{regretLine(x, name)}</p>
      {open && <div className="rg-b">
        <div className="gm3"><div><b>{n0(x.then)}</b><span>worth that day</span></div><div><b>{n0(x.since)}</b><span>average since</span></div><div><b>{n0(x.peak)}</b><span>peak, {monthOf(x.peakTs)}</span></div></div>
        <ul className="gm-pts">
          <li>{x.why}{x.hurt ? ` ${W.He} was hurt at the time.` : ''}</li>
          {x.instead.assets.length > 0 && <li><b>{x.type === 'trade' ? 'Got back' : x.type === 'draft' ? 'Took instead' : x.type === 'wire' ? 'Added instead' : 'Kept instead'}:</b> {x.instead.assets.map((a) => (isPick(a as never) ? pickName(a) : name(a.slice(7)))).join(', ')}{x.instead.since ? `, worth ${n0(x.instead.since)} on average since` : ''}.</li>}
          <li>{x.weeks != null ? `${W.His} value took off ${x.weeks === 1 ? 'within a week' : `${plural(x.weeks, 'week')} later`}.` : `${W.His} value never jumped; the points were the loss.`}{x.before > 0 ? ` ${W.He} had started for ${n0(x.before)} points before leaving.` : ''}</li>
          {x.to.length > 0 && <li><b>Who gained:</b> {x.to.slice(0, 4).map((t) => `${mShort(t.m)} (${n0(t.pts)} points started)`).join(', ')}.</li>}
          {x.vs.n > 0 && <li><b>Against {mShort(x.m)} since:</b> {n0(x.vs.pts)} points in {plural(x.vs.n, 'start')}; {he(mPeople(x.m)) === 'they' ? 'they' : 'he'} lost {x.vs.l} of them{x.vs.best ? <>. The biggest: <Link to={x.vs.best.to}>{Math.round(x.vs.best.pts)} in Week {x.vs.best.week}, {x.vs.best.season}</Link></> : ''}.</li>}
        </ul>
        <div className="rg-p">{PART.map((p, i) => <div key={p}><span>{p}</span><i><u style={{ width: `${(x.parts[i] / MAX[i]) * 100}%` }} /></i><b>{x.parts[i]}<small> of {MAX[i]}</small></b></div>)}</div>
        <p className="small"><Link to={`/explore/player/${x.pid}?tab=history`}>{name(x.pid)}’s GLDL history ›</Link>{x.type === 'trade' && <> <Link to={`/explore/trade/${x.id.split('|')[0]}`}>The trade ›</Link></>}</p>
      </div>}
    </article>
  );
}

const KINDS: [RegretType | 'all' | 'own', string][] = [['all', 'All'], ['own', 'Had him'], ['draft', 'Draft'], ['wire', 'Waivers']];
export function RegretList({ m, max = 8 }: { m: string; max?: number }) {
  const R = useRegrets(), [k, setK] = useState<(typeof KINDS)[number][0]>('all'), [n, setN] = useState(max), l = (R.data?.list ?? []).filter((x) => x.m === m), hit = (x: Regret, q: string) => q === 'all' || (q === 'own' ? x.type !== 'draft' && x.type !== 'wire' : x.type === q), P = usePlayers(), kd = kdefLast<Regret>((x) => x.pid, (pid) => P.data?.[pid]?.position), shown = l.filter((x) => hit(x, k)).sort(kd); // kickers and defenses after everyone else, order otherwise unchanged
  if (R.loading) return <Skeleton rows={4} h={70} />; if (!l.length) return <div className="card empty">Nobody big has gotten away yet.</div>;
  const own = l.filter((x) => hit(x, 'own'))[0];
  return (
    <>
      {own && k === 'all' && <p className="gm-lead">The biggest one he actually had: <Link to={`/explore/player/${own.pid}`}><Name pid={own.pid} /></Link>, {own.type === 'trade' ? 'traded' : own.type === 'expansion' ? 'lost' : 'cut'} in {own.season}.</p>}
      <div className="chips gm-fl">{KINDS.map(([q, t]) => { const c = l.filter((x) => hit(x, q)).length; return <button key={q} type="button" className={`chip ${k === q ? 'on' : ''}`} aria-pressed={k === q} disabled={!c} onClick={() => { setK(q); setN(max); }}>{t} {c}</button>; })}</div>
      {shown.slice(0, n).map((x) => <RegretCard key={x.id} x={x} />)}
      {shown.length > n && <button type="button" className="capped-btn" onClick={() => setN(shown.length)}>Show all {shown.length}</button>}
      <details className="emb-how"><summary>How the regret score works</summary><p className="small">It measures how much it hurt, not whose fault it was. Value lost (up to 35): his average market value since, less what was kept or gotten instead. Points lost (up to 30): points above a replacement player since, less the return’s. Damage done (up to 25): losses with him in the other lineup, playoff exits, titles he won elsewhere. Could be seen (up to 10): what the market already thought of him that day. The label says whether it was a bad decision, using only what was known then.</p></details>
    </>
  );
}
export const Name = ({ pid }: { pid: string }) => { const p = usePlayers(); return <>{playerName(p.data, pid)}</>; };

/** The league's worst, one of each kind (record book). */
export function LeagueRegrets() {
  const R = useRegrets(), all = useAll(), players = usePlayers(), name = (p: string) => playerName(players.data, p), L = R.data?.league, get = (id?: string) => R.data?.list.find((x) => x.id === id);
  if (!R.data || !L) return R.loading ? <Skeleton rows={4} /> : null; const cur = new Set(all.data?.seasons[0].teams.map((t) => t.people.join('+')));
  const items: [string, Regret | undefined][] = [['Biggest draft regret', get(L.draft)], ['Biggest trade regret', get(L.trade)], ['Biggest waiver regret', get(L.wire)], ['Most painful cut before a draft', get(L.keeper)], ['Fastest regret', get(L.fast)], ['Most expensive', get(L.dear)]];
  return (
    <>
      {items.map(([t, x]) => x && <div key={t}><h3 className="gm-h">{t}</h3><RegretCard x={x} showWho /></div>)}
      {L.hurt && <><h3 className="gm-h">Hardest on his old managers</h3><p className="card pad"><Link to={`/explore/player/${L.hurt.pid}`}><b>{name(L.hurt.pid)}</b></Link> has been in the other lineup for {plural(L.hurt.l, 'loss')} by managers who once had him ({L.hurt.by.map(mShort).join(', ')}), {L.hurt.outs ? `${plural(L.hurt.outs, 'playoff exit')} among them` : 'none in the playoffs'}.</p></>}
      <h3 className="gm-h">Who has gained most from other managers’ cuts and trades</h3>
      <div className="gm-bars wide">{L.gain.slice(0, 8).map((g) => <div key={g.m}><span>{mShort(g.m)}{cur.size && !cur.has(g.m) ? ' (former)' : ''}</span><i><u style={{ width: `${(g.pts / L.gain[0].pts) * 100}%` }} /></i><b>{n0(g.pts)}</b></div>)}</div>
      <p className="small muted">Points started by players who once belonged to another GLDL manager and have been worth missing.</p>
    </>
  );
}
/** Everyone who let a player go, for his page. */
export function WhoLetHimGo({ pid }: { pid: string }) {
  const R = useRegrets(), l = (R.data?.list ?? []).filter((x) => x.pid === pid).sort((a, b) => a.ts - b.ts); if (!l.length) return null;
  const had = l.filter((x) => x.type !== 'draft' && x.type !== 'wire'), pass = l.filter((x) => x.type === 'draft' || x.type === 'wire');
  return <>
    {had.map((x) => <RegretCard key={x.id} x={x} showWho />)}
    {!!pass.length && <details className="emb-how" open={!had.length}><summary>{plural(pass.length, 'manager')} could have had {pw(pid).him}</summary>{pass.map((x) => <RegretCard key={x.id} x={x} showWho />)}</details>}
  </>;
}
export { mName };

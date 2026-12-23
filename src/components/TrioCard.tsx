// Three-team trades in the finder: looked for when asked, and only shown when two teams can't get it done.
import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Assets, Looks } from './DealCard';
import { findTrios, playTrio, type Ask, type Lg, type Trio } from '../lib/tradeBrain';
import { trioLink } from '../lib/tradeLinks';
import { SaveBtn } from '../pages/TradeCenter';
import { ordinal } from '../lib/format';

const because = (why: string[]) => why.filter((w) => !w.startsWith('the two of you')).slice(0, 2).join('; ') || 'even value, and nothing against it';
function TrioCard({ r, L, me, name, best }: { r: Trio; L: Lg; me: number; name: (r: number) => string; best: boolean }) {
  const A = name(r.a), B = name(r.b), link = trioLink(me, r.a, r.b, r.t.id, r.y.map((q) => q.id), r.x.map((q) => q.id)), level = Math.min(r.aSide.feas.level, r.bSide.feas.level), after = useMemo(() => playTrio(L, r, me), [L, r, me]);
  const go = (t: number) => { const p = L.teams.get(t)!.rk, q = after.teams.get(t)!.rk, one = (l: string, a: number, b: number) => (a === b ? `still ${ordinal(b)} ${l}` : `${ordinal(a)} to ${ordinal(b)} ${l}`); return `${one('this season', p.win, q.win)}, ${one('long term', p.long, q.long)}`; };
  const against = [...r.aSide.feas.against.map((w) => `for ${A}, ${w}`), ...r.bSide.feas.against.map((w) => `for ${B}, ${w}`)].filter((w) => !w.includes('the two of you')).slice(0, 2);
  const e = { ...r.mine, looks: { ...r.mine.looks,
    partner: { tone: level === 3 ? 'good' as const : 'ok' as const, head: level === 3 ? 'They’d likely listen' : 'Worth asking', text: `For ${A}: ${because(r.aSide.feas.why)}. For ${B}: ${because(r.bSide.feas.why)}.${against.length ? ` Against: ${against.join('; ')}.` : ''}` },
    cost: { tone: 'ok' as const, head: `${B} has the missing piece`, text: `Nothing you’d give up gets a realistic yes from ${A} directly. ${B} has what ${A} would take, and could use what you’re sending.` } } };
  return (
    <article className={`card dl ${best ? 'best' : ''}`}>
      <header><div><b>With {A} and {B}</b><span className={`fz f${level}`}>{level === 3 ? 'They’d likely listen' : 'Worth asking'}</span></div><SaveBtn link={link} title={`Get ${r.t.label} for ${r.x.map((a) => a.label).join(' + ')}, through ${B}`} /></header>
      <div className="dl-sw tri"><div><h4>You send {B}</h4><Assets l={r.x} /></div><div><h4>{B} sends {A}</h4><Assets l={r.y} /></div><div><h4>{A} sends you</h4><Assets l={[r.t]} /></div></div>
      <Looks e={e} ask={{ cost: ['Why three teams', `What does ${B} do for this?`], partner: ['Their sides', 'Why would they both say yes?'] }} />
      <p className="small dl-n"><b>You:</b> {go(me)}. <b>{A}:</b> {go(r.a)}. <b>{B}:</b> {go(r.b)}.</p>
      <footer><Link className="btn ghost" to={link}>Open in the calculator</Link></footer>
    </article>
  );
}
/** `auto`: two teams couldn't get it done, so look right away (after the page has drawn). Otherwise it waits to be asked. */
export function TrioIdeas({ L, rid, ask, name, auto }: { L: Lg; rid: number; ask: Ask; name: (r: number) => string; auto: boolean }) {
  const key = JSON.stringify([rid, ask.aim, ask.pos, ask.want, ask.starters, [...(ask.keep ?? [])]]), [asked, setAsked] = useState<string | null>(null), go = useDeferredValue(auto || asked === key ? key : null, null);
  const F = useMemo(() => (go ? findTrios(L, rid, ask, name) : null), [go, L]); // eslint-disable-line react-hooks/exhaustive-deps
  if (ask.sell?.length || (auto && !F?.trios.length)) return null;
  return (
    <div className="trio">
      {!F && <button type="button" className="btn" onClick={() => setAsked(key)}>Look for a three-team trade</button>}
      {F && <h3 className="gm-h">Through a third team</h3>}
      {F && <p>{!F.trios.length ? 'No three-team trade does better. Either two teams can already do it, or nobody has the missing piece.' : auto ? 'Two teams can’t get it done at a fair price, but three might.' : 'For players whose owner has no realistic deal with you directly.'}</p>}
      {F?.trios.map((r, i) => <TrioCard key={r.t.id} r={r} L={L} me={rid} name={name} best={i === 0} />)}
    </div>
  );
}

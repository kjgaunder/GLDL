// One trade idea, judged six ways. The headline of each look is always in view; tap it for the reasoning.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { counterOffer, play, type Eval, type Lg, type Look, type TA } from '../lib/tradeBrain';
import { calcLink } from '../lib/tradeLinks';
import { ordinal } from '../lib/format';
import { fuse, pc, useBombs } from '../lib/bombs';
import { SaveBtn } from '../pages/TradeCenter';

const n0 = (x: number) => Math.round(x).toLocaleString('en-US');
const LOOKS: [keyof Eval['looks'], string, string][] = [['value', 'Market value', 'Is it a fair exchange?'], ['lineup', 'Starting lineup', 'Does it help every week?'], ['depth', 'Depth', 'Could you survive an injury?'], ['dynasty', 'Long term', 'Where does it leave you in a year?'], ['partner', 'Their side', 'Why would they say yes?'], ['cost', 'Opportunity cost', 'Could these pieces do more?']];
export function Assets({ l }: { l: TA[] }) { const f = useBombs().data, tick = (id: string) => { const t = f?.now.find((x) => `player:${x.p}` === id); return t && fuse(t.gone) < 2 ? <small className="tick">{pc(t.gone[1])} to be gone by {Number(f!.season) + 2}</small> : null; }; return <ul className="dl-as">{l.map((a) => <li key={a.id}>{a.pos ? <span className={`pos ${a.pos}`}>{a.pos}</span> : <span className="pos pick">Pick</span>}{a.kind === 'player' ? <span><Link to={`/explore/player/${a.id.slice(7)}`}>{a.label}</Link>{tick(a.id)}</span> : <span>{a.label}</span>}<b>{n0(a.value)}</b></li>)}</ul>; }
export function Looks({ e, ask }: { e: Eval; /** another name and question for one of the six */ ask?: Partial<Record<keyof Eval['looks'], [string, string]>> }) {
  const [open, setOpen] = useState<string | null>(null);
  return <div className="lks">{LOOKS.map(([k, t0, q0]) => { const x: Look = e.looks[k], [t, q] = ask?.[k] ?? [t0, q0]; return <div key={k} className={`lk6 ${x.tone} ${open === k ? 'open' : ''}`}><button type="button" aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}><span>{t}</span><b>{x.head}</b></button>{open === k && <p><small>{q}</small>{x.text}</p>}</div>; })}</div>;
}
/** Where the trade would leave both teams among the ten. */
export function Outlook({ L, e, name }: { L: Lg; e: Eval; name: (r: number) => string }) {
  const { me, them } = e.deal, A = useMemo(() => play(L, e.deal), [L, e]), go = (r: number) => { const x = L.teams.get(r)!.rk, y = A.teams.get(r)!.rk, one = (l: string, a: number, b: number) => (a === b ? `still ${ordinal(b)} ${l}` : `${ordinal(a)} to ${ordinal(b)} ${l}`); return `${one('this season', x.win, y.win)}, ${one('long term', x.long, y.long)}`; };
  return <p className="small dl-n"><b>You:</b> {go(me)}. <b>{name(them)}:</b> {go(them)}.</p>;
}
export function DealCard({ e, L, name, best, onTry, tried }: { e: Eval; L?: Lg; name: (r: number) => string; best?: boolean; onTry?: () => void; tried?: string }) {
  const d = e.deal, counter = L ? counterOffer(L, e) : null, link = calcLink(d.me, d.them, d.get.map((a) => a.id), d.give.map((a) => a.id)), title = `Get ${d.get.map((a) => a.label).join(' + ')} for ${d.give.map((a) => a.label).join(' + ')}`;
  return (
    <article className={`card dl ${best ? 'best' : ''}`}>
      <header><div><b>With {name(d.them)}</b><span className={`fz f${e.feas.level}`}>{e.feas.label}</span></div><SaveBtn link={link} title={title} /></header>
      <div className="dl-sw"><div><h4>You send</h4><Assets l={d.give} /></div><div><h4>You get</h4><Assets l={d.get} /></div></div>
      <Looks e={e} />
      {L && <Outlook L={L} e={e} name={name} />}
      {counter && <p className="small dl-n">{counter}</p>}
      {e.pushed.length > 0 && <p className="small muted dl-n">Goes to your bench: {e.pushed.join(', ')}.</p>}
      <footer>{onTry && <button type="button" className="btn" onClick={onTry}>{tried ?? 'Try it in the plan'}</button>}<Link className="btn ghost" to={link}>Open in the calculator</Link></footer>
    </article>
  );
}
export function DealsHow() {
  return (
    <details className="emb-how"><summary>How deals are judged</summary><ul className="small">
      <li><b>Market value:</b> the site’s trade ratings. Several smaller pieces count for less than one bigger one, because roster spots are limited.</li>
      <li><b>Starting lineup:</b> points a game from the best legal lineup before and after (QB, RB, WR, TE, four Flex, Superflex, K, DEF), this season blended with last.</li>
      <li><b>Depth:</b> the same lineup with your best quarterback, back, receiver or tight end missing, one at a time. Giving up a quarterback counts against you when it leaves fewer than three who can start.</li>
      <li><b>Long term:</b> what players this age have really been worth a year later, from five years of market history, plus what picks have gained as their draft gets close.</li>
      <li><b>Their side:</b> which way they’re headed, what they’re short on, what it does to their lineup, roster spots, and how they’ve traded before. It’s a judgment with its reasons, not a probability.</li>
      <li><b>Opportunity cost:</b> every other deal that was looked at. If a cheaper one gets most of the gain, or the same pieces could do more, it says so.</li>
      <li><b>Three teams:</b> tried only when the owner has no realistic deal with you directly, a third team has what he’d take, and that team could use what you’d send. Both have to come out at “worth asking” or better.</li>
      <li>When nothing clears the bar, the advice is to hold.</li>
    </ul></details>
  );
}

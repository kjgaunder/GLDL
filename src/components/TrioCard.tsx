// Trades with three or more teams in the finder (4.3: any number of teams, pieces in any direction, the same as the
// calculator). Looked for when two teams can't get it done, or when asked, and a bigger deal is only shown when a
// smaller one can't get the same thing.
import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Assets, Looks } from './DealCard';
import type { Ask, Lg } from '../lib/tradeBrain';
import { findExact, findMany, gets, legs, playRing, sends, type Ring } from '../lib/multiDeal';
import { ringLink } from '../lib/tradeLinks';
import { SaveBtn } from '../pages/TradeCenter';
import { ordinal } from '../lib/format';

const WORD = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], word = (n: number) => WORD[n] ?? String(n);
const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const because = (why: string[]) => why.filter((w) => !w.startsWith('the two of you')).slice(0, 2).join('; ') || 'even value, and nothing against it';
function RingCard({ r, L, me, name, best, exact }: { r: Ring; L: Lg; me: number; name: (r: number) => string; best: boolean; /** this many teams was asked for, so a smaller deal may also do it */ exact?: boolean }) {
  const others = r.teams.slice(1), first = name(others[0]), last = name(others[others.length - 1]), link = ringLink(r.teams, r.moves), after = useMemo(() => playRing(L, r), [L, r]);
  const go = (t: number) => { const p = L.teams.get(t)!.rk, q = after.teams.get(t)!.rk, one = (l: string, a: number, b: number) => (a === b ? `still ${ordinal(b)} ${l}` : `${ordinal(a)} to ${ordinal(b)} ${l}`); return `${one('this season', p.win, q.win)}, ${one('long term', p.long, q.long)}`; };
  const against = others.flatMap((t) => r.sides.get(t)!.feas.against.map((w) => `for ${name(t)}, ${w}`)).filter((w) => !w.includes('the two of you')).slice(0, 2);
  // the chain, read from the team that has what I want back to the team I pay
  const path = others.slice(0, -1).reverse().map((t, i, l) => `${name(t)} has what ${name(i === 0 ? others[others.length - 1] : l[i - 1])} would take`);
  const why = r.mode === 'sell'
    ? `${first} has a use for ${r.label}${exact ? '' : ' but not what you’d want back'}. ${exact ? 'What you’d want back' : 'That'} is with ${last}, and ${others.length > 2 ? 'the teams between them make it work' : `${last} wants something ${first} has`}.${exact ? ' Fewer teams may be able to do the same thing.' : ''}`
    : `${exact ? '' : `Nothing you’d give up gets a realistic yes from ${last} directly. `}${and(path).replace(/^./, (c) => c.toUpperCase())}, and ${first} could use what you’re sending.${exact ? ' Fewer teams may be able to get the same player: the two-team deals are below.' : ''}`;
  const e = { ...r.mine, looks: { ...r.mine.looks,
    partner: { tone: r.level === 3 ? 'good' as const : 'ok' as const, head: r.level === 3 ? 'They’d likely listen' : 'Worth asking', text: `${others.map((t) => `For ${name(t)}: ${because(r.sides.get(t)!.feas.why)}.`).join(' ')}${against.length ? ` Against: ${against.join('; ')}.` : ''}` },
    cost: { tone: 'ok' as const, head: exact ? 'How it fits together' : others.length === 2 && r.mode === 'get' ? `${first} has the missing piece` : 'No shorter path found', text: `${why}${r.loop ? '' : ' One team here gets pieces from more than one other, because one alone wasn’t enough.'}` } } };
  const mine = sends(r.moves, me).map((a) => a.label).join(' + '), back = gets(r.moves, me).map((a) => a.label).join(' + '), through = and(others.slice(r.mode === 'sell' ? 1 : 0, r.mode === 'sell' ? undefined : -1).map(name));
  return (
    <article className={`card dl ${best ? 'best' : ''}`}>
      <header><div><b>With {and(others.map(name))}</b><span className={`fz f${r.level}`}>{r.level === 3 ? 'They’d likely listen' : 'Worth asking'}</span></div><SaveBtn link={link} title={r.mode === 'sell' ? `Move ${mine} for ${back}, through ${through}` : `Get ${back} for ${mine}, through ${through}`} /></header>
      <div className="dl-sw tri">{legs(r).map(([f, t, l]) => <div key={`${f}-${t}`}><h4>{f === me ? 'You send' : `${name(f)} sends`} {t === me ? 'you' : name(t)}</h4><Assets l={l} /></div>)}</div>
      {!r.loop && <p className="small muted" style={{ margin: '6px 14px 2px' }}>Not a circle: at least one team here gets pieces from more than one other.</p>}
      <Looks e={e} ask={{ cost: [`Why ${word(r.teams.length).toLowerCase()} teams`, 'What does each team do for this?'], partner: ['Their sides', `Why would they ${others.length > 2 ? 'all' : 'both'} say yes?`] }} />
      <p className="small dl-n"><b>You:</b> {go(me)}. {others.map((t) => <span key={t}><b>{name(t)}:</b> {go(t)}. </span>)}</p>
      <footer><Link className="btn ghost" to={link}>Open in the calculator</Link></footer>
    </article>
  );
}
/** `auto`: two teams couldn't get it done, so look right away (after the page has drawn). Otherwise it waits to be asked.
 *  `upTo`: the most teams a deal may have, the same limit the calculator has (the whole league). */
export function ManyTeamIdeas({ L, rid, ask, name, auto, upTo }: { L: Lg; rid: number; ask: Ask; name: (r: number) => string; auto: boolean; upTo: number }) {
  const key = JSON.stringify([rid, upTo, ask.aim, ask.pos, ask.want, ask.sell, ask.back, ask.starters, [...(ask.keep ?? [])]]), [asked, setAsked] = useState<string | null>(null), go = useDeferredValue(auto || asked === key ? key : null, null);
  const F = useMemo(() => (go ? findMany(L, rid, ask, name, upTo) : null), [go, L]); // eslint-disable-line react-hooks/exhaustive-deps
  if (upTo < 3 || (auto && upTo === 3 && !F?.bySize.length)) return null;
  const what = ask.sell?.length ? 'deal' : 'player', none = F && !F.bySize.length;
  return (
    <div className="trio">
      {!F && !auto && <button type="button" className="btn" onClick={() => setAsked(key)}>{upTo === 3 ? 'Look for a three-team trade' : `Look for trades with up to ${word(upTo).toLowerCase()} teams`}</button>}
      {none && <p>{upTo === 3 ? 'No three-team trade does better. Either two teams can already do it, or nobody has the missing piece.' : `No trade with three to ${word(upTo).toLowerCase()} teams does better. Either a smaller deal can already do it, or no chain of teams each has what the next would take.`}</p>}
      {F?.bySize.map(({ size, rings }, k) => (
        <div key={size}>
          <h3 className="gm-h">{size === 3 ? 'Through a third team' : `${word(size)} teams`}</h3>
          <p>{size === 3 ? (auto ? 'Two teams can’t get it done at a fair price, but three might.' : `For a ${what} two teams can’t do directly.`) : `Only shown because no deal with fewer teams gets the same ${what}. Every team here has to say yes, so these are harder to pull off.`}</p>
          {rings.map((r, i) => <RingCard key={r.key + r.teams.join()} r={r} L={L} me={rid} name={name} best={k === 0 && i === 0} />)}
        </div>))}
      {F && F.looked > 0 && <p className="small muted">{F.looked.toLocaleString('en-US')} bigger deals judged.{F.cut ? ' The search stopped there: with this many teams there are more combinations than it can judge, so these are the best of the ones it reached.' : ''}</p>}
    </div>
  );
}

/** The finder's "Teams in the deal" choice (4.4): deals with exactly that many teams, looked for as soon as it is picked. */
export function ExactTeamIdeas({ L, rid, ask, name, size }: { L: Lg; rid: number; ask: Ask; name: (r: number) => string; size: number }) {
  const key = JSON.stringify([rid, size, ask.aim, ask.pos, ask.want, ask.sell, ask.back, ask.starters, [...(ask.keep ?? [])]]), go = useDeferredValue(key, null);
  const F = useMemo(() => (go ? findExact(L, rid, ask, name, size) : null), [go, L]); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = go !== key || !F, n = word(size).toLowerCase();
  return (
    <div className={`trio${busy ? ' busy' : ''}`} aria-busy={busy}>
      <h3 className="gm-h">{word(size)}-team trades</h3>
      {!F ? <p className="muted">Looking for {n}-team trades…</p> : F.rings.length === 0 ? <div className="hold"><b>No {n}-team trade found</b><p>Every team in a deal has to come out at “worth asking” or better, and with {n} teams no chain turned up where each one has something the next would take{F.cut ? ' among the ones the search reached' : ''}. Try fewer teams, a different position or player, or let your starters or first-round picks be offered.</p></div> : <>
        <p className="small">Every team here has to say yes, so the more teams, the harder it is to pull off. Each piece can go to any team in the deal.</p>
        {F.rings.map((r, i) => <RingCard key={r.key + r.teams.join()} r={r} L={L} me={rid} name={name} best={i === 0} exact />)}
      </>}
      {F && F.looked > 0 && <p className="small muted">{F.looked.toLocaleString('en-US')} deals judged.{F.cut && F.rings.length > 0 ? ' The search stopped there, so these are the best of the ones it reached.' : ''}</p>}
    </div>
  );
}

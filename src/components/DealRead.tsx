// The calculator's read on a two-team deal: both teams' direction and needs, the six looks from either side, where it
// leaves them, a likely counter, and ways on (shop the same pieces around, or put the deal in a plan).
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBrain } from '../pages/brainData';
import { counterOffer, encodePlan, findDeals, compareCosts, judgeDeal, stepOf, strategyFor, STRATEGY, type Deal, type Lg, type TA } from '../lib/tradeBrain';
import { planHref } from '../lib/tradeLinks';
import { Looks, Outlook } from './DealCard';
import { useMyPerson } from '../lib/gameday';

export default function DealRead({ teams, moves }: { teams: number[]; moves: [string, number][] }) {
  const { L, name, F } = useBrain(), [me] = useMyPerson(), mine = F.A.cur?.teams.find((t) => me && t.people.includes(me as never))?.rosterId, [side, setSide] = useState<number | null>(null);
  if (!L || teams.length !== 2 || !moves.length) return null; const who = side != null && teams.includes(side) ? side : mine != null && teams.includes(mine) ? mine : teams[0], other = teams.find((t) => t !== who)!;
  const pick = (r: number, to: number) => moves.filter(([, t]) => t === to).map(([id]) => L.teams.get(r)?.list.find((a) => a.id === id)).filter((a): a is TA => !!a), give = pick(who, other), get = pick(other, who); if (!give.length || !get.length) return <p className="small muted">Add something from both teams for a full read on the deal.</p>;
  return <Read key={who} L={L} deal={{ me: who, them: other, give, get }} name={name} teams={teams} setSide={setSide} />;
}
function Read({ L, deal, name, teams, setSide }: { L: Lg; deal: Deal; name: (r: number) => string; teams: number[]; setSide: (r: number) => void }) {
  const key = JSON.stringify([deal.me, deal.them, deal.give.map((a) => a.id), deal.get.map((a) => a.id)]), T = L.teams.get(deal.me)!, aim = STRATEGY[strategyFor(T.dir)].aim;
  // the same pieces shopped around the league, so "could these do more?" has something to compare with
  const e = useMemo(() => { const x = judgeDeal(L, deal, aim, name), alt = deal.give.length <= 3 && deal.give.every((a) => a.pos !== 'K' && a.pos !== 'DEF') ? findDeals(L, deal.me, { aim, sell: deal.give.map((a) => a.id), back: 'any' }, name, 40).deals : [], pos = deal.get.find((a) => a.kind === 'player')?.pos, up = pos && aim !== 'build' ? findDeals(L, deal.me, { aim, pos: [pos] }, name, 40).deals : []; compareCosts([x, ...alt, ...up], name); return x; }, [L, key, aim]), counter = counterOffer(L, e); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="dread">
      <div className="sechead"><h3>The read</h3></div>
      <div className="dread-t" role="tablist" aria-label="Whose side">{teams.map((r) => { const t = L.teams.get(r)!; return <button key={r} type="button" role="tab" aria-selected={r === deal.me} className={r === deal.me ? 'on' : ''} onClick={() => setSide(r)}><b>For {name(r)}</b><span>{t.dir.label}{t.needs.length ? `, thin at ${t.needs.slice(0, 2).join(' and ')}` : ''}</span></button>; })}</div>
      <Looks e={e} />
      <Outlook L={L} e={e} name={name} />
      {counter && <p className="small dl-n">{counter}</p>}
      <div className="alts-acts" style={{ margin: '10px 0 4px' }}><Link className="btn ghost" to={planHref({ shop: deal.give.slice(0, 3).map((a) => a.id).join(','), team: deal.me })}>Shop these pieces around</Link><Link className="btn ghost" to={planHref({ plan: encodePlan([stepOf(deal)]), team: deal.me })}>Put it in a plan</Link></div>
    </section>
  );
}

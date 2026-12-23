import { dot } from '../lib/format';
// A player's market, from the shared trade engine: what his team should do with him, who should want him, and either what
// he could bring back (when he's yours) or what he'd take (when he isn't).
import { useDeferredValue, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useBrain } from './brainData';
import { DO, KIND, STRATEGY, advise, bestWith, findDeals, partnersFor, strategyFor } from '../lib/tradeBrain';
import { useMyPerson } from '../lib/gameday';
import type { Team } from '../lib/model';
import { Skeleton } from '../components/kit';
import { DealCard } from '../components/DealCard';
import { calcLink, finderHref, planHref } from '../lib/tradeLinks';
import { pw } from '../lib/pronoun';

export function PlayerDeals({ pid, owner }: { pid: string; owner?: Team }) {
  const { L, loading, name, F } = useBrain(), [me] = useMyPerson(), id = `player:${pid}`, W = pw(pid), mine = F.A.cur?.teams.find((t) => me && t.people.includes(me as never))?.rosterId, O = owner && L?.teams.get(owner.rosterId), a = O?.list.find((x) => x.id === id), yours = !!owner && owner.rosterId === mine;
  const late = useDeferredValue(L), f = useMemo(() => { const T = owner && late?.teams.get(owner.rosterId), x = T?.list.find((y) => y.id === id); if (!late || !T || !x || !x.value) return null; const M = mine != null ? late.teams.get(mine) : undefined; if (yours || !M) { const s = STRATEGY[strategyFor(T.dir)]; return findDeals(late, T.rid, { aim: s.aim, sell: [id], back: s.aim === 'build' ? 'both' : 'any' }, name, 45); } return findDeals(late, M.rid, { aim: STRATEGY[strategyFor(M.dir)].aim, want: id }, name, 45); }, [late, id, mine, owner, yours]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!F.A.cur && loading) return <Skeleton rows={4} h={90} />;
  if (!owner) return <div className="card empty">Not on a GLDL roster, so there’s no one to trade with. <Link to="/free-agents">Free agents</Link></div>;
  if (!L || !O) return loading ? <Skeleton rows={4} h={90} /> : null; if (!a || !a.value) return <div className="card empty">No trade value, so there’s nothing to build a deal around.</div>;
  const S = STRATEGY[strategyFor(O.dir)], v = advise(L, O.rid, a, S.aim, S.years), ps = partnersFor(L, O.rid, a).filter((p) => p.score > 0).slice(0, 3), who = yours ? 'you' : name(O.rid), M = mine != null && !yours ? L.teams.get(mine) : undefined, adds = M ? bestWith(M, a, L.slots) - M.best.total : 0, next = O.list.filter((x) => x.kind === 'player' && x.pos === a.pos && x.id !== id).sort((x, y) => (y.win ?? 0) - (x.win ?? 0))[0];
  return (
    <>
      <section className="card pad">
        <div className="ms-head"><h3>For {who}: {KIND[v.kind].label.toLowerCase()}</h3><em className={`do ${v.act}`}>{DO[v.act]}</em></div>
        <p style={{ margin: 0 }}>{v.why} {v.how}{next ? ` ${dot(`Next man up: ${next.label}`)}` : ''}</p>
        {M && <p style={{ margin: '8px 0 0' }}><b>For you:</b> {adds >= 0.3 ? `${W.he} would add ${adds.toFixed(1)} points a game to your best lineup` : `${W.he} wouldn’t crack your best lineup`}{STRATEGY[strategyFor(M.dir)].aim === 'build' ? ((a.age ?? 99) <= 25 ? `, and at ${a.age} ${W.he} fits what you’re building.` : `, but at ${a.age} ${W.he} doesn’t fit what you’re building.`) : '.'}</p>}
      </section>
      {ps.length > 0 && !M && <><h4 className="pln-h">Who should want {W.him}</h4><ol className="ptn">{ps.map((p) => <li key={p.rid}><b>{name(p.rid)}:</b> {[...p.why, ...p.not].slice(0, 3).join(' ')}</li>)}</ol></>}
      <h3 className="gm-h">{M ? `What ${W.he}’d take` : yours ? `What ${W.he} could bring back` : `What ${name(O.rid)} could get for ${W.him}`}</h3>
      {!f ? <Skeleton rows={3} /> : <>{f.hold && <div className="hold"><b>{f.deals.length ? 'The advice: hold' : 'Nothing found'}</b><p>{M && f.deals.length ? 'None of these clearly helps you at a fair price.' : f.hold}{f.deals.length ? ' These are the closest, for reference.' : ''}</p></div>}{f.deals.slice(0, 2).map((e, i) => <DealCard key={e.deal.them + e.deal.give.map((x) => x.id).join() + e.deal.get.map((x) => x.id).join()} e={e} L={L} name={name} best={!i && !f.hold} />)}</>}
      <div className="p-actions">{M ? <Link className="btn" to={finderHref({ mode: 'player', want: id })}>More offers</Link> : <Link className="btn" to={planHref({ shop: id, team: O.rid })}>Shop {W.him} in a plan</Link>}<Link className="btn ghost" to={calcLink(mine != null && !yours ? mine : L.teams.keys().next().value === O.rid ? [...L.teams.keys()][1] : [...L.teams.keys()][0], O.rid, [id], [])}>Open the calculator</Link></div>
    </>
  );
}

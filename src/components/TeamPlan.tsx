// A team's plan in short, for its Dynasty tab: the seasons it projects to contend, and the best moves available right now
// from the same engine as the Trade center's Plan tab.
import { useDeferredValue, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useBrain } from '../pages/brainData';
import { STRATEGY, nextMoves, strategyFor, windowText, windows, encodePlan, stepOf } from '../lib/tradeBrain';
import { planHref, finderHref } from '../lib/tradeLinks';
import { ordinal, rate } from '../lib/format';
import { Skeleton } from './kit';
import { useLeague } from '../lib/context';
import { useAll } from '../pages/exploreData';
import { biggestRival, franchiseLines } from '../lib/franchiseLines';

export function TeamPlan({ rid }: { rid: number }) {
  const { L, loading, name } = useBrain(), late = useDeferredValue(L), T = L?.teams.get(rid), S = T ? STRATEGY[strategyFor(T.dir)] : null;
  const w = useMemo(() => (L ? windows(L).get(rid) : undefined), [L, rid]), f = useMemo(() => { const t = late?.teams.get(rid); if (!late || !t) return null; const s = STRATEGY[strategyFor(t.dir)]; return nextMoves(late, rid, { aim: s.aim, years: s.years, keep: new Set() }, name, 2); }, [late, rid]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = useLeague().current.data, all = useAll().data, t = cur?.teams.find((x) => x.rosterId === rid), rival = useMemo(() => (all && cur && t ? biggestRival(all.games, t.people, cur.teams) : null), [all, cur, t]);
  if (!L || !T || !S || !w) return loading ? <Skeleton rows={4} /> : null;
  return (
    <section className="asm pln-d">
      <div className="asm-h"><span className={`dtag ${T.dir.cls}`}>{T.dir.label}</span><h3>{windowText(w, L.season)}</h3></div>
      <p>{T.dir.advice}</p>
      <div className="pln-w">{w.map((x, i) => <div key={i} className={x <= 4 ? 'in' : ''}><b>{ordinal(x)}</b><span>{i === 0 ? `${L.season} lineup` : L.season + i}</span></div>)}</div>
      {t && franchiseLines(L, rid, w, t, f?.deals[0] ?? null, rival, name).map((x) => <p key={x.id} className="pln-i">{x.text}</p>)}
      {f && (f.deals.length ? <><h4 className="pln-h">{S.aim === 'win' ? 'What could help right now' : 'Where a plan could start'}</h4>{f.deals.map((e) => <Link key={e.deal.them + e.deal.give.map((a) => a.id).join()} className="pln-m" to={planHref({ team: rid, plan: encodePlan([stepOf(e.deal)]) })}><span>{e.deal.give.map((a) => a.label).join(' + ')} to {name(e.deal.them)} for <b>{e.deal.get.map((a) => a.label).join(' + ')}</b></span><small>{e.feas.label}. {S.aim === 'win' || e.myPpg >= 0.8 ? `${e.myPpg >= 0 ? '+' : '−'}${rate(Math.abs(e.myPpg))} points a game` : `About ${Math.round(Math.abs(e.nextYear)).toLocaleString('en-US')} ${e.nextYear >= 0 ? 'better' : 'worse'} in a year`}.</small></Link>)}</> : <p className="small"><b>Hold for now.</b> {f.hold}</p>)}
      <div className="alts-acts" style={{ marginTop: 10 }}><Link className="btn" to={planHref({ team: rid })}>Open the plan</Link><Link className="btn ghost" to={finderHref({ team: rid })}>Find a trade</Link></div>
    </section>
  );
}

// One combined read on a team, instead of a page of separate ranks: what it's best at, the thing most likely to cost it,
// and what to do about it. Then what shaped its season: schedule, injuries and lineup calls together.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTeamRanks } from './teamRanks';
import { usePosRanks } from './TeamDynasty';
import { NEED_SLOTS } from '../lib/tradeFinder';
import { finderHref } from '../lib/tradeLinks';
import { mKey, mShort, useGm, useInjuries, useUniverse } from '../lib/gmData';
import { seasonTax, taxOf } from '../lib/injuryText';
import { whyHeadline, whyParts } from '../lib/whySeason';
import { jumpTo } from './JumpCards';
import { ordinal, rate } from '../lib/format';
import { blast, pc, useBombs } from '../lib/bombs';
import { cap, his, he, verb } from '../lib/pronoun';
import type { Team } from '../lib/model';

const POS = ['QB', 'RB', 'WR', 'TE'], WORD: Record<string, string> = { QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end' };
type Cell = { st: number; dp: number; dy: number; list: { a: { label: string; id: string; win?: number }; v?: { ppg: number } }[] };

export function useAssessment(t: Team) {
  const P = usePosRanks(), { R } = useTeamRanks();
  return useMemo(() => {
    const me = P?.score.find((s) => s.rid === t.rosterId), row = R?.rows.find((x) => x.t.rosterId === t.rosterId); if (!P || !me || !row || !R) return null;
    const c = (p: string) => me[p] as Cell, rk = (p: string, k: 'st' | 'dp') => P.rk(p, k, c(p)[k]);
    // the spot where a title could be lost: weakest starters or depth, starters counting a little more
    const spots = POS.flatMap((p) => (['st', 'dp'] as const).map((k) => ({ p, k, r: rk(p, k) }))).sort((a, b) => b.r + (b.k === 'st' ? 0.6 : 0) - (a.r + (a.k === 'st' ? 0.6 : 0))), weak = spots[0];
    const strong = [...POS].filter((p) => p !== weak.p).sort((a, b) => rk(a, 'st') * 2 + rk(a, 'dp') - (rk(b, 'st') * 2 + rk(b, 'dp')))[0];
    // the one player whose absence costs the most a week, after the next man up
    const loss = POS.map((p) => { const l = c(p).list.filter((x) => (x.v?.ppg ?? 0) > 0).sort((x, y) => y.v!.ppg - x.v!.ppg); return l.length ? { p, id: l[0].a.id.slice(7), who: l[0].a.label, win: l[0].a.win ?? 0, d: l[0].v!.ppg - (l[NEED_SLOTS[p]]?.v?.ppg ?? 0), next: l[NEED_SLOTS[p]]?.a.label } : null; }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.d - a.d);
    // how far one absence drops the best lineup in the league's order
    const best = (rid: number, skip?: string) => { const s = P.score.find((x) => x.rid === rid)!; return POS.flatMap((p) => (s[p] as Cell).list).filter((x) => x.a.id !== `player:${skip}`).map((x) => x.a.win ?? 0).sort((a, b) => b - a).slice(0, 11).reduce((a, b) => a + b, 0); };
    const without = (id: string) => { const mine = best(t.rosterId, id); return 1 + R.rows.filter((x) => x.t.rosterId !== t.rosterId && best(x.t.rosterId) > mine).length; };
    const nameOf = (pid: string) => POS.flatMap((p) => c(p).list).find((x) => x.a.id === `player:${pid}`)?.a.label ?? null;
    return { row, n: R.n, nameOf, rk, weak, strong, loss, without, rivals: [...R.rows].sort((a, b) => a.rk.win - b.rk.win).slice(0, 4), cell: (rid: number, p: string, k: 'st' | 'dp') => P.rk(p, k, (P.score.find((s) => s.rid === rid)![p] as Cell)[k]) };
  }, [P, R, t.rosterId]);
}

export function Assessment({ t }: { t: Team }) {
  const A = useAssessment(t), f = useBombs().data, [show, setShow] = useState<'without' | 'depth' | null>(null); if (!A) return null;
  // the older starter with the most riding on him, once it's more likely than not he's gone within two seasons
  const B = f?.now.filter((x) => x.rid === t.rosterId && x.gone[1] >= 0.5 && x.worth[1] >= 300).sort((a, b) => blast(b) - blast(a))[0], bname = B ? A.nameOf(B.p) : null;
  const { row, weak, strong, loss, n, rk } = A, who = mShort(mKey(t.people)), p = t.people, side = row.dir.side, L = loss[0], what = weak.k === 'dp' ? `${WORD[weak.p]} depth` : `starting ${WORD[weak.p]}s`, fine = weak.r <= n / 2;
  const lead = row.dir.key === 'reset' ? `${who} ${verb(p, 'needs', 'need')} a reset.` : side === 'build' ? `${who} ${verb(p, 'is', 'are')} building. ${row.rk.picks <= 3 ? `The ${ordinal(row.rk.picks)}-ranked draft picks` : row.rk.young <= 3 ? `The ${ordinal(row.rk.young)}-ranked young core` : 'Patience'} ${row.rk.picks <= 3 || row.rk.young <= 3 ? 'is the way back' : 'is the plan'}.` : fine ? `${who} ${verb(p, 'has', 'have')} no real weak spot.` : `${cap(his(p))} biggest ${side === 'win' ? 'title risk' : 'weakness'} is ${weak.k === 'dp' ? WORD[weak.p] + ' depth' : `the starting ${WORD[weak.p]}s`}.`;
  return (
    <section className="asm">
      <div className="asm-h"><span className={`dtag ${row.dir.cls}`}>{row.dir.label}</span><h3>{lead}</h3></div>
      <p>{!fine && <>{row.rk.win <= 3 ? `${who} ${verb(p, 'has', 'have')} the ${row.rk.win === 1 ? '' : `${ordinal(row.rk.win)}-`}best lineup in the league, but ${his(p)} ${what}` : `${cap(his(p))} ${what}`} {weak.k === 'dp' ? 'ranks' : 'rank'} {ordinal(weak.r)} of {n}. </>}{L && L.d >= 3 && <>Losing <Link to={`/explore/player/${L.id}`}>{L.who}</Link> would cost about {Math.round(L.d)} points a week. </>}{!fine && <>{cap(WORD[strong])}s are the group to trade from: {ordinal(rk(strong, 'st'))} in {WORD[strong]} starters and {ordinal(rk(strong, 'dp'))} in {WORD[strong]} depth.</>}{side === 'build' && <> {row.dir.advice}</>}{B && bname && <> <Link to={`/explore/player/${B.p}?tab=dynasty`}>{bname}</Link> is a ticking time bomb at {B.age}: {pc(B.gone[1])} to be gone by {Number(f!.season) + 2}. {side === 'build' ? 'Sell while somebody is buying.' : 'Good for a run now, not for the plan after it.'}</>}</p>
      <div className="asm-a">
        {!fine && <Link to={finderHref({ team: t.rosterId, mode: 'need', pos: weak.p })}>Find {weak.p} upgrades</Link>}
        <Link to={finderHref({ team: t.rosterId, mode: 'sell', pos: strong })}>What {strong}s could bring back</Link>
        {L && <button type="button" aria-expanded={show === 'without'} onClick={() => setShow(show === 'without' ? null : 'without')}>What if {L.who.split(' ').slice(-1)[0]} is out?</button>}
        <button type="button" aria-expanded={show === 'depth'} onClick={() => setShow(show === 'depth' ? null : 'depth')}>Compare with the top teams</button>
      </div>
      {show === 'without' && <div className="asm-x"><p>Without each position’s best player, the lineup’s place in the league (now {ordinal(row.rk.win)}):</p><table className="tbl"><thead><tr><th>Out</th><th>Next up</th><th className="num">A week</th><th className="num">Lineup</th></tr></thead><tbody>{loss.map((x) => <tr key={x.id}><td><Link to={`/explore/player/${x.id}`}>{x.who}</Link></td><td>{x.next ?? 'nobody'}</td><td className="num">−{rate(Math.max(0, x.d))}</td><td className="num">{ordinal(A.without(x.id))}</td></tr>)}</tbody></table><p className="small muted">Points a game this season, less the first player at the position who isn’t already starting.</p></div>}
      {show === 'depth' && <div className="asm-x"><div className="tbl-wrap"><table className="tbl"><thead><tr><th>Best lineups</th>{POS.map((q) => <th key={q} className="num">{q}</th>)}</tr></thead><tbody>{[...A.rivals.filter((r) => r.t.rosterId !== t.rosterId).slice(0, 3), row].sort((a, b) => a.rk.win - b.rk.win).map((r) => <tr key={r.t.rosterId} className={r.t.rosterId === t.rosterId ? 'me' : ''}><td><Link to={`/team/${t.season}/${r.t.rosterId}`}>{mShort(mKey(r.t.people))}</Link></td>{POS.map((q) => <td key={q} className="num">{ordinal(A.cell(r.t.rosterId, q, 'st'))} / {ordinal(A.cell(r.t.rosterId, q, 'dp'))}</td>)}</tr>)}</tbody></table></div><p className="small muted">Rank of {n} in starters / depth at each position. Estimates from the site’s player values.</p></div>}
      <p className="small muted asm-n">{cap(he(p))} {verb(p, 'ranks', 'rank')} {ordinal(row.rk.win)} now, {ordinal(row.rk.long)} long term, {ordinal(row.rk.picks)} in picks and {ordinal(row.rk.young)} in young talent.</p>
    </section>
  );
}

/** What shaped a season: three short verdicts that open the sections behind them. `link` opens the team page instead. */
export function WhySeason({ season, t, link }: { season: string; t: Team; link?: boolean }) {
  const u = useUniverse(season).data ?? null, inj = useInjuries().data, gm = useGm().data, W = { season, name: mShort(mKey(t.people)), joint: t.people.length > 1, u, S: seasonTax(inj, season), t: taxOf(inj, season, t.rosterId), line: gm?.lines.find((x) => x.season === season && x.rid === t.rosterId) ?? null, rid: t.rosterId }, parts = whyParts(W), head = whyHeadline(W);
  if (!parts.length) return null;
  return (
    <section className="whyx">
      {head && <p className="gm-lead">{head}</p>}
      <div className="why-g">{parts.map((x) => { const body = <><b>{x.title}</b><span>{x.text}</span></>; return link ? <Link key={x.key} className={`why-c ${x.tone}`} to={`/team/${season}/${t.rosterId}?tab=${x.section}`}>{body}</Link> : <button key={x.key} type="button" className={`why-c ${x.tone}`} onClick={() => jumpTo(x.section)}>{body}</button>; })}</div>
    </section>
  );
}

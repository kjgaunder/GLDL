// A trade's own page, from the top: the deal itself in the teams' colors, one paragraph that sums it up, every measure in
// one table, and the call each manager made that day (the same saved verdicts as the Perfect GM).
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Lens, TradeEval } from '../lib/tradeLenses';
import { tradeStory, type TellSide } from '../lib/tradeStory';
import { mPeople, mShort, useGm, useRegrets } from '../lib/gmData';
import { shortTeam, type Team } from '../lib/model';
import { int, num } from '../lib/format';
import { DEAL_RULE } from '../lib/dealValue';
import { Fold, initials, TeamBadge, teamColor } from './kit';
import { VerdictTag } from './Calls';
import { RegretCard } from './Regrets';

export interface StorySide { roster: number; team?: Team; got: { key: string; body: ReactNode }[]; points: number }

/** What each side got, under the teams' own colors. */
export function DealSides({ season, sides }: { season: string; sides: Pick<StorySide, 'roster' | 'team' | 'got'>[] }) {
  return (
    <div className="tdo-g" style={{ ['--n' as string]: Math.min(3, sides.length) }}>{sides.map((s) => (
      <div key={s.roster} style={{ ['--tc' as string]: teamColor(s.team?.people ?? []) }}>
        <Link to={`/team/${season}/${s.roster}`} className="tdo-t"><b>{s.team ? initials(s.team.people) : '?'}</b><span>{s.team ? shortTeam(s.team.people) : `Team ${s.roster}`} got</span></Link>
        <ul>{s.got.map((x) => <li key={x.key}>{x.body}</li>)}</ul>
      </div>))}</div>
  );
}

export function TradeOpening({ id, when, season, ev, sides, label }: { id: string; when: string; season: string; ev: TradeEval; sides: StorySide[]; label: (a: string) => string }) {
  const G = useGm(), calls = (G.data?.trades ?? []).filter((t) => t.id === id), name = (r: number) => { const t = sides.find((s) => s.roster === r)?.team; return t ? shortTeam(t.people) : `Team ${r}`; };
  const tell = tradeStory(ev, sides.map((s): TellSide => ({ roster: s.roster, name: name(s.roster), joint: (s.team?.people.length ?? 1) > 1, then: calls.find((c) => c.rid === s.roster)?.then, points: s.points })), label);
  return (
    <section className="tdo">
      <p className="tdo-k">{when}{sides.length > 2 ? `, ${sides.length} teams` : ''}</p>
      <DealSides season={season} sides={sides} />
      <h2 className="sent">{tell.head}</h2>
      <p className="tdo-p">{tell.text}</p>
    </section>
  );
}

/** Every measure side by side: a row each, the side that's ahead in bold. */
export function TradeTable({ id, ev, sides }: { id: string; ev: TradeEval; sides: StorySide[] }) {
  const G = useGm(), calls = (G.data?.trades ?? []).filter((t) => t.id === id), lens = (k: Lens['key']) => ev.lenses.find((l) => l.key === k)!;
  const cells = (f: (r: number) => number | null, show: (v: number) => string, min: number) => { const v = sides.map((s) => f(s.roster)), o = v.filter((x): x is number => x != null).sort((a, b) => b - a), lead = o.length > 1 && o[0] - o[1] >= min ? o[0] : null; return v.map((x, i) => <td key={i} className={`num ${x != null && x === lead ? 'lead' : ''}`}>{x == null ? '—' : show(x)}</td>); };
  const by = (k: Lens['key']) => (r: number) => lens(k).by.find((x) => x.roster === r)?.v ?? null, paid = (i: 'then' | 'since') => (r: number) => calls.find((c) => c.rid === r)?.[i][0] ?? null;
  const rows: [string, ReactNode[]][] = [
    ...(calls.length ? [['Market price that day', cells(paid('then'), int, 100)], ['Worth since, on average', cells(paid('since'), int, 100)]] as [string, ReactNode[]][] : []),
    ['Points in the first 4 weeks', cells(by('immediate'), num, 1)], ['Points from what came over', cells(by('realized'), num, 1)], ['Points with later trades', cells((r) => sides.find((s) => s.roster === r)!.points, num, 1)],
    ['Wins it decided', cells(by('competitive'), String, 1)], ['Left from it today', cells(by('value'), int, 100)], ['Of that, picks and young players', cells(by('future'), int, 100)],
  ];
  return (
    <section>
      <div className="sechead"><h2>Side by side</h2></div>
      <div className="tbl-wrap card"><table className="tbl tdt"><thead><tr><th><span className="sr-only">Measure</span></th>{sides.map((s) => <th key={s.roster} className="num"><TeamBadge people={s.team?.people ?? []} size="sm" /><span className="tdt-n">{s.team ? shortTeam(s.team.people) : `Team ${s.roster}`}</span></th>)}</tr></thead>
        <tbody>{rows.map(([l, c]) => <tr key={l}><td>{l}</td>{c}</tr>)}</tbody></table></div>
      <Fold>Points count only while he was in that team’s lineup; a pick counts through the player taken with it. Later trades: everything the haul was turned into. Wins it decided: games won by less than those players scored. Market prices are DynastyProcess’s (built from FantasyPros rankings), that day and on average since. Left from it today is on the site’s 0–10,000 scale, built from RosterAudit values; young players are in their first or second year. {DEAL_RULE}</Fold>
    </section>
  );
}

/** What each manager's side of it looked like that day, and why. */
export function TradeCalls({ id }: { id: string }) {
  const G = useGm(), R = useRegrets(), l = (G.data?.trades ?? []).filter((t) => t.id === id), reg = (R.data?.list ?? []).filter((x) => x.type === 'trade' && x.id.startsWith(`${id}|`) && x.score >= 25).sort((a, b) => b.score - a.score);
  if (!l.length) return null;
  return (
    <section>
      <div className="sechead"><h2>The call that day</h2></div>
      <ul className="tdc">{l.map((t) => <li key={t.m}><b><Link to={`/explore/report?who=${mPeople(t.m)[0]}&tab=trading`}>{mShort(t.m)}</Link></b><VerdictTag v={t.call} /><p>{t.why}</p></li>)}</ul>
      {reg.map((x) => <RegretCard key={x.id} x={x} showWho />)}
    </section>
  );
}

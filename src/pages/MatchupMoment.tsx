// "At the time": what was happening when this game was played, using only what was known then, and what the result did to
// the season afterward. Records and places are worked out from the games played by that week; playoff chances are simulated.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { memoOn } from '../lib/memo';
import { entering, ifFlipped, restOfWay, type Entering, type Flip, type Place } from '../lib/moment';
import { oddsAfter } from '../lib/playoffOdds';
import { teamSeasons, FINISH_LABEL } from '../lib/seasonTeams';
import { DIVISIONAL_FROM, shortPeople, shortTeam, teamPeopleLabel, type Game, type SeasonData, type Team } from '../lib/model';
import type { AllData } from '../lib/allData';
import type { MoveEvent } from '../lib/moves';
import type { SPlayer } from '../lib/sleeper';
import { playerName } from '../lib/allData';
import { ordinal, scoreLine, whole } from '../lib/format';
import { he } from '../lib/pronoun';
import { roundLabel } from '../lib/games';

const rec = (x: { w: number; l: number; t: number }) => `${x.w}–${x.l}${x.t ? `–${x.t}` : ''}`;

/** Chance of a playoff spot before a week, from the games left and only the results by then (seeded, so it never changes). */
function chances(sd: SeasonData, all: AllData, week: number): Map<string, number> | null {
  const done = all.games.some((g) => g.season === sd.season && g.type === 'regular' && g.final && g.weeks[0] < week); if (!done) return null;
  return new Map([...oddsAfter(sd, all.games, week - 1)].map(([k, r]) => [k, r.playoff]));
}
const pct = (x: number | undefined) => (x == null ? '—' : x >= 0.995 ? '>99%' : x > 0 && x < 0.005 ? '<1%' : `${Math.round(x * 100)}%`);
const place = (p: Place, divisional: boolean) => (p.in ? (divisional ? (p.bye ? 'a division’s No. 1 seed and a bye' : `a No. ${p.seed} seed`) : `the No. ${p.seed} seed`) : `out of the playoffs, ${ordinal(p.rank)} overall`);

/** The flipped result, in sentences. */
export function flipText(f: Flip, sd: SeasonData): string[] {
  const T = (rid: number) => sd.teams.find((t) => t.rosterId === rid)!, N = (rid: number) => shortTeam(T(rid).people), div = Number(sd.season) >= DIVISIONAL_FROM;
  const out: string[] = [];
  const one = (x: Flip['loser'], verb: string) => {
    const same = x.was.in === x.would.in && x.was.seed === x.would.seed && x.was.bye === x.would.bye;
    const who = N(x.rid), h = he(T(x.rid).people);
    if (x.was.in !== x.would.in) return `If ${who} had ${verb}, ${h} would have ${x.would.in ? `made the playoffs as ${place(x.would, div)}` : `missed the playoffs`} at ${rec(x.would)}.`;
    if (!same) return `If ${who} had ${verb}, ${h} would have been ${place(x.would, div)} at ${rec(x.would)}, not ${place(x.was, div)}.`;
    return null;
  };
  const a = one(f.loser, 'won'), b = one(f.winner, 'lost'); if (a) out.push(a); if (b) out.push(b);
  for (const o of f.others) { const n = N(o.rid); if (o.was.in !== o.would.in) out.push(`${n} would have ${o.would.in ? 'made' : 'missed'} the playoffs.`); else if (o.was.bye !== o.would.bye) out.push(`${n} would have ${o.would.bye ? 'had the bye' : 'lost the bye'}.`); }
  if (!out.length) out.push(`The other result would have changed records (${N(f.loser.rid)} ${rec(f.loser.would)}, ${N(f.winner.rid)} ${rec(f.winner.would)}) but no playoff spots, seeds or byes.`);
  return out;
}

export function AtTheTime({ sd, all, g, week, ta, tb, done, proj, events, players, starters }: { sd: SeasonData; all: AllData; g?: Game; week: number; ta: Team; tb: Team; done: boolean; /** projected totals at kickoff */ proj: [number, number] | null; events?: MoveEvent[]; players?: Record<string, SPlayer>; starters: [string[], string[]] }) {
  const E = useMemo(() => [ta, tb].map((t) => entering(sd, all.games, t.rosterId, week)) as [Entering | null, Entering | null], [sd, all, ta, tb, week]);
  const regular = !g || g.type === 'regular';
  const before = useMemo(() => (regular && week >= 4 ? chances(sd, all, week) : null), [sd, all, week, regular]);
  const after = useMemo(() => (regular && done && week >= 3 ? chances(sd, all, week + 1) : null), [sd, all, week, regular, done]);
  const flip = useMemo(() => (g && done ? ifFlipped(sd, all.games, g) : null), [sd, all, g, done]);
  const fin = done ? memoOn([sd, all], 'tsNoPos', () => teamSeasons([sd], all.games, all.raw, () => [])) : [];
  const T = [ta, tb];
  const p = proj && proj[0] > 0 && proj[1] > 0 ? scoreLine(proj[0], proj[1]) : null;
  const rows: [string, string, string][] = [];
  if (E[0] || E[1]) {
    rows.push(['Record', ...(E.map((e) => (e ? rec(e) : '0–0')) as [string, string])]);
    rows.push(['Place', ...(E.map((e) => (e ? `${ordinal(e.rank)}${e.div ? `, ${ordinal(e.div.place)} in division` : ''}` : '—')) as [string, string])]);
    rows.push(['Points a week', ...(E.map((e) => (e ? `${whole(e.ppg)} (${ordinal(e.ppgRank)})` : '—')) as [string, string])]);
    rows.push(['Streak', ...(E.map((e) => (e?.run ? `${e.run.r === 'W' ? 'Won' : e.run.r === 'L' ? 'Lost' : 'Tied'} ${e.run.n}` : '—')) as [string, string])]);
  }
  if (p) rows.push(['Projected', p.a, p.b]);
  if (before || after) rows.push([after ? 'Playoff chance, before and after' : 'Playoff chance', ...(T.map((t) => `${before ? pct(before.get(t.key)) : '—'}${after ? ` → ${pct(after.get(t.key))}` : ''}`) as [string, string])]);
  const f = T.map((t) => fin.find((x) => x.key === t.key));
  if (done && f.some((x) => !!x)) {
    const div = Number(sd.season) >= DIVISIONAL_FROM, seed = (x: (typeof fin)[number]) => place({ rank: x.seed ?? 0, w: 0, l: 0, t: 0, in: true, bye: x.seed === 1 && div, seed: x.seed }, div);
    rows.push([regular ? 'How it ended' : 'Season', ...(f.map((x, i) => (!x ? rec({ w: T[i].wins, l: T[i].losses, t: T[i].ties }) : `${rec(x)}, ${x.finish === 'missed' ? 'missed the playoffs' : x.finish === 'inprogress' ? seed(x) : `${FINISH_LABEL[x.finish].toLowerCase()}${regular ? ` (${seed(x)})` : ''}`}`)) as [string, string])]);
  }
  if (!rows.length) return null;
  // players who joined during the week and started; trades just after
  const nm = (pid: string) => playerName(players, pid);
  const fresh = (events ?? []).filter((e) => e.season === sd.season && e.leg === week && ['trade', 'waiver', 'free_agent'].includes(e.kind)).flatMap((e) => e.legs.filter((l) => l.asset.startsWith('player:') && T.some((t, i) => l.to === t.rosterId && starters[i].includes(l.asset.slice(7)))).map((l) => ({ e, pid: l.asset.slice(7), t: T.find((t) => t.rosterId === l.to)! })));
  const next = done ? (events ?? []).filter((e) => e.season === sd.season && e.kind === 'trade' && e.leg > week && e.leg <= week + 2 && e.legs.some((l) => l.from === ta.rosterId || l.to === ta.rosterId || l.from === tb.rosterId || l.to === tb.rosterId)) : [];
  const rest = done && regular ? T.map((t) => restOfWay(sd, all.games, t.rosterId, week)) : [];
  return (
    <>
      <div className="card tbl-wrap"><table className="tbl at-tbl"><thead><tr><th>Going in</th><th>{shortPeople(ta.people)}</th><th>{shortPeople(tb.people)}</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody></table></div>
      {(before || after) && <p className="small muted">Playoff chances are simulated from the games left and only the results by then.</p>}
      {flip && <section className="card pad call"><h3>What this result changed</h3>{flipText(flip, sd).map((t) => <p key={t}>{t}</p>)}{rest[0] && rest[1] && <p>From here {shortTeam(ta.people)} went {rec(rest[0])} and {shortTeam(tb.people)} went {rec(rest[1])}.</p>}<p className="small muted" style={{ marginBottom: 0 }}>Same scores, only this result swapped, under the {sd.season} rules.</p></section>}
      {g && g.type !== 'regular' && done && g.weeks.length === 1 && g.winner && g.winner !== 'tie' && <section className="card pad call"><h3>What it decided</h3><p>{playoffResult(g)}</p></section>}
      {(fresh.length > 0 || next.length > 0) && <section className="card pad"><h3 style={{ marginTop: 0 }}>Around this game</h3>
        {fresh.slice(0, 4).map((x) => <div key={x.pid} className="ev"><span><Link to={`/explore/player/${x.pid}`}>{nm(x.pid)}</Link> started for {shortTeam(x.t.people)} in {x.t.people.length > 1 ? 'their' : 'his'} first week there ({x.e.kind === 'trade' ? 'trade' : x.e.kind === 'waiver' ? 'waiver claim' : 'free-agent pickup'}).</span></div>)}
        {next.slice(0, 3).map((e) => { const who = [...new Set(e.legs.flatMap((l) => [l.from, l.to]))].map((r) => sd.teams.find((t) => t.rosterId === r)).filter((t): t is Team => !!t); return <div key={e.id} className="ev"><span>Traded in Week {e.leg}: {who.map((t) => shortTeam(t.people)).join(' and ')}</span><Link to={`/explore/trade/${e.id}`}>See it ›</Link></div>; })}
      </section>}
      <p className="small"><Link to={`/time-machine?season=${sd.season}&week=${week}&edge=start`}>See the whole league that week in the Time Machine ›</Link></p>
    </>
  );
}
/** "Kyle Gaunder advances to the semifinal." for one-week playoff rounds (2026 on). */
export function playoffResult(g: Game): string {
  const W = g.winner === 'a' ? g.a : g.b, L = W === g.a ? g.b : g.a, w = teamPeopleLabel(W.people), l = teamPeopleLabel(L.people), r = roundLabel(g);
  if (r === 'Championship') return `${w} won the ${g.season} title.`;
  if (r === 'Semifinal') return `${w} went to the Championship; ${l} played for third.`;
  if (r === 'Wild Card') return `${w} moved on to the semifinal; ${l} went to the fifth-place game.`;
  if (/^Third/.test(r)) return `${w} finished third, ${l} fourth.`;
  if (/^Fifth/.test(r)) return `${w} finished fifth, ${l} sixth.`;
  if (/^Seventh/.test(r)) return `${w} finished seventh (2 extra lottery entries), ${l} eighth (1 extra).`;
  if (/opening round/.test(r)) return `${w} can finish no worse than eighth, which locks in an extra lottery entry. ${l} went to the Toilet Bowl Final.`;
  if (/Toilet Bowl/.test(r)) return `${l} finished last and took the punishment.`;
  return `${w} won.`;
}

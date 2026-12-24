// Matchup page sections: scoring by position, scoring depth, performance, lineup calls, momentum by day, history and
// what if. Everything is worked out from the two lineups Sleeper sends; nothing is filled in when data is missing.
import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { optimalLineup, SLOT_ELIGIBLE } from '../lib/analytics';
import { playerName, playerPositions } from '../lib/allData';
import { ProjToggle, h2hLink } from '../components/ui';
import { TeamBadge, teamColor } from '../components/kit';
import type { SGame, SMatchup, SPlayer } from '../lib/sleeper';
import type { LineIndex } from '../lib/weekdata';
import { shortLabel, shortPeople, teamPeopleLabel, type Game, type Team } from '../lib/model';
import { margin, ordinal, plural, runLine, vsScore as vs2, whole, scorePair, scoreLine, projGap } from '../lib/format';
import { showProj } from '../components/prefs';
import { Bars } from '../components/Bars';
import { gameHref, roundLabel } from '../lib/games';
import { cap, his, verb } from '../lib/pronoun';
import { CALL_HOW, CALL_LABEL, judge, projectedLineup, type Call } from '../lib/decide';
import { statusOn, type NflFile } from '../lib/nfl';
import type { SeasonEff } from '../lib/standingsExtra';

const GROUPS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];

export interface MSide { t: Team; m: SMatchup; starters: string[] }

export function sides(ta: Team, tb: Team, ma: SMatchup, mb: SMatchup): [MSide, MSide] {
  const st = (m: SMatchup) => (m.starters ?? []).filter((p) => p && p !== '0');
  return [{ t: ta, m: ma, starters: st(ma) }, { t: tb, m: mb, starters: st(mb) }];
}

const actualOf = (s: MSide, p: string) => s.m.players_points?.[p] ?? 0;
const projOf = (proj: LineIndex | undefined, p: string) => proj?.get(p)?.pts;

/** Starter points by position group (flex players count at their own position). */
export function byPosition(s: MSide, players: Record<string, SPlayer> | undefined, value: (p: string) => number | undefined) {
  const out: Record<string, number | null> = {};
  for (const g of GROUPS) {
    const ps = s.starters.filter((p) => playerPositions(players, p)[0] === g);
    const vals = ps.map(value).filter((v): v is number => v != null);
    out[g] = ps.length ? (vals.length ? vals.reduce((a, b) => a + b, 0) : null) : 0;
  }
  return out;
}

type Mode = 'actual' | 'proj' | 'share';

/** Two-sided bars, one row per position: the left team's bar grows left, the right team's grows right. */
export function PositionScoring({ A, B, players, proj, upcoming }: { A: MSide; B: MSide; players?: Record<string, SPlayer>; proj?: LineIndex; upcoming: boolean }) {
  const projOk = !!proj?.size && showProj();
  const [mode, setMode] = useState<Mode>(upcoming && projOk ? 'proj' : 'actual');
  if (!A.starters.length && !B.starters.length) return null;
  const m: Mode = mode === 'proj' && !projOk ? 'actual' : mode;
  const pick = (s: MSide) => {
    if (m === 'proj') return byPosition(s, players, (p) => projOf(proj, p));
    const act = byPosition(s, players, (p) => actualOf(s, p));
    if (m === 'actual') return act;
    const tot = s.starters.reduce((t, p) => t + actualOf(s, p), 0);
    return Object.fromEntries(Object.entries(act).map(([g, v]) => [g, tot > 0 && v != null ? (v / tot) * 100 : null]));
  };
  const va = pick(A), vb = pick(B);
  const rows = GROUPS.filter((g) => A.starters.some((p) => playerPositions(players, p)[0] === g) || B.starters.some((p) => playerPositions(players, p)[0] === g));
  const max = Math.max(1, ...rows.flatMap((g) => [va[g] ?? 0, vb[g] ?? 0]));
  const fmt = (v: number | null) => (v == null ? '—' : m === 'share' ? `${Math.round(v)}%` : whole(v));
  const modes: [Mode, string][] = [['actual', upcoming ? 'Points' : 'Actual'], ...(projOk ? [['proj', 'Projected'] as [Mode, string]] : []), ['share', 'Share']];
  return (
    <section className="card pad">
      <div className="ms-head"><h3>Scoring by position</h3>
        <div className="seg" role="group" aria-label="Show">{modes.map(([k, l]) => <button key={k} className={m === k ? 'on' : ''} aria-pressed={m === k} onClick={() => setMode(k)}>{l}</button>)}</div>
      </div>
      <div className="ps-key"><span className="sa">{teamPeopleLabel(A.t.people)}</span><span className="sb">{teamPeopleLabel(B.t.people)}</span></div>
      {rows.map((g) => (
        <div key={g} className="ps-row">
          <span className="ps-v">{fmt(va[g])}</span>
          <span className="ps-bar l"><i className={(va[g] ?? 0) >= (vb[g] ?? 0) ? 'sa' : 'sa dim'} style={{ width: `${((va[g] ?? 0) / max) * 100}%` }} /></span>
          <b className={`pos ${g}`}>{g}</b>
          <span className="ps-bar"><i className={(vb[g] ?? 0) >= (va[g] ?? 0) ? 'sb' : 'sb dim'} style={{ width: `${((vb[g] ?? 0) / max) * 100}%` }} /></span>
          <span className="ps-v r">{fmt(vb[g])}</span>
        </div>
      ))}
      <div className="small muted" style={{ marginTop: 6 }}>
        {m === 'share' ? 'Each position’s share of the team’s starter points.' : m === 'proj' ? 'Projected starter points: RotoWire via Sleeper, scored with GLDL settings.' : 'Starter points. Flex spots count at each player’s own position.'}
      </div>
    </section>
  );
}

/** Three quick tiles: starters who beat their projection, 20-point games, and how much the top three carried. */
export function ScoringDepth({ A, B, proj }: { A: MSide; B: MSide; proj?: LineIndex }) {
  if (!A.starters.length && !B.starters.length) return null;
  const projOk = !!proj?.size && showProj();
  const beat = (s: MSide) => { const xs = s.starters.filter((p) => projOf(proj, p) != null); return xs.length ? `${xs.filter((p) => actualOf(s, p) > projOf(proj, p)!).length}/${xs.length}` : '—'; };
  const big = (s: MSide) => s.starters.filter((p) => actualOf(s, p) >= 20).length;
  const top3 = (s: MSide) => { const xs = s.starters.map((p) => actualOf(s, p)).sort((a, b) => b - a); const tot = xs.reduce((a, b) => a + b, 0); return tot > 0 ? `${Math.round((xs.slice(0, 3).reduce((a, b) => a + b, 0) / tot) * 100)}%` : '—'; };
  const tiles: [string, string, string | number, string | number][] = [
    ...(projOk ? [['Beat projection', 'Starters who outscored their projection', beat(A), beat(B)] as [string, string, string, string]] : []),
    ['20+ points', 'Starters with 20 or more', big(A), big(B)],
    ['Top 3 share', 'Share of points from the three best starters', top3(A), top3(B)],
  ];
  return (
    <section>
      <div className="sechead"><h2>Scoring depth</h2></div>
      <div className="depth">
        {tiles.map(([t, help, a, b]) => (
          <div key={t} className="card pad depth-t" title={help}><div className="depth-h">{t}</div><div className="depth-v"><b className="ta">{a}</b><i /><b className="tb2">{b}</b></div></div>
        ))}
      </div>
    </section>
  );
}

/** One line under the score: who leads, who won, or who's projected to. */
export function leadLine(A: MSide, B: MSide, pa: { actual: number; projected: number | null }, pb: { actual: number; projected: number | null }, done: boolean, upcoming: boolean, series?: Game | null): string | null {
  const name = (s: MSide) => teamPeopleLabel(s.t.people);
  if (upcoming) {
    if (!showProj() || pa.projected == null || pb.projected == null) return null;
    const d = pa.projected - pb.projected; return d === 0 ? 'Projected dead even' : `${name(d > 0 ? A : B)} projected to win by ${projGap(pa.projected, pb.projected)}`;
  }
  const d = pa.actual - pb.actual;
  if (d === 0) return done ? 'Tied' : 'All square';
  // the margin uses the same decimals as the two big scores above it, so they always add up
  const m = (done ? scoreLine : runLine)(pa.actual, pb.actual).margin, W = d > 0 ? A : B;
  if (series && done) {
    // one week of a two-week playoff game: the total decides it
    const first = series.legs?.[0]; const w1 = first && Math.abs(first.a + first.b - pa.actual - pb.actual) < 0.02;
    if (w1) return `${name(W)} led by ${m} after week one`;
    const t = scoreLine(series.a.points, series.b.points), S = series.a.points > series.b.points ? series.a : series.b;
    return `${name(W)} won the week by ${m}${W.t.rosterId === S.rosterId ? ', and' : `, but ${teamPeopleLabel(S.people)}`} won the round by ${t.margin}`;
  }
  return `${name(W)} ${done ? 'won' : verb(W.t.people, 'leads', 'lead')} by ${m}`;
}


// ---- Performance: points against projection ----

const PLink = ({ pid, players }: { pid: string; players?: Record<string, SPlayer> }) => <Link to={`/explore/player/${pid}`}>{playerName(players, pid)}</Link>;
const signed = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${margin(Math.abs(x))}`;

export function Performance({ A, B, players, proj, upcoming }: { A: MSide; B: MSide; players?: Record<string, SPlayer>; proj?: LineIndex; upcoming: boolean }) {
  if (!A.starters.length && !B.starters.length) return <div className="card empty">Sleeper didn’t send lineups for this week, so there’s nothing to compare.</div>;
  if (upcoming) return <div className="card empty">Performance fills in once games start.</div>;
  if (!proj?.size) return <div className="card empty">Sleeper has no projections for this week, so points can’t be compared with them.</div>;
  if (!showProj()) return <div className="card pad"><p style={{ marginTop: 0 }}>Projections are hidden, and this tab compares points with projections.</p><ProjToggle /></div>;
  const delta = (s: MSide, p: string) => { const pr = projOf(proj, p); return pr == null ? null : actualOf(s, p) - pr; };
  const da = byPosition(A, players, (p) => delta(A, p) ?? undefined), db = byPosition(B, players, (p) => delta(B, p) ?? undefined);
  const rows = GROUPS.filter((g) => A.starters.concat(B.starters).some((p) => playerPositions(players, p)[0] === g));
  const max = Math.max(1, ...rows.flatMap((g) => [Math.abs(da[g] ?? 0), Math.abs(db[g] ?? 0)]));
  const bar = (v: number | null) => { const w = (Math.abs(v ?? 0) / max) * 50; return <span className="dv-bar"><i className={(v ?? 0) >= 0 ? 'up' : 'dn'} style={(v ?? 0) >= 0 ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }} /><b /></span>; };
  const fmtD = (v: number | null) => (v == null ? '—' : signed(v));
  const withP = (s: MSide) => s.starters.filter((p) => projOf(proj, p) != null);
  const met = (s: MSide) => { const xs = withP(s); const pr = xs.reduce((t, p) => t + projOf(proj, p)!, 0); return pr > 0 ? `${Math.round((xs.reduce((t, p) => t + actualOf(s, p), 0) / pr) * 100)}%` : '—'; };
  const tiles: [string, string | number, string | number][] = [
    ['Projection met', met(A), met(B)],
    ['10+ points', A.starters.filter((p) => actualOf(A, p) >= 10).length, B.starters.filter((p) => actualOf(B, p) >= 10).length],
    ['Under 5 points', A.starters.filter((p) => actualOf(A, p) < 5).length, B.starters.filter((p) => actualOf(B, p) < 5).length],
  ];
  const swings = (s: MSide) => { const xs = withP(s).map((p) => [p, delta(s, p)!] as const).sort((a, b) => b[1] - a[1]); return xs.length ? [xs[0], xs[xs.length - 1]].filter((x, i, arr) => i === 0 || x[0] !== arr[0][0]) : []; };
  // where the gap opened, told for both teams: what beat or missed the projections, and by how much
  const totA = A.starters.reduce((t, p) => t + actualOf(A, p), 0), totB = B.starters.reduce((t, p) => t + actualOf(B, p), 0);
  const gapLine = (s: MSide, d: Record<string, number | null>) => {
    const xs = rows.map((g) => [g, d[g] ?? 0] as const).filter(([, v]) => Math.abs(v) >= 0.05), net = xs.reduce((t, [, v]) => t + v, 0); if (!xs.length) return null;
    const names = (l: (readonly [string, number])[]) => l.map(([g]) => g).join(' and '), sum = (l: (readonly [string, number])[]) => margin(Math.abs(l.reduce((t, [, v]) => t + v, 0)));
    const up = xs.filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]), dn = xs.filter(([, v]) => v < 0).sort((x, y) => x[1] - y[1]), W = teamPeopleLabel(s.t.people), H = cap(his(s.t.people));
    const top = (l: typeof up) => l.filter(([, v], i) => i === 0 || (i === 1 && Math.abs(v) >= Math.abs(l[0][1]) * 0.35)).slice(0, 2);
    if (net >= 0) return `${W} beat ${his(s.t.people)} projection by ${margin(net)}${up.length ? `, mostly at ${names(top(up))} (+${sum(top(up))})` : ''}.${dn.length && Math.abs(dn[0][1]) >= 3 ? ` ${H} ${dn[0][0]} spot${dn[0][0] === 'K' || dn[0][0] === 'DEF' ? '' : 's'} gave back ${margin(-dn[0][1])}.` : ''}`;
    return `${W} came in ${margin(-net)} under ${his(s.t.people)} projection, mostly at ${names(top(dn))} (−${sum(top(dn))}).${up.length && up[0][1] >= 3 ? ` ${H} ${up[0][0]} spot${up[0][0] === 'K' || up[0][0] === 'DEF' ? '' : 's'} made up ${margin(up[0][1])}.` : ''}`;
  };
  const gaps = (totA >= totB ? [[A, da], [B, db]] as const : [[B, db], [A, da]] as const).map(([s, d]) => gapLine(s, d)).filter((x): x is string => !!x);
  return (
    <>
      <section className="card pad">
        <div className="ms-head"><h3>Points above or below projection</h3><span className="dv-key"><i className="up" />Above <i className="dn" />Below</span></div>
        <div className="ps-key"><span className="sa">{teamPeopleLabel(A.t.people)}</span><span className="sb">{teamPeopleLabel(B.t.people)}</span></div>
        {rows.map((g) => (
          <div key={g} className="ps-row dv">
            <span className={`ps-v ${(da[g] ?? 0) >= 0 ? 'g' : 'r2'}`}>{fmtD(da[g])}</span>{bar(da[g])}<b className={`pos ${g}`}>{g}</b>{bar(db[g])}<span className={`ps-v r ${(db[g] ?? 0) >= 0 ? 'g' : 'r2'}`}>{fmtD(db[g])}</span>
          </div>
        ))}
        <div className="small muted" style={{ marginTop: 6 }}>Starter points minus projection, by position. Projections: RotoWire via Sleeper, scored with GLDL settings.</div>
      </section>
      <section>
        <div className="sechead"><h2>Starter performance</h2></div>
        <div className="depth">{tiles.map(([t, a, b]) => <div key={t} className="card pad depth-t"><div className="depth-h">{t}</div><div className="depth-v"><b className="ta">{a}</b><i /><b className="tb2">{b}</b></div></div>)}</div>
      </section>
      <section>
        <div className="sechead"><h2>Biggest swings</h2><span className="eyebrow">Against projection</span></div>
        <div className="grid g2e">
          {[A, B].map((s) => (
            <div key={s.t.key} className="card pad">
              <div className={`side-h ${s === A ? 'sa' : 'sb'}`}>{teamPeopleLabel(s.t.people)}</div>
              {swings(s).map(([p, d]) => <div key={p} className="ev"><span><PLink pid={p} players={players} /></span><b className={d >= 0 ? 'g' : 'r2'}>{signed(d)}</b></div>)}
            </div>
          ))}
        </div>
      </section>
      {gaps.length > 0 && <section className="card pad call"><h3>Where the gap opened</h3>{gaps.map((g) => <p key={g}>{g}</p>)}</section>}
    </>
  );
}

// ---- Decisions: lineup choices against the best possible lineup ----

export interface Swap { slot: string; out: string; in: string; outPts: number; inPts: number; gain: number }

/** Bench players who outscored a starter they could have replaced, one per starting spot, each bench player used once. */
export function missedSwaps(s: MSide, slots: string[], players: Record<string, SPlayer> | undefined): Swap[] {
  const starters = s.m.starters ?? [];
  const bench = (s.m.players ?? []).filter((p) => !starters.includes(p));
  const cands: Swap[] = [];
  starters.forEach((out, i) => {
    if (!out || out === '0') return;
    const slot = slots[i]; const elig = SLOT_ELIGIBLE[slot] ?? [slot];
    for (const b of bench) if (playerPositions(players, b).some((x) => elig.includes(x))) { const g = actualOf(s, b) - actualOf(s, out); if (g > 0) cands.push({ slot, out, in: b, outPts: actualOf(s, out), inPts: actualOf(s, b), gain: g }); }
  });
  const usedIn = new Set<string>(), usedOut = new Set<string>(); const out: Swap[] = [];
  for (const c of cands.sort((a, b) => b.gain - a.gain)) if (!usedIn.has(c.in) && !usedOut.has(c.out)) { usedIn.add(c.in); usedOut.add(c.out); out.push(c); }
  return out;
}

export function lineupScore(s: MSide, allSlots: string[], players: Record<string, SPlayer> | undefined) {
  const actual = s.starters.reduce((t, p) => t + actualOf(s, p), 0);
  const opt = optimalLineup((s.m.players ?? []).map((id) => ({ id, positions: playerPositions(players, id), points: actualOf(s, id) })), allSlots);
  const optIds = new Set(opt.lineup.map((l) => l.id).filter(Boolean));
  const slotsN = allSlots.filter((x) => !['BN', 'IR', 'TAXI'].includes(x)).length;
  return { actual, optimal: Math.max(opt.total, actual), left: Math.max(0, opt.total - actual), inOpt: s.starters.filter((p) => optIds.has(p)).length, slotsN };
}

const SLOT_SHORT: Record<string, string> = { SUPER_FLEX: 'SF', FLEX: 'FLEX', REC_FLEX: 'WT', WRRB_FLEX: 'WR/RB' };

const TAG: Record<Call, string> = { hindsight: 'cl-h', questionable: 'cl-q', mistake: 'cl-m' };
/** Hindsight, Questionable or Mistake, with what it means on hover or tap. */
export const CallTag = ({ call }: { call: Call }) => <span className={`cl-tag ${TAG[call]}`} title={CALL_HOW[call]}>{CALL_LABEL[call]}</span>;

export function Decisions({ A, B, players, slots, allSlots, upcoming, done, proj, hist, week, season, effs, decides = true }: { A: MSide; B: MSide; players?: Record<string, SPlayer>; slots: string[]; allSlots: string[]; upcoming: boolean; done: boolean; proj?: LineIndex; hist?: NflFile | null; week: number; season: string; /** lineup efficiency over the whole season */ effs?: Map<number, SeasonEff>; /** false for one week of a two-week playoff game */ decides?: boolean }) {
  if (!A.starters.length && !B.starters.length) return <div className="card empty">Sleeper didn’t send lineups for this week, so lineup decisions can’t be checked.</div>;
  if (upcoming) return <div className="card empty">Lineup decisions can be judged once games are played.</div>;
  if (!players || !A.m.players_points) return <div className="card empty">Player points aren’t loaded yet.</div>;
  const known = !!proj?.size;
  const sc = [A, B].map((s) => {
    const swaps = missedSwaps(s, slots, players).map((w) => ({ ...w, ...judge({ startProj: known ? projOf(proj, w.out) ?? null : null, benchProj: known ? projOf(proj, w.in) ?? null : null, startSt: hist && done ? statusOn(hist, w.out, week) : undefined, pos: playerPositions(players, w.out)[0] }) }));
    const fair = known ? projectedLineup({ players: s.m.players ?? [], starters: s.starters, slots: allSlots, positions: (p) => playerPositions(players, p), proj: (p) => projOf(proj, p) ?? null, pts: (p) => actualOf(s, p) }) : null;
    return { s, ...lineupScore(s, allSlots, players), swaps, fair };
  });
  const [a, b] = sc;
  const winner = a.actual >= b.actual ? a : b, loser = winner === a ? b : a;
  // could the losing side's swaps (biggest first) have flipped it?
  let flip: { n: number; score: number } | null = null;
  if (winner.actual !== loser.actual) { let t = loser.actual; for (const [i, w] of loser.swaps.entries()) { t += w.gain; if (t > winner.actual) { flip = { n: i + 1, score: t }; break; } } }
  const bothDiff = a.optimal - b.optimal;
  const N = (s: MSide) => teamPeopleLabel(s.t.people);
  return (
    <>
      <div className="grid g2e">
        {sc.map((x) => { const pct = x.optimal > 0 ? (x.actual / x.optimal) * 100 : 0; return (
          <section key={x.s.t.key} className="card pad eff">
            <div className={`side-h ${x.s === A ? 'sa' : 'sb'}`}>{N(x.s)}</div>
            <div className="eff-pct">{Math.round(pct)}%<small>{done ? 'lineup efficiency' : 'lineup efficiency so far'}</small></div>
            <div className="eff-bar"><i className={x.s === A ? 'sa' : 'sb'} style={{ width: `${pct}%` }} /></div>
            {effs?.get(x.s.t.rosterId) && (() => { const e = effs.get(x.s.t.rosterId)!; return <Link className="eff-season" to={`/team/${season}/${x.s.t.rosterId}?tab=lineups`}>{season} season: <b>{Math.round(e.pct * 100)}%</b>, {ordinal(e.rank)} of {e.of} ›</Link>; })()}
            <div className="ev"><span>Best possible score</span><b>{whole(x.optimal)}</b></div>
            {x.fair && done && <div className="ev" title="What the lineup the projections pointed to would really have scored"><span>Best by the projections</span><b>{whole(x.fair.actual)}</b></div>}
            <div className="ev"><span>Points left on bench</span><b>{margin(x.left)}</b></div>
            <div className="ev"><span>Starters in the best lineup</span><b>{x.inOpt}/{x.slotsN}</b></div>
          </section>
        ); })}
      </div>
      <section>
        <div className="sechead"><h2>Missed opportunities</h2>{!done && <span className="eyebrow">So far</span>}</div>
        {a.swaps.length || b.swaps.length ? <div className="card mo">
          {sc.map((x) => x.swaps.length ? (
            <div key={x.s.t.key} className={x.s === A ? 'sa' : 'sb'}>
              <div className={`side-h ${x.s === A ? 'sa' : 'sb'}`}>{N(x.s)}</div>
              {x.swaps.map((w) => <div key={w.out} className="mo-r">
                <span className={`pos ${w.slot}`}>{SLOT_SHORT[w.slot] ?? w.slot}</span>
                <span className="mo-w"><span><PLink pid={w.in} players={players} /> <small>{whole(w.inPts)}</small> over <PLink pid={w.out} players={players} /> <small>{whole(w.outPts)}</small></span>{known && <span className="cl-why"><CallTag call={w.call} /> {w.why}</span>}</span>
                <b className="g">+{margin(w.gain)}</b>
              </div>)}
            </div>
          ) : null)}
        </div> : <div className="card empty">Both teams started their best possible lineups.</div>}
        <div className="small muted" style={{ marginTop: 6 }}>Each line is one bench player who outscored a starter he could have replaced, counted once.{known ? ' Hindsight: nothing before kickoff pointed to it. Questionable: the bench player was projected higher. Mistake: a clearly better option was there.' : ''}</div>
      </section>
      {decides && winner.actual !== loser.actual && <section className="card pad call">
        <h3>Could {flip && flip.n <= 3 ? (flip.n === 1 ? 'one swap' : `${flip.n === 2 ? 'two' : 'three'} swaps`) : 'better choices'} flip it?</h3>
        {flip && flip.n <= 3 ? <>
          <p>{loser.swaps.slice(0, flip.n).map((w) => playerName(players, w.in)).join(' and ')} would have put {N(loser.s)} ahead by {margin(flip.score - winner.actual)}.{known ? ` ${loser.swaps.slice(0, flip.n).every((w) => w.call === 'hindsight') ? `Nobody could fault ${N(loser.s)} for it: before kickoff nothing pointed that way.` : loser.swaps.slice(0, flip.n).some((w) => w.call === 'mistake') ? 'At least one of those was a clear mistake at the time.' : 'The projections had leaned that way, too.'}` : ''}</p>
          <div className="flip-row"><span className={winner.s === A ? 'sa' : 'sb'}>{N(winner.s)} <b>{whole(winner.actual)}</b></span><span className="mono">vs</span><span className={loser.s === A ? 'sa' : 'sb'}>{N(loser.s)} <b>{whole(flip.score)}</b></span></div>
        </> : <p>No. Even {N(loser.s)}’s best possible lineup ({whole(loser.optimal)}) {loser.optimal > winner.actual ? 'would have needed more than three swaps to win.' : `comes up ${margin(winner.actual - loser.optimal)} short.`}</p>}
        <p className="small muted" style={{ marginBottom: 0 }}>With both lineups at their best: {bothDiff === 0 ? 'a tie' : `${N(bothDiff > 0 ? A : B)} by ${margin(Math.abs(bothDiff))}`} ({whole(a.optimal)} to {whole(b.optimal)}).</p>
      </section>}
    </>
  );
}


/** A margin with a colour mark for the side that's ahead; the name shows on wider screens. */
function Edge({ s, A, by }: { s: MSide; A: MSide; by: number }) {
  return <span className="edge"><i className={s === A ? 'sa' : 'sb'} /><span className="edge-nm">{teamPeopleLabel(s.t.people)} </span>+{margin(by)}</span>;
}

// ---- Momentum: starter points grouped by the day each NFL game was played ----

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG: Record<string, string> = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };

export interface DayStep { date: string; day: string; a: number | null; b: number | null; started: boolean }

/** Running totals after each NFL game day. A player's team for the week comes from his stat line when there is one. */
export function dayTotals(A: MSide, B: MSide, games: SGame[], week: number, teamOf: (pid: string) => string | undefined): { steps: DayStep[]; unplaced: number } {
  const wk = games.filter((g) => g.week === week && g.date);
  const dateOf = new Map<string, string>(); const status = new Map<string, string>();
  for (const g of wk) for (const t of [g.home, g.away]) { dateOf.set(t, g.date); status.set(g.date, status.get(g.date) === 'pre_game' || !status.has(g.date) ? g.status : status.get(g.date)!); }
  const dates = [...new Set(wk.map((g) => g.date))].sort();
  const started = (d: string) => wk.some((g) => g.date === d && g.status !== 'pre_game');
  let unplaced = 0;
  const per = (s: MSide) => { const m = new Map<string, number>(); for (const p of s.starters) { const t = teamOf(p); const d = t ? dateOf.get(t) : undefined; const v = actualOf(s, p); if (!d) { if (v) unplaced++; continue; } m.set(d, (m.get(d) ?? 0) + v); } return m; };
  const pa = per(A), pb = per(B);
  let ta = 0, tb = 0;
  const steps = dates.map((d) => { const st = started(d); if (st) { ta += pa.get(d) ?? 0; tb += pb.get(d) ?? 0; } return { date: d, day: DAY[new Date(`${d}T12:00:00`).getDay()], a: st ? ta : null, b: st ? tb : null, started: st }; });
  return { steps, unplaced };
}

function DayChart({ steps, A, B }: { steps: DayStep[]; A: MSide; B: MSide }) {
  return <Bars label={`Running score by game day: ${teamPeopleLabel(A.t.people)} and ${teamPeopleLabel(B.t.people)}`} labels={steps.map((s) => s.day)} series={[{ name: teamPeopleLabel(A.t.people), color: '#007eae', values: steps.map((s) => s.a) }, { name: teamPeopleLabel(B.t.people), color: '#ffbc43', values: steps.map((s) => s.b) }]} fmt={(v) => whole(v)} showValues height={170} />;
}

export function Momentum({ A, B, players, idx, games, week, upcoming, loading }: { A: MSide; B: MSide; players?: Record<string, SPlayer>; idx?: LineIndex; games?: SGame[] | null; week: number; upcoming: boolean; loading: boolean }) {
  if (!A.starters.length && !B.starters.length) return <div className="card empty">Sleeper didn’t send lineups for this week, so there’s no game-by-game story.</div>;
  if (upcoming) return <div className="card empty">Momentum fills in once games start.</div>;
  if (!games) return <div className="card empty">{loading ? 'Loading the NFL schedule…' : 'The NFL schedule for this week didn’t load, so points can’t be placed by day.'}</div>;
  const teamOf = (pid: string) => idx?.get(pid)?.line.team ?? (/^[A-Z]{2,3}$/.test(pid) ? pid : players?.[pid]?.team ?? undefined);
  const { steps, unplaced } = dayTotals(A, B, games, week, teamOf);
  if (!steps.length) return <div className="card empty">No NFL games found for this week.</div>;
  const N = (s: MSide) => teamPeopleLabel(s.t.people);
  const lead = (st: DayStep) => (st.a == null || st.b == null ? '—' : st.a === st.b ? 'Tied' : <Edge s={st.a > st.b ? A : B} A={A} by={Math.abs(st.a - st.b)} />);
  // the swing: the day that moved the margin most toward the team that ended up ahead
  const played = steps.filter((s) => s.started);
  let swing: string | null = null;
  if (played.length > 1) {
    const diffs = played.map((s, i) => { const prev = i ? played[i - 1] : { a: 0, b: 0 }; return { s, d: (s.a! - prev.a!) - (s.b! - prev.b!), ga: s.a! - prev.a!, gb: s.b! - prev.b! }; });
    const last = played[played.length - 1]; const ahead = last.a! >= last.b! ? 1 : -1;
    const big = [...diffs].sort((x, y) => y.d * ahead - x.d * ahead)[0];
    const before = played.indexOf(big.s) ? played[played.indexOf(big.s) - 1] : { a: 0, b: 0 };
    const wasBehind = (before.a! - before.b!) * ahead < 0;
    if (big.d * ahead > 0) swing = `${N(ahead > 0 ? A : B)} outscored ${N(ahead > 0 ? B : A)} ${scorePair(ahead > 0 ? big.ga : big.gb, ahead > 0 ? big.gb : big.ga)} on ${DAY_LONG[big.s.day]}${wasBehind ? `, turning a ${margin(Math.abs(before.a! - before.b!))}-point deficit into a ${margin(Math.abs(big.s.a! - big.s.b!))}-point lead` : ''}.`;
  }
  return (
    <>
      <section className="card pad">
        <div className="ms-head"><h3>Running score by game day</h3><span className="ps-key" style={{ gap: 14, margin: 0 }}><span className="sa">{N(A)}</span><span className="sb">{N(B)}</span></span></div>
        <DayChart steps={steps} A={A} B={B} />
        <div className="small muted">Starter points added up by the day each player’s NFL game was played. Sleeper gives game dates but not kickoff times, so Sunday is one step.{unplaced ? ` ${unplaced} starter${unplaced > 1 ? 's' : ''} with points couldn’t be matched to a game and aren’t on the chart.` : ''}</div>
      </section>
      <section>
        <div className="sechead"><h2>Score checkpoints</h2></div>
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="tbl missed"><thead><tr><th>After</th><th className="num">{N(A)}</th><th className="num">{N(B)}</th><th className="num">Leader</th></tr></thead>
            <tbody>{steps.map((s) => <tr key={s.date}><td><b>{DAY_LONG[s.day]}</b></td><td className="num">{s.a == null ? '—' : whole(s.a)}</td><td className="num">{s.b == null ? '—' : whole(s.b)}</td><td className="num"><b>{lead(s)}</b></td></tr>)}</tbody>
          </table>
        </div>
      </section>
      {swing && <section className="card pad call"><h3>The swing</h3><p>{swing}</p></section>}
    </>
  );
}

// ---- History: every earlier meeting between these two ----

export function SeriesHistory({ A, B, games, season, week, loading }: { A: MSide; B: MSide; games?: Game[]; season: string; week: number; loading: boolean }) {
  if (!games) return <div className="card empty">{loading ? 'Loading league history…' : 'League history didn’t load.'}</div>;
  const pa = A.t.people[0], pb = B.t.people[0];
  const meet = games.filter((g) => g.final && ((g.a.people.includes(pa) && g.b.people.includes(pb)) || (g.b.people.includes(pa) && g.a.people.includes(pb))))
    .filter((g) => g.season < season || (g.season === season && g.weeks[0] < week))
    .sort((x, y) => x.season.localeCompare(y.season) || x.weeks[0] - y.weeks[0]);
  const N = (s: MSide) => teamPeopleLabel(s.t.people);
  if (!meet.length) return <div className="card empty">This is the first time {N(A)} and {N(B)} have met.</div>;
  const rows = meet.map((g) => { const a = g.a.people.includes(pa) ? g.a : g.b, b = a === g.a ? g.b : g.a; return { g, a: a.points, b: b.points, w: a.points > b.points ? 'a' : a.points < b.points ? 'b' : 't' }; });
  const rec = (xs: typeof rows) => [xs.filter((r) => r.w === 'a').length, xs.filter((r) => r.w === 'b').length, xs.filter((r) => r.w === 't').length];
  const all = rec(rows), reg = rec(rows.filter((r) => r.g.type === 'regular')), post = rows.filter((r) => r.g.type !== 'regular');
  const pr = rec(post);
  const avgA = rows.reduce((t, r) => t + r.a, 0) / rows.length, avgB = rows.reduce((t, r) => t + r.b, 0) / rows.length;
  const fmtR = (x: number[], flip = false) => (flip ? `${x[1]}–${x[0]}` : `${x[0]}–${x[1]}`) + (x[2] ? `–${x[2]}` : '');
  // storyline: current streak and the last playoff meeting
  const last = rows[rows.length - 1];
  let streak = 0; for (let i = rows.length - 1; i >= 0 && rows[i].w === last.w && last.w !== 't'; i--) streak++;
  const lastPost = post[post.length - 1];
  const story: string[] = [];
  if (lastPost) { const w = lastPost.w === 'a' ? A : lastPost.w === 'b' ? B : null; story.push(w ? `${N(w)} won their ${lastPost.g.season} ${lastPost.g.type === 'playoff' ? 'playoff' : 'consolation'} meeting (${roundLabel(lastPost.g)}) by ${margin(Math.abs(lastPost.a - lastPost.b))}.` : `Their ${lastPost.g.season} playoff meeting ended in a tie.`); }
  if (streak >= 2) story.push(`${N(last.w === 'a' ? A : B)} ${verb((last.w === 'a' ? A : B).t.people, 'has', 'have')} won the last ${streak} meetings.`);
  else if (last.w !== 't') story.push(`${N(last.w === 'a' ? A : B)} won the last meeting, ${last.g.season} Week ${last.g.weeks.join('–')}, by ${margin(Math.abs(last.a - last.b))}.`);
  const title = lastPost ? 'A playoff history' : streak >= 2 ? 'On a run' : 'Last time';
  const wk = (g: Game) => (g.type !== 'regular' ? roundLabel(g) : `Week ${g.weeks.join('–')}`);
  return (
    <div className="hh-colors" style={{ '--ha': teamColor(A.t.people), '--hb': teamColor(B.t.people) } as CSSProperties}>
      <section className="card pad h2h-top">
        <div className="h2h-score">
          <span className="who"><TeamBadge people={A.t.people} size="sm" />{N(A)}</span>
          <b className="ta">{all[0]}</b><span className="dash">–</span><b className="tb2">{all[1]}</b>
          <span className="who r">{N(B)}<TeamBadge people={B.t.people} size="sm" /></span>
        </div>
        <div className="muted small" style={{ textAlign: 'center' }}>{rows.length} earlier meeting{rows.length > 1 ? 's' : ''}{all[2] ? `, ${all[2]} tied` : ''} · before {season} Week {week}</div>
        <div className="h2h-strip" aria-label="Results, oldest first">{rows.map((r) => <i key={r.g.id} className={r.w === 'a' ? 'sa' : r.w === 'b' ? 'sb' : 'tie'} title={`${r.g.season} ${wk(r.g)}: ${scorePair(r.a, r.b)}`} />)}</div>
        <div className="h2h-rows">
          <div><b className="ta">{whole(avgA)}</b><span>Average points</span><b className="tb2">{whole(avgB)}</b></div>
          <div><b className="ta">{fmtR(reg)}</b><span>Regular season</span><b className="tb2">{fmtR(reg, true)}</b></div>
          <div><b className="ta">{post.length ? fmtR(pr) : '—'}</b><span>Playoffs & consolation</span><b className="tb2">{post.length ? fmtR(pr, true) : '—'}</b></div>
        </div>
      </section>
      <section>
        <div className="sechead"><h2>Last {Math.min(5, rows.length) === 1 ? 'meeting' : `${Math.min(5, rows.length)} meetings`}</h2><Link to={h2hLink(A.t.people, B.t.people)} className="eyebrow">View all ›</Link></div>
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="tbl missed h2h-last"><thead><tr><th>When</th><th className="num">{shortLabel(N(A))}</th><th className="num">{shortLabel(N(B))}</th><th className="num">Margin</th></tr></thead>
            <tbody>{rows.slice(-5).reverse().map((r) => <tr key={r.g.id}><td><Link to={gameHref(r.g)}>{r.g.season} · {wk(r.g)}</Link></td><td className={`num ${r.w === 'a' ? 'win' : ''}`}>{vs2(r.a, r.b)}</td><td className={`num ${r.w === 'b' ? 'win' : ''}`}>{vs2(r.b, r.a)}</td><td className="num"><b>{r.w === 't' ? 'Tie' : <Edge s={r.w === 'a' ? A : B} A={A} by={Math.abs(r.a - r.b)} />}</b></td></tr>)}</tbody>
          </table>
        </div>
      </section>
      {story.length > 0 && <section className="card pad call"><h3>{title}</h3>{story.map((t) => <p key={t}>{t}</p>)}</section>}
    </div>
  );
}


// ---- What if: the same week with different lineup calls ----

type Pair = { out: string; in: string };

/** Every legal starter-for-bench swap for one side, with what it would change. */
export function swapOptions(s: MSide, slots: string[], players: Record<string, SPlayer> | undefined): Swap[] {
  const starters = s.m.starters ?? []; const bench = (s.m.players ?? []).filter((p) => !starters.includes(p));
  const out: Swap[] = [];
  starters.forEach((st, i) => { if (!st || st === '0') return; const slot = slots[i]; const elig = SLOT_ELIGIBLE[slot] ?? [slot];
    for (const b of bench) if (playerPositions(players, b).some((x) => elig.includes(x))) out.push({ slot, out: st, in: b, outPts: actualOf(s, st), inPts: actualOf(s, b), gain: actualOf(s, b) - actualOf(s, st) }); });
  return out.sort((a, b) => b.gain - a.gain);
}

type Scen = 'swap' | 'proj' | 'optimal' | 'loser' | 'td' | 'custom';
/** What a touchdown is worth that season: running or catching one, throwing one, and the 50+ yard bonus (0 when there wasn't one). */
export interface TdPts { rush: number; pass: number; bonus: number }
/** How many more touchdowns the losing side needed to win. */
export const tdsToFlip = (gap: number, per: number) => (per > 0 ? Math.floor(gap / per + 1e-9) + 1 : Infinity);

export function WhatIf({ A, B, players, proj, slots, allSlots, upcoming, done, td }: { A: MSide; B: MSide; players?: Record<string, SPlayer>; proj?: LineIndex; slots: string[]; allSlots: string[]; upcoming: boolean; done: boolean; td: TdPts }) {
  const [scen, setScen] = useState<Scen>('swap');
  const [custom, setCustom] = useState<Record<string, Pair[]>>({});
  const [n, setN] = useState(1); const [kind, setKind] = useState<'rush' | 'pass'>('rush'); const [long, setLong] = useState(false);
  if (!A.starters.length && !B.starters.length) return <div className="card empty">Sleeper didn’t send lineups for this week, so there’s nothing to replay.</div>;
  if (upcoming) return <div className="card empty">What if opens once games are played.</div>;
  if (!players || !A.m.players_points) return <div className="card empty">Player points aren’t loaded yet.</div>;
  const N = (s: MSide) => teamPeopleLabel(s.t.people), S = (s: MSide) => shortPeople(s.t.people);
  const projOk = !!proj?.size && showProj();
  const sc = [A, B].map((s) => ({ s, ...lineupScore(s, allSlots, players), best: missedSwaps(s, slots, players)[0], opts: swapOptions(s, slots, players) }));
  const [a, b] = sc;
  const projTotal = (s: MSide) => { const xs = s.starters.map((p) => projOf(proj, p)); return xs.every((v) => v != null) ? xs.reduce((t, v) => t + v!, 0) : null; };
  const customGain = (x: (typeof sc)[number]) => (custom[x.s.t.key] ?? []).reduce((t, pr) => t + (x.opts.find((o) => o.out === pr.out && o.in === pr.in)?.gain ?? 0), 0);
  const loser = a.actual < b.actual ? a : b.actual < a.actual ? b : null, winner = loser === a ? b : a;
  const per = (kind === 'pass' ? td.pass : td.rush) + (long ? td.bonus : 0), gap = loser ? winner.actual - loser.actual : 0, need = tdsToFlip(gap, per);
  const bump = (g: number) => ({ a: loser === a ? a.actual + g : a.actual, b: loser === b ? b.actual + g : b.actual });
  const tdName = `${n === 1 ? 'one more' : `${n} more`} ${kind === 'pass' ? 'passing ' : ''}TD${n > 1 ? 's' : ''}${long ? ' of 50+ yards' : ''}`;
  type Row = { key: Scen | 'actual'; label: string; a: number | null; b: number | null };
  const rows: Row[] = [
    { key: 'actual', label: done ? 'Actual' : 'Actual so far', a: a.actual, b: b.actual },
    { key: 'swap', label: 'One best swap each', a: a.actual + (a.best?.gain ?? 0), b: b.actual + (b.best?.gain ?? 0) },
    ...(projOk ? [{ key: 'proj' as const, label: 'Everyone hits projection', a: projTotal(A), b: projTotal(B) }] : []),
    { key: 'optimal', label: 'Both optimize', a: a.optimal, b: b.optimal },
    ...(loser ? [{ key: 'loser' as const, label: `${S(loser.s)} ${verb(loser.s.t.people, 'optimizes', 'optimize')}`, a: loser === a ? a.optimal : a.actual, b: loser === b ? b.optimal : b.actual }, { key: 'td' as const, label: `${S(loser.s)} ${verb(loser.s.t.people, 'scores', 'score')} ${tdName}`, ...bump(n * per) }] : []),
    ...(Object.values(custom).some((v) => v.length) ? [{ key: 'custom' as const, label: 'Your swaps', a: a.actual + customGain(a), b: b.actual + customGain(b) }] : []),
  ];
  const cur = scen === 'custom' ? { a: a.actual + customGain(a), b: b.actual + customGain(b) } : rows.find((r) => r.key === scen) ?? rows[1];
  const notes = (x: (typeof sc)[number]) => {
    if (scen === 'swap') return x.best ? <>{playerName(players, x.best.out)} → {playerName(players, x.best.in)} <b className="g">+{margin(x.best.gain)}</b></> : 'Already started the best options';
    if (scen === 'optimal' || (scen === 'loser' && x === loser)) return x.left > 0 ? <>Best lineup, <b className="g">+{margin(x.left)}</b></> : 'Already the best lineup';
    if (scen === 'td' && x === loser) return <>{cap(tdName)}, <b className="g">+{margin(n * per)}</b></>;
    if (scen === 'loser' || scen === 'td') return 'No change';
    if (scen === 'proj') { const t = projTotal(x.s); return t == null ? 'Some starters have no projection' : <>Projected {whole(t)}</>; }
    const g = customGain(x); return (custom[x.s.t.key] ?? []).length ? <>{plural((custom[x.s.t.key] ?? []).length, 'swap')} <b className={g >= 0 ? 'g' : 'r2'}>{signed(g)}</b></> : 'No swaps yet';
  };
  const ca = cur.a, cb = cur.b;
  const gapNow = a.actual - b.actual, gapNew = ca != null && cb != null ? Math.round((ca - cb) * 100) / 100 : null;
  const result = gapNew == null ? null : gapNew === 0 ? 'It would be a tie' : `${N(gapNew > 0 ? A : B)} ${Math.sign(gapNew) === Math.sign(gapNow) ? (done ? 'still wins' : 'still leads') : (done ? 'would win' : 'would lead')} by ${margin(Math.abs(gapNew))}`;
  const shift = gapNew == null || gapNow === 0 || Math.sign(gapNew) !== Math.sign(gapNow) ? null : Math.abs(gapNew) - Math.abs(gapNow);
  const L = loser ? S(loser.s) : '';
  const scens: [Scen, string, boolean][] = [['swap', 'One best swap each', true], ['optimal', 'Both optimize', true], ['loser', `${L} ${loser ? verb(loser.s.t.people, 'optimizes', 'optimize') : ''}`, !!loser], ['td', `${L} ${loser ? verb(loser.s.t.people, 'scores', 'score') : ''} one more TD`, !!loser], ['proj', 'Everyone hits projection', projOk], ['custom', 'Pick your own swaps', true]];
  const says: Record<Scen, string> = { swap: 'The one best bench swap for each team', optimal: 'Both teams start their best possible lineup', loser: 'Only the losing side starts its best possible lineup', td: 'Only the losing side gets the extra touchdown', proj: 'Every starter scores exactly his projection', custom: 'Swaps you pick below' };
  const addSwap = (key: string, v: string) => { if (!v) return; const [out, inn] = v.split('|'); setCustom((c) => ({ ...c, [key]: [...(c[key] ?? []), { out, in: inn }] })); setScen('custom'); };
  return (
    <>
      <section>
        {(scen === 'custom' && Object.values(custom).some((v) => v.length)) && <div className="chips" style={{ justifyContent: 'flex-end' }}><button className="chip" onClick={() => setCustom({})}>Reset swaps</button></div>}
        <div className="scen">{scens.filter(([, , ok]) => ok).map(([k, l]) => <button key={k} className={scen === k ? 'on' : ''} aria-pressed={scen === k} onClick={() => setScen(k)}>{l}</button>)}</div>
      </section>
      <section className="card pad sim">
        <div className="sim-h"><h3>Simulated score</h3><span className="muted small">{says[scen]}</span></div>
        <div className="sim-grid">
          {[[A, ca, sc[0]], [B, cb, sc[1]]].map(([s, v, x], i) => (
            <div key={i} className={`sim-side ${i ? 'r' : ''}`}>
              <div className={`side-h ${i ? 'sb' : 'sa'}`}>{N(s as MSide)}</div>
              <div className="sim-v">{v == null ? '—' : vs2(v as number, (i ? ca : cb) ?? 0)}</div>
              <div className="small">{notes(x as (typeof sc)[number])}</div>
            </div>
          ))}
        </div>
        {result && <div className="sim-res">{result}</div>}
        {shift != null && shift !== 0 && <div className="small muted" style={{ textAlign: 'center' }}>The gap {shift < 0 ? 'shrinks' : 'grows'} by {margin(Math.abs(shift))} points.</div>}
        {scen === 'td' && loser && <div className="td-ctl">
          <div className="seg" role="group" aria-label="Kind of touchdown"><button className={kind === 'rush' ? 'on' : ''} aria-pressed={kind === 'rush'} onClick={() => setKind('rush')}>Run or catch +{td.rush}</button><button className={kind === 'pass' ? 'on' : ''} aria-pressed={kind === 'pass'} onClick={() => setKind('pass')}>Pass +{td.pass}</button></div>
          {td.bonus > 0 && <label className="td-long"><input type="checkbox" checked={long} onChange={(e) => setLong(e.target.checked)} /> 50+ yards, +{td.bonus} bonus</label>}
          <div className="seg td-n" role="group" aria-label="How many touchdowns"><button onClick={() => setN(Math.max(1, n - 1))} disabled={n <= 1} aria-label="One fewer">−</button><span aria-live="polite">{n}</span><button onClick={() => setN(Math.min(12, n + 1))} disabled={n >= 12} aria-label="One more">+</button></div>
          <p>{need === 1 ? `One would have been enough: ${N(loser.s)} lost by ${margin(gap)}.` : `${N(loser.s)} needed ${need} of these to win, ${margin(gap)} points back.`}{need !== n && need <= 12 && <> <button className="linkish" onClick={() => setN(need)}>Show {need}</button></>}</p>
          <p className="small muted">Counts only the touchdown itself, not the yards or the catch that come with it.</p>
        </div>}
        {scen === 'custom' && <div className="grid g2e" style={{ marginTop: 12 }}>
          {sc.map((x) => { const used = custom[x.s.t.key] ?? []; const free = x.opts.filter((o) => !used.some((u) => u.out === o.out || u.in === o.in)); return (
            <div key={x.s.t.key}>
              <div className="eyebrow" style={{ marginBottom: 4 }}>{N(x.s)}</div>
              {used.map((u) => { const o = x.opts.find((y) => y.out === u.out && y.in === u.in)!; return <div key={u.out} className="ev"><span>{playerName(players, u.in)} for {playerName(players, u.out)}</span><span><b className={o.gain >= 0 ? 'g' : 'r2'}>{signed(o.gain)}</b> <button className="chip" onClick={() => setCustom((c) => ({ ...c, [x.s.t.key]: used.filter((y) => y !== u) }))} aria-label="Remove swap">✕</button></span></div>; })}
              {free.length ? <select className="input" value="" onChange={(e) => addSwap(x.s.t.key, e.target.value)} aria-label={`Add a swap for ${N(x.s)}`}>
                <option value="">Add a swap…</option>
                {free.map((o) => <option key={o.out + o.in} value={`${o.out}|${o.in}`}>{playerName(players, o.in)} for {playerName(players, o.out)} ({signed(o.gain)})</option>)}
              </select> : <div className="muted small">No more bench swaps possible.</div>}
            </div>
          ); })}
        </div>}
      </section>
      <section>
        <div className="sechead"><h2>Compare outcomes</h2></div>
        <div className="card tbl-wrap">
          <table className="tbl wi-tbl"><thead><tr><th>Scenario</th><th className="num">{S(A)}</th><th className="num">{S(B)}</th><th className="num">Winner</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.key} className={r.key === scen ? 'hl' : ''}><td>{r.label}</td><td className="num">{r.a == null ? '—' : vs2(r.a, r.b ?? 0)}</td><td className="num">{r.b == null ? '—' : vs2(r.b, r.a ?? 0)}</td><td className="num"><b>{r.a == null || r.b == null ? '—' : r.a === r.b ? 'Tie' : <Edge s={r.a > r.b ? A : B} A={A} by={Math.abs(r.a - r.b)} />}</b></td></tr>)}</tbody>
          </table>
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>Swaps use real bench points from this week. {projOk ? 'Projections: RotoWire via Sleeper, scored with GLDL settings. ' : ''}<Link to="/explore/whatif-rosters?tab=sched">Season what-ifs ›</Link></div>
      </section>
    </>
  );
}

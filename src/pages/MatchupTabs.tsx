import { liveParams } from '../lib/query';
// Matchup page tabs: the tab row and the Overview pieces (scoring by position, scoring depth).
// Everything is worked out from the two lineups Sleeper sends; nothing is filled in when data is missing.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { optimalLineup } from '../lib/analytics';
import { playerName } from '../lib/allData';
import { ProjToggle } from '../components/ui';
import { TeamBadge } from '../components/kit';
import { useSearchParams } from 'react-router-dom';
import type { SGame, SMatchup, SPlayer } from '../lib/sleeper';
import type { Game } from '../lib/model';
import { h2hLink } from '../components/ui';
import type { LineIndex } from '../lib/weekdata';
import { playerPositions } from '../lib/allData';
import { teamPeopleLabel, type Team } from '../lib/model';
import { margin, vsScore as vs2, whole, scorePair, scoreLine } from '../lib/format';
import { showProj } from '../components/prefs';
import { Bars } from '../components/Bars';

export const MTABS = [
  ['overview', 'Overview'],
  ['lineups', 'Lineups'],
  ['performance', 'Performance'],
  ['decisions', 'Decisions'],
  ['momentum', 'Momentum'],
  ['history', 'History'],
  ['whatif', 'What if'],
] as const;
export type MTab = (typeof MTABS)[number][0];

export function useMatchupTab(): [MTab, (t: MTab) => void] {
  const [sp, setSp] = useSearchParams();
  const raw = sp.get('tab');
  const tab = (MTABS.find(([k]) => k === raw)?.[0] ?? 'overview') as MTab;
  return [tab, (t) => { const n = liveParams(sp); if (t === 'overview') n.delete('tab'); else n.set('tab', t); setSp(n, { replace: true }); }];
}

export function MatchupTabBar({ tab, setTab }: { tab: MTab; setTab: (t: MTab) => void }) {
  return (
    <div className="page-tabs m-tabs" role="tablist">
      {MTABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
    </div>
  );
}

// same slot rules as the best-lineup math in lib/analytics
const SLOT_ELIGIBLE: Record<string, string[]> = { FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'] };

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
export function leadLine(A: MSide, B: MSide, pa: { actual: number; projected: number | null }, pb: { actual: number; projected: number | null }, done: boolean, upcoming: boolean): string | null {
  const name = (s: MSide) => teamPeopleLabel(s.t.people);
  if (upcoming) {
    if (!showProj() || pa.projected == null || pb.projected == null) return null;
    const d = pa.projected - pb.projected; return d === 0 ? 'Projected dead even' : `${name(d > 0 ? A : B)} projected to win by ${scoreLine(pa.projected, pb.projected).margin}`;
  }
  const d = pa.actual - pb.actual;
  if (d === 0) return done ? 'Tied' : 'All square';
  // the margin uses the same decimals as the two big scores above it, so they always add up
  return `${name(d > 0 ? A : B)} ${done ? 'won' : 'leads'} by ${scoreLine(pa.actual, pb.actual).margin}`;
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
  // where the gap opened: the trailing team's two worst positions against projection, and its best
  const totA = A.starters.reduce((t, p) => t + actualOf(A, p), 0), totB = B.starters.reduce((t, p) => t + actualOf(B, p), 0);
  const [trail, dt] = totA < totB ? [A, da] : totB < totA ? [B, db] : [null, null];
  let gap: string | null = null;
  if (trail && dt) {
    const neg = rows.filter((g) => (dt[g] ?? 0) < 0).sort((a, b) => (dt[a] ?? 0) - (dt[b] ?? 0)).slice(0, 2);
    const best = rows.filter((g) => (dt[g] ?? 0) > 0).sort((a, b) => (dt[b] ?? 0) - (dt[a] ?? 0))[0];
    if (neg.length) gap = `${teamPeopleLabel(trail.t.people)} fell ${margin(-neg.reduce((t, g) => t + (dt[g] ?? 0), 0))} points short of projection at ${neg.join(neg.length > 1 ? ' and ' : '')}${neg.length > 1 ? ' combined' : ''}.${best ? ` Its ${best} spots made up ${margin(dt[best] ?? 0)}.` : ''}`;
  }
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
      {gap && <section className="card pad call"><h3>Where the gap opened</h3><p>{gap}</p></section>}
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

export function Decisions({ A, B, players, slots, allSlots, upcoming, done }: { A: MSide; B: MSide; players?: Record<string, SPlayer>; slots: string[]; allSlots: string[]; upcoming: boolean; done: boolean }) {
  if (!A.starters.length && !B.starters.length) return <div className="card empty">Sleeper didn’t send lineups for this week, so lineup decisions can’t be checked.</div>;
  if (upcoming) return <div className="card empty">Lineup decisions can be judged once games are played.</div>;
  if (!players || !A.m.players_points) return <div className="card empty">Player points aren’t loaded yet.</div>;
  const sc = [A, B].map((s) => ({ s, ...lineupScore(s, allSlots, players), swaps: missedSwaps(s, slots, players) }));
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
            <div className="ev"><span>Best possible score</span><b>{whole(x.optimal)}</b></div>
            <div className="ev"><span>Points left on bench</span><b>{margin(x.left)}</b></div>
            <div className="ev"><span>Starters in the best lineup</span><b>{x.inOpt}/{x.slotsN}</b></div>
          </section>
        ); })}
      </div>
      <section>
        <div className="sechead"><h2>Missed opportunities</h2>{!done && <span className="eyebrow">So far</span>}</div>
        {a.swaps.length || b.swaps.length ? <div className="card" style={{ overflowX: 'auto' }}>
          <table className="tbl missed">
            <thead><tr><th>Slot</th><th>Started</th><th>Bench option</th><th className="num">Gain</th></tr></thead>
            {sc.map((x) => x.swaps.length ? (
              <tbody key={x.s.t.key} className={x.s === A ? 'sa' : 'sb'}>
                <tr className="grp"><td colSpan={4}>{N(x.s)}</td></tr>
                {x.swaps.map((w) => <tr key={w.out}><td><span className={`pos ${w.slot}`}>{SLOT_SHORT[w.slot] ?? w.slot}</span></td><td><PLink pid={w.out} players={players} /><small>{whole(w.outPts)} pts</small></td><td><PLink pid={w.in} players={players} /><small>{whole(w.inPts)} pts</small></td><td className="num g">+{margin(w.gain)}</td></tr>)}
              </tbody>
            ) : null)}
          </table>
        </div> : <div className="card empty">Both teams started their best possible lineups.</div>}
        <div className="small muted" style={{ marginTop: 6 }}>Each line is one bench player who outscored a starter he could have replaced. A bench player is only counted once.</div>
      </section>
      {winner.actual !== loser.actual && <section className="card pad call">
        <h3>Could {flip && flip.n <= 3 ? (flip.n === 1 ? 'one swap' : `${flip.n === 2 ? 'two' : 'three'} swaps`) : 'better choices'} flip it?</h3>
        {flip && flip.n <= 3 ? <>
          <p>{loser.swaps.slice(0, flip.n).map((w) => playerName(players, w.in)).join(' and ')} would have put {N(loser.s)} ahead by {margin(flip.score - winner.actual)}.</p>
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

/** A table column for one team: colour mark always, name on wider screens. */
function ColHead({ s, A }: { s: MSide; A: MSide }) {
  return <span className="edge"><i className={s === A ? 'sa' : 'sb'} /><span className="edge-nm">{teamPeopleLabel(s.t.people)}</span></span>;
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
  const teamOf = (pid: string) => idx?.get(pid)?.line.team ?? players?.[pid]?.team ?? (/^[A-Z]{2,3}$/.test(pid) ? pid : undefined);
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
  if (lastPost) { const w = lastPost.w === 'a' ? A : lastPost.w === 'b' ? B : null; story.push(w ? `${N(w)} won their ${lastPost.g.season} ${lastPost.g.type === 'playoff' ? 'playoff' : 'consolation'} meeting${lastPost.g.label ? ` (${lastPost.g.label})` : ''} by ${margin(Math.abs(lastPost.a - lastPost.b))}.` : `Their ${lastPost.g.season} playoff meeting ended in a tie.`); }
  if (streak >= 2) story.push(`${N(last.w === 'a' ? A : B)} has won the last ${streak} meetings.`);
  else if (last.w !== 't') story.push(`${N(last.w === 'a' ? A : B)} won the last meeting, ${last.g.season} Week ${last.g.weeks.join('–')}, by ${margin(Math.abs(last.a - last.b))}.`);
  const title = lastPost ? 'A playoff history' : streak >= 2 ? 'On a run' : 'Last time';
  const wk = (g: Game) => (g.label && g.type !== 'regular' ? g.label : `Week ${g.weeks.join('–')}`);
  return (
    <>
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
          <table className="tbl missed"><thead><tr><th>Season</th><th>Week</th><th className="num">{N(A)}</th><th className="num">{N(B)}</th><th className="num">Margin</th></tr></thead>
            <tbody>{rows.slice(-5).reverse().map((r) => <tr key={r.g.id}><td>{r.g.season}</td><td>{wk(r.g)}</td><td className={`num ${r.w === 'a' ? 'win' : ''}`}>{vs2(r.a, r.b)}</td><td className={`num ${r.w === 'b' ? 'win' : ''}`}>{vs2(r.b, r.a)}</td><td className="num"><b>{r.w === 't' ? 'Tie' : <Edge s={r.w === 'a' ? A : B} A={A} by={Math.abs(r.a - r.b)} />}</b></td></tr>)}</tbody>
          </table>
        </div>
      </section>
      {story.length > 0 && <section className="card pad call"><h3>{title}</h3>{story.map((t) => <p key={t}>{t}</p>)}</section>}
    </>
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

type Scen = 'reasonable' | 'proj' | 'optimal' | 'custom';

export function WhatIf({ A, B, players, proj, slots, allSlots, upcoming, done }: { A: MSide; B: MSide; players?: Record<string, SPlayer>; proj?: LineIndex; slots: string[]; allSlots: string[]; upcoming: boolean; done: boolean }) {
  const [scen, setScen] = useState<Scen>('reasonable');
  const [custom, setCustom] = useState<Record<string, Pair[]>>({});
  if (!A.starters.length && !B.starters.length) return <div className="card empty">Sleeper didn’t send lineups for this week, so there’s nothing to replay.</div>;
  if (upcoming) return <div className="card empty">What if opens once games are played.</div>;
  if (!players || !A.m.players_points) return <div className="card empty">Player points aren’t loaded yet.</div>;
  const N = (s: MSide) => teamPeopleLabel(s.t.people);
  const projOk = !!proj?.size && showProj();
  const sc = [A, B].map((s) => ({ s, ...lineupScore(s, allSlots, players), best: missedSwaps(s, slots, players)[0], opts: swapOptions(s, slots, players) }));
  const [a, b] = sc;
  const projTotal = (s: MSide) => { const xs = s.starters.map((p) => projOf(proj, p)); return xs.every((v) => v != null) ? xs.reduce((t, v) => t + v!, 0) : null; };
  const customGain = (x: (typeof sc)[number]) => (custom[x.s.t.key] ?? []).reduce((t, pr) => t + (x.opts.find((o) => o.out === pr.out && o.in === pr.in)?.gain ?? 0), 0);
  const loser = a.actual < b.actual ? a : b.actual < a.actual ? b : null;
  const rows: { key: Scen | 'actual' | 'loser'; label: string; a: number | null; b: number | null }[] = [
    { key: 'actual', label: done ? 'Actual' : 'Actual so far', a: a.actual, b: b.actual },
    { key: 'reasonable', label: 'Reasonable swaps', a: a.actual + (a.best?.gain ?? 0), b: b.actual + (b.best?.gain ?? 0) },
    ...(projOk ? [{ key: 'proj' as const, label: 'Everyone hits projection', a: projTotal(A), b: projTotal(B) }] : []),
    { key: 'optimal', label: 'Both teams optimize', a: a.optimal, b: b.optimal },
    ...(loser ? [{ key: 'loser' as const, label: `${N(loser.s)} optimizes`, a: loser === a ? a.optimal : a.actual, b: loser === b ? b.optimal : b.actual }] : []),
    ...(Object.values(custom).some((v) => v.length) ? [{ key: 'custom' as const, label: 'Your swaps', a: a.actual + customGain(a), b: b.actual + customGain(b) }] : []),
  ];
  const cur = scen === 'custom' ? { a: a.actual + customGain(a), b: b.actual + customGain(b) } : rows.find((r) => r.key === scen) ?? rows[1];
  const notes = (x: (typeof sc)[number]) => {
    if (scen === 'reasonable') return x.best ? <>{playerName(players, x.best.out)} → {playerName(players, x.best.in)} <b className="g">+{margin(x.best.gain)}</b></> : 'Already started the best options';
    if (scen === 'optimal') return x.left > 0 ? <>Best lineup, <b className="g">+{margin(x.left)}</b></> : 'Already the best lineup';
    if (scen === 'proj') { const t = projTotal(x.s); return t == null ? 'Some starters have no projection' : <>Projected {whole(t)}</>; }
    const g = customGain(x); return (custom[x.s.t.key] ?? []).length ? <>{(custom[x.s.t.key] ?? []).length} swap{(custom[x.s.t.key] ?? []).length > 1 ? 's' : ''} <b className={g >= 0 ? 'g' : 'r2'}>{signed(g)}</b></> : 'No swaps yet';
  };
  const ca = cur.a, cb = cur.b;
  const gapNow = a.actual - b.actual, gapNew = ca != null && cb != null ? ca - cb : null;
  const result = gapNew == null ? null : gapNew === 0 ? 'It would be a tie' : `${N(gapNew > 0 ? A : B)} ${Math.sign(gapNew) === Math.sign(gapNow) ? (done ? 'still wins' : 'still leads') : (done ? 'would win' : 'would lead')} by ${margin(Math.abs(gapNew))}`;
  const shift = gapNew == null || gapNow === 0 || Math.sign(gapNew) !== Math.sign(gapNow) ? null : Math.abs(gapNew) - Math.abs(gapNow);
  const scens: [Scen, string, boolean][] = [['reasonable', 'Reasonable swaps', true], ['proj', 'Everyone hits projection', projOk], ['optimal', 'Both teams optimize', true], ['custom', 'Custom swaps', true]];
  const addSwap = (key: string, v: string) => { if (!v) return; const [out, inn] = v.split('|'); setCustom((c) => ({ ...c, [key]: [...(c[key] ?? []), { out, in: inn }] })); setScen('custom'); };
  return (
    <>
      <section>
        <div className="sechead"><h2>What if…</h2>{(scen === 'custom' && Object.values(custom).some((v) => v.length)) && <button className="chip" onClick={() => setCustom({})}>Reset swaps</button>}</div>
        <div className="scen">{scens.filter(([, , ok]) => ok).map(([k, l]) => <button key={k} className={scen === k ? 'on' : ''} aria-pressed={scen === k} onClick={() => setScen(k)}>{l}</button>)}</div>
      </section>
      <section className="card pad sim">
        <div className="sim-h"><h3>Simulated score</h3><span className="muted small">{scen === 'reasonable' ? 'The one best bench swap for each team' : scen === 'optimal' ? 'Both teams start their best possible lineup' : scen === 'proj' ? 'Every starter scores exactly his projection' : 'Swaps you pick below'}</span></div>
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
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="tbl missed"><thead><tr><th>Scenario</th><th className="num"><ColHead s={A} A={A} /></th><th className="num"><ColHead s={B} A={A} /></th><th className="num">Winner</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.key} className={r.key === scen ? 'hl' : ''}><td>{r.label}</td><td className="num">{r.a == null ? '—' : vs2(r.a, r.b ?? 0)}</td><td className="num">{r.b == null ? '—' : vs2(r.b, r.a ?? 0)}</td><td className="num"><b>{r.a == null || r.b == null ? '—' : r.a === r.b ? 'Tie' : <Edge s={r.a > r.b ? A : B} A={A} by={Math.abs(r.a - r.b)} />}</b></td></tr>)}</tbody>
          </table>
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>Swaps use real bench points from this week. {projOk ? 'Projections: RotoWire via Sleeper, scored with GLDL settings. ' : ''}<Link to="/explore/whatif-rosters?tab=sched">Season what-ifs ›</Link></div>
      </section>
    </>
  );
}

// Boom or Bust: a player's chance this week to beat, meet or miss his projection, from how his real results
// have spread around past projections. Used on the player page and in the start/sit tool.
import { liveParams } from '../lib/query';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { playerName, playerPositions } from '../lib/allData';
import { DEFAULT_T, MIN_GAP, chanceOf, forecast, history, validate, type Forecast, type Hist, type Thresholds } from '../lib/boom';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { whole, pct } from '../lib/format';

const TKEY = 'gldl.boom.t';
function loadT(): Thresholds { try { return { ...DEFAULT_T, ...JSON.parse(localStorage.getItem(TKEY) ?? '{}') }; } catch { return DEFAULT_T; } }

/** Past weeks (up to three seasons) with actual and projected points under each season's GLDL scoring, plus this week's projection. */
export function useBoomData(pid: string | null) {
  const all = useAll();
  const { current, week } = useLeague();
  const cur = current.data;
  return useAsync(async () => {
    if (!pid || !cur || !all.data) return null;
    const seasons = [cur.season, String(+cur.season - 1), String(+cur.season - 2)];
    const sc = (s: string) => (all.data!.seasons.find((x) => x.season === s) ?? cur).league.scoring_settings ?? {};
    const rows = await Promise.all(seasons.map(async (s) => {
      const [a, p, g] = await Promise.all([sleeper.playerWeekly(pid, s).then((r) => r.data).catch(() => null), sleeper.playerWeeklyProj(pid, s).then((r) => r.data).catch(() => null), sleeper.schedule(s).then((r) => r.data).catch(() => null)]);
      return { s, a, p, g };
    }));
    const h: Hist[] = []; let now: number | null = null;
    for (const { s, a, p, g } of rows) {
      for (const [wk, line] of Object.entries(a ?? {})) {
        const pj = p?.[wk]; if (!line || !pj || (line.stats?.gp ?? 1) === 0) continue;
        const actual = fantasyPoints(line.stats, sc(s)), proj = fantasyPoints(pj.stats, sc(s));
        const team = line.team; const game = g?.find((x) => x.week === Number(wk) && (x.home === team || x.away === team));
        h.push({ season: s, week: Number(wk), actual, proj, opp: line.opponent, home: game ? game.home === team : null });
      }
      if (s === cur.season && week > 0 && week < 99) { const pj = p?.[String(week)]; if (pj) now = fantasyPoints(pj.stats, sc(s)); }
    }
    return { h, now, week };
  }, [pid, cur?.season, all.data, week]);
}

export function BoomCard({ pid }: { pid: string }) {
  const players = usePlayers();
  const D = useBoomData(pid);
  const [t, setT] = useState<Thresholds>(loadT);
  const [target, setTarget] = useState('');
  const pos = (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : playerPositions(players.data, pid)[0]) ?? 'WR';
  const save = (x: Thresholds) => { setT(x); try { localStorage.setItem(TKEY, JSON.stringify(x)); } catch { /* blocked */ } };
  if (D.loading || !D.data) return D.error ? <div className="card empty">Sleeper’s weekly numbers didn’t load.</div> : <Skeleton rows={3} h={60} />;
  const { h, now, week } = D.data;
  const H = history(h, pos, t); const v = validate(h, pos, t);
  const f = now != null ? forecast(h, now, pos, t) : null;
  const byOpp = new Map<string, number[]>(); for (const x of h) if (x.opp) byOpp.set(x.opp, [...(byOpp.get(x.opp) ?? []), x.actual]);
  const home = h.filter((x) => x.home === true), away = h.filter((x) => x.home === false);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const sorted = [...h].sort((a, b) => a.season.localeCompare(b.season) || a.week - b.week);
  const roll = (n: number) => sorted.map((_, i) => (i + 1 >= n ? avg(sorted.slice(i + 1 - n, i + 1).map((x) => x.actual)) : null));
  const r4 = roll(4), r8 = roll(8), maxA = Math.max(1, ...sorted.map((x) => x.actual));
  return (
    <section className="card bb">
      <h3>Boom or bust{f ? ` · Week ${week}` : ''}</h3>
      {f ? <>
        <ForecastTable f={f} />
        <div className="nm-kv">
          <span>Projected</span><b>{whole(f.proj)}</b>
          <span>Floor · median · ceiling</span><b>{whole(f.floor)} · {whole(f.median)} · {whole(f.ceiling)}</b>
          <span>Confidence</span><b>{f.confidence} ({f.n} past weeks with a projection)</b>
        </div>
        <label className="bb-target"><span>Chance of at least</span><input type="number" step={0.5} value={target} placeholder={whole(f.proj)} onChange={(e) => setTarget(e.target.value)} aria-label="Target points" /><b>{pct(chanceOf(f, target === '' ? f.proj : Number(target)))}</b></label>
      </> : <p className="small">No projection for him this week (bye, injury or offseason). History below.</p>}
      <div className="nm-kv">
        <span>Actual boom · bust rate</span><b>{pct(H.boomRate)} · {pct(H.bustRate)}</b>
        <span>Within the expected range (consistency)</span><b>{pct(H.consistency)}</b>
        <span>Week-to-week swing (volatility)</span><b>±{whole(H.sd)}</b>
        <span>Longest boom · bust streak</span><b>{H.boomStreak} · {H.bustStreak}</b>
        <span>Home · away average</span><b>{avg(home.map((x) => x.actual)) == null ? '—' : whole(avg(home.map((x) => x.actual))!)} · {avg(away.map((x) => x.actual)) == null ? '—' : whole(avg(away.map((x) => x.actual))!)}</b>
        <span>As a favorite or underdog</span><b>Not available (no betting lines in the data)</b>
      </div>
      {v && <p className="small">Checked on his {v.n} past weeks (each predicted without itself): predicted boom {pct(v.predBoom)}, actual {pct(v.actBoom)}; predicted bust {pct(v.predBust)}, actual {pct(v.actBust)}.</p>}
      {sorted.length > 3 && <><h4>Results and 4- and 8-week averages</h4>
        <svg className="bb-chart" viewBox={`0 0 ${sorted.length * 10} 60`} preserveAspectRatio="none" role="img" aria-label="Weekly points with 4- and 8-week rolling averages">
          {sorted.map((x, i) => <rect key={i} x={i * 10 + 1} width={8} y={60 - (x.actual / maxA) * 58} height={(x.actual / maxA) * 58} className={H.weeks.find((w) => w.season === x.season && w.week === x.week)?.o ?? 'mid'}><title>{x.season} Wk {x.week}: {whole(x.actual)} (proj {whole(x.proj)})</title></rect>)}
          {[r4, r8].map((r, k) => <polyline key={k} className={k ? 'r8' : 'r4'} fill="none" points={r.map((y, i) => (y == null ? '' : `${i * 10 + 5},${60 - (y / maxA) * 58}`)).filter(Boolean).join(' ')} />)}
        </svg>
        <div className="dna-key"><span><i className="bb-k boom" />Boom</span><span><i className="bb-k mid" />Expected</span><span><i className="bb-k bust" />Bust</span><span><i className="bb-k r4" />4-week avg</span><span><i className="bb-k r8" />8-week avg</span></div></>}
      {byOpp.size > 0 && <details><summary>By opponent</summary><div className="card nm-lgl">{[...byOpp].sort((a, b) => avg(b[1])! - avg(a[1])!).map(([o, xs]) => <div key={o} className="nm-lg"><span><b>{o}</b><small>{xs.length} game{xs.length === 1 ? '' : 's'}</small></span><span /><em>{whole(avg(xs)!)}</em></div>)}</div></details>}
      <details><summary>Settings: what counts as a boom or bust</summary>
        <div className="td-vals"><label><span>Boom at (× projection)</span><input type="number" step={0.05} value={t.boom} onChange={(e) => save({ ...t, boom: Number(e.target.value) || DEFAULT_T.boom })} /></label><label><span>Bust under (× projection)</span><input type="number" step={0.05} value={t.bust} onChange={(e) => save({ ...t, bust: Number(e.target.value) || DEFAULT_T.bust })} /></label></div>
        <p className="small muted">A boom also needs to be {MIN_GAP[pos] ?? 4}+ points over the projection for a {pos}, and a bust {MIN_GAP[pos] ?? 4}+ points under, so tiny projections don’t swing wildly. Exactly {t.boom}× counts as a boom; exactly {t.bust}× counts as expected. Saved in this browser.</p>
      </details>
      <p className="small muted">Estimate. Matchup, weather, workload and injuries come through the projection (RotoWire via Sleeper); this adds how his real scores have spread around projections, recent weeks counting more, blended with a typical {pos} spread when his history is short. <Link to={`/kickoff?tab=boom&p=${pid}`}>Start or sit ›</Link></p>
    </section>
  );
}

function ForecastTable({ f }: { f: Forecast }) {
  const rows: [string, number, string][] = [['Boom', f.boom, 'boom'], ['Expected range', f.mid, 'mid'], ['Bust', f.bust, 'bust']];
  // whole percentages that still add to 100
  const ints = rows.map(([, p]) => Math.floor(p * 100)); let left = 100 - ints.reduce((a, b) => a + b, 0);
  rows.map(([, p], i) => ({ i, r: p * 100 - ints[i] })).sort((a, b) => b.r - a.r).forEach(({ i }) => { if (left > 0) { ints[i]++; left--; } });
  return <div className="bb-tbl">{rows.map(([l, , c], i) => <div key={l} className={c}><span>{l}</span><span className="bye-trk"><i style={{ width: `${ints[i]}%` }} /></span><b>{ints[i]}%</b></div>)}</div>;
}

export default function StartSit() {
  const players = usePlayers();
  const { current } = useLeague();
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const cur = current.data;
  const rostered = useMemo(() => (cur ? cur.rosters.flatMap((r) => r.players ?? []) : []), [cur]);
  const mine = cur?.rosters.find((r) => cur.teams.find((t) => t.rosterId === r.roster_id)?.people.includes(me ?? ''));
  const ids = (sp.get('p') ?? '').split(',').filter(Boolean);
  const a = ids[0] ?? mine?.starters?.[0] ?? rostered[0] ?? null, b = ids[1] ?? null;
  const setP = (i: number, v: string) => { const n = [a, b]; n[i] = v; setSp((prev) => { const q = liveParams(prev); q.set('p', n.filter(Boolean).join(',')); return q; }, { replace: true }); };
  const opts = [...new Set(rostered)].filter((p) => players.data?.[p]).sort((x, y) => playerName(players.data, x).localeCompare(playerName(players.data, y)));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/players">Weekly decisions</Link></div><h1>Boom or bust</h1></div></div>
      <DataStatus states={[players, current]} />
      <div className="pp-sel">
        <select aria-label="Player 1" value={a ?? ''} onChange={(e) => setP(0, e.target.value)}>{opts.map((p) => <option key={p} value={p}>{playerName(players.data, p)}</option>)}</select>
        <select aria-label="Player 2" value={b ?? ''} onChange={(e) => setP(1, e.target.value)}><option value="">Compare with…</option>{opts.map((p) => <option key={p} value={p}>{playerName(players.data, p)}</option>)}</select>
      </div>
      {a && b ? <Compare a={a} b={b} /> : a ? <BoomCard pid={a} /> : <div className="card empty">Pick a player.</div>}
    </>
  );
}

function Compare({ a, b }: { a: string; b: string }) {
  const players = usePlayers();
  const A = useBoomData(a), B = useBoomData(b);
  const [target, setTarget] = useState('');
  const pos = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : playerPositions(players.data, p)[0]) ?? 'WR';
  if (!A.data || !B.data) return <Skeleton rows={3} h={70} />;
  const fa = A.data.now != null ? forecast(A.data.h, A.data.now, pos(a)) : null, fb = B.data.now != null ? forecast(B.data.h, B.data.now, pos(b)) : null;
  if (!fa || !fb) return <><div className="card empty">{!fa ? playerName(players.data, a) : playerName(players.data, b)} has no projection this week.</div><BoomCard pid={fa ? a : b} /></>;
  const n = (p: string) => playerName(players.data, p);
  const safer = fa.floor - fa.bust * 10 >= fb.floor - fb.bust * 10 ? a : b, upside = fa.ceiling + fa.boom * 10 >= fb.ceiling + fb.boom * 10 ? a : b;
  const T = target === '' ? Math.round(((fa.proj + fb.proj) / 2) * 2) / 2 : Number(target);
  return (
    <>
      <h2 className="ww-h">Start/sit</h2>
      <div className="dna-cmp">
        <span className="hd" /><b className="hd">{n(a)}</b><b className="hd">{n(b)}</b>
        <span>Projected</span><span>{whole(fa.proj)}</span><span>{whole(fb.proj)}</span>
        <span>Boom · expected · bust</span><span>{pct(fa.boom)} · {pct(fa.mid)} · {pct(fa.bust)}</span><span>{pct(fb.boom)} · {pct(fb.mid)} · {pct(fb.bust)}</span>
        <span>Floor · ceiling</span><span>{whole(fa.floor)} · {whole(fa.ceiling)}</span><span>{whole(fb.floor)} · {whole(fb.ceiling)}</span>
        <span>Confidence</span><span>{fa.confidence}</span><span>{fb.confidence}</span>
        <span>Chance of {T}+</span><b>{pct(chanceOf(fa, T))}</b><b>{pct(chanceOf(fb, T))}</b>
      </div>
      <label className="bb-target"><span>I need at least</span><input type="number" step={0.5} value={target} placeholder={String(T)} onChange={(e) => setTarget(e.target.value)} aria-label="Points needed" /><span>points</span></label>
      <div className="nm-kv">
        <span>Safer option</span><b>{n(safer)}</b>
        <span>Higher-upside option</span><b>{n(upside)}</b>
        <span>If you’re projected to win</span><b>{n(safer)} (protect the floor)</b>
        <span>If you’re projected to lose</span><b>{n(upside)} (chase the ceiling)</b>
        <span>To reach {T}</span><b>{chanceOf(fa, T) >= chanceOf(fb, T) ? n(a) : n(b)}</b>
      </div>
      <p className="small muted">Estimates for this week, not a guarantee. <Link to="/kickoff">Kickoff planner ›</Link></p>
      <div className="grid g2"><BoomCard pid={a} /><BoomCard pid={b} /></div>
    </>
  );
}

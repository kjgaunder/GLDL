// Dynasty ratings (0–100) and a labeled three-year estimate, built only from real data:
// GLDL-scored production, the site's RosterAudit-based values, his weekly scoring spread, age and NFL situation.
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SPlayer } from '../lib/sleeper';
import { useValues } from './valueData';
import { logRows } from './PlayerGameLog';
import { whole, plural, rate } from '../lib/format';
import { Skeleton } from '../components/kit';
import { useMemo } from 'react';
import { useNfl } from '../lib/nfl';
import { memoOn } from '../lib/memo';
import { dynastyRatings, RATING_WEIGHTS, weeklyFrom, type Rating } from '../lib/ratings';

export const PEAK: Record<string, [number, number, number]> = { QB: [26, 33, 0.04], RB: [23, 26, 0.10], WR: [24, 28, 0.07], TE: [25, 29, 0.06] }; // peak start, peak end, yearly decline after

/** Every rated player's Overall Dynasty Rating and rank (one calculation, shared by the player pages and the Values page). */
export function useAllRatings(): Map<string, Rating> | null | undefined {
  const V = useValues(); const nfl = useNfl(V.cur?.season);
  return useMemo(() => (!V.vals ? (V.loading ? undefined : null) : memoOn([V.vals, nfl], 'ratings', () => dynastyRatings(V.vals!, weeklyFrom(nfl)))), [V.vals, V.loading, nfl]);
}
export function useRatings(pid: string): Rating | null | undefined { const all = useAllRatings(); return all === undefined ? undefined : all?.get(pid) ?? null; }
/** "RB1, #1 overall" */
export const ratingRank = (r: Rating) => `${r.v.pos}${r.posRank}, #${r.rank} overall`;

export interface OutlookYear { season: number; age: number | null; ppg: number }
export interface Outlook { base: number; years: OutlookYear[]; factors: string[] }

/** A simple, labeled estimate: start from recent points per game, then adjust for age, depth chart and trend. */
export function outlook(pos: string, age: number | undefined, ppgNow: number, gamesNow: number, ppgPrev: number | null, season: number, p?: SPlayer): Outlook | null {
  const peak = PEAK[pos]; if (!peak || ppgNow <= 0) return null;
  const factors: string[] = [];
  // blend this season with last season when this season is a small sample
  const w = Math.min(1, gamesNow / 10);
  const base = ppgPrev != null && w < 1 ? ppgNow * w + ppgPrev * (1 - w) : ppgNow;
  if (ppgPrev != null && w < 1) factors.push(`Starts from ${whole(base)} points per game: this season (${plural(gamesNow, 'game')}) blended with last season.`);
  else factors.push(`Starts from ${whole(base)} points per game this season.`);
  let trend = 0;
  if (ppgPrev != null && ppgPrev > 0) { const ch = ppgNow / ppgPrev - 1; if (ch > 0.15) { trend = 0.03; factors.push('Scoring is up more than 15% from last season: small boost next year.'); } else if (ch < -0.15) { trend = -0.03; factors.push('Scoring is down more than 15% from last season: small cut next year.'); } }
  let sit = 0;
  if (!p?.team) { sit = -0.2; factors.push('No NFL team right now: next year cut 20%.'); }
  else if ((p.depth_chart_order ?? 1) >= 2) { const young = age != null && age < peak[0]; sit = young ? -0.05 : -0.12; factors.push(`Listed ${p.depth_chart_position ?? pos}${p.depth_chart_order} on the ${p.team} depth chart: next year cut ${young ? '5% (young, room to grow)' : '12%'}.`); }
  else factors.push(`Starter on the ${p.team} depth chart.`);
  if (age != null) factors.push(age < peak[0] ? `Age ${age}: before the usual ${pos} peak (${peak[0]}–${peak[1]}), small yearly gains.` : age <= peak[1] ? `Age ${age}: in the usual ${pos} peak years (${peak[0]}–${peak[1]}).` : `Age ${age}: past the usual ${pos} peak (${peak[0]}–${peak[1]}), about ${Math.round(peak[2] * 100)}% less each year.`);
  else factors.push('Age unknown: no age adjustment.');
  const years: OutlookYear[] = []; let ppg = base;
  for (let i = 1; i <= 3; i++) {
    const a = age != null ? age + i : null;
    const ageAdj = a == null ? 0 : a < peak[0] ? 0.03 : a <= peak[1] ? 0 : -peak[2] * (a > peak[1] + 3 ? 1.5 : 1);
    ppg = ppg * (1 + ageAdj + (i === 1 ? trend + sit : 0));
    years.push({ season: season + i, age: a, ppg: Math.max(0, ppg) });
  }
  return { base, years, factors };
}

function Ring({ n }: { n: number }) {
  const r = 42, c = 2 * Math.PI * r;
  return <svg viewBox="0 0 100 100" className="ring" role="img" aria-label={`Overall ${n} of 100`}><circle cx="50" cy="50" r={r} className="ring-bg" /><circle cx="50" cy="50" r={r} className="ring-fg" strokeDasharray={`${(n / 100) * c} ${c}`} transform="rotate(-90 50 50)" /><text x="50" y="52" textAnchor="middle" className="ring-n">{n}</text><text x="50" y="70" textAnchor="middle" className="ring-l">OVERALL</text></svg>;
}

export function RatingsCard({ pid, compact }: { pid: string; compact?: boolean }) {
  const R = useRatings(pid);
  if (R === undefined) return <Skeleton rows={1} h={120} />;
  if (!R) return null;
  const bars: [string, number | null, string][] = [
    ['Production', R.production, `Points per game this season, against other ${R.v.pos}s with 4+ games`],
    ['Upside', R.upside, 'Long-term value from the site’s RosterAudit-based ratings'],
    ['Consistency', R.consistency, `How steady the weekly scores are, against other ${R.v.pos}s who play`],
    ['Trade value', R.trade, 'Trade value against every rated player'],
  ];
  return (
    <section className="card pad">
      <div className="ms-head"><h3>Dynasty ratings</h3><span className="muted small">Estimate · out of 100</span></div>
      <div className="rt">
        <Ring n={R.overall} />
        <div className="rt-bars">{bars.map(([l, n, help]) => <div key={l} className="rt-row" title={help}><b>{l}</b><span className="rt-bar"><i style={{ width: `${n ?? 0}%` }} /></span><em>{n ?? '—'}</em></div>)}</div>
      </div>
      {!compact && <ul className="small muted rt-help">{bars.map(([l, , h]) => <li key={l}><b>{l}:</b> {h}.</li>)}</ul>}
      <div className="rt-rank"><b>{ratingRank(R)}</b> <Link to="/players/values?val-tab=top" className="small">Top 25 ›</Link></div>
      {compact ? <p className="small muted" style={{ margin: '6px 0 0' }}>Values: RosterAudit-based. <Link to={`/explore/player/${pid}?tab=dynasty`}>Outlook and how it’s worked out ›</Link></p> : <div className="small muted" style={{ marginTop: 6 }}>Production, upside and trade value count {Math.round(RATING_WEIGHTS.production * 100)}% each, consistency {Math.round(RATING_WEIGHTS.consistency * 100)}%. Percentiles from real data, not official ratings. Values: RosterAudit-based, as on the Values page.</div>}
    </section>
  );
}

export function DynastyOutlook({ pid, p }: { pid: string; p?: SPlayer }) {
  const { current } = useLeague();
  const season = Number(current.data?.season ?? 0);
  const sc = current.data?.league.scoring_settings ?? {};
  const now = useAsync(() => (season && !/^[A-Z]{2,3}$/.test(pid) ? sleeper.playerWeekly(pid, String(season)).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [pid, season]);
  const prev = useAsync(() => (season && !/^[A-Z]{2,3}$/.test(pid) ? sleeper.playerWeekly(pid, String(season - 1)).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [pid, season]);
  const R = useRatings(pid);
  if (R === undefined || now.loading) return <Skeleton rows={2} h={100} />;
  const pos = p?.position ?? '';
  const rn = now.data ? logRows(now.data, null, sc) : [], rp = prev.data ? logRows(prev.data, null, sc) : [];
  const ppg = (xs: typeof rn) => (xs.length ? xs.reduce((t, r) => t + r.pts, 0) / xs.length : null);
  const o = outlook(pos, p?.age, ppg(rn) ?? 0, rn.length, ppg(rp), season, p);
  // what drives his value: real season facts
  const tot = (pre: string) => rn.reduce((t, r) => t + Object.entries(r.line.stats).filter(([k]) => k.startsWith(pre)).reduce((u, [k, v]) => u + v * (sc[k] ?? 0), 0), 0);
  const all = rn.reduce((t, r) => t + r.pts, 0);
  const shares = ([['Passing', tot('pass')], ['Rushing', tot('rush')], ['Receiving', tot('rec')]] as [string, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const drivers: [string, string][] = [];
  if (all > 0 && shares.length) drivers.push([`${shares[0][0]} first`, `${Math.round((shares[0][1] / all) * 100)}% of this season’s points came from ${shares[0][0].toLowerCase()}${shares[1] ? `, ${Math.round((shares[1][1] / all) * 100)}% from ${shares[1][0].toLowerCase()}` : ''}.`]);
  if (R?.consistency != null) drivers.push([R.consistency >= 60 ? 'Steady weekly floor' : R.consistency >= 40 ? 'Some week-to-week swing' : 'Boom-or-bust', `Steadier than ${R.consistency}% of ${pos}s who play, over ${plural(rn.length, 'game')} this season.`]);
  if (p?.age != null && PEAK[pos]) drivers.push(['Age', p.age < PEAK[pos][0] ? `${p.age}, before the usual ${pos} peak: value tends to hold or rise.` : p.age <= PEAK[pos][1] ? `${p.age}, in the usual ${pos} peak years.` : `${p.age}, past the usual ${pos} peak: value tends to drop each year.`]);
  if (p?.depth_chart_order) drivers.push(['Role', `${p.depth_chart_position ?? pos}${p.depth_chart_order} on the ${p.team ?? '—'} depth chart.`]);
  const fit = R ? (R.v.win > R.v.dyn + 5 ? ['Contender', 'Worth more to a team trying to win now than to a rebuild.'] : R.v.dyn > R.v.win + 5 ? ['Rebuilder', 'Worth more over the next few years than this season.'] : ['Either', 'About as useful now as later.']) : null;
  const maxP = o ? Math.max(o.base, ...o.years.map((y) => y.ppg)) : 1;
  return (
    <>
      {R && <section className="card pad"><div className="ms-head"><h3>Dynasty outlook</h3><span className="muted small">Estimate</span></div>
        <div className="tw-grid"><div><b>{R.overall}/100</b><span>Dynasty grade</span></div><div><b>{R.v.pos}{R.posRank}</b><span>Position rank</span></div><div><b>#{R.rank}</b><span>Overall rank</span></div></div>
      </section>}
      <section className="card pad">
        <div className="ms-head"><h3>Three-year outlook</h3><span className="muted small">Estimate · GLDL points per game</span></div>
        {!o ? <div className="empty">Not enough real scoring this season to estimate an outlook.</div> : <>
          {[{ season, age: p?.age ?? null, ppg: o.base, now: true }, ...o.years.map((y) => ({ ...y, now: false }))].map((y) => (
            <div key={y.season} className="ol-row"><b>{y.season}</b><span className="muted">{y.age != null ? `Age ${y.age}` : ''}</span><span className="rt-bar"><i className={y.now ? 'now' : ''} style={{ width: `${(y.ppg / maxP) * 100}%` }} /></span><em>{whole(y.ppg)}</em></div>
          ))}
          <div className="bd-note">{o.years[2].ppg < o.base ? `Estimated drop of ${rate(o.base - o.years[2].ppg)} points per game over three seasons.` : `Estimated rise of ${whole(o.years[2].ppg - o.base)} points per game over three seasons.`}</div>
          <details style={{ marginTop: 8 }}><summary className="small" style={{ cursor: 'pointer', fontWeight: 700 }}>How this estimate works</summary><ul className="small">{o.factors.map((f) => <li key={f}>{f}</li>)}</ul><p className="small muted">A rough guess from age, team situation and scoring trend. Contracts aren’t included. Not a projection from Sleeper or anyone else.</p></details>
        </>}
      </section>
      {drivers.length > 0 && <section className="card pad"><h3 style={{ marginTop: 0 }}>What drives the value</h3>{drivers.map(([t, d]) => <div key={t} className="bd-row"><b>{t}</b><span>{d}</span></div>)}</section>}
      {fit && <section className="card pad call"><h3>Best fit: {fit[0]}</h3><p>{fit[1]}</p><p className="small muted">From this-season and long-term values.</p></section>}
    </>
  );
}

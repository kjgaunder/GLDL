// GLDL LIVE Phase 2 screens: win chance bar, Momentum and Leaders tabs, "if scores hold" stakes,
// the spoiler delay control and TV Mode. Win chances and projected finals are labeled estimates.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { margin, vsScore, whole } from '../lib/format';
import { pairs, teamsOf, titleOf, WEIGHT, worth, type LiveEvent, type LTeam, type Snap } from '../lib/live';
import { DELAYS, leadChanges, liveWin, marginSeries, playerLeaders, pointsSince, type Stake, type TeamProj } from '../lib/liveMore';
import { clock, EventCard, leadOf, Face, pInfo, sgn, SmallLine, teamCounts, tName, tShort, type Ctx } from './Live';

// ---- win chance ----
export function WinBar({ a, b, pa, pb, ctx, compact }: { a: LTeam; b: LTeam; pa?: TeamProj; pb?: TeamProj; ctx: Ctx; compact?: boolean }) {
  if (!pa || !pb) return null;
  const w = liveWin(a, pa, b, pb);
  if (w == null) return <div className="lv-win na">Win chance unavailable: projections are missing for some starters.</div>;
  const wa = Math.round(w * 100);
  return (
    <div className={`lv-win ${compact ? 'compact' : ''}`}>
      <div className="lv-win-bar" role="img" aria-label={`Win chance estimate: ${tName(ctx, a.r)} ${wa}%, ${tName(ctx, b.r)} ${100 - wa}%`}><i style={{ width: `${wa}%` }} /></div>
      <div className="lv-win-txt"><span><b>{wa}%</b>{!compact && <small>proj. {whole(pa.final ?? 0)}</small>}</span><em>Win chance{compact ? '' : ' (estimate)'}</em><span className="r"><b>{100 - wa}%</b>{!compact && <small>proj. {whole(pb.final ?? 0)}</small>}</span></div>
    </div>
  );
}

// ---- momentum ----
export function Momentum({ snaps, events, ctx, myR }: { snaps: Snap[]; events: LiveEvent[]; ctx: Ctx; myR: number }) {
  const last = snaps[snaps.length - 1];
  const ps = pairs(last).map(([a, b]) => (b.r === myR ? [b, a] : [a, b]) as [LTeam, LTeam]).sort((x, y) => Number(y[0].r === myR) - Number(x[0].r === myR));
  const now = last.ts;
  if (snaps.length < 2) return <div className="lv-empty">Momentum shows once there have been at least two score updates.</div>;
  return (
    <section className="lv-mom">
      <p className="lv-note">Each bar is the score difference at that moment, in order. Bars up: the team on the left {ctx.final ? 'led' : 'leads'}. Bars down: the team on the right.</p>
      {ps.map(([a, b]) => {
        const ser = marginSeries(snaps, a.r, b.r, 60);
        const max = Math.max(5, ...ser.map((x) => Math.abs(x.m)));
        const l15a = pointsSince(snaps, a.r, now - 15 * 60_000), l15b = pointsSince(snaps, b.r, now - 15 * 60_000);
        const l30a = pointsSince(snaps, a.r, now - 30 * 60_000), l30b = pointsSince(snaps, b.r, now - 30 * 60_000);
        const lc = leadChanges(events, a.r, b.r);
        const big = (side: 1 | -1) => Math.max(0, ...ser.map((x) => side * x.m));
        const hot = !ctx.final && l15a != null && l15b != null && Math.abs(l15a - l15b) >= 5 ? (l15a > l15b ? a : b) : null;
        const W = ser.length * 8; const flips = events.map(leadOf).filter((x) => !!x && (x.r === a.r || x.r === b.r)); const lastFlip = flips[flips.length - 1];
        return (
          <article key={a.r} className={`lv-card mom ${a.r === myR ? 'mine' : ''}`}>
            <div className="mom-head"><b className="ca">{tName(ctx, a.r)}</b><span>{vsScore(a.p, b.p)} – {vsScore(b.p, a.p)}</span><b className="cb">{tName(ctx, b.r)}</b></div>
            <svg className="mom-bars" viewBox={`0 0 ${Math.max(W, 8)} 80`} preserveAspectRatio="none" role="img" aria-label={`Score difference over time between ${tName(ctx, a.r)} and ${tName(ctx, b.r)}`}>
              <line x1="0" x2={W} y1="40" y2="40" className="mom-mid" />
              {ser.map((x, i) => { const h = (Math.abs(x.m) / max) * 38; return <rect key={i} x={i * 8 + 1} width="6" y={x.m >= 0 ? 40 - h : 40} height={Math.max(h, x.m === 0 ? 0 : 1)} className={x.m >= 0 ? 'up' : 'dn'} />; })}
            </svg>
            <div className="mom-stats">
              <span>Biggest leads: <b>{margin(big(1))}</b> / <b>{margin(big(-1))}</b></span>{ctx.final ? null : <>
              <span>Last 15 min: <b>{l15a != null ? sgn(l15a) : '—'}</b> / <b>{l15b != null ? sgn(l15b) : '—'}</b></span>
              <span>Last 30 min: <b>{l30a != null ? sgn(l30a) : '—'}</b> / <b>{l30b != null ? sgn(l30b) : '—'}</b></span></>}
              <span>Lead changes: <b>{lc}</b></span>
              {ctx.final && a.p !== b.p && lastFlip && <span><b>{tShort(ctx, lastFlip.r)}</b> took the lead for good {lastFlip.label ? `after the ${lastFlip.label.replace(' final', '')}` : `${clock(lastFlip.ts, true)}`}</span>}
            </div>
            {hot && <div className="mom-hot">🔥 {tName(ctx, hot.r)} is on a run: {margin(Math.abs((l15a ?? 0) - (l15b ?? 0)))} more points than the other side in the last 15 minutes.</div>}
          </article>
        );
      })}
    </section>
  );
}

// ---- leaders ----
export function Leaders({ snaps, events, ctx, slotsBest }: { snaps: Snap[]; events: LiveEvent[]; ctx: Ctx; slotsBest: (t: LTeam) => number }) {
  const last = snaps[snaps.length - 1];
  const L = playerLeaders(snaps, 8);
  const teams = pairs(last).flat();
  const hot = teams.map((t) => ({ t, v: pointsSince(snaps, t.r, last.ts - 30 * 60_000) ?? 0 })).filter((x) => x.v > 0).sort((x, y) => y.v - x.v).slice(0, 5);
  const bench = teams.map((t) => ({ t, v: Math.max(0, slotsBest(t) - t.p) })).filter((x) => x.v > 0.005).sort((x, y) => y.v - x.v).slice(0, 5);
  const high = [...teams].sort((x, y) => y.p - x.p).slice(0, 5);
  const wild = pairs(last).map(([a, b]) => ({ a, b, n: leadChanges(events, a.r, b.r) })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n)[0];
  const big = [...events].filter((e) => ['swing', 'td', 'play'].includes(e.kind)).sort((x, y) => worth(y) - worth(x))[0];
  const bigP = big ? [...big.parts].sort((x, y) => y.d - x.d)[0] : null;
  const P = (rows: { pid: string; r: number; pts: number }[]) => rows.length ? <ol className="lv-lead">{rows.map((x) => <li key={x.r + x.pid}><Face pid={x.pid} /><span><b><Link to={`/explore/player/${x.pid}`}>{pInfo(ctx, x.pid).name}</Link></b><small>{pInfo(ctx, x.pid).pos} · {tName(ctx, x.r)}</small></span><em>{whole(x.pts)}</em></li>)}</ol> : <div className="lv-empty sm">Nothing yet.</div>;
  return (
    <section className="lv-leaders">
      <div className="lv-lcard"><h3>Top scorers{ctx.final ? '' : ' so far'}</h3><p className="lv-note">GLDL starters.</p>{P(L.week)}</div>
      {!ctx.final && <div className="lv-lcard"><h3>Hottest teams</h3><p className="lv-note">Starter points in the last 30 minutes.</p>{hot.length ? <ol className="lv-lead t">{hot.map((x) => <li key={x.t.r}><span><b>{tName(ctx, x.t.r)}</b></span><em>{sgn(x.v)}</em></li>)}</ol> : <div className="lv-empty sm">No team has scored in the last 30 minutes.</div>}</div>}
      <div className="lv-lcard"><h3>Highest team scores</h3>{high.length ? <ol className="lv-lead t">{high.map((t) => <li key={t.r}><span><b>{tName(ctx, t.r)}</b>{!ctx.final && <small>{teamCounts(ctx, t).left + teamCounts(ctx, t).playing} starters playing or still to play</small>}</span><em>{whole(t.p)}</em></li>)}</ol> : null}</div>
      <div className="lv-lcard"><h3>Points left on the bench</h3><p className="lv-note">How many more points the best legal lineup {ctx.final ? 'would have scored' : 'would have right now'}.</p>{bench.length ? <ol className="lv-lead t">{bench.map((x) => <li key={x.t.r}><span><b>{tName(ctx, x.t.r)}</b></span><em>{margin(x.v)}</em></li>)}</ol> : <div className="lv-empty sm">{ctx.final ? 'Every team started its best lineup.' : 'Every lineup is the best possible one so far.'}</div>}</div>
      <div className="lv-lcard"><h3>Wildest moments</h3><ul className="lv-moments">
        {wild ? <li><b>Most lead changes:</b> {tName(ctx, wild.a.r)} vs {tName(ctx, wild.b.r)} ({wild.n})</li> : <li>No lead changes yet.</li>}
        {big && bigP ? <li><b>Biggest play:</b> {big.text ?? pInfo(ctx, bigP.pid).name}, {sgn(bigP.d)} for {tName(ctx, bigP.r)}</li> : null}
      </ul></div>
    </section>
  );
}

// ---- if scores hold ----
export function Stakes({ stakes, ctx, playoffLines }: { stakes: Stake[] | null; ctx: Ctx; playoffLines: string[] }) {
  if (playoffLines.length) return <section className="lv-stakes"><h3>{ctx.final ? 'What it decided' : 'If the scores hold'}</h3><ul>{playoffLines.map((l) => <li key={l}>{l}</li>)}</ul></section>;
  if (!stakes) return null;
  const place = (n: number) => (n === 1 ? '1st in division (bye)' : n <= 3 ? `${n === 2 ? '2nd' : '3rd'} in division (playoff spot)` : `${n}th in division (out)`);
  const moved = stakes.filter((s) => s.before && s.after && s.before !== s.after).sort((a, b) => a.after - b.after);
  const big = moved.filter((s) => (s.before <= 3) !== (s.after <= 3) || (s.before === 1) !== (s.after === 1));
  return (
    <section className="lv-stakes">
      <h3>If the scores hold</h3>
      {!moved.length ? <p>No one’s division place changes.</p> : <ul>{moved.map((s) => <li key={s.r} className={big.includes(s) ? 'big' : ''}><b>{tName(ctx, s.r)}</b>: {place(s.before)} → <b>{place(s.after)}</b></li>)}</ul>}
      <p className="lv-note">Division places with the league’s tiebreakers, counting this week as if it ended now. Top 3 in each division make the playoffs; 1st gets a bye.</p>
    </section>
  );
}

// ---- spoiler delay ----
export function DelayControl({ delay, setDelay }: { delay: number; setDelay: (n: number) => void }) {
  const [custom, setCustom] = useState('');
  return (
    <label className="lv-delay">Spoiler delay
      <select value={DELAYS.includes(delay) ? String(delay) : 'c'} onChange={(e) => { if (e.target.value !== 'c') setDelay(Number(e.target.value)); else setCustom(String(delay)); }}>
        {DELAYS.map((d) => <option key={d} value={d}>{d ? `${d} s` : 'Off'}</option>)}
        <option value="c">{DELAYS.includes(delay) ? 'Custom…' : `Custom (${delay} s)`}</option>
      </select>
      {(!DELAYS.includes(delay) || custom) && <input type="number" min={0} max={600} inputMode="numeric" aria-label="Custom delay in seconds" value={custom || String(delay)} onChange={(e) => setCustom(e.target.value)} onBlur={() => { if (custom !== '') setDelay(Number(custom) || 0); setCustom(''); }} />}
    </label>
  );
}

// ---- TV Mode ----
export const TV_MODES = [['board', 'All games'], ['split', 'Scores + feed'], ['feed', 'Big feed'], ['mine', 'My matchup'], ['spot', 'Spotlight']] as const;
export type TvMode = (typeof TV_MODES)[number][0];

export function TvScreen({ mode, setMode, onExit, snap, events, ctx, myR, proj, week }: { mode: TvMode; setMode: (m: TvMode) => void; onExit: () => void; snap: Snap; events: LiveEvent[]; ctx: Ctx; myR: number; proj: Map<number, TeamProj>; week: number }) {
  const [rot, setRot] = useState(false);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) onExit(); const i = Number(e.key) - 1; if (i >= 0 && i < TV_MODES.length) { setRot(false); setMode(TV_MODES[i][0]); } if (e.key === 'r' || e.key === 'R') { setRot((x) => !x); setStep(0); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onExit, setMode]);
  useEffect(() => { if (!rot) return; const id = setInterval(() => setStep((x) => x + 1), 12_000); return () => clearInterval(id); }, [rot]);
  const full = () => { const el = document.documentElement; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.().catch(() => undefined); };
  const ps = pairs(snap);
  const gap = (x: [LTeam, LTeam]) => Math.abs(x[0].p - x[1].p);
  // broadcast rotation: all games, then each game in the spotlight (closest first), then scores + feed, then your game
  const byGap = [...ps].sort((a, b) => gap(a) - gap(b));
  const seq: { m: TvMode; g?: [LTeam, LTeam] }[] = [{ m: 'board' }, ...byGap.map((g) => ({ m: 'spot' as TvMode, g })), { m: 'split' }, { m: 'mine' }];
  const cur = rot ? seq[step % seq.length] : null;
  const shown: TvMode = cur?.m ?? mode;
  const spot = cur?.g ?? [...ps].filter((x) => x[0].p + x[1].p > 0).sort((a, b) => gap(a) - gap(b))[0] ?? ps[0];
  const mineP = ps.find((x) => x[0].r === myR || x[1].r === myR);
  const big = events.filter((e) => WEIGHT[e.kind] >= 4 && !(e.kind !== 'bench' && e.parts.length && e.parts.every((p) => !p.starter))).slice(-14).reverse();
  const game = (x: [LTeam, LTeam], lg?: boolean) => {
    const [a, b] = x[1].r === myR ? [x[1], x[0]] : x;
    const c = teamCounts(ctx, a), d = teamCounts(ctx, b);
    return (
      <div key={a.r} className={`tv-game ${lg ? 'lg' : ''} ${a.r === myR ? 'mine' : ''}`}>
        <div className={a.p >= b.p && a.p > 0 ? 'lead' : ''}><span>{tName(ctx, a.r)}</span><b>{vsScore(a.p, b.p)}</b><em>{ctx.final ? '' : `${c.playing + c.left} left`}</em></div>
        <div className={b.p >= a.p && b.p > 0 ? 'lead' : ''}><span>{tName(ctx, b.r)}</span><b>{vsScore(b.p, a.p)}</b><em>{ctx.final ? '' : `${d.playing + d.left} left`}</em></div>
        {!ctx.final && <WinBar a={a} b={b} pa={proj.get(a.r)} pb={proj.get(b.r)} ctx={ctx} compact={!lg} />}
      </div>
    );
  };
  const ticker = () => <div className="tv-ticker"><div>{big.length ? big.map((e) => <span key={e.id}><b>{titleOf(e)}</b> {e.text ?? (e.parts[0] ? `${pInfo(ctx, e.parts[0].pid).name} ${sgn(e.parts[0].d)}` : `${tShort(ctx, e.r)}${e.opp != null ? ` vs ${tShort(ctx, e.opp)}` : ''}`)}</span>) : <span>Waiting for the next big moment…</span>}</div></div>;
  return (
    <div className="lvtv" role="dialog" aria-label="GLDL LIVE TV Mode">
      <div className="tv-top"><div className="tv-brand"><span className="lv-dot" /> GLDL LIVE <em>Week {week}{ctx.final ? ' replay' : ''}</em></div>
        <div className="tv-ctl">{TV_MODES.map(([k, l], i) => <button key={k} className={!rot && mode === k ? 'on' : ''} onClick={() => { setRot(false); setMode(k); }} title={`Key ${i + 1}`}>{l}</button>)}<button className={rot ? 'on' : ''} onClick={() => { setRot(!rot); setStep(0); }} title="Key R">{rot ? '⟳ Rotating' : '⟳ Rotate'}</button><button onClick={full}>Full screen</button><button onClick={onExit}>Exit TV</button></div></div>
      <div className={`tv-body m-${shown}`}>
        {shown === 'board' && <div className="tv-grid">{ps.map((x) => game(x))}</div>}
        {shown === 'split' && <><div className="tv-grid col">{ps.map((x) => game(x))}</div><div className="tv-feed">{big.slice(0, 6).map((e) => <EventCard key={e.id} e={e} ctx={ctx} mine={teamsOf(e).includes(myR)} />)}</div></>}
        {shown === 'feed' && <div className="tv-feed wide">{events.filter((e) => !e.parts.length || e.parts.some((p) => p.starter)).slice(-10).reverse().map((e) => (e.kind === 'small' ? <SmallLine key={e.id} e={e} ctx={ctx} /> : <EventCard key={e.id} e={e} ctx={ctx} mine={teamsOf(e).includes(myR)} />))}</div>}
        {shown === 'mine' && (mineP ? <MineTv x={mineP} ctx={ctx} myR={myR} proj={proj} events={events} /> : <div className="lv-empty">{tName(ctx, myR)} has no game this week.</div>)}
        {shown === 'spot' && spot && <div className="tv-spot"><h2>{cur ? (spot === byGap[0] ? 'Closest game' : 'Spotlight') : 'Closest game'}</h2>{game(spot, true)}</div>}
      </div>
      {shown !== 'feed' && ticker()}
    </div>
  );
}

function MineTv({ x, ctx, myR, proj, events }: { x: [LTeam, LTeam]; ctx: Ctx; myR: number; proj: Map<number, TeamProj>; events: LiveEvent[] }) {
  const [a, b] = x[0].r === myR ? x : [x[1], x[0]];
  const col = (t: LTeam) => [...t.s].sort((p, q) => (t.pp[q] ?? 0) - (t.pp[p] ?? 0)).map((p) => <div key={p} className="tv-pl"><span>{pInfo(ctx, p).name}<small>{pInfo(ctx, p).pos}</small></span><b>{whole(t.pp[p] ?? 0)}</b></div>);
  const last = [...events].reverse().find((e) => teamsOf(e).includes(a.r) && e.kind !== 'small');
  return (
    <div className="tv-mine">
      <div className="tv-game lg mine"><div className={a.p >= b.p ? 'lead' : ''}><span>{tName(ctx, a.r)}</span><b>{vsScore(a.p, b.p)}</b></div><div className={b.p >= a.p ? 'lead' : ''}><span>{tName(ctx, b.r)}</span><b>{vsScore(b.p, a.p)}</b></div>{!ctx.final && <WinBar a={a} b={b} pa={proj.get(a.r)} pb={proj.get(b.r)} ctx={ctx} />}</div>
      <div className="tv-cols"><div>{col(a)}</div><div>{col(b)}</div></div>
      {last && <div className="tv-last">{ctx.final ? 'Last big moment' : 'Latest'}: {titleOf(last)}{last.text ? `, ${last.text}` : last.parts[0] ? `, ${pInfo(ctx, last.parts[0].pid).name} ${sgn(last.parts[0].d)}` : `, ${tShort(ctx, last.r)}`}</div>}
    </div>
  );
}


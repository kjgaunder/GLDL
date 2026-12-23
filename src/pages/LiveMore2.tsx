// GLDL LIVE Phases 3–4 screens: NFL Games (ESPN), the red-zone bar, the live Recap tab and opt-in alerts.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { margin, vsScore, whole, scorePair } from '../lib/format';
import { isLead, pairs, titleOf, worth, type LiveEvent, type LTeam, type Snap } from '../lib/live';
import type { LiveSource } from '../lib/liveData';
import type { NflGame } from '../lib/liveEspn';
import { leadChanges, marginSeries, playerLeaders } from '../lib/liveMore';
import { notify } from '../lib/pwa';
import { clock, Face, leadOf, pInfo, sgn, tName, tShort, type Ctx } from './Live';

const kick = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Detroit' }) : '');

/** Every GLDL starter on an NFL team, with his fantasy team and points. */
function startersOn(snap: Snap, ctx: Ctx, nfl: string) {
  const out: { pid: string; r: number; pts: number }[] = [];
  for (const t of snap.teams) for (const p of t.s) if (pInfo(ctx, p).team === nfl) out.push({ pid: p, r: t.r, pts: t.pp[p] ?? 0 });
  return out.sort((a, b) => b.pts - a.pts);
}

// ---- NFL Games ----
export function NflGames({ games, ok, snap, ctx, myR }: { games: NflGame[]; ok: boolean | null; snap: Snap; ctx: Ctx; myR: number }) {
  if (ok === false && !games.length) return <div className="lv-empty">ESPN’s scoreboard can’t be read right now. Fantasy scores still update from Sleeper.</div>;
  if (!games.length) return <div className="lv-empty">Loading this week’s NFL games from ESPN…</div>;
  const order = { in: 0, pre: 1, post: 2 } as const;
  const list = [...games].sort((a, b) => order[a.state] - order[b.state] || String(a.kickoff).localeCompare(String(b.kickoff)));
  return (
    <section className="lv-nfl">
      <p className="lv-note">NFL scores, game clock and situation from ESPN (unofficial). Under each team: the GLDL starters playing in this game and their fantasy points from Sleeper.</p>
      {list.map((g) => {
        const sides = [g.away, g.home].map((tm) => ({ tm, ps: startersOn(snap, ctx, tm) }));
        const n = sides[0].ps.length + sides[1].ps.length;
        const mine = sides.some((x) => x.ps.some((p) => p.r === myR));
        return (
          <article key={g.id} className={`lv-card nfl ${g.redZone ? 'rz' : ''} ${mine ? 'mine' : ''}`}>
            <div className="nfl-top"><span className={`nfl-st s-${g.state}`}>{g.state === 'pre' ? kick(g.kickoff) : g.detail}</span>{g.redZone && <span className="nfl-rz">RED ZONE · {g.poss}</span>}{g.down && !g.redZone && g.poss && <span className="muted">{g.poss} ball · {g.down}</span>}<span className="muted">{n} GLDL starter{n === 1 ? '' : 's'}</span></div>
            <div className="nfl-score">{sides.map(({ tm }, i) => { const sc = i ? g.hs : g.as; const other = i ? g.as : g.hs; return <div key={tm} className={g.state !== 'pre' && sc != null && other != null && sc > other ? 'lead' : ''}><b>{tm}</b>{g.poss === tm && <i title="Has the ball">●</i>}<em>{sc ?? ''}</em></div>; })}</div>
            {g.redZone && g.down && <div className="nfl-sit">{g.down}</div>}
            {g.lastPlay && g.state === 'in' && <div className="nfl-last">Last play: {g.lastPlay}</div>}
            <div className="nfl-pl">{sides.map(({ tm, ps }) => <div key={tm}>{ps.length ? ps.map((p) => <div key={p.r + p.pid} className={p.r === myR ? 'me' : ''}><Face pid={p.pid} /><span><b>{pInfo(ctx, p.pid).name}</b><small>{pInfo(ctx, p.pid).pos} · {tName(ctx, p.r)}</small></span><em>{whole(p.pts)}</em></div>) : <small className="muted">No GLDL starters</small>}</div>)}</div>
          </article>
        );
      })}
    </section>
  );
}

// ---- red zone bar ----
export function RedZoneBar({ games, snap, ctx, myR }: { games: NflGame[]; snap: Snap; ctx: Ctx; myR: number }) {
  const rz = games.filter((g) => g.redZone && g.poss).map((g) => ({ g, ps: startersOn(snap, ctx, g.poss!).filter((p) => ['QB', 'RB', 'WR', 'TE', 'K'].includes(pInfo(ctx, p.pid).pos)) })).filter((x) => x.ps.length);
  if (!rz.length) return null;
  return (
    <div className="lv-rz" role="status">
      {rz.map(({ g, ps }) => <div key={g.id}><b>🔴 RED ZONE</b> {g.poss}{g.down ? ` · ${g.down}` : ''} · {ps.map((p) => <span key={p.r + p.pid} className={p.r === myR ? 'me' : ''}>{pInfo(ctx, p.pid).name} ({tName(ctx, p.r)})</span>)}</div>)}
      
    </div>
  );
}

/** The week's twelve biggest moments, in order: lead changes, touchdowns and big plays, the most valuable first. */
function moments(events: LiveEvent[]) {
  const rank = (e: LiveEvent) => (e.kind === 'forty' ? 14 : e.kind === 'club' ? (e.club ?? 0) / 20 : e.kind === 'lead' ? 9 : worth(e) + (isLead(e) ? 5 : 0) + (e.also?.some((a) => a.kind === 'forty') ? 5 : 0));
  return [...events].filter((e) => ['lead', 'td', 'forty', 'club', 'swing', 'play'].includes(e.kind) && (!e.parts.length || e.parts.some((p) => p.starter))).sort((a, b) => rank(b) - rank(a)).slice(0, 12).sort((a, b) => b.ts - a.ts);
}

// ---- recap ----
interface GameStory { a: LTeam; b: LTeam; lc: number; worst: number; flip: LiveEvent | null }
export function Recap({ snaps, events, ctx, myR, slotsBest, season, week, source }: { snaps: Snap[]; events: LiveEvent[]; ctx: Ctx; myR: number; slotsBest: (t: LTeam) => number; season: string; week: number; source: LiveSource }) {
  if (snaps.length < 2) return <div className="lv-empty">The recap builds as the games are played. Check back once scoring has started.</div>;
  const last = snaps[snaps.length - 1];
  const stories: GameStory[] = pairs(last).map(([a, b]) => {
    const ser = marginSeries(snaps, a.r, b.r, 10_000);
    const lead = a.p - b.p; // winner's worst deficit: lowest margin from the leader's side
    const worst = lead >= 0 ? Math.min(0, ...ser.map((x) => x.m)) : Math.min(0, ...ser.map((x) => -x.m));
    const flips = events.filter((e) => { const l = leadOf(e); return !!l && ((l.r === a.r && l.opp === b.r) || (l.r === b.r && l.opp === a.r)); });
    return { a, b, lc: leadChanges(events, a.r, b.r), worst, flip: flips.length ? flips[flips.length - 1] : null };
  });
  const L = playerLeaders(snaps, 3);
  const comeback = [...stories].sort((x, y) => x.worst - y.worst)[0];
  const closest = [...stories].sort((x, y) => Math.abs(x.a.p - x.b.p) - Math.abs(y.a.p - y.b.p))[0];
  const wild = [...stories].sort((x, y) => y.lc - x.lc)[0];
  const high = [...last.teams].filter((t) => pairs(last).flat().includes(t)).sort((x, y) => y.p - x.p)[0];
  const benchT = pairs(last).flat().map((t) => ({ t, v: slotsBest(t) - t.p })).sort((x, y) => y.v - x.v)[0];
  const swing = [...events].filter((e) => ['swing', 'td', 'play'].includes(e.kind)).sort((x, y) => worth(y) - worth(x))[0];
  const sw = swing ? [...swing.parts].sort((x, y) => y.d - x.d)[0] : null;
  const when = (e: LiveEvent) => (e.label ? `after the ${e.label.replace(' final', '')}` : clock(e.ts, true));
  const leader = (s: GameStory) => (s.a.p >= s.b.p ? [s.a, s.b] : [s.b, s.a]);
  const lines: [string, string][] = [];
  if (L.week[0]) lines.push(['Player of the week', `${pInfo(ctx, L.week[0].pid).name} ${ctx.final ? 'scored' : 'has'} ${whole(L.week[0].pts)} for ${tName(ctx, L.week[0].r)}.`]);
  if (high) lines.push(['Highest score', `${tName(ctx, high.r)} with ${whole(high.p)}.`]);
  if (comeback && comeback.worst < -0.005) { const [w, l] = leader(comeback); lines.push(['Biggest comeback', `${tName(ctx, w.r)} was down ${margin(-comeback.worst)} to ${tName(ctx, l.r)} and ${w.p > l.p ? (ctx.final ? 'came back to win' : 'leads now') : 'pulled even'}.`]); }
  if (closest) { const [w, l] = leader(closest); lines.push(['Closest game', closest.a.p === closest.b.p ? `${tName(ctx, w.r)} and ${tName(ctx, l.r)} ${ctx.final ? 'tied' : 'are tied'}.` : `${tName(ctx, w.r)} over ${tName(ctx, l.r)} by ${margin(w.p - l.p)}.`]); }
  if (wild && wild.lc > 0) lines.push(['Wildest game', `${tName(ctx, wild.a.r)} vs ${tName(ctx, wild.b.r)}: ${wild.lc} lead change${wild.lc === 1 ? '' : 's'}${wild.flip ? `, the last ${when(wild.flip)}` : ''}.`]);
  if (swing && sw) lines.push(['Biggest play', `${swing.text ?? `${pInfo(ctx, sw.pid).name} in one update`}: ${sgn(sw.d)} for ${tName(ctx, sw.r)} (${when(swing)}).`]);
  if (benchT && benchT.v > 0.005) lines.push(['Bench regret', `${tName(ctx, benchT.t.r)} ${ctx.final ? 'left' : 'has'} ${margin(benchT.v)} point${margin(benchT.v) === '1' ? '' : 's'} on the bench.`]);
  const mine = stories.find((s) => s.a.r === myR || s.b.r === myR);
  return (
    <section className="lv-recap">
      <p className="lv-note">{ctx.final ? (source === 'plays' ? 'Built from every scoring play of the week.' : 'Built from the scores LIVE recorded and Sleeper’s final points.') : 'So far this week. Games still being played can change it.'} Awards and storylines are on <Link to={`/league/around?tab=recap&season=${season}&recap-week=${week}`}>the weekly recap</Link>.</p>
      <div className="lv-lcard"><h3>{ctx.final ? 'The week in review' : 'So far'}</h3><dl className="rc-list">{lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
      {mine && (() => { const [me, op] = mine.a.r === myR ? [mine.a, mine.b] : [mine.b, mine.a]; const myWorst = Math.min(0, ...marginSeries(snaps, me.r, op.r, 10_000).map((x) => x.m)); const myBest = Math.max(0, ...marginSeries(snaps, me.r, op.r, 10_000).map((x) => x.m)); return (
        <div className="lv-lcard"><h3>{tShort(ctx, me.r)}’s game</h3><p className="rc-big">{tName(ctx, me.r)} {vsScore(me.p, op.p)} – {vsScore(op.p, me.p)} {tName(ctx, op.r)}</p>
          <ul className="lv-moments"><li>Biggest lead: {myBest > 0 ? margin(myBest) : 'none'}</li><li>Biggest deficit: {myWorst < 0 ? margin(-myWorst) : 'none'}</li><li>Lead changes: {mine.lc}</li>{slotsBest(me) - me.p > 0.005 && <li>Left on the bench: {margin(slotsBest(me) - me.p)}</li>}</ul></div>); })()}
      <div className="lv-lcard"><h3>Key moments</h3>{moments(events).map((e) => <div key={e.id} className="rc-mo"><time>{e.label ?? clock(e.ts, true)}</time><span><b>{titleOf(e)}</b> {e.kind === 'lead' ? `${tShort(ctx, e.r)} over ${tShort(ctx, e.opp)}` : e.parts[0] ? `${e.text ?? pInfo(ctx, e.parts[0].pid).name}: ${e.parts.filter((p) => p.starter && p.d >= 2).map((p) => `${sgn(p.d)} ${tShort(ctx, p.r)}`).join(', ') || sgn(e.parts[0].d)}` : `${tShort(ctx, e.r)}${e.opp != null ? ` vs ${tShort(ctx, e.opp)}` : ''}`}</span></div>)}</div>
    </section>
  );
}

// ---- alerts ----
const AKEY = 'gldl.live.alerts';
export interface AlertPrefs { on: boolean; lead: boolean; big: boolean; redzone: boolean }
const DEF: AlertPrefs = { on: false, lead: true, big: true, redzone: true };
function getA(): AlertPrefs { try { return { ...DEF, ...JSON.parse(localStorage.getItem(AKEY) ?? '{}') }; } catch { return DEF; } }
function setA(p: AlertPrefs) { try { localStorage.setItem(AKEY, JSON.stringify(p)); } catch { /* blocked */ } }

/** Pop-up alerts for your matchup while LIVE is open (browser notifications; nothing is sent from a server). */
export function useAlerts(events: LiveEvent[], myR: number, snap: Snap | undefined, ctx: Ctx) {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!snap) return;
    if (!seen.current) { seen.current = new Set(events.map((e) => e.id)); return; } // nothing on first load
    const p = getA();
    const fresh = events.filter((e) => !seen.current!.has(e.id));
    fresh.forEach((e) => seen.current!.add(e.id));
    if (!p.on || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const opp = pairs(snap).find(([a, b]) => a.r === myR || b.r === myR);
    const inMine = (e: LiveEvent) => { const r = leadOf(e)?.r; return r != null && !!opp && (r === opp[0].r || r === opp[1].r); };
    const mine = (e: LiveEvent) => e.parts.filter((p) => p.r === myR && p.starter);
    for (const e of fresh.slice(-3)) {
      let body: string | null = null;
      if (p.lead && isLead(e) && inMine(e)) { const g = e.at.find((x) => x.a === myR || x.b === myR) ?? e.at[0]; body = `${e.text ? `${e.text}. ` : ''}${tShort(ctx, leadOf(e)!.r)} takes the lead${g ? `, ${scorePair(Math.max(g.pa, g.pb), Math.min(g.pa, g.pb))}` : ''}.`; }
      else if (p.big && ['td', 'swing', 'forty', 'play'].includes(e.kind) && mine(e).length) body = `${e.text ?? pInfo(ctx, mine(e)[0].pid).name} (${mine(e).map((x) => sgn(x.d)).join(', ')})`;
      else if (p.redzone && e.kind === 'redzone' && e.r === myR) body = `${e.text ?? 'Red zone'}: ${e.parts.map((x) => pInfo(ctx, x.pid).name).join(', ')}`;
      if (body) void notify(`GLDL LIVE: ${titleOf(e)}`, { body, tag: e.id, icon: './icons/icon-192.png', badge: './icons/badge-72.png', data: { url: '/live' } });
    }
  }, [events, myR, snap, ctx]);
}

export function AlertSettings() {
  const [p, setP] = useState(getA);
  const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const save = (n: AlertPrefs) => { setA(n); setP(n); };
  const turnOn = async () => { if (perm === 'unsupported') return; const r = perm === 'granted' ? 'granted' : await Notification.requestPermission(); save({ ...p, on: r === 'granted' }); };
  return (
    <details className="lv-alerts">
      <summary>🔔 Alerts for your matchup {p.on && perm === 'granted' ? '· on' : '· off'}</summary>
      {perm === 'unsupported' ? <p className="lv-note">This browser can’t show notifications. On iPhone, add the site to your Home Screen first.</p> : <>
        <div className="lv-chips">{p.on && perm === 'granted' ? <button className="on" onClick={() => save({ ...p, on: false })}>Turn alerts off</button> : <button onClick={() => void turnOn()}>Turn alerts on</button>}</div>
        {perm === 'denied' && <p className="lv-note">Notifications are blocked for this site in your browser settings.</p>}
        <label><input type="checkbox" checked={p.lead} onChange={(e) => save({ ...p, lead: e.target.checked })} /> Lead changes in your game</label>
        <label><input type="checkbox" checked={p.big} onChange={(e) => save({ ...p, big: e.target.checked })} /> Touchdowns and big plays by your starters</label>
        <label><input type="checkbox" checked={p.redzone} onChange={(e) => save({ ...p, redzone: e.target.checked })} /> Your starters in the red zone</label>
        <p className="lv-note">These come while GLDL LIVE is open in this browser (a tab in the background is fine). For lead-change alerts when the site is closed, turn on <Link to="/app">phone alerts</Link>.</p>
      </>}
    </details>
  );
}

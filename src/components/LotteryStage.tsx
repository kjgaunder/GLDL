import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePrefersReducedMotion } from '../lib/hooks';
import type { DrawResult } from '../lib/lottery';
import { shortTeam } from '../lib/model';
import { addBall, drain, ease, exitPoint, hold, makeMachine, nearestBall, PACE, step, type Machine } from '../lib/lotteryMachine';
import { TeamMarkArt, hasTeamMark } from './art';
import { initials, TeamBadge, teamColor, teamInk } from './kit';

/** Tiny WebAudio kit: drumroll, hit, whoosh. Built in code, no files, nothing loaded from elsewhere. */
function useSound(muted: boolean) {
  const ctx = useRef<AudioContext | null>(null);
  const roll = useRef<{ stop: () => void } | null>(null);
  const ac = () => {
    if (muted) return null;
    if (!ctx.current) { const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!C) return null; ctx.current = new C(); }
    if (ctx.current.state === 'suspended') void ctx.current.resume();
    return ctx.current;
  };
  const noise = (a: AudioContext, dur: number) => {
    const b = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = b; return s;
  };
  const drumroll = (secs: number) => {
    const a = ac(); if (!a) return;
    const g = a.createGain(); g.connect(a.destination);
    const t0 = a.currentTime; let t = t0; const hits: AudioBufferSourceNode[] = [];
    while (t < t0 + secs) {
      const n = noise(a, 0.05), f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
      const hg = a.createGain(); const lvl = 0.05 + 0.25 * ((t - t0) / secs);
      hg.gain.setValueAtTime(lvl, t); hg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      n.connect(f).connect(hg).connect(g); n.start(t); hits.push(n);
      t += 0.045;
    }
    roll.current = { stop: () => { g.gain.setTargetAtTime(0, a.currentTime, 0.02); hits.forEach((h) => { try { h.stop(a.currentTime + 0.05); } catch { /* already done */ } }); } };
  };
  const hit = (big = false) => {
    roll.current?.stop(); roll.current = null;
    const a = ac(); if (!a) return;
    const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(big ? 140 : 180, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.4);
    g.gain.setValueAtTime(big ? 0.9 : 0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.65);
    const n = noise(a, 0.4), ng = a.createGain(), f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    ng.gain.setValueAtTime(big ? 0.35 : 0.2, t); ng.gain.exponentialRampToValueAtTime(0.001, t + (big ? 1.2 : 0.4));
    n.connect(f).connect(ng).connect(a.destination); n.start(t);
  };
  const tick = () => { const a = ac(); if (!a) return; const t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.13); };
  useEffect(() => () => { roll.current?.stop(); void ctx.current?.close(); }, []);
  useEffect(() => { if (muted) { roll.current?.stop(); roll.current = null; } }, [muted]);
  return { drumroll, hit, tick };
}

/** One lottery pick as the machine sees it: whose balls, how many, and the team's colour for the confetti. */
interface Entry { id: string; team: string; from: string; people: string[]; n: number; color: string }
/** Every ball looks the same (4.5.1, Kyle: "I don't want to know who won before I see the name on the ball"): a team's
 *  colour shows only once its name does. */
export const BALL = '#efe6d2';

/** Draw the machine: tube, glass, balls, base. Sizes come from the canvas; every ball is the same. */
function paint(ctx: CanvasRenderingContext2D, W: number, m: Machine, glow: number) {
  const tubeH = W * 0.16, Rp = W * 0.44, cx = W / 2, cy = tubeH + Rp, rp = m.r * Rp, H = W * 1.12;
  ctx.clearRect(0, 0, W, H);
  // base
  ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.beginPath(); ctx.moveTo(cx - Rp * 0.42, cy + Rp * 0.9); ctx.lineTo(cx + Rp * 0.42, cy + Rp * 0.9); ctx.lineTo(cx + Rp * 0.62, H - W * 0.03); ctx.lineTo(cx - Rp * 0.62, H - W * 0.03); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(cx - Rp * 0.78, H - W * 0.03, Rp * 1.56, W * 0.022);
  // tube
  const tw = rp * 1.45;
  ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1.5, W * 0.006);
  ctx.beginPath(); ctx.rect(cx - tw, W * 0.01, tw * 2, tubeH + rp * 0.6); ctx.fill(); ctx.stroke();
  // glass
  const g = ctx.createRadialGradient(cx - Rp * 0.3, cy - Rp * 0.35, Rp * 0.1, cx, cy, Rp);
  g.addColorStop(0, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(255,255,255,.03)');
  ctx.fillStyle = '#0c0d10'; ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, Math.PI * 2); ctx.fill();
  // balls (drawn inside the glass; one on its way up the tube is drawn over it)
  const ball = (x: number, y: number, alpha: number) => {
    const px = cx + x * Rp, py = cy + y * Rp;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = BALL; ctx.beginPath(); ctx.arc(px, py, rp, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = Math.max(1, rp * 0.1); ctx.beginPath(); ctx.arc(px, py, rp - ctx.lineWidth / 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.beginPath(); ctx.arc(px - rp * 0.34, py - rp * 0.36, rp * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  };
  ctx.save(); ctx.beginPath(); ctx.rect(0, cy - Rp, W, H); ctx.clip(); // draining balls fall out through the floor
  for (const b of m.balls) if (b.state === 'in' || b.state === 'drain') ball(b.x, b.y, b.alpha);
  ctx.restore();
  for (const b of m.balls) if (b.state === 'held') ball(b.x, b.y, 1);
  // the glass edge and its shine, over the balls
  ctx.strokeStyle = glow > 0 ? `rgba(255,255,255,${0.6 + 0.4 * glow})` : 'rgba(255,255,255,.6)'; ctx.lineWidth = Math.max(2, W * 0.009);
  ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = Math.max(2, W * 0.012); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, Rp * 0.86, Math.PI * 1.12, Math.PI * 1.38); ctx.stroke();
}

type Phase = 'load' | 'ready' | 'mix' | 'pull' | 'tube' | 'blank' | 'show' | 'done';

/**
 * Full-screen reveal as a lottery machine (4.4.2). The results are fixed before it opens; this only acts them out,
 * last pick first: every pick still unrevealed has one ball in the drum per entry, all of them alike; the blower
 * mixes them, one ball goes up the tube and comes out blank, then shows its team's name. That team's other balls then fall out. The final
 * draw is for 1.01, and the team left takes 1.02. Which ball comes out is the saved result, never the animation.
 * Reduced motion: no machine; the four picks are simply listed.
 */
export function LotteryStage({ results, label, people, title, onClose }: { results: DrawResult[]; label: (team: string) => string; people?: (team: string) => string[]; title: string; onClose: () => void }) {
  const reduce = usePrefersReducedMotion();
  const order = [...results].reverse(), n = order.length;
  const ppl = (t: string) => people?.(t) ?? [];
  const short = (t: string) => { const p = ppl(t); return p.length ? shortTeam(p as never) : label(t); };
  // the picks in the drum, most balls first
  const [E] = useState<Entry[]>(() => results.map((r) => ({ id: r.pick_id, team: r.current_team, from: r.original_team, people: ppl(r.current_team), n: r.entries, color: teamColor(ppl(r.current_team).length ? ppl(r.current_team) : [r.current_team])})).sort((a, b) => b.n - a.n));
  const idx = (r: DrawResult) => E.findIndex((e) => e.id === r.pick_id);
  const total = E.reduce((s, e) => s + e.n, 0);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('gldl.mute') === '1'; } catch { return false; } });
  const [open, setOpen] = useState(reduce ? n : 0);
  const [phase, setPhase] = useState<Phase>(reduce ? 'done' : 'load');
  const [loaded, setLoaded] = useState(reduce ? E.length : 0);
  const [shown, setShown] = useState<DrawResult | null>(null);
  const [blank, setBlank] = useState(false); // the drawn ball is out, its name isn't showing yet
  const snd = useSound(muted);
  const canvas = useRef<HTMLCanvasElement>(null);
  const S = useRef({ phase: (reduce ? 'done' : 'load') as Phase, t0: 0, open: 0, held: -1, fx: 0, fy: 0, spawned: 0, glow: 0, m: makeMachine(total) });
  const go = (p: Phase, now: number) => { S.current.phase = p; S.current.t0 = now; setPhase(p); };

  useEffect(() => {
    if (reduce) return;
    const cv = canvas.current; let ctx: CanvasRenderingContext2D | null = null;
    try { ctx = cv?.getContext('2d') ?? null; } catch { ctx = null; }
    let raf = 0, last = 0, W = 0;
    const size = () => { if (!cv) return; const w = cv.clientWidth, d = Math.min(3, window.devicePixelRatio || 1); W = w; cv.width = Math.round(w * d); cv.height = Math.round(w * 1.12 * d); ctx?.setTransform(d, 0, 0, d, 0, 0); };
    size(); window.addEventListener('resize', size);
    const rng = Math.random;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const st = S.current, m = st.m; if (!last) { last = now; st.t0 = now; }
      if (!(st.t0 >= 0)) st.t0 = now; // a phase started by a tap begins on the next frame, on the frames' own clock
      const dt = Math.min(0.034, (now - last) / 1000); last = now; const el = now - st.t0;
      let blow = 0;
      if (st.phase === 'load') {
        // the drum fills one team at a time, so everyone sees how many balls each pick has
        const k = Math.min(E.length - 1, Math.floor(el / PACE.load)), want = Math.min(total, Math.round(E.slice(0, k).reduce((s, e) => s + e.n, 0) + E[k].n * Math.min(1, (el - k * PACE.load) / (PACE.load * 0.8))));
        while (st.spawned < want) { let c = st.spawned, p = 0; while (c >= E[p].n) { c -= E[p].n; p++; } addBall(m, p, rng); st.spawned++; if (st.spawned % 3 === 0) snd.tick(); }
        setLoaded((v) => (v === k + 1 ? v : k + 1));
        if (el > PACE.load * E.length + 900) go('ready', now);
      } else if (st.phase === 'mix') {
        const last2 = st.open >= n - 2, len = last2 ? PACE.lastMix : PACE.mix;
        blow = Math.min(1, el / 500);
        if (el >= len) {
          // the saved result decides which pick's ball goes up: the pick being revealed, or 1.01 on the final draw
          const win = last2 ? order[n - 1] : order[st.open], i = nearestBall(m, idx(win));
          st.held = i; if (i >= 0) { st.fx = m.balls[i].x; st.fy = m.balls[i].y; hold(m, i); }
          go('pull', now);
        }
      } else if (st.phase === 'pull') {
        blow = 1; const b = m.balls[st.held], e = exitPoint(m), t = ease(el / PACE.pull);
        if (b) { b.x = st.fx + (e.x - st.fx) * t; b.y = st.fy + (e.y - st.fy) * t; }
        if (el >= PACE.pull) go('tube', now);
      } else if (st.phase === 'tube') {
        const b = m.balls[st.held], e = exitPoint(m), t = ease(el / PACE.tube); blow = 1 - 0.8 * t;
        if (b) { b.x = 0; b.y = e.y - t * 0.3; }
        if (el >= PACE.tube) { if (b) b.state = 'gone'; setBlank(true); go('blank', now); }
      } else if (st.phase === 'blank') {
        // the ball comes out blank and waits; only then do the name, the pick below and the balls that leave give it away
        blow = 0.2;
        if (el >= PACE.blank) {
          const last2 = st.open >= n - 2, win = last2 ? order[n - 1] : order[st.open];
          if (last2) E.forEach((_, p) => drain(m, p)); else drain(m, idx(win));
          st.open = last2 ? n : st.open + 1; st.glow = 1;
          setBlank(false); setOpen(st.open); setShown(win); snd.hit(last2); go('show', now);
        }
      } else if (st.phase === 'show') {
        st.glow = Math.max(0, 1 - el / 900);
        if (el >= PACE.show) { if (st.open >= n) go('done', now); else { setShown(null); go('ready', now); } }
      }
      step(m, dt, blow, rng);
      if (ctx && W) paint(ctx, W, m, st.glow);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); } };
    window.addEventListener('keydown', esc); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  });
  useEffect(() => { try { localStorage.setItem('gldl.mute', muted ? '1' : '0'); } catch { /* storage blocked */ } }, [muted]);

  const last2 = open >= n - 2 && n >= 2;
  const next = () => {
    if (S.current.phase !== 'ready' || open >= n) return;
    setShown(null); snd.drumroll((last2 ? PACE.lastMix : PACE.mix) / 1000); go('mix', -1);
  };
  const done = phase === 'done' || open >= n;
  const busy = phase === 'mix' || phase === 'pull' || phase === 'tube' || phase === 'blank' || phase === 'show';
  const stillIn = new Set(order.slice(open).map((r) => r.pick_id));
  const said = phase === 'load' ? (loaded > 0 ? `Loading the drum: ${short(E[loaded - 1].team)}, ${E[loaded - 1].n} balls` : 'Loading the drum')
    : phase === 'ready' ? `${E.filter((e) => stillIn.has(e.id)).reduce((s, e) => s + e.n, 0)} balls in the drum, one for every entry`
      : busy && !shown ? (last2 ? 'Last draw: this ball wins 1.01' : `Drawing for pick ${order[open]?.slot ?? ''}`)
        : done ? 'That’s the top four.' : '\u00a0';
  const bySlot = [...results].sort((a, b) => a.slot.localeCompare(b.slot));
  const revealed = (r: DrawResult) => order.indexOf(r) < open;
  const mark = (t: string, cls: string) => { const p = ppl(t); return <span className={cls}>{hasTeamMark(p) ? <TeamMarkArt people={p} /> : <b>{initials(p.length ? p : [t])}</b>}</span>; };

  return createPortal(
    <div className="stage lm" role="dialog" aria-modal="true" aria-label={title}>
      <div className="stage-tools">
        <button onClick={() => setMuted((v) => !v)} aria-pressed={muted}>{muted ? 'Sound off' : 'Sound on'}</button>
        <button onClick={onClose}>Close</button>
      </div>
      <div className="eyebrow lm-eye">GLDL draft lottery</div>
      <h1>{title}</h1>
      <ul className="lm-key" aria-label="Balls in the drum">
        {E.map((e, i) => <li key={e.id} className={`${!stillIn.has(e.id) ? 'out' : ''} ${phase === 'load' && loaded === i + 1 ? 'on' : ''} ${phase === 'load' && loaded < i + 1 ? 'wait' : ''}`}>
          <i className="lm-dot" style={{ background: BALL }} />
          <span><b>{short(e.team)}</b>{e.team !== e.from && <small>via {short(e.from)}</small>}</span><em>{e.n}</em></li>)}
      </ul>
      {!reduce && <div className="lm-box">
        <canvas ref={canvas} className="lm-cv" aria-hidden="true" />
        {blank && <div className="lm-big" aria-hidden="true"><div className="lm-ball" style={{ background: `radial-gradient(circle at 32% 28%, #fff 0 6%, ${BALL} 34%)` }} /><div className="lm-call"><b>{last2 ? '1.01' : order[open]?.slot}</b><span>…</span></div></div>}
        {shown && <div key={shown.slot} className={`lm-big rev ${shown.slot === '1.01' ? 'top' : ''}`} aria-hidden="true">
          <div className="lm-ball" style={{ background: `radial-gradient(circle at 32% 28%, #fff 0 6%, ${teamColor(ppl(shown.current_team).length ? ppl(shown.current_team) : [shown.current_team])} 34%)`, color: teamInk(ppl(shown.current_team).length ? ppl(shown.current_team) : [shown.current_team]) }}>{mark(shown.current_team, 'lm-mk')}<em className="lm-nm">{short(shown.current_team)}</em></div>
          <div className="lm-call"><b>{shown.slot}</b><span>{label(shown.current_team)}</span>{shown.current_team !== shown.original_team && <small>via {label(shown.original_team)}</small>}</div>
        </div>}
      </div>}
      <div className="lm-say" aria-live="polite">{said}</div>
      <ol className="lm-slots" aria-live="polite" aria-label="The picks">
        {bySlot.map((r) => <li key={r.slot} className={`${revealed(r) ? 'in' : ''} ${shown && (shown.slot === r.slot || (open >= n && order.indexOf(r) >= n - 2)) && phase === 'show' ? 'new' : ''} ${r.slot === '1.01' ? 'top' : ''}`}>
          <i>{r.slot}</i>
          {revealed(r) ? <><TeamBadge people={ppl(r.current_team)} /><b>{short(r.current_team)}</b>{r.current_team !== r.original_team && <small>via {short(r.original_team)}</small>}</> : <u>?</u>}
        </li>)}
      </ol>
      {done && !reduce && <div className="confetti" aria-hidden>{Array.from({ length: 48 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 10) * 0.12}s`, background: i % 3 === 0 ? '#fff' : E[idx(order[n - 1])]?.color }} />)}</div>}
      <div className="stage-go lm-go">
        {!done ? <button className="chip on big" onClick={next} disabled={phase !== 'ready'}>{phase === 'load' ? 'Loading the drum…' : busy ? 'Drawing…' : last2 ? 'Draw for 1.01' : `Draw pick ${order[open].slot}`}</button> : <button className="chip on big" onClick={onClose}>Done</button>}
      </div>
      <p className="lm-note">The draw is already saved. The machine replays it, last pick first; the balls are for show.{!reduce && ' Space or Enter draws · Esc closes.'}</p>
    </div>,
    document.body,
  );
}

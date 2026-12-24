import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePrefersReducedMotion } from '../lib/hooks';
import type { DrawResult } from '../lib/lottery';
import { LotteryBall } from './art';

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

const LINES = ['Somebody’s offseason is about to get better.', 'Ping-pong balls do not care about your feelings.', 'Entries were counted. Twice.', 'Results are final. Complaints are not.'];

/**
 * Full-screen reveal. The results are fixed before it opens; this only presents them, 1.04 first.
 * Each pick is now a small show (4.3): a drum spins through ticket numbers and slows onto the ticket that was really
 * drawn, a beat, then the names still in the drum roll past until the envelope opens. The spinning numbers and names
 * are decoration; where they stop is the saved result. Nothing here draws, redraws or changes anything.
 * Reduced motion: no countdown, drum or flips, everything visible at once.
 */
export const PACE = { count: 1200, ticket: 4200, beat: 1400, names: 3600, lastNames: 6000, glow: 2600 };
/** When the drum shows its next number: quick at first, then slower and slower until it stops at `total` ms. */
export function spinTimes(total: number, first = 70, grow = 1.13): number[] {
  const out: number[] = []; let t = 0, step = first;
  while (t < total - 500) { out.push(Math.round(t)); t += step; step *= grow; }
  return out;
}
export function LotteryStage({ results, label, title, onClose }: { results: DrawResult[]; label: (team: string) => string; title: string; onClose: () => void }) {
  const reduce = usePrefersReducedMotion();
  const order = [...results].reverse();
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('gldl.mute') === '1'; } catch { return false; } });
  const [count, setCount] = useState<number | null>(reduce ? null : 3);
  const [open, setOpen] = useState(reduce ? order.length : 0);
  const [rolling, setRolling] = useState(false);
  const [phase, setPhase] = useState<'tickets' | 'beat' | 'names' | null>(null), [spin, setSpin] = useState(0), [who, setWho] = useState(''), [fresh, setFresh] = useState(-1);
  const [line] = useState(() => LINES[Math.floor(Math.random() * LINES.length)]);
  const snd = useSound(muted);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  useEffect(() => {
    if (reduce) return;
    later(() => { setCount(2); snd.tick(); }, PACE.count); snd.tick();
    later(() => { setCount(1); snd.tick(); }, PACE.count * 2);
    later(() => { setCount(null); }, PACE.count * 3);
    return () => timers.current.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); } };
    window.addEventListener('keydown', esc); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  });
  useEffect(() => { try { localStorage.setItem('gldl.mute', muted ? '1' : '0'); } catch { /* storage blocked */ } }, [muted]);

  const next = () => {
    if (count != null || rolling || open >= order.length) return;
    // the top two open together: 1.02 and 1.01 are revealed in the same moment
    const last = open >= order.length - 2, r = order[open], left = order.slice(open).map((x) => label(x.current_team));
    if (reduce) { setOpen(last ? order.length : open + 1); return; }
    setRolling(true); setPhase('tickets'); setSpin(1 + Math.floor(Math.random() * r.pool_total)); snd.drumroll(PACE.ticket / 1000);
    for (const t of spinTimes(PACE.ticket)) later(() => { setSpin(1 + Math.floor(Math.random() * r.pool_total)); if (t > PACE.ticket * 0.45) snd.tick(); }, t);
    later(() => { setSpin(r.ticket); setPhase('beat'); snd.hit(false); }, PACE.ticket); // the drum stops on the ticket that was really drawn
    const n0 = PACE.ticket + PACE.beat, nLen = last ? PACE.lastNames : PACE.names;
    later(() => { setPhase('names'); setWho(left[0]); snd.drumroll(nLen / 1000); }, n0);
    spinTimes(nLen, 110, 1.1).forEach((t, i) => later(() => { setWho(left[(i + 1) % left.length]); if (t > nLen * 0.5) snd.tick(); }, n0 + t));
    later(() => {
      const to = last ? order.length : open + 1;
      setOpen(to); setRolling(false); setPhase(null); setFresh(open); snd.hit(last);
      later(() => setFresh(-1), PACE.glow);
      later(() => document.querySelector('.stage .env.fresh')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
    }, n0 + nLen);
  };
  const done = open >= order.length;

  return createPortal(
    <div className="stage" role="dialog" aria-modal="true" aria-label={title}>
      <div className="stage-tools">
        <button onClick={() => setMuted((m) => !m)} aria-pressed={muted}>{muted ? 'Sound off' : 'Sound on'}</button>
        <button onClick={onClose}>Close</button>
      </div>
      <div className="eyebrow" style={{ color: 'var(--gold)', letterSpacing: '.2em' }}>GLDL draft lottery</div>
      <h1>{title}</h1>
      {count != null ? <div key={count} className="count" aria-live="assertive">{count}</div> : (
        <>
          <div className="muted" style={{ color: '#c9d6e2', marginTop: -6, textAlign: 'center' }}>{done ? 'That’s the top four.' : line}</div>
          <div className="envs" aria-live="polite">
            {order.map((r, i) => (
              <div key={r.slot} className={`env ${i < open ? 'open' : ''} ${fresh >= 0 && i >= fresh && i < open ? 'fresh' : ''} ${rolling && (i === open || (open >= order.length - 2 && i >= order.length - 2)) ? 'shake' : ''} ${r.slot === '1.01' ? 'top' : ''}`}>
                <div className="env-in">
                  <div className="env-f"><LotteryBall size={48} /><div className="mono" style={{ fontSize: 13 }}>Pick {r.slot}</div></div>
                  <div className="env-b">
                    <div className="slot"><LotteryBall n={Number(r.slot.split('.')[1]) || null} size={34} /> {r.slot}</div>
                    <div className="nm">{label(r.current_team)}</div>
                    {r.current_team !== r.original_team && <div className="via">via {label(r.original_team)}</div>}
                    <div className="mono" style={{ fontSize: 11, opacity: .7, marginTop: 4 }}>ticket {r.ticket} of {r.pool_total}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {phase && (
            <div className="drum" aria-hidden>
              <div className="drum-box">
                <LotteryBall n={phase === 'tickets' ? null : Number(order[open].slot.split('.')[1]) || null} size={76} />
                <div className="drum-l">{phase === 'names' ? (open >= order.length - 2 ? 'Two envelopes, two teams' : 'That ticket belongs to…') : phase === 'beat' ? `Ticket drawn for pick ${order[open].slot}` : `Drawing for pick ${order[open].slot}`}</div>
                {phase === 'names' ? <div key={who} className="drum-n nm">{who}</div> : <div className={`drum-n ${phase === 'beat' ? 'stop' : ''}`}>{spin}<small> of {order[open].pool_total}</small></div>}
                <div className="drum-bar"><i style={{ animationDuration: `${phase === 'names' ? (open >= order.length - 2 ? PACE.lastNames : PACE.names) : phase === 'beat' ? PACE.beat : PACE.ticket}ms` }} key={phase} /></div>
              </div>
            </div>
          )}
          {done && !reduce && <div className="confetti" aria-hidden>{Array.from({ length: 40 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 10) * 0.12}s`, background: ['#ffbc43', '#f36032', '#8cc3cc', '#007eae', '#fffcf1'][i % 5] }} />)}</div>}
          <div className="stage-go" style={{ marginTop: 22, display: 'flex', gap: 10 }}>
            {!done ? <button className="chip on big" onClick={next} disabled={rolling}>{rolling ? 'Opening…' : (open >= order.length - 2 && order.length >= 2 ? `Open picks ${order[order.length - 2].slot} and ${order[order.length - 1].slot}` : `Open pick ${order[open].slot}`)}</button> : <button className="chip on big" onClick={onClose}>Done</button>}
          </div>
          <div className="mono" style={{ fontSize: 11, opacity: .55, marginTop: 10 }}>Space or Enter opens the next envelope · Esc closes</div>
        </>
      )}
    </div>,
    document.body,
  );
}

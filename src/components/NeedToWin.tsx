// "What you need to win": how far a lineup is from winning (or from its projection), in touchdowns,
// yards, catches and field goals under GLDL scoring, and what each starter still to play would need.
import { shortLabel } from '../lib/model';
import { useState } from 'react';
import { countFor, mixFor, realistic, sideNeed, units, type SideStarter } from '../lib/needToWin';
import { margin, whole } from '../lib/format';

type Target = 'win' | 'big' | 'proj';
export function NeedToWin({ mine, theirs, myName, theirName, scoring, name, dark }: { mine: SideStarter[]; theirs: SideStarter[]; myName: string; theirName: string; scoring: Record<string, number>; name: (pid: string) => string; dark?: boolean }) {
  const [target, setTarget] = useState<Target>('win');
  const [cushion, setCushion] = useState(15);
  const A = sideNeed(mine), B = sideNeed(theirs);
  const left = mine.filter((x) => !x.done);
  if (!left.length) return null;
  const goal = target === 'proj' ? A.finalProj : B.finalProj + (target === 'big' ? cushion : 0) + 0.01;
  const needFromRest = goal - A.now;               // points the remaining starters must score
  const gap = needFromRest - A.remProj;            // compared with what they're projected to score
  const us = units(scoring);
  const first = (s: string) => shortLabel(s);
  const headline = target === 'proj'
    ? `Your starters still to play are projected for ${whole(A.remProj)} more.`
    : gap > 0 ? `You need ${margin(gap)} more than projected to ${target === 'big' ? 'win even if they beat their projection' : 'win'}.`
    : `You’re projected to win by ${margin(-gap)}${target === 'big' ? ' even with their big day' : ''}.`;
  const show = target === 'proj' ? A.remProj : Math.max(0, gap);
  return (
    <section className={`card ntw ${dark ? 'dark' : ''}`}>
      <div className="ntw-h"><h3>What you need to {target === 'proj' ? 'hit your projection' : 'win'}</h3>
        <select aria-label="Goal" value={target} onChange={(e) => setTarget(e.target.value as Target)}><option value="win">To win (they hit projection)</option><option value="big">To win if they beat projection</option><option value="proj">To hit your projection</option></select></div>
      {target === 'big' && <label className="small ntw-c">If {first(theirName)} scores <input type="number" value={cushion} min={0} max={80} onChange={(e) => setCushion(Math.max(0, Number(e.target.value) || 0))} /> over projection</label>}
      <div className="lk-cards three"><div><span>{first(myName)} now</span><b>{whole(A.now)}</b></div><div><span>Still to come (proj.)</span><b>{whole(A.remProj)}</b></div><div><span>{target === 'proj' ? 'Projected final' : `${first(theirName)} final (proj.)`}</span><b>{whole(target === 'proj' ? A.finalProj : goal)}</b></div></div>
      <p className={`ntw-line ${target !== 'proj' && gap > 0 ? 'need' : 'ok'}`}><b>{headline}</b>{target !== 'proj' && <> Your {left.length} starter{left.length === 1 ? '' : 's'} still to play need {margin(Math.max(0, needFromRest))} in all.</>}</p>
      {show > 0 && <>
        <div className="ntw-sub">{target === 'proj' ? 'That’s about' : 'Extra needed, any one of'}</div>
        <div className="ntw-units">{us.filter((u) => left.some((x) => u.pos.includes(x.pos))).map((u) => ({ u, n: countFor(show, u) })).filter((x) => realistic(x.n, x.u)).slice(0, 6).map(({ u, n }) => <div key={u.key}><b>{n.toLocaleString()}</b><span>{n === 1 ? u.one : u.label}</span></div>)}</div>
      </>}
      <div className="ntw-sub">Starter by starter{target !== 'proj' && gap > 0 ? ' (if one player makes it all up)' : ''}</div>
      <div className="ntw-pl">
        {left.map((x) => { const rem = x.proj == null ? null : Math.max(0, x.proj - x.pts); const mix = target !== 'proj' && gap > 0 ? mixFor(gap, x.pos, scoring) : rem ? mixFor(rem, x.pos, scoring) : null; return (
          <div key={x.pid}><span><b>{name(x.pid)}</b><small>{x.pos}{x.pts ? ` · ${whole(x.pts)} so far` : ''} · {rem == null ? 'no projection' : `${whole(rem)} projected to come`}</small></span><em>{mix ? (target !== 'proj' && gap > 0 ? `+${mix}` : mix) : '—'}</em></div>); })}
      </div>
      {B.missing + A.missing > 0 && <p className="small muted">{A.missing + B.missing} starter{A.missing + B.missing === 1 ? ' has' : 's have'} no projection, so {A.missing + B.missing === 1 ? 'he isn’t' : 'they aren’t'} in the projected totals.</p>}
      <p className="small muted">Estimates from Sleeper projections (RotoWire) and this league’s scoring: {us.slice(0, 4).map((u) => `${u.value} per ${u.one}`).join(', ')}. Bonuses and negative plays aren’t counted.</p>
    </section>
  );
}

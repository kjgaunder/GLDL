// How the site talks about a decision, everywhere: what was known that day (good or bad call) kept apart from how it
// turned out. The same five words and colors on drafts, trades, cuts, pickups and lineups.
import type { ReactNode } from 'react';
import type { Verdict } from '../lib/gm';
import { CALL_HOW } from '../lib/decide';

export const VERDICT: Record<Verdict, { label: string; how: string }> = {
  good: { label: 'Good call', how: 'It has turned out better than what he could reasonably have expected.' },
  fair: { label: 'Fair', how: 'In line with what was known that day, and nothing dramatic since.' },
  hindsight: { label: 'Hindsight', how: CALL_HOW.hindsight.replace('before kickoff', 'that day') },
  questionable: { label: 'Questionable', how: 'What was known that day pointed to another reasonable choice.' },
  mistake: { label: 'Mistake', how: 'A clearly better option was there that day.' },
};
export const VerdictTag = ({ v }: { v: Verdict }) => <span className={`vd vd-${v}`} title={VERDICT[v].how}>{VERDICT[v].label}</span>;
export function VerdictKey({ only }: { only?: Verdict[] }) {
  return <details className="emb-how"><summary>What the labels mean</summary><dl className="vd-key">{(only ?? (Object.keys(VERDICT) as Verdict[])).map((v) => <div key={v}><dt><VerdictTag v={v} /></dt><dd>{VERDICT[v].how}</dd></div>)}</dl></details>;
}
/** How sure a number is: a fact, worked out, an estimate, a simulation or a what-if. */
export type Sure = 'fact' | 'calc' | 'est' | 'sim' | 'if' | 'part';
const SURE: Record<Sure, [string, string]> = {
  fact: ['Verified', 'Straight from Sleeper’s records.'], calc: ['Calculated', 'Worked out from Sleeper’s records.'], est: ['Estimated', 'A best estimate, not something that can be known.'],
  sim: ['Simulated', 'From thousands of simulated seasons.'], if: ['What if', 'A season or roster that didn’t happen.'], part: ['Incomplete', 'Some of the history isn’t available.'],
};
export const SureTag = ({ s }: { s: Sure }) => <span className={`sure sure-${s}`} title={SURE[s][1]}>{SURE[s][0]}</span>;

/** Two amounts on one scale, labelled, for "what he got" against "what he gave up". */
export function Versus({ a, b, max, la, lb, fmt = (n) => Math.round(n).toLocaleString('en-US') }: { a: number; b: number; max?: number; la: ReactNode; lb: ReactNode; fmt?: (n: number) => string }) {
  const m = Math.max(1, max ?? 0, a, b);
  return <div className="vsb">{[[la, a, a >= b], [lb, b, b > a]].map(([l, v, w], i) => <div key={i} className={w ? 'on' : ''}><span>{l as ReactNode}</span><i><u style={{ width: `${((v as number) / m) * 100}%` }} /></i><b>{fmt(v as number)}</b></div>)}</div>;
}
/** A big letter grade. */
export const Letter = ({ l, size }: { l: string; size?: 'lg' | 'sm' }) => <b className={`ltr ltr-${l[0].toLowerCase()} ${size ?? ''}`}>{l}</b>;
/** A small scale from −2 to 2 with a dot: where he sits against the league's average (the line in the middle). */
export function Against({ v, label, light }: { v: number; label: string; light?: boolean }) {
  const x = Math.max(-2, Math.min(2, v));
  return <span className={`agn ${light ? 'light' : ''}`} role="img" aria-label={`${label}: ${v > 0.15 ? 'better than' : v < -0.15 ? 'below' : 'about'} the league average`}><i style={{ left: `${50 + Math.min(0, x) * 25}%`, width: `${Math.abs(x) * 25}%` }} className={x >= 0 ? 'up' : 'dn'} /></span>;
}
/** Data freshness and where the numbers come from, in one quiet line. */
export const DataNote = ({ children }: { children: ReactNode }) => <p className="small muted dnote">{children}</p>;

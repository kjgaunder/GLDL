// The Trades line of Home's Your team box: whether trading is open, and the first thing this roster should fix. Loaded on
// its own because it needs every team's player values.
import { Link } from 'react-router-dom';
import { useAssessment } from './Assessment';
import { useTradesOpen } from '../pages/brainData';
import { finderHref } from '../lib/tradeLinks';
import { ordinal } from '../lib/format';
import type { Team } from '../lib/model';

const WORD: Record<string, string> = { QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end' };
export default function YourTrade({ t }: { t: Team }) {
  const A = useAssessment(t), open = useTradesOpen(); if (!A) return <span className="yt-wait">Checking the roster</span>;
  const { row, weak, strong, n } = A, fine = weak.r <= n / 2, build = row.dir.side === 'build', what = weak.k === 'dp' ? `${WORD[weak.p]} depth` : `starting ${WORD[weak.p]}s`, rank = weak.r === n ? 'last in the league' : `${ordinal(weak.r)} of ${n}`;
  const text = build ? `${open ? '' : 'Closed until the Championship is over. '}${row.dir.advice}` : fine ? (open ? 'No weak spot on this roster, so only move for a clear upgrade.' : 'Closed until the Championship is over, and no weak spot to fix.') : open ? `Fix ${what} first (${rank}). ${WORD[strong].charAt(0).toUpperCase()}${WORD[strong].slice(1)}s are the group to trade from.` : `Closed until the Championship is over. The first thing to fix then: ${what}, ${rank}.`;
  return <Link to={build ? finderHref({ team: t.rosterId, mode: 'sell', pos: strong }) : fine ? `/trade-center?team=${t.rosterId}` : finderHref({ team: t.rosterId, mode: 'need', pos: weak.p })}>{text}</Link>;
}

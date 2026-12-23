// One finished week, other ways: the projections at kickoff, each side's best lineup, and both teams healthy, next to what
// really happened. Every row is worked out on its own from the same rosters; none of them is added to another.
import { scoreLine, vsScore } from '../lib/format';
import { useState } from 'react';
import { useInjuries } from '../lib/gmData';
import { taxOf } from '../lib/injuryText';
import { MatchupInjuries } from '../components/Injuries';
import { SureTag, type Sure } from '../components/Calls';
import { lineupScore, type MSide } from './MatchupTabs';
import type { SPlayer } from '../lib/sleeper';
import { shortTeam } from '../lib/model';
import { TeamBadge } from '../components/kit';

export function OtherEndings({ A, B, actual, proj, players, allSlots, season, week, decides }: { A: MSide; B: MSide; actual: [number, number]; proj: [number, number] | null; players?: Record<string, SPlayer>; allSlots: string[]; season: string; week: number; /** false for half of a two-week playoff game */ decides: boolean }) {
  const tax = useInjuries(), [open, setOpen] = useState(false), best = [A, B].map((s) => (players && s.m.players?.length ? lineupScore(s, allSlots, players).optimal : null)), hurt = [A, B].map((s) => taxOf(tax.data, season, s.t.rosterId)?.weeks.find((w) => w.w === week)), out = (hurt[0]?.out.length ?? 0) + (hurt[1]?.out.length ?? 0), n = [A, B].map((s) => shortTeam(s.t.people));
  const rows: { key: string; label: string; s: Sure; v: [number, number] }[] = [{ key: 'real', label: 'What happened', s: 'fact', v: actual }];
  if (proj) rows.push({ key: 'proj', label: 'Projected at kickoff', s: 'est', v: proj });
  if (best[0] != null && best[1] != null) { if (best[0] - actual[0] >= 0.05) rows.push({ key: 'a', label: `${n[0]}’s best lineup`, s: 'if', v: [best[0], actual[1]] }); if (best[1] - actual[1] >= 0.05) rows.push({ key: 'b', label: `${n[1]}’s best lineup`, s: 'if', v: [actual[0], best[1]] }); if (best[0] - actual[0] >= 0.05 && best[1] - actual[1] >= 0.05) rows.push({ key: 'ab', label: 'Both best lineups', s: 'if', v: [best[0], best[1]] }); }
  if (out && hurt[0]?.real != null && hurt[1]?.real != null) rows.push({ key: 'h', label: 'Both teams healthy', s: 'est', v: [hurt[0].healthy[1], hurt[1].healthy[1]] });
  if (rows.length < 3) return null; const won = actual[0] > actual[1] ? 0 : actual[1] > actual[0] ? 1 : -1, flips = rows.slice(1).filter((r) => (r.v[0] > r.v[1] ? 0 : 1) !== won);
  return (
    <section>
      <div className="sechead"><h3>Other ways it could have gone</h3></div>
      <p style={{ margin: '0 0 8px' }}>{won < 0 ? 'It finished level.' : !flips.length ? `${n[won]} wins ${decides ? 'every version of this one' : 'the week in every version'}.` : `${flips.length === 1 ? 'One version goes' : `${flips.length} versions go`} the other way: ${flips.map((f) => f.label.toLowerCase().startsWith('projected') ? 'the projections' : f.key === 'h' ? 'both teams healthy' : f.key === 'ab' ? 'both best lineups' : f.label).join(', ')}.`}</p>
      <div className="card tbl-wrap"><table className="tbl oe"><thead><tr><th>If</th><th className="num"><TeamBadge people={A.t.people} size="sm" /> {n[0]}</th><th className="num"><TeamBadge people={B.t.people} size="sm" /> {n[1]}</th></tr></thead>
        <tbody>{rows.map((r) => { const w = r.v[0] > r.v[1] ? 0 : r.v[1] > r.v[0] ? 1 : -1; return <tr key={r.key} className={r.key !== 'real' && w !== won ? 'flip' : ''}><td>{r.label} <SureTag s={r.s} /></td>{[0, 1].map((i) => <td key={i} className={`num ${w === i ? 'w' : ''}`}>{r.key === 'real' ? scoreLine(r.v[0], r.v[1])[i ? 'b' : 'a'] : vsScore(r.v[i], r.v[1 - i])}</td>)}</tr>; })}</tbody></table></div>
      {out > 0 && <><button type="button" className="linkish" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the injuries' : 'Who was out hurt'}</button>{open && <MatchupInjuries season={season} week={week} a={{ rid: A.t.rosterId, name: n[0] }} b={{ rid: B.t.rosterId, name: n[1] }} />}</>}
    </section>
  );
}

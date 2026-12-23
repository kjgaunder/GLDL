// "How the league picked" on scoreboard cards and the matchup page (Dec 2026), from locked weekly picks.
import { Link } from 'react-router-dom';
import type { GamePicks } from '../lib/leaguePicks';

interface SideLite { rosterId: number; teamName: string }
const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** An upset: the winner was picked by a third of the pickers or fewer, with at least three picks on the game. */
export function upsetNote(g: GamePicks, winner: SideLite | null) {
  if (!winner || g.total < 3) return null;
  const n = g.by.get(winner.rosterId)?.length ?? 0;
  return n / g.total <= 1 / 3 ? `Upset: ${n === 0 ? 'nobody' : `only ${n} of ${g.total}`} picked ${winner.teamName}` : null;
}

/** One line under a scoreboard card: the split, as counts and a bar. */
export function PicksLine({ picks, a, b, winner }: { picks: Map<string, GamePicks> | null; a: SideLite; b: SideLite; winner?: SideLite | null }) {
  const g = picks?.get(key(a.rosterId, b.rosterId));
  if (!g) return null;
  const na = g.by.get(a.rosterId)?.length ?? 0, nb = g.by.get(b.rosterId)?.length ?? 0;
  const up = upsetNote(g, winner ?? null);
  const won = winner ? g.by.get(winner.rosterId)?.length ?? 0 : 0;
  return (
    <div className="lp-line" aria-label={`League picks: ${na} for ${a.teamName}, ${nb} for ${b.teamName}${up ? `. ${up}` : ''}`} title={up ?? undefined}>
      <b>{na}</b>
      <span className="lp-mid"><span className={`lp-lab ${up ? 'up' : ''}`}>{up ? `Upset · ${won} of ${g.total} picked it` : 'League picks'}</span><span className="lp-bar" aria-hidden="true"><i style={{ width: `${g.total ? (na / g.total) * 100 : 50}%` }} /></span></span>
      <b>{nb}</b>
    </div>
  );
}

/** The matchup page card: who picked each side, by name. */
export function LeaguePicksCard({ picks, a, b, winner, week }: { picks: Map<string, GamePicks> | null; a: SideLite; b: SideLite; winner?: SideLite | null; week: number }) {
  const g = picks?.get(key(a.rosterId, b.rosterId));
  if (!g) return null;
  const side = (s: SideLite) => { const names = g.by.get(s.rosterId) ?? []; return (
    <div className={`lp-side ${winner && winner.rosterId === s.rosterId ? 'won' : ''}`}>
      <b>{names.length}</b><span className="lp-team">{s.teamName}</span>
      <span className="small muted">{names.length ? names.join(', ') : 'Nobody'}</span>
    </div>
  ); };
  const up = upsetNote(g, winner ?? null);
  return (
    <section className="card pad lp-card">
      <div className="ms-head"><h3>How the league picked</h3><Link className="eyebrow" to={`/picks?w=${week}`}>Weekly picks ›</Link></div>
      <div className="lp-sides">{side(a)}{side(b)}</div>
      <p className="small" style={{ margin: '6px 0 0' }}>{up ? <b>{up}.</b> : `${g.total} ${g.total === 1 ? 'owner' : 'owners'} picked this game before kickoff.`}</p>
    </section>
  );
}

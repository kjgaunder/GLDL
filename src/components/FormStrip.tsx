// Form strips (Dec 2026 refinement): a team's season as a row of results, and a player's recent GLDL weeks, at the
// top of their pages. Each square opens the game; nothing shows for a week that hasn't been played.
import { Link } from 'react-router-dom';
import { gameHref } from '../lib/games';
import { scorePair } from '../lib/format';
import { teamPeopleLabel, type Game, type Team } from '../lib/model';
import type { WeekRoster } from '../lib/moves';

export function TeamForm({ t, games }: { t: Team; games: Game[] }) {
  const mine = games.filter((g) => g.season === t.season && g.weeks.length >= 1 && (g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId) && g.state !== 'tbd').sort((a, b) => a.weeks[0] - b.weeks[0]);
  if (!mine.length) return null;
  const run = (() => { let n = 0, kind = ''; for (const g of [...mine].reverse()) { if (!g.final) continue; const me = g.a.rosterId === t.rosterId ? g.a : g.b, op = me === g.a ? g.b : g.a; const r = me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T'; if (!kind) kind = r; if (r !== kind) break; n++; } return n >= 2 ? `${kind}${n}` : null; })();
  return (
    <section className="form-strip" aria-label={`${t.season} results`}>
      <div className="form-h"><b>{t.season} form</b>{run && <span className={`form-run ${run[0]}`}>{run[0] === 'W' ? `${run.slice(1)} straight wins` : run[0] === 'L' ? `${run.slice(1)} straight losses` : 'Ties'}</span>}</div>
      <ol>
        {mine.map((g) => {
          const me = g.a.rosterId === t.rosterId ? g.a : g.b, op = me === g.a ? g.b : g.a;
          const r = !g.final ? (g.state === 'live' ? 'live' : 'next') : me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T';
          const sl = g.final || g.state === 'live' ? scorePair(me.points, op.points) : null;
          const wk = g.weeks.join('–');
          const what = `${g.type !== 'regular' ? `${g.label ?? 'Playoffs'}, ` : ''}Week ${wk}: ${r === 'next' ? 'next' : r === 'live' ? 'live' : r === 'W' ? 'won' : r === 'L' ? 'lost' : 'tied'}${sl ? ` ${sl}` : ''} vs ${teamPeopleLabel(op.people)}`;
          return (
            <li key={g.id} className={`fs-${r} ${g.type !== 'regular' ? 'post' : ''}`}>
              <Link to={gameHref(g)} title={what} aria-label={what}><b>{r === 'next' ? '·' : r === 'live' ? '•' : r}</b><small>{g.type !== 'regular' ? 'P' : ''}{wk}</small></Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** A player's last GLDL weeks while on a roster: points, solid when he started, outlined on the bench. */
export function PlayerRecent({ pid, wr, season, rosterName }: { pid: string; wr: WeekRoster[]; season: string; rosterName: (season: string, rid: number) => string }) {
  const weeks = wr.filter((w) => w.season === season && w.players.includes(pid)).sort((a, b) => a.week - b.week).slice(-10);
  if (weeks.length < 2) return null;
  const pts = weeks.map((w) => w.pp[pid] ?? 0);
  const max = Math.max(1, ...pts), lo = Math.min(0, ...pts), span = max - lo, zero = (-lo / span) * 100; // a defense can score below zero: those bars hang under the line
  const starts = weeks.filter((w) => w.starters.includes(pid)).length;
  const avg = pts.reduce((a, b) => a + b, 0) / pts.length;
  return (
    <section className="form-strip pr" aria-label={`${season} GLDL weeks`}>
      <div className="form-h"><b>Last {weeks.length} GLDL weeks</b><span className="small muted">{starts} start{starts === 1 ? '' : 's'} · {avg.toFixed(1)} a week</span></div>
      <ol className="pr-bars">
        {weeks.map((w, i) => {
          const s = w.starters.includes(pid);
          const label = `${season} Week ${w.week}: ${pts[i].toFixed(1)} points, ${s ? 'started' : 'on the bench'} for ${rosterName(season, w.roster)}`;
          return <li key={w.week} className={s ? 'st' : 'bn'} title={label} aria-label={label}><span className="pr-plot">{lo < 0 && <u style={{ bottom: `${zero}%` }} />}<i className={pts[i] < 0 ? 'neg' : undefined} style={{ height: `${Math.max(3, (Math.abs(pts[i]) / span) * 100)}%`, bottom: `${pts[i] < 0 ? zero - (Math.abs(pts[i]) / span) * 100 : zero}%` }} /></span><em>{Math.round(pts[i])}</em><small>{w.week}</small></li>;
        })}
      </ol>
      <div className="small muted">Solid: started · outlined: on the bench</div>
    </section>
  );
}

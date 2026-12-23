// Who can still win it: once the playoffs are down to four teams, each one's chance at the title (lib/titleChance, the same
// numbers as the Your team box on Home).
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { useHomeWeek } from '../pages/homeWeek';
import { titleRace } from '../lib/titleChance';
import { shortTeam, type SeasonData, type SeasonGames } from '../lib/model';
import { chance } from '../lib/playoffOdds';
import { TeamBadge, teamColor } from './kit';

export function TitleRace() {
  const { current, games, week } = useLeague();
  return current.data && games.data && week ? <Race cur={current.data} sg={games.data} week={week} /> : null;
}
function Race({ cur, sg, week }: { cur: SeasonData; sg: SeasonGames; week: number }) {
  const l = titleRace(useHomeWeek(cur, sg, week).games), [me] = useMyPerson(); if (!l.length) return null;
  const top = l[0].pct;
  return (
    <section>
      <div className="sechead"><h2>Who wins it</h2><Link className="small" to="/league?tab=bracket">The bracket ›</Link></div>
      <ul className="tlr">{l.map((x) => <li key={x.t.key} className={me && x.t.people.includes(me) ? 'me' : ''}><TeamBadge people={x.t.people} size="sm" /><b>{shortTeam(x.t.people)}</b><i aria-hidden="true"><u style={{ width: `${Math.max(2, (x.pct / top) * 100)}%`, background: teamColor(x.t.people) }} /></i><em>{chance(x.pct)}</em>{x.reach < 1 && <small>{chance(x.reach)} to reach the Championship</small>}</li>)}</ul>
      <p className="small muted">From this week’s projections{l.length > 2 ? ', against whoever would be waiting in the Championship' : ''}. It moves as players finish.</p>
    </section>
  );
}

// A season's other lives, for its history page, the standings and the luck page: what the schedule and injuries did to it,
// in a few lines that open the full simulations.
import { Link } from 'react-router-dom';
import { sharedTitle } from '../lib/coChamps';
import { mShort, useInjuries, useUniverse } from '../lib/gmData';
import { useAll, usePlayers } from '../pages/exploreData';
import { playerName } from '../lib/allData';
import { pctOf, uniFacts } from '../lib/universeText';
import { shortPeople } from '../lib/model';
import { SureTag } from './Calls';

const useName = (season: string) => { const all = useAll(), sd = all.data?.seasons.find((s) => s.season === season); return (rid: string) => { const t = sd?.teams.find((x) => String(x.rosterId) === rid); return t ? shortPeople(t.people) : `Team ${rid}`; }; };

export function SeasonAgain({ season }: { season: string }) {
  const u = useUniverse(season).data, J = useInjuries().data?.seasons.find((s) => s.season === season), name = useName(season), P = usePlayers().data; if (!u) return null;
  const f = uniFacts(u, name).slice(0, 4), ch = u.champion ? u.teams.find((t) => t.id === u.champion) : null, hurt = J ? [...J.teams].sort((a, b) => b.cost - a.cost)[0] : null, big = hurt ? [...hurt.spells].sort((a, b) => b.cost - a.cost)[0] : null, healthyChamp = J?.all.champion != null && u.champion && String(J.all.champion) !== u.champion ? String(J.all.champion) : null, inst = healthyChamp && !sharedTitle(season, healthyChamp) ? name(healthyChamp) : null, alone = healthyChamp && sharedTitle(season, healthyChamp) ? name(healthyChamp) : null;
  return (
    <section>
      <div className="sechead"><h2>If it were played again</h2><SureTag s="sim" /></div>
      <ul className="uf">{ch && !f.some((x) => x.kind === 'champ') && <li><span>{name(ch.id)} won it, and {ch.ti === u.sims ? 'wins it under every schedule we tried' : `would have in ${pctOf(ch.ti, u.sims)} of the schedules the season could have had`}.</span></li>}{f.map((x) => <li key={x.kind + x.rid}><span>{x.text}</span></li>)}{hurt && hurt.cost >= 40 && big && <li><span>Injuries hit {mShort(hurt.m)} hardest: about {Math.round(hurt.cost)} points, {Math.round(big.cost)} of them from losing {playerName(P, big.pid)}.</span></li>}{inst && <li><span>With nobody hurt anywhere, {inst} most likely wins the title instead.</span></li>}{alone && <li><span>With nobody hurt anywhere, {alone} most likely wins the final too. The {season} title is shared either way.</span></li>}</ul>
      <div className="alts-acts"><Link className="btn" to={`/explore/whatif-rosters?tab=alt&season=${season}`}>Play it again</Link><Link className="btn ghost" to={`/teams?tab=injuries&season=${season}`}>Injuries that season</Link></div>
    </section>
  );
}
/** The season's biggest schedule story in one line. */
export function ScheduleNote({ season, rid }: { season: string; /** only this team's */ rid?: number }) {
  const u = useUniverse(season).data, name = useName(season), f = u ? uniFacts(u, name).filter((x) => rid == null || x.rid === String(rid))[0] : null; if (!f) return null;
  return <Link className="card pad lookb" to={`/explore/whatif-rosters?tab=alt&season=${season}`}><span>The schedule’s part in it</span><p style={{ margin: '3px 0 0', fontSize: 16 }}>{f.text}</p></Link>;
}

// Next season's opponents, from this season's Week 14 standings: one team at a time (yours first) and every rival pair.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { shortTeam, standings, type Game, type SeasonData } from '../lib/model';
import { expectedOpponents } from '../lib/expectedOpponents';
import { ordinal, plural } from '../lib/format';
import { verb } from '../lib/pronoun';
import { Fold, TeamBadge, TeamPick } from '../components/kit';

/** Labeled expected until officials generate the schedule. */
export function ExpectedOpponents({ cur, games, nextSeason }: { cur: SeasonData; games: Game[]; nextSeason: string }) {
  const [me] = useMyPerson(), [pick, setPick] = useState<number | null>(null);
  if (!cur.teams.some((t) => t.division)) return null;
  const reg = games.filter((g) => g.type === 'regular' && g.final), lastWk = Math.max(0, ...reg.map((g) => g.weeks[0])), final = lastWk >= (cur.league.settings.playoff_week_start || 15) - 1;
  const [d1, d2] = standings(cur.teams, reg).divs.map((d) => d.map((r) => r.team.key)), rows = expectedOpponents(d1, d2), t = (k: string) => cur.teams.find((x) => x.key === k)!;
  const team = cur.teams.find((x) => x.rosterId === pick) ?? cur.teams.find((x) => me && x.people.includes(me as never)) ?? t(rows[0].team), R = rows.find((r) => r.team === team.key)!;
  const chip = (k: string, note?: string) => <li key={k}><TeamBadge people={t(k).people} size="sm" /><b>{shortTeam(t(k).people)}</b>{note && <small>{note}</small>}</li>;
  return (
    <section>
      <div className="sechead"><h2>{nextSeason} opponents</h2><span className="tag tent"> expected</span></div>
      <TeamPick teams={cur.teams} on={(x) => x.rosterId === team.rosterId} pick={(x) => setPick(x.rosterId)} />
      <p>{shortTeam(team.people)} {verb(team.people, 'plays', 'play')} {plural(R.games, 'game')}: five teams twice and four once.</p>
      <div className="xop"><div><h3>Twice</h3><ul>{chip(R.rival, 'rival, Week 1')}{R.divisionOpps.map((k) => chip(k))}</ul></div><div><h3>Once</h3><ul>{R.others.map((k) => chip(k))}</ul></div></div>
      <h3 className="gm-h">Every rival pair</h3>
      <div className="hrs">{rows.filter((r) => r.division === 1).map((r) => <div key={r.team} className="hr"><span className="hr-l">{ordinal(r.seed)} seeds</span><span className="hr-g two"><TeamBadge people={t(r.team).people} size="sm" /><b>{shortTeam(t(r.team).people)}</b><b className="r">{shortTeam(t(r.rival).people)}</b><TeamBadge people={t(r.rival).people} size="sm" /></span></div>)}</div>
      <Fold>From the {cur.season} standings {final ? 'at the end of Week 14' : `through Week ${lastWk}, so not final yet`}, under <Link to="/rules/C2">C2–C3</Link>: the four other teams in the division twice, the same seed from the other division twice (Week 1 is Rivalry Week), everyone else once. Weeks 2–14 are drawn at random with at least three weeks between meetings, so the dates aren’t known until officials build the schedule.</Fold>
    </section>
  );
}

/** Same, reading the current season from the league context. */
export function ExpectedFromLeague() {
  const { current, games } = useLeague();
  if (!current.data || !games.data) return null;
  return <ExpectedOpponents cur={current.data} games={games.data.games} nextSeason={String(Number(current.data.season) + 1)} />;
}

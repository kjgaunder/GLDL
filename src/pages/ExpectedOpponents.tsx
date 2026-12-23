import { plural } from '../lib/format';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { standings, type SeasonData, type Game } from '../lib/model';
import { expectedOpponents } from '../lib/expectedOpponents';
import { DIVISIONS } from '../data/league';
import { TeamBadge } from '../components/kit';
import { teamPeopleLabel } from '../lib/model';

/** Next season's opponents from this season's Week 14 standings. Labeled expected until officials generate the schedule. */
export function ExpectedOpponents({ cur, games, nextSeason }: { cur: SeasonData; games: Game[]; nextSeason: string }) {
  if (!cur.teams.some((t) => t.division)) return null;
  const reg = games.filter((g) => g.type === 'regular' && g.final);
  const lastWk = Math.max(0, ...reg.map((g) => g.weeks[0]));
  const st = standings(cur.teams, reg);
  const [d1, d2] = st.divs.map((d) => d.map((r) => r.team.key));
  const rows = expectedOpponents(d1, d2);
  const t = (k: string) => cur.teams.find((x) => x.key === k)!;
  const nm = (k: string) => teamPeopleLabel(t(k).people);
  const final = lastWk >= (cur.league.settings.playoff_week_start || 15) - 1;
  return (
    <section>
      <div className="sechead"><h2>{nextSeason} opponents</h2><span className="tag tent"> expected</span></div>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
        From {cur.season} standings {final ? 'at the end of Week 14' : `through Week ${lastWk} (not final yet)`} under <Link to="/rules/C2">C2–C3</Link>: four division opponents twice, the same-seed rival from the other division twice (Week 1 is Rivalry Week), and the other four teams once — 14 games. Weeks 2–14 are drawn randomly with at least three weeks between meetings, so dates aren’t known until officials generate the schedule.
      </p>
      <div className="exp-grid">
        {rows.map((r) => (
          <div key={r.team} className="card pad">
            <div className="who"><TeamBadge people={t(r.team).people} size="sm" /><b>{nm(r.team)}</b></div>
            <div className="muted" style={{ fontSize: 12 }}>{DIVISIONS[r.division - 1]?.name} · seed {r.seed} · {plural(r.games, 'game')}</div>
            <div style={{ fontSize: 13, marginTop: 6 }}><span className="eyebrow">Week 1 rival ×2</span><div><b>{nm(r.rival)}</b></div></div>
            <div style={{ fontSize: 13, marginTop: 4 }}><span className="eyebrow">Division ×2</span><div>{r.divisionOpps.map(nm).join(', ')}</div></div>
            <div style={{ fontSize: 13, marginTop: 4 }}><span className="eyebrow">Once</span><div>{r.others.map(nm).join(', ')}</div></div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Same, reading the current season from the league context. */
export function ExpectedFromLeague() {
  const { current, games } = useLeague();
  if (!current.data || !games.data) return null;
  return <ExpectedOpponents cur={current.data} games={games.data.games} nextSeason={String(Number(current.data.season) + 1)} />;
}

import { known, liveParams } from '../lib/query';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { WeekGames, WeeklyAwards } from './HomeParts';
import { StandingsTables } from './League';
import { WeeklyGrid } from './SeasonReview';
import { DIVISIONAL_FROM, type Game, type SeasonData, type SeasonGames } from '../lib/model';
import { useAll } from './exploreData';

/** Every week of every Sleeper season: scoreboards, week facts, awards, standings as of that week. */
export default function Scores() {
  const { current, games, week: nowWeek } = useLeague();
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const seasons = all.data?.seasons.map((s) => s.season) ?? (current.data ? [current.data.season] : []);
  const season = known(sp.get('season'), all.data?.seasons.map((s) => s.season)) ?? current.data?.season ?? seasons[0];
  const isCur = season === current.data?.season;
  const sd: SeasonData | undefined = isCur ? current.data : all.data?.seasons.find((s) => s.season === season);
  const sg: SeasonGames | undefined = isCur ? games.data : all.data?.raw[season ?? ''];
  const curWeek = isCur ? nowWeek : 99;
  // weeks Sleeper has posted, plus playoff weeks whose games last week's results already set (shown as anticipated)
  const weeksWithData = sg ? [...new Set([...Object.keys(sg.raw).map(Number).filter((w) => (sg.raw[w] ?? []).some((m) => m.matchup_id != null)), ...sg.games.filter((g) => g.state !== 'tbd').flatMap((g) => g.weeks)])].sort((a, b) => a - b) : [];
  const playable = weeksWithData.filter((w) => w <= 17); // the weeks still to come too: who plays whom is known
  // the current week by default (live or upcoming); past seasons open on their last week
  const def = (isCur && playable.includes(curWeek) ? curWeek : playable[playable.length - 1]) ?? 1;
  const asked = Number(sp.get('week') ?? def), week = playable.length && !playable.includes(asked) ? def : asked;
  const set = (k: string, v: string) => setSp((prev) => { const n = liveParams(prev); n.set(k, v); if (k === 'season') n.delete('week'); return n; }, { replace: true });
  const reg = sg?.regularWeeks ?? 14;

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Every week since 2022</div><h1>Games</h1></div><DataStatus states={[current, games, all]} /></div>
      {!sd || !sg ? <><div style={{ height: 10 }} /><Skeleton rows={6} /></> : (
        <>
          <div className="wkpick">
            <select className="wk-s" aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}>{seasons.map((s) => <option key={s}>{s}</option>)}</select>
            <button className="chip" aria-label="Previous week" disabled={playable.indexOf(week) <= 0} onClick={() => set('week', String(playable[playable.indexOf(week) - 1]))}>‹</button>
            <select aria-label="Week" value={week} onChange={(e) => set('week', e.target.value)}>
              {playable.map((w) => <option key={w} value={w}>{wkLabel(w, reg, season)}</option>)}
            </select>
            <button className="chip" aria-label="Next week" disabled={playable.indexOf(week) >= playable.length - 1} onClick={() => set('week', String(playable[playable.indexOf(week) + 1]))}>›</button>
          </div>
          {/* 4.2: a finished week links straight to its recap; the rows above already carry LIVE, Start or sit and Picks */}
          {(week < curWeek || !isCur) && <nav className="wk-go" aria-label={`Week ${week}`}><Link to={`/league/around?tab=recap&season=${season}&recap-week=${week}`}>Week {week} recap<small>League Wrap, awards, lineup calls</small></Link></nav>}
          <div className="grid g2" style={{ marginTop: 6 }}>
            <div>
              <WeekGames cur={sd} sg={sg} week={curWeek} sel={week} title={`${season} · ${week > reg ? `Playoffs, Week ${week}` : `Week ${week}`}`} labels={sg.games} summary />
              {week <= reg && week < curWeek && (
                <details className="emb-how">
                  <summary>Standings after Week {week}</summary>
                  {(() => { const gs = sg.games.filter((g) => g.type === 'regular' && g.final && g.weeks[0] <= week); return <StandingsTables cur={asOf(sd, gs)} games={gs} compact />; })()}
                </details>
              )}
            </div>
            <aside className="grid" style={{ alignContent: 'start' }}>
              {(week < curWeek || !isCur) && <WeeklyAwards cur={sd} sg={sg} week={week} />}
            </aside>
          </div>
          <details className="emb-how">
            <summary>Every score of {season}, team by week</summary>
            <WeeklyGrid sd={sd} games={sg.games.filter((g) => g.type === 'regular')} raw={sg.raw} />
          </details>
        </>
      )}
    </>
  );
}

/** The season as it stood after the given games: records and points recomputed. */
export function asOf(sd: SeasonData, gs: Game[]): SeasonData {
  return { ...sd, teams: sd.teams.map((t) => {
    let wins = 0, losses = 0, ties = 0, pf = 0, pa = 0;
    for (const g of gs) {
      const me = g.a.key === t.key ? g.a : g.b.key === t.key ? g.b : null; if (!me) continue;
      const op = me === g.a ? g.b : g.a;
      pf += me.points; pa += op.points;
      if (me.points > op.points) wins++; else if (me.points < op.points) losses++; else ties++;
    }
    return { ...t, wins, losses, ties, pf: Math.round(pf * 100) / 100, pa: Math.round(pa * 100) / 100 };
  }) };
}


const wkLabel = (w: number, reg: number, season: string) => {
  if (w <= reg) return `Week ${w}${w === 1 && Number(season) >= 2026 ? ' · Rivalry Week' : ''}`;
  const r = w - reg;
  return Number(season) >= DIVISIONAL_FROM ? `Week ${w} · ${['Wild Card', 'Semifinals', 'Championship'][r - 1] ?? 'Playoffs'}` : `Week ${w} · Playoffs (round ${Math.ceil(r / 2)})`;
};

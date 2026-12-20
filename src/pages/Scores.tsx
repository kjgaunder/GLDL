import { useSearchParams, Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAll } from './exploreData';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { WeekGames, WeeklyAwards } from './HomeParts';
import { StandingsTables } from './League';
import type { Game, SeasonData, SeasonGames } from '../lib/model';

/** Every week of every Sleeper season: scoreboards, week facts, awards, standings as of that week. */
export default function Scores() {
  const { current, games, week: nowWeek } = useLeague();
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const seasons = all.data?.seasons.map((s) => s.season) ?? (current.data ? [current.data.season] : []);
  const season = sp.get('season') ?? current.data?.season ?? seasons[0];
  const isCur = season === current.data?.season;
  const sd: SeasonData | undefined = isCur ? current.data : all.data?.seasons.find((s) => s.season === season);
  const sg: SeasonGames | undefined = isCur ? games.data : all.data?.raw[season ?? ''];
  const curWeek = isCur ? nowWeek : 99;
  const weeksWithData = sg ? Object.keys(sg.raw).map(Number).filter((w) => (sg.raw[w] ?? []).some((m) => m.matchup_id != null)).sort((a, b) => a - b) : [];
  const playable = weeksWithData.filter((w) => w <= Math.min(curWeek, 17));
  const def = playable.filter((w) => w < curWeek || !isCur).pop() ?? playable[playable.length - 1] ?? 1;
  const week = Number(sp.get('week') ?? def);
  const set = (k: string, v: string) => setSp((prev) => { const n = new URLSearchParams(prev); n.set(k, v); if (k === 'season') n.delete('week'); return n; }, { replace: true });
  const reg = sg?.regularWeeks ?? 14;

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Every week since 2022</div><h1>Scores</h1></div><DataStatus states={[current, games, all]} /></div>
      <div className="chips" role="tablist" aria-label="Season">{seasons.map((s) => <button key={s} role="tab" aria-selected={s === season} className={`chip ${s === season ? 'on' : ''}`} onClick={() => set('season', s)}>{s}</button>)}</div>
      {!sd || !sg ? <><div style={{ height: 10 }} /><Skeleton rows={6} /></> : (
        <>
          <div className="weeksel" role="tablist" aria-label="Week" style={{ marginTop: 8 }}>
            {playable.map((w) => <button key={w} role="tab" aria-selected={w === week} className={`chip ${w === week ? 'on' : ''} ${w > reg ? 'po' : ''}`} onClick={() => set('week', String(w))}>{w > reg ? `P${w - reg}` : `Wk ${w}`}</button>)}
          </div>
          <div className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>P = playoff weeks. Two-week finals show each week’s half here; the bracket on <Link to={`/explore/season/${season}`}>the season page</Link> has the totals.</div>
          <div className="grid g2" style={{ marginTop: 6 }}>
            <div>
              <WeekGames cur={sd} sg={sg} week={curWeek} sel={week} title={`${season} · ${week > reg ? `Playoffs, Week ${week}` : `Week ${week}`}`} labels={sg.games} summary />
              {week <= reg && (
                <section>
                  <div className="sechead"><h2>Standings after Week {week}</h2></div>
                  {(() => { const gs = sg.games.filter((g) => g.type === 'regular' && g.final && g.weeks[0] <= week); return <StandingsTables cur={asOf(sd, gs)} games={gs} compact />; })()}
                  <p className="muted" style={{ fontSize: 12 }}>Records and points rebuilt from game results through Week {week}.</p>
                </section>
              )}
            </div>
            <aside className="grid" style={{ alignContent: 'start' }}>
              {week < curWeek || !isCur ? <WeeklyAwards cur={sd} sg={sg} week={week} /> : <div className="card pad muted">Awards post once Week {week} is final.</div>}
            </aside>
          </div>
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

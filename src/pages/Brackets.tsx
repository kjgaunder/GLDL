import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAll } from './exploreData';
import { DIVISIONAL_FROM, type SeasonData, type SeasonGames } from '../lib/model';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { PastBrackets, PlayoffBrackets } from './Home';
import { payouts } from '../data/seasonRules';

/** Every season's postseason, in the format that season actually used. */
export default function Brackets() {
  const { current, games, week } = useLeague();
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const seasons = all.data?.seasons.map((s) => s.season) ?? (current.data ? [current.data.season] : []);
  const season = sp.get('season') ?? current.data?.season ?? seasons[0];
  const isCur = season === current.data?.season;
  const sd: SeasonData | undefined = isCur ? current.data : all.data?.seasons.find((s) => s.season === season);
  const sg: SeasonGames | undefined = isCur ? games.data : all.data?.raw[season ?? ''];
  const pay = season ? payouts(season) : null;
  const start = sd?.league.settings.playoff_week_start || 15;
  const started = !isCur || week >= start;
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Postseason</div><h1>Brackets</h1></div><DataStatus states={[current, all]} /></div>
      <div className="chips" role="tablist" aria-label="Season">{seasons.map((s) => <button key={s} role="tab" aria-selected={s === season} className={`chip ${s === season ? 'on' : ''}`} onClick={() => setSp({ season: s }, { replace: true })}>{s}</button>)}</div>
      {season && <p className="muted" style={{ fontSize: 13.5 }}>
        {Number(season) >= DIVISIONAL_FROM
          ? <>Six-team divisional playoff (<Link to="/rules/F1">F1–F2</Link>): each division winner gets a bye, seeds 2 and 3 play a Wild Card, and the division winners meet in the Championship. Seeds 4 and 5 go to the Toilet Bowl, whose loser finishes last.</>
          : <>Four-team playoff with two-week matchups (2024 rulebook III.3–III.4). The losers bracket set the next draft lottery order.</>}
        {pay && <> Payouts: champion {pay.champion}, runner-up {pay.runnerUp}, third place {pay.third} ({pay.source}).</>}
        {season === '2021' && ' 2021 was played before the league moved to Sleeper; only the champion is recorded.'}
      </p>}
      {!sd || !sg ? (season === '2021' ? <div className="card empty">No bracket data for 2021.</div> : <Skeleton rows={6} />)
        : !started ? <div className="card empty">The {season} postseason starts in Week {start}. The bracket fills in as seeds are set.</div>
        : Number(season) >= DIVISIONAL_FROM ? <PlayoffBrackets cur={sd} sg={sg} week={isCur ? week : 99} />
        : <PastBrackets games={sg.games.filter((g) => g.type !== 'regular')} season={season} />}
    </>
  );
}

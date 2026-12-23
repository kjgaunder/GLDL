// Clinch tracker for one team during the last weeks of the regular season: playoff share, clinched or
// eliminated, and what clinches or eliminates them next week. Hidden at other times.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { regularWeeks, teamPeopleLabel, type Game, type SeasonData, shortLabel } from '../lib/model';
import { analyze, raceLines } from '../lib/playoffPicture';
import { chance, lastWeekDone, oddsAfter, oddsView, proofsAfter } from '../lib/playoffOdds';

export const TRACK_WEEKS = 4;

export function ClinchTracker({ sd, games, teamKey, title, bare }: { sd: SeasonData; games: Game[]; teamKey: string; title?: string; /** inside Home's Your week box: no card of its own */ bare?: boolean }) {
  const data = useMemo(() => {
    const wk = lastWeekDone(sd, games), left = regularWeeks(sd.league) - wk; if (left <= 0 || left > TRACK_WEEKS) return null;
    const v = oddsView(sd, games, wk); if (!v.remaining.length || v.remaining.length > 16) return null;
    return { pic: analyze(v.teams, v.played, v.remaining, v.cut, v.byeCut, v.h2h), share: oddsAfter(sd, games, wk).get(teamKey)?.playoff ?? 0, proof: proofsAfter(sd, games, wk), byeCut: v.byeCut, left, div: v.teams.find((t) => t.key === teamKey)?.div };
  }, [sd, games, teamKey]);
  if (!data) return null;
  const t = sd.teams.find((x) => x.key === teamKey); if (!t) return null;
  const nm = (k: string) => teamPeopleLabel(sd.teams.find((x) => x.key === k)!.people);
  const short = t.people.length > 1 ? nm(teamKey) : shortLabel(nm(teamKey));
  const pr = data.proof.get(teamKey);
  const L = raceLines(data.pic, teamKey, nm, short, data.byeCut);
  const status = pr === 'clinched-bye' ? 'Clinched the bye' : pr === 'clinched' ? 'Clinched a playoff spot' : pr === 'eliminated' ? 'Eliminated' : `${chance(data.share)} to make the playoffs`;
  const tone = pr?.startsWith('clinched') ? 'good' : pr === 'eliminated' ? 'bad' : '';
  return (
    <section className={bare ? `ct ct-bare ${tone}` : `card ct ${tone}`}>
      <div className="ct-top"><span className="eyebrow">{title ?? 'Playoff race'} · {data.left} week{data.left === 1 ? '' : 's'} left</span><Link to={`/league?tab=picture&season=${sd.season}&team=${teamKey}${data.div ? `&div=${data.div}` : ''}`} className="small">Who to root for ›</Link></div>
      <b className="ct-status">{status}</b>
      {L && !L.already && <ul>{[L.clinch, L.bye, L.elim].filter(Boolean).map((x) => <li key={x}>{x}</li>)}{!L.clinch && !L.elim && <li>{short}’s spot won’t be settled in Week {L.week}.</li>}</ul>}
    </section>
  );
}

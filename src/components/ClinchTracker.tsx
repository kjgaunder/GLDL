// Clinch tracker for one team during the last weeks of the regular season: playoff share, clinched or
// eliminated, and what clinches or eliminates them next week. Hidden at other times.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { pairWeek, regularWeeks, teamPeopleLabel, DIVISIONAL_FROM, type Game, type SeasonData } from '../lib/model';
import type { SMatchup } from '../lib/sleeper';
import { analyze, raceLines } from '../lib/playoffPicture';
import { proveStatus, type OTeam, type Played, type Remaining } from '../lib/odds';
import { rulesForSeason } from '../data/seasonRules';

export const TRACK_WEEKS = 4;

export function ClinchTracker({ sd, games, raw, teamKey, title, bare }: { sd: SeasonData; games: Game[]; raw: Record<number, SMatchup[]>; teamKey: string; title?: string; /** inside Home's Your week box: no card of its own */ bare?: boolean }) {
  const data = useMemo(() => {
    const regW = regularWeeks(sd.league);
    const done = games.filter((g) => g.type === 'regular' && g.final);
    const lastDone = Math.max(0, ...done.map((g) => g.weeks[0]));
    const left = regW - lastDone;
    if (left <= 0 || left > TRACK_WEEKS) return null;
    const remaining: Remaining[] = [];
    for (let w = lastDone + 1; w <= regW; w++) for (const p of pairWeek(sd, w, raw[w] ?? [])) remaining.push({ a: p.a.key, b: p.b.key, week: w });
    if (!remaining.length || remaining.length > 16) return null;
    const divisional = Number(sd.season) >= DIVISIONAL_FROM;
    const cut = divisional ? 3 : sd.league.settings.playoff_teams || 4, byeCut = divisional ? 1 : 0;
    const h2h = rulesForSeason(sd.season).headToHead;
    const teams: OTeam[] = sd.teams.map((t) => ({ key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: 100, sd: 20 }));
    const played: Played[] = done.map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
    const pic = analyze(teams, played, remaining, cut, byeCut, h2h);
    const proof = proveStatus(teams, played, remaining, cut, byeCut, h2h);
    return { pic, proof, byeCut, left, div: teams.find((t) => t.key === teamKey)?.div };
  }, [sd, games, raw, teamKey]);
  if (!data) return null;
  const t = sd.teams.find((x) => x.key === teamKey); if (!t) return null;
  const nm = (k: string) => teamPeopleLabel(sd.teams.find((x) => x.key === k)!.people);
  const short = t.people.length > 1 ? nm(teamKey) : nm(teamKey).split(' ')[0];
  const share = data.pic.share.get(teamKey) ?? 0;
  const pr = data.proof.get(teamKey);
  const L = raceLines(data.pic, teamKey, nm, short, data.byeCut);
  const status = pr === 'clinched-bye' ? 'Clinched the bye' : pr === 'clinched' ? 'Clinched a playoff spot' : pr === 'eliminated' ? 'Eliminated' : `In the playoffs in ${Math.round(share * 100)}% of outcomes`;
  const tone = pr?.startsWith('clinched') ? 'good' : pr === 'eliminated' ? 'bad' : '';
  return (
    <section className={bare ? `ct ct-bare ${tone}` : `card ct ${tone}`}>
      <div className="ct-top"><span className="eyebrow">{title ?? 'Playoff race'} · {data.left} week{data.left === 1 ? '' : 's'} left</span><Link to={`/league?tab=picture&season=${sd.season}&team=${teamKey}${data.div ? `&div=${data.div}` : ''}`} className="small">Who to root for ›</Link></div>
      <b className="ct-status">{status}</b>
      {L && !L.already && <ul>{[L.clinch, L.bye, L.elim].filter(Boolean).map((x) => <li key={x}>{x}</li>)}{!L.clinch && !L.elim && <li>{short}’s spot won’t be settled in Week {L.week}.</li>}</ul>}
    </section>
  );
}

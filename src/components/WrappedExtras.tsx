// Three more cards for Season Wrapped, from the look-back engines: what the schedule did, what injuries took, and how the
// lineup calls held up. Each only appears when the season has it.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useGm, useInjuries, useUniverse } from '../lib/gmData';
import { taxOf } from '../lib/injuryText';
import { plural, rate } from '../lib/format';
import { usePlayers } from '../pages/exploreData';
import { playerName } from '../lib/allData';
import { RecordSpread } from './Universe';
import { SureTag } from './Calls';

export interface ExtraCard { key: string; title: string; headline: string; big: string; body: ReactNode }
export function useWrappedExtras(season: string, rid: number, name: string): ExtraCard[] {
  const uni = useUniverse(season).data, tax = useInjuries().data, gm = useGm().data, P = usePlayers().data, out: ExtraCard[] = [];
  const u = uni?.teams.find((t) => t.id === String(rid)); if (uni && u && uni.full) { const d = u.w - u.avg, po = Math.round((u.po / uni.sims) * 100);
    out.push({ key: 'sched', title: 'The schedule', big: `${d >= 0 ? '+' : '−'}${rate(Math.abs(Math.round(d * 10) / 10))}`, headline: Math.abs(d) < 0.75 ? 'The wins you earned, about to the game' : d > 0 ? 'Wins the schedule handed over' : 'Wins the schedule kept',
      body: <><RecordSpread u={uni} id={u.id} name={name} plain /><p className="small">These scores made the playoffs in {po}% of the schedules the season could have had. {u.made ? 'They really did.' : 'They really didn’t.'}</p><p className="muted small"><SureTag s="sim" /> <Link to={`/explore/whatif-rosters?tab=alt&season=${season}`}>Play the season again ›</Link></p></> }); }
  const t = taxOf(tax, season, rid); if (t) { const top = [...t.spells].sort((a, b) => b.cost - a.cost)[0], nm = (p: string) => playerName(P, p), won = t.healthy[1].w - t.real.w;
    out.push({ key: 'hurt', title: 'Injuries', big: `−${Math.round(t.cost)}`, headline: t.cost < 15 ? 'A healthy year' : top ? `${nm(top.pid)} was the big one` : 'Points lost to injuries',
      body: <><p className="small">{plural(t.starts, 'start')} missed by players who’d have been in the best lineup, worth about {Math.round(t.cost)} points after the bench covered what it could.</p>{t.spells.length > 0 && <ul className="small">{[...t.spells].sort((a, b) => b.cost - a.cost).slice(0, 4).map((s) => <li key={s.pid + s.from}>{nm(s.pid)} <span className="muted">{s.from === s.to ? `Week ${s.from}` : `Weeks ${s.from}–${s.to}`}, about {rate(s.cost)}</span></li>)}</ul>}<p className="small">Healthy, the same schedule most likely ends {t.healthy[1].w}–{t.healthy[1].l}{won ? `, ${plural(Math.abs(won), 'win')} ${won > 0 ? 'better' : 'worse'}` : ', the same record'}.</p><p className="muted small"><SureTag s="est" /></p></> }); }
  const l = gm?.lines.find((x) => x.season === season && x.rid === rid); if (l) { const lost = l.lostFair, calls = l.calls;
    out.push({ key: 'calls', title: 'Lineup calls', big: `${Math.round((l.actual / Math.max(1, l.best)) * 100)}%`, headline: lost ? `${plural(lost, 'loss', 'losses')} a sensible lineup would have won` : 'No loss a sensible lineup would have saved',
      body: <><p className="small">Points started out of the best possible every week.</p><ul className="small"><li>{plural(calls.mistake, 'mistake')}: a clearly better option was there before kickoff</li><li>{plural(calls.questionable, 'questionable call')}: the bench player was projected higher</li><li>{calls.hindsight} in hindsight only</li></ul><p className="muted small"><Link to={`/explore/report?tab=lineup&season=${season}`}>Every call, week by week ›</Link></p></> }); }
  return out;
}

// Big quick-jump tiles at the top of Home: the places people actually go.
import { Link } from 'react-router-dom';
import { ArrowsLeftRight, CalendarCheck, Calculator, Gift, ChartBar, ClockCounterClockwise, Football, ListNumbers, Scales, Ticket, UserCircle } from '@phosphor-icons/react';
import type { SeasonData } from '../lib/model';
import { useMyPerson } from '../lib/gameday';

export function HomeTiles({ cur }: { cur?: SeasonData }) {
  const [me] = useMyPerson();
  const mine = cur?.teams.find((t) => me && t.people.includes(me as never));
  const tiles: [string, string, string, typeof Football][] = [
    ...(mine && cur ? [[`/team/${cur.season}/${mine.rosterId}`, 'My team', mine.teamName, UserCircle] as [string, string, string, typeof Football]] : []),
    ['/league', 'Standings', 'Records, divisions, playoff odds', ListNumbers],
    ['/scores', 'Scores', 'Every week’s matchups', Football],
    ['/players/values', 'Player values', 'Who’s worth what', ChartBar],
    ['/explore/trades', 'Trades', 'Every deal and who won', ArrowsLeftRight],
    ['/trade-lab', 'Trade calculator', 'Test a deal', Calculator],
    ['/draft', 'Draft center', 'Lottery, order, picks owned', Ticket],
    ['/next-season', 'Next season', 'Schedule and opponents', CalendarCheck],
    ...(cur ? [[`/wrapped/${cur.season}/${(mine ?? cur.teams[0])?.rosterId}`, 'Season Wrapped', mine ? 'Your season in cards' : 'Every team’s season in cards', Gift] as [string, string, string, typeof Football]] : []),
    ['/explore', 'History', 'Champions and records', ClockCounterClockwise],
    ['/rules', 'Rulebook', 'Every rule', Scales],
  ];
  return (
    <nav className="home-tiles" aria-label="Quick links">
      {tiles.map(([to, t, d, I]) => <Link key={to} to={to} className="card home-tile"><I size={24} weight="duotone" aria-hidden="true" /><b>{t}</b><span>{d}</span></Link>)}
    </nav>
  );
}

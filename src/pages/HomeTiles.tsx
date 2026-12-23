// Big quick-jump tiles at the top of Home: the places people actually go.
import { Link } from 'react-router-dom';
import { ArrowsLeftRight, CalendarCheck, Calculator, Gift, ChartBar, ClockCounterClockwise, Football, ListNumbers, Scales, Star, Ticket, UserCircle } from '../components/icons';
import type { SeasonData } from '../lib/model';
import { useMyPerson } from '../lib/gameday';
import { SECTIONS } from './SectionHub';
import { useAsync } from '../lib/hooks';
import { api, backendReady } from '../lib/backend';
import { Countdown } from '../components/ui';
import type { Resolved as CalEvent } from '../lib/calendar';

const sectionCard = (to: string) => SECTIONS.flatMap((s) => s.groups.flatMap((g) => g.cards)).find(([x]) => x.split('?')[0] === to);

/** One row on Home (Dec 2026): the officials' announcements, the next league date, weekly picks and today's trivia,
 *  where they used to be four separate boxes. */
export function HomeBulletin({ next, inSeason, week }: { next?: CalEvent; inSeason: boolean; week: number }) {
  const ann = useAsync(() => (backendReady ? api.announcements() : Promise.resolve([])), []);
  const now = new Date();
  const notes = (ann.data ?? []).filter((x) => new Date(x.publish_at) <= now && (!x.expires_at || new Date(x.expires_at) > now));
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const score = (() => { try { return (JSON.parse(localStorage.getItem('gldl.trivia') ?? '{}') as { days?: Record<string, number> }).days?.[day]; } catch { return undefined; } })();
  const picks = inSeason && week > 0 && week <= 17;
  return (
    <section className="bulletin" aria-label="League bulletin">
      {notes.map((x) => <div key={x.id} className="bl-ann" role="note"><b>From the League Officials</b> {x.body}</div>)}
      <div className={`bl-row n${(next ? 1 : 0) + (picks ? 1 : 0) + 1}`}>
        {next && <Link to={`/s/office?event=${next.id}`} className="bl-tile bl-next">
          <span className="bl-k">Next up</span><b>{next.title}</b><small>{next.whenLabel}</small>
          <span className="bl-cd">{next.at && next.exact ? <Countdown to={next.at} /> : next.certainty === 'approximate' ? 'Date approximate' : ''}</span>
        </Link>}
        {picks && <Link to="/picks" className="bl-tile bl-picks"><span className="bl-k">Weekly picks</span><b>Week {week}</b><small>Pick every GLDL game before kickoff ›</small></Link>}
        <Link to="/picks?tab=trivia" className="bl-tile bl-trivia"><span className="bl-k">GLDL trivia</span><b>{score != null ? `${score}/8 today` : 'Today’s 8'}</b><small>{score != null ? 'Play a practice round ›' : 'League history questions, the same for everyone ›'}</small></Link>
      </div>
    </section>
  );
}

/** Recently viewed pages on this device, newest first (league decision, Dec 2026). Nothing shows until there are some. */
export function RecentViewed() {
  const list = (() => { try { return (JSON.parse(localStorage.getItem('gldl.recent') ?? '[]') as { to: string; label: string }[]).filter((x) => x.to && x.label && !/^\/(signin|status)/.test(x.to)).slice(0, 6); } catch { return []; } })();
  if (!list.length) return null;
  return (
    <nav className="recent-strip" aria-label="Recently viewed">
      <span className="eyebrow">Recently viewed</span>
      {list.map((r) => <Link key={r.to} to={r.to} className="chip">{r.label}</Link>)}
    </nav>
  );
}

export function HomeTiles({ cur }: { cur?: SeasonData }) {
  const [me] = useMyPerson();
  const mine = cur?.teams.find((t) => me && t.people.includes(me as never));
  const tiles: [string, string, string, typeof Football][] = [
    ...(mine && cur ? [[`/team/${cur.season}/${mine.rosterId}`, 'My team', mine.teamName, UserCircle] as [string, string, string, typeof Football]] : []),
    ['/league', 'Standings', 'Records, divisions, playoff odds', ListNumbers],
    ['/scores', 'Scores', 'Every week’s matchups', Football],
    ['/players/values', 'Player values', 'Who’s worth what', ChartBar],
    ['/explore/trades', 'Trades', 'Every deal, read six ways', ArrowsLeftRight],
    ['/trade-center?tab=calc', 'Trade calculator', 'Test a deal', Calculator],
    ['/draft', 'Draft center', 'Lottery, order, picks owned', Ticket],
    ['/scores?tab=next', 'Next season', 'Schedule and opponents', CalendarCheck],
    ...(cur ? [[`/wrapped/${cur.season}/${(mine ?? cur.teams[0])?.rosterId}`, 'Season Wrapped', mine ? 'Your season in cards' : 'Every team’s season in cards', Gift] as [string, string, string, typeof Football]] : []),
    ['/hall', 'History', 'Champions and records', ClockCounterClockwise],
    ['/rules', 'Rulebook', 'Every rule', Scales],
  ];
  // most visited first (pages opened at least twice on this device); the default set fills in behind them
  const visits = (() => { try { return JSON.parse(localStorage.getItem('gldl.visits') ?? '{}') as Record<string, { n: number; label: string }>; } catch { return {}; } })();
  const sub = (to: string) => sectionCard(to)?.[2] ?? '';
  const often = Object.entries(visits).filter(([to, v]) => v.n >= 2 && !/^\/(s\/|signin|status)/.test(to) && to !== '/').sort((a, b) => b[1].n - a[1].n).slice(0, 8)
    .map(([to, v]) => tiles.find(([x]) => x.split('?')[0] === to) ?? [to, sectionCard(to)?.[1] ?? v.label, sub(to) || 'You open this a lot', Star] as [string, string, string, typeof Football]);
  const mineT = tiles.filter(([to]) => mine && cur && to === `/team/${cur.season}/${mine.rosterId}`);
  const list = [...mineT, ...often.filter((x) => !mineT.includes(x)), ...tiles.filter((x) => !mineT.includes(x) && !often.some(([o]) => o.split('?')[0] === x[0].split('?')[0]))].slice(0, 12);
  return (
    <nav className="home-tiles" aria-label="Quick links">
      {list.map(([to, t, d, I]) => <Link key={to} to={to} className="card home-tile"><I size={24} weight="duotone" aria-hidden="true" /><b>{t}</b><span>{d}</span></Link>)}
    </nav>
  );
}

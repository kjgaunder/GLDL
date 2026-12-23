// Trophy shelves (Dec 2026 refinement): a row of badges for a manager, a team's season or a player, each from real
// results. Tap one with a link to see where it comes from; hover or long-press for the detail.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, useRows } from '../pages/exploreData';
import { useLeague } from '../lib/context';
import { memoOn } from '../lib/memo';
import { noGameScores } from '../lib/history';
import { managerBadges, playerBadges, playerFeats, teamSeasonBadges, type Badge, type BadgeIcon } from '../lib/badges';
import { managerAwardBadges, playerAwardBadges, teamAwardBadges } from '../lib/awardWinners';
import { useAwardRows } from '../lib/useAwardRows';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import type { PersonId } from '../data/league';
import { Crown, Fire, Lightning, Star, ChartBar, Trophy } from './icons';

const Medal = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M8 2l4 7 4-7" /><circle cx="12" cy="15" r="6" /><path d="M12 12.5v5" /></svg>;
const Ring = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 3h6l2 3-5 4-5-4z" /><circle cx="12" cy="15" r="6" /></svg>;
const Bowl = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 4h6v6H5zM4 10h16a8 8 0 01-16 0zM9 17l-1 4h8l-1-4" /></svg>;
const ICON: Record<BadgeIcon, () => React.ReactElement> = {
  trophy: () => <Trophy weight="regular" aria-hidden="true" />, crown: () => <Crown weight="regular" aria-hidden="true" />, fire: () => <Fire weight="regular" aria-hidden="true" />,
  bolt: () => <Lightning weight="regular" aria-hidden="true" />, star: () => <Star weight="regular" aria-hidden="true" />, chart: () => <ChartBar weight="regular" aria-hidden="true" />,
  medal: Medal, ring: Ring, toilet: Bowl,
};

export function TrophyShelf({ badges, title = 'Trophy shelf', max = 6, light, empty }: { badges: Badge[]; title?: string; max?: number; light?: boolean; empty?: string }) {
  const [all, setAll] = useState(false);
  if (!badges.length) return empty ? <p className="shelf-empty">{empty}</p> : null;
  const shown = all ? badges : badges.slice(0, max);
  return (
    <section className={`shelf ${light ? 'light' : ''}`} aria-label={title}>
      <ul>
        {shown.map((b) => {
          const I = ICON[b.icon];
          const body = <><span className="shelf-i"><I /></span><span className="shelf-t"><b>{b.label}</b><small>{b.detail}</small></span></>;
          return <li key={b.id} className={`shelf-b t-${b.tier}`} title={`${b.label}: ${b.detail}`}>{b.to ? <Link to={b.to}>{body}</Link> : <span>{body}</span>}</li>;
        })}
        {badges.length > max && <li className="shelf-more"><button type="button" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Fewer' : `+${badges.length - max} more`}</button></li>}
      </ul>
    </section>
  );
}

/** Everything the badge engine reads, worked out once per data version. */
function useBadgeInputs() {
  const all = useAll(); const rows = useRows(all.data);
  const extra = useMemo(() => (all.data ? memoOn([all.data], 'noGameScores', () => noGameScores(all.data!.games, all.data!.raw, (s) => all.data!.seasons.find((x) => x.season === s)?.teams ?? [])) : []), [all.data]);
  return { all, rows, extra };
}

/** Official awards go right after the titles (champion, runner-up), ahead of everything worked out from results. */
function withAwards(badges: Badge[], awards: Badge[]) {
  if (!awards.length) return badges;
  const at = badges.filter((b) => b.id === 'champ' || b.id === 'runner').length;
  return [...badges.slice(0, at), ...awards, ...badges.slice(at)];
}

/** Every current manager's shelf; the ones still waiting for a first trophy share one line. */
export function ManagerShelves({ people }: { people: { id: PersonId; name: string }[] }) {
  const { all, rows, extra } = useBadgeInputs(), { current } = useLeague(), awards = useAwardRows();
  const l = useMemo(() => (all.data ? people.map((p) => ({ p, b: withAwards(managerBadges(p.id, rows, all.data!.games, extra, current.data ? { season: current.data.season } : undefined), managerAwardBadges(awards, p.id)) })) : []), [all.data, rows, extra, current.data, awards, people]);
  const none = l.filter((x) => !x.b.length);
  return (
    <>
      <div className="hof-shelves">{l.filter((x) => x.b.length).map(({ p, b }) => <div key={p.id} className="hof-shelf"><Link to={`/explore/manager/${p.id}`} className="hof-shelf-nm">{p.name}</Link><TrophyShelf badges={b} /></div>)}</div>
      {none.length > 0 && <p className="small">Still waiting for a first trophy: {none.map(({ p }, i) => <span key={p.id}>{i ? (i === none.length - 1 ? ' and ' : ', ') : ''}<Link to={`/explore/manager/${p.id}`}>{p.name}</Link></span>)}.</p>}
    </>
  );
}
export function ManagerShelf({ person, empty }: { person: PersonId; empty?: string }) {
  const { all, rows, extra } = useBadgeInputs();
  const { current } = useLeague();
  const awards = useAwardRows();
  const badges = useMemo(() => (all.data ? withAwards(managerBadges(person, rows, all.data.games, extra, current.data ? { season: current.data.season } : undefined), managerAwardBadges(awards, person)) : []), [all.data, rows, extra, person, current.data, awards]);
  return <TrophyShelf badges={badges} title="Trophy shelf" empty={empty} />;
}

export function useTeamBadges(sd: SeasonData, rid: number, isCurrent?: boolean) {
  const { all, rows, extra } = useBadgeInputs();
  const awards = useAwardRows();
  return useMemo(() => {
    if (!all.data) return [];
    const people = sd.teams.find((t) => t.rosterId === rid)?.people ?? [];
    return withAwards(teamSeasonBadges(sd, rid, rows, all.data.games, extra, isCurrent), teamAwardBadges(awards, sd.season, people));
  }, [all.data, rows, extra, sd, rid, isCurrent, awards]);
}
export function TeamShelf({ sd, rid, isCurrent, light }: { sd: SeasonData; rid: number; isCurrent?: boolean; light?: boolean }) {
  const badges = useTeamBadges(sd, rid, isCurrent);
  return <TrophyShelf badges={badges} title={`${sd.season} trophy shelf`} light={light} />;
}

export function usePlayerBadges(pid: string) {
  const { all, rows } = useBadgeInputs();
  const moves = useMoves(all.data);
  const feats = useMemo(() => (moves.data && all.data ? memoOn([moves.data, all.data], 'playerFeats', () => playerFeats(moves.data!.wr, all.data!.games, (s) => rows.find((r) => r.season === s)?.champions.map((c) => c.people) ?? [])) : null), [moves.data, all.data, rows]);
  const awards = useAwardRows();
  const badges = useMemo(() => [...playerAwardBadges(awards, pid), ...(feats && all.data ? playerBadges(pid, feats, (s, rid) => teamPeopleLabel(all.data!.seasons.find((x) => x.season === s)?.teams.find((t) => t.rosterId === rid)?.people ?? [])) : [])], [feats, pid, all.data, awards]);
  return { badges, moves };
}
export function PlayerShelf({ pid, light }: { pid: string; light?: boolean }) {
  const { badges } = usePlayerBadges(pid);
  return <TrophyShelf badges={badges} title="Trophy shelf" light={light} />;
}


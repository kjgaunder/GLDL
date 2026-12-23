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
import { standings, teamPeopleLabel, type Game, type SeasonData } from '../lib/model';
import { ordinal, whole } from '../lib/format';
import { ShareButton } from './ShareButton';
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

/** The team page's share button: the season on one card (record, rank, points, every result, top badges). */
export function TeamShare({ sd, rid, games, isCurrent }: { sd: SeasonData; rid: number; games: Game[]; isCurrent?: boolean }) {
  const badges = useTeamBadges(sd, rid, isCurrent);
  const t = sd.teams.find((x) => x.rosterId === rid);
  if (!t) return null;
  return <ShareButton make={() => {
    const mine = games.filter((g) => g.season === sd.season && g.final && (g.a.rosterId === rid || g.b.rosterId === rid)).sort((a, b) => a.weeks[0] - b.weeks[0]);
    const form = mine.map((g) => { const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a; return me.points > op.points ? 'W' as const : me.points < op.points ? 'L' as const : 'T' as const; });
    const reg = games.filter((g) => g.season === sd.season && g.type === 'regular');
    const rank = reg.some((g) => g.final) ? standings(sd.teams, reg).overall.findIndex((r) => r.team.rosterId === rid) + 1 : 0;
    const pfRank = 1 + sd.teams.filter((x) => x.pf > t.pf).length;
    return { kicker: `${sd.season} season · ${teamPeopleLabel(t.people)}`, title: t.teamName,
      stats: [{ value: `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}`, label: 'record' }, ...(rank ? [{ value: ordinal(rank), label: 'overall' }] : []), { value: whole(t.pf), label: `points for · ${ordinal(pfRank)}` }],
      form, badges: badges.filter((b) => b.tier !== 'shame').map((b) => b.label), file: `GLDL ${sd.season} ${t.teamName}` };
  }} />;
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

/** The player page's share button: his name, his last GLDL weeks and his badges on one card. */
export function PlayerShare({ pid, name, meta }: { pid: string; name: string; meta: string }) {
  const { badges, moves } = usePlayerBadges(pid);
  return <ShareButton make={() => {
    const wr = moves.data?.wr.filter((w) => w.players.includes(pid)) ?? [];
    const season = [...new Set(wr.map((w) => w.season))].sort().pop();
    const weeks = wr.filter((w) => w.season === season);
    const pts = weeks.map((w) => w.pp[pid] ?? 0);
    const starts = weeks.filter((w) => w.starters.includes(pid)).length;
    const stats = weeks.length ? [
      { value: (pts.reduce((a, b) => a + b, 0) / pts.length).toFixed(1), label: `points a week · ${season}` },
      { value: String(starts), label: `GLDL start${starts === 1 ? '' : 's'}` },
      { value: whole(Math.max(...pts)), label: 'best week' },
    ] : undefined;
    return { kicker: meta || 'GLDL player', title: name, stats, badges: badges.map((b) => b.label), note: weeks.length ? undefined : 'Not on a GLDL roster yet this season.', file: `GLDL ${name}` };
  }} />;
}

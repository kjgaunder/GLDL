// Assembles G1/G2 inputs from live league data. Used by the Draft Center and the officials' lottery preview.
import { divisionalBracket, standings, teamPeopleLabel, type SeasonData, type SeasonGames, type Team } from './model';
import { buildPicks, roundOrder, type LotteryPick } from './lottery';
import { teamIdFor } from './backend';
import { draftRulesFor } from '../data/seasonRules';

export interface TradedPick { season: string; round: number; roster_id: number; previous_owner_id: number; owner_id: number }

export function teamLabelById(teams: Team[], id: string) {
  const t = teams.find((x) => teamIdFor(x.people) === id);
  return t ? teamPeopleLabel(t.people) : id;
}

export function draftCenter(cur: SeasonData, sg: SeasonGames | undefined, traded: TradedPick[], week: number) {
  const draftSeason = String(Number(cur.season) + 1);
  const dr = draftRulesFor(draftSeason);
  const reg = sg?.games.filter((g) => g.type === 'regular') ?? [];
  const st = standings(cur.teams, reg);
  const regDone = reg.length > 0 && reg.every((g) => g.final) && reg.length >= ((cur.league.settings.playoff_week_start || 15) - 1) * cur.teams.length / 2;
  const overallRank = new Map(st.overall.map((r) => [r.team.key, r.rank]));
  const nonPlayoff = st.overall.filter((r) => st.divs.some((d) => d.some((x) => x.team.key === r.team.key && x.rank >= 4))).map((r) => r.team);
  const bracket = sg ? divisionalBracket(cur, reg, cur.league.status === 'complete' ? 99 : week, sg.raw) : null;
  const finalOf = (key: string) => bracket?.placements[key];
  const owner = (season: string, round: number, roster: number) => {
    const tp = traded.find((p) => p.season === season && p.round === round && p.roster_id === roster);
    const r = tp ? tp.owner_id : roster;
    const t = cur.teams.find((x) => x.rosterId === r);
    return { team: t ? teamIdFor(t.people) : String(r), traded: !!tp && tp.owner_id !== roster };
  };
  const { picks, flags } = buildPicks(draftSeason, nonPlayoff.map((t) => ({ team: teamIdFor(t.people), roster: t.rosterId })),
    Object.fromEntries(nonPlayoff.map((t) => [teamIdFor(t.people), finalOf(t.key)])), (r) => owner(draftSeason, 1, r), (id) => teamLabelById(cur.teams, id),
    dr.book === '2026' ? 'the 2026–27 edition (E3, F8) does not say how traded lottery picks are weighted; by default it keeps its original entries with no bonus (as in the 2027–28 G1). Officials rule' : undefined);
  if (!regDone) flags.unshift('Regular season is not complete; ranks may change');
  // G2
  const finals: Record<string, number> = {};
  cur.teams.forEach((t) => { const f = finalOf(t.key); if (f) finals[teamIdFor(t.people)] = f; });
  const wc = bracket?.games.filter((g) => g.id === 'wc1' || g.id === 'wc2').map((g) => g.loser).filter(Boolean) ?? [];
  const wcLosers = wc.sort((a, b) => (overallRank.get(b!.key) ?? 0) - (overallRank.get(a!.key) ?? 0)).map((s) => teamIdFor(cur.teams.find((t) => t.key === s!.key)!.people));
  const finalsKnown = Object.keys(finals).length === cur.teams.length && wcLosers.length === 2;
  const wcArg = dr.wildCardLosersByRegular ? wcLosers : [];
  const rosterOfTeam = (id: string) => cur.teams.find((t) => teamIdFor(t.people) === id)!.rosterId;
  const order = (lottery?: string[]) => (finalsKnown ? Array.from({ length: 7 }, (_, i) => roundOrder(i + 1, finals, wcArg, i === 0 ? lottery : undefined).map((orig, slot) => ({
    pick: `${i + 1}.${String(slot + 1).padStart(2, '0')}`, original: orig, current: orig === 'TBD' ? 'TBD' : owner(draftSeason, i + 1, rosterOfTeam(orig)).team,
  }))) : null);
  return { draftSeason, dr, picks: picks as LotteryPick[], flags, regDone, finalsKnown, order, nonPlayoff };
}

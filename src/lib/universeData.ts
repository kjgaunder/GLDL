// Turns the loaded league data into what the schedule universe needs for one season.
import type { AllData } from './allData';
import { DIVISIONAL_FROM, lastSeasonWeek, regularWeeks } from './model';
import { rulesForSeason } from '../data/seasonRules';
import type { UniInput } from './universe';
import type { Pair } from './schedule';

/** 2022–2024 punished the last regular-season team; the Toilet Bowl has decided it since 2025. */
export const punishFrom = (season: string): UniInput['punish'] => (Number(season) >= 2025 ? 'toilet' : 'last');

export function uniInput(all: Pick<AllData, 'seasons' | 'games' | 'raw'>, season: string): UniInput | null {
  const sd = all.seasons.find((s) => s.season === season), raw = all.raw[season]?.raw; if (!sd || !raw) return null;
  const games = all.games.filter((g) => g.season === season && g.final), regWeeks = regularWeeks(sd.league), last = lastSeasonWeek(sd.league, season);
  const pts = (w: number) => Object.fromEntries((raw[w] ?? []).map((m) => [String(m.roster_id), m.custom_points ?? m.points ?? 0]));
  const reg: UniInput['reg'] = [], real: Pair[][] = [], post: UniInput['post'] = [];
  for (let w = 1; w <= regWeeks; w++) { const wk = games.filter((g) => g.type === 'regular' && g.weeks[0] === w); if (wk.length * 2 !== sd.teams.length) break; reg.push(pts(w)); real.push(wk.map((g) => [String(g.a.rosterId), String(g.b.rosterId)])); }
  if (reg.length === regWeeks) for (let w = regWeeks + 1; w <= last; w++) { if (!games.some((g) => g.type !== 'regular' && g.weeks.includes(w))) break; post.push(pts(w)); }
  if (!reg.length) return null;
  const divisional = Number(season) >= DIVISIONAL_FROM && sd.teams.length === 10;
  return { season, teams: sd.teams.map((t) => ({ id: String(t.rosterId), div: divisional ? (t.division as 1 | 2) : null })), reg, regWeeks, post, real, divisional, headToHead: rulesForSeason(season).headToHead, punish: punishFrom(season) };
}

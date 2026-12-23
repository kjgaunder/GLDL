// What comes after this week's game, in one line: the next few opponents, what a win or a loss leads to in the playoffs,
// or next season's Week 1 rival once a team's games are done (league rule: the same seed in the other division).
import { payouts } from '../data/seasonRules';
import { DIVISIONAL_FROM, shortTeam, standings, type Game, type SeasonData, type Team } from './model';
import { ordinal } from './format';

const has = (g: Game, rid: number) => g.a.rosterId === rid || g.b.rosterId === rid;
const list = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** Next season's rival: the team with the same seed in the other division once Week 14 is over. */
export function nextRival(cur: SeasonData, games: Game[], rid: number): { t: Team; seed: number } | null {
  const reg = games.filter((g) => g.type === 'regular'); if (!cur.teams.some((t) => t.division) || !reg.length || reg.some((g) => !g.final)) return null;
  const divs = standings(cur.teams, reg).divs, d = divs.findIndex((x) => x.some((r) => r.team.rosterId === rid)); if (d < 0 || divs.length !== 2) return null;
  const seed = divs[d].findIndex((r) => r.team.rosterId === rid), t = divs[1 - d][seed]?.team; return t ? { t, seed: seed + 1 } : null;
}

export function upNext(cur: SeasonData, games: Game[], week: number, rid: number): { text: string; to: string } | null {
  const T = (r: number) => cur.teams.find((t) => t.rosterId === r), nm = (r: number) => { const t = T(r); return t ? shortTeam(t.people) : ''; };
  const now = games.find((g) => g.weeks.includes(week) && has(g, rid)), L = now?.label ?? '', div = L.match(/Division \d/)?.[0], pay = payouts(cur.season);
  const later = games.filter((g) => g.type === 'regular' && g.weeks[0] > week && has(g, rid)).sort((a, b) => a.weeks[0] - b.weeks[0]).slice(0, 3);
  if (later.length) return { text: `After this: ${list(later.map((g) => { const o = T((g.a.rosterId === rid ? g.b : g.a).rosterId)!; return `${shortTeam(o.people)} (${o.wins}–${o.losses}${o.ties ? `–${o.ties}` : ''})`; }))}.`, to: `/team/${cur.season}/${rid}?tab=schedule` };
  if (Number(cur.season) >= DIVISIONAL_FROM) {
    const other = (re: RegExp) => games.find((g) => g !== now && g.weeks.includes(week) && re.test(g.label ?? '')), pair = (g?: Game) => (g && nm(g.a.rosterId) && nm(g.b.rosterId) ? `${nm(g.a.rosterId)} or ${nm(g.b.rosterId)}` : null), to = '/league?tab=bracket';
    if (/^Semifinal/.test(L)) { const o = pair(other(/^Semifinal/)); return { text: `Win and you play ${o ?? 'the other semifinal’s winner'} for the title. Lose and it’s the third-place game, for ${pay.third}.`, to }; }
    if (/^Wild Card/.test(L)) { const sf = games.find((g) => /^Semifinal/.test(g.label ?? '') && g.label!.includes(div ?? '—')), one = sf ? nm(sf.a.rosterId) || nm(sf.b.rosterId) : ''; return { text: `Win and ${one ? `${one} is` : 'a semifinal is'} next. Lose and it’s the fifth-place game.`, to }; }
    if (/opening/i.test(L)) return { text: 'Win and you play for seventh. Lose and it’s the Toilet Bowl Final.', to };
    if (!now) { const wc = games.find((g) => g.weeks.includes(week) && /^Wild Card/.test(g.label ?? '') && games.some((s) => /^Semifinal/.test(s.label ?? '') && has(s, rid) && s.label!.includes(g.label!.match(/Division \d/)?.[0] ?? '—'))), o = pair(wc); if (o) return { text: `On a bye. You play ${o} in the semifinals.`, to }; }
  }
  const r = nextRival(cur, games, rid); return r ? { text: `${now && !now.final && now.weeks.at(-1)! >= week ? 'Your last game of the season. ' : ''}Next season opens against ${shortTeam(r.t.people)}, who also finished ${ordinal(r.seed)} in his division.`.replace(/ his division/, r.t.people.length > 1 ? ' their division' : ' his division'), to: '/scores?tab=next' } : null;
}

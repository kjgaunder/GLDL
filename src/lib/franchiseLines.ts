// Where a team's outlook meets the rest of what the site knows: a window that's closing, a record that hides a good young
// roster, a best trade partner who is also its biggest rival. Worked out from today's rosters, so they change with them.
import { ordinal } from './format';
import type { Eval, Lg } from './tradeBrain';

export interface Rival { rid: number; games: number; w: number; l: number; po: number }
export interface FLine { id: 'closing' | 'hidden' | 'rival'; text: string }

/** The current team he has faced most, playoffs breaking a tie. */
export function biggestRival(games: { final: boolean; type: string; a: { people: readonly string[]; points: number }; b: { people: readonly string[]; points: number } }[], me: readonly string[], teams: { rosterId: number; people: readonly string[] }[]): Rival | null {
  const m = new Map<number, Rival>(); for (const g of games) { if (!g.final || g.a.points === g.b.points) continue; const s = [g.a, g.b].find((x) => x.people.some((p) => me.includes(p))); if (!s) continue; const o = s === g.a ? g.b : g.a, t = teams.find((x) => x.people.some((p) => o.people.includes(p))); if (!t) continue; const r = m.get(t.rosterId) ?? { rid: t.rosterId, games: 0, w: 0, l: 0, po: 0 }; r.games++; if (s.points > o.points) r.w++; else r.l++; if (g.type === 'playoff') r.po++; m.set(t.rosterId, r); }
  const top = [...m.values()].sort((a, b) => b.games - a.games || b.po - a.po)[0]; return top && top.games >= 8 ? top : null;
}
export function franchiseLines(L: Lg, rid: number, window: [number, number, number], rec: { wins: number; losses: number }, best: Eval | null, rival: Rival | null, name: (r: number) => string): FLine[] {
  const T = L.teams.get(rid); if (!T) return []; const out: FLine[] = [], who = name(rid), two = who.includes('&'), ages = T.list.filter((a) => T.best.ids.has(a.id) && a.age).map((a) => a.age!), old = ages.length ? ages.reduce((s, x) => s + x, 0) / ages.length : null;
  if (window[0] <= 4 && window[2] >= 6) out.push({ id: 'closing', text: `This window is closing. ${who} ${two ? 'have' : 'has'} the ${window[0] === 1 ? 'best' : `${ordinal(window[0])}-best`} lineup now and the ${ordinal(window[2])} by ${L.season + 2}${old ? `: the starters average ${old.toFixed(1)} years old` : ''}${T.rk.picks >= 6 ? `${old ? ', and' : ':'} the draft picks rank ${ordinal(T.rk.picks)}` : ''}.` });
  const n = rec.wins + rec.losses, good = [T.rk.young <= 3 ? `${ordinal(T.rk.young)} in young talent` : null, T.rk.long <= 4 ? `${ordinal(T.rk.long)} long term` : null].filter(Boolean);
  if (n >= 6 && rec.wins / n <= 0.45 && T.rk.young <= 3 && good.length) out.push({ id: 'hidden', text: `A ${rec.wins}\u2060–\u2060${rec.losses} record hides one of the best young rosters in the league: ${good.join(' and ')}.` });
  if (best && rival && best.deal.them === rival.rid && best.feas.level >= 2) out.push({ id: 'rival', text: `The best deal available is with ${name(rival.rid)}, the team ${who} ${two ? 'have' : 'has'} faced most: ${rival.games} meetings, ${rival.w}\u2060–\u2060${rival.l}${rival.po ? `, ${rival.po} of them in the playoffs` : ''}.` });
  return out;
}

// Heartbreak and villainy: every finished GLDL loss, scored for how much it hurt the loser (Heartbreak Index)
// and how much damage it did for the winner (GLDL Villains). One pass over the games, so both pages agree.
import { optimalLineup } from './analytics';
import { isTitleGame, isTitleRace } from './byeEffect';
import { ctxFor, eliminationWeeks, field, ifReversed } from './replay';
import type { Game, SeasonData } from './model';
import type { SMatchup } from './sleeper';

export interface Reason { tag: Tag; label: string; pts: number }
export type Tag = 'margin1' | 'margin5' | 'margin10' | 'final' | 'semi' | 'firstround' | 'toilet' | 'eliminated' | 'spot' | 'tiebreak' | 'bye' | 'second' | 'bench' | 'former' | 'streak' | 'unbeaten' | 'giant';
export const TAG_LABEL: Record<Tag, string> = { margin1: 'Lost by less than 1', margin5: 'Lost by less than 5', margin10: 'Lost by less than 10', final: 'Championship loss', semi: 'Semifinal loss', firstround: 'First-round loss', toilet: 'Lost the Toilet Bowl', eliminated: 'Eliminated by this loss', spot: 'Cost a playoff spot', tiebreak: 'Missed on a tiebreaker', bye: 'Cost a first-round bye', second: 'Lost with a top-2 score', bench: 'The bench would have won', former: 'Beaten by a former player', streak: 'Winning streak ended', unbeaten: 'Unbeaten start ended', giant: 'Upset by a weaker record' };

export interface Event {
  id: string; season: string; week: number; weeks: number[]; game: Game; type: Game['type']; label: string;
  loser: Game['a']; winner: Game['a']; margin: number; reasons: Reason[]; heartbreak: number; villain: number; villainTags: Tag[];
  bench: { opt: number } | null; former: { pid: string; pts: number } | null; topOpp: { pid: string; pts: number } | null; rankInWeek: number | null; teamsInWeek: number;
}

const W_HB: Partial<Record<Tag, number>> = { margin1: 30, margin5: 18, margin10: 8, final: 40, semi: 26, firstround: 18, toilet: 22, eliminated: 18, spot: 22, tiebreak: 10, bye: 12, second: 10, bench: 10, former: 8, streak: 4, unbeaten: 6, giant: 5 };
// villain: the biggest of the overlapping "what it cost" tags counts in full, extras add a little
const W_V: Partial<Record<Tag, number>> = { final: 30, semi: 20, firstround: 15, toilet: 10, spot: 12, eliminated: 12, bye: 8, unbeaten: 8, streak: 4, margin1: 4, giant: 3 };
const MAIN: Tag[] = ['final', 'semi', 'firstround', 'toilet', 'spot', 'eliminated', 'bye'];

export function damage(seasons: SeasonData[], games: Game[], raw: Record<string, { raw: Record<number, SMatchup[]> }>, posOf: (p: string) => string[]): Event[] {
  const out: Event[] = [];
  // the first week each player was on each roster, for "beaten by a former player"
  const seen = new Map<number, Map<string, string>>();
  for (const [s, r] of Object.entries(raw)) for (const [w, list] of Object.entries(r.raw)) { const stamp = s + w.padStart(2, '0'); for (const m of list) { const mm = seen.get(m.roster_id) ?? new Map<string, string>(); seen.set(m.roster_id, mm); for (const p of m.players ?? []) { const cur = mm.get(p); if (cur == null || stamp < cur) mm.set(p, stamp); } } }
  for (const sd of seasons) {
    const sg = games.filter((g) => g.season === sd.season && g.final && g.winner && g.winner !== 'tie');
    if (!sg.length) continue;
    const ctx = ctxFor(sd, games);
    const regAll = games.filter((g) => g.season === sd.season && g.type === 'regular');
    const regDone = regAll.every((g) => g.final) && regAll.length > 0;
    const elim = regDone ? eliminationWeeks(ctx, regAll) : new Map<string, number>();
    const base = regDone ? field(ctx) : null;
    const rws = raw[sd.season]?.raw ?? {};
    const slots = sd.league.roster_positions ?? [];
    const recBefore = (key: string, week: number) => { let w = 0, l = 0, streak = 0; for (const g of ctx.reg.filter((x) => x.weeks[0] < week && (x.a.key === key || x.b.key === key)).sort((a, b) => a.weeks[0] - b.weeks[0])) { const won = (g.winner === 'a') === (g.a.key === key); if (g.winner === 'tie') { streak = 0; continue; } if (won) { w++; streak++; } else { l++; streak = 0; } } return { w, l, streak }; };
    const lastIn = base ? [...base.seed].filter(([k]) => base.inKeys.has(k)) : [];
    for (const g of sg) {
      const winner = g.winner === 'a' ? g.a : g.b, loser = g.winner === 'a' ? g.b : g.a;
      const margin = Math.round((winner.points - loser.points) * 100) / 100;
      const week = g.weeks[0];
      const R: Reason[] = []; const add = (tag: Tag) => R.push({ tag, label: TAG_LABEL[tag], pts: W_HB[tag] ?? 0 });
      if (margin < 1) add('margin1'); else if (margin < 5) add('margin5'); else if (margin < 10) add('margin10');
      if (isTitleGame(g)) add('final'); else if (isTitleRace(g)) add(/semifinal/i.test(g.label ?? '') ? 'semi' : 'firstround');
      if (g.type === 'consolation' && /toilet bowl( final)?$/i.test(g.label ?? '') && !/opening/i.test(g.label ?? '')) add('toilet');
      if (g.type === 'regular') {
        if (elim.get(loser.key) === week && !(elim.get(loser.key)! < week)) add('eliminated');
        if (base) {
          const rv = ifReversed(ctx, g, base);
          const c = rv.changes.find((x) => x.key === loser.key);
          if (c && !c.inBefore && c.inAfter) { add('spot'); const s = base.seed.get(loser.key)!; if (lastIn.some(([k, v]) => v.div === s.div && v.w === s.w && v.l === s.l && v.t === s.t && k !== loser.key)) add('tiebreak'); }
          else if (c && !c.byeBefore && c.byeAfter) add('bye');
        }
        const rb = recBefore(loser.key, week), rw = recBefore(winner.key, week);
        if (rb.streak >= 3) add('streak');
        if (rb.l === 0 && rb.w >= 4) add('unbeaten');
        if (rb.w - rw.w >= 2) add('giant');
      }
      if (R.some((r) => r.tag === 'eliminated') && R.some((r) => r.tag === 'spot')) R.splice(R.findIndex((r) => r.tag === 'eliminated'), 1);
      // lineup context (single-week games)
      let bench: Event['bench'] = null, former: Event['former'] = null, topOpp: Event['topOpp'] = null, rankInWeek: number | null = null, teamsInWeek = 0;
      if (g.weeks.length === 1) {
        const ms = rws[week] ?? [];
        const lm = ms.find((x) => x.roster_id === loser.rosterId), wm = ms.find((x) => x.roster_id === winner.rosterId);
        if (lm?.players?.length && slots.length) { const opt = optimalLineup(lm.players.map((id) => ({ id, positions: posOf(id), points: lm.players_points?.[id] ?? 0 })), slots).total; if (opt > winner.points) { bench = { opt }; add('bench'); } }
        if (wm?.starters?.length) {
          const st = wm.starters.filter((p) => p && p !== '0').map((p) => ({ pid: p, pts: wm.players_points?.[p] ?? 0 })).sort((a, b) => b.pts - a.pts);
          topOpp = st[0] ?? null;
          const stamp = sd.season + String(week).padStart(2, '0');
          const f = st.find((x) => { const fs = seen.get(loser.rosterId)?.get(x.pid); return fs != null && fs < stamp && x.pts >= margin && !(lm?.players ?? []).includes(x.pid); }); if (f) { former = f; add('former'); }
        }
        const scores = ms.map((x) => x.custom_points ?? x.points ?? 0).filter((x) => x > 0).sort((a, b) => b - a);
        teamsInWeek = scores.length; if (scores.length) { rankInWeek = scores.findIndex((x) => x <= loser.points) + 1; if (rankInWeek > 0 && rankInWeek <= 2 && scores.length >= 6) add('second'); }
      }
      const heartbreak = Math.min(100, R.reduce((t, r) => t + r.pts, 0));
      const tags = R.map((r) => r.tag);
      const main = Math.max(0, ...tags.filter((t) => MAIN.includes(t)).map((t) => W_V[t] ?? 0));
      const extras = tags.filter((t) => !MAIN.includes(t)).reduce((t, x) => t + (W_V[x] ?? 0), 0);
      out.push({ id: `${g.id}|${week}`, season: sd.season, week, weeks: g.weeks, game: g, type: g.type, label: g.type === 'regular' ? `Week ${week}` : `${g.label} · Week ${g.weeks.join('–')}`, loser, winner, margin, reasons: R, heartbreak, villain: main + extras + 1, villainTags: tags.filter((t) => (W_V[t] ?? 0) > 0), bench, former, topOpp, rankInWeek, teamsInWeek });
    }
  }
  return out.sort((a, b) => b.heartbreak - a.heartbreak);
}

export const HB_WEIGHTS = W_HB; export const V_WEIGHTS = W_V; export const V_MAIN = MAIN;

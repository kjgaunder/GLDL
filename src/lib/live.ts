// GLDL LIVE engine: turns a week's scoring (a series of score snapshots, plus the real plays when they're known)
// into a feed that says what happened, what it was worth and what the score was at that moment.
// Rules: the first snapshot is a baseline (nothing in it is announced); team scores are Sleeper's official totals
// (custom_points when set); a play takes the points Sleeper added for it, so nothing is announced twice; when the
// play isn't known the card only says what changed.
import type { SMatchup } from './sleeper';

export interface LTeam { r: number; m: number | null; p: number; s: string[]; pp: Record<string, number> }
/** `step`: this snapshot was rebuilt from final points after a set of NFL games ended (its label), not seen live. */
export interface Snap { ts: number; teams: LTeam[]; step?: string }

/** Compact one Sleeper matchups response (what the collector stores). */
export function snapFrom(ms: SMatchup[], ts: number): Snap {
  return { ts, teams: ms.map((m) => ({ r: m.roster_id, m: m.matchup_id ?? null, p: round2((m as SMatchup & { custom_points?: number | null }).custom_points ?? m.points ?? 0), s: (m.starters ?? []).filter((x) => x && x !== '0'), pp: m.players_points ?? {} })) };
}
const round2 = (x: number) => Math.round(x * 100) / 100;

export type EvKind = 'td' | 'play' | 'swing' | 'bench' | 'small' | 'lead' | 'tie' | 'nailbiter' | 'oneposs' | 'forty' | 'club' | 'correction' | 'redzone' | 'window';
/** One GLDL player's share of an event: points gained, his total after it, and what he did (when the play is known). */
export interface EvPart { pid: string; r: number; starter: boolean; d: number; total?: number; what?: string }
/** A GLDL matchup's score at that moment. The two sides keep their places on every card. */
export interface GameAt { a: number; b: number; pa: number; pb: number }
export interface LiveEvent {
  id: string; ts: number; kind: EvKind;
  r: number; opp: number | null; // the fantasy team it's about (roster id) and its opponent
  parts: EvPart[]; at: GameAt[];
  text?: string;  // the play in words ("Ja'Marr Chase 34-yard touchdown catch from Joe Burrow")
  club?: number;  // 100, 150 or 200
  clock?: string; // NFL quarter and clock
  label?: string; // rebuilt weeks: "Sun 1:00 PM games final"
  /** What this play also did (took the lead, passed 100…), so one moment is one card. */
  also?: Also[];
}
export interface Also { kind: 'lead' | 'tie' | 'nailbiter' | 'oneposs' | 'forty' | 'club'; r: number; opp: number | null; club?: number; pid?: string }
/** A real NFL play that gave fantasy points: from ESPN while games are on, from the play files for finished weeks. */
export interface KnownPlay { id: string; ts: number; td: boolean; /** bookkeeping after a game, never a card of its own */ quiet?: boolean; text: string; clock?: string; parts: { pid: string; pts: number; what?: string }[] }

export const BIG = 5; // a player gaining this many points at once gets his own card

/** Pairs teams by matchup id; teams without a matchup id (or alone in theirs) have a bye and are never paired. */
export function pairs(s: Snap): [LTeam, LTeam][] {
  const by = new Map<number, LTeam[]>();
  for (const t of s.teams) if (t.m != null) by.set(t.m, [...(by.get(t.m) ?? []), t]);
  return [...by.values()].filter((x) => x.length === 2).map((x) => [x[0], x[1]] as [LTeam, LTeam]).sort((a, b) => (a[0].m ?? 0) - (b[0].m ?? 0));
}
export function oppOf(s: Snap, r: number): LTeam | null { for (const [a, b] of pairs(s)) { if (a.r === r) return b; if (b.r === r) return a; } return null; }

/** Every fantasy team an event touches (both sides of each matchup on it). */
export const teamsOf = (e: LiveEvent): number[] => [...new Set([e.r, ...(e.opp != null ? [e.opp] : []), ...e.parts.map((p) => p.r), ...e.at.flatMap((g) => [g.a, g.b])])];
/** Points an event was worth to its biggest gainer (for sorting highlights). */
export const isLead = (e: LiveEvent) => e.kind === 'lead' || !!e.also?.some((a) => a.kind === 'lead');
/** Team defenses open at 10 or 11 points for having allowed nothing yet. */
const isDef = (pid: string) => /^[A-Z]{2,3}$/.test(pid);
export const worth = (e: LiveEvent) => Math.max(0, ...e.parts.map((p) => p.d));

export interface BuildOpts {
  plays?: KnownPlay[];
  /** How long after a real play Sleeper's points for it can arrive (0: the snapshots were made from the plays). */
  lag?: number;
  /** True when this player's NFL game had been over for a while, so a change can only be a stat correction. */
  over?: (pid: string, ts: number) => boolean;
}

export function buildEvents(snaps: Snap[], opts: BuildOpts = {}): LiveEvent[] {
  const out: LiveEvent[] = [];
  const { plays = [], lag = 6 * 60_000, over } = opts;
  // 1) what changed in each snapshot
  type Ch = { r: number; pid: string; d: number; total: number; starter: boolean; used?: boolean };
  const changes: Ch[][] = snaps.map((cur, i) => {
    if (!i) return [];
    const pt = new Map(snaps[i - 1].teams.map((t) => [t.r, t]));
    const list: Ch[] = [];
    for (const t of cur.teams) {
      const p = pt.get(t.r); if (!p || p.pp === t.pp) continue;
      for (const [pid, val] of Object.entries(t.pp)) {
        if (!(pid in p.pp)) { if (!snaps[i].step || !val) continue; } // just added to the roster: not a scoring change
        const d = round2(val - (p.pp[pid] ?? 0)); if (Math.abs(d) < 0.01) continue;
        list.push({ r: t.r, pid, d, total: round2(val), starter: t.s.includes(pid) });
      }
    }
    return list;
  });
  const gamesAt = (s: Snap, rs: number[]): GameAt[] => pairs(s).filter(([a, b]) => rs.includes(a.r) || rs.includes(b.r)).map(([a, b]) => ({ a: a.r, b: b.r, pa: a.p, pb: b.p }));
  const owner = (pid: string, i: number) => { for (const t of snaps[i]?.teams ?? []) if (pid in t.pp || t.s.includes(pid)) return t; return null; };
  // 2) real plays take their points out of those changes
  const cause = new Map<number, LiveEvent[]>(); // snapshot -> the play cards whose points arrived in it
  const from = (ts: number) => { let lo = 0, hi = snaps.length; while (lo < hi) { const m = (lo + hi) >> 1; if (snaps[m].ts < ts) lo = m + 1; else hi = m; } return lo; };
  for (const p of plays) {
    const i0 = from(p.ts); let hit = -1; const parts: EvPart[] = [];
    for (const x of p.parts) {
      const t = owner(x.pid, Math.min(i0, snaps.length - 1)); if (!t) continue;
      let got: Ch | undefined;
      for (let i = i0; i < snaps.length && snaps[i].ts <= p.ts + lag; i++) {
        if (snaps[i].step && lag) continue; // a rebuilt step holds whole games, not this play
        const c = changes[i].find((y) => y.pid === x.pid && !y.used && (lag === 0 || (Math.sign(y.d) === Math.sign(x.pts) && Math.abs(y.d) >= Math.abs(x.pts) * 0.6)));
        if (c) { got = c; c.used = true; hit = Math.max(hit, i); break; }
      }
      parts.push({ pid: x.pid, r: t.r, starter: t.s.includes(x.pid), d: got ? got.d : x.pts, total: got?.total, what: x.what });
    }
    if (!parts.length) continue;
    // the score at that moment: the update that carried the points, or the next one within the lag; otherwise none
    let i = hit; if (i < 0) { for (let k = i0; k < snaps.length && snaps[k].ts <= p.ts + lag; k++) if (!snaps[k].step) { i = k; break; } }
    const good = parts.filter((x) => x.d > 0), on = good.filter((x) => x.starter);
    const lead = [...(on.length ? on : good.length ? good : parts)].sort((a, b) => b.d - a.d)[0];
    const top = Math.max(0, ...on.map((x) => x.d)), sat = Math.max(0, ...good.filter((x) => !x.starter).map((x) => x.d));
    const kind: EvKind = p.quiet ? 'small' : on.length && p.td ? 'td' : top >= BIG ? 'play' : !on.length && (p.td ? sat >= BIG : sat >= 8) ? 'bench' : 'small';
    const e: LiveEvent = { id: `play|${p.id}`, ts: p.ts, kind, r: lead.r, opp: i >= 0 ? oppOf(snaps[i], lead.r)?.r ?? null : null, parts, at: i >= 0 ? gamesAt(snaps[i], (on.length || kind !== 'small' ? parts.filter((x) => x.starter || !on.length) : parts).map((x) => x.r)) : [], text: p.text, clock: p.clock };
    out.push(e);
    if (hit >= 0 && (kind === 'td' || kind === 'play')) cause.set(hit, [...(cause.get(hit) ?? []), e]);
  }
  // 3) everything the plays didn't explain, and what each update did to the matchups
  for (let i = 1; i < snaps.length; i++) {
    const prev = snaps[i - 1], cur = snaps[i], ts = cur.ts;
    const pt = new Map(prev.teams.map((t) => [t.r, t]));
    const rest = changes[i].filter((c) => !c.used);
    const oppR = (r: number) => oppOf(cur, r)?.r ?? null;
    if (cur.step) {
      // rebuilt: one card per matchup for the whole set of games, with the top scorers
      const label = cur.step;
      for (const [a, b] of pairs(cur)) {
        const mine = rest.filter((c) => (c.r === a.r || c.r === b.r) && c.starter).sort((x, y) => y.d - x.d);
        if (!mine.length) continue;
        out.push({ id: `${ts}|window|${a.r}`, ts, kind: 'window', r: a.r, opp: b.r, label, parts: mine.slice(0, 5).map((c) => ({ pid: c.pid, r: c.r, starter: true, d: c.d, total: c.total })), at: gamesAt(cur, [a.r]) });
      }
    } else {
      const small = new Map<string, EvPart[]>();
      for (const c of rest) {
        const part: EvPart = { pid: c.pid, r: c.r, starter: c.starter, d: c.d, total: c.total };
        const one = (kind: EvKind) => out.push({ id: `${ts}|${kind}|${c.r}|${c.pid}`, ts, kind, r: c.r, opp: oppR(c.r), parts: [part], at: gamesAt(cur, [c.r]) });
        if (over?.(c.pid, ts)) one('correction');
        else if (c.d >= (c.starter ? BIG : 8) && !(isDef(c.pid) && Math.abs(c.total - c.d) < 0.01)) one(c.starter ? 'swing' : 'bench');
        else { const g = pairs(cur).find(([a, b]) => a.r === c.r || b.r === c.r); const k = g ? `${Math.min(g[0].r, g[1].r)}` : `x${c.r}`; small.set(`${k}|${c.starter ? 1 : 0}`, [...(small.get(`${k}|${c.starter ? 1 : 0}`) ?? []), part]); }
      }
      for (const [k, parts] of small) out.push({ id: `${ts}|small|${k}`, ts, kind: 'small', r: parts[0].r, opp: oppR(parts[0].r), parts: parts.sort((x, y) => Math.abs(y.d) - Math.abs(x.d)), at: gamesAt(cur, [parts[0].r]) });
    }
    // milestones and matchup states: noted on the play that caused them, or on a card of their own
    const cards = cause.get(i) ?? [];
    const note = (a: Also, also: LTeam[]) => {
      const c = cards.filter((x) => x.at.some((g) => also.some((t) => g.a === t.r || g.b === t.r))).sort((x, y) => gain(y, a) - gain(x, a))[0];
      if (c && gain(c, a) > 0) { c.also = [...(c.also ?? []), a]; return; }
      // no single play explains it: name the players whose points did it
      const why = a.kind === 'club' || a.kind === 'forty' || cur.step ? [] : rest.filter((x) => x.starter && x.r === a.r && x.d > 0).sort((x, y) => y.d - x.d).slice(0, 2);
      out.push({ id: `${ts}|${a.kind}|${a.r}|${a.club ?? a.pid ?? ''}`, ts, kind: a.kind, r: a.r, opp: a.opp, club: a.club, at: gamesAt(cur, [a.r]), label: cur.step,
        parts: a.pid ? changes[i].filter((x) => x.pid === a.pid && x.r === a.r).map((x) => ({ pid: x.pid, r: x.r, starter: x.starter, d: x.d, total: x.total })) : why.map((x) => ({ pid: x.pid, r: x.r, starter: true, d: x.d, total: x.total })) });
    };
    const gain = (e: LiveEvent, a: Also) => e.parts.reduce((s, x) => s + (x.r === a.r && x.starter && (!a.pid || x.pid === a.pid) ? x.d : 0), 0);
    const T = (r: number) => cur.teams.filter((t) => t.r === r);
    for (const c of changes[i]) if (c.total >= 40 && c.total - c.d < 40) note({ kind: 'forty', r: c.r, opp: oppR(c.r), pid: c.pid }, T(c.r));
    for (const t of cur.teams) { const p = pt.get(t.r); if (p) for (const c of [100, 150, 200]) if (p.p < c && t.p >= c) note({ kind: 'club', r: t.r, opp: oppR(t.r), club: c }, [t]); }
    for (const [a, b] of pairs(cur)) {
      const pa = pt.get(a.r), pb = pt.get(b.r); if (!pa || !pb) continue;
      const before = round2(pa.p - pb.p), after = round2(a.p - b.p);
      if (before === after) continue;
      const top = after >= 0 ? a : b, low = after >= 0 ? b : a, both = a.p > 0 && b.p > 0;
      const mk = (kind: Also['kind']) => note({ kind, r: kind === 'lead' || kind === 'tie' ? top.r : round2(top.p - (pt.get(top.r)?.p ?? 0)) > round2(low.p - (pt.get(low.r)?.p ?? 0)) ? top.r : low.r, opp: kind === 'lead' || kind === 'tie' ? low.r : round2(top.p - (pt.get(top.r)?.p ?? 0)) > round2(low.p - (pt.get(low.r)?.p ?? 0)) ? low.r : top.r }, [a, b]);
      if (after !== 0 && (before === 0 ? pa.p > 0 || pb.p > 0 : Math.sign(after) !== Math.sign(before))) mk('lead');
      else if (after === 0 && before !== 0) mk('tie');
      else if (both && after !== 0 && Math.abs(after) <= 2 && Math.abs(before) > 2) mk('nailbiter');
      else if (both && Math.abs(after) <= 8 && Math.abs(before) > 8) mk('oneposs');
    }
  }
  // never twice: ids come from the time and what changed
  const seen = new Set<string>();
  return out.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))).sort((a, b) => a.ts - b.ts || ORDER[a.kind] - ORDER[b.kind]);
}

/** Within one moment: the play first, then what it did. */
const ORDER: Record<EvKind, number> = { small: 0, window: 0, correction: 0, play: 1, swing: 1, bench: 1, td: 2, redzone: 2, forty: 3, oneposs: 4, nailbiter: 5, tie: 6, club: 7, lead: 8 };
/** Importance for highlights and the TV ticker (higher first). */
export const WEIGHT: Record<EvKind, number> = { td: 9, lead: 8, forty: 8, club: 6, nailbiter: 7, tie: 7, swing: 6, play: 6, oneposs: 5, bench: 4, correction: 5, redzone: 7, window: 6, small: 1 };
export const LABEL: Record<EvKind, string> = { small: 'Points', lead: 'Lead change', tie: 'Tie game', nailbiter: 'Nail-biter', oneposs: 'One-possession game', swing: 'Big gain', bench: 'Bench heartbreak', forty: 'Forty burger', club: 'Club', correction: 'Stat correction', td: 'Touchdown', play: 'Big play', redzone: 'Red zone', window: 'Games final' };
export const titleOf = (e: LiveEvent) => (e.kind === 'club' ? `${e.club} club` : e.kind === 'window' ? e.label ?? LABEL.window : LABEL[e.kind]);

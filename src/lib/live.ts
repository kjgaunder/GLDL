// GLDL LIVE engine (Mode B): turn a series of Sleeper matchup snapshots into fantasy events.
// Rules: the first snapshot is a baseline (nothing in it is announced); team scores are Sleeper's official
// totals (custom_points when set); a player's change is only what changed between two snapshots; changes that
// arrive in the same snapshot share one time and are never put in an invented order.
import type { SMatchup } from './sleeper';

export interface LTeam { r: number; m: number | null; p: number; s: string[]; pp: Record<string, number> }
export interface Snap { ts: number; teams: LTeam[] }

/** Compact one Sleeper matchups response (what the collector stores). */
export function snapFrom(ms: SMatchup[], ts: number): Snap {
  return { ts, teams: ms.map((m) => ({ r: m.roster_id, m: m.matchup_id ?? null, p: round2((m as SMatchup & { custom_points?: number | null }).custom_points ?? m.points ?? 0), s: (m.starters ?? []).filter((x) => x && x !== '0'), pp: m.players_points ?? {} })) };
}
const round2 = (x: number) => Math.round(x * 100) / 100;

export type EvKind = 'score' | 'lead' | 'tie' | 'nailbiter' | 'oneposs' | 'swing' | 'bench' | 'forty' | 'club' | 'correction' | 'td' | 'play' | 'redzone';
export interface LiveEvent {
  id: string; ts: number; kind: EvKind;
  r: number; opp: number | null; // fantasy team (roster id) and its opponent
  pid?: string; d?: number; total?: number; starter?: boolean;
  score?: [number, number]; // [team, opponent] after the change
  club?: number; batch: number; // how many player changes arrived in the same update
  verified?: boolean; text?: string; // demo/verified play text when there is one
  title?: string; earlier?: boolean; clock?: string; pids?: string[]; // ESPN plays: type, seen before LIVE opened, game clock, red-zone players
}

export const BIG = 5; // a player gaining this many points in one update is a big scoring swing

/** Pairs teams by matchup id; teams without a matchup id (or alone in theirs) have a bye and are never paired. */
export function pairs(s: Snap): [LTeam, LTeam][] {
  const by = new Map<number, LTeam[]>();
  for (const t of s.teams) if (t.m != null) by.set(t.m, [...(by.get(t.m) ?? []), t]);
  return [...by.values()].filter((x) => x.length === 2).map((x) => [x[0], x[1]] as [LTeam, LTeam]).sort((a, b) => (a[0].m ?? 0) - (b[0].m ?? 0));
}
export function oppOf(s: Snap, r: number): LTeam | null { for (const [a, b] of pairs(s)) { if (a.r === r) return b; if (b.r === r) return a; } return null; }

export function buildEvents(snaps: Snap[], extra?: (prev: Snap, cur: Snap) => LiveEvent[]): LiveEvent[] {
  const out: LiveEvent[] = [];
  for (let i = 1; i < snaps.length; i++) {
    const prev = snaps[i - 1], cur = snaps[i], ts = cur.ts;
    const pt = new Map(prev.teams.map((t) => [t.r, t]));
    const changes: LiveEvent[] = [];
    for (const t of cur.teams) {
      const p = pt.get(t.r); if (!p) continue;
      const o = oppOf(cur, t.r);
      for (const [pid, val] of Object.entries(t.pp)) {
        if (!(pid in p.pp)) continue; // just added to the roster: not a scoring change
        const d = round2(val - p.pp[pid]); if (Math.abs(d) < 0.01) continue;
        const starter = t.s.includes(pid);
        changes.push({ id: `${ts}|score|${t.r}|${pid}`, ts, kind: 'score', r: t.r, opp: o?.r ?? null, pid, d, total: round2(val), starter, score: [t.p, o?.p ?? 0], batch: 0 });
        if (starter && d >= BIG) changes.push({ id: `${ts}|swing|${t.r}|${pid}`, ts, kind: 'swing', r: t.r, opp: o?.r ?? null, pid, d, total: round2(val), starter, score: [t.p, o?.p ?? 0], batch: 0 });
        if (!starter && d >= BIG) changes.push({ id: `${ts}|bench|${t.r}|${pid}`, ts, kind: 'bench', r: t.r, opp: o?.r ?? null, pid, d, total: round2(val), starter, score: [t.p, o?.p ?? 0], batch: 0 });
        if (p.pp[pid] < 40 && val >= 40) changes.push({ id: `${ts}|forty|${t.r}|${pid}`, ts, kind: 'forty', r: t.r, opp: o?.r ?? null, pid, total: round2(val), starter, score: [t.p, o?.p ?? 0], batch: 0 });
      }
      for (const c of [100, 150, 200]) if (p.p < c && t.p >= c) changes.push({ id: `${ts}|club|${t.r}|${c}`, ts, kind: 'club', r: t.r, opp: o?.r ?? null, club: c, score: [t.p, o?.p ?? 0], batch: 0 });
    }
    const n = changes.filter((c) => c.kind === 'score').length;
    for (const c of changes) c.batch = n;
    // matchup states
    for (const [a, b] of pairs(cur)) {
      const pa = pt.get(a.r), pb = pt.get(b.r); if (!pa || !pb) continue;
      const before = round2(pa.p - pb.p), after = round2(a.p - b.p);
      if (before === after) continue;
      const lead = (x: LTeam, y: LTeam): LiveEvent => ({ id: '', ts, kind: 'lead', r: x.r, opp: y.r, score: [x.p, y.p], batch: n });
      if (after !== 0 && before !== 0 && Math.sign(after) !== Math.sign(before)) { const e = after > 0 ? lead(a, b) : lead(b, a); e.id = `${ts}|lead|${e.r}`; changes.push(e); }
      else if (after !== 0 && before === 0 && (pa.p > 0 || pb.p > 0)) { const e = after > 0 ? lead(a, b) : lead(b, a); e.id = `${ts}|lead|${e.r}`; changes.push(e); }
      if (after === 0 && before !== 0) changes.push({ id: `${ts}|tie|${a.r}`, ts, kind: 'tie', r: a.r, opp: b.r, score: [a.p, b.p], batch: n });
      const both = a.p > 0 && b.p > 0;
      if (both && Math.abs(after) <= 2 && Math.abs(before) > 2 && after !== 0) changes.push({ id: `${ts}|nail|${a.r}`, ts, kind: 'nailbiter', r: after >= 0 ? a.r : b.r, opp: after >= 0 ? b.r : a.r, score: after >= 0 ? [a.p, b.p] : [b.p, a.p], batch: n });
      else if (both && Math.abs(after) <= 8 && Math.abs(before) > 8) changes.push({ id: `${ts}|one|${a.r}`, ts, kind: 'oneposs', r: after >= 0 ? a.r : b.r, opp: after >= 0 ? b.r : a.r, score: after >= 0 ? [a.p, b.p] : [b.p, a.p], batch: n });
    }
    if (extra) changes.push(...extra(prev, cur));
    out.push(...changes);
  }
  // never twice: ids are deterministic from the snapshot time and what changed
  const seen = new Set<string>();
  return out.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
}

/** Importance for sorting highlights and the TV ticker (higher first). */
export const WEIGHT: Record<EvKind, number> = { td: 9, lead: 8, forty: 8, club: 6, nailbiter: 7, tie: 7, swing: 6, oneposs: 5, bench: 4, correction: 5, score: 1, play: 6, redzone: 7 };
export const LABEL: Record<EvKind, string> = { score: 'Scoring update', lead: 'Lead change', tie: 'Tie game', nailbiter: 'Nail-biter', oneposs: 'One-possession game', swing: 'Big scoring swing', bench: 'Bench heartbreak', forty: 'Forty burger', club: 'Club', correction: 'Stat correction', td: 'Touchdown', play: 'Scoring play', redzone: 'Red zone' };

/** In the league's live windows (noon to 12:30 AM Eastern), when games can be on. */
export function inLiveWindow(now = new Date()) {
  const h = Number(now.toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Detroit' }));
  const m = now.getUTCMonth();
  return (m >= 8 || m === 0) && (h >= 12 || h < 1);
}

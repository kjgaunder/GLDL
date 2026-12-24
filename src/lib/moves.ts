// Transactions, drafts, trade trees, player timelines and production tracking.
import type { SDraft, SDraftPick, SMatchup, STransaction } from './sleeper';
import { DRAFT_2026_ID, DRAFT_2026_LEAGUE, lottery2025, realPick, relabeled } from '../data/draftOrder';

export type AssetId = string; // player:<id> | pick:<season>:<round>:<originalRosterId>
export const playerAsset = (id: string): AssetId => `player:${id}`;
export const pickAsset = (season: string, round: number, orig: number): AssetId => `pick:${season}:${round}:${orig}`;
export const isPick = (a: AssetId) => a.startsWith('pick:');
export const isPlayer = (a: AssetId) => a.startsWith('player:');
export const parsePick = (a: AssetId) => { const [, season, round, orig] = a.split(':'); return { season, round: +round, orig: +orig }; };
/** One name for a draft pick everywhere: "2029 round 2 pick", plus whose it was when that matters ("2029 round 2 pick (Kyle Gaunder’s)"). */
export const pickName = (a: string, orig?: string) => { const p = parsePick(a as AssetId); return p.round ? `${p.season} round ${p.round} pick${orig ? ` (${orig}’s)` : ''}` : `${p.season} compensation pick ${p.orig}`; };
/** A used pick's number: "4.01", or "Comp. 7" for a 2026 compensation pick. */
export const pickLabel = (d: { round: number; slot: number }) => (d.round ? `${d.round}.${String(d.slot).padStart(2, '0')}` : `Comp. ${d.slot}`);
/** A 2026 compensation pick: compensation for players lost in the supplemental draft. Listed on its own, never graded. */
export const isSupp = (d: { round: number } | undefined) => d?.round === 0;

/** Order key: season, then timestamp (Sleeper ms), then week. Drafts use the draft start time. */
export interface Stamp { season: string; leg: number; ts: number }
export const cmpStamp = (a: Stamp, b: Stamp) => a.season.localeCompare(b.season) || a.ts - b.ts || a.leg - b.leg;

export interface Leg { asset: AssetId; from: number | null; to: number | null }
export interface MoveEvent extends Stamp {
  id: string; kind: 'trade' | 'waiver' | 'free_agent' | 'commissioner' | 'draft' | 'import' | 'admin_pick' | 'expansion' | 'expansion_cut' | 'offseason_cut';
  /** Sleeper's own transaction type, kept so reclassified events can always be traced back to the source. */
  sourceType?: string;
  /** Sleeper's week stamp when it differs from the week the move completed (a trade offered weeks earlier) */
  sourceLeg?: number;
  legs: Leg[]; // for adds: from null; for drops: to null
  /** a draft pick: its real round and spot in the round (round 0: compensation), Sleeper's overall number, and whose pick it was */
  draft?: { round: number; pickNo: number; slot: number; pick: AssetId; orig: number; /** place among the graded picks (compensation picks don't count) */ n: number };
}

export interface SeasonMoves { season: string; transactions: STransaction[]; drafts: { draft: SDraft; picks: SDraftPick[] }[] }

/**
 * July 5, 2022: the commissioner moved the original (2021) rosters into Sleeper with 168 commissioner
 * transactions (verified against Sleeper, Dec 2026). They are roster imports, not acquisitions, and are
 * left out of waiver, free-agent and transaction analytics. The source events are kept.
 */
export const ROSTER_IMPORT = { season: '2022', from: Date.UTC(2022, 6, 5, 0, 0), to: Date.UTC(2022, 6, 6, 6, 0) };
export const STARTUP_DRAFT_SEASON = '2022';
/** The July 5, 2022 startup draft that filled every roster when the league moved to Sleeper (15 rounds of veterans).
 * The Aug 21, 2022 rookie draft (draft 850048519787102208, 6 rounds) is a real GLDL draft and stays a draft. */
export const STARTUP_DRAFT_ID = '850040544435503104';
export const isStartupDraft = (d: { draft_id: string; season: string; settings?: { rounds?: number } }) =>
  d.draft_id === STARTUP_DRAFT_ID || (d.season === STARTUP_DRAFT_SEASON && d.draft_id !== '850048519787102208' && (d.settings?.rounds ?? 0) >= 10);
/**
 * Feb 20, 2026: the supplemental draft for the three new teams (Colin, Curtis & Josiah, Creighton) was held in
 * person; the commissioner then entered the picks in Sleeper as commissioner moves (verified against Sleeper,
 * Dec 2026). They are labeled as the supplemental draft, not as commissioner moves. Sleeper's entry order is kept,
 * but it may not be the order the picks were made in the room.
 */
export const EXPANSION = { season: '2026', from: Date.UTC(2026, 1, 20, 3, 0), to: Date.UTC(2026, 1, 20, 4, 30), rosters: [5, 9, 10] };
export const isExpansionPick = (season: string, type: string, ts: number, adds: Record<string, number> | undefined) =>
  season === EXPANSION.season && type === 'commissioner' && ts >= EXPANSION.from && ts < EXPANSION.to && Object.values(adds ?? {}).some((r) => EXPANSION.rosters.includes(Number(r)));
/** 2026 offseason, before the supplemental draft: every team first cut down to the usual 20 keepers, then the league
 *  required a few more cuts per existing team to make room for three new teams (Kyle, Dec 2026). Drop-only moves in
 *  that window are candidates; splitOffseasonCuts decides which ones were the keeper cutdown. */
export const isExpansionCut = (season: string, ts: number, adds: Record<string, number> | null | undefined, drops: Record<string, number> | null | undefined, picks: number) =>
  season === EXPANSION.season && ts < EXPANSION.from && !Object.keys(adds ?? {}).length && Object.keys(drops ?? {}).length > 0 && picks === 0;
export const KEEPER_LIMIT = 20;
/** Sorts the drop-only moves before the supplemental draft by roster size (starting from each team's final 2025 roster): a cut
 *  that left the roster at 20 or more was the normal keeper cutdown (an ordinary release, as in every other year);
 *  one made at 20 or fewer was a league-required expansion cut; one that went from above 20 to below it holds some
 *  of each (Sleeper doesn't say which player was which), so it's labeled as both. Rosters with no known starting
 *  size keep the expansion label. */
export function splitOffseasonCuts(events: MoveEvent[], start: Map<number, number>): MoveEvent[] {
  const n = new Map(start);
  return events.map((e) => {
    if (e.season !== EXPANSION.season || e.ts >= EXPANSION.from) return e;
    let out = e;
    if (e.kind === 'expansion_cut') {
      const rids = [...new Set(e.legs.filter((l) => l.to == null && l.from != null).map((l) => l.from!))];
      if (rids.length === 1 && n.has(rids[0])) {
        const before = n.get(rids[0])!, after = before - e.legs.filter((l) => l.to == null && l.from === rids[0] && isPlayer(l.asset)).length;
        out = after >= KEEPER_LIMIT ? { ...e, kind: (e.sourceType ?? 'commissioner') as MoveEvent['kind'] } : before <= KEEPER_LIMIT ? e : { ...e, kind: 'offseason_cut' };
      }
    }
    for (const l of e.legs) if (isPlayer(l.asset)) { if (l.from != null && n.has(l.from)) n.set(l.from, n.get(l.from)! - 1); if (l.to != null && n.has(l.to)) n.set(l.to, n.get(l.to)! + 1); }
    return out;
  });
}
export const isRosterImport = (season: string, type: string, ts: number) => season === ROSTER_IMPORT.season && type === 'commissioner' && ts >= ROSTER_IMPORT.from && ts < ROSTER_IMPORT.to;

/** Activity that counts as a manager's own move (excludes imports, administrative pick edits and the draft). */
export const isManagerMove = (e: MoveEvent) => e.kind === 'trade' || e.kind === 'waiver' || e.kind === 'free_agent' || e.kind === 'commissioner';

/** When each week began, from the moves themselves: Sleeper stamps every transaction with the week it was created
 *  in ("leg"), so a week starts no later than its first transaction. Returns [week, start] pairs, oldest first. */
export function weekStarts(txs: { leg?: number; created?: number }[]): [number, number][] {
  const first = new Map<number, number>();
  for (const t of txs) if ((t.leg ?? 0) >= 1 && t.created) first.set(t.leg!, Math.min(first.get(t.leg!) ?? Infinity, t.created));
  const out = [...first].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < out.length; i++) if (out[i][1] < out[i - 1][1]) out[i][1] = out[i - 1][1]; // a stray early stamp can't move a week back
  return out;
}
/** The week a moment falls in, by those starts (null before the first). */
export const weekAt = (starts: [number, number][], ts: number): number | null => { let w: number | null = null; for (const [leg, at] of starts) if (at <= ts) w = leg; return w; };

export function normalize(seasons: SeasonMoves[]): MoveEvent[] {
  const ev: MoveEvent[] = [];
  for (const s of seasons) {
    const starts = weekStarts(s.transactions);
    for (const t of s.transactions) {
      if (t.status !== 'complete') continue;
      const legs: Leg[] = [];
      for (const [pid, to] of Object.entries(t.adds ?? {})) legs.push({ asset: playerAsset(pid), from: t.type === 'trade' ? (t.drops?.[pid] ?? null) : null, to });
      for (const [pid, from] of Object.entries(t.drops ?? {})) if (!(t.adds && pid in t.adds && t.type === 'trade')) legs.push({ asset: playerAsset(pid), from, to: null });
      for (const d of t.draft_picks ?? []) legs.push({ asset: (s.season === DRAFT_2026_LEAGUE && d.season === '2026' ? relabeled(d.round, d.roster_id) : null) ?? pickAsset(d.season, d.round, d.roster_id), from: d.previous_owner_id, to: d.owner_id });
      const ts = t.status_updated ?? t.created;
      // Commissioner edits that only move draft picks are administrative (e.g. making room for new teams' picks), not trades.
      const adminPick = t.type === 'commissioner' && (t.draft_picks ?? []).length > 0 && !Object.keys(t.adds ?? {}).length && !Object.keys(t.drops ?? {}).length;
      const kind: MoveEvent['kind'] = isRosterImport(s.season, t.type, t.created ?? ts) ? 'import' : isExpansionPick(s.season, t.type, t.created ?? ts, t.adds ?? undefined) ? 'expansion' : adminPick ? 'admin_pick' : t.type !== 'trade' && isExpansionCut(s.season, t.created ?? ts, t.adds, t.drops, (t.draft_picks ?? []).length) ? 'expansion_cut' : t.type;
      // Sleeper's leg is the week a move was created; a trade accepted later belongs to the week it completed
      // (the Oct 9, 2026 Barkley trade was stamped Week 1, offered then and accepted in Week 5)
      const done = t.type === 'trade' && t.status_updated ? weekAt(starts, t.status_updated) : null;
      const leg = done != null && done > (t.leg ?? 0) ? done : t.leg ?? 0;
      ev.push({ id: t.transaction_id, kind, sourceType: t.type, season: s.season, leg, ts, legs, ...(leg !== (t.leg ?? 0) ? { sourceLeg: t.leg ?? 0 } : {}) });
    }
    for (const { draft, picks } of s.drafts) {
      const slotMap = draft.slot_to_roster_id ?? {};
      for (const p of picks) {
        const real = draft.draft_id === DRAFT_2026_ID ? realPick(p.pick_no) : null;
        const round = real?.round ?? p.round, slot = real?.slot ?? p.draft_slot;
        const orig = real ? real.orig ?? Number(p.roster_id) : lottery2025(draft.draft_id, p.pick_no) ?? Number(slotMap[String(p.draft_slot)] ?? p.roster_id);
        const pick = real?.asset ?? pickAsset(draft.season, p.round, orig);
        // The July 2022 startup "draft" only loaded the existing 2021 rosters into Sleeper: it is part of the import. The Aug 2022 rookie draft is real.
        if (isStartupDraft(draft)) { ev.push({ id: `draft-${draft.draft_id}-${p.pick_no}`, kind: 'import', season: draft.season, leg: 0, ts: (draft.start_time ?? 0) + p.pick_no, legs: [{ asset: playerAsset(p.player_id), from: null, to: Number(p.roster_id) }] }); continue; }
        ev.push({ id: `draft-${draft.draft_id}-${p.pick_no}`, kind: 'draft', season: draft.season, leg: 0, ts: (draft.start_time ?? 0) + p.pick_no, legs: [{ asset: playerAsset(p.player_id), from: null, to: Number(p.roster_id) }], draft: { round, pickNo: p.pick_no, slot, pick, orig, n: real ? (round ? (round - 1) * 10 + slot : 0) : p.pick_no } });
      }
    }
  }
  return ev.sort(cmpStamp);
}

// ---------- trade tree ----------

export type Outcome =
  | { kind: 'traded'; event: MoveEvent; packageOut: AssetId[]; received: TreeNode[] }
  | { kind: 'drafted'; event: MoveEvent; player: TreeNode }
  | { kind: 'dropped'; event: MoveEvent }
  | { kind: 'held' }
  | { kind: 'unknown'; reason: string }
  | { kind: 'loop' };
export interface TreeNode { asset: AssetId; holder: number; since: Stamp; outcome: Outcome; sharedWith: number }

export interface TreeCtx { events: MoveEvent[]; currentRosters?: Map<number, Set<string>>; completedDrafts: Set<string> }

/** Follow an asset from the moment `holder` received it. Never assigns a package's value to each asset. */
export function follow(ctx: TreeCtx, asset: AssetId, holder: number, since: Stamp, seen: Set<string>, depth = 0, sharedWith = 0): TreeNode {
  const node = (outcome: Outcome): TreeNode => ({ asset, holder, since, outcome, sharedWith });
  const key = `${asset}@${holder}@${since.season}:${since.leg}:${since.ts}`;
  if (seen.has(key) || depth > 14) return node({ kind: 'loop' });
  seen.add(key);
  const later = ctx.events.filter((e) => cmpStamp(e, since) > 0);
  if (isPick(asset)) {
    const p = parsePick(asset);
    const next = later.find((e) => (e.kind === 'trade' && e.legs.some((l) => l.asset === asset && l.from === holder)) || (e.kind === 'draft' && e.draft?.pick === asset));
    if (!next) {
      if (ctx.completedDrafts.has(p.season)) return node({ kind: 'unknown', reason: `The ${p.season} draft is complete but this pick’s selection is not in the data` });
      return node({ kind: 'held' });
    }
    if (next.kind === 'draft') {
      const pl = next.legs[0];
      return node({ kind: 'drafted', event: next, player: follow(ctx, pl.asset, pl.to ?? holder, next, seen, depth + 1) });
    }
    return tradedNode(ctx, next, asset, holder, seen, depth, node);
  }
  const next = later.find((e) => e.legs.some((l) => l.asset === asset && (l.from === holder || (l.from === null && l.to !== holder && e.kind !== 'draft'))));
  if (!next) {
    const cur = ctx.currentRosters?.get(holder);
    if (!cur) return node({ kind: 'held' });
    return cur.has(asset.slice(7)) ? node({ kind: 'held' }) : node({ kind: 'unknown', reason: 'No later move recorded, but the player is no longer on this roster' });
  }
  const leg = next.legs.find((l) => l.asset === asset)!;
  if (next.kind === 'trade' && leg.from === holder) return tradedNode(ctx, next, asset, holder, seen, depth, node);
  if (leg.to === null) return node({ kind: 'dropped', event: next });
  return node({ kind: 'unknown', reason: 'Moved to another roster without a recorded trade or drop' });
}

function tradedNode(ctx: TreeCtx, e: MoveEvent, asset: AssetId, holder: number, seen: Set<string>, depth: number, node: (o: Outcome) => TreeNode): TreeNode {
  const out = e.legs.filter((l) => l.from === holder && l.to !== null).map((l) => l.asset);
  const inc = e.legs.filter((l) => l.to === holder && l.from !== null);
  const received = inc.map((l) => follow(ctx, l.asset, holder, e, seen, depth + 1, out.length - 1));
  void asset;
  return node({ kind: 'traded', event: e, packageOut: out, received });
}

/** Root of a trade tree: for each team in the trade, what it received and where each asset went. */
export function tradeTree(ctx: TreeCtx, tradeId: string) {
  const e = ctx.events.find((x) => x.id === tradeId && x.kind === 'trade');
  if (!e) return null;
  const rosters = [...new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null))];
  const seen = new Set<string>();
  return {
    event: e,
    sides: rosters.map((r) => {
      const gave = e.legs.filter((l) => l.from === r && l.to !== null).map((l) => l.asset);
      const got = e.legs.filter((l) => l.to === r && l.from !== null);
      return { roster: r, gave, received: got.map((l) => follow(ctx, l.asset, r, e, seen, 0, Math.max(0, gave.length - 1))) };
    }),
  };
}

/** Count tree nodes (for summaries) and collect terminal outcomes. */
export function flatten(n: TreeNode, out: TreeNode[] = []): TreeNode[] {
  out.push(n);
  if (n.outcome.kind === 'traded') n.outcome.received.forEach((c) => flatten(c, out));
  if (n.outcome.kind === 'drafted') flatten(n.outcome.player, out);
  return out;
}

// ---------- production ----------

/** Sleeper files every move made before the season under Week 1. */
export const preseason = (e: MoveEvent) => e.leg <= 1 && e.ts > 1e11 && new Date(e.ts).getMonth() < 8;

export interface WeekRoster { season: string; week: number; roster: number; players: string[]; starters: string[]; pp: Record<string, number> }

export function weekRosters(season: string, raw: Record<number, SMatchup[]>): WeekRoster[] {
  return Object.entries(raw).flatMap(([w, list]) => list.map((m) => ({ season, week: +w, roster: m.roster_id, players: m.players ?? [], starters: m.starters ?? [], pp: m.players_points ?? {} })));
}

export interface Production { total: number; started: number; weeks: number; startedWeeks: number }
/** Points a player scored while on `roster`, and points that counted in a lineup, between two stamps (inclusive). */
export function production(wr: WeekRoster[], pid: string, roster: number, from: Stamp, to?: Stamp): Production {
  const res: Production = { total: 0, started: 0, weeks: 0, startedWeeks: 0 };
  for (const w of wr) {
    if (w.roster !== roster || !w.players.includes(pid)) continue;
    const at = { season: w.season, leg: w.week, ts: 0 };
    if (at.season < from.season || (at.season === from.season && at.leg < from.leg)) continue;
    if (to && (at.season > to.season || (at.season === to.season && at.leg > to.leg))) continue;
    const p = w.pp[pid] ?? 0;
    res.total += p; res.weeks++;
    if (w.starters.includes(pid)) { res.started += p; res.startedWeeks++; }
  }
  res.total = Math.round(res.total * 100) / 100; res.started = Math.round(res.started * 100) / 100;
  return res;
}

/** Production of a tree node's own holding period (not its descendants). */
export function nodeProduction(wr: WeekRoster[], n: TreeNode): Production | null {
  if (isPick(n.asset)) return null;
  const end = n.outcome.kind === 'traded' || n.outcome.kind === 'dropped' ? n.outcome.event : undefined;
  return production(wr, n.asset.slice(7), n.holder, n.since, end);
}

export function playerTimeline(events: MoveEvent[], pid: string) {
  const a = playerAsset(pid);
  return events.filter((e) => e.legs.some((l) => l.asset === a));
}

// ---------- rescinded trades ----------

const legKey = (l: Leg) => `${l.asset}|${l.from}|${l.to}`;
/** A trade followed later (same season) by its exact mirror image was undone; both are removed. */
export function dropReversedTrades(events: MoveEvent[]): { kept: MoveEvent[]; rescinded: MoveEvent[] } {
  const trades = events.filter((e) => e.kind === 'trade');
  const gone = new Set<string>();
  for (let i = 0; i < trades.length; i++) {
    const a = trades[i]; if (gone.has(a.id)) continue;
    const mirror = new Set(a.legs.map((l) => legKey({ asset: l.asset, from: l.to, to: l.from })));
    const b = trades.slice(i + 1).find((x) => !gone.has(x.id) && x.season === a.season && x.legs.length === a.legs.length && x.legs.every((l) => mirror.has(legKey(l))));
    if (b) { gone.add(a.id); gone.add(b.id); }
  }
  return { kept: events.filter((e) => !gone.has(e.id)), rescinded: events.filter((e) => gone.has(e.id)) };
}

export interface RescindRule { people: string[]; playerName: string; note: string }
/** Officially rescinded trades named by the league (matched by the managers involved and a player in the deal). */
export function dropNamedRescinds(events: MoveEvent[], rules: RescindRule[], peopleOf: (season: string, rid: number) => string[], nameOf: (pid: string) => string) {
  const gone = new Set<string>();
  for (const r of rules) {
    const hits = events.filter((e) => {
      if (e.kind !== 'trade') return false;
      const ppl = new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null).flatMap((rid) => peopleOf(e.season, rid)));
      return r.people.every((p) => ppl.has(p)) && e.legs.some((l) => l.asset.startsWith('player:') && nameOf(l.asset.slice(7)).toLowerCase() === r.playerName.toLowerCase());
    });
    for (const h of hits) {
      gone.add(h.id);
      // if Sleeper recorded a manual undo as separate trades, drop the mirror moves too
      const mirror = new Set(h.legs.map((l) => legKey({ asset: l.asset, from: l.to, to: l.from })));
      events.filter((x) => x.kind === 'trade' && x.season === h.season && cmpStamp(x, h) > 0 && x.legs.length && x.legs.every((l) => mirror.has(legKey(l)))).forEach((x) => gone.add(x.id));
    }
  }
  return { kept: events.filter((e) => !gone.has(e.id)), rescinded: events.filter((e) => gone.has(e.id)) };
}

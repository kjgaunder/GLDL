// Transactions, drafts, trade trees, player timelines and production tracking.
import type { SDraft, SDraftPick, SMatchup, STransaction } from './sleeper';

export type AssetId = string; // player:<id> | pick:<season>:<round>:<originalRosterId>
export const playerAsset = (id: string): AssetId => `player:${id}`;
export const pickAsset = (season: string, round: number, orig: number): AssetId => `pick:${season}:${round}:${orig}`;
export const isPick = (a: AssetId) => a.startsWith('pick:');
export const parsePick = (a: AssetId) => { const [, season, round, orig] = a.split(':'); return { season, round: +round, orig: +orig }; };

/** Order key: season, then timestamp (Sleeper ms), then week. Drafts use the draft start time. */
export interface Stamp { season: string; leg: number; ts: number }
export const cmpStamp = (a: Stamp, b: Stamp) => a.season.localeCompare(b.season) || a.ts - b.ts || a.leg - b.leg;

export interface Leg { asset: AssetId; from: number | null; to: number | null }
export interface MoveEvent extends Stamp {
  id: string; kind: 'trade' | 'waiver' | 'free_agent' | 'commissioner' | 'draft';
  legs: Leg[]; // for adds: from null; for drops: to null
  bid?: number; draft?: { round: number; pickNo: number; slot: number; pick: AssetId };
}

export interface SeasonMoves { season: string; transactions: STransaction[]; drafts: { draft: SDraft; picks: SDraftPick[] }[] }

export function normalize(seasons: SeasonMoves[]): MoveEvent[] {
  const ev: MoveEvent[] = [];
  for (const s of seasons) {
    for (const t of s.transactions) {
      if (t.status !== 'complete') continue;
      const legs: Leg[] = [];
      for (const [pid, to] of Object.entries(t.adds ?? {})) legs.push({ asset: playerAsset(pid), from: t.type === 'trade' ? (t.drops?.[pid] ?? null) : null, to });
      for (const [pid, from] of Object.entries(t.drops ?? {})) if (!(t.adds && pid in t.adds && t.type === 'trade')) legs.push({ asset: playerAsset(pid), from, to: null });
      for (const d of t.draft_picks ?? []) legs.push({ asset: pickAsset(d.season, d.round, d.roster_id), from: d.previous_owner_id, to: d.owner_id });
      ev.push({ id: t.transaction_id, kind: t.type, season: s.season, leg: t.leg ?? 0, ts: t.status_updated ?? t.created, legs, bid: t.settings?.waiver_bid ?? undefined });
    }
    for (const { draft, picks } of s.drafts) {
      const slotMap = draft.slot_to_roster_id ?? {};
      for (const p of picks) {
        const orig = Number(slotMap[String(p.draft_slot)] ?? p.roster_id);
        const pick = pickAsset(draft.season, p.round, orig);
        ev.push({ id: `draft-${draft.draft_id}-${p.pick_no}`, kind: 'draft', season: draft.season, leg: 0, ts: (draft.start_time ?? 0) + p.pick_no, legs: [{ asset: playerAsset(p.player_id), from: null, to: Number(p.roster_id) }], draft: { round: p.round, pickNo: p.pick_no, slot: p.draft_slot, pick } });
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

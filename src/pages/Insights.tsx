import { liveParams } from '../lib/query';
import { AwardRace } from '../components/AwardRace';
import { Storylines, useSeasonStats, useStoryCtx } from '../components/Storylines';
import { JSection, JumpCards } from '../components/JumpCards';
import { PlayerImpact } from './PlayerImpact';
import { awardStories, playerStories, statPlayerStories } from '../lib/stories';
import { PlayerSplits } from './Splits';
import { colsFor, liveCols, showStat } from '../lib/posStats';
import { PLink, EmbedCtx, useParamKey } from '../components/nav';
import { tradeLenses, UNRESOLVED_SHARE, IMMEDIATE_WEEKS, type Lens, type TradeEval } from '../lib/tradeLenses';
import { Related } from '../components/nav';
import { BoomCard } from './BoomBust';
import { useByes, isBye } from '../lib/byes';
import { margin, dp, pairDecimals, plural, ordinal, num } from '../lib/format';
import { Badge } from '../components/art';
import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams, useParams } from 'react-router-dom';
import { useValues } from './valueData';
import { MarketNote, TierBadge } from './ValuesPage';
import { useValueHistory } from '../lib/snapshots';
import { MODEL } from '../lib/valuation';
import { usePickRows } from './DraftHindsight';
import { useAsync } from '../lib/hooks';
import { fantasyPoints } from '../lib/scoring';
import { sleeper } from '../lib/sleeper';
import { assetValueNow, draftedMap, pickValue, playerValues, type PVal } from '../lib/values';
import { classSummaries, PICK_LABELS } from '../lib/draftGrades';
import { itemLines, sideReturns, returnGap, tradePartners, type SideReturn } from '../lib/tradeStats';
import { useLeague } from '../lib/context';
import { peopleSorted } from '../lib/history';
import { seasonAwards, type Ranked } from '../lib/awards';
import { isRookie } from '../lib/rookie';
import { useAwardRows } from '../lib/useAwardRows';
import type { AwardRow } from '../lib/backend';
import type { PersonId } from '../data/league';
import { DataStatus, People, realError, h2hLink } from '../components/ui';
import { useAll, useMoves, usePlayers, useSeasonParam } from './exploreData';
import { playerName, playerPositions, type AllData, type MovesData } from '../lib/allData';
import { isManagerMove, isPick, nodeProduction, parsePick, pickName, playerTimeline, production, SUPPLEMENTAL, tradeTree, type MoveEvent, type TreeNode, type AssetId } from '../lib/moves';
import { optimalLineup, seasonAnalytics } from '../lib/analytics';
import { proveStatus, scenario, simulate, type OTeam, type Played, type Remaining, type Proof } from '../lib/odds';
import { distribution, makeSchedule, replay, type WhatIfMode, type WTeam } from '../lib/whatif';
import { weeklyRecap } from '../lib/recap';
import { pairWeek, regularWeeks, standings, teamPeopleLabel, shortTeam, DIVISIONAL_FROM, type SeasonData, type Team , personName } from '../lib/model';
import type { SPlayer } from '../lib/sleeper';
import type { Schedule } from '../lib/schedule';
import { fmtDate } from '../lib/time';
import { rulesForSeason, ruleHref } from '../data/seasonRules';
import { PlayerBio, WeekByWeek } from './PlayerBio';
import { Bars } from '../components/Bars';
import { PlayerHero, ThisWeek } from './PlayerParts';
import { GameLog } from './PlayerGameLog';
import { DynastyOutlook, RatingsCard } from './PlayerDynasty';
import { HistorySummary, PlayerDeals } from './PlayerDeals';
import { DraftClass } from './DraftHindsight';
import { DataTable, Skeleton, Fold } from '../components/kit';
import { StatInfo } from '../components/StatInfo';
import { PlayerRecent } from '../components/FormStrip';
import { PlayerShelf } from '../components/Badges';
import { calcHref } from '../lib/tradeLinks';

type Players = Record<string, SPlayer> | undefined;
const pct = (x: number) => `${(x * 100).toFixed(x > 0 && x < 0.01 ? 1 : 0)}%`;
const f2 = (x: number) => margin(x);

function Head({ crumb, title, children }: { crumb: ReactNode; title: string; children?: ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow">{crumb}</div><h1>{title}</h1></div>{children}</div>;
}
function SeasonSelect({ all, season, set, filter }: { all?: AllData; season: string; set: (k: string, v: string | null) => void; filter?: (s: SeasonData) => boolean }) {
  const list = (all?.seasons ?? []).filter(filter ?? (() => true));
  return <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}>{list.map((s) => <option key={s.season}>{s.season}</option>)}</select>;
}
const teamOf = (all: AllData | undefined, season: string, roster: number | null): Team | undefined => (roster == null ? undefined : all?.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === roster));
function Owner({ all, season, roster }: { all?: AllData; season: string; roster: number | null }) {
  const t = teamOf(all, season, roster);
  return t ? <People ids={t.people} /> : <span className="muted">{roster == null ? 'Free agency' : `Roster ${roster}`}</span>;
}
function assetLabel(a: AssetId, players: Players, all?: AllData, season?: string): string {
  if (isPick(a)) {
    const p = parsePick(a);
    const orig = teamOf(all, season ?? all?.seasons[0]?.season ?? '', p.orig) ?? teamOf(all, all?.seasons[0]?.season ?? '', p.orig);
    return pickName(a, orig ? teamPeopleLabel(orig.people) : undefined);
  }
  const id = a.slice(7);
  const pos = playerPositions(players, id)[0];
  return `${playerName(players, id)}${pos ? ` · ${pos}` : ''}`;
}
function AssetLink({ a, players, all, season }: { a: AssetId; players: Players; all?: AllData; season?: string }) {
  return isPick(a) ? <span>{assetLabel(a, players, all, season)}</span> : <Link to={`/explore/player/${a.slice(7)}`}>{assetLabel(a, players, all, season)}</Link>;
}
const when = (e: MoveEvent) => `${e.ts > 1e11 ? fmtDate(new Date(e.ts), { month: 'short', day: 'numeric', year: 'numeric' }) : e.season}${e.kind !== 'draft' && e.leg ? ` · Wk ${e.leg}` : ''}`;
const KIND: Record<string, string> = { trade: 'Trade', waiver: 'Waiver claim', free_agent: 'Free agent', commissioner: 'Commissioner move', expansion_cut: '2026 expansion roster cut', offseason_cut: '2026 offseason cut (keeper cutdown and expansion)', draft: 'Draft', import: 'Roster import (Jul 5, 2022)', admin_pick: 'Administrative pick change', supplemental: 'Supplemental draft (Feb 2026)' };

function Loading({ all, moves, need }: { all: ReturnType<typeof useAll>; moves?: ReturnType<typeof useMoves>; need: string }) {
  const err = realError(all) || (moves && realError(moves));
  if (err) return <div className="notice">{need} needs Sleeper data, which is not loading: {err.message} <Link to="/status">Connection check</Link></div>;
  return <div className="card empty">Loading {need.toLowerCase()} from Sleeper…</div>;
}
function Missing({ m }: { m?: MovesData }) {
  if (!m?.missing.length) return null;
  return <div className="notice" style={{ margin: '10px 0' }}>Not available: {m.missing.join(', ')}. {m.missing.length >= (m.seasonMoves.length * 2) ? 'In the claude.ai preview only a snapshot of team scores is included; the deployed site loads these from Sleeper.' : ''}</div>;
}

// ---------------- transactions ----------------

export function Moves() {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  // on Trades & moves its filters get their own names (Every trade uses the same ones); the season and owner stay shared
  const K = useParamKey();
  const [q, setQ] = useState(sp.get(K('q')) ?? ''); const [lim, setLim] = useState(60);
  const kind = sp.get(K('kind')) ?? 'moves', season = sp.get('season') ?? 'all', owner = sp.get('owner') ?? 'all', sort = sp.get(K('sort')) ?? 'new';
  const showVal = sp.get(K('val')) === '1';
  const own = (k: string) => (k === 'owner' ? k : K(k)); // the owner is shared with Every trade (one owner picker, in the viewing bar)
  const setP = (k: string, v: string, def: string) => { const n = liveParams(sp); if (v === def) n.delete(own(k)); else n.set(own(k), v); setSp(n, { replace: true }); setLim(60); };
  const list = useMemo(() => {
    const ev = [...(moves.data?.events ?? [])];
    if (sort === 'new') ev.reverse();
    const ql = q.trim().toLowerCase();
    const kindOk = (e: MoveEvent) => kind === 'everything' || (kind === 'moves' ? isManagerMove(e) : e.kind === kind);
    const ownerOk = (e: MoveEvent) => owner === 'all' || e.legs.some((l) => [l.from, l.to].some((r) => r != null && teamOf(all.data, e.season, r)?.people.includes(owner as never)));
    return ev.filter((e) => kindOk(e) && (season === 'all' || e.season === season) && ownerOk(e) && (!ql || [
      ...e.legs.map((l) => assetLabel(l.asset, players.data, all.data, e.season)),
      ...e.legs.flatMap((l) => [teamOf(all.data, e.season, l.from), teamOf(all.data, e.season, l.to)].filter(Boolean).flatMap((t) => [teamPeopleLabel(t!.people), t!.teamName])),
    ].join(' ').toLowerCase().includes(ql)));
  }, [moves.data, q, kind, season, owner, sort, players.data, all.data]);
  return (
    <>
      <Head crumb="Transactions" title="Transactions"><DataStatus states={[all, moves]} /></Head>
      <div className="chips" style={{ alignItems: 'center' }}>
        <input type="search" aria-label="Search player, manager or team" placeholder="Search player, manager or team" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 220px' }} />
        <select aria-label="Type" value={kind} onChange={(e) => setP('kind', e.target.value, 'moves')}>
          <option value="moves">All manager moves</option><option value="trade">Trades</option><option value="waiver">Waiver claims</option><option value="free_agent">Free agents</option><option value="commissioner">Commissioner moves</option><option value="draft">Draft picks</option><option value="import">Roster imports (Jul 5, 2022)</option><option value="admin_pick">Administrative pick changes</option><option value="everything">Everything</option>
        </select>
        <select aria-label="Season" value={season} onChange={(e) => setP('season', e.target.value, 'all')}><option value="all">All seasons</option>{all.data?.seasons.map((s) => <option key={s.season}>{s.season}</option>)}</select>
        <select aria-label="Owner" value={owner} onChange={(e) => setP('owner', e.target.value, 'all')}><option value="all">All owners</option>{peopleSorted().map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}</select>
        <label className="chip" style={{ gap: 6 }}><input type="checkbox" checked={showVal} onChange={(e) => { const n = liveParams(sp); if (e.target.checked) n.set(K('val'), '1'); else { n.delete(K('val')); if (sort === 'value') n.delete(K('sort')); } setSp(n, { replace: true }); }} /> Show values</label>
      </div>
      <p className="muted" style={{ fontSize: 12.5, margin: '6px 0 0' }}>“All manager moves” leaves out the July 5, 2022 roster imports (the commissioner moving the original rosters into Sleeper) and the draft. Pick “Everything” to see them. Filters combine.</p>
      <Missing m={moves.data} />
      {!moves.data ? <Loading all={all} moves={moves} need="Transactions" /> : (
        <div className="card pad" style={{ marginTop: 10 }}>
          <div className="status">{list.length} moves{realError(players) ? ' · player names unavailable' : ''}</div>
          {showVal ? <ValuedMoves list={list} lim={lim} all={all.data} players={players.data} byValue={sort === 'value'} /> : list.slice(0, lim).map((e) => <EventRowX key={e.id} e={e} all={all.data} players={players.data} />)}
          {!list.length && <div className="empty">{moves.data.events.length ? 'No moves match.' : 'No moves loaded.'}</div>}
          {list.length > lim && <button className="chip" onClick={() => setLim(lim + 100)} style={{ marginTop: 8 }}>Show more</button>}
        </div>
      )}
    </>
  );
}

/** Transactions with today's estimated value next to each asset. Loads the value model only when asked. */
function ValuedMoves({ list, lim, all, players, byValue }: { list: MoveEvent[]; lim: number; all?: AllData; players: Players; byValue: boolean }) {
  const V = useValues();
  const ctx = useMemo(() => (V.vals && V.moves.data && V.cur ? { vals: V.vals, curve: V.curve?.curve, drafted: draftedMap(V.moves.data.events), currentSeason: V.cur.season, teams: V.cur.teams.length } : null), [V.vals, V.curve, V.moves.data, V.cur]);
  if (!ctx) return <div className="muted" style={{ padding: 8 }}>{V.statsMissing ? 'Values are unavailable: Sleeper’s season stats didn’t load.' : 'Loading values…'}</div>;
  const val = (a: string) => assetValueNow(a, ctx);
  const moved = (e: MoveEvent) => e.legs.filter((l) => l.to != null).reduce((s, l) => s + (val(l.asset) ?? 0), 0);
  const rows = byValue ? [...list].sort((a, b) => moved(b) - moved(a)) : list;
  return (
    <>
      <p className="muted" style={{ fontSize: 12, margin: '4px 0 8px' }}>Values are today’s estimates from the GLDL value model (<Link to="/players/values">how it works</Link>), not what the asset was worth on the day. A used pick shows the value of the player it became. Estimates only.</p>
      {rows.slice(0, lim).map((e) => <EventRowX key={e.id} e={e} all={all} players={players} val={val} />)}
    </>
  );
}

function EventRowX({ e, all, players, val }: { e: MoveEvent; all?: AllData; players: Players; val?: (asset: string) => number | null }) {
  return (
    <div className="ev">
      <div>
        <div className="what" style={{ fontSize: 14.5 }}>{KIND[e.kind]}{e.kind === 'draft' && e.draft ? ` · ${e.draft.round}.${String(((e.draft.pickNo - 1) % (all?.seasons[0]?.teams.length || 10)) + 1).padStart(2, '0')}` : ''}{e.kind === 'trade' && <> · <Link to={`/explore/trade/${e.id}`}>trade breakdown ›</Link></>}</div>
        {e.kind === 'supplemental' && <div className="muted small">Held in person for the three new teams; the commissioner entered the picks in Sleeper afterward.</div>}
        <div style={{ fontSize: 13.5 }}>
          {e.legs.map((l, i) => (
            <div key={i}>
              {l.to != null && l.from == null && '+ '}{l.to == null && '− '}
              <AssetLink a={l.asset} players={players} all={all} season={e.season} />
              {val && (() => { const v = val(l.asset); return <span className="vchip" title="Estimated value today">{v == null ? 'no value' : Math.round(v)}</span>; })()}
              {e.kind === 'trade' ? <span className="muted"> → <Owner all={all} season={e.season} roster={l.to} /></span> : l.to != null ? <span className="muted"> · <Owner all={all} season={e.season} roster={l.to} /></span> : <span className="muted"> · <Owner all={all} season={e.season} roster={l.from} /></span>}
            </div>
          ))}
        </div>
        {e.kind === 'trade' && <Link className="small" to={`/explore/trades?tab=butterfly&e=${encodeURIComponent(e.id)}&k=trade`}>Butterfly effect: what this trade changed ›</Link>}
      </div>
      <div className="when">{when(e)}</div>
    </div>
  );
}

/** The six lenses for one trade, side by side, and whether it's still Unresolved. No overall winner, ever. */
function TradeLensPanel({ ev, nm, label }: { ev: TradeEval; nm: (r: number) => ReactNode; label: (a: string) => string }) {
  const fmt = (l: Lens, v: number | null) => (v == null ? '—' : l.unit === 'value' ? Math.round(v).toLocaleString() : l.unit === 'wins' ? plural(v, 'win') : num(v));
  return (
    <section className="tl">
      <div className={`tl-status ${ev.unresolved ? 'open' : 'done'}`}>
        <b>{ev.unresolved ? 'Unresolved' : ev.picksOut.length ? 'Mostly settled' : 'Settled'}<StatInfo k={ev.unresolved ? 'unresolved' : 'lenses'} /></b>
        <span>{ev.unresolved
          ? <>Unused draft picks are still a big part of {ev.picksOut.filter((p) => p.share == null || p.share >= UNRESOLVED_SHARE).map((p, i) => <span key={p.roster}>{i ? ' and ' : ''}{nm(p.roster)}’s side ({p.assets.map(label).join(', ')}{p.share != null ? `, ${Math.round(p.share * 100)}% of its value today` : ''})</span>)}. Until they’re used, nobody leads this trade overall.</>
          : ev.picksOut.length ? <>A pick is still out ({ev.picksOut.flatMap((p) => p.assets).map(label).join(', ')}), but it’s a small part of the value. The lenses below each tell their own story.</>
          : <>Every pick in the deal has been used. The lenses below each tell their own story; the site never names a winner.</>}</span>
      </div>
      <div className="tl-grid">{ev.lenses.map((l) => (
        <div key={l.key} className="tl-lens">
          <b>{l.label}</b>
          <small>{l.purpose}</small>
          {l.by.map((x) => <div key={x.roster} className={`tl-row ${l.leader === x.roster ? 'lead' : ''}`}><span>{nm(x.roster)}</span><span className="mono">{fmt(l, x.v)}</span></div>)}
          <em>{l.leader == null ? (l.by.every((x) => x.v == null) ? 'Not available yet' : 'Even') : <>Ahead: {nm(l.leader)}</>}</em>
        </div>))}
      </div>
    </section>
  );
}

/** A player's GLDL life in plain sentences, newest first. */
function PlayerTimeline({ pid, events, all }: { pid: string; events: MoveEvent[]; all?: AllData }) {
  const a = `player:${pid}`;
  const O = (season: string, r: number | null) => <Owner all={all} season={season} roster={r} />;
  return (
    <ol className="ptl">
      {events.map((e) => {
        const leg = e.legs.find((l) => l.asset === a); if (!leg) return null;
        const others = e.legs.filter((l) => l.asset !== a && l.to === leg.from && l.from === leg.to).length;
        let text: ReactNode;
        if (e.kind === 'draft' && e.draft) text = <>Drafted by {O(e.season, leg.to)} with pick {e.draft.round}.{String(((e.draft.pickNo - 1) % (all?.seasons[0]?.teams.length || 10)) + 1).padStart(2, '0')} in the {e.season} rookie draft.</>;
        else if (e.kind === 'import') text = <>On {O(e.season, leg.to)}’s original roster from the 2021 startup draft.</>;
        else if (e.kind === 'supplemental') text = <>Taken by {O(e.season, leg.to)} in the in-person supplemental draft.</>;
        else if (e.kind === 'trade') text = <>Traded from {O(e.season, leg.from)} to {O(e.season, leg.to)}{others ? ` in a deal with ${others} other piece${others > 1 ? 's' : ''} coming back` : ''}. <Link to={`/explore/trade/${e.id}`}>See the trade ›</Link></>;
        else if (leg.to != null && leg.from == null) text = <>Picked up by {O(e.season, leg.to)} {e.kind === 'waiver' ? 'off waivers' : e.kind === 'free_agent' ? 'as a free agent' : 'by a commissioner move'}.</>;
        else if (leg.to == null) text = e.kind === 'expansion_cut' ? <>Cut from {O(e.season, leg.from)}’s roster in the 2026 expansion (required by the league before the supplemental draft).</> : e.kind === 'offseason_cut' ? <>Cut from {O(e.season, leg.from)}’s roster in the 2026 offseason: the move took the roster from above the 20-keeper limit to below it, so it holds both keeper cuts and league-required expansion cuts (Sleeper doesn’t say which player was which).</> : <>Dropped by {O(e.season, leg.from)}.</>;
        else text = <>Moved from {O(e.season, leg.from)} to {O(e.season, leg.to)} ({KIND[e.kind] ?? e.kind}).</>;
        return <li key={e.id} className={`ptl-${e.kind}`}><span className="ptl-when">{when(e)}</span><span>{text}</span></li>;
      })}
    </ol>
  );
}

// ---------------- trades & trade tree ----------------

export function Trades() {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const V = useValues();
  const drafted = useMemo(() => (moves.data ? draftedMap(moves.data.events) : new Map<string, string>()), [moves.data]);
  const valueNow = (a: string) => (V.vals && V.cur ? assetValueNow(a, { vals: V.vals, curve: V.curve?.curve, drafted, currentSeason: V.cur.season, teams: V.cur.teams.length }) : null);
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const season = sp.get('season') ?? 'all', owner = sp.get('owner') ?? 'all', sort = sp.get('sort') ?? 'new', size = sp.get('size') ?? 'all';
  const showVal = sp.get('val') === '1';
  const setP = (k: string, v: string, def: string) => setSp((prev) => { const n = liveParams(prev); if (v === def) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const rows = useMemo(() => {
    if (!moves.data) return [];
    return moves.data.events.filter((e) => e.kind === 'trade').map((e) => {
      const tt = tradeTree(moves.data!.ctx, e.id)!;
      const ret = sideReturns(tt, moves.data!.wr);
      return { e, tt, ret, gap: returnGap(ret) };
    });
  }, [moves.data]);
  const peopleOf = (seasonX: string, rid: number) => teamOf(all.data, seasonX, rid)?.people ?? [];
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const out = rows.filter(({ e, tt }) => (season === 'all' || e.season === season)
      && (owner === 'all' || tt.sides.some((sd) => peopleOf(e.season, sd.roster).includes(owner as never)))
      && (size === 'all' || (size === '3' ? tt.sides.length >= 3 : tt.sides.length === 2))
      && (!ql || [...e.legs.map((l) => assetLabel(l.asset, players.data, all.data, e.season)), ...tt.sides.flatMap((sd) => { const t = teamOf(all.data, e.season, sd.roster); return t ? [teamPeopleLabel(t.people), t.teamName] : []; })].join(' ').toLowerCase().includes(ql)));
    const byTs = (x: typeof out[number], y: typeof out[number]) => x.e.ts - y.e.ts || x.e.id.localeCompare(y.e.id);
    if (sort === 'new') out.sort((x, y) => byTs(y, x));
    else if (sort === 'old') out.sort(byTs);
    else if (sort === 'gap') out.sort((x, y) => y.gap - x.gap);
    else if (sort === 'even') out.sort((x, y) => x.gap - y.gap);
    else if (sort === 'assets') out.sort((x, y) => y.e.legs.length - x.e.legs.length);
    else if (sort === 'points') out.sort((x, y) => y.ret.reduce((s, r) => s + r.started, 0) - x.ret.reduce((s, r) => s + r.started, 0));
    return out;
  }, [rows, q, season, owner, size, sort, players.data, all.data]);
  return (
    <>
      <Head crumb="Trades & Draft" title="Trade history"><DataStatus states={[all, moves]} /></Head>
      {/* filters: one sort control (the chip row below), and a tidy two-column grid on phones */}
      <div className="chips filters" style={{ alignItems: 'center' }}>
        <input type="search" aria-label="Search player, manager or team" placeholder="Search player, manager or team" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 200px' }} />
        <select aria-label="Season" value={season} onChange={(e) => setP('season', e.target.value, 'all')}><option value="all">All seasons</option>{all.data?.seasons.map((x) => <option key={x.season}>{x.season}</option>)}</select>
        <select aria-label="Owner" value={owner} onChange={(e) => setP('owner', e.target.value, 'all')}><option value="all">All owners</option>{peopleSorted().map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}</select>
        <select aria-label="Teams in the trade" value={size} onChange={(e) => setP('size', e.target.value, 'all')}><option value="all">Any size</option><option value="2">Two-team</option><option value="3">Three or more teams</option></select>
        <label className="chip" style={{ gap: 6 }}><input type="checkbox" checked={showVal} onChange={(e) => setP('val', e.target.checked ? '1' : '0', '0')} /> Values then & now</label>
      </div>
      <div className="sortbar" role="tablist" aria-label="Sort trades">
        <span className="eyebrow">Sort</span>
        {([['new', 'Newest'], ['old', 'Oldest'], ['gap', 'Biggest points gap'], ['even', 'Most even'], ['points', 'Most points'], ['assets', 'Most assets']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={sort === k} className={`chip ${sort === k ? 'on' : ''}`} onClick={() => { setP('sort', k, 'new'); setTimeout(() => document.getElementById('trade-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }}>{l}</button>)}
      </div>
      <TradeMethod />
      <Missing m={moves.data} />
      {!moves.data ? <Loading all={all} moves={moves} need="Trades" /> : (
        <>
          {list[0] && <TradeSpotlight r={list[0]} label={(a, sx) => assetLabel(a, players.data, all.data, sx)} team={(sx, rid) => teamOf(all.data, sx, rid)}
            ev={tradeLenses({ e: list[0].e, sides: list[0].tt.sides, wr: moves.data!.wr, games: all.data?.games ?? [], valueNow, developing: (pid) => (players.data?.[pid]?.years_exp ?? 9) <= 1 })} />}
          <details className="card pad" style={{ margin: '8px 0' }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Trade leaderboards</summary><TradeLeaders rows={rows} all={all.data} /></details>
          <div id="trade-list" className="status" style={{ margin: '8px 0', scrollMarginTop: 90 }}>{list.length} trade{list.length === 1 ? '' : 's'}{list.length !== rows.length ? ` of ${rows.length}` : ''} · sorted by {({ new: 'newest', old: 'oldest', gap: 'most lopsided (lineup points)', even: 'most even', points: 'most lineup points', assets: 'most assets moved' } as Record<string, string>)[sort] ?? sort}</div>
          {!list.length ? <div className="card empty">{rows.length ? 'No trades match. Filters combine; try removing one.' : 'No trades found.'}</div> : showVal
            ? <ValuedTrades list={list} all={all.data} players={players.data} />
            : <div className="mlist" style={{ gridTemplateColumns: '1fr' }}>{list.map((r) => <TradeCard key={r.e.id} r={r} all={all.data} players={players.data} />)}</div>}
        </>
      )}
    </>
  );
}

type TradeRow = { e: MoveEvent; tt: NonNullable<ReturnType<typeof tradeTree>>; ret: SideReturn[]; gap: number };

function TradeCard({ r, all, players, val }: { r: TradeRow; all?: AllData; players: Players; val?: { now: (a: string) => number | null; then: (a: string, season: string) => number | null } }) {
  const { e, tt, ret } = r;
  return (
    <Link to={`/explore/trade/${e.id}`} className="card match" style={{ display: 'block' }}>
      <div className="mhead"><span>Trade · {when(e)}</span><span className="eyebrow">What each side got ›</span></div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
        {tt.sides.map((sd) => {
          const rr = ret.find((x) => x.roster === sd.roster)!;
          const sum = (f: (a: string) => number | null) => sd.received.reduce<number | null>((t, n) => { const v = f(n.asset); return v == null ? t : (t ?? 0) + v; }, null);
          return (
            <div key={sd.roster}>
              <div className="what"><Owner all={all} season={e.season} roster={sd.roster} /> received</div>
              <div style={{ fontSize: 13 }}>{sd.received.map((n) => (
                <div key={n.asset}>{assetLabel(n.asset, players, all, e.season)}{n.outcome.kind === 'drafted' ? ` → ${assetLabel(n.outcome.player.asset, players)}` : ''}
                  {val && <><span className="vchip" title="Estimated value when traded">then {fmtV(val.then(n.asset, e.season))}</span><span className="vchip" title="Estimated value today">now {fmtV(val.now(n.asset))}</span></>}
                </div>))}</div>
              <div className="mono" style={{ fontSize: 12, marginTop: 4 }}>{f2(rr.started)} lineup pts · {f2(rr.total)} scored while rostered{rr.pending ? ` · ${rr.pending} pick${rr.pending > 1 ? 's' : ''} unused` : ''}</div>
              {val && <div className="mono" style={{ fontSize: 12 }}>Package: then {fmtV(sum((a) => val.then(a, e.season)))} · now {fmtV(sum(val.now))}</div>}
            </div>
          );
        })}
      </div>
    </Link>
  );
}
const fmtV = (v: number | null) => (v == null ? '—' : String(Math.round(v)));

function ValuedTrades({ list, all, players }: { list: TradeRow[]; all?: AllData; players: Players }) {
  const V = useValues();
  const seasons = useMemo(() => [...new Set(list.map((r) => r.e.season))], [list]);
  const stats = useAsync(async () => {
    const need = [...new Set(seasons.flatMap((x) => [String(+x - 1), String(+x - 2)]))];
    const got = await Promise.all(need.map((x) => sleeper.seasonStats(x).then((r) => r.data).catch(() => undefined)));
    return Object.fromEntries(need.map((x, i) => [x, got[i]]));
  }, [seasons.join(',')]);
  const thenVals = useMemo(() => {
    if (!stats.data || !V.players.data || !V.cur) return null;
    const m = new Map<string, Map<string, PVal>>();
    for (const x of seasons) m.set(x, playerValues(V.players.data, stats.data[String(+x - 1)], stats.data[String(+x - 2)], V.cur.league.scoring_settings ?? {}, V.cur.league.roster_positions, V.cur.teams.length, { ageOffset: Number(V.cur.season) - Number(x) }));
    return m;
  }, [stats.data, V.players.data, V.cur, seasons]);
  if (!V.vals || !V.moves.data || !V.cur || !thenVals) return <div className="card pad muted">{V.statsMissing ? 'Values are unavailable: Sleeper’s season stats didn’t load.' : 'Loading values…'}</div>;
  const ctx = { vals: V.vals, curve: V.curve?.curve, drafted: draftedMap(V.moves.data.events), currentSeason: V.cur.season, teams: V.cur.teams.length };
  const now = (a: string) => assetValueNow(a, ctx);
  const then = (a: string, x: string) => {
    if (!a.startsWith('player:')) return V.curve ? (() => { const p = parsePick(a); return pickValue(V.curve!.curve, p.season, p.round, null, String(+x - 1), V.cur!.teams.length); })() : null;
    const v = thenVals.get(x)?.get(a.slice(7));
    return v && v.basis === 'production' ? v.value : null;
  };
  return (
    <>
      <p className="muted" style={{ fontSize: 12 }}>“Then” runs the same value model with only the two NFL seasons before the trade season, and each player’s age at the time. Players with little NFL production before the trade show — rather than a guess. Picks use today’s pick curve. All values are estimates.</p>
      <div className="mlist" style={{ gridTemplateColumns: '1fr' }}>{list.map((r) => <TradeCard key={r.e.id} r={r} all={all} players={players} val={{ now, then }} />)}</div>
    </>
  );
}

function TradeMethod() {
  return (
    <details className="card pad" style={{ margin: '8px 0', fontSize: 13 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>How trades are measured</summary>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.5 }}>
        <li><b>Lineup points</b>: points the received players scored while in that team’s starting lineup, from the trade on. This is what actually helped win games.</li>
        <li><b>Scored while rostered</b>: all their points on that team, bench included.</li>
        <li>A pick counts through the player drafted with it, never both. If the team flips what it got in a later trade, the new pieces keep counting for it; anything that leaves stops counting. Every asset is counted once.</li>
        <li>Both sides are measured over the same weeks, starting the week the trade was accepted (not the week it was offered).</li>
        <li><b>Six lenses</b> on each trade page: Immediate impact (lineup points in the first {IMMEDIATE_WEEKS} weeks), Realized production (lineup points so far), Current asset value and Future potential (site value estimates), Competitive impact (wins the deal’s players decided) and Long-term outcome (the whole trade tree). Each can point a different way.</li>
        <li><b>Unresolved</b>: while unused draft picks are a quarter or more of what either side still holds from the deal, the trade is Unresolved and nobody leads it overall.</li>
        <li>The site never declares a trade winner. Points don’t capture depth, playoff runs or what a deal made possible.</li>
      </ul>
    </details>
  );
}

function TradeLeaders({ rows, all }: { rows: TradeRow[]; all?: AllData }) {
  const by = new Map<string, { person: string; trades: number; pts: number }>();
  for (const r of rows) for (const sd of r.ret) {
    const people = teamOf(all, r.e.season, sd.roster)?.people ?? [];
    const k = [...people].sort().join('+'); if (!k) continue;
    const x = by.get(k) ?? { person: k, trades: 0, pts: 0 }; x.trades++; x.pts += sd.started; by.set(k, x);
  }
  const list = [...by.values()];
  const pairs = new Map<string, { k: string; n: number }>();
  for (const pc of tradePartners(rows.map((r) => r.e))) {
    const a = teamOf(all, pc.season, pc.a)?.people ?? [], b = teamOf(all, pc.season, pc.b)?.people ?? [];
    const k = [teamPeopleLabel(a), teamPeopleLabel(b)].sort().join(' ↔ ');
    pairs.set(k, { k, n: (pairs.get(k)?.n ?? 0) + pc.n });
  }
  const topPairs = [...pairs.values()].sort((x, y) => y.n - x.n).slice(0, 5);
  if (!list.length) return null;
  const busiest = [...list].sort((x, y) => y.trades - x.trades).slice(0, 5);
  const best = [...list].sort((x, y) => y.pts - x.pts).slice(0, 5);
  const label = (k: string) => teamPeopleLabel(k.split('+') as never);
  return (
    <div className="grid g3" style={{ margin: '10px 0' }}>
      <section className="card pad"><h3>Most trades</h3>{busiest.map((x) => <div className="ev" key={x.person}><div className="what">{label(x.person)}</div><div className="mono">{x.trades}</div></div>)}</section>
      <section className="card pad"><h3>Most lineup points from trades</h3>{best.map((x) => <div className="ev" key={x.person}><div className="what">{label(x.person)}</div><div className="mono">{num(x.pts)}</div></div>)}<p className="muted" style={{ fontSize: 11.5, margin: '4px 0 0' }}>Total across every trade; co-owned teams count once.</p></section>
      <section className="card pad"><h3>Favorite trade partners</h3>{topPairs.map((x) => <div className="ev" key={x.k}><div className="what" style={{ fontSize: 13 }}>{x.k}</div><div className="mono">{x.n}</div></div>)}</section>
    </div>
  );
}

export function TradePage() {
  const { id = '' } = useParams();
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const V = useValues();
  const [chain, setChain] = useState(false);
  const tt = moves.data ? tradeTree(moves.data.ctx, id) : null;
  const drafted = useMemo(() => (moves.data ? draftedMap(moves.data.events) : new Map<string, string>()), [moves.data]);
  const valueNow = (a: string) => (V.vals && V.cur ? assetValueNow(a, { vals: V.vals, curve: V.curve?.curve, drafted, currentSeason: V.cur.season, teams: V.cur.teams.length }) : null);
  const label = (a: string) => assetLabel(a as AssetId, players.data, all.data, tt?.event.season);
  return (
    <>
      <Head crumb="Trades" title="Trade breakdown" />
      {!moves.data ? <Loading all={all} moves={moves} need="This trade" /> : !tt ? <div className="card empty">Trade not found.</div> : (() => {
        const sides = tt.sides.map((sd) => ({ sd, lines: itemLines(sd, moves.data!.wr) }));
        const tot = sides.map(({ sd, lines }) => ({ roster: sd.roster, started: lines.reduce((a, l) => a + l.started + l.flipStarted, 0), now: lines.flatMap((l) => l.stillHeld).reduce((a, x) => a + (valueNow(x) ?? 0), 0) }));
        const ev = tradeLenses({ e: tt.event, sides: tt.sides, wr: moves.data!.wr, games: all.data?.games ?? [], valueNow: (a) => valueNow(a), developing: (pid) => (players.data?.[pid]?.years_exp ?? 9) <= 1 });
        return <>
          <TradeLensPanel ev={ev} nm={(r) => <Owner all={all.data} season={tt.event.season} roster={r} />} label={label} />
          <p className="muted small" style={{ marginTop: 0 }}>{when(tt.event)} · {tt.sides.length} teams · <Link to={`/explore/trades?tab=butterfly&e=${encodeURIComponent(tt.event.id)}&k=trade`}>Butterfly effect: how this trade changed results ›</Link></p>
          <div className={`grid ${sides.length > 2 ? 'g3e' : 'g2e'}`}>
            {sides.map(({ sd, lines }, k) => (
              <section key={sd.roster} className="card pad tb-side" style={{ borderTop: `4px solid ${teamColor(sd.roster)}` }}>
                <h3 style={{ margin: '0 0 2px' }}><Owner all={all.data} season={tt.event.season} roster={sd.roster} /> got</h3>
                <div className="tb-totals"><span><b className="mono">{f2(tot[k].started)}</b> lineup points</span>{V.vals && <span><b className="mono">{Math.round(tot[k].now).toLocaleString()}</b> value still on the roster</span>}</div>
                <table className="tbl tb-items"><tbody>
                  {lines.map((l) => (
                    <tr key={l.asset}>
                      <td>
                        <AssetLink a={l.asset as AssetId} players={players.data} all={all.data} season={tt.event.season} />
                        {l.became && <div className="small">became <Link to={`/explore/player/${l.became.slice(7)}`}>{playerName(players.data, l.became.slice(7))}</Link></div>}
                        <div className="muted small">{l.fate === 'held' ? 'Still on the roster' : l.fate === 'pick' ? 'Pick not used yet' : l.fate === 'dropped' ? `Dropped ${when(l.fateEvent!)}` : l.fate === 'traded' ? <>Traded on {when(l.fateEvent!)} for {l.flippedFor.map(label).join(', ')}{l.flipStarted > 0 ? ` (+${f2(l.flipStarted)} pts later)` : ''}</> : 'Outcome unknown'}</div>
                      </td>
                      <td className="num"><b className="mono">{l.fate === 'pick' && !l.became ? '—' : f2(l.started)}</b><div className="muted small">{l.weeks ? `${l.weeks} wk${l.weeks > 1 ? 's' : ''} · ${f2(l.points)} total` : ''}</div></td>
                      <td className="num mono small">{l.stillHeld.length ? Math.round(l.stillHeld.reduce((a, x) => a + (valueNow(x) ?? 0), 0)).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                </tbody></table>
                <div className="muted small">Gave up: {sd.gave.map(label).join(', ') || '—'}</div>
              </section>
            ))}
          </div>
          <p className="muted small">Columns: lineup points the item scored for that team while they had it (a pick counts through the player drafted with it) · value of what the team still holds because of it. <button className="linkbtn" onClick={() => setChain(!chain)}>{chain ? 'Hide' : 'Show'} the full chain of later trades</button></p>
          {chain && <div className="tree-v">{tt.sides.map((sd) => (
            <section key={sd.roster} className="card pad" style={{ marginBottom: 12, borderTop: `4px solid ${teamColor(sd.roster)}` }}>
              <h3><Owner all={all.data} season={tt.event.season} roster={sd.roster} /> received</h3>
              <ul className="tree">{sd.received.map((n) => <NodeView key={n.asset} n={n} m={moves.data!} all={all.data} players={players.data} season={tt.event.season} />)}</ul>
            </section>))}</div>}
          {(() => {
            // related: each manager's other trades and partners, what this move changed, where its picks went
            const owners = tt.sides.map((sd) => teamOf(all.data, tt.event.season, sd.roster)).filter((x): x is Team => !!x);
            const hasPick = tt.sides.some((sd) => sd.received.some((n) => isPick(n.asset)));
            return <Related title="Related" items={[
              ...owners.map((o) => ({ to: `/explore/trades?owner=${o.people[0]}`, title: `${shortTeam(o.people)}’s trades`, sub: 'Every deal they made' })),
              owners[0] ? { to: `/explore/trades?tab=partners&who=${owners[0].people[0]}`, title: 'Trade partners', sub: `Who ${shortTeam(owners[0].people)} deals with` } : null,
              { to: `/explore/trades?tab=butterfly&e=${tt.event.id}`, title: 'Butterfly Effect', sub: 'What this move changed' },
              hasPick ? { to: '/draft?tab=history&part=trail', title: 'Pick trail', sub: 'Where each pick went' } : null,
            ]} />;
          })()}
        </>;
      })()}
    </>
  );
}

// One steady color per roster slot, shared by every trade tree.
const TEAM_COLORS = ['#007eae', '#f36032', '#1f8a57', '#c93624', '#8a5cc2', '#d49b00', '#0b6e99', '#e0559b', '#5a7d2a', '#6b7a8f', '#2a9d8f', '#b5651d'];
const teamColor = (rid: number) => TEAM_COLORS[(rid - 1) % TEAM_COLORS.length];

export function NodeView({ n, m, all, players, season, depth = 99 }: { n: TreeNode; m: MovesData; all?: AllData; players: Players; season: string; depth?: number }) {
  const prod = nodeProduction(m.wr, n);
  const o = n.outcome;
  const kids = depth <= 0 ? [] : o.kind === 'traded' ? o.received : o.kind === 'drafted' ? [o.player] : [];
  const summary = (
    <div className="tnode" style={{ borderLeft: `4px solid ${teamColor(n.holder)}` }}>
      <div className="what" style={{ fontSize: 14 }}><AssetLink a={n.asset} players={players} all={all} season={season} /></div>
      <div className="muted" style={{ fontSize: 12.5 }}>
        <Owner all={all} season={n.since.season} roster={n.holder} />
        {prod && prod.weeks > 0 && <span className="mono"> · {f2(prod.total)} pts ({f2(prod.started)} started, {prod.weeks} wk)</span>}
      </div>
      <div style={{ fontSize: 12.5 }}>
        {o.kind === 'traded' && <>Traded {when(o.event)}{o.packageOut.length > 1 ? ` in a ${o.packageOut.length}-asset package` : ''} <Link to={`/explore/trade/${o.event.id}`}>›</Link></>}
        {o.kind === 'drafted' && <>Selected {o.event.draft ? `round ${o.event.draft.round}, pick ${o.event.draft.pickNo}` : ''}</>}
        {o.kind === 'dropped' && <span className="muted">Dropped {when(o.event)}</span>}
        {o.kind === 'held' && <b>{isPick(n.asset) ? 'Still owned' : 'Still on the roster'}</b>}
        {o.kind === 'unknown' && <span className="muted">Unknown: {o.reason}</span>}
        {o.kind === 'loop' && <span className="muted">Already shown above</span>}
      </div>
    </div>
  );
  return (
    <li>
      {kids.length ? <details open><summary>{summary}</summary><ul className="tree">{kids.map((k) => <NodeView key={k.asset + k.since.ts} n={k} m={m} all={all} players={players} season={k.since.season} depth={depth - 1} />)}</ul></details> : summary}
    </li>
  );
}

// ---------------- players ----------------


/** His GLDL storylines: titles, games he decided, managers he played for, who he haunts. */
function PlayerStoryLines({ pid }: { pid: string }) {
  const { C, loadingMore } = useStoryCtx();
  const seasons = useMemo(() => (C?.moves ? [...new Set(C.moves.wr.filter((w) => w.players.includes(pid)).map((w) => w.season))].sort().reverse() : []), [C, pid]);
  const stats = useSeasonStats(C, seasons);
  const items = useMemo(() => (C && C.moves ? [...playerStories(C, pid), ...seasons.slice(0, 2).flatMap((s) => awardStories(C, s).players.get(pid) ?? []), ...seasons.flatMap((s) => (stats.data?.get(s) ? statPlayerStories(C, pid, s, stats.data.get(s)!) : []))].sort((a, b) => b.weight - a.weight) : null), [C, pid, seasons, stats.data]);
  return <>
    <Storylines items={items} max={4} title="GLDL storylines" loading={loadingMore || stats.loading} />
  </>;
}

/** How the site picks leaders for awards the rulebook doesn't define precisely (league decision, Dec 2026). */
const AWARD_RULE: Record<string, string> = {
  'Most Improved Team': 'Most extra regular-season wins compared with the same manager’s previous season; points for breaks ties.',
  'Free Agent Acquisition': 'Most starting-lineup points in the regular season by a player added off waivers or free agency, for the team that added him.',
  'Rookie of the Year': 'Most starting-lineup points in the regular season by a first-year NFL player drafted this season.',
};

export function PlayerPage() {
  const { pid = '' } = useParams();
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const cur = useLeague().current.data;
  const name = playerName(players.data, pid);
  const tl = moves.data ? playerTimeline(moves.data.events, pid) : [];
  // the pick's own story before it became this player: every trade of that pick, oldest first
  const draftEv = tl.find((e) => e.kind === 'draft' && e.draft);
  const pickId = draftEv?.draft?.pick;
  const pickTl = moves.data && pickId ? moves.data.events.filter((e) => e.kind !== 'draft' && e.legs.some((l) => l.asset === pickId)) : [];
  const stints = useMemo(() => {
    if (!moves.data) return [];
    const byRoster = new Map<string, { season: string; roster: number; total: number; started: number; weeks: number; starts: number; out: number }>();
    for (const w of moves.data.wr) {
      if (!w.players.includes(pid)) continue;
      const k = `${w.season}:${w.roster}`;
      const cur = byRoster.get(k) ?? { season: w.season, roster: w.roster, total: 0, started: 0, weeks: 0, starts: 0, out: 0 };
      const pts = w.pp[pid] ?? 0;
      cur.total += pts; cur.weeks++; if (w.starters.includes(pid)) { cur.started += pts; cur.starts++; } else if (pts === 0) cur.out++;
      byRoster.set(k, cur);
    }
    return [...byRoster.values()].sort((a, b) => b.season.localeCompare(a.season));
  }, [moves.data, pid]);
  const p = players.data?.[pid];
  const owner = cur?.teams.find((t) => cur.rosters.find((r) => r.roster_id === t.rosterId && [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])].includes(pid)));
  return (
    <>
      <PlayerHero pid={pid} p={p} name={name} owner={owner} />
      {/* his recent GLDL weeks and his trophy shelf (Dec 2026 refinement) */}
      {moves.data && (() => {
        const lastSeason = stints[0]?.season ?? cur?.season ?? '';
        return <PlayerRecent pid={pid} wr={moves.data.wr} season={lastSeason} rosterName={(s, rid) => teamPeopleLabel(all.data?.seasons.find((x) => x.season === s)?.teams.find((t) => t.rosterId === rid)?.people ?? [])} />;
      })()}
      <PlayerShelf pid={pid} />
      <JumpCards label="Parts of this player page" items={[
        { id: 'overview', title: 'Overview', sub: 'This week, storylines, ratings' },
        { id: 'impact', title: 'Impact', sub: 'Share of team points, games decided' },
        { id: 'lineups', title: 'Lineup history', sub: 'Starts, streaks, bench points' },
        { id: 'rivals', title: 'Rivalries', sub: 'Who he haunts, revenge games' },
        { id: 'roi', title: 'Return on investment', sub: 'What each team paid, what he gave' },
        { id: 'history', title: 'GLDL history', sub: 'Every move, oldest to newest' },
        { id: 'trades', title: 'Trades', sub: 'Deals he was in, trade ideas' },
        { id: 'gamelog', title: 'Game log', sub: 'Every game, every season' },
        { id: 'splits', title: 'Splits', sub: 'By month, opponent, home/away' },
        { id: 'boom', title: 'Boom or bust', sub: 'How often he wins or sinks a week' },
        { id: 'dynasty', title: 'Dynasty value', sub: 'Ratings and outlook' },
      ]} />
      <JSection id="overview" title="Overview" eager><div className="p-pane">
        <ThisWeek pid={pid} players={players.data} />
        <PlayerStoryLines pid={pid} />
        <RatingsCard pid={pid} compact />
        <PlayerBio pid={pid} withWeeks={false} />
        {moves.data && tl.length > 0 && <section>
          <div className="sechead"><h2>GLDL history</h2><span className="eyebrow">Latest</span></div>
          <div className="card pad"><PlayerTimeline pid={pid} events={[...tl].reverse().slice(0, 3)} all={all.data} /></div>
        </section>}
        <div className="p-actions">
          <Link className="btn ghost" to={`/compare?tab=players&p=${pid}`}>Compare players</Link>
          <Link className="btn" to={owner ? `/trade-center?tab=calc&lab-b=${owner.rosterId}&lab-get=player:${pid}` : '/trade-center?tab=calc'}>Build trade ›</Link>
        </div>
      </div></JSection>
      <JSection id="impact" title="Impact"><PlayerImpact pid={pid} part="impact" /></JSection>
      <JSection id="lineups" title="Lineup history"><PlayerImpact pid={pid} part="lineups" /></JSection>
      <JSection id="rivals" title="Rivalries"><PlayerImpact pid={pid} part="rivals" /></JSection>
      <JSection id="roi" title="Return on investment"><PlayerImpact pid={pid} part="roi" /></JSection>
      <JSection id="history" cap={600} capWhat="moves" title="GLDL history">{!moves.data ? <Loading all={all} moves={moves} need="The player timeline" /> : <div className="p-pane">
          <HistorySummary pid={pid} events={tl} wr={moves.data.wr} all={all.data} />
          <section>
            <div className="sechead"><h2>GLDL history</h2><span className="eyebrow">Newest first</span></div>
            <div className="card pad">{tl.length ? <PlayerTimeline pid={pid} events={[...tl].reverse()} all={all.data} /> : <div className="empty">No moves recorded for this player.</div>}
              {pickId && draftEv && <div className="pick-story">
                <div className="eyebrow">Before he was drafted: the pick ({draftEv.draft!.round}.{String(draftEv.draft!.slot).padStart(2, '0')}, {draftEv.season})</div>
                <p className="small" style={{ margin: '2px 0 6px' }}>Originally <Owner all={all.data} season={parsePick(pickId as AssetId).season} roster={parsePick(pickId as AssetId).orig} />’s {ordinal(parsePick(pickId as AssetId).round)}-round pick{pickTl.length ? `, traded ${pickTl.length} time${pickTl.length > 1 ? 's' : ''}:` : ', never traded.'}</p>
                {[...pickTl].reverse().map((e) => <EventRowX key={e.id} e={e} all={all.data} players={players.data} />)}
              </div>}
            </div>
          </section>
          <Link className="btn" to={`/explore/trades?q=${encodeURIComponent(name)}`}>View his trade history ›</Link>
      </div>}</JSection>
      <JSection id="trades" cap={600} capWhat="trades" title="Trades"><div className="p-pane">
        <PlayerDeals pid={pid} owner={owner} all={all.data} />
        <section>
          <div className="sechead"><h2>His GLDL trades</h2><Link className="eyebrow" to={`/explore/trades?q=${encodeURIComponent(name)}`}>All trades ›</Link></div>
          {!moves.data ? <Loading all={all} moves={moves} need="His trades" /> : (() => { const tr = [...tl].filter((e) => e.kind === 'trade').reverse(); return tr.length ? <div className="card pad">{tr.map((e) => <EventRowX key={e.id} e={e} all={all.data} players={players.data} />)}</div> : <div className="card empty">He hasn’t been traded in the GLDL.</div>; })()}
        </section>
      </div></JSection>
      <JSection id="gamelog" cap={900} capWhat="Show the whole game log" title="Game log">
        <div className="p-pane"><GameLog pid={pid} /></div>
        <div className="sechead"><h2>Compare seasons</h2></div>
        <WeekByWeek pid={pid} />
        <FiveSeasons pid={pid} />
        {moves.data && all.data && <WeeklyForm pid={pid} wr={moves.data.wr} season={all.data.seasons[0].season} players={players.data} />}
        {!moves.data ? <Loading all={all} moves={moves} need="Production by team" /> : <>
          <section>
            <div className="sechead"><h2>Production by team</h2></div>
            <DataTable rows={stints} rowKey={(s) => s.season + s.roster} initial={{ key: 'season', dir: 'desc' }} cols={[
              { key: 'season', label: 'Season', value: (s) => s.season, render: (s) => <span className="mono">{s.season}</span> },
              { key: 'team', label: 'Team', render: (s) => <Owner all={all.data} season={s.season} roster={s.roster} /> },
              { key: 'weeks', label: 'Weeks', num: true, value: (s) => s.weeks, info: 'Weeks on that roster with scoring data.' },
              { key: 'total', label: 'Produced', num: true, value: (s) => s.total, render: (s) => f2(s.total), info: 'Every point he scored while on that roster.' },
              { key: 'started', label: 'Counted', num: true, value: (s) => s.started, render: (s) => f2(s.started), info: 'Started vs. Bench Points in that team’s lineup.' },
              { key: 'bench', label: 'Bench', num: true, value: (s) => s.total - s.started, render: (s) => f2(s.total - s.started), hideMobile: true, info: 'Points scored while on the bench.' },
              { key: 'starts', label: 'Starts', num: true, value: (s) => s.starts, render: (s) => `${s.starts}/${s.weeks}`, info: 'Weeks started out of weeks rostered.' },
              { key: 'out', label: 'Sat out', num: true, value: (s) => s.out, hideMobile: true, info: 'Bench weeks with zero points: usually injured, inactive or on bye.' },
            ]} />
            <Link to={`/teams?tab=usage&q=${encodeURIComponent(name)}`} className="eyebrow">Compare usage across managers ›</Link>
            {!stints.length && <div className="empty">No weekly player scoring in the data.</div>}
            <p className="muted" style={{ fontSize: 12.5 }}>Produced: every point the player scored while on that roster. Started: points that counted in that team’s lineup.</p>
          </section>
        </>}
      </JSection>
      <JSection id="splits" cap={720} capWhat="splits" title="Splits"><div className="p-pane"><PlayerSplits pid={pid} /></div></JSection>
      <JSection id="boom" cap={800} capWhat="Show the full boom-or-bust breakdown" title="Boom or bust"><div className="p-pane"><BoomCard pid={pid} /></div></JSection>
      <JSection id="dynasty" cap={800} capWhat="Show the full dynasty outlook" title="Dynasty value"><div className="p-pane"><DynastyOutlook pid={pid} p={p} /><RatingsCard pid={pid} /><ValueCards pid={pid} /></div></JSection>
      <Related items={[
        owner && { to: `/team/${owner.season}/${owner.rosterId}`, title: owner.teamName, sub: `His GLDL team (${teamPeopleLabel(owner.people)})` },
        { to: `/explore/trades?q=${encodeURIComponent(name)}`, title: 'Trades with him', sub: 'Every GLDL trade he was part of' },
        { to: `/teams?tab=usage&q=${encodeURIComponent(name)}`, title: 'How he was used', sub: 'Starts, bench points, missed points' },
        owner && { to: `/trade-center?tab=calc&lab-a=${owner.rosterId}&lab-m=player:${pid}~`, title: 'Trade calculator', sub: 'Put him in a test deal' },
        { to: '/players/values', title: 'All player values', sub: 'Where he ranks' },
      ]} />
    </>
  );
}

/** The three ratings, tier, confidence, the reasons behind them, recorded history and a trade-calculator shortcut. */
function ValueCards({ pid }: { pid: string }) {
  const V = useValues();
  const hist = useValueHistory(pid);
  const allV = useAll(); const movesV = useMoves(allV.data);
  const v = V.vals?.get(pid);
  if (!V.vals) return V.loading ? <Skeleton rows={2} h={70} /> : null;
  if (!v) return <div className="card pad muted small" style={{ margin: '10px 0' }}>No value rating: this player isn’t at a valued position or has no data.</div>;
  // kickers and defenses are rated on their own scale: they're ranked only against their own position
  const spec = v.pos === 'K' || v.pos === 'DEF';
  const all = [...V.vals.values()].filter((x) => x.trade > 0 && (spec ? x.pos === v.pos : x.pos !== 'K' && x.pos !== 'DEF')).sort((a, b) => b.trade - a.trade);
  const rank = spec ? 0 : all.findIndex((x) => x.pid === pid) + 1, posRank = all.filter((x) => x.pos === v.pos).findIndex((x) => x.pid === pid) + 1;
  const owner = V.cur?.rosters.find((r) => [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])].includes(pid));
  const team = owner ? V.cur!.teams.find((t) => t.rosterId === owner.roster_id) : undefined;
  const mine = V.cur?.teams.find((t) => t.rosterId !== owner?.roster_id);
  // team context: where he sits on his own roster by Dynasty, against the 20-keeper limit
  const ownIds = owner ? [...new Set([...(owner.players ?? []), ...(owner.reserve ?? []), ...(owner.taxi ?? [])])] : [];
  const ownRank = owner ? ownIds.map((id) => ({ id, d: V.vals!.get(id)?.dyn ?? 0 })).sort((a, b) => b.d - a.d).findIndex((x) => x.id === pid) + 1 : 0;
  const pts = (hist.data ?? []).filter((h) => h.model === MODEL.version);
  const rebuilt = (hist.data ?? []).filter((h) => h.model === `rebuilt-${MODEL.version}`);
  const marks = (movesV.data?.events ?? []).filter((e) => e.kind !== 'import' && e.legs.some((l) => l.asset === `player:${pid}`)).map((e) => ({ day: new Date(e.ts).toLocaleDateString('en-CA', { timeZone: 'America/Detroit' }), label: e.kind === 'trade' ? 'Traded' : e.kind === 'draft' ? 'Drafted' : e.legs.find((l) => l.asset === `player:${pid}`)?.to == null ? 'Dropped' : 'Added' }));
  return (
    <section className="card pad" style={{ margin: '10px 0' }}>
      <div className="vhead">
        <div><div className="eyebrow">{spec ? `${v.pos === 'K' ? 'Kicker' : 'Defense'} value` : 'Trade value'}</div><b className="vbig">{Math.round(v.trade).toLocaleString()}</b><span className="muted small"> of 10,000</span></div>
        <div className="vrank">{rank > 0 && <><b>#{rank}</b><span>overall</span></>}{posRank > 0 && <><b>{v.pos}{posRank}</b><span>at {v.pos}</span></>}</div>
      </div>
      <p className="small" style={{ margin: '4px 0 8px' }}><b>{plainValue(v)}</b></p>
      <div className="vsplit2">
        <div><span className="vlab">This season<small>how much he helps you win now</small></span><Meter n={v.win} /></div>
        <div><span className="vlab">Long term<small>what he’s worth over the next few years</small></span><Meter n={v.dyn} /></div>
      </div>
      <p className="muted small" style={{ margin: '4px 0 0' }}>{spec ? `Kickers and defenses are rated on their own scale and only ranked against other ${v.pos === 'K' ? 'kickers' : 'defenses'}: nobody trades for them like skill players, so only the top few keep real value.` : 'Trade value blends the two with what the trade market pays for him.'}</p>
      <div className="chips" style={{ marginTop: 8, alignItems: 'center' }}>
        <TierBadge t={v.tier} />
        <span className="small muted" title={v.confWhy}>{v.conf} confidence</span>
        {team && <span className="small">On <b>{teamPeopleLabel(team.people)}</b></span>}
        {owner && mine && <Link className="btn ghost" to={calcHref({ tab: 'build', b: owner.roster_id, get: `player:${pid}` })}>Add to Trade Calculator</Link>}
        <Link className="btn ghost" to={`/compare?tab=players&p=${pid}`}>Compare</Link>
      </div>
      <details className="why"><summary>Why this value</summary>
      <ul className="drivers">{v.drivers.map((d, i) => <li key={i} className={d.dir}>{d.text}</li>)}
        {team && ownRank > 0 && <li className={ownRank <= 16 ? 'up' : ownRank <= 20 ? 'info' : 'down'}>Keeper outlook on {teamPeopleLabel(team.people)}: {ownRank}th of {ownIds.length} by Dynasty. {ownRank <= 16 ? 'A safe keeper under the 20-player limit.' : ownRank <= 20 ? 'On the keeper bubble.' : 'Outside their top 20, so likely cut or traded before June 30 unless the roster changes.'}</li>}
      </ul>
      <p className="muted small" style={{ margin: 0 }}>Confidence: {v.confWhy}</p>
      <InsideNumber v={v} /></details>
      <p className="muted small" style={{ margin: '4px 0 0' }}>Value is what he’s worth in a GLDL trade. <MarketNote market={V.market} loading={V.marketLoading} /></p>
      {pts.length + rebuilt.length > 1 ? <ValueHistory pts={pts} rebuilt={rebuilt} marks={marks} /> : <p className="muted small" style={{ margin: '6px 0 0' }}>Value history: {pts.length ? 'one day recorded so far.' : 'not recorded yet.'} A snapshot is saved once a day when any signed-in member visits; officials can also rebuild past weekly values from the Official panel.</p>}
    </section>
  );
}

/** The parts behind a value, in plain numbers. */
function InsideNumber({ v }: { v: PVal }) {
  const d = v.diag;
  const rows: [string, string, string][] = [
    ['Scoring', d.blend != null ? `${d.blend.toFixed(1)} pts/game` : d.ppg ? `${d.ppg.toFixed(1)} pts/game` : 'no recent games', 'Blended from this season and the last two, newest counting most'],
    ['Replacement level', `${d.waiver.ppg.toFixed(1)} pts/game`, 'What a typical waiver-wire player at his position scores'],
    ['Edge over replacement', `${d.surplus >= 0 ? '+' : ''}${d.surplus.toFixed(1)} pts/game`, 'The gap above drives most of his value'],
    ['Recent form', d.recent ? `${d.recent.ppg.toFixed(1)} over last ${d.recent.n}` : '—', 'Last few GLDL weeks'],
    ['Availability', `${Math.round(d.availability * 100)}%`, d.status ? `Status: ${d.status}` : 'Share of games he’s expected to play'],
    ['Age', d.ageNow != null ? `${d.ageNow.toFixed(1)}` : '—', d.ageMults.length ? `Future seasons weighted ${d.ageMults.slice(0, 3).map((x) => `×${x.toFixed(2)}`).join(', ')} for age` : 'Age curve by position'],
    ['Consistency', d.consistency ? `±${d.consistency.sd.toFixed(1)} a week` : '—', 'Smaller means steadier week to week'],
    ['Market', d.market != null ? Math.round(d.market).toLocaleString() : 'not listed', 'What dynasty trade markets pay, on the same 0–10,000 scale'],
    ['GLDL model, long term', d.dynModel != null ? Math.round(d.dynModel).toLocaleString() : '—', 'Our own long-term number before the market blend'],
  ];
  return (
    <div className="tbl-wrap" style={{ marginTop: 8 }}><table className="tbl" data-nosort>
      <thead><tr><th>Inside the number</th><th className="num">Value</th><th className="hide-m">What it means</th></tr></thead>
      <tbody>{rows.map(([k, x, why]) => <tr key={k}><td>{k}</td><td className="num mono">{x}</td><td className="hide-m small muted">{why}</td></tr>)}</tbody>
    </table></div>
  );
}

// Ten squares, one per 1,000 points of value; brighter squares the higher it climbs.
const SQ = ['#c23b22', '#d9622b', '#e8923a', '#e9b949', '#c9c24a', '#8fbf55', '#55a85a', '#2f9460', '#1f7e5a', '#14624a'];
const Meter = ({ n }: { n: number }) => {
  const full = Math.max(0, Math.min(10, Math.round(n / 1000)));
  return <span className="vsq" role="img" aria-label={`${Math.round(n)} of 10,000`}>{Array.from({ length: 10 }, (_, i) => <i key={i} style={i < full ? { background: SQ[full - 1] } : undefined} />)}<b className="mono">{Math.round(n).toLocaleString()}</b></span>;
};
function plainValue(v: { win: number; dyn: number; trade: number; age?: number }) {
  const d = v.dyn - v.win;
  if (v.trade <= 0) return 'No trade value right now.';
  if (d > 1500) return 'Worth more for the future than for this season: a player to build around, not just to win with now.';
  if (d < -1500) return 'Worth more this season than long term: a win-now piece whose value will fade.';
  return 'About as useful this season as in the years ahead.';
}

type VPt = { day: string; win: number; dyn: number; trade: number };
function ValueHistory({ pts, rebuilt = [], marks = [] }: { pts: VPt[]; rebuilt?: VPt[]; marks?: { day: string; label: string }[] }) {
  const [k, setK] = useState<'trade' | 'win' | 'dyn'>('trade');
  const W = 560, H = 150, L = 34, B = 18;
  const days = [...rebuilt, ...pts].map((p) => Date.parse(p.day)); const d0 = Math.min(...days), d1 = Math.max(...days);
  const xs = (day: string) => L + ((Date.parse(day) - d0) / Math.max(1, d1 - d0)) * (W - L - 8), ys = (v: number) => 8 + (1 - v / 10000) * (H - 8 - B);
  const line = (list: VPt[]) => list.map((p) => `${xs(p.day)},${ys(p[k])}`).join(' ');
  const first = rebuilt[0]?.day ?? pts[0]?.day, last = pts[pts.length - 1]?.day ?? rebuilt[rebuilt.length - 1]?.day;
  return (
    <div style={{ marginTop: 8 }}>
      <div className="chips">{(['trade', 'win', 'dyn'] as const).map((x) => <button key={x} className={`chip ${k === x ? 'on' : ''}`} onClick={() => setK(x)}>{x === 'trade' ? 'Value' : x === 'win' ? 'This season' : 'Long term'}</button>)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 560 }} role="img" aria-label="Value history">
        {[0, 5000, 10000].map((v) => <g key={v}><line x1={L} x2={W - 8} y1={ys(v)} y2={ys(v)} stroke="currentColor" opacity=".08" /><text x={2} y={ys(v) + 4} fontSize="10" fill="currentColor" opacity="0.6">{v / 1000}k</text></g>)}
        {marks.filter((m) => m.day >= first && m.day <= last).map((m, j) => <g key={j}><line x1={xs(m.day)} x2={xs(m.day)} y1={8} y2={H - B} stroke="var(--orange, #f36032)" strokeDasharray="3 3" opacity=".7" /><text x={xs(m.day) + 3} y={16 + (j % 3) * 11} fontSize="10" fill="var(--orange, #f36032)">{m.label}</text></g>)}
        {rebuilt.length > 1 && <polyline points={line(rebuilt)} fill="none" stroke="var(--blue-2)" strokeWidth="2" strokeDasharray="5 3" opacity=".7" />}
        {pts.length > 1 && <polyline points={line(pts)} fill="none" stroke="var(--blue-2)" strokeWidth="2.5" />}
        {pts.length === 1 && <circle cx={xs(pts[0].day)} cy={ys(pts[0][k])} r="3.5" fill="var(--blue-2)" />}
        <text x={L} y={H - 4} fontSize="10" fill="currentColor" opacity="0.6">{first}</text>
        <text x={W - 8} y={H - 4} fontSize="10" textAnchor="end" fill="currentColor" opacity="0.6">{last}</text>
      </svg>
      <p className="muted small" style={{ margin: 0 }}>{rebuilt.length > 0 && 'Dashed: rebuilt weekly values from past Sleeper stats (GLDL scoring only, no outside market). '}{pts.length > 0 && 'Solid: daily snapshots saved since the current model. '}Orange lines mark his GLDL moves.</p>
    </div>
  );
}

/** Recent weekly form while on GLDL rosters: last 3/5/8 with the real sample size, highs, lows and consistency. */
function WeeklyForm({ pid, wr, season, players }: { pid: string; wr: MovesData['wr']; season: string; players?: Players }) {
  const byes = useByes(season);
  const all = [...new Map(wr.filter((w) => w.season === season && w.players.includes(pid)).map((w) => [w.week, w.pp[pid] ?? 0])).entries()].sort((a, b) => a[0] - b[0]);
  // bye weeks are shown as BYE and left out of every average, high/low and comparison
  const byeWeeks = all.filter(([w, p]) => p === 0 && isBye(byes, players?.[pid]?.team, w)).map(([w]) => w);
  const weeks = all.filter(([w]) => !byeWeeks.includes(w));
  if (!all.length) return null;
  if (!weeks.length) return null;
  const pts = weeks.map((w) => w[1]);
  const lastN = (n: number) => { const xs = pts.slice(-n); return { n: xs.length, t: xs.reduce((a, b) => a + b, 0) }; };
  const mean = pts.reduce((a, b) => a + b, 0) / pts.length;
  const sd = Math.sqrt(pts.reduce((a, b) => a + (b - mean) ** 2, 0) / pts.length);
  const sorted = [...pts].sort((a, b) => a - b);
  const median = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
  const hi = weeks.reduce((m, w) => (w[1] > m[1] ? w : m)), lo = weeks.reduce((m, w) => (w[1] < m[1] ? w : m));
  // league-average starter at his position each week: every GLDL lineup's starters at that position
  const pos = playerPositions(players, pid)[0];
  const avgAt = (week: number) => { const xs = wr.filter((w) => w.season === season && w.week === week).flatMap((w) => w.starters.filter((s) => s && s !== '0' && playerPositions(players, s)[0] === pos).map((s) => w.pp[s] ?? 0)); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const avgs = weeks.map(([w]) => avgAt(w));
  const max = Math.max(1, ...pts, ...avgs.filter((x): x is number => x != null));
  const H = 90;
  const beat = weeks.filter(([, p], i) => avgs[i] != null && p > avgs[i]!).length;
  return (
    <section className="card pad" style={{ margin: '10px 0' }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>{season} weekly form</h3><span className="eyebrow">GLDL weeks while rostered</span></div>
      <div className="form-bars2" role="img" aria-label="Points by week compared with the average GLDL starter at his position">{all.map(([w]) => w).map((w) => { if (byeWeeks.includes(w)) return <span key={w} title={`Week ${w}: bye week`}><b className="mono muted">–</b><span className="fb-track" style={{ height: H }}><b className="wk-bye">BYE</b></span><em>{w}</em></span>; const i = weeks.findIndex(([x]) => x === w); const p = weeks[i][1]; const a = avgs[i]; const up = a == null || p >= a; return (
        <span key={w} title={`Week ${w}: ${num(p)}${a != null ? ` (avg ${pos} starter ${num(a)})` : ''}`}>
          <b className="mono">{num(p)}</b>
          <span className="fb-track" style={{ height: H }}>
            <i className={up ? 'up' : 'dn'} style={{ height: `${Math.max(2, (p / max) * H)}px` }} />
            {a != null && <u style={{ bottom: `${(a / max) * H}px` }} />}
          </span>
          <em>{w}</em>
        </span>); })}</div>
      {pos && <p className="small" style={{ margin: '4px 0 0' }}><span className="fb-key up" /> beat <span className="fb-key dn" /> fell short of <span className="fb-line" /> the average GLDL {pos} starter that week · beat it {beat} of {weeks.filter((_, i) => avgs[i] != null).length} weeks</p>}
      <div className="stat" style={{ marginTop: 8 }}>
        {[3, 5, 8].map((n) => { const x = lastN(n); return <div key={n}><b>{num(x.t)}</b><span>last {n} · {num((x.t / x.n))}/wk{x.n < n ? ` (${x.n} wk)` : ''}</span></div>; })}
        <div><b>{num(hi[1])}</b><span>high · wk {hi[0]}</span></div>
        <div><b>{num(lo[1])}</b><span>low · wk {lo[0]}</span></div>
        <div><b>{num(median)}</b><span>median · ±{num(sd)} swing</span></div>
      </div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>Only weeks he was on a GLDL roster are counted, so the sample can be smaller than his NFL games. “Swing” is the typical distance from his average; smaller means steadier.</p>
    </section>
  );
}

/** The last five NFL seasons in GLDL scoring, with a simple bar chart. Missing seasons stay blank, never zero. */
function FiveSeasons({ pid }: { pid: string }) {
  const { current } = useLeague();
  const cur = current.data;
  const last = cur ? Number(cur.season) : null;
  const seasons = last ? [last - 4, last - 3, last - 2, last - 1, last].map(String) : [];
  const stats = useAsync(async () => {
    const got = await Promise.all(seasons.map((x) => sleeper.seasonStats(x).then((r) => r.data.find((l) => l.player_id === pid)).catch(() => null)));
    return seasons.map((x, i) => ({ season: x, line: got[i] }));
  }, [pid, seasons.join(',')]);
  if (!cur) return null;
  const scoring = cur.league.scoring_settings ?? {};
  const rows = (stats.data ?? []).map((r) => {
    const gp = r.line?.stats?.gp ?? 0;
    const pts = r.line && gp > 0 ? fantasyPoints(r.line.stats, scoring) : null;
    return { season: r.season, gp, pts, ppg: pts != null && gp ? pts / gp : null, failed: r.line === null, st: r.line?.stats ?? null };
  });
  const max = Math.max(1, ...rows.map((r) => r.ppg ?? 0));
  const posOf = (stats.data ?? []).map((r) => r.line?.player?.position).find(Boolean) ?? '';
  const cols = liveCols(colsFor(posOf || 'WR'), rows.map((r) => r.st));
  return (
    <section className="card pad" style={{ margin: '10px 0' }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Last five seasons</h3><span className="eyebrow">GLDL scoring · regular season</span></div>
      {stats.loading && !stats.data ? <Skeleton rows={2} h={60} /> : (
        <>
          <svg viewBox="0 0 300 110" role="img" aria-label="Points per game by season" style={{ width: '100%', maxWidth: 420, display: 'block' }}>
            {rows.map((r, i) => {
              const x = 14 + i * 58, h = r.ppg != null ? (r.ppg / max) * 70 : 0;
              return (
                <g key={r.season}>
                  {r.ppg != null ? <rect x={x} y={84 - h} width={36} height={h} rx={4} fill="var(--blue-2)" /> : <rect x={x} y={80} width={36} height={4} rx={2} fill="var(--line)" />}
                  <text x={x + 18} y={r.ppg != null ? 80 - h : 76} textAnchor="middle" fontSize="11" fill="currentColor">{r.ppg != null ? num(r.ppg) : '—'}</text>
                  <text x={x + 18} y={100} textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.7">{r.season}</text>
                </g>
              );
            })}
          </svg>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Season</th><th className="num">Games</th><th className="num">Points</th><th className="num">PPG</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.season}><td className="mono">{r.season}</td><td className="num">{r.gp || '—'}</td><td className="num">{r.pts != null ? num(r.pts) : '—'}</td><td className="num">{r.ppg != null ? num(r.ppg) : '—'}</td></tr>)}</tbody>
          </table></div>
          {rows.some((r) => r.st) && <div className="tbl-wrap" style={{ marginTop: 8 }}><table className="tbl">
            <thead><tr><th>Season</th>{cols.map((c) => <th key={c.key} className="num" title={c.info}>{c.label}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.season}><td className="mono">{r.season}</td>{cols.map((c) => <td key={c.key} className="num">{showStat(c, r.st)}</td>)}</tr>)}</tbody>
          </table></div>}
          <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>From Sleeper’s season stat lines, scored with GLDL’s settings. — means no games that season (or Sleeper had no line{rows.some((r) => r.failed) ? '; some seasons didn’t load' : ''}).</p>
        </>
      )}
    </section>
  );
}

// ---------------- drafts ----------------

export function Drafts() {
  const all = useAll(); const moves = useMoves(all.data);
  const drafts = (moves.data?.events ?? []).filter((e) => e.kind === 'draft');
  const seasons = [...new Set(drafts.map((d) => d.season))].sort().reverse();
  const [sel, setSel] = useState<string>();
  // a link can ask for one class (?season=2025); otherwise the newest
  const [sp] = useSearchParams(); const want = sp.get('season');
  const season = sel ?? (want && seasons.includes(want) ? want : seasons[0]);
  return (
    <>
      <Head crumb="Drafts" title="Draft classes"><DataStatus states={[all, moves]} /></Head>
      <Missing m={moves.data} />
      {!moves.data ? <Loading all={all} moves={moves} need="Draft classes" /> : !seasons.length ? <div className="card empty">No drafts found in Sleeper.</div> : (
        <>
          <div className="chips">{seasons.map((s) => <button key={s} className={`chip ${s === season ? 'on' : ''}`} onClick={() => setSel(s)}>{s}</button>)}</div>
          <div style={{ height: 6 }} />
          <DraftClass season={season} />
          {season === '2026' && <SupplementalDraft />}
          <ClassCompare />
          <p className="muted" style={{ fontSize: 12.5 }}>2021’s startup draft happened outside Sleeper, and the July 2022 Sleeper “draft” only loaded those rosters (those players show as “Original roster” on team pages). The August 2022 rookie draft is a real GLDL draft and is listed here. Value numbers are estimates from the <Link to="/trade-center?tab=calc&lab-tab=how">trade lab model</Link>.</p>
        </>
      )}
    </>
  );
}

/** Feb 2026 supplemental draft for the three new teams, held in person and entered in Sleeper afterward. */
function SupplementalDraft() {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers(); const V = useValues();
  const evs = (moves.data?.events ?? []).filter((e) => e.kind === 'supplemental');
  if (!evs.length || !moves.data) return null;
  const rows = evs.flatMap((e) => e.legs.filter((l) => l.to != null && SUPPLEMENTAL.rosters.includes(l.to)).map((l) => ({ e, pid: l.asset.slice(7), to: l.to!, from: e.legs.find((x) => x.asset === l.asset && x.to == null)?.from ?? null })));
  const tot = (pid: string, to: number, e: MoveEvent) => production(moves.data!.wr, pid, to, e);
  return (
    <section>
      <div className="sechead"><h2>2026 supplemental draft</h2><span className="eyebrow">Colin · Curtis & Josiah · Creighton</span></div>
      <p className="muted small" style={{ marginTop: 0 }}>Held in person in February 2026 to stock the three new teams; the commissioner entered the picks in Sleeper afterward. The order below is the order they were entered, which may not be the order they were picked.</p>
      <DataTable rows={rows} rowKey={(r) => r.e.id + r.pid} cols={[
        { key: 'n', label: '#', num: true, value: (r) => rows.indexOf(r) + 1 },
        { key: 'player', label: 'Player', value: (r) => playerName(players.data, r.pid), render: (r) => <span><span className={`pos ${playerPositions(players.data, r.pid)[0] ?? ''}`}>{playerPositions(players.data, r.pid)[0] ?? '?'}</span> <Link to={`/explore/player/${r.pid}`}>{playerName(players.data, r.pid)}</Link></span> },
        { key: 'to', label: 'Team', value: (r) => r.to, render: (r) => <Owner all={all.data} season="2026" roster={r.to} /> },
        { key: 'from', label: 'Taken from', value: (r) => r.from ?? 0, render: (r) => (r.from != null ? <Owner all={all.data} season="2026" roster={r.from} /> : <span className="muted">free agent</span>), hideMobile: true },
        { key: 'pts', label: 'Lineup pts', num: true, value: (r) => tot(r.pid, r.to, r.e).started, render: (r) => num(tot(r.pid, r.to, r.e).started), info: 'Points he scored in that team’s starting lineup.' },
        { key: 'val', label: 'Value now', num: true, value: (r) => V.vals?.get(r.pid)?.value ?? null, render: (r) => (V.vals?.get(r.pid) ? Math.round(V.vals.get(r.pid)!.value).toLocaleString() : '—') },
      ]} />
    </section>
  );
}

/** Every draft class side by side, with plain definitions of steal, hit and bust. */
function ClassCompare() {
  const { rows, players, cur } = usePickRows();
  if (!rows.length || !cur) return null;
  const sums = classSummaries(rows, cur.season);
  return (
    <section>
      <div className="sechead"><h2>Compare draft classes</h2><span className="eyebrow">Estimated values</span></div>
      <DataTable rows={sums} rowKey={(x) => x.season} cols={[
        { key: 'season', label: 'Class', value: (x) => x.season, render: (x) => <b>{x.season}</b> },
        { key: 'picks', label: 'Picks', num: true, value: (x) => x.picks },
        { key: 'steals', label: 'Steals', num: true, value: (x) => x.steals, info: PICK_LABELS.steal },
        { key: 'hits', label: 'Hits', num: true, value: (x) => x.hits, info: PICK_LABELS.hit + ' Includes steals.' },
        { key: 'busts', label: 'Busts', num: true, value: (x) => x.busts, info: PICK_LABELS.bust },
        { key: 'rate', label: 'Hit rate', num: true, value: (x) => x.hitRate, render: (x) => (x.hitRate == null ? <span className="muted">too early</span> : `${Math.round(x.hitRate * 100)}%`), info: 'Hits divided by picks old enough to judge.' },
        { key: 'value', label: 'Value now', num: true, value: (x) => x.value, render: (x) => Math.round(x.value), info: 'Combined estimated value of the whole class today.' },
        { key: 'counted', label: 'Lineup pts', num: true, value: (x) => x.counted, render: (x) => num(x.counted), hideMobile: true, info: 'Points the class scored in its drafters’ starting lineups.' },
        { key: 'best', label: 'Best vs slot', value: (x) => (x.best ? x.best.value - x.best.expected : null), render: (x) => (x.best ? <Link to={`/explore/player/${x.best.pid}`}>{playerName(players.data, x.best.pid)}</Link> : '—'), hideMobile: true },
      ]} />
      <ul className="muted" style={{ fontSize: 12.5, paddingLeft: 18, lineHeight: 1.5 }}>{(['steal', 'hit', 'bust', 'early'] as const).map((k) => <li key={k}>{PICK_LABELS[k]}</li>)}<li>“What the slot usually becomes” is learned from GLDL’s own drafts: the average value today of players taken within three picks of that spot.</li></ul>
    </section>
  );
}

// ---------------- odds over time ----------------

/** Playoff (and bye) odds after every completed week, each using only games played through that week. */
function OddsHistory({ inp, divisional, cut, byeCut, h2h, upTo }: { inp: ReturnType<typeof seasonInputs>; divisional: boolean; cut: number; byeCut: number; h2h: boolean; upTo: number }) {
  const [kind, setKind] = useState<'playoff' | 'bye'>('playoff');
  const [hi, setHi] = useState<string | null>(null);
  const series = useMemo(() => {
    const out = new Map<string, { playoff: number[]; bye: number[] }>(inp.sd.teams.map((t) => [t.key, { playoff: [], bye: [] }]));
    for (let w = 0; w <= inp.lastDone; w++) {
      const thru = inp.done.filter((g) => g.weeks[0] <= w);
      const an = seasonAnalytics(thru, inp.sd.teams.map((t) => t.key));
      // early weeks: blend each team's scoring with the league average so one game can't decide the odds
      const lg = an.filter((x) => x.games).reduce((t, x, _i, arr) => t + x.ppg / arr.length, 0) || 100;
      const teams: OTeam[] = inp.sd.teams.map((t) => { const x = an.find((y) => y.key === t.key); const g = x?.games ?? 0; return { key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: g ? (x!.ppg * g + lg * 4) / (g + 4) : lg, sd: Math.max(x?.sd || 0, 25) }; });
      const played: Played[] = thru.map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
      const remaining: Remaining[] = [...inp.done.filter((g) => g.weeks[0] > w).map((g) => ({ a: g.a.key, b: g.b.key, week: g.weeks[0] })), ...inp.future];
      for (const r of simulate(teams, played, remaining, 600, 7 + w, cut, byeCut, h2h)) { const o = out.get(r.key)!; o.playoff.push(r.playoff); o.bye.push(r.bye); }
    }
    return out;
  }, [inp, divisional, cut, byeCut, h2h]);
  const n = inp.lastDone;
  const sel = hi ?? inp.sd.teams[0].key;
  const selI = inp.sd.teams.findIndex((t) => t.key === sel);
  return (
    <section style={{ marginTop: 14 }}>
      <div className="sechead"><h2>Odds over the season</h2>
        {divisional && <div className="chips">{(['playoff', 'bye'] as const).map((k) => <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{k === 'playoff' ? 'Playoffs' : 'Bye'}</button>)}</div>}
      </div>
      <div className="card pad" style={{ overflowX: 'auto' }}>
        <Bars label={`${kind === 'playoff' ? 'Playoff' : 'Bye'} odds after each week`} labels={Array.from({ length: n + 1 }, (_, w) => (w === 0 ? 'Pre' : String(w)))} series={[{ name: kind === 'playoff' ? 'Playoff odds' : 'Bye odds', color: LINE_COLORS[selI % LINE_COLORS.length], values: series.get(sel)![kind] }]} max={1} fmt={(v) => `${Math.round(v * 100)}%`} showValues colorFor={(_, w) => (w === upTo ? 'var(--gold)' : undefined)} />
        <div className="chips" style={{ marginTop: 6 }}>{inp.sd.teams.map((t, i) => <button key={t.key} className={`chip ${sel === t.key ? 'on' : ''}`} onClick={() => setHi(t.key)}><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: LINE_COLORS[i % LINE_COLORS.length], marginRight: 6 }} />{teamPeopleLabel(t.people)}</button>)}</div>
        <p className="muted small" style={{ margin: '4px 0 0' }}>Each bar re-runs 600 simulations using only results through that week, so it shows what the odds looked like at the time. Early weeks lean on the league average until a team has a few games. Reconstructed today, not saved back then. Dashed line: the week chosen above.</p>
      </div>
    </section>
  );
}

// ---------------- power rankings ----------------

const LINE_COLORS = ['#007eae', '#f36032', '#1f8a57', '#c93624', '#8a5cc2', '#d49b00', '#0b6e99', '#e0559b', '#5a7d2a', '#6b7a8f'];
/** Power rank after every week as bars, for the team picked below. */
function PowerHistory({ history, teams, upTo }: { history: { w: number; ranks: Map<string, number> }[]; teams: Team[]; upTo: number }) {
  const [hi, setHi] = useState<string | null>(null);
  const n = teams.length;
  const sel = hi ?? teams[0].key;
  const selI = teams.findIndex((t) => t.key === sel);
  return (
    <section style={{ marginTop: 14 }}>
      <div className="sechead"><h2>Power rank by week</h2><span className="eyebrow">Taller is better</span></div>
      <div className="card pad" style={{ overflowX: 'auto' }}>
        <Bars label={`Power rank by week for ${teams[selI]?.teamName ?? ''}`} labels={history.map((h) => String(h.w))} series={[{ name: 'Power rank', color: LINE_COLORS[selI % LINE_COLORS.length], values: history.map((h) => h.ranks.get(sel) ?? null) }]} size={(r) => n + 1 - r} max={n} fmt={(r) => `#${r}`} showValues colorFor={(_, i) => (history[i]?.w === upTo ? 'var(--gold)' : undefined)} />
        <div className="chips" style={{ marginTop: 6 }}>{teams.map((t, i) => <button key={t.key} className={`chip ${sel === t.key ? 'on' : ''}`} onClick={() => setHi(t.key)}><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: LINE_COLORS[i % LINE_COLORS.length], marginRight: 6 }} />{teamPeopleLabel(t.people)}</button>)}</div>
        <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>Each bar is the team’s power rank using only games through that week; taller is better. Gold: the week shown in the table. Pick a team below.</p>
      </div>
    </section>
  );
}

function seasonInputs(all: AllData, season: string) {
  const sd = all.seasons.find((s) => s.season === season)!;
  const sg = all.raw[season];
  const reg = all.games.filter((g) => g.season === season && g.type === 'regular');
  const regW = regularWeeks(sd.league);
  const done = reg.filter((g) => g.final);
  const lastDone = Math.max(0, ...done.map((g) => g.weeks[0]));
  const future: Remaining[] = [];
  // the remaining schedule comes from every posted week (all.raw holds finished weeks only)
  const sched = all.sched?.[season] ?? sg?.raw ?? {};
  for (let w = lastDone + 1; w <= regW; w++) for (const p of pairWeek(sd, w, sched[w] ?? [])) future.push({ a: p.a.key, b: p.b.key, week: w });
  return { sd, sg, reg, done, regW, lastDone, future };
}

export function Power() {
  const all = useAll(); const players = usePlayers();
  const { season, set, sp } = useSeasonParam(all.data);
  if (!all.data) return <><Head crumb="Power" title="Power rankings" /><Loading all={all} need="Power rankings" /></>;
  const inp = seasonInputs(all.data, season);
  const { sd, sg, lastDone: lastAll } = inp;
  // Rankings as they stood after the chosen week: later games count as still to play.
  const lastDone = Math.max(0, Math.min(Number(sp.get('week') ?? lastAll), lastAll));
  const done = inp.done.filter((g) => g.weeks[0] <= lastDone);
  const future: Remaining[] = [...inp.done.filter((g) => g.weeks[0] > lastDone).map((g) => ({ a: g.a.key, b: g.b.key, week: g.weeks[0] })), ...inp.future];
  const a = seasonAnalytics(done, sd.teams.map((t) => t.key), future).sort((x, y) => x.powerRank - y.powerRank);
  const history = Array.from({ length: lastAll }, (_, i) => i + 1).map((w) => ({ w, ranks: new Map(seasonAnalytics(inp.done.filter((g) => g.weeks[0] <= w), sd.teams.map((t) => t.key)).map((x) => [x.key, x.powerRank])) }));
  const prev = history.find((h) => h.w === lastDone - 1);
  // one line on what moved each team: that week's result, where its score ranked, and the rank change
  const wkGames = done.filter((g) => g.weeks[0] === lastDone);
  const wkScores = wkGames.flatMap((g) => [g.a.points, g.b.points]).sort((x, y) => y - x);
  const ordN = ordinal;
  const why = (key: string) => {
    const g = wkGames.find((x) => x.a.key === key || x.b.key === key); if (!g || !prev) return '';
    const me = g.a.key === key ? g.a : g.b, op = me === g.a ? g.b : g.a;
    const res = me.points > op.points ? 'Won' : me.points < op.points ? 'Lost' : 'Tied';
    const r = wkScores.indexOf(me.points) + 1;
    const now = a.find((x) => x.key === key)?.powerRank ?? 0, was = prev.ranks.get(key) ?? now, d = was - now;
    const move = d > 0 ? `Up ${d}` : d < 0 ? `Down ${-d}` : 'Held';
    const tone = r <= 2 ? 'a top-two score' : r >= wkScores.length - 1 ? 'a bottom-two score' : `the ${ordN(r)}-best score`;
    return `${move}: ${res.toLowerCase() === 'won' ? 'won' : res.toLowerCase()} Week ${lastDone} with ${num(me.points)}, ${tone} of ${wkScores.length}${d !== 0 && ((d > 0) !== (res === 'Won')) ? ' (median record, scoring and recent form outweighed the result)' : ''}.`;
  };
  const missed = new Map<string, { opt: number; act: number; weeks: number }>();
  if (players.data && sg) {
    for (let w = 1; w <= lastDone; w++) for (const m of sg.raw[w] ?? []) {
      if (!m.players?.length || !m.players_points) continue;
      const t = sd.teams.find((x) => x.rosterId === m.roster_id); if (!t) continue;
      const opt = optimalLineup(m.players.map((id) => ({ id, positions: playerPositions(players.data, id), points: m.players_points![id] ?? 0 })), sd.league.roster_positions).total;
      const cur = missed.get(t.key) ?? { opt: 0, act: 0, weeks: 0 };
      cur.opt += opt; cur.act += m.points; cur.weeks++; missed.set(t.key, cur);
    }
  }
  return (
    <>
      <Head crumb="Power rankings" title="Power rankings"><SeasonSelect all={all.data} season={season} set={set} /></Head>
      <PowerOddsSwitch on="power" season={season} />
      <div className="chips" style={{ alignItems: 'center', marginBottom: 8 }}>
        <label className="mono" style={{ fontSize: 12 }} htmlFor="pw-week">As of</label>
        <select id="pw-week" value={lastDone} onChange={(e) => set('week', e.target.value)}>{Array.from({ length: lastAll }, (_, i) => i + 1).map((w) => <option key={w} value={w}>After Week {w}</option>)}</select>
        <span className="status">{lastDone} completed week{lastDone === 1 ? '' : 's'} · {future.length ? `${plural(future.length, 'game')} still to play from that point` : 'regular season complete'}</span>
      </div>
      <DataTable rows={a} rowKey={(t) => t.key} cols={[
        { key: 'rk', label: '#', value: (t) => t.powerRank, desc: false, render: (t) => { const p = prev?.ranks.get(t.key); const d = p ? p - t.powerRank : 0; return <span className="rk">{t.powerRank}{d !== 0 && <small className={d > 0 ? 'up' : 'down'} style={{ marginLeft: 4 }}>{d > 0 ? `▲${d}` : `▼${-d}`}</small>}</span>; }, info: 'Arrow: change from the week before.' },
        { key: 'mgr', label: 'Manager', render: (t) => { const team = sd.teams.find((x) => x.key === t.key)!; return <span className="mgr"><People ids={team.people} badge /><span className="sub">{team.teamName}</span>{why(t.key) && <span className="sub why">{why(t.key)}</span>}</span>; } },
        { key: 'power', label: 'Power', num: true, value: (t) => t.power, render: (t) => <span className="pbar"><i style={{ width: `${t.power}%` }} /><b>{num(t.power)}</b></span>, info: '0–100. 40% all-play win %, 20% all-play win % over the last four weeks, 25% scoring, 15% actual win %.' },
        { key: 'rec', label: 'Record', num: true, value: (t) => t.wins + t.ties / 2, render: (t) => `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}` },
        { key: 'med', label: 'Vs median', num: true, value: (t) => t.medianPct, render: (t) => `${t.medW}–${t.medL}${t.medT ? `–${t.medT}` : ''}`, info: 'Record against the league median: a win every week you outscored the median score.' },
        { key: 'ap', label: 'All-play', num: true, value: (t) => t.allPlayPct, render: (t) => `${t.allPlayW}–${t.allPlayL}`, hideMobile: true, info: 'Record if you played everyone every week (for reference).' },
        { key: 'xw', label: 'xW', stat: 'xw', num: true, value: (t) => t.expectedWins, render: (t) => t.expectedWins.toFixed(1), hideMobile: true, info: 'Expected wins (all-play): each week, the share of the other teams you outscored, added up.' },
        { key: 'luck', label: 'Luck', num: true, value: (t) => t.luck, render: (t) => <span style={{ color: t.luck > 0.5 ? 'var(--ok-ink)' : t.luck < -0.5 ? 'var(--red-ink)' : undefined }}>{t.luck >= 0 ? '+' : ''}{t.luck.toFixed(1)}</span>, info: 'Actual wins minus expected wins.' },
        { key: 'ppg', label: 'PPG', num: true, value: (t) => t.ppg, render: (t) => f2(t.ppg), hideMobile: true, info: 'Points per game.' },
        { key: 'sd', label: 'Boom/bust', num: true, value: (t) => t.sd, render: (t) => f2(t.sd), hideMobile: true, info: 'Standard deviation of weekly scores. Higher means more week-to-week swing.' },
        { key: 'psos', label: 'Past SOS', stat: 'sos', num: true, value: (t) => t.pastSos, render: (t) => f2(t.pastSos), hideMobile: true, info: 'Average points per game of opponents already faced.' },
        { key: 'rsos', label: 'Left SOS', stat: 'sos', num: true, value: (t) => t.remainingSos ?? null, render: (t) => (t.remainingSos != null ? f2(t.remainingSos) : '—'), hideMobile: true, info: 'Average points per game of remaining opponents.' },
        { key: 'miss', label: 'Missed pts', num: true, value: (t) => { const ms = missed.get(t.key); return ms ? ms.opt - ms.act : null; }, render: (t) => { const ms = missed.get(t.key); return ms ? f2(ms.opt - ms.act) : '—'; }, info: 'Best possible lineup each week minus what was actually started, added up.' },
      ]} />
      <p className="muted show-m" style={{ fontSize: 12.5 }}>Turn your phone sideways for all-play, points per game, schedule strength and missed points.</p>
      {history.length > 1 && <PowerHistory history={history} teams={sd.teams} upTo={lastDone} />}
      <details className="card pad" style={{ marginTop: 12 }} open>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>How these are calculated</summary>
        <ul style={{ fontSize: 14, paddingLeft: 18 }}>
          <li><b>All-play</b>: your record if you played every team every week. <b>xW</b> (expected wins) adds up, week by week, the share of the other teams you outscored. <b>Luck</b> = actual wins − xW: positive means your opponents scored less than they usually would. This is the league’s one luck measure, the same on every page.</li>
          <li><b>Vs median</b> (second view): your record if each week you only had to beat the league’s middle score.</li>
          <li><b>Power</b> (0–100) = 40% all-play win % + 20% all-play win % over the last four weeks + 25% scoring (points per game, scaled from the league’s lowest to highest) + 15% actual win %.</li>
          <li><b>Past SOS</b>: average season points per game of opponents already faced. <b>Left SOS</b>: the same for remaining scheduled opponents.</li>
          <li><b>Missed points</b>: best legal lineup from that week’s roster using the season’s slots ({sd.league.roster_positions.filter((p) => p !== 'BN').join(', ')}), minus points actually scored. Uses only players on the roster that week; injured reserve is excluded.{!players.data && ' Needs the Sleeper player index, which is not loaded.'}{players.data && !missed.size && ' Sleeper sent no player-level points for this season.'}</li>
          <li><b>Sample size</b>: {plural(lastDone, 'week')}. Early-season numbers swing a lot.</li>
        </ul>
      </details>
    </>
  );
}

// ---------------- playoff odds ----------------

export function Odds() {
  const all = useAll();
  const { season, sp, set } = useSeasonParam(all.data);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const asOfParam = sp.get('asof');
  // The 4,000-season simulation and the clinch proofs depend only on the season and "as of" week, so they run
  // once per choice, not again every time a scenario pick changes.
  const base = useMemo(() => {
    if (!all.data) return null;
    const inp = seasonInputs(all.data, season);
    const divisional = Number(season) >= DIVISIONAL_FROM;
    const asOf = Math.min(Number(asOfParam ?? inp.lastDone), inp.lastDone);
    const played: Played[] = inp.done.filter((g) => g.weeks[0] <= asOf).map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
    const remaining: Remaining[] = [...inp.done.filter((g) => g.weeks[0] > asOf).map((g) => ({ a: g.a.key, b: g.b.key, week: g.weeks[0] })), ...inp.future];
    const a = seasonAnalytics(inp.done.filter((g) => g.weeks[0] <= asOf), inp.sd.teams.map((t) => t.key));
    const teams: OTeam[] = inp.sd.teams.map((t) => { const x = a.find((y) => y.key === t.key)!; return { key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: x.ppg || 100, sd: x.sd }; });
    const cut = divisional ? 3 : inp.sd.league.settings.playoff_teams || 4;
    const byeCut = divisional ? 1 : 0;
    const sr = rulesForSeason(season);
    const sims = simulate(teams, played, remaining, 4000, 7, cut, byeCut, sr.headToHead);
    const proofs = proveStatus(teams, played, remaining, cut, byeCut, sr.headToHead);
    return { inp, divisional, asOf, played, remaining, teams, cut, byeCut, sr, sims, proofs };
  }, [all.data, season, asOfParam]);
  if (!all.data || !base) return <><Head crumb="Odds" title="Playoff odds" /><Loading all={all} need="Playoff odds" /></>;
  const { inp, divisional, asOf, played, remaining, teams, cut, byeCut, sr, sims, proofs } = base;
  void cut; void byeCut;
  const sc = scenario(teams, played, remaining, picks, sr.headToHead);
  const label: Record<Proof, string> = { 'clinched-bye': 'Clinched bye', clinched: 'Clinched playoffs', eliminated: 'Eliminated', alive: 'Alive', 'too-early': 'Too early to prove' };
  const rows = [...teams].sort((x, y) => (x.div - y.div) || ((sims.find((s) => s.key === y.key)!.playoff) - (sims.find((s) => s.key === x.key)!.playoff)));
  const tn = (k: string) => inp.sd.teams.find((t) => t.key === k)!;
  return (
    <>
      <Head crumb="Power rankings" title="Playoff odds & scenarios"><SeasonSelect all={all.data} season={season} set={(k, v) => { setPicks({}); set(k, v); }} /></Head>
      <PowerOddsSwitch on="odds" season={season} />
      <div className="chips" style={{ alignItems: 'center' }}>
        <label className="mono" style={{ fontSize: 12 }} htmlFor="asof">As of week</label>
        <select id="asof" value={asOf} onChange={(e) => { setPicks({}); set('asof', e.target.value); }}>{Array.from({ length: inp.lastDone + 1 }, (_, i) => i).map((w) => <option key={w} value={w}>{w === 0 ? 'Preseason' : `After Week ${w}`}</option>)}</select>
        <span className="status">{plural(remaining.length, 'game')} left in this view{asOf < inp.lastDone ? ' · rewound: later results are treated as unplayed' : ''}</span>
      </div>
      <div style={{ marginTop: 10 }} />
      <DataTable rows={rows.map((t) => {
        const s = sims.find((x) => x.key === t.key)!, pr = proofs.get(t.key)!;
        const rec = played.reduce((r, g) => { if (g.a === t.key) { r[g.aPts > g.bPts ? 0 : g.aPts < g.bPts ? 1 : 2]++; } if (g.b === t.key) { r[g.bPts > g.aPts ? 0 : g.bPts < g.aPts ? 1 : 2]++; } return r; }, [0, 0, 0]);
        return { t, s, pr, rec };
      })} rowKey={(r) => r.t.key} cols={[
        { key: 'mgr', label: 'Manager', value: (r) => tn(r.t.key).teamName, render: (r) => <span className="mgr"><People ids={tn(r.t.key).people} badge /></span> },
        ...(divisional ? [{ key: 'div', label: 'Div', value: (r: { t: OTeam }) => r.t.div, render: (r: { t: OTeam }) => <span className="mono">{r.t.div}</span> }] : []),
        { key: 'rec', label: 'Record', num: true, value: (r) => r.rec[0] + r.rec[2] / 2, render: (r) => `${r.rec[0]}–${r.rec[1]}${r.rec[2] ? `–${r.rec[2]}` : ''}` },
        { key: 'po', label: 'Playoffs', num: true, value: (r) => r.s.playoff, render: (r) => <span className="pbar"><i style={{ width: `${r.s.playoff * 100}%` }} /><b>{pct(r.s.playoff)}</b></span>, info: `Share of 4,000 simulated finishes where the team makes the top ${cut}${divisional ? ' of its division' : ''}.` },
        ...(divisional ? [{ key: 'bye', label: 'Bye', num: true, value: (r: { s: { bye: number } }) => r.s.bye, render: (r: { s: { bye: number } }) => pct(r.s.bye), info: 'Share of simulations where the team wins its division and the first-round bye.' }] : []),
        { key: 'proof', label: 'Proven status', value: (r) => ({ 'clinched-bye': 0, clinched: 1, alive: 2, 'too-early': 3, eliminated: 4 } as Record<Proof, number>)[r.pr], desc: false, render: (r) => <span className={`tag ${r.pr === 'eliminated' ? 'live' : r.pr.startsWith('clinched') ? 'conf' : ''}`}> {label[r.pr]}</span>, info: 'Mathematically certain outcomes, checked against every possible win/loss result.' },
        { key: 'avg', label: 'Avg wins', num: true, value: (r) => r.s.avgWins, render: (r) => r.s.avgWins.toFixed(1), hideMobile: true, info: 'Average final win total across the simulations.' },
      ]} />
      {inp.lastDone > 1 && <OddsHistory key={season} inp={inp} divisional={divisional} cut={cut} byeCut={byeCut} h2h={sr.headToHead} upTo={asOf} />}
      <Fold>Simulated odds (4,000 runs) score each remaining game from both teams’ points per game and spread so far, pulled 30% toward the league average. They describe likelihood, not certainty. <b>Proven status</b> comes from checking every possible win/loss outcome{remaining.length > 16 ? ' and needs 16 or fewer games left' : ''}; any tie that would fall to Points For counts against the team, so “clinched” and “eliminated” hold no matter the scores. Top {cut}{divisional ? ' per division qualify; No. 1 seeds get byes' : ' overall qualify'}. Tiebreakers follow <Link to={ruleHref(sr.tiebreakRule, sr.book)}>{sr.tiebreakRule}</Link> of the {sr.label}{sr.headToHead ? '' : ' (no head-to-head step)'}.</Fold>
      {remaining.length > 0 && (
        <section>
          <div className="sechead"><h2>Pick the winners</h2><button className="chip" onClick={() => setPicks({})}>Reset</button></div>
          <div className="mlist">
            {[...new Set(remaining.map((r) => r.week))].map((w) => (
              <div key={w} className="card pad">
                <div className="eyebrow">Week {w}</div>
                {remaining.filter((r) => r.week === w).map((r) => { const id = `${r.week}:${r.a}:${r.b}`; return (
                  <div key={id} className="chips" style={{ margin: '6px 0' }} role="group" aria-label={`Week ${w}: pick a winner`}>
                    {[r.a, r.b].map((k) => <button key={k} aria-pressed={picks[id] === k} className={`chip ${picks[id] === k ? 'on' : ''}`} onClick={() => setPicks({ ...picks, [id]: picks[id] === k ? '' : k })}>{teamPeopleLabel(tn(k).people)}</button>)}
                  </div>); })}
              </div>
            ))}
          </div>
          <div className="sechead"><h3>Resulting seeds</h3><span className="eyebrow">{sc.unresolved ? `${plural(sc.unresolved, 'game')} unpicked` : 'all games picked'}</span></div>
          <div className={divisional ? 'grid g2e' : ''}>
            {[...new Set(teams.map((t) => t.div))].map((d) => (
              <div key={d} className="card pad">
                {divisional && <h3>Division {d}</h3>}
                {teams.filter((t) => t.div === d).sort((x, y) => sc.seedOf.get(x.key)! - sc.seedOf.get(y.key)!).map((t) => { const sd = sc.seedOf.get(t.key)!; const st = sc.st.get(t.key)!; return (
                  <div key={t.key} className="ev"><div><div className="what">{sd}. <People ids={tn(t.key).people} plain />{sd <= byeCut ? <span className="tag conf"> bye</span> : sd <= cut ? <span className="tag conf"> playoffs</span> : null}</div></div><div className="mono">{st.wins}–{st.losses}</div></div>); })}
              </div>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 12.5 }}>Unpicked games are left out. Picked games assume each team scores its average, with the winner one point higher, so Points For tiebreaks here are estimates.</p>
        </section>
      )}
    </>
  );
}

// ---------------- What If ----------------

export function WhatIf({ embedded }: { embedded?: boolean } = {}) {
  const all = useAll();
  const { season, set } = useSeasonParam(all.data);
  const [seed, setSeed] = useState(1);
  const [mode, setMode] = useState<WhatIfMode>('reshuffle');
  const [dist, setDist] = useState<ReturnType<typeof distribution> | null>(null);
  if (!all.data) return <><Head crumb="What If" title="What If" /><Loading all={all} need="What If" /></>;
  const inp = seasonInputs(all.data, season);
  const weeks = inp.lastDone;
  const divisional = Number(season) >= DIVISIONAL_FROM && inp.sd.teams.length === 10;
  const st = standings(inp.sd.teams, inp.done);
  const seedOf = new Map(st.divs.flatMap((d) => d.map((r) => [r.team.key, r.rank] as [string, number])));
  const teams: WTeam[] = inp.sd.teams.map((t) => ({ key: t.key, div: divisional ? t.division : null, seedOrder: seedOf.get(t.key) }));
  const scores = new Map(inp.sd.teams.map((t) => [t.key, new Map<number, number>()]));
  inp.done.forEach((g) => { scores.get(g.a.key)!.set(g.weeks[0], g.a.points); scores.get(g.b.key)!.set(g.weeks[0], g.b.points); });
  const actual: Schedule = Array.from({ length: weeks }, (_, i) => inp.done.filter((g) => g.weeks[0] === i + 1).map((g) => [g.a.key, g.b.key] as [string, string]));
  const sched = makeSchedule(teams, mode === 'new' ? (divisional ? 14 : inp.regW) : weeks, seed, 3, mode, actual);
  const h2hOn = rulesForSeason(season).headToHead;
  const real = replay(teams, scores, actual, weeks, h2hOn);
  const alt = sched ? replay(teams, scores, sched, weeks, h2hOn) : null;
  const cut = divisional ? 3 : inp.sd.league.settings.playoff_teams || 4;
  const tn = (k: string) => inp.sd.teams.find((t) => t.key === k)!;
  if (!weeks) return <><Head crumb="What If" title="What If"><SeasonSelect all={all.data} season={season} set={set} /></Head><div className="card empty">No completed weeks yet.</div></>;
  return (
    <>
      {!embedded && <Head crumb="What If" title="What If"><SeasonSelect all={all.data} season={season} set={(k, v) => { setDist(null); set(k, v); }} /></Head>}
      <div className="chips" role="tablist" aria-label="Mode">
        <button role="tab" aria-selected={mode === 'reshuffle'} className={`chip ${mode === 'reshuffle' ? 'on' : ''}`} onClick={() => { setMode('reshuffle'); setDist(null); }}>Same opponents, new weeks</button>
        <button role="tab" aria-selected={mode === 'new'} className={`chip ${mode === 'new' ? 'on' : ''}`} onClick={() => { setMode('new'); setDist(null); }}>New opponents{divisional ? ' (C2 rules)' : ''}</button>
        <button className="chip" onClick={() => setSeed(seed + 1)}>Reroll schedule</button>
        <button className="chip" onClick={() => setDist(distribution(teams, scores, weeks, 500, cut, mode === 'new' ? (divisional ? 14 : inp.regW) : weeks, mode, actual, h2hOn))}>Run 500 schedules</button>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>Every manager keeps their real score from each of the {weeks} completed weeks; only the opponent changes. {mode === 'reshuffle' ? 'This mode reorders the season’s actual weekly matchups, so everyone faces the same opponents in different weeks.' : divisional ? 'This mode builds a fresh schedule under the 2027–28 C2 structure (8 division, 2 rivalry, 4 other games, three weeks between rematches). The 2026 season was scheduled under the 2026–27 edition (F9).' : 'Rules for pre-2026 schedules are not documented, so this mode uses round robins in which every pair meets once or twice.'} Seeds use {rulesForSeason(season).label} tiebreakers. Official records are never changed. Schedule #{seed}.</p>
      {!alt ? <div className="notice">Could not build a valid schedule for this seed. Reroll.</div> : (
        <div className="tbl-wrap card"><table className="tbl">
          <thead><tr><th>Manager</th><th className="num">Actual</th><th className="num">Alternate</th><th className="num">Seed</th><th>Playoffs</th>{dist && <th className="num">Avg W (500)</th>}{dist && <th className="num">Playoff %</th>}</tr></thead>
          <tbody>{[...teams].sort((x, y) => (x.div ?? 0) - (y.div ?? 0) || alt.seed.get(x.key)! - alt.seed.get(y.key)!).map((t) => {
            const r = real.st.get(t.key)!, s = alt.st.get(t.key)!, d = dist?.rows.find((x) => x.key === t.key);
            const rs = real.seed.get(t.key)!, as = alt.seed.get(t.key)!;
            return <tr key={t.key}><td className="mgr"><People ids={tn(t.key).people} />{divisional && <span className="sub">Division {t.div}</span>}</td>
              <td className="num">{r.wins}–{r.losses}</td><td className="num"><b>{s.wins}–{s.losses}</b> <span className="muted">({s.wins - r.wins >= 0 ? '+' : ''}{s.wins - r.wins})</span></td>
              <td className="num">{as}{as !== rs && <span className="muted"> (was {rs})</span>}</td><td>{as <= cut ? <span className="tag conf"> in</span> : rs <= cut ? <span className="tag live"> out</span> : <span className="muted">—</span>}</td>
              {d && <td className="num">{num(d.mean)} <span className="muted">({d.min}–{d.max})</span></td>}{d && <td className="num">{pct(d.playoffPct)}</td>}</tr>;
          })}</tbody>
        </table></div>
      )}
      {sched && <details className="card pad" style={{ marginTop: 12 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Show this alternate schedule</summary>
        {sched.slice(0, weeks).map((wk, i) => <div key={i} className="ev"><div><div className="eyebrow">Week {i + 1}</div><div style={{ fontSize: 13 }}>{wk.map(([a, b]) => `${teamPeopleLabel(tn(a).people)} ${f2(scores.get(a)?.get(i + 1) ?? 0)} – ${f2(scores.get(b)?.get(i + 1) ?? 0)} ${teamPeopleLabel(tn(b).people)}`).join(' · ')}</div></div></div>)}
      </details>}
    </>
  );
}

// ---------------- recap ----------------

export function Recap() {
  const all = useAll();
  const { season, sp, set } = useSeasonParam(all.data);
  if (!all.data) return <><Head crumb="Recap" title="Weekly recap" /><Loading all={all} need="The recap" /></>;
  const inp = seasonInputs(all.data, season);
  const week = Math.min(Number(sp.get('week') ?? inp.lastDone), inp.lastDone);
  const prior = all.data.games.filter((g) => g.final && g.weeks.length === 1 && (g.season < season || (g.season === season && g.weeks[0] < week)));
  const high = Math.max(0, ...prior.flatMap((g) => [g.a.points, g.b.points]));
  const lines = weeklyRecap(all.data.games, week, season, (p) => teamPeopleLabel(p), high || undefined);
  const a = seasonAnalytics(inp.done.filter((g) => g.weeks[0] <= week), inp.sd.teams.map((t) => t.key)).sort((x, y) => x.powerRank - y.powerRank);
  return (
    <>
      <Head crumb="Recap" title={`Week ${week} recap`}>
        <div className="chips"><SeasonSelect all={all.data} season={season} set={set} />
          <select aria-label="Week" value={week} onChange={(e) => set('week', e.target.value)}>{Array.from({ length: inp.lastDone }, (_, i) => i + 1).map((w) => <option key={w} value={w}>Week {w}</option>)}</select></div>
      </Head>
      {!lines.length ? <div className="card empty">No completed games for this week.</div> : (
        <div className="grid g2">
          <div className="card pad">
            {lines.map((l, i) => <div key={i} className="ev"><div><div className="eyebrow">{l.kind}</div><div style={{ fontSize: 15 }}>{l.text}</div></div>{l.game && <Link className="mono" to={h2hLink(l.game.a.people, l.game.b.people)}>H2H ›</Link>}</div>)}
            <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>Generated from final Sleeper scores with fixed templates. Stat corrections can change it. <Link to="/explore/records">Record book</Link></p>
          </div>
          <aside className="card pad">
            <h3>Power after Week {week}</h3>
            {a.slice(0, 10).map((t) => { const tm = inp.sd.teams.find((x) => x.key === t.key)!; return <div key={t.key} className="ev"><div className="what">{t.powerRank}. {teamPeopleLabel(tm.people)}</div><div className="mono">{num(t.power)}</div></div>; })}
            <Link to={`/teams?tab=power&season=${season}`} className="eyebrow">Full rankings ›</Link>
          </aside>
        </div>
      )}
    </>
  );
}

// ---------------- awards (B2) ----------------

/** Award leaders for a season. On a page with its own season picker, pass `season`: the panel follows it (and hides
 *  its own picker), so a 2024 page never shows 2026 awards. */
export function AwardsPanel({ presentable, season: pageSeason }: { presentable?: boolean; season?: string } = {}) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const official = useAwardRows();
  const { nfl } = useLeague();
  const nflSeason = nfl.data?.league_season ?? nfl.data?.season;
  const [sel, setSel] = useState<string>();
  const [show, setShow] = useState<number | null>(null);
  if (!all.data) return <section className="card pad"><h3>Award leaders (B2)</h3><div className="empty">Loads from Sleeper.</div></section>;
  const season = (pageSeason && all.data.seasons.some((s) => s.season === pageSeason) ? pageSeason : null) ?? sel ?? all.data.seasons[0].season;
  const sd = all.data.seasons.find((s) => s.season === season)!;
  const prev = all.data.seasons.find((s) => s.season === String(Number(season) - 1));
  const regW = regularWeeks(sd.league);
  const lastWk = Math.max(0, ...all.data.games.filter((g) => g.season === season && g.final && g.type === 'regular').map((g) => g.weeks[0]));
  // projections only while regular-season games remain; once the regular season ends the leaders are what they are
  const inProgress = season === all.data.seasons[0].season && sd.league.status !== 'complete';
  const live = inProgress && lastWk < regW;
  const wr = moves.data?.wr.filter((w) => w.season === season) ?? [];
  const hasPP = wr.some((w) => Object.keys(w.pp).length);
  const teamName = (r: number) => { const t = sd.teams.find((x) => x.rosterId === r); return t ? teamPeopleLabel(t.people) : `Roster ${r}`; };
  // award lists link each team to that season's team page
  const teamLink = (r: number) => <Link to={`/team/${season}/${r}`} style={{ color: 'inherit' }}>{teamName(r)}</Link>;
  const aw = seasonAwards({ season, sd, prev, games: all.data.games, regW, wr: moves.data?.wr ?? [], events: moves.data?.events ?? [], hasPP, isRookie: (pid) => isRookie(players.data?.[pid], season, nflSeason) });
  // End-of-season projection while games remain: each player's points per week he's been on a GLDL roster, over
  // the full regular season; team totals scale by games left. Labeled as projections.
  const remain = live ? Math.max(0, regW - lastWk) : 0;
  const weeksOn = (pid: string) => new Set(wr.filter((w) => w.week <= regW && w.players.includes(pid)).map((w) => w.week)).size;
  const proj = (p: { pid: string; pts: number }) => p.pts + (weeksOn(p.pid) ? p.pts / weeksOn(p.pid) : 0) * remain;
  const teamProj = (v: number) => (lastWk ? v + (v / lastWk) * remain : v);
  const na = (why: string) => <span className="muted">{why}</span>;
  const pl = (pid: string) => <PLink pid={pid} players={players.data} />;
  const sgn = (x: number, t: string) => `${x >= 0 ? '+' : ''}${t}`;
  // Each number gets an extra decimal only when it would otherwise look tied with the place above or below it.
  const list = <T,>(r: Ranked<T>[], who: (x: T) => ReactNode, val: (x: T, f: (n: number) => string) => string, extra?: (x: T) => string | null) => (
    <ol className="aw-top">{r.map((e, i) => { const d = Math.max(dp(), ...[r[i - 1], r[i + 1]].filter(Boolean).map((o) => pairDecimals(e.v, o!.v))); const f = (n: number) => n.toFixed(d); return <li key={i} className={e.rank === 1 ? 'lead' : ''}><span className="rk">{e.rank}</span><span className="aw-who">{who(e.x)}</span><span className="mono">{val(e.x, f)}{extra?.(e.x) ? <span className="muted"> · {extra(e.x)}</span> : null}</span></li>; })}</ol>
  );
  const rows: [string, ReactNode, boolean?][] = [
    ['MVP', aw.mvp.length ? list(aw.mvp, (x) => <>{pl(x.pid)} <span className="muted">({teamLink(x.team)})</span></>, (x, f) => f(x.pts), remain > 0 ? (x) => `proj. ~${Math.round(proj(x))}` : undefined) : na('needs player-level points')],
    ['Manager of the Year', list(aw.moty, (x) => <People ids={x.t.people} />, (x, f) => `${f(x.pf)} PF`, remain > 0 ? (x) => `pace ~${Math.round(teamProj(x.pf))}` : undefined)],
    ['Most Improved Team', aw.improved.length ? list(aw.improved, (x) => <People ids={x.t.people} />, (x) => `${sgn(x.dw, String(x.dw))} W, ${sgn(x.dpf, f2(x.dpf))} PF`) : na('no prior season to compare'), true],
    ['Unluckiest Team', list(aw.unlucky, (x) => <People ids={x.t.people} />, (x, f) => `${f(x.pa)} PA`, remain > 0 ? (x) => `pace ~${Math.round(teamProj(x.pa))}` : undefined)],
    ['Trade Maker', moves.data ? (aw.tradeMaker.length ? list(aw.tradeMaker, (x) => teamLink(x.rosterId), (x) => `${x.trades} trade${x.trades === 1 ? '' : 's'}`) : na('no trades recorded')) : na('needs transactions')],
    ['Free Agent Acquisition', aw.freeAgent.length ? list(aw.freeAgent, (x) => <>{pl(x.pid)} <span className="muted">for {teamLink(x.team)}</span></>, (x, f) => f(x.pts)) : na('needs transactions and player points'), true],
    ['Rookie of the Year', aw.rookie.length ? list(aw.rookie, (x) => <>{pl(x.pid)} <span className="muted">({teamLink(x.team)})</span></>, (x, f) => f(x.pts)) : aw.rookiePicks === 0 && hasPP && players.data ? na('no first-year NFL players were drafted this season') : na('needs draft and player points'), true],
    ['Playoff MVP', aw.playoffMvp.length ? list(aw.playoffMvp, (x) => <>{pl(x.pid)} <span className="muted">({teamLink(x.team)})</span></>, (x, f) => f(x.pts)) : na('needs playoff player points')],
  ];
  return (
    <section className="card pad">
      <div className="sechead" style={{ margin: 0 }}><h3>{live ? 'Projected awards' : `${season} award leaders`} (B2)</h3><span className="chips">{presentable && <button className="chip on" onClick={() => setShow(0)}>Present</button>}{!pageSeason && <select aria-label="Award season" value={season} onChange={(e) => setSel(e.target.value)}>{all.data.seasons.map((s) => <option key={s.season}>{s.season}</option>)}</select>}</span></div>
      {show != null && <AwardShow season={season} rows={rows} i={show} set={setShow} official={official} />}
      {live && <p className="small" style={{ margin: '4px 0 6px' }}><span className="tag tent"> projected</span> Leaders through Week {lastWk} of {regW}, with a projected finish for the {remain} week{remain > 1 ? 's' : ''} left (each player’s points per week on a GLDL roster; teams at their current scoring pace). Officials pick the winners.</p>}
      {inProgress && !live && <p className="small" style={{ margin: '4px 0 6px' }}>The regular season is over, so these leaders are final. Playoff MVP updates through the playoffs. Officials pick the winners.</p>}
      {rows.map(([k, v, pending], ri) => { const off = official.find((r) => r.season === season && r.award === k); return <div key={k} className="ev ev-badge"><Badge kind={(['crown', 'star', 'bolt', 'flame', 'shield'] as const)[ri % 5]} size={28} /><div style={{ flex: 1 }}><div className="what">{k}{off ? <> <span className="tag aw-off"> Official</span></> : pending && <> <span className="tag tent aw-pend" title={AWARD_RULE[k]}> Site leader; officials pick</span></>}</div>{off && <div className="aw-winner">Winner: {off.winners.map((w, i) => <span key={i}>{i ? ' and ' : ''}{w.player_id ? <><PLink pid={w.player_id} players={players.data} /> <span className="muted">(<People ids={w.people as PersonId[]} />)</span></> : <People ids={w.people as PersonId[]} />}</span>)}{off.note && <span className="muted"> · {off.note}</span>}</div>}<div style={{ fontSize: 13.5 }}>{off && <span className="muted small">Site leaders: </span>}{v}</div></div><Link className="mono" to="/rules/B2">B2</Link></div>; })}
      <AwardRace sd={sd} games={all.data.games} wr={wr} regW={regW} lastWk={lastWk} players={players.data as never} />
      <Fold>{`Top five for each award by the B2 wording (ties share a place). Regular season only, Weeks 1–${regW}, except Playoff MVP (championship-bracket games only; consolation games don’t count) and Trade Maker (every trade that season). Most Improved uses wins first, then points. Free Agent Acquisition counts points scored for the acquiring team after the pickup. Rookie of the Year counts only players in their first NFL season who were drafted in that GLDL draft (veterans taken in a GLDL draft don’t qualify). Every tied leader is shown. Officials make the final selections.`}</Fold>
    </section>
  );
}

/** Full-screen, one award at a time, for the meeting TV. */
function AwardShow({ season, rows, i, set, official }: { season: string; rows: [string, ReactNode, boolean?][]; i: number; set: (n: number | null) => void; official: AwardRow[] }) {
  const [k, v, pending] = rows[i];
  // a recorded winner is revealed on the next tap, after the leaders are on screen (the B5 ceremony)
  const off = official.find((r) => r.season === season && r.award === k);
  const [opened, setOpened] = useState<number[]>([]);
  const revealed = !off || opened.includes(i);
  const next = () => { if (!revealed) { setOpened((o) => [...o, i]); return; } if (i < rows.length - 1) set(i + 1); else set(null); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') set(null); if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next(); } if (e.key === 'ArrowLeft') set(Math.max(0, i - 1)); };
    window.addEventListener('keydown', key); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = ''; };
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const names = (ids: string[]) => ids.map((p) => personName(p as PersonId)).join(' & ');
  return createPortal(
    <div className="stage" role="dialog" aria-modal="true" aria-label={`${season} awards`}>
      <div className="stage-tools"><button onClick={() => set(null)}>Close</button></div>
      <div className="eyebrow" style={{ color: 'var(--gold)', letterSpacing: '.2em' }}>{season} GLDL awards · {i + 1} of {rows.length}</div>
      <div key={`${i}-${revealed}`} className="award-card">
        <div className="aw">{k}</div>
        {off && revealed ? <div className="aw-reveal" aria-live="polite">
          <div className="aw-and">The winner</div>
          {off.winners.map((w, j) => <div key={j} className="nm aw-win">{w.player ?? names(w.people)}{w.player && <small>{names(w.people)}</small>}</div>)}
          {off.note && <div className="aw-note">{off.note}</div>}
        </div> : <div className="nm" style={{ fontSize: 'clamp(26px, 5vw, 48px)' }}>{v}</div>}
        {pending && !off && <div className="tag tent">site leader · officials pick</div>}
      </div>
      <div className="chips"><button className="chip" disabled={i === 0} onClick={() => set(i - 1)}>Back</button><button className="chip on big" onClick={next}>{!revealed ? 'Reveal the winner' : i < rows.length - 1 ? 'Next award' : 'Done'}</button></div>
    </div>,
    document.body,
  );
}


/** Power rankings and playoff odds are one page with two views. */
function PowerOddsSwitch({ on, season }: { on: 'power' | 'odds'; season: string }) {
  const embedded = !!useContext(EmbedCtx);
  const q = `?season=${season}`;
  if (embedded) return null; // both are on the same page
  return (
    <div className="page-tabs" role="tablist">
      <Link role="tab" aria-selected={on === 'power'} className={`pt-link ${on === 'power' ? 'on' : ''}`} to={`/teams?tab=power&${q.slice(1)}`}>Power rankings</Link>
      <Link role="tab" aria-selected={on === 'odds'} className={`pt-link ${on === 'odds' ? 'on' : ''}`} to={`/teams?tab=odds&${q.slice(1)}`}>Playoff odds & scenarios</Link>
    </div>
  );
}

/** The first trade in the list, side by side: what each team received, where picks went, and starting points since. */
function TradeSpotlight({ r, label, team, ev }: { r: { e: MoveEvent; tt: NonNullable<ReturnType<typeof tradeTree>>; ret: ReturnType<typeof sideReturns> }; label: (a: string, season: string) => string; team: (season: string, rid: number) => Team | undefined; ev: TradeEval }) {
  const nm = (rid: number) => { const t = team(r.e.season, rid); return t ? teamPeopleLabel(t.people) : `Team ${rid}`; };
  const face = (a: string) => (a.startsWith('player:') ? `https://sleepercdn.com/content/nfl/players/${a.slice(7)}.jpg` : null);
  const chain = (n: TreeNode): string | null => (n.outcome.kind === 'drafted' ? `${label(n.asset, r.e.season)} → ${label(n.outcome.player.asset, r.e.season)}` : null);
  return (
    <section className="tc-spot card pad">
      <div className="ms-head"><h3>Trade spotlight</h3><span className="dtag">{r.e.season} · {r.e.leg ? `Week ${r.e.leg}` : 'Offseason'}</span></div>
      <div className={r.tt.sides.length > 2 ? 'g3e' : 'grid g2e'}>
        {r.tt.sides.map((sd) => <div key={sd.roster}><span className="tc-tag">{nm(sd.roster).split(' ')[0]} received</span>
          {sd.received.map((n) => <div key={n.asset} className="tc-asset">{face(n.asset) ? <img className="tc-face" src={face(n.asset)!} alt="" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} /> : <span className="tc-face tc-ticket" aria-hidden="true">Pick</span>}<b>{label(n.asset, r.e.season)}</b>{chain(n) && <small className="tc-chain">{chain(n)}</small>}</div>)}
        </div>)}
      </div>
      <div className="sechead" style={{ marginTop: 10 }}><h3>Since the trade</h3><span className="eyebrow">Starting points only</span></div>
      <div className="tw-grid">{r.ret.map((x) => <div key={x.roster}><b>{num(x.started)}</b><span>{nm(x.roster)}</span></div>)}</div>
      {/* two lenses at a glance, and whether picks are still out; the full set is on the trade page */}
      <div className="bd-note">{(() => {
        const pts = ev.lenses.find((l) => l.key === 'realized')!, val = ev.lenses.find((l) => l.key === 'value')!;
        const gap = (l: Lens) => { const xs = l.by.filter((x) => x.v != null).sort((a, b) => b.v! - a.v!); return xs.length > 1 ? xs[0].v! - xs[1].v! : 0; };
        return <>{ev.unresolved && <b className="tag tent"> Unresolved</b>} Points so far: {pts.leader != null ? <>{nm(pts.leader).split(' ')[0]} +{num(gap(pts))}</> : 'even'}{val.by.some((x) => x.v != null) ? <> · Value today: {val.leader != null ? <>{nm(val.leader).split(' ')[0]} +{Math.round(gap(val)).toLocaleString()}</> : 'about even'}</> : null}{ev.unresolved ? '. Unused picks are a big part of the deal, so nobody leads overall yet.' : '.'}</>;
      })()}</div>
      <Link className="btn" style={{ marginTop: 8, display: 'flex' }} to={`/explore/trade/${r.e.id}`}>View trade tree ›</Link>
    </section>
  );
}

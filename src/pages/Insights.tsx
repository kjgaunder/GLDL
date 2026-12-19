import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { DataStatus, People, realError, h2hLink } from '../components/ui';
import { useAll, useMoves, usePlayers, useSeasonParam } from './exploreData';
import { playerName, playerPositions, type AllData, type MovesData } from '../lib/allData';
import { flatten, isPick, nodeProduction, parsePick, playerTimeline, production, tradeTree, type MoveEvent, type TreeNode, type AssetId } from '../lib/moves';
import { optimalLineup, seasonAnalytics } from '../lib/analytics';
import { proveStatus, scenario, simulate, type OTeam, type Played, type Remaining, type Proof } from '../lib/odds';
import { distribution, makeSchedule, replay, type WhatIfMode, type WTeam } from '../lib/whatif';
import { weeklyRecap } from '../lib/recap';
import { pairWeek, regularWeeks, standings, teamPeopleLabel, DIVISIONAL_FROM, type SeasonData, type Team } from '../lib/model';
import type { SPlayer } from '../lib/sleeper';
import type { Schedule } from '../lib/schedule';
import { fmtDate } from '../lib/time';
import { rulesForSeason, ruleHref } from '../data/seasonRules';
import { PlayerBio } from './PlayerBio';
import { DraftClass } from './DraftHindsight';
import { DataTable } from '../components/kit';

type Players = Record<string, SPlayer> | undefined;
const pct = (x: number) => `${(x * 100).toFixed(x > 0 && x < 0.01 ? 1 : 0)}%`;
const f2 = (x: number) => x.toFixed(2);

function Head({ crumb, title, children }: { crumb: ReactNode; title: string; children?: ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore">Explore</Link> / {crumb}</div><h1>{title}</h1></div>{children}</div>;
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
    return `${p.season} round ${p.round} pick${orig ? ` (${teamPeopleLabel(orig.people)}’s)` : ''}`;
  }
  const id = a.slice(7);
  const pos = playerPositions(players, id)[0];
  return `${playerName(players, id)}${pos ? ` · ${pos}` : ''}`;
}
function AssetLink({ a, players, all, season }: { a: AssetId; players: Players; all?: AllData; season?: string }) {
  return isPick(a) ? <span>{assetLabel(a, players, all, season)}</span> : <Link to={`/explore/player/${a.slice(7)}`}>{assetLabel(a, players, all, season)}</Link>;
}
const when = (e: MoveEvent) => `${e.ts > 1e11 ? fmtDate(new Date(e.ts), { month: 'short', day: 'numeric', year: 'numeric' }) : e.season}${e.kind !== 'draft' && e.leg ? ` · Wk ${e.leg}` : ''}`;
const KIND: Record<string, string> = { trade: 'Trade', waiver: 'Waiver claim', free_agent: 'Free agent', commissioner: 'Commissioner', draft: 'Draft' };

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
  const [q, setQ] = useState(''); const [kind, setKind] = useState('all'); const [season, setSeason] = useState('all'); const [lim, setLim] = useState(60);
  const list = useMemo(() => {
    const ev = [...(moves.data?.events ?? [])].reverse();
    const ql = q.trim().toLowerCase();
    return ev.filter((e) => (kind === 'all' || e.kind === kind) && (season === 'all' || e.season === season) && (!ql || [
      ...e.legs.map((l) => assetLabel(l.asset, players.data, all.data, e.season)),
      ...e.legs.flatMap((l) => [teamOf(all.data, e.season, l.from), teamOf(all.data, e.season, l.to)].filter(Boolean).flatMap((t) => [teamPeopleLabel(t!.people), t!.teamName])),
    ].join(' ').toLowerCase().includes(ql)));
  }, [moves.data, q, kind, season, players.data, all.data]);
  return (
    <>
      <Head crumb="Transactions" title="Transactions"><DataStatus states={[all, moves]} /></Head>
      <div className="chips" style={{ alignItems: 'center' }}>
        <input type="text" aria-label="Search player, manager or team" placeholder="Search player, manager or team" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 220px' }} />
        <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">All types</option><option value="trade">Trades</option><option value="waiver">Waivers</option><option value="free_agent">Free agents</option><option value="draft">Draft picks</option><option value="commissioner">Commissioner</option></select>
        <select aria-label="Season" value={season} onChange={(e) => setSeason(e.target.value)}><option value="all">All seasons</option>{all.data?.seasons.map((s) => <option key={s.season}>{s.season}</option>)}</select>
      </div>
      <Missing m={moves.data} />
      {!moves.data ? <Loading all={all} moves={moves} need="Transactions" /> : (
        <div className="card pad" style={{ marginTop: 10 }}>
          <div className="status">{list.length} moves{realError(players) ? ' · player names unavailable' : ''}</div>
          {list.slice(0, lim).map((e) => <EventRowX key={e.id} e={e} all={all.data} players={players.data} />)}
          {!list.length && <div className="empty">{moves.data.events.length ? 'No moves match.' : 'No moves loaded.'}</div>}
          {list.length > lim && <button className="chip" onClick={() => setLim(lim + 100)} style={{ marginTop: 8 }}>Show more</button>}
        </div>
      )}
    </>
  );
}

function EventRowX({ e, all, players }: { e: MoveEvent; all?: AllData; players: Players }) {
  return (
    <div className="ev">
      <div>
        <div className="what" style={{ fontSize: 14.5 }}>{KIND[e.kind]}{e.kind === 'draft' && e.draft ? ` · ${e.draft.round}.${String(((e.draft.pickNo - 1) % (all?.seasons[0]?.teams.length || 10)) + 1).padStart(2, '0')}` : ''}{e.kind === 'trade' && <> · <Link to={`/explore/trade/${e.id}`}>trade tree ›</Link></>}</div>
        <div style={{ fontSize: 13.5 }}>
          {e.legs.map((l, i) => (
            <div key={i}>
              {l.to != null && l.from == null && '+ '}{l.to == null && '− '}
              <AssetLink a={l.asset} players={players} all={all} season={e.season} />
              {e.kind === 'trade' ? <span className="muted"> → <Owner all={all} season={e.season} roster={l.to} /></span> : l.to != null ? <span className="muted"> · <Owner all={all} season={e.season} roster={l.to} /></span> : <span className="muted"> · <Owner all={all} season={e.season} roster={l.from} /></span>}
            </div>
          ))}
          {e.bid ? <div className="muted mono" style={{ fontSize: 12 }}>Bid ${e.bid}</div> : null}
        </div>
      </div>
      <div className="when">{when(e)}</div>
    </div>
  );
}

// ---------------- trades & trade tree ----------------

export function Trades() {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const trades = [...(moves.data?.events ?? [])].filter((e) => e.kind === 'trade').reverse();
  return (
    <>
      <Head crumb="Trades" title="Trades"><DataStatus states={[all, moves]} /></Head>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Each side shows what it received, and that haul’s production for the receiving team since the trade: points scored while rostered, and points that counted in a starting lineup. Both sides cover the same period. Picks count once drafted. Assets received later in follow-up deals are in the trade tree, not these totals.</p>
      <Missing m={moves.data} />
      {!moves.data ? <Loading all={all} moves={moves} need="Trades" /> : !trades.length ? <div className="card empty">No trades found.</div> : (
        <div className="mlist" style={{ gridTemplateColumns: '1fr' }}>
          {trades.map((e) => {
            const tt = tradeTree(moves.data!.ctx, e.id)!;
            return (
              <Link key={e.id} to={`/explore/trade/${e.id}`} className="card match" style={{ display: 'block' }}>
                <div className="mhead"><span>Trade · {when(e)}</span><span className="tag">{tt.sides.length}-team</span></div>
                <div className="grid" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(200px, 1fr))`, gap: 10 }}>
                  {tt.sides.map((s) => {
                    const prod = s.received.reduce((acc, n) => { const nodes = n.outcome.kind === 'drafted' ? [n.outcome.player] : [n]; nodes.forEach((x) => { const p = nodeProduction(moves.data!.wr, x); if (p) { acc.t += p.total; acc.s += p.started; } }); return acc; }, { t: 0, s: 0 });
                    return (
                      <div key={s.roster}>
                        <div className="what"><Owner all={all.data} season={e.season} roster={s.roster} /> received</div>
                        <div style={{ fontSize: 13 }}>{s.received.map((n) => <div key={n.asset}>{assetLabel(n.asset, players.data, all.data, e.season)}{n.outcome.kind === 'drafted' ? ` → ${assetLabel(n.outcome.player.asset, players.data)}` : ''}</div>)}</div>
                        <div className="mono" style={{ fontSize: 12, marginTop: 4 }}>{f2(prod.t)} pts produced · {f2(prod.s)} started</div>
                      </div>
                    );
                  })}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}

export function TradePage() {
  const { id = '' } = useParams();
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const [view, setView] = useState<'tree' | 'list'>(() => (typeof innerWidth !== 'undefined' && innerWidth >= 900 ? 'tree' : 'list'));
  const tt = moves.data ? tradeTree(moves.data.ctx, id) : null;
  return (
    <>
      <Head crumb={<Link to="/explore/trades">Trades</Link>} title="Trade tree">
        <div className="chips" role="tablist" aria-label="View">
          <button role="tab" aria-selected={view === 'tree'} className={`chip ${view === 'tree' ? 'on' : ''}`} onClick={() => setView('tree')}>Tree</button>
          <button role="tab" aria-selected={view === 'list'} className={`chip ${view === 'list' ? 'on' : ''}`} onClick={() => setView('list')}>List</button>
        </div>
      </Head>
      {!moves.data ? <Loading all={all} moves={moves} need="The trade tree" /> : !tt ? <div className="card empty">Trade not found.</div> : (
        <>
          <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>{when(tt.event)}. Follow each asset forward: traded on, drafted, dropped or still held. When an asset leaves in a package, everything that came back is shown together; the package’s value is never assigned to each asset. Production counts only the holder’s own time with the player.</p>
          <Hindsight tt={tt} m={moves.data} all={all.data} />
          <div className={view === 'tree' ? 'tree-h' : 'tree-v'}>
            {tt.sides.map((s) => (
              <section key={s.roster} className="card pad" style={{ marginBottom: 12 }}>
                <h3><Owner all={all.data} season={tt.event.season} roster={s.roster} /> received</h3>
                <div className="muted" style={{ fontSize: 13 }}>Gave up: {s.gave.map((a, i) => <Fragment key={a}>{i > 0 && ', '}<AssetLink a={a} players={players.data} all={all.data} season={tt.event.season} /></Fragment>)}</div>
                <ul className="tree">{s.received.map((n) => <NodeView key={n.asset} n={n} m={moves.data!} all={all.data} players={players.data} season={tt.event.season} />)}</ul>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** What each side has gotten out of a trade so far, in lineup points. Describes; never names a winner. */
function Hindsight({ tt, m, all }: { tt: NonNullable<ReturnType<typeof tradeTree>>; m: MovesData; all?: AllData }) {
  const rows = tt.sides.map((s) => {
    const nodes = s.received.flatMap((n) => flatten(n)).filter((n) => n.holder === s.roster);
    let started = 0, total = 0;
    for (const n of nodes) { const p = nodeProduction(m.wr, n); if (p) { started += p.started; total += p.total; } }
    const held = nodes.filter((n) => n.outcome.kind === 'held');
    const pending = held.filter((n) => isPick(n.asset)).length;
    return { roster: s.roster, started, total, held: held.length - pending, pending };
  });
  const sorted = [...rows].sort((a, b) => b.started - a.started);
  const gap = sorted.length > 1 ? sorted[0].started - sorted[1].started : 0;
  const anyPending = rows.some((r) => r.pending > 0);
  const who = (r: { roster: number }) => <Owner all={all} season={tt.event.season} roster={r.roster} />;
  return (
    <section className="card pad hindsight" style={{ marginBottom: 12 }}>
      <div className="eyebrow">In hindsight</div>
      <div className="hs-grid">
        {rows.map((r) => (
          <div key={r.roster}>
            <div style={{ fontSize: 13.5 }}>{who(r)}</div>
            <div className="mono" style={{ fontSize: 26 }}>{f2(r.started)}</div>
            <div className="muted" style={{ fontSize: 12 }}>lineup points from the return · {r.held} still rostered{r.pending ? ` · ${r.pending} pick${r.pending > 1 ? 's' : ''} not yet used` : ''}</div>
          </div>
        ))}
      </div>
      <p style={{ fontSize: 13.5, margin: '8px 0 0' }}>
        {sorted.every((r) => r.started === 0) ? 'Nothing from this deal has scored in a GLDL lineup yet.'
          : gap < 15 ? 'Close to even so far in points that actually counted.'
          : <>So far, {who(sorted[0])} has gotten {f2(gap)} more lineup points out of it.</>}
        {' '}{anyPending ? 'Unused picks mean the story isn’t finished.' : ''} Points only; it doesn’t count playoff runs, depth or what the deal let anyone else do.
      </p>
    </section>
  );
}

export function NodeView({ n, m, all, players, season }: { n: TreeNode; m: MovesData; all?: AllData; players: Players; season: string }) {
  const prod = nodeProduction(m.wr, n);
  const o = n.outcome;
  const kids = o.kind === 'traded' ? o.received : o.kind === 'drafted' ? [o.player] : [];
  const summary = (
    <div className="tnode">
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
      {kids.length ? <details open><summary>{summary}</summary><ul className="tree">{kids.map((k) => <NodeView key={k.asset + k.since.ts} n={k} m={m} all={all} players={players} season={k.since.season} />)}</ul></details> : summary}
    </li>
  );
}

// ---------------- players ----------------

export function PlayerPage() {
  const { pid = '' } = useParams();
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const name = playerName(players.data, pid);
  const tl = moves.data ? playerTimeline(moves.data.events, pid) : [];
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
  return (
    <>
      <Head crumb="Player" title={name}>{p && <span className="mono muted">{[p.position, p.team].filter(Boolean).join(' · ')}</span>}</Head>
      <PlayerBio pid={pid} />
      {!moves.data ? <Loading all={all} moves={moves} need="The player timeline" /> : (
        <div className="grid g2e">
          <section>
            <div className="sechead"><h2>Timeline</h2></div>
            <div className="card pad">{tl.length ? [...tl].reverse().map((e) => <EventRowX key={e.id} e={e} all={all.data} players={players.data} />) : <div className="empty">No moves recorded for this player.</div>}</div>
          </section>
          <section>
            <div className="sechead"><h2>Production by team</h2></div>
            <DataTable rows={stints} rowKey={(s) => s.season + s.roster} initial={{ key: 'season', dir: 'desc' }} cols={[
              { key: 'season', label: 'Season', value: (s) => s.season, render: (s) => <span className="mono">{s.season}</span> },
              { key: 'team', label: 'Team', render: (s) => <Owner all={all.data} season={s.season} roster={s.roster} /> },
              { key: 'weeks', label: 'Weeks', num: true, value: (s) => s.weeks, info: 'Weeks on that roster with scoring data.' },
              { key: 'total', label: 'Produced', num: true, value: (s) => s.total, render: (s) => f2(s.total), info: 'Every point he scored while on that roster.' },
              { key: 'started', label: 'Counted', num: true, value: (s) => s.started, render: (s) => f2(s.started), info: 'Points that counted in that team’s lineup.' },
              { key: 'bench', label: 'Bench', num: true, value: (s) => s.total - s.started, render: (s) => f2(s.total - s.started), hideMobile: true, info: 'Points scored while on the bench.' },
              { key: 'starts', label: 'Starts', num: true, value: (s) => s.starts, render: (s) => `${s.starts}/${s.weeks}`, info: 'Weeks started out of weeks rostered.' },
              { key: 'out', label: 'Sat out', num: true, value: (s) => s.out, hideMobile: true, info: 'Bench weeks with zero points: usually injured, inactive or on bye.' },
            ]} />
            <Link to={`/explore/usage?q=${encodeURIComponent(name)}`} className="eyebrow">Compare usage across managers ›</Link>
            {!stints.length && <div className="empty">No weekly player scoring in the data.</div>}
            <p className="muted" style={{ fontSize: 12.5 }}>Produced: every point the player scored while on that roster. Started: points that counted in that team’s lineup.</p>
          </section>
        </div>
      )}
    </>
  );
}

// ---------------- drafts ----------------

export function Drafts() {
  const all = useAll(); const moves = useMoves(all.data);
  const drafts = (moves.data?.events ?? []).filter((e) => e.kind === 'draft');
  const seasons = [...new Set(drafts.map((d) => d.season))].sort().reverse();
  const [sel, setSel] = useState<string>();
  const season = sel ?? seasons[0];
  return (
    <>
      <Head crumb="Drafts" title="Draft classes"><DataStatus states={[all, moves]} /></Head>
      <Missing m={moves.data} />
      {!moves.data ? <Loading all={all} moves={moves} need="Draft classes" /> : !seasons.length ? <div className="card empty">No drafts found in Sleeper.</div> : (
        <>
          <div className="chips">{seasons.map((s) => <button key={s} className={`chip ${s === season ? 'on' : ''}`} onClick={() => setSel(s)}>{s}</button>)}</div>
          <div style={{ height: 6 }} />
          <DraftClass season={season} />
          <p className="muted" style={{ fontSize: 12.5 }}>2021’s startup draft happened outside Sleeper; those players show as “Original roster” on team pages. Value numbers are estimates from the <Link to="/trade-lab?tab=how">trade lab model</Link>.</p>
        </>
      )}
    </>
  );
}

// ---------------- power rankings ----------------

function seasonInputs(all: AllData, season: string) {
  const sd = all.seasons.find((s) => s.season === season)!;
  const sg = all.raw[season];
  const reg = all.games.filter((g) => g.season === season && g.type === 'regular');
  const regW = regularWeeks(sd.league);
  const done = reg.filter((g) => g.final);
  const lastDone = Math.max(0, ...done.map((g) => g.weeks[0]));
  const future: Remaining[] = [];
  for (let w = lastDone + 1; w <= regW; w++) for (const p of pairWeek(sd, w, sg?.raw[w] ?? [])) future.push({ a: p.a.key, b: p.b.key, week: w });
  return { sd, sg, reg, done, regW, lastDone, future };
}

export function Power() {
  const all = useAll(); const players = usePlayers();
  const { season, set } = useSeasonParam(all.data);
  if (!all.data) return <><Head crumb="Power" title="Power rankings" /><Loading all={all} need="Power rankings" /></>;
  const { sd, sg, done, future, lastDone } = seasonInputs(all.data, season);
  const a = seasonAnalytics(done, sd.teams.map((t) => t.key), future).sort((x, y) => x.powerRank - y.powerRank);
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
      <Head crumb="Power" title="Power rankings"><SeasonSelect all={all.data} season={season} set={set} /></Head>
      <div className="status" style={{ marginBottom: 8 }}>{lastDone} completed week{lastDone === 1 ? '' : 's'} · {future.length ? `${future.length / 1} games remaining` : 'regular season complete'}</div>
      <DataTable rows={a} rowKey={(t) => t.key} cols={[
        { key: 'rk', label: '#', value: (t) => t.powerRank, desc: false, render: (t) => <span className="rk">{t.powerRank}</span> },
        { key: 'mgr', label: 'Manager', render: (t) => { const team = sd.teams.find((x) => x.key === t.key)!; return <span className="mgr"><People ids={team.people} badge /><span className="sub">{team.teamName}</span></span>; } },
        { key: 'power', label: 'Power', num: true, value: (t) => t.power, render: (t) => <span className="pbar"><i style={{ width: `${t.power}%` }} /><b>{t.power.toFixed(1)}</b></span>, info: '0–100. 60% season all-play, 25% all-play over the last four weeks, 15% actual win %.' },
        { key: 'rec', label: 'Record', num: true, value: (t) => t.wins + t.ties / 2, render: (t) => `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}` },
        { key: 'ap', label: 'All-play', num: true, value: (t) => t.allPlayPct, render: (t) => `${t.allPlayW}–${t.allPlayL}`, hideMobile: true, info: 'Record if you played everyone every week.' },
        { key: 'xw', label: 'xW', num: true, value: (t) => t.expectedWins, render: (t) => t.expectedWins.toFixed(1), hideMobile: true, info: 'Expected wins: the weekly share of teams you outscored, added up.' },
        { key: 'luck', label: 'Luck', num: true, value: (t) => t.luck, render: (t) => <span style={{ color: t.luck > 0.5 ? 'var(--ok)' : t.luck < -0.5 ? 'var(--s5)' : undefined }}>{t.luck >= 0 ? '+' : ''}{t.luck.toFixed(1)}</span>, info: 'Actual wins minus expected wins.' },
        { key: 'ppg', label: 'PPG', num: true, value: (t) => t.ppg, render: (t) => f2(t.ppg), hideMobile: true, info: 'Points per game.' },
        { key: 'sd', label: 'Boom/bust', num: true, value: (t) => t.sd, render: (t) => f2(t.sd), hideMobile: true, info: 'Standard deviation of weekly scores. Higher means more week-to-week swing.' },
        { key: 'psos', label: 'Past SOS', num: true, value: (t) => t.pastSos, render: (t) => f2(t.pastSos), hideMobile: true, info: 'Average points per game of opponents already faced.' },
        { key: 'rsos', label: 'Left SOS', num: true, value: (t) => t.remainingSos ?? null, render: (t) => (t.remainingSos != null ? f2(t.remainingSos) : '—'), hideMobile: true, info: 'Average points per game of remaining opponents.' },
        { key: 'miss', label: 'Missed pts', num: true, value: (t) => { const ms = missed.get(t.key); return ms ? ms.opt - ms.act : null; }, render: (t) => { const ms = missed.get(t.key); return ms ? f2(ms.opt - ms.act) : '—'; }, info: 'Best possible lineup each week minus what was actually started, added up.' },
      ]} />
      <p className="muted show-m" style={{ fontSize: 12.5 }}>Turn your phone sideways for all-play, points per game, schedule strength and missed points.</p>
      <details className="card pad" style={{ marginTop: 12 }} open>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>How these are calculated</summary>
        <ul style={{ fontSize: 14, paddingLeft: 18 }}>
          <li><b>All-play</b>: each week a team’s score is compared with every other team’s. xW (expected wins) is the weekly share of teams outscored, summed. <b>Luck</b> = actual wins − xW.</li>
          <li><b>Power</b> (0–100) = 60% season all-play % + 25% all-play % over the last four completed weeks + 15% actual win %.</li>
          <li><b>Past SOS</b>: average season points per game of opponents already faced. <b>Left SOS</b>: the same for remaining scheduled opponents.</li>
          <li><b>Missed points</b>: best legal lineup from that week’s roster using the season’s slots ({sd.league.roster_positions.filter((p) => p !== 'BN').join(', ')}), minus points actually scored. Uses only players on the roster that week; injured reserve is excluded.{!players.data && ' Needs the Sleeper player index, which is not loaded.'}{players.data && !missed.size && ' Sleeper sent no player-level points for this season.'}</li>
          <li><b>Sample size</b>: {lastDone} weeks. Early-season numbers swing a lot.</li>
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
  if (!all.data) return <><Head crumb="Odds" title="Playoff odds" /><Loading all={all} need="Playoff odds" /></>;
  const inp = seasonInputs(all.data, season);
  const divisional = Number(season) >= DIVISIONAL_FROM;
  const asOf = Math.min(Number(sp.get('asof') ?? inp.lastDone), inp.lastDone);
  const played: Played[] = inp.done.filter((g) => g.weeks[0] <= asOf).map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
  const remaining: Remaining[] = [...inp.done.filter((g) => g.weeks[0] > asOf).map((g) => ({ a: g.a.key, b: g.b.key, week: g.weeks[0] })), ...inp.future];
  const a = seasonAnalytics(inp.done.filter((g) => g.weeks[0] <= asOf), inp.sd.teams.map((t) => t.key));
  const teams: OTeam[] = inp.sd.teams.map((t) => { const x = a.find((y) => y.key === t.key)!; return { key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: x.ppg || 100, sd: x.sd }; });
  const cut = divisional ? 3 : inp.sd.league.settings.playoff_teams || 4;
  const byeCut = divisional ? 1 : 0;
  const sr = rulesForSeason(season);
  const sims = simulate(teams, played, remaining, 4000, 7, cut, byeCut, sr.headToHead);
  const proofs = proveStatus(teams, played, remaining, cut, byeCut, sr.headToHead);
  const sc = scenario(teams, played, remaining, picks, sr.headToHead);
  const label: Record<Proof, string> = { 'clinched-bye': 'Clinched bye', clinched: 'Clinched playoffs', eliminated: 'Eliminated', alive: 'Alive', 'too-early': 'Too early to prove' };
  const rows = [...teams].sort((x, y) => (x.div - y.div) || ((sims.find((s) => s.key === y.key)!.playoff) - (sims.find((s) => s.key === x.key)!.playoff)));
  const tn = (k: string) => inp.sd.teams.find((t) => t.key === k)!;
  return (
    <>
      <Head crumb="Odds" title="Playoff odds & scenarios"><SeasonSelect all={all.data} season={season} set={(k, v) => { setPicks({}); set(k, v); }} /></Head>
      <div className="chips" style={{ alignItems: 'center' }}>
        <label className="mono" style={{ fontSize: 12 }} htmlFor="asof">As of week</label>
        <select id="asof" value={asOf} onChange={(e) => { setPicks({}); set('asof', e.target.value); }}>{Array.from({ length: inp.lastDone + 1 }, (_, i) => i).map((w) => <option key={w} value={w}>{w === 0 ? 'Preseason' : `After Week ${w}`}</option>)}</select>
        <span className="status">{remaining.length} games left in this view{asOf < inp.lastDone ? ' · rewound: later results are treated as unplayed' : ''}</span>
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
        { key: 'proof', label: 'Proven status', value: (r) => ({ 'clinched-bye': 0, clinched: 1, alive: 2, 'too-early': 3, eliminated: 4 } as Record<Proof, number>)[r.pr], desc: false, render: (r) => <span className={`tag ${r.pr === 'eliminated' ? 'live' : r.pr.startsWith('clinched') ? 'conf' : ''}`}>{label[r.pr]}</span>, info: 'Mathematically certain outcomes, checked against every possible win/loss result.' },
        { key: 'avg', label: 'Avg wins', num: true, value: (r) => r.s.avgWins, render: (r) => r.s.avgWins.toFixed(1), hideMobile: true, info: 'Average final win total across the simulations.' },
      ]} />
      <p className="muted" style={{ fontSize: 12.5 }}>Simulated odds (4,000 runs) score each remaining game from both teams’ points per game and spread so far, pulled 30% toward the league average. They describe likelihood, not certainty. <b>Proven status</b> comes from checking every possible win/loss outcome{remaining.length > 16 ? ' and needs 16 or fewer games left' : ''}; any tie that would fall to Points For counts against the team, so “clinched” and “eliminated” hold no matter the scores. Top {cut}{divisional ? ' per division qualify; No. 1 seeds get byes' : ' overall qualify'}. Tiebreakers follow <Link to={ruleHref(sr.tiebreakRule, sr.book)}>{sr.tiebreakRule}</Link> of the {sr.label}{sr.headToHead ? '' : ' (no head-to-head step)'}.</p>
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
          <div className="sechead"><h3>Resulting seeds</h3><span className="eyebrow">{sc.unresolved ? `${sc.unresolved} games unpicked` : 'all games picked'}</span></div>
          <div className={divisional ? 'grid g2e' : ''}>
            {[...new Set(teams.map((t) => t.div))].map((d) => (
              <div key={d} className="card pad">
                {divisional && <h3>Division {d}</h3>}
                {teams.filter((t) => t.div === d).sort((x, y) => sc.seedOf.get(x.key)! - sc.seedOf.get(y.key)!).map((t) => { const sd = sc.seedOf.get(t.key)!; const st = sc.st.get(t.key)!; return (
                  <div key={t.key} className="ev"><div><div className="what">{sd}. <People ids={tn(t.key).people} plain />{sd <= byeCut ? <span className="tag conf">bye</span> : sd <= cut ? <span className="tag conf">playoffs</span> : null}</div></div><div className="mono">{st.wins}–{st.losses}</div></div>); })}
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

export function WhatIf() {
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
      <Head crumb="What If" title="What If"><SeasonSelect all={all.data} season={season} set={(k, v) => { setDist(null); set(k, v); }} /></Head>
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
              <td className="num">{as}{as !== rs && <span className="muted"> (was {rs})</span>}</td><td>{as <= cut ? <span className="tag conf">in</span> : rs <= cut ? <span className="tag live">out</span> : <span className="muted">—</span>}</td>
              {d && <td className="num">{d.mean.toFixed(1)} <span className="muted">({d.min}–{d.max})</span></td>}{d && <td className="num">{pct(d.playoffPct)}</td>}</tr>;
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
            {a.slice(0, 10).map((t) => { const tm = inp.sd.teams.find((x) => x.key === t.key)!; return <div key={t.key} className="ev"><div className="what">{t.powerRank}. {teamPeopleLabel(tm.people)}</div><div className="mono">{t.power.toFixed(1)}</div></div>; })}
            <Link to={`/explore/power?season=${season}`} className="eyebrow">Full rankings ›</Link>
          </aside>
        </div>
      )}
    </>
  );
}

// ---------------- awards (B2) ----------------

export function AwardsPanel({ presentable }: { presentable?: boolean } = {}) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const [sel, setSel] = useState<string>();
  const [show, setShow] = useState<number | null>(null);
  if (!all.data) return <section className="card pad"><h3>Award leaders (B2)</h3><div className="empty">Loads from Sleeper.</div></section>;
  const season = sel ?? all.data.seasons[0].season;
  const sd = all.data.seasons.find((s) => s.season === season)!;
  const prev = all.data.seasons.find((s) => s.season === String(Number(season) - 1));
  const regW = regularWeeks(sd.league);
  const wr = moves.data?.wr.filter((w) => w.season === season) ?? [];
  const hasPP = wr.some((w) => Object.keys(w.pp).length);
  const teamName = (r: number) => { const t = sd.teams.find((x) => x.rosterId === r); return t ? teamPeopleLabel(t.people) : `Roster ${r}`; };
  const playerTotals = (filter: (w: typeof wr[number]) => boolean) => { const m = new Map<string, { pts: number; by: Map<number, number> }>(); for (const w of wr.filter(filter)) for (const pid of w.players) { const e = m.get(pid) ?? { pts: 0, by: new Map() }; const p = w.pp[pid] ?? 0; e.pts += p; e.by.set(w.roster, (e.by.get(w.roster) ?? 0) + p); m.set(pid, e); } return [...m.entries()].sort((a, b) => b[1].pts - a[1].pts); };
  const mvp = hasPP ? playerTotals((w) => w.week <= regW)[0] : undefined;
  const playoffKeys = new Set(all.data.games.filter((g) => g.season === season && g.type === 'playoff').flatMap((g) => [g.a.rosterId, g.b.rosterId]));
  const pmvp = hasPP ? playerTotals((w) => w.week > regW && playoffKeys.has(w.roster))[0] : undefined;
  const byPF = [...sd.teams].sort((a, b) => b.pf - a.pf)[0], byPA = [...sd.teams].sort((a, b) => b.pa - a.pa)[0];
  const trades = (moves.data?.events ?? []).filter((e) => e.season === season && e.kind === 'trade');
  const tc = new Map<number, number>(); trades.forEach((e) => new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null)).forEach((r) => tc.set(r, (tc.get(r) ?? 0) + 1)));
  const tradeTop = [...tc.entries()].sort((a, b) => b[1] - a[1]);
  const improved = prev ? sd.teams.map((t) => { const p = prev.teams.find((x) => x.people.join() === t.people.join()); return p ? { t, dw: t.wins - p.wins, dpf: t.pf - p.pf } : null; }).filter(Boolean).sort((a, b) => b!.dw - a!.dw || b!.dpf - a!.dpf)[0] : null;
  const faAdds = (moves.data?.events ?? []).filter((e) => e.season === season && (e.kind === 'waiver' || e.kind === 'free_agent')).flatMap((e) => e.legs.filter((l) => l.to != null && l.from == null).map((l) => ({ e, pid: l.asset.slice(7), r: l.to! })));
  const fa = hasPP ? faAdds.map((x) => ({ ...x, pts: production(moves.data!.wr, x.pid, x.r, x.e, { season, leg: 99, ts: 0 }).total })).sort((a, b) => b.pts - a.pts)[0] : undefined;
  const rookies = (moves.data?.events ?? []).filter((e) => e.kind === 'draft' && e.season === season);
  const roy = hasPP ? rookies.map((e) => ({ e, pid: e.legs[0].asset.slice(7), pts: production(moves.data!.wr, e.legs[0].asset.slice(7), e.legs[0].to!, e, { season, leg: 99, ts: 0 }).total })).sort((a, b) => b.pts - a.pts)[0] : undefined;
  const na = (why: string) => <span className="muted">{why}</span>;
  const rows: [string, ReactNode, boolean?][] = [
    ['MVP', mvp ? <>{playerName(players.data, mvp[0])} · {f2(mvp[1].pts)} <span className="muted">({teamName([...mvp[1].by.entries()].sort((a, b) => b[1] - a[1])[0][0])})</span></> : na('needs player-level points')],
    ['Manager of the Year', <><People ids={byPF.people} /> · {f2(byPF.pf)}</>],
    ['Most Improved Team', improved ? <><People ids={improved.t.people} /> · {improved.dw >= 0 ? '+' : ''}{improved.dw} W, {improved.dpf >= 0 ? '+' : ''}{f2(improved.dpf)} PF</> : na('no prior season to compare'), true],
    ['Unluckiest Team', <><People ids={byPA.people} /> · {f2(byPA.pa)} PA</>],
    ['Trade Maker', moves.data ? (tradeTop.length ? <>{teamName(tradeTop[0][0])} · {tradeTop[0][1]} trades{tradeTop[1]?.[1] === tradeTop[0][1] ? <span className="muted"> (tied)</span> : null}</> : na('no trades recorded')) : na('needs transactions')],
    ['Free Agent Acquisition', fa ? <>{playerName(players.data, fa.pid)} · {f2(fa.pts)} for {teamName(fa.r)}</> : na('needs transactions and player points'), true],
    ['Rookie of the Year', roy ? <>{playerName(players.data, roy.pid)} · {f2(roy.pts)}</> : na('needs draft and player points'), true],
    ['Playoff MVP', pmvp ? <>{playerName(players.data, pmvp[0])} · {f2(pmvp[1].pts)}</> : na('needs playoff player points')],
  ];
  return (
    <section className="card pad">
      <div className="sechead" style={{ margin: 0 }}><h3>Award leaders (B2)</h3><span className="chips">{presentable && <button className="chip on" onClick={() => setShow(0)}>Present</button>}<select aria-label="Award season" value={season} onChange={(e) => setSel(e.target.value)}>{all.data.seasons.map((s) => <option key={s.season}>{s.season}</option>)}</select></span></div>
      {show != null && <AwardShow season={season} rows={rows} i={show} set={setShow} />}
      {rows.map(([k, v, pending]) => <div key={k} className="ev"><div><div className="what">{k}{pending && <span className="tag tent">pending official selection</span>}</div><div style={{ fontSize: 13.5 }}>{v}</div></div><Link className="mono" to="/rules/B2">B2</Link></div>)}
      <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>Leaders by the B2 wording, regular season unless noted. Most Improved uses wins first, then points. Free Agent Acquisition counts points scored for the acquiring team after the pickup. Rookie of the Year uses that season’s draft picks. Officials make the final selections.</p>
    </section>
  );
}

/** Full-screen, one award at a time, for the meeting TV. */
function AwardShow({ season, rows, i, set }: { season: string; rows: [string, ReactNode, boolean?][]; i: number; set: (n: number | null) => void }) {
  const [k, v, pending] = rows[i];
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') set(null); if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); set(Math.min(i + 1, rows.length - 1)); } if (e.key === 'ArrowLeft') set(Math.max(0, i - 1)); };
    window.addEventListener('keydown', key); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = ''; };
  }, [i, rows.length, set]);
  return createPortal(
    <div className="stage" role="dialog" aria-modal="true" aria-label={`${season} awards`}>
      <div className="stage-tools"><button onClick={() => set(null)}>Close</button></div>
      <div className="eyebrow" style={{ color: 'var(--gold)', letterSpacing: '.2em' }}>{season} GLDL awards · {i + 1} of {rows.length}</div>
      <div key={i} className="award-card">
        <div className="aw">{k}</div>
        <div className="nm" style={{ fontSize: 'clamp(26px, 5vw, 48px)' }}>{v}</div>
        {pending && <div className="tag tent">pending official selection</div>}
      </div>
      <div className="chips"><button className="chip" disabled={i === 0} onClick={() => set(i - 1)}>Back</button><button className="chip on big" onClick={() => (i < rows.length - 1 ? set(i + 1) : set(null))}>{i < rows.length - 1 ? 'Next award' : 'Done'}</button></div>
    </div>,
    document.body,
  );
}

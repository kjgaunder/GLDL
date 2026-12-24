import { isKDef, kdefLast } from '../lib/kdef';
import { known, liveParams } from '../lib/query';
// Waiver returns: what each waiver claim and free-agent add produced in the claiming team's lineup, split
// into the first four weeks and the rest; lost claims; managers compared. GLDL waivers use rolling
// priority (E1), not FAAB dollars.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, shortLabel } from '../lib/model';
import type { MoveEvent, WeekRoster } from '../lib/moves';
import { usePageTab, useResetParams } from '../components/nav';
import { DataStatus, RuleLinks } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole } from '../lib/format';

export interface Claim { e: MoveEvent; pid: string; rid: number; dropped: string[]; early: { starts: number; pts: number }; rest: { starts: number; pts: number }; priority: number | null }
/** Starts and starter points for `pid` on `rid` from the claim week: first 4 weeks, then the rest of that season. */
export function claimReturn(wr: WeekRoster[], pid: string, rid: number, season: string, week: number, upTo = 99) {
  const early = { starts: 0, pts: 0 }, rest = { starts: 0, pts: 0 };
  for (const w of wr) {
    if (w.season !== season || w.roster !== rid || w.week < week || w.week > upTo || !w.starters.includes(pid)) continue;
    const b = w.week < week + 4 ? early : rest; b.starts++; b.pts += w.pp[pid] ?? 0;
  }
  return { early, rest };
}

/** A season's winning waiver claims and free-agent adds, with what each produced, plus failed claims per roster
 *  (the team page shows the same numbers). */
export function seasonClaims(moves: { events: MoveEvent[]; wr: WeekRoster[]; seasonMoves: { season: string; transactions: { transaction_id: string; type: string; status: string; leg?: number; roster_ids?: number[]; settings?: unknown }[] }[] } | undefined, season: string, upTo: number) {
  if (!moves) return { waiver: [] as Claim[], free: [] as Claim[], failed: new Map<number, number>(), raw: new Map<string, Record<string, unknown>>() };
  const raw = new Map<string, Record<string, unknown>>();
  const failed = new Map<number, number>();
  for (const s of moves.seasonMoves.filter((x) => x.season === season)) for (const t of s.transactions) {
    raw.set(t.transaction_id, (t.settings ?? {}) as Record<string, unknown>);
    if (t.type === 'waiver' && t.status === 'failed' && (t.leg ?? 0) <= upTo) for (const r of t.roster_ids ?? []) failed.set(r, (failed.get(r) ?? 0) + 1);
  }
  const mk = (kind: MoveEvent['kind']) => moves.events.filter((e) => e.season === season && e.kind === kind && e.leg <= upTo).flatMap((e) => e.legs.filter((l) => l.from == null && l.to != null && l.asset.startsWith('player:')).map((l) => {
    const pid = l.asset.slice(7), rid = l.to!;
    const r = claimReturn(moves.wr, pid, rid, season, e.leg || 1, upTo);
    const st = raw.get(e.id) ?? {};
    return { e, pid, rid, dropped: e.legs.filter((d) => d.to == null && d.from === rid).map((d) => d.asset.slice(7)), ...r, priority: kind === 'waiver' && typeof st.waiver_priority === 'number' ? st.waiver_priority : null } as Claim;
  }));
  return { waiver: mk('waiver'), free: mk('free_agent'), failed, raw };
}

export default function WaiverReturns() {
  const all = useAll();
  const moves = useMoves(all.data);
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'claims', label: 'Winning claims' }, { key: 'mgr', label: 'By manager' }, { key: 'free', label: 'Free adds' }]);
  // a new season starts this part's filters over; on the Waiver wire page the free agents keep their place
  const reset = useResetParams();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => Object.keys(all.data!.raw[s.season]?.raw ?? {}).length);
  const season = known(sp.get('season'), all.data ? seasons.map((s) => s.season) : undefined) ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const lastW = Math.max(0, ...Object.keys(all.data?.raw[season]?.raw ?? {}).map(Number));
  const upTo = Math.min(Number(sp.get('upto') ?? lastW), lastW);
  const team = sp.get('team') ?? '';
  const pos = sp.get('pos') ?? '';
  const claims = useMemo(() => seasonClaims(moves.data, season, upTo), [moves.data, season, upTo]);
  if (!all.data || !sd) return <><Head /><Skeleton rows={4} h={60} /></>;
  const posOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : playerPositions(players.data, pid)[0] ?? '');
  const keep = (c: Claim) => (!team || String(c.rid) === team) && (!pos || posOf(c.pid) === pos);
  const nm = (rid: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const myRid = sd.teams.find((t) => me && t.people.includes(me))?.rosterId;
  return (
    <>
      <Head />
      <DataStatus states={[all, moves, players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab, upto: null, team: null, pos: null })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{Array.from({ length: lastW }, (_, i) => lastW - i).map((w) => <option key={w} value={w}>Weeks 1–{w}</option>)}</select>
      </div>
      {tab !== 'mgr' && <div className="pp-sel">
        <select aria-label="Team" value={team} onChange={(e) => set('team', e.target.value || null)}><option value="">Everyone</option>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{[['QB', 'Quarterbacks'], ['RB', 'Running backs'], ['WR', 'Wide receivers'], ['TE', 'Tight ends'], ['K', 'Kickers'], ['DEF', 'Defenses']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </div>}
      {!moves.data ? (moves.error ? <div className="card empty">Transactions from Sleeper didn’t load.</div> : <Skeleton rows={4} h={60} />)
        : tab === 'mgr' ? <ByManager claims={claims} sd={sd} nm={nm} myRid={myRid} players={players.data} />
        : <List list={(tab === 'free' ? claims.free : claims.waiver).filter(keep)} free={tab === 'free'} nm={nm} players={players.data} lost={team ? claims.failed.get(Number(team)) ?? 0 : [...claims.failed.values()].reduce((s, x) => s + x, 0)} />}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/moves">League transactions</Link></div><h1>Waiver returns</h1></div></div>; }

function List({ list, free, nm, players, lost }: { list: Claim[]; free: boolean; nm: (rid: number) => string; players?: Record<string, import('../lib/sleeper').SPlayer>; lost: number }) {
  const [sort, setSort] = useState<'pts' | 'starts' | 'week'>('pts');
  const [open, setOpen] = useState<string | null>(null);
  const [n, setN] = useState(3);
  const tot = (c: Claim) => c.early.pts + c.rest.pts, starts = (c: Claim) => c.early.starts + c.rest.starts;
  const sorted = [...list].sort((a, b) => (sort === 'pts' ? Number(isKDef(a.pid)) - Number(isKDef(b.pid)) || tot(b) - tot(a) : sort === 'starts' ? starts(b) - starts(a) : a.e.leg - b.e.leg)); // by points: defenses after everyone else (4.3)
  const allPts = list.reduce((s, c) => s + tot(c), 0), allStarts = list.reduce((s, c) => s + starts(c), 0);
  const never = list.filter((c) => starts(c) === 0).length;
  return (
    <>
      <h2 className="ww-h">{free ? 'Which free adds paid off?' : 'Which claims paid off?'}</h2>
      <div className="lk-cards"><div><span>{free ? 'Adds' : 'Claims'}</span><b>{list.length}</b></div><div><span>Starts</span><b>{allStarts}</b></div><div><span>Starter pts</span><b>{whole(allPts)}</b></div></div>
      <div className="lk-cards"><div><span>Never started</span><b>{never}</b></div><div><span>Pts per {free ? 'add' : 'claim'}</span><b>{list.length ? whole(allPts / list.length) : '—'}</b></div>{!free && <div><span>Lost claims</span><b>{lost}</b></div>}</div>
      <div className="sechead"><h2>{free ? 'Free adds' : 'Winning claims'}</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="pts">Sort by points</option><option value="starts">Sort by starts</option><option value="week">Sort by week</option></select></div>
      {sorted.slice(0, n).map((c) => { const id = c.e.id + c.pid; const o = open === id || (open == null && c === sorted[0]); return (
        <div key={id} className={`card sb-flip ${o ? 'open' : ''}`}>
          <button className="ro-p-h" onClick={() => setOpen(o ? '' : id)} aria-expanded={o}><b>{playerName(players, c.pid)} · {playerPositions(players, c.pid)[0] ?? (/^[A-Z]{2,3}$/.test(c.pid) ? 'DEF' : '')}</b><span>{whole(tot(c))} pts {o ? '▲' : '▼'}</span></button>
          {o && <div className="ro-p-b">
            <div className="lk-score"><span>{nm(c.rid)}</span><b>Week {c.e.leg || '—'}</b></div>
            {c.priority != null && <div className="small">Claimed with waiver priority #{c.priority}.</div>}
            {c.dropped.length > 0 && <div className="small">Dropped to make room: {c.dropped.map((d) => playerName(players, d)).join(', ')}</div>}
            <div className="mr-row head wr3"><span>Period</span><span>Starts</span><span>Points</span></div>
            <div className="mr-row wr3"><span>First 4 weeks</span><span>{c.early.starts}</span><span>{whole(c.early.pts)}</span></div>
            <div className="mr-row wr3"><span>Rest of season</span><span>{c.rest.starts}</span><span>{whole(c.rest.pts)}</span></div>
            <p className="ro-share">{starts(c) ? `${whole(tot(c))} starter points from one ${free ? 'add' : 'claim'} · ${margin(tot(c) / starts(c))} per start` : 'Never started for this team.'}</p>
            <Link to={`/explore/player/${c.pid}?tab=gamelog`}>View his game log ›</Link>
          </div>}
        </div>); })}
      {!list.length && <div className="card empty">No {free ? 'free-agent adds' : 'waiver claims'} with these filters.</div>}
      {list.length > n && <button className="chip" onClick={() => setN(list.length)}>All {list.length} {free ? 'adds' : 'claims'} ›</button>}
      <h2 className="ww-h">What counts?</h2>
      <div className="lk-note">Only points in the claiming team’s starting lineup count, from the week of the {free ? 'add' : 'claim'}. {free ? 'Waiver claims' : 'Free adds (no claim needed)'} have their own tab. GLDL waivers use rolling priority, not FAAB (<RuleLinks text="E1" />). Lost claims: claims that failed because another team had priority.</div>
    </>
  );
}

function ByManager({ claims, sd, nm, myRid, players }: { claims: { waiver: Claim[]; free: Claim[]; failed: Map<number, number> }; sd: import('../lib/model').SeasonData; nm: (rid: number) => string; myRid?: number; players?: Record<string, import('../lib/sleeper').SPlayer> }) {
  const rows = sd.teams.map((t) => {
    const w = claims.waiver.filter((c) => c.rid === t.rosterId), f = claims.free.filter((c) => c.rid === t.rosterId);
    const pts = (xs: Claim[]) => xs.reduce((s, c) => s + c.early.pts + c.rest.pts, 0);
    const kd = kdefLast<Claim>((c) => c.pid, (pid) => players?.[pid]?.position);
    const best = [...w, ...f].sort((a, b) => kd(a, b) || b.early.pts + b.rest.pts - (a.early.pts + a.rest.pts))[0]; // a kicker or defense is only the best pickup when nothing else was picked up
    return { rid: t.rosterId, w: w.length, f: f.length, lost: claims.failed.get(t.rosterId) ?? 0, pts: pts(w) + pts(f), per: w.length + f.length ? (pts(w) + pts(f)) / (w.length + f.length) : 0, best };
  }).sort((a, b) => b.pts - a.pts);
  return (
    <>
      <div className="card mr-tbl">
        <div className="mr-row head wm"><span>Manager</span><span>Claims</span><span>Free</span><span>Lost</span><span>Pts</span></div>
        {rows.map((r) => <div key={r.rid} className={`mr-row wm ${r.rid === myRid ? 'me' : ''}`}><span>{nm(r.rid)}</span><span>{r.w}</span><span>{r.f}</span><span>{r.lost}</span><span>{whole(r.pts)}</span></div>)}
      </div>
      <h2 className="ww-h">Best pickup by team</h2>
      <div className="card mr-tbl">{rows.filter((r) => r.best && r.best.early.pts + r.best.rest.pts > 0).map((r) => <div key={r.rid} className="mr-row w"><span>{shortLabel(nm(r.rid))}</span><Link to={`/explore/player/${r.best!.pid}`}>{playerName(players, r.best!.pid)}</Link><span className="small">Wk {r.best!.e.leg}</span><span>{whole(r.best!.early.pts + r.best!.rest.pts)}</span></div>)}</div>
      <p className="muted small">Pts: starter points from every claim and free add, from the week of the move. Lost: failed waiver claims.</p>
    </>
  );
}

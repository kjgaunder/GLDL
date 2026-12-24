import { liveParams } from '../lib/query';
import { int, plural } from '../lib/format';
// Pick trail: where each draft pick went (original owner → trades → the player taken), the picks each
// manager holds or traded away, and a redraft of each round by today's values.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { usePickRows, type PickRow } from './DraftHindsight';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData, shortLabel } from '../lib/model';
import { parsePick, pickName, type MoveEvent, pickLabel } from '../lib/moves';
import { usePageTab, useResetParams, useTabParam } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';

const fv = (v: number) => (v > 0 ? Math.round(v).toLocaleString() : '—'); // 0 = no rating found
const pl = (r: { round: number; slot: number }) => `${pickLabel(r)}`;
const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** Every pick asset ever traded, plus the default picks for seasons we know, with each one's trade chain. */
export function pickChains(events: MoveEvent[]) {
  const m = new Map<string, { e: MoveEvent; from: number | null; to: number | null }[]>();
  for (const e of events) if (e.kind === 'trade') for (const l of e.legs) if (l.asset.startsWith('pick:')) m.set(l.asset, [...(m.get(l.asset) ?? []), { e, from: l.from, to: l.to }]);
  for (const v of m.values()) v.sort((a, b) => a.e.season.localeCompare(b.e.season) || a.e.leg - b.e.leg || a.e.ts - b.e.ts);
  return m;
}

export default function PickTrail() {
  const V = usePickRows();
  const { current } = useLeague();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'trail', label: 'Pick history' }, { key: 'owner', label: 'By owner' }, { key: 'results', label: 'Draft results' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const reset = useResetParams();
  const chains = useMemo(() => (V.moves.data ? pickChains(V.moves.data.events) : null), [V.moves.data]);
  const cur = current.data;
  const all = V.all.data;
  if (V.moves.error && !V.moves.data) return <><Head /><div className="card empty">Trade and draft history from Sleeper didn’t load, so pick trails can’t be shown right now.</div></>;
  if (!all || !chains || !cur) return <><Head /><DataStatus states={[V.all, V.moves]} /><Skeleton rows={4} h={60} /></>;
  const rows = [...V.rows, ...V.supp];
  const drafts = [...new Set(rows.map((r) => r.season))].sort().reverse();
  const season = sp.get('draft') ?? drafts[0] ?? cur.season;
  const inDraft = rows.filter((r) => r.season === season);
  const rounds = [...new Set(inDraft.map((r) => r.round))].sort((a, b) => (a || 99) - (b || 99)); // compensation picks last
  const round = Number(sp.get('round') ?? rounds[0] ?? 1);
  const inRound = inDraft.filter((r) => r.round === round).sort((a, b) => a.slot - b.slot);
  const pick = inRound.find((r) => pl(r) === sp.get('pick')) ?? inRound[0];
  const sdFor = (s: string): SeasonData | undefined => all.seasons.find((x) => x.season === s) ?? (cur.season === s ? cur : undefined);
  const nameAt = (s: string, rid: number | null) => (rid == null ? '—' : teamPeopleLabel((sdFor(s) ?? cur).teams.find((t) => t.rosterId === rid)?.people ?? []));
  return (
    <>
      <Head />
      <DataStatus states={[V.all, V.moves]} />
      {bar}
      {tab !== 'owner' && !drafts.length && <div className="card empty">No draft picks recorded from Sleeper yet.</div>}
      {tab !== 'owner' && drafts.length > 0 && <div className="pp-sel">
        <select aria-label="Draft" value={season} onChange={(e) => reset({ draft: e.target.value, tab, round: null, pick: null })}>{drafts.map((d) => <option key={d} value={d}>Draft {d}</option>)}</select>
        <select aria-label="Round" value={round} onChange={(e) => { set('round', e.target.value); set('pick', null); }}>{rounds.map((r) => <option key={r} value={r}>{r ? `Round ${r}` : 'Compensation picks'}</option>)}</select>
        {tab === 'trail' && <select aria-label="Pick" value={pick ? pl(pick) : ''} onChange={(e) => set('pick', e.target.value)}>{inRound.map((r) => <option key={r.pickNo} value={pl(r)}>Pick {pl(r)}</option>)}</select>}
      </div>}
      {tab === 'trail' && drafts.length > 0 && (pick ? <Trail r={pick} chain={chains.get(pick.e.draft!.pick) ?? []} nameAt={nameAt} players={V.players.data} round={inRound} set={set} /> : <div className="card empty">No picks recorded for this draft.</div>)}
      {tab === 'results' && drafts.length > 0 && <Results rows={inRound} players={V.players.data} sel={pick} nameAt={nameAt} round={round} season={season} />}
      {tab === 'owner' && <Owner chains={chains} cur={cur} rows={rows} me={me} nameAt={nameAt} players={V.players.data} sp={sp} set={set} />}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall">History</Link></div><h1>Pick trail</h1></div></div>; }

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

function Trail({ r, chain, nameAt, players, round, set }: { r: PickRow; chain: { e: MoveEvent; from: number | null; to: number | null }[]; nameAt: (s: string, rid: number | null) => string; players: Pl; round: PickRow[]; set: (k: string, v: string | null) => void }) {
  const tabKey = useTabParam(); // this page's own tab (its own key when a merged page hosts it)
  const orig = r.orig, last = chain.length ? chain[chain.length - 1] : null, gap = (last ? last.to : orig) !== r.to; // the last recorded owner didn't make the pick
  const ranked = [...round].sort((a, b) => b.value - a.value);
  const rank = ranked.indexOf(r) + 1;
  const diff = r.slot - rank;
  return (
    <>
      <h2 className="ww-h">Where did {pl(r)} go?</h2>
      <div className="card pt-trail">
        <div className="pt-step"><span>Original owner</span><b>{nameAt(r.season, orig)}</b></div>
        {chain.map((c, i) => <div key={c.e.id + i} className="pt-step"><span>Traded to · {c.e.season}{c.e.leg ? ` Week ${c.e.leg}` : ''}</span><b>{nameAt(c.e.season, c.to)}</b><Link to={`/explore/trade/${c.e.id}`}>View full trade ›</Link></div>)}
        <div className="pt-step"><span>Drafted at {pl(r)} by {nameAt(r.season, r.to)}</span><b>{playerName(players, r.pid)} · {playerPositions(players, r.pid)[0] ?? ''}</b><Link to={`/explore/player/${r.pid}?tab=history`}>Player history ›</Link></div>
      </div>
      {gap ? <p className="muted small">Sleeper has no record of how this pick got from {last ? nameAt(last.e.season, last.to) : nameAt(r.season, orig)} to {nameAt(r.season, r.to)}.</p> : !chain.length && <p className="muted small">{r.round ? 'This pick was never traded.' : 'A compensation pick, for a player lost in the supplemental draft. Never traded.'}</p>}
      <div className="sechead"><h2>{r.round ? `Round ${r.round} redraft` : 'Compensation picks'}</h2><span className="muted small">by value today</span></div>
      <div className="card mr-tbl">
        <div className="mr-row head pt3"><span>Player</span><span>Pick</span><span>Value</span></div>
        {ranked.slice(0, 3).concat(rank > 3 ? [r] : []).map((x) => <button key={x.pickNo} className={`mr-row pt3 btnrow ${x === r ? 'me' : ''}`} onClick={() => set('pick', pl(x))}><b>{playerName(players, x.pid)}</b><span>{pl(x)}</span><span>{fv(x.value)}</span></button>)}
      </div>
      <div className="pt-note">ⓘ {playerName(players, r.pid).split(' ').slice(-1)[0]} ranks {rank === 1 ? 'first' : `#${rank}`} in this round by value today{diff > 0 ? `, ${diff <= 10 ? words[diff] : diff} spot${diff === 1 ? '' : 's'} above his draft position` : diff < 0 ? `, ${-diff <= 10 ? words[-diff] : -diff} spot${diff === -1 ? '' : 's'} below his draft position` : ', right where he was taken'}.</div>
      <p className="muted small">Values: the site’s RosterAudit-based ratings. — means no rating.</p>
      <div className="ex-links row"><Link to="/players/values">How values work ›</Link><button className="linkbtn" onClick={() => set(tabKey, 'results')}>All {plural(round.length, 'pick')} ›</button></div>
    </>
  );
}

function Results({ rows, players, sel, nameAt, round, season }: { rows: PickRow[]; players: Pl; sel?: PickRow; nameAt: (s: string, rid: number | null) => string; round: number; season: string }) {
  const [sort, setSort] = useState<'value' | 'pick' | 'pts'>('value');
  const list = [...rows].sort((a, b) => (sort === 'value' ? b.value - a.value : sort === 'pts' ? b.counted - a.counted : a.slot - b.slot));
  return (
    <>
      <div className="sechead"><h2>{round ? `Round ${round} redraft` : 'Compensation picks'} · {season}</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="value">Sort by value</option><option value="pts">Sort by points started</option><option value="pick">Sort by pick</option></select></div>
      <div className="card mr-tbl">
        <div className="mr-row head pt4"><span>#</span><span>Player</span><span>Pick</span><span>Value</span></div>
        {list.map((x, i) => <div key={x.pickNo} className={`mr-row pt4 ${x === sel ? 'me' : ''}`}><span>{i + 1}</span><span><Link to={`/explore/player/${x.pid}`}>{playerName(players, x.pid)}</Link><small className="muted"> {shortLabel(nameAt(x.season, x.to))}</small></span><span>{pl(x)}</span><span>{sort === 'pts' ? int(x.counted) : fv(x.value)}</span></div>)}
      </div>
      <p className="muted small">Value: today’s estimated trade value (the site’s RosterAudit-based ratings; — means no rating). Points started: what he scored in the drafting team’s lineup while it held him. Full classes under <Link to="/draft?tab=history&part=classes">Draft classes</Link>.</p>
    </>
  );
}

function Owner({ chains, cur, rows, me, nameAt, players, sp, set }: { chains: ReturnType<typeof pickChains>; cur: SeasonData; rows: PickRow[]; me: string | null; nameAt: (s: string, rid: number | null) => string; players: Pl; sp: URLSearchParams; set: (k: string, v: string | null) => void }) {
  const rid = Number(sp.get('team') ?? cur.teams.find((t) => me && t.people.includes(me))?.rosterId ?? cur.teams[0].rosterId);
  const done = new Set(rows.map((r) => r.e.draft!.pick));
  const rounds = Math.max(...rows.map((r) => r.round), 4);
  const future = [Number(cur.season) + 1, Number(cur.season) + 2, Number(cur.season) + 3].map(String);
  // future picks: every round for every team, with the latest trade deciding the holder
  const fut = future.flatMap((s) => cur.teams.flatMap((t) => Array.from({ length: rounds }, (_, i) => `pick:${s}:${i + 1}:${t.rosterId}`))).filter((a) => !done.has(a));
  const holder = (a: string) => { const c = chains.get(a); return c?.length ? c[c.length - 1].to : parsePick(a).orig; };
  const mineNow = fut.filter((a) => holder(a) === rid);
  const awayNow = fut.filter((a) => parsePick(a).orig === rid && holder(a) !== rid);
  const lbl = (a: string) => pickName(a);
  const used = rows.filter((r) => r.to === rid).sort((a, b) => b.season.localeCompare(a.season) || a.pickNo - b.pickNo);
  return (
    <>
      <div className="pp-sel"><select aria-label="Manager" value={rid} onChange={(e) => set('team', e.target.value)}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></div>
      <h2 className="ww-h">Picks held now ({mineNow.length})</h2>
      <div className="card mr-tbl">{mineNow.map((a) => <div key={a} className="mr-row pt3"><b>{lbl(a)}</b><span>{parsePick(a).orig === rid ? 'own' : `from ${shortLabel(nameAt(cur.season, parsePick(a).orig))}`}</span><span>{chains.get(a)?.length ? <Link to={`/explore/trade/${chains.get(a)!.slice(-1)[0].e.id}`}>trade ›</Link> : ''}</span></div>)}{!mineNow.length && <div className="empty">No future picks.</div>}</div>
      {awayNow.length > 0 && <><h2 className="ww-h">Own picks traded away ({awayNow.length})</h2>
        <div className="card mr-tbl">{awayNow.map((a) => <div key={a} className="mr-row pt3"><b>{lbl(a)}</b><span>now {shortLabel(nameAt(cur.season, holder(a)))}</span><span><Link to={`/explore/trade/${chains.get(a)!.slice(-1)[0].e.id}`}>trade ›</Link></span></div>)}</div></>}
      <h2 className="ww-h">Players drafted ({used.length})</h2>
      <div className="card mr-tbl">{used.map((r) => <div key={r.pickNo + r.season} className="mr-row pt3"><span><Link to={`/explore/player/${r.pid}`}>{playerName(players, r.pid)}</Link></span><span>{r.season} {pl(r)}{r.orig !== r.to ? ` (${shortLabel(nameAt(r.season, r.orig))}’s)` : ''}</span><span>{fv(r.value)}</span></div>)}</div>
      <p className="muted small">Values: the site’s RosterAudit-based ratings. Future picks assume {rounds} rounds and follow every recorded trade. Draft order for future picks is set later (lottery and standings).</p>
    </>
  );
}

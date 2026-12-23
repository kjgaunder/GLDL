import { liveParams } from '../lib/query';
// The Butterfly Effect: pick any trade, draft pick, pickup or release and follow it forward through every later
// trade and pick, then remove it and see what that season and today's rosters might have looked like.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam, type SeasonData } from '../lib/model';
import { parsePick, pickName, preseason, type MoveEvent, type TreeNode, pickLabel } from '../lib/moves';
import { anyRosterPts, chainProduction, effectOf, type Effect } from '../lib/butterfly';
import { lossWithout, merge, replay, weekGain, type Ctx } from '../lib/onePlayer';
import { ctxFor, field } from '../lib/replay';
import { assetValueNow, draftedMap } from '../lib/values';
import { usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { More, Skeleton } from '../components/kit';
import { DealSides } from '../components/TradeStory';
import { margin, record, whole } from '../lib/format';
import { he } from '../lib/pronoun';

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
const KINDS: Record<string, string> = { trade: 'Trade', draft: 'Draft pick', waiver: 'Waiver claim', free_agent: 'Free-agent pickup', release: 'Release' };
const kindOf = (e: MoveEvent) => (e.kind === 'trade' ? 'trade' : e.kind === 'draft' ? 'draft' : (e.kind === 'waiver' || e.kind === 'free_agent') && e.legs.some((l) => l.to != null && l.asset.startsWith('player:')) ? e.kind : e.legs.some((l) => l.to == null && l.from != null) ? 'release' : null);

export default function Butterfly() {
  const V = useValues();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'explore', label: 'Follow a move' }, { key: 'biggest', label: 'Biggest effects' }, { key: 'how', label: 'How it works' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const M = V.moves.data, all = V.all.data, players = V.players.data;
  const effects = useMemo(() => (M ? M.events.filter((e) => kindOf(e)).map((e) => effectOf(M.ctx, e)).filter((x): x is Effect => !!x) : null), [M]);
  if (V.moves.error && !M) return <><Head /><div className="card empty">Move history from Sleeper didn’t load, so moves can’t be followed right now.</div></>;
  if (!M || !all || !effects) return <><Head /><DataStatus states={[V.all, V.moves]} /><Skeleton rows={4} h={60} /></>;
  const sdOf = (s: string): SeasonData => all.seasons.find((x) => x.season === s) ?? all.seasons[0];
  const nm = (season: string, rid: number) => shortTeam(sdOf(season).teams.find((t) => t.rosterId === rid)?.people ?? []);
  const assetName = (a: string) => (a.startsWith('player:') ? playerName(players, a.slice(7)) : (() => { const p = parsePick(a); return pickName(a, nm(p.season, p.orig) || undefined); })());
  const ctxV = V.vals ? { vals: V.vals, curve: V.curve?.curve, drafted: draftedMap(M.events), currentSeason: V.cur?.season ?? '', teams: V.cur?.teams.length ?? 10 } : null;
  const value = (a: string) => (ctxV ? assetValueNow(a, ctxV) : null);
  return (
    <>
      <Head />
      <DataStatus states={[V.all, V.moves, V.players]} />
      {bar}
      {tab === 'explore' && <Explore effects={effects} sel={sp.get('e')} setSel={(id) => set('e', id)} kind={sp.get('k') ?? 'trade'} setKind={(k) => set('k', k)} season={sp.get('season') ?? 'all'} setSeason={(s) => set('season', s === 'all' ? null : s)} nm={nm} assetName={assetName} players={players} wr={M.wr} all={all} value={value} />}
      {tab === 'biggest' && <Biggest effects={effects} nm={nm} assetName={assetName} wr={M.wr} />}
      {tab === 'how' && <How />}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/trades">Trade Center · History</Link></div><h1>The Butterfly Effect</h1></div></div>; }
type Nm = (season: string, rid: number) => string;
const label = (e: MoveEvent, nm: Nm, assetName: (a: string) => string) => {
  if (e.kind === 'trade') { const rs = [...new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null))]; return `${rs.map((r) => nm(e.season, r)).join(' ↔ ')}: ${e.legs.filter((l) => l.from != null && l.to != null).slice(0, 3).map((l) => assetName(l.asset)).join(', ')}${e.legs.length > 3 ? '…' : ''}`; }
  const l = e.legs.find((x) => x.asset.startsWith('player:'))!; return `${nm(e.season, (l.to ?? l.from)!)}: ${assetName(l.asset)}${e.draft ? ` (${pickLabel(e.draft)})` : ''}`;
};
const when = (e: MoveEvent) => (e.leg && !preseason(e) ? `${e.season} Week ${e.leg}` : `${e.season} offseason`);

function Explore({ effects, sel, setSel, kind, setKind, season, setSeason, nm, assetName, players, wr, all, value }: { effects: Effect[]; sel: string | null; setSel: (id: string) => void; kind: string; setKind: (k: string) => void; season: string; setSeason: (s: string) => void; nm: Nm; assetName: (a: string) => string; players: Pl; wr: import('../lib/moves').WeekRoster[]; all: NonNullable<ReturnType<typeof useValues>['all']['data']>; value: (a: string) => number | null }) {
  const seasons = [...new Set(effects.map((x) => x.event.season))].sort().reverse();
  const list = effects.filter((x) => kindOf(x.event) === kind && (season === 'all' || x.event.season === season)).sort((a, b) => b.chainLen - a.chainLen || b.event.ts - a.event.ts);
  const E = effects.find((x) => x.event.id === sel) ?? list[0];
  return (
    <>
      <div className="pp-sel">
        <select aria-label="Kind of move" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}s</option>)}</select>
        <select aria-label="Season" value={season} onChange={(e) => setSeason(e.target.value)}><option value="all">All years</option>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Move" value={E?.event.id ?? ''} onChange={(e) => setSel(e.target.value)}>{list.slice(0, 200).map((x) => <option key={x.event.id} value={x.event.id}>{when(x.event)} · {label(x.event, nm, assetName)}</option>)}</select>
      </div>
      {!E ? <div className="card empty">No moves of this kind in the data.</div> : <Detail E={E} nm={nm} assetName={assetName} players={players} wr={wr} all={all} value={value} />}
    </>
  );
}

function NodeView({ n, nm, assetName, depth = 0 }: { n: TreeNode; nm: Nm; assetName: (a: string) => string; depth?: number }) {
  const o = n.outcome, in_ = (e: MoveEvent) => (e.leg && !preseason(e) ? `in ${e.season} Week ${e.leg}` : `in the ${e.season} offseason`);
  // pieces that came back together are followed once, under the first asset they came for
  const all = o.kind === 'traded' ? o.received : o.kind === 'drafted' ? [o.player] : [], kids = all.filter((k) => k.outcome.kind !== 'loop'), who = nm(n.since.season, n.holder);
  const it = n.asset.startsWith('pick:') ? 'it' : /^player:[A-Z]{2,3}$/.test(n.asset) ? 'them' : 'him';
  const got = all.slice(0, 2).map((k) => assetName(k.asset)).join(', ') + (all.length > 2 ? ` and ${all.length - 2} more` : '');
  const txt = o.kind === 'traded' ? (kids.length ? `${who} traded ${it} ${in_(o.event)} for ${got}` : `went in the same deal`) : o.kind === 'drafted' ? `${who} drafted ${got} with it` : o.kind === 'dropped' ? `${who} released ${it} ${in_(o.event)}` : o.kind === 'held' ? (n.asset.startsWith('pick:') ? `${who} still has it` : `still on ${who}’s roster`) : o.kind === 'loop' ? 'followed above' : o.reason;
  return (
    <li className={`bf-node ${o.kind}`}>
      {!kids.length ? <p><b>{assetName(n.asset)}</b> <span>{txt}</span></p> : <details open={depth > 0 && depth < 3}><summary><b>{assetName(n.asset)}</b> <span>{txt}</span></summary>
        {kids.length > 0 && <ul>{kids.map((k, i) => <NodeView key={i} n={k} nm={nm} assetName={assetName} depth={depth + 1} />)}</ul>}
      </details>}
    </li>
  );
}

function Detail({ E, nm, assetName, players, wr, all, value }: { E: Effect; nm: Nm; assetName: (a: string) => string; players: Pl; wr: import('../lib/moves').WeekRoster[]; all: NonNullable<ReturnType<typeof useValues>['all']['data']>; value: (a: string) => number | null }) {
  const [copied, setCopied] = useState(false);
  const e = E.event;
  const prod = chainProduction(wr, E.all);
  const sd = all.seasons.find((s) => s.season === e.season);
  // alternate history for this season: each side keeps what it gave and loses what it received
  const alt = useMemo(() => {
    if (!sd || e.kind !== 'trade') return null;
    const pts = anyRosterPts(wr);
    const games = all.games.filter((g) => g.season === e.season);
    const weeks = [...new Set(games.filter((g) => g.final && g.weeks.length === 1 && g.weeks[0] >= Math.max(1, e.leg)).map((g) => g.weeks[0]))];
    if (!weeks.length) return { none: true as const };
    const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players, p));
    const sides = E.roots.map((r) => {
      const c: Ctx = { season: e.season, rid: r.roster, games, raw: all.raw[e.season]?.raw ?? {}, slots: sd.league.roster_positions ?? [], posOf, pts: (p, w) => pts(e.season, w, p), proj: null };
      const keep = r.gave.filter((a) => a.startsWith('player:')).map((a) => a.slice(7));
      const lose = r.nodes.filter((n) => n.asset.startsWith('player:')).map((n) => n.asset.slice(7));
      const d = merge(keep.flatMap((p) => weeks.map((w) => weekGain(c, p, w, 'hindsight'))), lose.flatMap((p) => lossWithout(c, p, weeks)));
      return { roster: r.roster, r: replay(c, d), deltas: d };
    });
    const ctx = ctxFor(sd, all.games);
    const full = all.games.filter((g) => g.season === e.season && g.type === 'regular').every((g) => g.final);
    let po: string[] = [];
    if (full) {
      const delta = new Map<string, number>(); for (const s of sides) for (const d of s.deltas) delta.set(`${s.roster}|${d.week}`, (delta.get(`${s.roster}|${d.week}`) ?? 0) + d.gain);
      const mod = ctx.reg.map((g) => ({ ...g, a: { ...g.a, points: g.a.points + (delta.get(`${g.a.rosterId}|${g.weeks[0]}`) ?? 0) }, b: { ...g.b, points: g.b.points + (delta.get(`${g.b.rosterId}|${g.weeks[0]}`) ?? 0) } }));
      const a = field(ctx), b = field(ctx, mod);
      po = [...[...b.inKeys].filter((k) => !a.inKeys.has(k)).map((k) => `${shortTeam(sd.teams.find((t) => t.key === k)!.people)} makes the playoffs`), ...[...a.inKeys].filter((k) => !b.inKeys.has(k)).map((k) => `${shortTeam(sd.teams.find((t) => t.key === k)!.people)} misses`), ...[...b.byeKeys].filter((k) => !a.byeKeys.has(k)).map((k) => `${shortTeam(sd.teams.find((t) => t.key === k)!.people)} gets the bye`)];
    }
    return { none: false as const, sides, po };
  }, [E, sd, wr, all, players]); // eslint-disable-line react-hooks/exhaustive-deps
  const val = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const summary = `${KINDS[kindOf(e)!]} · ${when(e)} · ${label(e, nm, assetName)}. ${E.chainLen} assets followed, ${E.depth} trade${E.depth === 1 ? '' : 's'} deep, ${E.franchises.size} franchises touched, ${whole(prod)} starter points along the way.`;
  return (
    <>
      <h2 className="ww-h">{e.kind === 'trade' ? 'The trade' : 'The move'}</h2>
      <p className="small muted" style={{ margin: '0 0 6px' }}>{KINDS[kindOf(e)!]}, {when(e)}</p>
      {e.kind === 'trade' ? <DealSides season={e.season} sides={E.roots.map((r) => ({ roster: r.roster, team: sd?.teams.find((t) => t.rosterId === r.roster), got: r.nodes.map((n) => ({ key: n.asset, body: <>{assetName(n.asset)}{n.outcome.kind === 'drafted' && <small>became {assetName(n.outcome.player.asset)}</small>}</> })) }))} />
        : <ul className="bf-legs">{e.legs.map((l, i) => <li key={i}><b>{assetName(l.asset)}</b>, {l.from != null ? `from ${nm(e.season, l.from)}` : 'a free agent'}{l.to != null ? ` to ${nm(e.season, l.to)}` : ', released'}</li>)}</ul>}
      <div className="lk-cards"><div><b>{E.chainLen}</b><span>assets in the chain</span></div><div><b>{E.franchises.size}</b><span>franchises touched</span></div><div><b>{whole(prod)}</b><span>starter points</span></div></div>
      <h2 className="ww-h">What’s left of it now</h2>
      {!E.held.length ? <div className="card empty">Nothing from this chain is still on a GLDL roster.</div> : <More first={8} className="card nm-lgl">{[...E.held].sort((a, b) => (value(b.asset) ?? -1) - (value(a.asset) ?? -1)).map((n, i) => <div key={i} className="nm-lg"><span><b>{assetName(n.asset)}</b><small>{nm(n.since.season, n.holder)}</small></span><span /><em>{value(n.asset) != null ? Math.round(value(n.asset)!).toLocaleString() : '—'}</em></div>)}</More>}
      <h2 className="ww-h">How it got there</h2>
      {E.roots.map((r) => <div key={r.roster} className="card bf-tree"><h4>{nm(e.season, r.roster)}{e.kind === 'trade' ? '’s side' : ''}</h4>{r.nodes.length ? <ul>{r.nodes.map((n, i) => <NodeView key={i} n={n} nm={nm} assetName={assetName} />)}</ul> : <p className="small">Nothing further recorded.</p>}</div>)}
      {e.kind === 'trade' && <>
        <h2 className="ww-h">Alternate history: the trade never happens</h2>
        <div className="grid g2">{E.roots.map((r) => (
          <div key={r.roster} className="card bf-alt"><h4>{nm(e.season, r.roster)}</h4>
            <p className="small"><b>Keeps:</b> {r.gave.map(assetName).join(', ') || 'nothing'}</p>
            <p className="small"><b>Never gets:</b> {r.nodes.map((n) => assetName(n.asset)).join(', ') || 'nothing'}</p>
            <p className="small"><b>Value today:</b> {val(r.gave.map(value)) == null ? '—' : Math.round(val(r.gave.map(value))!).toLocaleString()} for what {he(sd?.teams.find((t) => t.rosterId === r.roster)?.people ?? [])} kept, {val(E.held.filter((n) => r.nodes.some((x) => flattenHas(x, n))).map((n) => value(n.asset))) == null ? '—' : Math.round(val(E.held.filter((n) => r.nodes.some((x) => flattenHas(x, n))).map((n) => value(n.asset)))!).toLocaleString()} from what {he(sd?.teams.find((t) => t.rosterId === r.roster)?.people ?? [])} got instead</p>
            {alt && !alt.none && (() => { const s = alt.sides.find((x) => x.roster === r.roster)!; if (Math.abs(s.r.gained) < 0.005) return <p className="small"><b>{e.season} from the trade on (estimate):</b> no change.</p>; return <p className="small"><b>{e.season} from the trade on (estimate):</b> {s.r.gained >= 0 ? '+' : '−'}{margin(Math.abs(s.r.gained))} points, record {record(s.r.record)} → {record(s.r.newRecord)}{s.r.flips.length ? `, ${s.r.flips.length} game${s.r.flips.length === 1 ? '' : 's'} flip` : ''}.</p>; })()}
          </div>))}</div>
        {alt && !alt.none && alt.po.length > 0 && <p className="sob-say need">Possible playoff change in {e.season}: {alt.po.join('; ')}.</p>}
        {alt?.none && <p className="small muted">The trade came after {e.season}’s games, so there’s no season to replay.</p>}
        <h3 className="ci-bh">Uncertain branches</h3>
        {!E.branches.length ? <p className="small">No later move used these assets, so nothing else is in doubt.</p> : <><p className="small">These later moves used assets from this trade. Without it they couldn’t have happened as recorded, and there’s no way to know what those managers would have done instead:</p>
          <More first={6} className="card nm-lgl">{E.branches.map((b) => <div key={b.id} className="nm-lg"><span><b>{when(b)}</b><small>{label(b, nm, assetName)}</small></span><span /><em>?</em></div>)}</More></>}
      </>}
      <div className="sob-h"><button className="chip" onClick={() => { void navigator.clipboard?.writeText(`${summary} ${location.href}`).then(() => setCopied(true)).catch(() => setCopied(false)); }}>{copied ? 'Copied' : 'Copy summary'}</button><Link to={e.kind === 'trade' ? `/explore/trade/${e.id}` : '/explore/trades?tab=moves'}>Open in the transaction history ›</Link></div>
      <p className="small muted">{summary} Estimates replay only {e.season} from the move on, with opponents as played; kept players start only when they’d have outscored the starter they replace. Hypothetical, never official.</p>
    </>
  );
}
const flattenHas = (root: TreeNode, n: TreeNode): boolean => root === n || (root.outcome.kind === 'traded' ? root.outcome.received.some((x) => flattenHas(x, n)) : root.outcome.kind === 'drafted' ? flattenHas(root.outcome.player, n) : false);

function Biggest({ effects, nm, assetName, wr }: { effects: Effect[]; nm: Nm; assetName: (a: string) => string; wr: import('../lib/moves').WeekRoster[] }) {
  const trades = effects.filter((x) => x.event.kind === 'trade');
  const prod = useMemo(() => new Map(trades.map((x) => [x.event.id, chainProduction(wr, x.all)])), [trades, wr]);
  return (
    <>
      <h2 className="ww-h">Largest butterfly effects</h2>
      <EffectList nm={nm} assetName={assetName} title="Most assets set in motion" rows={[...trades].sort((a, b) => b.chainLen - a.chainLen)} v={(x) => String(x.chainLen)} />
      <EffectList nm={nm} assetName={assetName} title="Most influential (starter points along the chain)" rows={[...trades].sort((a, b) => (prod.get(b.event.id) ?? 0) - (prod.get(a.event.id) ?? 0))} v={(x) => whole(prod.get(x.event.id) ?? 0)} />
      <EffectList nm={nm} assetName={assetName} title="Longest chains (trades deep)" rows={[...trades].sort((a, b) => b.depth - a.depth || b.chainLen - a.chainLen)} v={(x) => String(x.depth)} />
      <EffectList nm={nm} assetName={assetName} title="Most franchises affected by one move" rows={[...trades].sort((a, b) => b.franchises.size - a.franchises.size)} v={(x) => String(x.franchises.size)} />
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>Following a move</h3>
      <p>Every asset in the move is followed through Sleeper’s transactions: later trades (and what came back), picks that were used (and the player drafted), releases, and what’s still on a roster today. Starter points count only while each team held the player.</p>
      <h3>Removing a move</h3>
      <ul>
        <li>Each side keeps what it gave and never gets what it received.</li>
        <li>For the rest of that season, kept players start when they’d have outscored the starter they replace (an estimate on the generous side); received players’ starts go to the best legal bench player. Opponents score what they really scored.</li>
        <li>Playoff seeds are redone with the real tiebreakers when that regular season is finished.</li>
        <li>Later trades and draft picks that used these assets become <b>uncertain branches</b>. The page doesn’t pretend to know what those managers would have done instead, so later seasons aren’t replayed.</li>
        <li>Value today uses the site’s RosterAudit-based ratings: what each side kept (in its current form, so a pick that was used counts as the player drafted) against what’s left of the chain now.</li>
      </ul>
      <p className="small muted">Hypothetical only. Official results never change.</p>
    </div>
  );
}

const EffectList = ({ title, rows, v, nm, assetName }: { title: string; rows: Effect[]; v: (x: Effect) => string; nm: Nm; assetName: (a: string) => string }) => <><h3 className="ci-bh">{title}</h3><div className="card nm-lgl">{rows.slice(0, 6).map((x) => <Link key={x.event.id} to={`?tab=explore&k=trade&e=${x.event.id}`} className="nm-lg"><span><b>{when(x.event)}</b><small>{label(x.event, nm, assetName)}</small></span><span /><em>{v(x)}</em></Link>)}{!rows.length && <div className="nm-lg"><span>No trades yet</span></div>}</div></>;

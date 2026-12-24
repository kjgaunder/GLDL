import { formerOk } from '../lib/former';
import { liveParams } from '../lib/query';
import { plural } from '../lib/format';
// Trade partners: who each manager trades with, how often, what moves between them, players and picks that
// keep changing hands, and what kinds of assets a manager trades for and away.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { personName, teamPeopleLabel, shortLabel } from '../lib/model';
import { pickName, type MoveEvent } from '../lib/moves';
import { peopleSorted } from '../lib/history';
import type { PersonId } from '../data/league';
import { usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';

const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export interface TradeView { e: MoveEvent; sides: Map<number, PersonId[]>; rosters: number[] }

export default function TradePartners() {
  const all = useAll();
  const moves = useMoves(all.data);
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'conn', label: 'Connections' }, { key: 'repeat', label: 'Repeat deals' }, { key: 'asset', label: 'By asset' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const trades: TradeView[] = useMemo(() => {
    if (!moves.data || !all.data) return [];
    const peopleOf = (season: string, rid: number) => (all.data!.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === rid)?.people ?? []) as PersonId[];
    return moves.data.events.filter((e) => e.kind === 'trade').map((e) => { const rosters = [...new Set(e.legs.flatMap((l) => [l.from, l.to]).filter((x): x is number => x != null))]; return { e, rosters, sides: new Map(rosters.map((r) => [r, peopleOf(e.season, r)])) }; });
  }, [moves.data, all.data]);
  if (!all.data || !moves.data) return <><Head /><DataStatus states={[all, moves]} /><Skeleton rows={4} h={60} /></>;
  const seasons = [...new Set(trades.map((t) => t.e.season))].sort();
  const from = sp.get('from') ?? seasons[0] ?? '', to = sp.get('to') ?? seasons[seasons.length - 1] ?? '';
  const who = (sp.get('who') ?? me ?? peopleSorted()[0]?.id) as PersonId;
  const kind = sp.get('kind') ?? '';
  const pos = sp.get('pos') ?? '';
  const posOf = (a: string) => (a.startsWith('pick:') ? 'PICK' : /^[A-Z]{2,3}$/.test(a.slice(7)) ? 'DEF' : playerPositions(players.data, a.slice(7))[0] ?? '');
  const inRange = trades.filter((t) => t.e.season >= from && t.e.season <= to && (!kind || (kind === '2' ? t.rosters.length === 2 : t.rosters.length > 2)) && (!pos || t.e.legs.some((l) => posOf(l.asset) === pos)));
  const mine = inRange.filter((t) => [...t.sides.values()].some((p) => p.includes(who)));
  const myRoster = (t: TradeView) => [...t.sides.entries()].find(([, p]) => p.includes(who))?.[0];
  return (
    <>
      <Head />
      <DataStatus states={[all, moves, players]} />
      {bar}
      {!trades.length ? <div className="card empty">No trades recorded from Sleeper yet.</div> : <>
        <div className="pp-sel">
          <select aria-label="From season" value={from} onChange={(e) => set('from', e.target.value)}>{seasons.map((s) => <option key={s} value={s}>From {s}</option>)}</select>
          <select aria-label="To season" value={to} onChange={(e) => set('to', e.target.value)}>{seasons.filter((s) => s >= from).map((s) => <option key={s} value={s}>Through {s}</option>)}</select>
        </div>
        <div className="pp-sel">
          {tab !== 'repeat' && <select aria-label="Manager" value={who} onChange={(e) => set('who', e.target.value)}>{peopleSorted().filter((p) => formerOk(p, who)).map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}</select>}
          <select aria-label="Trade type" value={kind} onChange={(e) => set('kind', e.target.value || null)}><option value="">All trades</option><option value="2">Two-team</option><option value="3">Three or more teams</option></select>
          <select aria-label="Positions" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'PICK'].map((p) => <option key={p} value={p}>{p === 'PICK' ? 'Draft picks' : p}</option>)}</select>
        </div>
        {tab === 'conn' && <Connections mine={mine} all={trades} who={who} myRoster={myRoster} from={from} to={to} />}
        {tab === 'repeat' && <Repeat trades={inRange} players={players.data} />}
        {tab === 'asset' && <Assets mine={mine} myRoster={myRoster} posOf={posOf} players={players.data} who={who} />}
      </>}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/trades">Trade history</Link></div><h1>Trade partners</h1></div></div>; }

function Connections({ mine, all, who, myRoster, from, to }: { mine: TradeView[]; all: TradeView[]; who: PersonId; myRoster: (t: TradeView) => number | undefined; from: string; to: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<'deals' | 'recent' | 'assets'>('deals');
  const [showAll, setShowAll] = useState(false);
  const partnerKeys = (t: TradeView) => [...t.sides.entries()].filter(([r]) => r !== myRoster(t)).map(([, p]) => teamPeopleLabel(p));
  const by = new Map<string, TradeView[]>();
  for (const t of mine) for (const k of partnerKeys(t)) by.set(k, [...(by.get(k) ?? []), t]);
  const before = all.filter((t) => t.e.season < from && [...t.sides.values()].some((p) => p.includes(who)));
  const newP = [...by.keys()].filter((k) => !before.some((t) => partnerKeys(t).includes(k))).length;
  const assets = (ts: TradeView[]) => ts.reduce((s, t) => s + t.e.legs.length, 0);
  const list = [...by.entries()].sort((a, b) => (sort === 'deals' ? b[1].length - a[1].length : sort === 'assets' ? assets(b[1]) - assets(a[1]) : Math.max(...b[1].map((t) => t.e.ts)) - Math.max(...a[1].map((t) => t.e.ts))));
  const max = Math.max(1, ...list.map(([, v]) => v.length));
  const sel = open ?? list[0]?.[0];
  const first = shortLabel(personName(who));
  const shown = showAll ? list : list.slice(0, 3);
  return (
    <>
      <h2 className="ww-h">Who picks up the phone?</h2>
      <div className="lk-cards"><div><span>Trades</span><b>{mine.length}</b></div><div><span>Partners</span><b>{by.size}</b></div><div><span>New partners</span><b>{newP}</b></div></div>
      {!mine.length ? <div className="card empty">{first} made no trades with these filters.</div> : <>
        <div className="sechead"><h2>Top partners</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="deals">Sort by deals</option><option value="assets">Sort by assets moved</option><option value="recent">Sort by most recent</option></select></div>
        <div className="card tp-list">
          {shown.map(([k, ts]) => <button key={k} className={`tp-row ${sel === k ? 'on' : ''}`} onClick={() => setOpen(k)}><span><b>{k}</b><em>{ts.length} deal{ts.length === 1 ? '' : 's'} ›</em></span><i style={{ width: `${(ts.length / max) * 100}%` }} /></button>)}
          {list.length > 3 && <button className="tp-more" onClick={() => setShowAll(!showAll)}><b>All {list.length} partners</b><span>{showAll ? 'Show top 3' : 'View list ›'}</span></button>}
        </div>
        {sel && by.get(sel) && <Pair name={sel} ts={by.get(sel)!} total={mine.length} who={who} myRoster={myRoster} />}
        <p className="muted small">New partners: managers {first} traded with in this range but never before {from}. {from !== to ? `${from}–${to}` : from}, rescinded trades left out.</p>
      </>}
    </>
  );
}

function Pair({ name, ts, total, who, myRoster }: { name: string; ts: TradeView[]; total: number; who: PersonId; myRoster: (t: TradeView) => number | undefined }) {
  const seasons = [...new Set(ts.map((t) => t.e.season))].sort().reverse();
  const first = shortLabel(personName(who)), them = shortLabel(name);
  const ratio = total / ts.length;
  const mineGot = ts.reduce((s, t) => s + t.e.legs.filter((l) => l.to === myRoster(t)).length, 0);
  const theyGot = ts.reduce((s, t) => s + t.e.legs.filter((l) => l.from === myRoster(t)).length, 0);
  const span = ts.length > 1 ? `${seasons.length} season${seasons.length === 1 ? '' : 's'}` : 'one deal';
  return (
    <section className="card tp-pair">
      <div className="tp-pair-h"><b>{first} &amp; {them}</b><span>{ts.length} trade{ts.length === 1 ? '' : 's'}</span></div>
      <div className="mr-row head tp4"><span>Season</span><span>Deals</span><span>Players</span><span>Picks</span></div>
      {seasons.map((s) => { const x = ts.filter((t) => t.e.season === s); const legs = x.flatMap((t) => t.e.legs); return <div key={s} className="mr-row tp4"><span>{s}</span><span>{x.length}</span><span>{legs.filter((l) => l.asset.startsWith('player:')).length}</span><span>{legs.filter((l) => l.asset.startsWith('pick:')).length}</span></div>; })}
      <div className="lk-note tp-note">{them} was in {ratio <= 1.05 ? 'every' : ratio < 10 && Math.abs(ratio - Math.round(ratio)) < 0.15 ? `one of every ${words[Math.round(ratio)]}` : `about 1 of every ${Math.round(ratio)}`} trade{ratio <= 1.05 ? '' : 's'} {first} made here ({span}). {first} received {mineGot} item{mineGot === 1 ? '' : 's'} and sent {theyGot}.</div>
      <div className="tp-deals">{[...ts].sort((a, b) => b.e.ts - a.e.ts).map((t) => <Link key={t.e.id} to={`/explore/trade/${t.e.id}`}>{t.e.season}{t.e.leg ? ` · Week ${t.e.leg}` : ' · offseason'} · {t.e.legs.length} items{t.rosters.length > 2 ? ` · ${t.rosters.length}-team` : ''} ›</Link>)}</div>
      <Link to="/draft?tab=history&part=trail&trail-tab=owner" className="tp-link">Trace traded picks ›</Link>
    </section>
  );
}

function Repeat({ trades, players }: { trades: TradeView[]; players?: Record<string, import('../lib/sleeper').SPlayer> }) {
  const byAsset = new Map<string, { t: TradeView; from: number | null; to: number | null }[]>();
  for (const t of trades) for (const l of t.e.legs) if (l.from != null && l.to != null) byAsset.set(l.asset, [...(byAsset.get(l.asset) ?? []), { t, from: l.from, to: l.to }]);
  const rows = [...byAsset.entries()].filter(([, v]) => v.length > 1).sort((a, b) => b[1].length - a[1].length);
  const nm = (t: TradeView, r: number | null) => (r == null ? '—' : shortLabel(teamPeopleLabel(t.sides.get(r) ?? [])));
  const label = (a: string) => (a.startsWith('pick:') ? pickName(a) : playerName(players, a.slice(7)));
  const pairs = new Map<string, number>();
  for (const [, v] of rows) for (const x of v) { const k = [nm(x.t, x.from), nm(x.t, x.to)].sort().join(' & '); pairs.set(k, (pairs.get(k) ?? 0) + 1); }
  const back = rows.filter(([, v]) => v.some((x, i) => v.slice(i + 1).some((y) => y.from === x.to && y.to === x.from)));
  return (
    <>
      <div className="lk-cards"><div><span>Traded 2+ times</span><b>{rows.length}</b></div><div><span>Went back</span><b>{back.length}</b></div><div><span>Most moves</span><b>{rows[0]?.[1].length ?? 0}</b></div></div>
      {!rows.length ? <div className="card empty">No player or pick has been traded more than once with these filters.</div> : rows.slice(0, 30).map(([a, v]) => (
        <div key={a} className="card tp-rep">
          <div className="tp-pair-h"><b>{a.startsWith('player:') ? <Link to={`/explore/player/${a.slice(7)}`}>{label(a)}</Link> : label(a)}</b><span>{plural(v.length, 'trade')}</span></div>
          <ol className="tp-chain">{v.map((x) => <li key={x.t.e.id}><Link to={`/explore/trade/${x.t.e.id}`}>{x.t.e.season}{x.t.e.leg ? ` W${x.t.e.leg}` : ''}</Link> {nm(x.t, x.from)} → <b>{nm(x.t, x.to)}</b></li>)}</ol>
          {back.some(([b]) => b === a) && <div className="small">Went back to a team that had already traded it away.</div>}
        </div>))}
      <p className="muted small">Every player and draft pick that changed hands in more than one trade, oldest first.</p>
    </>
  );
}

function Assets({ mine, myRoster, posOf, players, who }: { mine: TradeView[]; myRoster: (t: TradeView) => number | undefined; posOf: (a: string) => string; players?: Record<string, import('../lib/sleeper').SPlayer>; who: PersonId }) {
  const cats = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'PICK'];
  const got: Record<string, string[]> = {}, sent: Record<string, string[]> = {};
  for (const t of mine) { const r = myRoster(t); for (const l of t.e.legs) { const c = posOf(l.asset); if (l.to === r) (got[c] ??= []).push(l.asset); else if (l.from === r) (sent[c] ??= []).push(l.asset); } }
  const max = Math.max(1, ...cats.map((c) => Math.max(got[c]?.length ?? 0, sent[c]?.length ?? 0)));
  const [open, setOpen] = useState<string | null>(null);
  const label = (a: string) => (a.startsWith('pick:') ? pickName(a) : playerName(players, a.slice(7)));
  const first = shortLabel(personName(who));
  return (
    <>
      <h2 className="ww-h">What {first} trades for and away</h2>
      <div className="card tp-assets">
        <div className="tp-a head"><span /><span>Received</span><span>Sent</span></div>
        {cats.filter((c) => got[c] || sent[c]).map((c) => <button key={c} className={`tp-a ${open === c ? 'on' : ''}`} onClick={() => setOpen(open === c ? null : c)}><b>{c === 'PICK' ? 'Picks' : c}</b><span><i className="g" style={{ width: `${((got[c]?.length ?? 0) / max) * 100}%` }} /><em>{got[c]?.length ?? 0}</em></span><span><i className="s" style={{ width: `${((sent[c]?.length ?? 0) / max) * 100}%` }} /><em>{sent[c]?.length ?? 0}</em></span></button>)}
      </div>
      {open && <div className="card pad"><b>{open === 'PICK' ? 'Picks' : open}</b><p className="small"><b>Received:</b> {(got[open] ?? []).map(label).join(', ') || 'none'}</p><p className="small"><b>Sent:</b> {(sent[open] ?? []).map(label).join(', ') || 'none'}</p></div>}
      <p className="muted small">Counts every player and pick in {first}’s trades with these filters. Tap a row for the names.</p>
    </>
  );
}

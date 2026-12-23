import { liveParams } from '../lib/query';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { MODEL } from '../lib/valuation';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { playerName } from '../lib/allData';
import { standings, teamPeopleLabel, type SeasonData, type Team } from '../lib/model';
import { pickValue, type PVal, type VPos } from '../lib/values';
import { teamStrength, ValueNote, type Strength } from './Rosters';
import { DealExtras, savedDeals, toggleSaved } from './TradeCenter';
import { useMyPerson } from '../lib/gameday';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus } from '../components/ui';
import type { TradedPick } from '../lib/draftCenter';
import { pickName } from '../lib/moves';
import { useParamKey, useTabParam } from '../components/nav';
import { calcHref } from '../lib/tradeLinks';

interface Asset { id: string; label: string; sub: string; value: number; kind: 'player' | 'pick'; pos?: string }

/** A package is worth less than the sum of its parts: roster spots are limited and stars win weeks. The side's best
 *  piece counts in full; every other piece is discounted more the smaller it is next to the best asset in the whole
 *  deal (`top`), so four depth players don't add up to a star. */
export function packageValue(vals: number[], top?: number) {
  const s = [...vals].filter((v) => v > 0).sort((a, b) => b - a); if (!s.length) return 0;
  const best = Math.max(top ?? 0, s[0]);
  return s.reduce((acc, v, i) => acc + (i === 0 ? v : v * (0.35 + 0.55 * Math.sqrt(v / best)) * Math.max(0.6, 1 - (i - 1) * 0.1)), 0);
}

export function useAssets() {
  const V = useValues();
  const { cur, vals, curve, players, rounds } = V;
  const traded = useAsync(() => (cur ? sleeper.tradedPicks(cur.leagueId).then((r) => r.data as TradedPick[]) : Promise.resolve([] as TradedPick[])), [cur?.leagueId]);
  const assets = useMemo(() => {
    const m = new Map<number, Asset[]>();
    if (!cur || !vals || !players.data) return m;
    const draftDone = cur.league.status !== 'pre_draft' && cur.league.status !== 'drafting';
    const first = Number(cur.season) + (draftDone ? 1 : 0);
    const seasons = [first, first + 1, first + 2].map(String);
    // projected slots for the next draft: reverse overall standings
    const order = standings(cur.teams, []).overall.map((r) => r.team.rosterId).reverse();
    for (const t of cur.teams) {
      const r = cur.rosters.find((x) => x.roster_id === t.rosterId);
      const list: Asset[] = [...new Set([...(r?.players ?? []), ...(r?.reserve ?? [])])].map((id) => {
        const v = vals.get(id);
        return { id: `player:${id}`, label: playerName(players.data, id), sub: [v?.pos, players.data![id]?.team, players.data![id]?.age].filter(Boolean).join(' · '), value: v?.value ?? 0, kind: 'player' as const, pos: v?.pos };
      });
      m.set(t.rosterId, list);
    }
    for (const s of seasons) for (let round = 1; round <= rounds; round++) for (const t of cur.teams) {
      const tr = traded.data?.find((p) => String(p.season) === s && p.round === round && p.roster_id === t.rosterId);
      const ownerRid = tr ? tr.owner_id : t.rosterId;
      const slot = s === seasons[0] ? order.indexOf(t.rosterId) + 1 || null : null;
      const value = curve ? pickValue(curve.curve, s, round, slot, String(first - 1), cur.teams.length) : 0;
      const label = pickName(`pick:${s}:${round}:${t.rosterId}`, ownerRid !== t.rosterId ? teamPeopleLabel(t.people) : undefined);
      m.get(ownerRid)?.push({ id: `pick:${s}:${round}:${t.rosterId}`, label, sub: slot ? `projected slot ${round}.${String(slot).padStart(2, '0')}` : 'slot unknown: averaged over every slot in the round', value, kind: 'pick' });
    }
    for (const l of m.values()) l.sort((a, b) => b.value - a.value);
    return m;
  }, [cur, vals, players.data, curve, traded.data, rounds]);
  return { ...V, assets, traded };
}

export default function TradeLab() {
  const A = useAssets();
  const [sp0, setSp] = useSearchParams();
  // on the Trade center its own tab and filters get its prefix (lab-tab, lab-teams, lab-m…)
  const K = useParamKey(); const tabKey = useTabParam();
  const key = (k: string) => (k === 'tab' ? tabKey : K(k));
  const sp = { get: (k: string) => sp0.get(key(k)) };
  const tab = sp.get('tab') ?? 'build';
  // functional update so several set() calls in one click all apply (each used to overwrite the last)
  const set = (k: string, v: string | null) => setSp((prev) => { if (k === '__all') return new URLSearchParams(v ?? ''); const n = liveParams(prev); if (v == null || v === '') n.delete(key(k)); else n.set(key(k), v); return n; }, { replace: true });
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Trades</div><h1>Trade calculator</h1></div><DataStatus states={[...A.states, A.traded]} /></div>
      <p className="muted small" style={{ margin: '0 0 8px' }}>Estimates to start a conversation, not verdicts. Trades still happen in Sleeper.</p>
      <div className="chips" role="tablist">{[['build', 'Build a trade'], ['ideas', 'Suggestions'], ['values', 'Pick values'], ['how', 'How it works']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => set('tab', k)}>{l}</button>)}</div>
      <div style={{ height: 10 }} />
      {!A.cur || !A.players.data || (A.loading && !A.vals) ? <Skeleton rows={8} /> : !A.vals ? <div className="card empty">The trade lab needs Sleeper’s season stats, which didn’t load.</div>
        : tab === 'build' ? <Builder A={A} sp={sp} query={sp0} set={set} key0={key} />
        : tab === 'ideas' ? <Ideas A={A} />
        : tab === 'values' ? <Values A={A} />
        : <How samples={A.curve?.samples ?? 0} />}
    </>
  );
}

type LabData = ReturnType<typeof useAssets>;

function Builder({ A, sp, query, set, key0 }: { A: LabData; sp: { get: (k: string) => string | null }; query: URLSearchParams; set: (k: string, v: string | null) => void; key0: (k: string) => string }) {
  const cur = A.cur!;
  const [me] = useMyPerson();
  const mine = cur.teams.find((t) => me && t.people.includes(me as never));
  const valid = (r: number) => cur.teams.some((t) => t.rosterId === r);
  // Teams in the deal: ?teams=7,3,5 (any number from 2 up). Older links with ?a=&b= still work.
  let rids = (sp.get('teams') ?? '').split(',').map(Number).filter(valid);
  if (rids.length < 2) { const a = Number(sp.get('a') ?? mine?.rosterId ?? cur.teams[0].rosterId); const b = Number(sp.get('b') ?? cur.teams.find((t) => t.rosterId !== a)!.rosterId); rids = [a, b].filter(valid); }
  rids = [...new Set(rids)];
  const lists = new Map(rids.map((r) => [r, A.assets.get(r) ?? []]));
  const ownerOf = (id: string) => rids.find((r) => lists.get(r)!.some((x) => x.id === id));
  // Moves: ?m=asset~toRoster,…  (older give/get links convert)
  const raw = new Map<string, number>();
  for (const part of (sp.get('m') ?? '').split(',').filter(Boolean)) { const [id, to] = part.split('~'); raw.set(id, Number(to)); }
  for (const id of (sp.get('give') ?? '').split(',').filter(Boolean)) raw.set(id, rids[1]);
  for (const id of (sp.get('get') ?? '').split(',').filter(Boolean)) raw.set(id, rids[0]);
  const moves = new Map<string, number>(); const dropped: string[] = [];
  for (const [id, to] of raw) { const from = ownerOf(id); if (from == null) { dropped.push(id); continue; } moves.set(id, rids.includes(to) && to !== from ? to : rids.find((r) => r !== from)!); }
  const write = (m: Map<string, number>, teams = rids) => setAll({ teams: teams.join(','), m: [...m].map(([id, to]) => `${id}~${to}`).join(',') || null, give: null, get: null, a: null, b: null });
  const setAll = (kv: Record<string, string | null>) => { const n = liveParams(query); for (const [k, v] of Object.entries(kv)) { if (v == null || v === '') n.delete(key0(k)); else n.set(key0(k), v); } set('__all', n.toString()); };
  const toggle = (id: string) => { const m = new Map(moves); if (m.has(id)) m.delete(id); else { const from = ownerOf(id)!; m.set(id, rids.find((r) => r !== from)!); } write(m); };
  const setDest = (id: string, to: number) => { const m = new Map(moves); m.set(id, to); write(m); };
  const changeTeam = (k: number, rid: number) => { const t = [...rids]; const old = t[k]; t[k] = rid; const m = new Map([...moves].filter(([id, to]) => ownerOf(id) !== old && to !== old)); write(m, t); };
  const addTeam = () => { const next = cur.teams.find((t) => !rids.includes(t.rosterId)); if (next) write(moves, [...rids, next.rosterId]); };
  const removeTeam = (rid: number) => { if (rids.length <= 2) return; const m = new Map([...moves].filter(([id, to]) => ownerOf(id) !== rid && to !== rid)); write(m, rids.filter((r) => r !== rid)); };
  const lens = (sp.get('lens') ?? 'trade') as 'trade' | 'win' | 'dyn';
  const lv = (x: Asset) => (lens === 'trade' ? x.value : x.kind === 'pick' ? (lens === 'win' ? 0 : x.value) : (A.vals!.get(x.id.slice(7))?.[lens] ?? 0));
  const assetOf = (id: string) => lists.get(ownerOf(id)!)!.find((x) => x.id === id)!;
  const moved = [...moves.keys()].map(assetOf);
  const topAll = Math.max(0, ...moved.map(lv));
  const sides = rids.map((r) => {
    const out = moved.filter((x) => ownerOf(x.id) === r), inn = moved.filter((x) => moves.get(x.id) === r);
    const vin = packageValue(inn.map(lv), topAll), vout = packageValue(out.map(lv), topAll);
    return { r, t: cur.teams.find((t) => t.rosterId === r)!, out, inn, vin, vout, net: vin - vout };
  });
  const big = Math.max(1, ...sides.map((x) => Math.max(x.vin, x.vout)));
  const fair = sides.every((x) => Math.abs(x.net) / big <= 0.1);
  const winner = [...sides].sort((a, b) => b.net - a.net)[0], loser = [...sides].sort((a, b) => a.net - b.net)[0];
  const two = rids.length === 2;
  // balancing ideas (two-team deals): the team that's ahead adds something near the gap
  const balancers = two && !fair && moved.length ? (lists.get(winner.r) ?? []).filter((x) => !moves.has(x.id) && lv(x) > 0).map((x) => ({ x, off: Math.abs(lv(x) * 0.88 - Math.abs(winner.net)) })).sort((p, q) => p.off - q.off).slice(0, 4).map((p) => p.x) : [];
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { prompt('Copy this link', location.href); } };
  const name = (r: number) => teamPeopleLabel(cur.teams.find((t) => t.rosterId === r)!.people);
  return (
    <>
      <div className="trade-meter card pad sticky-meter">
        <div className="tm-nets">{sides.map((x) => (
          <div key={x.r} className="tm-net"><TeamBadge people={x.t.people} size="sm" /><b>{teamPeopleLabel(x.t.people)}</b>
            <span className="muted small">gets {Math.round(x.vin).toLocaleString()} · gives {Math.round(x.vout).toLocaleString()}</span>
            <span className={`mono ${Math.abs(x.net) / big <= 0.1 ? '' : x.net > 0 ? 'up' : 'down'}`}>{x.net >= 0 ? '+' : '−'}{Math.round(Math.abs(x.net)).toLocaleString()}</span></div>))}</div>
        <div className="tm-verdict">{!moved.length ? 'Tap players or picks on any team to move them.' : fair ? 'Every team is within 10%: even by the model.' : <><b>{teamPeopleLabel(winner.t.people)}</b> comes out ahead{two ? '' : `; ${teamPeopleLabel(loser.t.people)} gives up the most`}.</>}</div>
        {balancers.length > 0 && <div className="muted" style={{ fontSize: 13 }}>Counteroffer: to even it, {name(winner.r)} could add: {balancers.map((x, i) => <span key={x.id}>{i > 0 && ', '}<button className="linkbtn" onClick={() => toggle(x.id)}>{x.label} ({Math.round(lv(x))})</button></span>)}</div>}
      </div>
      <QuickAdd cur={cur} assets={A.assets} rids={rids} moves={moves} onAdd={(id, owner) => {
        // bring the owner into the deal if needed (replacing the empty second team when nothing is moved yet), then send the asset to another team
        const teams = rids.includes(owner) ? rids : !moves.size ? [rids[0] === owner ? rids[1] : rids[0], owner] : [...rids, owner];
        const m = new Map(moves); m.set(id, teams.find((r) => r !== owner)!); write(m, teams);
      }} />
      <div className="chips tb-tools" style={{ alignItems: 'center', margin: '8px 0' }}>
        <span className="eyebrow">Judge by</span>
        {([['trade', 'Value'], ['win', 'This season'], ['dyn', 'Long term']] as const).map(([k, l]) => <button key={k} className={`chip ${lens === k ? 'on' : ''}`} onClick={() => set('lens', k === 'trade' ? null : k)}>{l}</button>)}
        <span style={{ flex: 1 }} />
        {rids.length < cur.teams.length && <button className="chip" onClick={addTeam}>+ Add a team</button>}
        {two && <button className="chip" onClick={() => write(moves, [rids[1], rids[0]])}>⇄ Swap sides</button>}
        <button className="chip" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
        {moves.size > 0 && <SaveScenario title={sides.map((x) => `${name(x.r).split(' ')[0]} gets ${x.inn.map((a) => a.label).join(' + ') || 'nothing'}`).join(' · ')} />}
        {moves.size > 0 && <button className="chip" onClick={() => write(new Map())}>Start over</button>}
      </div>
      {lens === 'win' && <p className="muted small" style={{ margin: '0 0 8px' }}>This season only: picks count as zero.</p>}
      {dropped.length > 0 && <div className="notice" style={{ margin: '8px 0' }}>{dropped.length} asset{dropped.length > 1 ? 's' : ''} from the link {dropped.length > 1 ? 'aren’t' : 'isn’t'} on these rosters anymore and {dropped.length > 1 ? 'were' : 'was'} left out.</div>}
      <div className={rids.length > 2 ? 'g3e' : 'grid g2e'}>
        {rids.map((r, k) => (
          <TradeSide key={k} cur={cur} t={cur.teams.find((t) => t.rosterId === r)!} list={lists.get(r)!} chosen={new Set([...moves.keys()].filter((id) => ownerOf(id) === r))}
            others={rids.filter((x) => x !== r)} onTeam={(rid) => changeTeam(k, rid)} onToggle={toggle} onClear={() => write(new Map([...moves].filter(([id]) => ownerOf(id) !== r)))}
            destOf={(id) => moves.get(id)} onDest={setDest} onRemove={rids.length > 2 ? () => removeTeam(r) : undefined} />
        ))}
      </div>
      <DealExtras sides={sides.map((x) => ({ r: x.r, out: x.out, inn: x.inn, vin: x.vin, vout: x.vout }))} lists={lists} vals={A.vals!} name={name} slots={(cur.league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s))} />
      <ImpactTable cur={cur} vals={A.vals!} sides={sides.map((x) => ({ rid: x.r, out: x.out.map((a) => a.id), inn: x.inn.map((a) => a.id) }))} />
      <ValueNote />
    </>
  );
}

type SideIO = { rid: number; out: string[]; inn: string[] };
/** How the trade moves each team's position ranks, lineup and best 20. */
function ImpactTable({ cur, vals, sides }: { cur: SeasonData; vals: Map<string, PVal>; sides: SideIO[] }) {
  const pl = (l: string[]) => l.filter((x) => x.startsWith('player:')).map((x) => x.slice(7));
  if (!sides.some((x) => pl(x.out).length || pl(x.inn).length)) return null;
  const before = teamStrength(cur, vals);
  const by = new Map(sides.map((x) => [x.rid, { out: pl(x.out), inn: pl(x.inn) }]));
  const after = teamStrength({ ...cur, rosters: cur.rosters.map((r) => { const io = by.get(r.roster_id); return io ? { ...r, players: [...(r.players ?? []).filter((p) => !io.out.includes(p)), ...io.inn] } : r; }) }, vals);
  const fmt = (b: Strength, a: Strength, p: VPos) => { const d = b.rank[p] - a.rank[p]; return <span>{a.rank[p]}{d ? <span className={d > 0 ? 'up' : 'down'}> {d > 0 ? '▲' : '▼'}{Math.abs(d)}</span> : null}</span>; };
  const keep20 = (ids: string[]) => ids.map((id) => vals.get(id)?.dyn ?? 0).sort((a, b) => b - a).slice(0, 20).reduce((a, c) => a + c, 0);
  const f = (n: number) => `${n >= 0 ? '+' : '−'}${Math.round(Math.abs(n)).toLocaleString()}`;
  const rows = sides.map((x) => {
    const io = by.get(x.rid)!; const r = cur.rosters.find((y) => y.roster_id === x.rid); const ids = [...new Set([...(r?.players ?? []), ...(r?.reserve ?? [])])];
    const b = before.find((y) => y.team.rosterId === x.rid)!, a = after.find((y) => y.team.rosterId === x.rid)!;
    return { x, b, a, win: a.winNow - b.winNow, keep: keep20([...ids.filter((y) => !io.out.includes(y)), ...io.inn]) - keep20(ids), spots: io.inn.length - io.out.length };
  });
  return (
    <section>
      <div className="sechead"><h3>What each roster actually gains</h3></div>
      <div className="tbl-wrap card"><table className="tbl">
        <thead><tr><th>Team</th><th className="num">Best lineup</th><th className="num">Best 20</th>{(['QB', 'RB', 'WR', 'TE'] as VPos[]).map((p) => <th key={p} className="num">{p} rank</th>)}<th className="num">Spots</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.x.rid}><td className="mgr"><Link to={`/team/${cur.season}/${r.x.rid}`} style={{ color: 'inherit' }}>{teamPeopleLabel(r.a.team.people)}</Link></td><td className={`num ${r.win > 0 ? 'up' : r.win < 0 ? 'down' : ''}`}>{f(r.win)}</td><td className={`num ${r.keep > 0 ? 'up' : r.keep < 0 ? 'down' : ''}`}>{f(r.keep)}</td>{(['QB', 'RB', 'WR', 'TE'] as VPos[]).map((p) => <td key={p} className="num">{fmt(r.b, r.a, p)}</td>)}<td className="num">{r.spots > 0 ? `+${r.spots}` : r.spots}</td></tr>)}</tbody>
      </table></div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>Best lineup: change in the lineup this team would start (this-season values). Best 20: change in its top 20 by long-term value, the most anyone can keep. Extra depth adds nothing to either, which is how a pile of bench players fails to buy a star.</p>
    </section>
  );
}

const POS_FILTERS = ['All', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'Picks'] as const;

/** One side of the builder: pick the team, find assets fast, see what's being sent. Kept outside the builder so typing in search never loses focus. */
function TradeSide({ cur, t, list, chosen, others, onTeam, onToggle, onClear, destOf, onDest, onRemove }: { cur: SeasonData; t: Team; list: Asset[]; chosen: Set<string>; others: number[]; onTeam: (rid: number) => void; onToggle: (id: string) => void; onClear: () => void; destOf: (id: string) => number | undefined; onDest: (id: string, to: number) => void; onRemove?: () => void }) {
  const [q, setQ] = useState('');
  const [pos, setPos] = useState<typeof POS_FILTERS[number]>('All');
  const [sort, setSort] = useState<'value' | 'name'>('value');
  const sel = list.filter((x) => chosen.has(x.id));
  const total = packageValue(sel.map((x) => x.value));
  const shown = list.filter((x) => (pos === 'All' || (pos === 'Picks' ? x.kind === 'pick' : x.pos === pos)) && (!q.trim() || x.label.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => (sort === 'value' ? b.value - a.value : a.label.localeCompare(b.label)));
  return (
    <div className="card pad tside">
      <div className="tside-teams" role="radiogroup" aria-label="Team">
        {cur.teams.filter((x) => !others.includes(x.rosterId)).map((x) => (
          <button key={x.rosterId} role="radio" aria-checked={x.rosterId === t.rosterId} className={`tside-team ${x.rosterId === t.rosterId ? 'on' : ''}`} onClick={() => onTeam(x.rosterId)} title={x.teamName}>
            <TeamBadge people={x.people} size="sm" /><span>{teamPeopleLabel(x.people)}</span>
          </button>
        ))}
      </div>
      {onRemove && <button className="linkbtn small" style={{ float: 'right' }} onClick={onRemove}>Remove team</button>}
      <div className="tside-sending">
        <div className="eyebrow">{teamPeopleLabel(t.people)} sends {sel.length ? `· ${sel.length} asset${sel.length > 1 ? 's' : ''} · ${Math.round(total)}` : ''}</div>
        {sel.length ? <div className="chips">{sel.map((x) => <span key={x.id} className="chip on tsend">{x.label} <span className="mono">{Math.round(x.value)}</span>
            {others.length > 1 && <select aria-label={`Send ${x.label} to`} value={destOf(x.id)} onChange={(e) => onDest(x.id, Number(e.target.value))}>{others.map((r) => <option key={r} value={r}>to {teamPeopleLabel(cur.teams.find((y) => y.rosterId === r)!.people)}</option>)}</select>}
            <button className="linkbtn" onClick={() => onToggle(x.id)} aria-label={`Remove ${x.label}`}>×</button></span>)}<button className="chip" onClick={onClear}>Clear</button></div>
          : <div className="muted small">Nothing yet. Tap a player or pick below.</div>}
      </div>
      <div className="chips" style={{ alignItems: 'center', marginTop: 8 }}>
        <input type="search" placeholder={`Search ${teamPeopleLabel(t.people)}’s roster`} aria-label="Search this roster" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 150px' }} />
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'value' | 'name')}><option value="value">By value</option><option value="name">A–Z</option></select>
      </div>
      <div className="chips" role="tablist" aria-label="Position" style={{ marginTop: 6 }}>{POS_FILTERS.map((p) => <button key={p} role="tab" aria-selected={pos === p} className={`chip ${pos === p ? 'on' : ''}`} onClick={() => setPos(p)}>{p}</button>)}</div>
      <div className="assetlist">
        {shown.map((x) => (
          <button key={x.id} className={`asset ${chosen.has(x.id) ? 'on' : ''}`} onClick={() => onToggle(x.id)} aria-pressed={chosen.has(x.id)}>
            <span className="asset-add" aria-hidden>{chosen.has(x.id) ? '✓' : '+'}</span>
            <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>{x.kind === 'player' ? <span className={`pos ${x.pos}`}>{x.pos}</span> : <span className="pos">PICK</span>} {x.label}<span className="muted" style={{ display: 'block', fontSize: 11 }}>{x.sub}</span></span>
            <span className="mono">{Math.round(x.value)}</span>
          </button>
        ))}
        {!shown.length && <div className="muted small" style={{ padding: 8 }}>No assets match.</div>}
      </div>
    </div>
  );
}

function Ideas({ A }: { A: LabData }) {
  const cur = A.cur!, vals = A.vals!;
  const [me] = useMyPerson();
  const str = teamStrength(cur, vals);
  const n = str.length;
  type Idea = { kind: 'swap' | 'consolidate' | 'contender'; a: Team; b: Team; give: Asset[]; get: Asset[]; why: string; score: number };
  const ideas: Idea[] = [];
  const focus = me ? str.filter((s) => s.team.people.includes(me as never)) : str;
  const name = (t: Team) => teamPeopleLabel(t.people);
  for (const sa of focus) for (const sb of str) {
    if (sa.team.rosterId === sb.team.rosterId) continue;
    const mine = A.assets.get(sa.team.rosterId) ?? [], theirs = A.assets.get(sb.team.rosterId) ?? [];
    for (const P of ['QB', 'RB', 'WR', 'TE'] as VPos[]) for (const Q of ['QB', 'RB', 'WR', 'TE'] as VPos[]) {
      if (P === Q) continue;
      // A is weak at P and deep at Q; B is the opposite
      if (!(sa.rank[P] > n / 2 && sb.rank[P] <= n / 2 && sa.rank[Q] <= n / 2 && sb.rank[Q] > n / 2)) continue;
      const getList = theirs.filter((x) => x.pos === P && x.value > 1500);
      const giveList = mine.filter((x) => x.pos === Q && x.value > 1500);
      const why = `${name(sa.team)} ranks ${sa.rank[P]}th at ${P} and ${sa.rank[Q]}th at ${Q}; ${name(sb.team)} is ${sb.rank[P]}th at ${P} and ${sb.rank[Q]}th at ${Q}.`;
      for (const g of getList.slice(1, 4)) { // not their very best at the spot: realistic asks
        const match = giveList.map((x) => ({ x, off: Math.abs(x.value - g.value) / Math.max(x.value, g.value) })).filter((p) => p.off < 0.15).sort((p, q) => p.off - q.off)[0];
        if (match) ideas.push({ kind: 'swap', a: sa.team, b: sb.team, give: [match.x], get: [g], why, score: (sa.rank[P] - sb.rank[P]) + (sb.rank[Q] - sa.rank[Q]) - match.off * 10 + g.value / 50 });
      }
      // two-for-one: A packages two depth pieces at Q for one better player at P
      const star = getList[0];
      if (star && giveList.length >= 3) {
        const pool = giveList.slice(1, 6);
        let best: { pair: Asset[]; off: number } | null = null;
        for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
          const pv = packageValue([pool[i].value, pool[j].value]); const off = Math.abs(pv - star.value) / Math.max(pv, star.value);
          if (off < 0.12 && (!best || off < best.off)) best = { pair: [pool[i], pool[j]], off };
        }
        if (best) ideas.push({ kind: 'consolidate', a: sa.team, b: sb.team, give: best.pair, get: [star], why: `Two for one: ${name(sa.team)} turns depth at ${Q} into a top ${P}. ${why}`, score: (sa.rank[P] - sb.rank[P]) + star.value / 40 - best.off * 10 });
      }
    }
    // contender buys this season's production from a rebuilding team with picks
    if (sa.winNowRank <= Math.ceil(n / 2) && sb.winNowRank > Math.ceil(n / 2)) {
      const vets = theirs.filter((x) => x.kind === 'player' && x.value > 2000 && (vals.get(x.id.replace('player:', ''))?.age ?? 0) >= 27).sort((x, y) => y.value - x.value).slice(0, 2);
      const picks = mine.filter((x) => x.kind === 'pick').sort((x, y) => y.value - x.value);
      for (const v of vets) {
        let best: { set: Asset[]; off: number } | null = null;
        for (let i = 0; i < Math.min(picks.length, 6); i++) {
          const one = Math.abs(picks[i].value - v.value) / Math.max(picks[i].value, v.value);
          if (one < 0.15 && (!best || one < best.off)) best = { set: [picks[i]], off: one };
          for (let j = i + 1; j < Math.min(picks.length, 6); j++) {
            const pv = packageValue([picks[i].value, picks[j].value]); const off = Math.abs(pv - v.value) / Math.max(pv, v.value);
            if (off < 0.15 && (!best || off < best.off)) best = { set: [picks[i], picks[j]], off };
          }
        }
        if (best) ideas.push({ kind: 'contender', a: sa.team, b: sb.team, give: best.set, get: [v], why: `${name(sa.team)} is ${sa.winNowRank}th in win-now strength; ${name(sb.team)} is ${sb.winNowRank}th and ${sb.longTermRank}th long term. Picks for a veteran fits both timelines.`, score: (sb.winNowRank - sa.winNowRank) + v.value / 50 - best.off * 10 });
      }
    }
  }
  // Variety: no asset twice, at most two ideas per pair of teams, and every kind of idea gets a turn.
  const used = new Set<string>(), perPair = new Map<string, number>();
  const ok = (i: Idea) => { const pair = [i.a.rosterId, i.b.rosterId].sort().join('-'); return [...i.give, ...i.get].every((x) => !used.has(x.id)) && (perPair.get(pair) ?? 0) < 2; };
  const take = (i: Idea) => { [...i.give, ...i.get].forEach((x) => used.add(x.id)); const pair = [i.a.rosterId, i.b.rosterId].sort().join('-'); perPair.set(pair, (perPair.get(pair) ?? 0) + 1); };
  const sorted = ideas.sort((x, y) => y.score - x.score);
  const top: Idea[] = [];
  for (const k of ['swap', 'consolidate', 'contender'] as const) for (const i of sorted.filter((x) => x.kind === k).slice(0, 8)) { if (top.filter((t) => t.kind === k).length >= 3) break; if (ok(i)) { take(i); top.push(i); } }
  for (const i of sorted) { if (top.length >= 12) break; if (!top.includes(i) && ok(i)) { take(i); top.push(i); } }
  top.sort((x, y) => y.score - x.score);
  const KINDS = { swap: 'Position swap', consolidate: 'Two for one', contender: 'Picks for a veteran' };
  const list = (xs: Asset[]) => xs.map((x) => `${x.label} (${Math.round(x.value)})`).join(' + ');
  return (
    <>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>{me ? 'Ideas for your team' : 'Ideas across the league (set your team on Home to see just yours)'}: position swaps where each side trades from depth into need, two-for-one consolidation, and picks for veterans between contenders and rebuilders. Values land within 12–15% after the package discount. Starting points, not recommendations.</p>
      {!top.length ? <div className="card empty">No clean one-for-one fits right now. Try the builder.</div> : (
        <div className="grid">
          {top.map((i, k) => (
            <div key={k} className="card pad idea rise" style={{ ['--i' as string]: k }}>
              <span className="tag"> {KINDS[i.kind]}</span>
              <div className="idea-row">
                <span className="who"><TeamBadge people={i.a.people} size="sm" /><span><b>{teamPeopleLabel(i.a.people)}</b> sends {list(i.give)}</span></span>
                <span className="mono">⇄</span>
                <span className="who"><TeamBadge people={i.b.people} size="sm" /><span><b>{teamPeopleLabel(i.b.people)}</b> sends {list(i.get)}</span></span>
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{i.why}</div>
              <Link className="eyebrow" to={calcHref({ tab: 'build', a: i.a.rosterId, b: i.b.rosterId, give: i.give.map((x) => x.id).join(','), get: i.get.map((x) => x.id).join(',') })}>Open in builder ›</Link>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Values({ A }: { A: LabData }) {
  const cur = A.cur!;
  const curve = A.curve;
  const rows = curve ? Array.from({ length: A.rounds }, (_, r) => ({ round: r + 1, early: curve.curve[r * cur.teams.length] ?? 0, mid: curve.curve[r * cur.teams.length + Math.floor(cur.teams.length / 2)] ?? 0, late: curve.curve[(r + 1) * cur.teams.length - 1] ?? 0 })) : [];
  return (
    <>
      <section>
        <div className="sechead"><h2>Pick values</h2><span className="eyebrow">From {curve?.samples ?? 0} GLDL draft picks</span></div>
        <DataTable rows={rows} rowKey={(r) => String(r.round)} cols={[
          { key: 'round', label: 'Round', value: (r) => r.round, render: (r) => <span className="rk">{r.round}</span> },
          { key: 'early', label: 'Early (.01)', num: true, value: (r) => r.early, render: (r) => Math.round(r.early), info: 'Average value today of players GLDL drafted around this pick.' },
          { key: 'mid', label: 'Middle', num: true, value: (r) => r.mid, render: (r) => Math.round(r.mid) },
          { key: 'late', label: 'Late (.10)', num: true, value: (r) => r.late, render: (r) => Math.round(r.late) },
        ]} />
        <p className="muted" style={{ fontSize: 12.5 }}>Each future year beyond the next draft knocks 10% off. A pick’s value can never exceed an earlier pick’s.</p>
      </section>
      <section>
        <div className="sechead"><h2>Every team’s pick capital</h2></div>
        <DataTable rows={cur.teams.map((t) => { const l = (A.assets.get(t.rosterId) ?? []).filter((x) => x.kind === 'pick'); return { t, n: l.length, v: l.reduce((s, x) => s + x.value, 0), firsts: l.filter((x) => x.label.includes('round 1')).length }; })} rowKey={(r) => r.t.key} initial={{ key: 'v', dir: 'desc' }} cols={[
          { key: 't', label: 'Team', value: (r) => r.t.teamName, render: (r) => <span className="who"><TeamBadge people={r.t.people} size="sm" />{teamPeopleLabel(r.t.people)}</span> },
          { key: 'n', label: 'Picks', num: true, value: (r) => r.n, info: 'Picks owned over the next three drafts.' },
          { key: 'firsts', label: 'Firsts', num: true, value: (r) => r.firsts },
          { key: 'v', label: 'Value', num: true, value: (r) => r.v, render: (r) => Math.round(r.v) },
        ]} />
      </section>
    </>
  );
}

function How({ samples }: { samples: number }) {
  return (
    <div className="card pad prose">
      <h3>How values work</h3>
      <p>The trade lab uses the same ratings as the rest of the site: GLDL value model {MODEL.version}, on a 0–10,000 scale. Every player has <b>Win-Now</b> (help this season), <b>Dynasty</b> (next six seasons) and <b>Trade</b> (a neutral price, 60% Dynasty + 40% Win-Now until an outside market feed is connected). The full method, with a diagnostics view for officials, is on <Link to="/players/values">Player values</Link>.</p>
      <ol>
        <li><b>Picks</b> are priced on the same scale, learned from {samples} GLDL draft picks: a pick is worth what players taken within three spots of it are worth now, never more than an earlier pick. Future years lose 10% each; a used pick is worth the player it became.</li>
        <li><b>Packages:</b> two good players aren’t worth one great one. The second asset counts 88%, the third 76%, down to 55%.</li>
        <li><b>In context</b> (in the builder) compares each team’s best legal lineup and best 20 players by Dynasty before and after, so consolidation and roster spots show up next to the raw totals.</li>
      </ol>
      <p className="muted">It can’t see coaching changes, contracts, snap shares or injuries that haven’t been reported. Use it to start a conversation.</p>
    </div>
  );
}


/** Type a player or a pick from any team and drop it into the deal. */
function QuickAdd({ cur, assets, rids, moves, onAdd }: { cur: SeasonData; assets: Map<number, Asset[]>; rids: number[]; moves: Map<string, number>; onAdd: (id: string, owner: number) => void }) {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const hits = t.length < 2 ? [] : [...assets].flatMap(([rid, l]) => l.filter((x) => !moves.has(x.id) && `${x.label} ${x.sub}`.toLowerCase().includes(t)).map((x) => ({ x, rid }))).sort((a, b) => b.x.value - a.x.value).slice(0, 8);
  return (
    <div className="card pad" style={{ margin: '8px 0' }}>
      <input type="search" placeholder="Find any player or pick on any team…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', fontSize: 16 }} aria-label="Find a player or pick" />
      {hits.length > 0 && <div style={{ marginTop: 6 }}>{hits.map(({ x, rid }) => { const tm = cur.teams.find((y) => y.rosterId === rid)!; return (
        <button key={x.id} className="qa-hit" onClick={() => { onAdd(x.id, rid); setQ(''); }}>
          <span>{x.pos && <span className={`pos ${x.pos}`}>{x.pos}</span>} {x.label} <span className="muted small">{teamPeopleLabel(tm.people)}{rids.includes(rid) ? '' : ' · adds this team'}</span></span>
          <span className="mono small">{Math.round(x.value).toLocaleString()}</span>
        </button>); })}</div>}
    </div>
  );
}

/** Save the deal in this browser (the link itself is the deal). */
function SaveScenario({ title }: { title: string }) {
  const link = `${location.hash.replace(/^#/, '')}`;
  const [on, setOn] = useState(() => savedDeals().some((x) => x.link === link));
  return <button className={`chip ${on ? 'on' : ''}`} onClick={() => setOn(toggleSaved({ link, title }))}>{on ? 'Saved ✓' : 'Save scenario'}</button>;
}

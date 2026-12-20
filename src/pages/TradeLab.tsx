import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { MODEL } from '../lib/valuation';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { playerName, type MovesData } from '../lib/allData';
import { standings, teamPeopleLabel, type SeasonData, type Team } from '../lib/model';
import { pickValue, type PVal, type VPos } from '../lib/values';
import { parsePick } from '../lib/moves';
import { teamStrength, ValueNote, type Strength } from './Rosters';
import { useMyPerson } from '../lib/gameday';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus } from '../components/ui';
import type { TradedPick } from '../lib/draftCenter';
import type { SPlayer } from '../lib/sleeper';

interface Asset { id: string; label: string; sub: string; value: number; kind: 'player' | 'pick'; pos?: string }

/** A package is worth a little less than the sum of its parts: roster spots are limited and stars win weeks. */
export function packageValue(vals: number[]) {
  return [...vals].sort((a, b) => b - a).reduce((s, v, i) => s + v * Math.max(0.55, 1 - i * 0.12), 0);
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
      const label = `${s} round ${round}${ownerRid !== t.rosterId ? ` (${cur.teams.find((x) => x.rosterId === t.rosterId)?.teamName ?? 'via'})` : ''}`;
      m.get(ownerRid)?.push({ id: `pick:${s}:${round}:${t.rosterId}`, label, sub: slot ? `projected slot ${round}.${String(slot).padStart(2, '0')}` : 'slot unknown: averaged over every slot in the round', value, kind: 'pick' });
    }
    for (const l of m.values()) l.sort((a, b) => b.value - a.value);
    return m;
  }, [cur, vals, players.data, curve, traded.data, rounds]);
  return { ...V, assets, traded };
}

export default function TradeLab() {
  const A = useAssets();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'build';
  // functional update so several set() calls in one click all apply (each used to overwrite the last)
  const set = (k: string, v: string | null) => setSp((prev) => { if (k === '__all') return new URLSearchParams(v ?? ''); const n = new URLSearchParams(prev); if (v == null || v === '') n.delete(k); else n.set(k, v); return n; }, { replace: true });
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/players">Players</Link> / Trade lab</div><h1>Trade lab</h1></div><DataStatus states={[...A.states, A.traded]} /></div>
      <div className="notice info">Estimates to start a conversation, not verdicts. Trades still happen in Sleeper, and the model can’t see injuries that haven’t shown up in stats yet, team needs beyond position counts, or anyone’s gut.</div>
      <div className="chips" role="tablist">{[['build', 'Build a trade'], ['ideas', 'Suggestions'], ['values', 'Values & picks'], ['market', 'Past trades'], ['how', 'How it works']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => set('tab', k)}>{l}</button>)}</div>
      <div style={{ height: 10 }} />
      {!A.cur || !A.players.data || (A.loading && !A.vals) ? <Skeleton rows={8} /> : !A.vals ? <div className="card empty">The trade lab needs Sleeper’s season stats, which didn’t load.</div>
        : tab === 'build' ? <Builder A={A} sp={sp} set={set} />
        : tab === 'ideas' ? <Ideas A={A} />
        : tab === 'values' ? <Values A={A} />
        : tab === 'market' ? <Market seasons={A.all.data?.seasons ?? [A.cur]} cur={A.cur} moves={A.moves.data} vals={A.vals} players={A.players.data} curve={A.curve?.curve} />
        : <How samples={A.curve?.samples ?? 0} />}
    </>
  );
}

type LabData = ReturnType<typeof useAssets>;

function Builder({ A, sp, set }: { A: LabData; sp: URLSearchParams; set: (k: string, v: string | null) => void }) {
  const cur = A.cur!;
  const [me] = useMyPerson();
  const mine = cur.teams.find((t) => me && t.people.includes(me as never));
  const ra = Number(sp.get('a') ?? mine?.rosterId ?? cur.teams[0].rosterId);
  const rb = Number(sp.get('b') ?? cur.teams.find((t) => t.rosterId !== ra)!.rosterId);
  const giveRaw = (sp.get('give') ?? '').split(',').filter(Boolean);
  const getRaw = (sp.get('get') ?? '').split(',').filter(Boolean);
  const toggle = (k: 'give' | 'get', id: string) => { const s = new Set(k === 'give' ? give : get); if (s.has(id)) s.delete(id); else s.add(id); set(k, [...s].join(',')); };
  const ta = cur.teams.find((t) => t.rosterId === ra)!, tb = cur.teams.find((t) => t.rosterId === rb)!;
  const la = A.assets.get(ra) ?? [], lb = A.assets.get(rb) ?? [];
  // Ownership check: only assets the team actually owns count. Anything else in the link is dropped and listed.
  const give = new Set(giveRaw.filter((id) => la.some((x) => x.id === id)));
  const get = new Set(getRaw.filter((id) => lb.some((x) => x.id === id)));
  const dropped = [...giveRaw.filter((id) => !give.has(id)), ...getRaw.filter((id) => !get.has(id))];
  const lens = (sp.get('lens') ?? 'trade') as 'trade' | 'win' | 'dyn';
  // the same assets seen through a different rating: Win-Now gives picks nothing (they can't play this season)
  const lv = (x: Asset) => (lens === 'trade' ? x.value : x.kind === 'pick' ? (lens === 'win' ? 0 : x.value) : (A.vals!.get(x.id.slice(7))?.[lens] ?? 0));
  const sa = la.filter((x) => give.has(x.id)), sb = lb.filter((x) => get.has(x.id));
  const va = packageValue(sa.map(lv)), vb = packageValue(sb.map(lv));
  const [copied, setCopied] = useState(false);
  const swap = () => { const n = new URLSearchParams(sp); n.set('a', String(rb)); n.set('b', String(ra)); n.set('give', [...get].join(',')); n.set('get', [...give].join(',')); ['give', 'get'].forEach((k) => { if (!n.get(k)) n.delete(k); }); set('__all', n.toString()); };
  const copy = async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { prompt('Copy this link', location.href); } };
  const diff = vb - va, big = Math.max(va, vb, 1);
  const fair = Math.abs(diff) / big <= 0.1;
  // balancing ideas: the side getting more adds something near the gap
  const gapSide = diff > 0 ? 'a' : 'b';
  const pool = (gapSide === 'a' ? la.filter((x) => !give.has(x.id)) : lb.filter((x) => !get.has(x.id))).filter((x) => lv(x) > 0);
  const gap = Math.abs(diff);
  const balancers = pool.map((x) => ({ x, off: Math.abs(lv(x) * 0.88 - gap) })).sort((p, q) => p.off - q.off).slice(0, 4).map((p) => p.x);
  return (
    <>
      <div className="trade-meter card pad sticky-meter">
        <div className="tm-side"><TeamBadge people={ta.people} size="sm" /> <b>{teamPeopleLabel(ta.people)}</b> gets <span className="mono">{Math.round(vb)}</span></div>
        <div className="tm-bar"><i style={{ width: `${(vb / (va + vb || 1)) * 100}%` }} /><span className="tm-mid" /></div>
        <div className="tm-side r"><b>{teamPeopleLabel(tb.people)}</b> gets <span className="mono">{Math.round(va)}</span> <TeamBadge people={tb.people} size="sm" /></div>
        <div className="tm-verdict">{!sa.length && !sb.length ? 'Pick assets from both sides.' : fair ? 'Within 10%: even by the model.' : <>{diff > 0 ? teamPeopleLabel(ta.people) : teamPeopleLabel(tb.people)} comes out about <b>{Math.round(gap)}</b> ahead ({Math.round(gap / big * 100)}%).</>}</div>
        {!fair && (sa.length > 0 || sb.length > 0) && balancers.length > 0 && <div className="muted" style={{ fontSize: 13 }}>To even it, {gapSide === 'a' ? teamPeopleLabel(ta.people) : teamPeopleLabel(tb.people)} could add: {balancers.map((x, i) => <span key={x.id}>{i > 0 && ', '}<button className="linkbtn" onClick={() => toggle(gapSide === 'a' ? 'give' : 'get', x.id)}>{x.label} ({Math.round(lv(x))})</button></span>)}</div>}
      </div>
      <div className="chips tb-tools" style={{ alignItems: 'center', margin: '8px 0' }}>
        <span className="eyebrow">Judge by</span>
        {([['trade', 'Trade'], ['win', 'Win-Now'], ['dyn', 'Dynasty']] as const).map(([k, l]) => <button key={k} className={`chip ${lens === k ? 'on' : ''}`} onClick={() => set('lens', k === 'trade' ? null : k)}>{l}</button>)}
        <span style={{ flex: 1 }} />
        <button className="chip" onClick={swap}>⇄ Swap sides</button>
        <button className="chip" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
        {(give.size > 0 || get.size > 0) && <button className="chip" onClick={() => { set('give', null); set('get', null); }}>Start over</button>}
      </div>
      {lens !== 'trade' && <p className="muted small" style={{ margin: '0 0 8px' }}>{lens === 'win' ? 'Win-Now: help this season only. Picks count as zero here.' : 'Dynasty: value over the next six seasons. Picks keep their Trade value.'} Asset lists below still show Trade values.</p>}
      {dropped.length > 0 && <div className="notice" style={{ margin: '8px 0' }}>{dropped.length} asset{dropped.length > 1 ? 's' : ''} from the link {dropped.length > 1 ? 'aren’t' : 'isn’t'} on that team’s roster anymore and {dropped.length > 1 ? 'were' : 'was'} left out.</div>}
      <div className="grid g2e">
        <TradeSide cur={cur} t={ta} list={la} chosen={give} other={rb} onTeam={(rid) => { set('a', String(rid)); set('give', null); }} onToggle={(id) => toggle('give', id)} onClear={() => set('give', null)} />
        <TradeSide cur={cur} t={tb} list={lb} chosen={get} other={ra} onTeam={(rid) => { set('b', String(rid)); set('get', null); }} onToggle={(id) => toggle('get', id)} onClear={() => set('get', null)} />
      </div>
      <ImpactTable cur={cur} vals={A.vals!} ra={ra} rb={rb} give={give} get={get} />
      <ValueNote />
    </>
  );
}

/** How the trade moves each team's position ranks. */
function ImpactTable({ cur, vals, ra, rb, give, get }: { cur: SeasonData; vals: Map<string, PVal>; ra: number; rb: number; give: Set<string>; get: Set<string> }) {
  const players = (s: Set<string>) => [...s].filter((x) => x.startsWith('player:')).map((x) => x.slice(7));
  const pg = players(give), pr = players(get);
  if (!pg.length && !pr.length) return null;
  const before = teamStrength(cur, vals);
  const after = teamStrength({ ...cur, rosters: cur.rosters.map((r) => r.roster_id === ra ? { ...r, players: [...(r.players ?? []).filter((p) => !pg.includes(p)), ...pr] } : r.roster_id === rb ? { ...r, players: [...(r.players ?? []).filter((p) => !pr.includes(p)), ...pg] } : r) }, vals);
  const row = (rid: number) => { const b = before.find((x) => x.team.rosterId === rid)!, a = after.find((x) => x.team.rosterId === rid)!; return { b, a }; };
  const fmt = (b: Strength, a: Strength, p: VPos) => { const d = b.rank[p] - a.rank[p]; return <span>{a.rank[p]}{d ? <span className={d > 0 ? 'up' : 'down'}> {d > 0 ? '▲' : '▼'}{Math.abs(d)}</span> : null}</span>; };
  return (
    <section>
      <TradeContext cur={cur} vals={vals} ra={ra} rb={rb} pg={pg} pr={pr} before={before} after={after} />
      <div className="sechead"><h3>Position ranks after the trade</h3></div>
      <div className="tbl-wrap card"><table className="tbl">
        <thead><tr><th>Team</th>{(['QB', 'RB', 'WR', 'TE'] as VPos[]).map((p) => <th key={p} className="num">{p}</th>)}<th className="num">Starters</th></tr></thead>
        <tbody>{[ra, rb].map((rid) => { const { a, b } = row(rid); return <tr key={rid}><td className="mgr">{teamPeopleLabel(a.team.people)}</td>{(['QB', 'RB', 'WR', 'TE'] as VPos[]).map((p) => <td key={p} className="num">{fmt(b, a, p)}</td>)}<td className="num">{Math.round(b.starters)} → <b>{Math.round(a.starters)}</b></td></tr>; })}</tbody>
      </table></div>
    </section>
  );
}

/**
 * Raw totals hide roster context. This compares each team's best legal lineup (Win-Now) and its best 20 players
 * by Dynasty (the keeper limit) before and after, so a pile of depth can't buy a star on paper alone.
 */
function TradeContext({ cur, vals, ra, rb, pg, pr, before, after }: { cur: SeasonData; vals: Map<string, PVal>; ra: number; rb: number; pg: string[]; pr: string[]; before: Strength[]; after: Strength[] }) {
  const keep20 = (ids: string[]) => ids.map((id) => vals.get(id)?.dyn ?? 0).sort((a, b) => b - a).slice(0, 20).reduce((a, c) => a + c, 0);
  const roster = (rid: number, out: string[], inn: string[]) => { const r = cur.rosters.find((x) => x.roster_id === rid); const ids = [...new Set([...(r?.players ?? []), ...(r?.reserve ?? [])])]; return { b: ids, a: [...ids.filter((x) => !out.includes(x)), ...inn] }; };
  const rows = [{ rid: ra, out: pg, inn: pr }, { rid: rb, out: pr, inn: pg }].map(({ rid, out, inn }) => {
    const t = cur.teams.find((x) => x.rosterId === rid)!; const R = roster(rid, out, inn);
    const sb = before.find((x) => x.team.rosterId === rid)!, sa = after.find((x) => x.team.rosterId === rid)!;
    return { t, raw: inn.reduce((s2, id) => s2 + (vals.get(id)?.trade ?? 0), 0) - out.reduce((s2, id) => s2 + (vals.get(id)?.trade ?? 0), 0), win: sa.winNow - sb.winNow, keep: keep20(R.a) - keep20(R.b), spots: inn.length - out.length };
  });
  const f = (n: number) => `${n >= 0 ? '+' : '−'}${Math.round(Math.abs(n)).toLocaleString()}`;
  const score = (r: typeof rows[number]) => r.win + r.keep;
  const [x, y] = rows; const gap = score(x) - score(y);
  return (
    <section>
      <div className="sechead"><h3>In context</h3><span className="eyebrow">Raw totals vs what each roster actually gains</span></div>
      <div className="tbl-wrap card"><table className="tbl">
        <thead><tr><th>Team</th><th className="num">Raw Trade value</th><th className="num">Best lineup (Win-Now)</th><th className="num">Best 20 (Dynasty)</th><th className="num">Roster spots</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.t.rosterId}><td className="mgr">{teamPeopleLabel(r.t.people)}</td><td className="num">{f(r.raw)}</td><td className={`num ${r.win > 0 ? 'up' : r.win < 0 ? 'down' : ''}`}>{f(r.win)}</td><td className={`num ${r.keep > 0 ? 'up' : r.keep < 0 ? 'down' : ''}`}>{f(r.keep)}</td><td className="num">{r.spots > 0 ? `+${r.spots} (needs room)` : r.spots < 0 ? `${r.spots} (frees space)` : '0'}</td></tr>)}</tbody>
      </table></div>
      <p className="small" style={{ margin: '6px 0 0' }}>{Math.abs(gap) < 400 ? 'In roster context the deal is close to even.' : <><b>{teamPeopleLabel((gap > 0 ? x : y).t.people)}</b> gains more once lineups and the 20-keeper limit are counted ({f(Math.abs(gap))}).</>} <span className="muted">Best lineup: the legal lineup the Win-Now ratings would start. Best 20: the top 20 players by Dynasty, the most any team can keep. Players beyond either add nothing here, which is how consolidation shows up. Raw totals stay visible above.</span></p>
    </section>
  );
}

const POS_FILTERS = ['All', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'Picks'] as const;

/** One side of the builder: pick the team, find assets fast, see what's being sent. Kept outside the builder so typing in search never loses focus. */
function TradeSide({ cur, t, list, chosen, other, onTeam, onToggle, onClear }: { cur: SeasonData; t: Team; list: Asset[]; chosen: Set<string>; other: number; onTeam: (rid: number) => void; onToggle: (id: string) => void; onClear: () => void }) {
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
        {cur.teams.filter((x) => x.rosterId !== other).map((x) => (
          <button key={x.rosterId} role="radio" aria-checked={x.rosterId === t.rosterId} className={`tside-team ${x.rosterId === t.rosterId ? 'on' : ''}`} onClick={() => onTeam(x.rosterId)} title={x.teamName}>
            <TeamBadge people={x.people} size="sm" /><span>{teamPeopleLabel(x.people)}</span>
          </button>
        ))}
      </div>
      <div className="tside-sending">
        <div className="eyebrow">{teamPeopleLabel(t.people)} sends {sel.length ? `· ${sel.length} asset${sel.length > 1 ? 's' : ''} · ${Math.round(total)}` : ''}</div>
        {sel.length ? <div className="chips">{sel.map((x) => <button key={x.id} className="chip on" onClick={() => onToggle(x.id)} aria-label={`Remove ${x.label}`}>{x.label} <span className="mono">{Math.round(x.value)}</span> ×</button>)}<button className="chip" onClick={onClear}>Clear</button></div>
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
              <span className="tag">{KINDS[i.kind]}</span>
              <div className="idea-row">
                <span className="who"><TeamBadge people={i.a.people} size="sm" /><span><b>{teamPeopleLabel(i.a.people)}</b> sends {list(i.give)}</span></span>
                <span className="mono">⇄</span>
                <span className="who"><TeamBadge people={i.b.people} size="sm" /><span><b>{teamPeopleLabel(i.b.people)}</b> sends {list(i.get)}</span></span>
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{i.why}</div>
              <Link className="eyebrow" to={`/trade-lab?tab=build&a=${i.a.rosterId}&b=${i.b.rosterId}&give=${encodeURIComponent(i.give.map((x) => x.id).join(','))}&get=${encodeURIComponent(i.get.map((x) => x.id).join(','))}`}>Open in builder ›</Link>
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

function Market({ seasons, cur, moves, vals, players, curve }: { seasons: SeasonData[]; cur: SeasonData; moves?: MovesData; vals: Map<string, PVal>; players: Record<string, SPlayer>; curve?: number[] }) {
  if (!moves) return <Skeleton rows={6} />;
  const drafted = new Map(moves.events.filter((e) => e.kind === 'draft' && e.draft).map((e) => [e.draft!.pick, e.legs[0].asset.slice(7)]));
  const valueOf = (asset: string) => {
    if (asset.startsWith('player:')) return vals.get(asset.slice(7))?.value ?? 0;
    const used = drafted.get(asset); if (used) return vals.get(used)?.value ?? 0;
    const p = parsePick(asset); return curve ? pickValue(curve, p.season, p.round, null, cur.season, cur.teams.length) : 0;
  };
  const label = (asset: string) => { if (asset.startsWith('player:')) return playerName(players, asset.slice(7)); const p = parsePick(asset); const u = drafted.get(asset); return `${p.season} R${p.round}${u ? ` (${playerName(players, u)})` : ''}`; };
  const trades = moves.events.filter((e) => e.kind === 'trade').reverse();
  return (
    <>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>Every GLDL trade, with what each side received valued at today’s numbers. Picks that were used show the player taken. It describes how things look now, not who won at the time.</p>
      <div className="grid">
        {trades.map((e) => {
          const sides = [...new Set(e.legs.map((l) => l.to).filter((x): x is number => x != null))];
          return (
            <Link key={e.id} to={`/explore/trade/${e.id}`} className="card pad mkt" style={{ color: 'inherit', textDecoration: 'none' }}>
              <div className="eyebrow">{e.season} · Week {e.leg}</div>
              <div className="mkt-sides">{sides.map((rid) => { const got = e.legs.filter((l) => l.to === rid && l.from != null); const v = packageValue(got.map((l) => valueOf(l.asset))); return (
                <div key={rid}><b>{(() => { const t = seasons.find((x) => x.season === e.season)?.teams.find((x) => x.rosterId === rid); return t ? teamPeopleLabel(t.people) : `Roster ${rid}`; })()}</b> got <span className="mono">{Math.round(v)}</span><div className="muted" style={{ fontSize: 12.5 }}>{got.map((l) => label(l.asset)).join(', ')}</div></div>); })}</div>
            </Link>
          );
        })}
      </div>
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

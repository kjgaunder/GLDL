import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { playerName, type MovesData } from '../lib/allData';
import { standings, teamPeopleLabel, type SeasonData, type Team } from '../lib/model';
import { pickValue, VPOS, type PVal, type VPos } from '../lib/values';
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

function useAssets() {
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
      m.get(ownerRid)?.push({ id: `pick:${s}:${round}:${t.rosterId}`, label, sub: slot ? `projected slot ${round}.${String(slot).padStart(2, '0')}` : 'slot unknown, mid-round value', value, kind: 'pick' });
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
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(sp); if (v == null || v === '') n.delete(k); else n.set(k, v); setSp(n, { replace: true }); };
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
  const give = new Set((sp.get('give') ?? '').split(',').filter(Boolean));
  const get = new Set((sp.get('get') ?? '').split(',').filter(Boolean));
  const toggle = (k: 'give' | 'get', id: string) => { const s = new Set(k === 'give' ? give : get); if (s.has(id)) s.delete(id); else s.add(id); set(k, [...s].join(',')); };
  const ta = cur.teams.find((t) => t.rosterId === ra)!, tb = cur.teams.find((t) => t.rosterId === rb)!;
  const la = A.assets.get(ra) ?? [], lb = A.assets.get(rb) ?? [];
  const sa = la.filter((x) => give.has(x.id)), sb = lb.filter((x) => get.has(x.id));
  const va = packageValue(sa.map((x) => x.value)), vb = packageValue(sb.map((x) => x.value));
  const diff = vb - va, big = Math.max(va, vb, 1);
  const fair = Math.abs(diff) / big <= 0.1;
  // balancing ideas: the side getting more adds something near the gap
  const gapSide = diff > 0 ? 'a' : 'b';
  const pool = (gapSide === 'a' ? la.filter((x) => !give.has(x.id)) : lb.filter((x) => !get.has(x.id))).filter((x) => x.value > 0);
  const gap = Math.abs(diff);
  const balancers = pool.map((x) => ({ x, off: Math.abs(x.value * 0.88 - gap) })).sort((p, q) => p.off - q.off).slice(0, 4).map((p) => p.x);
  const Side = ({ t, list, chosen, k, other }: { t: Team; list: Asset[]; chosen: Set<string>; k: 'give' | 'get'; other: number }) => (
    <div className="card pad">
      <div className="sechead" style={{ margin: '0 0 6px' }}>
        <select aria-label={k === 'give' ? 'First team' : 'Second team'} value={t.rosterId} onChange={(e) => { set(k === 'give' ? 'a' : 'b', e.target.value); set(k, null); }}>{cur.teams.filter((x) => x.rosterId !== other).map((x) => <option key={x.rosterId} value={x.rosterId}>{x.teamName} ({teamPeopleLabel(x.people)})</option>)}</select>
      </div>
      <div className="eyebrow">{k === 'give' ? `${teamPeopleLabel(t.people)} sends` : `${teamPeopleLabel(t.people)} sends`}</div>
      <div className="assetlist">
        {list.map((x) => (
          <label key={x.id} className={`asset ${chosen.has(x.id) ? 'on' : ''}`}>
            <input type="checkbox" checked={chosen.has(x.id)} onChange={() => toggle(k, x.id)} />
            <span style={{ flex: 1, minWidth: 0 }}>{x.kind === 'player' && <span className={`pos ${x.pos}`}>{x.pos}</span>} {x.label}<span className="muted" style={{ display: 'block', fontSize: 11 }}>{x.sub}</span></span>
            <span className="mono">{Math.round(x.value)}</span>
          </label>
        ))}
      </div>
    </div>
  );
  return (
    <>
      <div className="trade-meter card pad">
        <div className="tm-side"><TeamBadge people={ta.people} size="sm" /> <b>{teamPeopleLabel(ta.people)}</b> gets <span className="mono">{Math.round(vb)}</span></div>
        <div className="tm-bar"><i style={{ width: `${(vb / (va + vb || 1)) * 100}%` }} /><span className="tm-mid" /></div>
        <div className="tm-side r"><b>{teamPeopleLabel(tb.people)}</b> gets <span className="mono">{Math.round(va)}</span> <TeamBadge people={tb.people} size="sm" /></div>
        <div className="tm-verdict">{!sa.length && !sb.length ? 'Pick assets from both sides.' : fair ? 'Within 10%: even by the model.' : <>{diff > 0 ? teamPeopleLabel(ta.people) : teamPeopleLabel(tb.people)} comes out about <b>{Math.round(gap)}</b> ahead ({Math.round(gap / big * 100)}%).</>}</div>
        {!fair && (sa.length > 0 || sb.length > 0) && balancers.length > 0 && <div className="muted" style={{ fontSize: 13 }}>To even it, {gapSide === 'a' ? teamPeopleLabel(ta.people) : teamPeopleLabel(tb.people)} could add: {balancers.map((x, i) => <span key={x.id}>{i > 0 && ', '}<button className="linkbtn" onClick={() => toggle(gapSide === 'a' ? 'give' : 'get', x.id)}>{x.label} ({Math.round(x.value)})</button></span>)}</div>}
      </div>
      <div className="grid g2e">
        <Side t={ta} list={la} chosen={give} k="give" other={rb} />
        <Side t={tb} list={lb} chosen={get} k="get" other={ra} />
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
      <div className="sechead"><h3>Position ranks after the trade</h3></div>
      <div className="tbl-wrap card"><table className="tbl">
        <thead><tr><th>Team</th>{(['QB', 'RB', 'WR', 'TE'] as VPos[]).map((p) => <th key={p} className="num">{p}</th>)}<th className="num">Starters</th></tr></thead>
        <tbody>{[ra, rb].map((rid) => { const { a, b } = row(rid); return <tr key={rid}><td className="mgr">{teamPeopleLabel(a.team.people)}</td>{(['QB', 'RB', 'WR', 'TE'] as VPos[]).map((p) => <td key={p} className="num">{fmt(b, a, p)}</td>)}<td className="num">{Math.round(b.starters)} → <b>{Math.round(a.starters)}</b></td></tr>; })}</tbody>
      </table></div>
    </section>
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
      const getList = theirs.filter((x) => x.pos === P && x.value > 15);
      const giveList = mine.filter((x) => x.pos === Q && x.value > 15);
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
      const vets = theirs.filter((x) => x.kind === 'player' && x.value > 20 && (vals.get(x.id.replace('player:', ''))?.age ?? 0) >= 27).sort((x, y) => y.value - x.value).slice(0, 2);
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
      <ol>
        <li><b>Production.</b> Points per game in GLDL’s own scoring settings from Sleeper’s stat lines. This season counts more as games pile up; last season fills in.</li>
        <li><b>Replacement level.</b> GLDL starts about {VPOS.join(', ')} in proportion to its lineup slots (including four flex spots and a superflex). The replacement player at each position is the next one past that many starters. Value counts only what a player scores above that line.</li>
        <li><b>Three-season horizon.</b> Value looks at this season and the next two, weighted 1, 0.8 and 0.64, at the age the player will be each year. Running backs fade earliest, quarterbacks last. A 23-year-old receiver holds value; a 30-year-old back loses most of it.</li>
        <li><b>Win-now value.</b> The same points above replacement with no age adjustment. Team strength shows both.</li>
        <li><b>Unproven players.</b> Rookies and anyone under four games are placed by Sleeper’s player rank against established players, minus 15%.</li>
        <li><b>Picks.</b> Learned from {samples} GLDL draft picks: a pick is worth what players taken within three spots of it are worth now, smoothed so a later pick is never worth more than an earlier one. All seven rounds are covered. A future pick with no known slot is valued at the middle of its round. Future years lose 10% each. A used pick is worth the player it became.</li>
        <li><b>Packages.</b> Two good players aren’t worth one great one. The second asset in a package counts 88%, the third 76%, and so on, down to 55%.</li>
        <li><b>Past trades.</b> The Past trades tab values every GLDL deal with today’s numbers so you can see what the league has paid for picks and players.</li>
      </ol>
      <p className="muted">It can’t see coaching changes, contract situations, injuries that haven’t hit the stat sheet, or what a team needs to win this year versus later. Use it to start a conversation.</p>
    </div>
  );
}

import { fallers, monthlyMoves, risers, type Move } from '../lib/valueMoves';
import { useValueHistory } from '../lib/gmData';
import { usePref } from '../lib/hooks';
import { posMatch } from '../lib/posFilter';
import { PlayerCell, usePageTab } from '../components/nav';
import { MineTag, useMarks } from '../components/PlayersForYou';
import { liveParams } from '../lib/query';
import { useAssets } from './TradeLab';
import { int, plural, num } from '../lib/format';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { playerName } from '../lib/allData';
import { shortTeam, teamPeopleLabel, type Team } from '../lib/model';
import { useAllRatings } from './PlayerDynasty';
import { useMyPerson } from '../lib/gameday';
import { DataTable, Skeleton, Fold } from '../components/kit';
import { DataStatus } from '../components/ui';
import { VPOS, type PVal } from '../lib/values';
import { MODEL, TIER_LABELS } from '../lib/valuation';
import { useSnapshotSaver, useValueChanges } from '../lib/snapshots';
import { useAuth } from '../lib/auth';
import { ProspectStrip } from './Rookies';

const PAGE = 25;
const ql0 = (q: string) => q.trim().length > 0;
type Rating = 'trade' | 'dyn' | 'win';
const RLABEL: Record<Rating, string> = { trade: 'Value', dyn: 'Long term', win: 'This season' };
const fmt = (n: number) => Math.round(n).toLocaleString();
const tierClass = (t: string) => `tier t-${t.split(/[ /]/)[0].toLowerCase()}`;
export const TierBadge = ({ t }: { t: string }) => <span className={tierClass(t)} title="Value tier from the selected rating">{t}</span>;

/** Every player on the shared 0–10,000 scale: Trade by default, Win-Now and Dynasty one tap away. */
export default function ValuesPage() {
  const mark = useMarks();
  const { cur, players, vals, states, loading, statsMissing, market, marketLoading } = useValues();
  const { official } = useAuth();
  const [sp, setSp] = useSearchParams();
  const pos = sp.get('pos') ?? 'ALL', who = sp.get('who') ?? 'all', rookies = sp.get('rookies') === '1', hurt = sp.get('hurt') === '1';
  const rating = (sp.get('r') ?? 'trade') as Rating, tier = sp.get('tier') ?? 'all', owner = sp.get('owner') ?? 'all';
  const amin = Number(sp.get('amin') ?? 0), amax = Number(sp.get('amax') ?? 99);
  const page = Math.max(1, Number(sp.get('page') ?? 1));
  const [q, setQ] = useState('');
  const [cmp, setCmp] = useState<string[]>([]), [part, bar] = usePageTab([{ key: 'list', label: 'Every player' }, { key: 'teams', label: 'By team' }, { key: 'top', label: 'Top 25' }]);
  const set = (k: string, v: string, def: string) => setSp((prev) => { const n = liveParams(prev); if (v === def) n.delete(k); else n.set(k, v); if (k !== 'page') n.delete('page'); return n; }, { replace: true });
  const ownerOf = useMemo(() => { const m = new Map<string, number>(); for (const r of cur?.rosters ?? []) for (const id of new Set([...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])])) m.set(id, r.roster_id); return m; }, [cur]);
  const rostered = useMemo(() => new Set(ownerOf.keys()), [ownerOf]);
  useSnapshotSaver(marketLoading ? undefined : vals, rostered);
  const changes = useValueChanges(30);
  const delta = useMemo(() => new Map((changes.data ?? []).map((c) => [c.pid, c.trade_now - c.trade_then])), [changes.data]);
  const rows = useMemo(() => {
    if (!vals || !players.data) return [] as PVal[];
    const ql = q.trim().toLowerCase();
    return [...vals.values()].filter((v) => (v.trade > 0 || ownerOf.has(v.pid)) && (pos === 'ALL' ? v.pos !== 'K' && v.pos !== 'DEF' : posMatch(pos, v.pos)) && (!rookies || v.rookie) && (!hurt || !!v.diag.status)
      && (who === 'all' || (who === 'rostered' ? ownerOf.has(v.pid) : !ownerOf.has(v.pid))) && (owner === 'all' || ownerOf.get(v.pid) === Number(owner))
      && (tier === 'all' || v.tier === tier) && ((v.age ?? 0) >= amin && (v.age ?? 0) <= amax || v.age == null)
      && (!ql || playerName(players.data, v.pid).toLowerCase().includes(ql)))
      .sort((a, b) => b[rating] - a[rating]);
  }, [vals, players.data, ownerOf, pos, who, rookies, hurt, owner, tier, amin, amax, rating, q]);
  const filters = [pos !== 'ALL', who !== 'all', owner !== 'all', tier !== 'all', amin > 0 || amax < 99, rookies, hurt].filter(Boolean).length;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), pg = Math.min(page, pages);
  const shown = rows.slice((pg - 1) * PAGE, pg * PAGE).map((v, i) => ({ v, rank: (pg - 1) * PAGE + i + 1 }));
  const team = (rid?: number) => cur?.teams.find((t) => t.rosterId === rid);
  const nm = (pid: string) => playerName(players.data, pid);
  const toggleCmp = (pid: string) => setCmp((c) => (c.includes(pid) ? c.filter((x) => x !== pid) : c.length >= 4 ? c : [...c, pid]));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Values · model {MODEL.version}</div><h1>Player values</h1></div><DataStatus states={states} /></div>
      {bar}
      {part === 'list' && <><div className="vf">
        <input type="search" placeholder="Search any player" aria-label="Search players" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="seg" role="tablist" aria-label="Rating">{(['trade', 'win', 'dyn'] as Rating[]).map((r) => <button key={r} type="button" role="tab" aria-selected={rating === r} className={rating === r ? 'on' : ''} onClick={() => set('r', r, 'trade')}>{RLABEL[r]}</button>)}</span>
      </div>
      <details className="emb-how vf-more" open={filters > 0 || undefined}><summary>Filters{filters ? `, ${filters} on` : ''}</summary><div className="chips">
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value, 'ALL')}>{['ALL', 'FLEX', ...VPOS].map((p) => <option key={p} value={p}>{p === 'ALL' ? 'QB, RB, WR, TE' : p === 'FLEX' ? 'FLEX (RB, WR, TE)' : p === 'K' ? 'K (own scale)' : p === 'DEF' ? 'DEF (own scale)' : p}</option>)}</select>
        <select aria-label="Whose players" value={who} onChange={(e) => set('who', e.target.value, 'all')}><option value="all">Everyone</option><option value="rostered">On GLDL rosters</option><option value="fa">Free agents</option></select>
        <select aria-label="GLDL team" value={owner} onChange={(e) => set('owner', e.target.value, 'all')}><option value="all">Any GLDL team</option>{cur?.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        <select aria-label="Tier" value={tier} onChange={(e) => set('tier', e.target.value, 'all')}><option value="all">Any tier</option>{TIER_LABELS.map((t) => <option key={t}>{t}</option>)}</select>
        <select aria-label="Age" value={`${amin}-${amax}`} onChange={(e) => { const [a, b] = e.target.value.split('-'); const n = liveParams(sp); if (a === '0') n.delete('amin'); else n.set('amin', a); if (b === '99') n.delete('amax'); else n.set('amax', b); n.delete('page'); setSp(n, { replace: true }); }}>
          <option value="0-99">Any age</option><option value="0-24">24 and under</option><option value="25-28">25–28</option><option value="29-99">29 and over</option>
        </select>
        <label className="chip" style={{ gap: 6 }}><input type="checkbox" checked={rookies} onChange={(e) => set('rookies', e.target.checked ? '1' : '0', '0')} /> Rookies</label>
        <label className="chip" style={{ gap: 6 }}><input type="checkbox" checked={hurt} onChange={(e) => set('hurt', e.target.checked ? '1' : '0', '0')} /> Injured</label>
      </div></details></>}
      {part === 'list' && cmp.length > 0 && vals && <ComparePlayers pids={cmp} vals={vals} nm={nm} onRemove={toggleCmp} />}
      {loading && !vals ? <Skeleton rows={10} /> : !vals ? <div className="card empty">{statsMissing ? 'Values need Sleeper’s season stats, which didn’t load. Try refreshing.' : 'Loading…'}</div> : (
        <>
          {part === 'list' && <><div className="status" style={{ margin: '8px 0' }}>{plural(rows.length, 'player')}, by {RLABEL[rating].toLowerCase()}. <MarketNote market={market} loading={marketLoading} /></div>
          <DataTable rows={shown} rowKey={(x) => x.v.pid} cols={[
            { key: 'rk', label: '#', value: (x) => x.rank, render: (x) => <span className="rk">{x.rank}</span> },
            { key: 'name', label: 'Player', value: (x) => nm(x.v.pid), render: (x) => { const t = team(ownerOf.get(x.v.pid)); return <PlayerCell pid={x.v.pid} name={nm(x.v.pid)} pos={x.v.pos} line={[x.v.team ?? 'no NFL team', t ? shortTeam(t.people) : 'free agent', x.v.rookie ? 'rookie' : ''].filter(Boolean).join(', ')} hurt={x.v.diag.status} tag={<MineTag m={mark(x.v.pid)} />} />; } },
            { key: 'tier', label: 'Tier', value: (x) => x.v.tier, render: (x) => <TierBadge t={x.v.tier} />, hideMobile: true },
            { key: 'age', label: 'Age', num: true, value: (x) => x.v.age ?? null, render: (x) => x.v.age ?? '—', hideMobile: true },
            { key: 'ppg', label: 'PPG', num: true, value: (x) => x.v.ppg, render: (x) => (x.v.games ? num(x.v.ppg) : '—'), hideMobile: true, info: 'Production estimate in GLDL points per game: this season and the two before, weighted, plus recent GLDL weeks.' },
            { key: 'win', label: 'This season', num: true, value: (x) => x.v.win, render: (x) => <span className={rating === 'win' ? 'b' : ''}>{fmt(x.v.win)}</span>, hideMobile: rating !== 'win', info: 'Help to a contender this season (0–10,000).' },
            { key: 'dyn', label: 'Long term', num: true, value: (x) => x.v.dyn, render: (x) => <span className={rating === 'dyn' ? 'b' : ''}>{fmt(x.v.dyn)}</span>, hideMobile: rating !== 'dyn', info: 'Value over the next six seasons, weighted 100/90/80/65/50/35% (0–10,000).' },
            { key: 'trade', label: 'Value', num: true, value: (x) => x.v.trade, render: (x) => <span className={rating === 'trade' ? 'b' : ''}>{fmt(x.v.trade)}</span>, hideMobile: rating !== 'trade', info: 'What he’s worth in a GLDL trade: outside dynasty market blended with GLDL scoring.' },
            ...(delta.size ? [{ key: 'd30', label: '30D', num: true, value: (x: (typeof shown)[number]) => delta.get(x.v.pid) ?? null, render: (x: (typeof shown)[number]) => { const d = delta.get(x.v.pid); return d == null ? <span className="muted">—</span> : <span className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d > 0 ? '↑' : d < 0 ? '↓' : ''} {fmt(Math.abs(d))}</span>; }, info: 'Change in Trade value over 30 days, from recorded daily snapshots of this model version only.' }] : []),
            { key: 'conf', label: 'Confidence', value: (x) => x.v.conf, render: (x) => <span className="muted small" title={x.v.confWhy}>{x.v.conf}</span>, hideMobile: true, info: 'How sure the estimate is, separate from how good the player is. Hover for the reason.' },
            { key: 'cmp', label: 'Compare', sortable: false, render: (x) => <input type="checkbox" aria-label={`Compare ${nm(x.v.pid)}`} checked={cmp.includes(x.v.pid)} onChange={() => toggleCmp(x.v.pid)} />, hideMobile: true },
          ]} />
          <div className="chips" style={{ justifyContent: 'center', marginTop: 10 }}>
            <button className="chip" disabled={pg <= 1} onClick={() => set('page', String(pg - 1), '1')}>‹ Previous</button>
            <span className="mono" style={{ alignSelf: 'center' }}>{pg} / {pages}</span>
            <button className="chip" disabled={pg >= pages} onClick={() => set('page', String(pg + 1), '1')}>Next ›</button>
          </div></>}
          {part === 'list' && !ql0(q) && pos !== 'K' && pos !== 'DEF' && page === 1 && <ProspectStrip pos={pos === 'ALL' ? 'All' : pos} max={3} />}
          {part === 'teams' && <TeamValues />}
          {part === 'top' && <TopRatings nm={nm} team={(pid) => team(ownerOf.get(pid))} />}
          {part === 'list' && official && <Diagnostics vals={vals} nm={nm} players={players.data!} />}
        </>
      )}
      <Method />
    </>
  );
}

/** The 25 highest Overall Dynasty Ratings, the same number each player page shows. */
function TopRatings({ nm, team }: { nm: (p: string) => string; team: (pid: string) => Team | undefined }) {
  const all = useAllRatings(); const [me] = useMyPerson();
  if (!all?.size) return null;
  const top = [...all.values()].sort((a, b) => a.rank - b.rank).slice(0, 25);
  return (
    <section id="ratings">
      <h3 className="gm-h">Overall Dynasty Rating</h3>
      <ol className="tr25">{top.map((r) => { const t = team(r.pid); return (
        <li key={r.pid} className={t && me && t.people.includes(me as never) ? 'mine' : ''}>
          <span className="tr-n">{r.rank}</span>
          <span className="tr-who"><Link to={`/explore/player/${r.pid}`}>{nm(r.pid)}</Link><small>{r.v.pos}{r.posRank}{r.v.age ? `, ${r.v.age}` : ''}, {t ? shortTeam(t.people) : 'free agent'}</small></span>
          <span className="rt-bar"><i style={{ width: `${r.overall}%` }} /></span><b>{r.overall}</b>
        </li>); })}</ol>
      <p className="small muted" style={{ marginBottom: 0 }}>Out of 100: production, long-term value and trade value count 30% each, consistency 10%, each as a percentile against other players. The same number each player’s page shows.</p>
    </section>
  );
}

function ComparePlayers({ pids, vals, nm, onRemove }: { pids: string[]; vals: Map<string, PVal>; nm: (p: string) => string; onRemove: (p: string) => void }) {
  const list = pids.map((p) => vals.get(p)).filter((v): v is PVal => !!v);
  const best = (k: Rating) => Math.max(...list.map((v) => v[k]));
  return (
    <section className="card pad" style={{ margin: '10px 0' }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Compare</h3><span className="eyebrow">Up to four · tick players in the table</span></div>
      <div className="cmp-grid" style={{ gridTemplateColumns: `repeat(${list.length}, minmax(150px, 1fr))` }}>
        {list.map((v) => (
          <div key={v.pid} className="card pad">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}><b><span className={`pos ${v.pos}`}>{v.pos}</span> {nm(v.pid)}</b><button className="linkbtn" onClick={() => onRemove(v.pid)} aria-label={`Remove ${nm(v.pid)}`}>×</button></div>
            <div className="muted small">{v.team ?? 'no NFL team'}, age {v.age ?? 'unknown'}, {v.conf.toLowerCase()} confidence</div>
            {(['trade', 'win', 'dyn'] as Rating[]).map((k) => <div key={k} className="ev"><span className="small">{RLABEL[k]}</span><b className={`mono ${v[k] === best(k) && list.length > 1 ? 'up' : ''}`}>{fmt(v[k])}</b></div>)}
            <TierBadge t={v.tier} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Risers and fallers on a page of its own (4.4), so it has an obvious spot in the Players menu. */
export function RisersPage() {
  const { cur, players, vals, states, loading } = useValues();
  const ownerOf = useMemo(() => { const m = new Map<string, number>(); for (const r of cur?.rosters ?? []) for (const id of new Set([...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])])) m.set(id, r.roster_id); return m; }, [cur]);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Players</div><h1>Risers & fallers</h1><p className="muted intro">Whose trade value is climbing, and whose is dropping.</p></div><DataStatus states={states} /></div>
      {loading && !vals ? <Skeleton rows={8} /> : !vals ? <div className="card empty">Values need Sleeper’s season stats, which didn’t load.</div> : <Movers vals={vals} nm={(pid) => playerName(players.data, pid)} ownerOf={ownerOf} />}
      <p className="small"><Link to="/players/values">Every player’s value ›</Link></p>
    </>
  );
}

const monthLabel = (m: string) => { const [y, mo] = m.split('-'); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(mo) - 1]} ${y}`; };
function Movers({ vals, nm, ownerOf }: { vals: Map<string, PVal>; nm: (p: string) => string; ownerOf: Map<string, number> }) {
  const all = [...vals.values()];
  // 4.3 risers and fallers: 2 weeks from the daily saved values; a month, a year and three years from the monthly history
  const [win, setWin] = usePref<'2w' | '1m' | '1y' | '3y'>('values.moveWin', '1m');
  const H = useValueHistory(), two = useValueChanges(14), { member } = useAuth();
  const span = win === '2w' ? null : H.data ? monthlyMoves(H.data, win === '1m' ? 1 : win === '1y' ? 12 : 36) : null;
  const moves: Move[] = win === '2w' ? (two.data ?? []).map((c) => ({ pid: c.pid, then: c.trade_then, now: c.trade_now, d: c.trade_now - c.trade_then })).filter((m) => m.then > 0) : span?.moves ?? [];
  const WIN = { '2w': '2 weeks', '1m': '1 month', '1y': '1 year', '3y': '3 years' } as const;
  const youngRise = all.filter((v) => (v.age ?? 99) <= 24 && v.dyn - v.win > 1200).sort((a, b) => b.dyn - b.win - (a.dyn - a.win)).slice(0, 5);
  const vetFade = all.filter((v) => (v.age ?? 0) >= 29 && v.win - v.dyn > 800).sort((a, b) => b.win - b.dyn - (a.win - a.dyn)).slice(0, 5);
  const fa = all.filter((v) => !ownerOf.has(v.pid) && v.trade > 0).sort((a, b) => b.trade - a.trade).slice(0, 5);
  // a player who's out for the season has no value left this season; say that instead of a zero
  const now = (v: PVal) => (v.win > 0 ? `now ${fmt(v.win)}` : v.diag.status ? 'out now' : 'no value yet this season');
  const l = (t: string, items: { pid: string; v: ReactNode }[], more?: ReactNode) => items.length > 0 && <section key={t}><h3 className="gm-h">{t}</h3><ul className="vml">{items.map((x) => <li key={x.pid}><Link to={`/explore/player/${x.pid}`}>{nm(x.pid)}</Link><span>{x.v}</span></li>)}</ul>{more}</section>;
  return (
    <>
      <section className="card pad" style={{ marginBottom: 12 }}>
        <div className="sob-h"><h3 className="gm-h" style={{ margin: 0 }}>Risers and fallers</h3><span className="chips" role="radiogroup" aria-label="Window">{(Object.keys(WIN) as (keyof typeof WIN)[]).map((k) => <button key={k} role="radio" aria-checked={win === k} className={`chip ${win === k ? 'on' : ''}`} onClick={() => setWin(k)}>{WIN[k]}</button>)}</span></div>
        {moves.length > 0 ? <div className="vmv">
          {l(`Biggest risers, ${WIN[win]}`, risers(moves).map((m) => ({ pid: m.pid, v: <><b className="up">+{fmt(m.d)}</b> <span className="muted small">{fmt(m.then)} → {fmt(m.now)}</span></> })))}
          {l(`Biggest fallers, ${WIN[win]}`, fallers(moves).map((m) => ({ pid: m.pid, v: <><b className="down">−{fmt(Math.abs(m.d))}</b> <span className="muted small">{fmt(m.then)} → {fmt(m.now)}</span></> })))}
        </div> : <div className="empty">{win === '2w' ? (!member ? 'The 2-week view uses values the site saves each day, which managers see after signing in.' : two.loading ? 'Loading…' : 'The site has no saved values from two weeks ago yet. It saves them once a day, so this fills in on its own.') : H.loading ? 'Loading…' : 'The value history doesn’t reach back that far.'}</div>}
        <p className="muted small" style={{ marginBottom: 0 }}>Trade value, 0 to 10,000. {win === '2w' ? 'From the values saved each day.' : span ? `From the monthly history: ${monthLabel(span.from)} to ${monthLabel(span.to)}.` : ''} A player with no value at the start of the window is left out.</p>
      </section>
      <div className="vmv">
        {l('Productive veterans, shorter window', vetFade.map((v) => ({ pid: v.pid, v: `now ${fmt(v.win)}, long term ${fmt(v.dyn)}` })), <Link className="small" to="/players/values?tab=bombs">How long their fuses are ›</Link>)}
        {l('Young, value still rising', youngRise.map((v) => ({ pid: v.pid, v: `${now(v)}, long term ${fmt(v.dyn)}` })))}
        {l('Most valuable free agents', fa.map((v) => ({ pid: v.pid, v: fmt(v.trade) })), <Link className="small" to="/free-agents">The waiver wire ›</Link>)}
      </div>
      <p className="muted small">The lists above come straight from today’s ratings.</p>
    </>
  );
}

/** Officials only: every input behind a rating, so any number on the site can be reproduced. */
const DIAG_NAMES = ['Lamar Jackson', 'Jahmyr Gibbs', 'Josh Allen', 'Justin Jefferson', 'Malik Nabers', 'Jared Goff', "Ka'imi Fairbairn"];
function Diagnostics({ vals, nm, players }: { vals: Map<string, PVal>; nm: (p: string) => string; players: Record<string, { full_name?: string }> }) {
  const [q, setQ] = useState('');
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
  const preset = DIAG_NAMES.map((n) => Object.entries(players).find(([id, p]) => norm(p.full_name ?? '') === norm(n) && vals.has(id))?.[0]).filter(Boolean) as string[];
  const extra = q.trim().length > 2 ? [...vals.keys()].filter((id) => nm(id).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 3) : [];
  const list = [...new Set([...preset, ...extra])];
  return (
    <details className="card pad" style={{ marginTop: 14 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Officials: valuation diagnostics (model {MODEL.version})</summary>
      <p className="muted small">Raw inputs for the seven players from the review, plus any player you search. Live Sleeper data in this browser.</p>
      <input type="search" placeholder="Add a player" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="tbl-wrap" style={{ marginTop: 8 }}><table className="tbl diag">
        <thead><tr><th>Player</th><th className="num">Seasons (games · PPG)</th><th className="num">Blend</th><th className="num">Recent</th><th className="num">Est. PPG</th><th className="num">Waiver line</th><th className="num">Surplus</th><th className="num">Avail.</th><th className="num">Age mults (6 yr)</th><th className="num">Dyn surplus</th><th className="num">Prospect</th><th className="num">Keeper</th><th className="num">W / D / T</th></tr></thead>
        <tbody>{list.map((pid) => { const v = vals.get(pid)!; const d = v.diag; return (
          <tr key={pid}>
            <td className="mgr"><span className={`pos ${v.pos}`}>{v.pos}</span> {nm(pid)}<span className="sub">{v.conf}</span></td>
            <td className="num small">{d.seasons.map((s) => `${s.season}: ${s.games}·${s.ppg != null ? num(s.ppg) : '—'}`).join(' | ')}</td>
            <td className="num">{d.blend != null ? num(d.blend) : '—'}</td>
            <td className="num">{d.recent ? `${num(d.recent.ppg)} (${d.recent.n})` : '—'}</td>
            <td className="num">{num(d.ppg)}</td>
            <td className="num">{num(d.waiver.ppg)}{d.waiver.fallback ? ' *' : ''}<span className="sub">pool {d.waiver.pool}{d.waiver.pid ? ` · ${nm(d.waiver.pid)}` : ''}</span></td>
            <td className="num">{num(d.surplus)}</td>
            <td className="num">{Math.round(d.availability * 100)}%{d.status ? ` ${d.status}` : ''}</td>
            <td className="num small">{d.ageNow ?? '—'}: {d.ageMults.map((m) => num(m)).join(' ')}</td>
            <td className="num">{num(d.dynSurplus)}</td>
            <td className="num">{d.prospectShare > 0 ? `${Math.round(d.prospectShare * 100)}%${d.prospectSurplus != null ? ` · ${d.prospectSurplus.toFixed(0)}` : ''}` : '—'}</td>
            <td className="num">{num(d.keeperScore)}</td>
            <td className="num"><b>{fmt(v.win)} / {fmt(v.dyn)} / {fmt(v.trade)}</b></td>
          </tr>); })}</tbody>
      </table></div>
      <Fold>Score = 10,000 × min(1, surplus ÷ {MODEL.scale.surplusAtMax})^{MODEL.scale.curve}. Surplus = estimated PPG − waiver line (the {MODEL.waiverRank}rd-best free agent at the position with 4+ games; * = no free agents qualified, lowest rostered starters used). Win-Now = score(surplus × availability). Dynasty = score of six seasons of surplus × age multiplier × chance still active, weighted {MODEL.futureWeights.join('/')}, blended with the prospect estimate by games played, × (0.95 + 0.05 × keeper score). Trade = (0.45 D + 0.30 W) ÷ 0.75. Not connected: {vals.values().next().value?.diag.missing.join('; ')}.</Fold>
    </details>
  );
}

export function MarketNote({ market, loading }: { market: { label: string; url: string } | null; loading?: boolean }) {
  if (loading) return <span>Loading outside market values…</span>;
  return market ? <span>Blended with <a href={market.url} target="_blank" rel="noreferrer">{market.label}</a>.</span> : <span>Outside market values didn’t load, so these use GLDL data only.</span>;
}

function Method() {
  return (
    <details className="emb-how"><summary>How the ratings work</summary>
      <ol>
        <li><b>Production:</b> GLDL points per game from Sleeper’s stat lines for this season, last season and the one before (weighted 55/30/15, this season counting fully after 8 games), plus the last five GLDL weeks at 25% when known. Small samples are pulled toward a typical rostered player.</li>
        <li><b>Replacement:</b> value is what a player scores above the <b>best realistic free agent</b> at his position (the 3rd-best unrostered player with 4+ games, from actual GLDL ownership). Starting QBs are all rostered in a superflex league, so the free-agent QB line is low and good QBs carry big surplus. Kickers and defenses on waivers score close to most starters, so their edge is small.</li>
        <li><b>Win-Now:</b> surplus × this season’s availability (injury status), turned into 0–10,000 with a fixed curve so the scale doesn’t drift.</li>
        <li><b>Dynasty:</b> six seasons ahead, weighted 100/90/80/65/50/35%. Each season applies a smooth age curve by position (RB prime 23–26, WR 24–28, TE 25–29, QB 25–32, K 26–34) and the chance he’s still playing. Injury only discounts the current season. Players with few NFL games blend in a prospect estimate (Sleeper player rank placed against established players at his position): 100% at 0 games, 60% at 8, 35% at 17, 10% at 34. Players outside what GLDL teams would keep under the 20-keeper limit lose up to 5%.</li>
        <li><b>Outside market:</b> superflex dynasty values from <a href="https://rosteraudit.com" target="_blank" rel="noreferrer">RosterAudit.com</a> (built from real dynasty trades and rankings), refreshed twice a day. They make up 55% of Dynasty and Trade, so GLDL’s numbers stay close to what managers everywhere actually pay. Kickers and defenses aren’t priced by the market. They’re nearly interchangeable, so only the top 2 kickers and top 4 defenses keep a small trade value (600 at most); the rest have none.</li>
        <li><b>Trade:</b> 55% outside market + 25% GLDL Dynasty + 20% Win-Now. If the market can’t load, it’s 60% Dynasty + 40% Win-Now from GLDL data alone. If injury alone lowered Win-Now, Trade keeps half of his healthy Win-Now.</li>
        <li><b>Gone or idle:</b> players with no NFL team keep only a fraction of their value; inactive players have none; a healthy player who hasn’t played this season can’t coast on old seasons.</li>
        <li><b>Confidence</b> reflects games played, injuries and missing age, not how good he is.</li>
      </ol>
      <p className="muted">Estimates for negotiating, not official rankings. Not yet included: snap share and usage, and remaining schedule.</p>
    </details>
  );
}


/** Team-by-team view: every roster's total value, split by position, plus draft picks. Tap a team for its roster. */
function TeamValues() {
  const A = useAssets();
  const { cur } = A;
  const [open, setOpen] = useState(false);
  if (!cur || !A.assets.size) return null;
  const pos = ['QB', 'RB', 'WR', 'TE'];
  const rows = cur.teams.map((t) => {
    const list = A.assets.get(t.rosterId) ?? [];
    const by = Object.fromEntries(pos.map((p) => [p, list.filter((x) => x.kind === 'player' && x.pos === p).reduce((s, x) => s + x.value, 0)]));
    const picks = list.filter((x) => x.kind === 'pick').reduce((s, x) => s + x.value, 0);
    const players = list.filter((x) => x.kind === 'player').reduce((s, x) => s + x.value, 0);
    return { t, by, picks, players, total: players + picks };
  }).sort((a, b) => b.total - a.total);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const rankIn = (k: string) => new Map([...rows].sort((a, b) => (b.by[k] ?? 0) - (a.by[k] ?? 0)).map((r, i) => [r.t.key, i + 1]));
  const ranks = Object.fromEntries(pos.map((p) => [p, rankIn(p)]));
  const COL: Record<string, string> = { QB: '#ef74a1', RB: '#8ff2ca', WR: '#56c9f8', TE: '#feae58', PK: '#c6c4ff' };
  return (
    <section>
      <div className="mrs-t"><h3 className="gm-h">Every roster’s value</h3><button className="chip" onClick={() => setOpen((x) => !x)}>{open ? 'Less' : 'By position'}</button></div>
      {rows.map((r, i) => (
        <Link key={r.t.key} to={`/team/${cur.season}/${r.t.rosterId}?tab=roster`} className="tv-row">
          <span className="tc-rank" style={{ width: 20 }}>{i + 1}</span>
          <span className="tv-name">{r.t.people.length > 1 ? shortTeam(r.t.people) : teamPeopleLabel(r.t.people)}</span>
          <span className="tv-bar" style={{ width: `${(r.total / max) * 100}%` }}>{[...pos.map((p) => [p, r.by[p]] as const), ['PK', r.picks] as const].map(([k, v]) => <i key={k} style={{ flex: v, background: COL[k] }} title={`${k === 'PK' ? 'Picks' : k}: ${int(v)}`} />)}</span>
          <span className="mono small">{Math.round(r.total / 1000)}k</span>
          {open && <span className="tv-pos small">{pos.map((p) => <span key={p}>{p} #{ranks[p].get(r.t.key)}</span>)}<span>Picks {Math.round(r.picks / 1000)}k</span></span>}
        </Link>
      ))}
      <div className="small muted" style={{ marginTop: 6 }}><span style={{ color: '#d75a8a' }}>■</span> QB <span style={{ color: '#3fbf8f' }}>■</span> RB <span style={{ color: '#2aa8de' }}>■</span> WR <span style={{ color: '#e8962f' }}>■</span> TE <span style={{ color: '#8d89e6' }}>■</span> picks · Every rostered player plus owned picks for the next three drafts. Tap a team for its roster.</div>
    </section>
  );
}

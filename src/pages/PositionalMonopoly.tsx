import { liveParams } from '../lib/query';
// Positional monopoly: which franchises own the best players at each position. Market share of the top N,
// a heat map across positions, the top-player grid, how ownership changed by season, and trade insights.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam, teamPeopleLabel, type SeasonData } from '../lib/model';
import { concentration, rankAt, shares, slotsFor, POS_LABEL, type PosKey, type Share } from '../lib/monopoly';
import { useParamKey, usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { whole, pct, plural } from '../lib/format';

type Measure = 'value' | 'points' | 'ppg' | 'proj';
const M_LABEL: Record<Measure, string> = { value: 'Current dynasty value', points: 'Season points', ppg: 'Points per game', proj: 'Season projection' };
const POS: PosKey[] = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'FLEX', 'SF'];
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

export default function PositionalMonopoly() {
  const V = useValues();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'share', label: 'Market share' }, { key: 'grid', label: 'Top players' }, { key: 'history', label: 'By season' }, { key: 'insights', label: 'Insights' }]);
  // on the Player values page its filters get their own names (the values list has a position filter too)
  const K = useParamKey();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(K(k)); else n.set(K(k), v); return n; }, { replace: true });
  const all = V.all.data, cur = V.cur;
  const seasons = (all?.seasons ?? []).map((s) => s.season);
  const season = sp.get('season') ?? cur?.season ?? '';
  const isCur = season === cur?.season;
  const sd = all?.seasons.find((s) => s.season === season) ?? (isCur ? cur : undefined);
  const measure: Measure = (sp.get(K('by')) as Measure) ?? (isCur ? 'value' : 'points');
  const m: Measure = !isCur && (measure === 'value' || measure === 'proj') ? 'points' : measure;
  const pos = (sp.get(K('pos')) as PosKey) || 'RB';
  const nSel = sp.get(K('n')) ?? '12'; const N = Math.max(1, Math.min(100, Number(nSel) || 12));
  const stats = useAsync(() => (season ? Promise.all([sleeper.seasonStats(season).then((r) => r.data).catch(() => null), m === 'proj' ? sleeper.seasonProjections(season).then((r) => r.data).catch(() => null) : Promise.resolve(null)]) : Promise.resolve(null)), [season, m === 'proj']);
  const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : playerPositions(V.players.data, p)[0] ?? '');
  // ownership: current rosters for this season, otherwise the last recorded week of that season
  const own = useMemo(() => {
    const owner = new Map<string, number>(), started = new Set<string>();
    if (!sd) return { owner, started };
    const wr = (V.moves.data?.wr ?? []).filter((w) => w.season === season);
    const lastW = Math.max(0, ...wr.map((w) => w.week));
    if (isCur && cur) for (const r of cur.rosters) for (const p of [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])]) owner.set(p, r.roster_id);
    else for (const w of wr) if (w.week === lastW) for (const p of w.players) owner.set(p, w.roster);
    for (const w of wr) if (w.week === lastW) for (const p of w.starters) started.add(p);
    return { owner, started };
  }, [sd, V.moves.data, season, isCur, cur]);
  const score = useMemo(() => {
    const s = new Map<string, number>(); const sc = sd?.league.scoring_settings ?? {};
    if (m === 'value') { for (const [p, v] of V.vals ?? []) if (v.value > 0) s.set(p, v.value); return s; }
    const list = m === 'proj' ? stats.data?.[1] : stats.data?.[0];
    for (const l of list ?? []) { const pts = fantasyPoints(l.stats, sc); if (m === 'ppg') { const gp = l.stats?.gp ?? 0; if (gp >= 3) s.set(l.player_id, pts / gp); } else s.set(l.player_id, pts); }
    return s;
  }, [m, V.vals, stats.data, sd]);
  if (!all || !sd || !cur) return <><Head /><DataStatus states={[V.all, V.players]} /><Skeleton rows={4} h={60} /></>;
  const ready = score.size > 0;
  const ranked = (k: PosKey) => rankAt(k, score, posOf, (p) => own.owner.get(p) ?? null, (p) => own.started.has(p));
  const rosters = sd.teams.map((t) => t.rosterId);
  const nm = (rid: number | null) => (rid == null ? 'Free agent' : shortTeam(sd.teams.find((t) => t.rosterId === rid)?.people ?? []));
  const slots = slotsFor(pos, sd.league.roster_positions ?? []);
  return (
    <>
      <Head />
      <DataStatus states={[V.all, V.players, stats]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}>{seasons.map((s) => <option key={s} value={s}>Season {s}{s === cur.season ? ' (now)' : ''}</option>)}</select>
        <select aria-label="Rank by" value={m} onChange={(e) => set('by', e.target.value)}>{(Object.keys(M_LABEL) as Measure[]).filter((k) => isCur || (k !== 'value' && k !== 'proj')).map((k) => <option key={k} value={k}>{M_LABEL[k]}</option>)}</select>
        <select aria-label="Top" value={[5, 10, 12, 20, 24].includes(Number(nSel)) ? nSel : 'custom'} onChange={(e) => set('n', e.target.value === 'custom' ? '15' : e.target.value)}>{[5, 10, 12, 20, 24].map((n) => <option key={n} value={n}>Top {n}</option>)}<option value="custom">Custom</option></select>
        {![5, 10, 12, 20, 24].includes(Number(nSel)) && <input className="pm-n" type="number" min={1} max={100} value={nSel} onChange={(e) => set('n', e.target.value)} aria-label="Custom top N" />}
      </div>
      {tab !== 'history' && <div className="td-presets">{POS.map((k) => <button key={k} className={`chip ${pos === k ? 'on' : ''}`} onClick={() => set('pos', k)}>{POS_LABEL[k]}</button>)}</div>}
      {!ready ? (stats.loading || (m === 'value' && !V.vals) ? <Skeleton rows={3} h={60} /> : <div className="card empty">{m === 'value' ? 'Values didn’t load.' : 'Sleeper’s season numbers didn’t load for this season.'}</div>) : <>
        {tab === 'share' && <ShareTab s={shares(ranked(pos), N, rosters, slots)} N={N} pos={pos} nm={nm} heat={POS.slice(0, 6).map((k) => ({ k, s: shares(ranked(k), N, rosters, slotsFor(k, sd.league.roster_positions ?? [])) }))} sd={sd} players={V.players.data} />}
        {tab === 'grid' && <Grid r={ranked(pos).slice(0, N)} nm={nm} players={V.players.data} m={m} />}
        {tab === 'insights' && <Insights sd={sd} N={N} ranked={ranked} nm={nm} players={V.players.data} />}
      </>}
      {tab === 'history' && <History all={all} wr={V.moves.data?.wr ?? []} N={N} posOf={posOf} pos={pos} setPos={(k) => set('pos', k)} />}
      <p className="small muted">{M_LABEL[m]}{m === 'value' ? ' (the site’s RosterAudit-based ratings; today’s only, never applied to past seasons)' : m === 'proj' ? ' (Sleeper/RotoWire full-season projection)' : ` from Sleeper stats with ${season} GLDL scoring`}. {isCur ? 'Owners are today’s rosters, including IR and taxi.' : `Owners are rosters in the last recorded week of ${season}.`} “Started” means in the starting lineup in the last recorded week.</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/teams?tab=power">League analytics</Link></div><h1>Positional monopoly</h1></div></div>; }

function ShareTab({ s, N, pos, nm, heat, sd, players }: { s: Share[]; N: number; pos: PosKey; nm: (r: number | null) => string; heat: { k: PosKey; s: Share[] }[]; sd: SeasonData; players: Pl }) {
  const [open, setOpen] = useState<number | null>(null);
  const max = Math.max(1, ...s.map((x) => x.elite.length));
  const hhi = concentration(s);
  return (
    <>
      <h2 className="ww-h">Who owns the top {N} {POS_LABEL[pos]}s?</h2>
      <p className="sob-say">{s.filter((x) => x.elite.length).length} of {s.length} teams own at least one. {hhi > 2 / s.length ? 'Concentrated in a few hands.' : 'Spread fairly evenly.'} {N - s.reduce((t, x) => t + x.elite.length, 0)} of the top {N} are free agents.</p>
      <div className="card bye-bars">{s.map((x) => (
        <div key={x.roster}>
          <button className="bye-row linkrow" onClick={() => setOpen(open === x.roster ? null : x.roster)}><span>{teamPeopleLabel(sd.teams.find((t) => t.rosterId === x.roster)?.people ?? [])}</span><span className="bye-trk"><i style={{ width: `${(x.elite.length / max) * 100}%` }} /></span><b>{x.elite.length} · {pct(x.share)}</b><small>{pct(x.valueShare)} of rostered {POS_LABEL[pos]} total · {x.startedElite} of {x.elite.length} started · avg rank of top {Math.max(1, slotsFor(pos, sd.league.roster_positions ?? []))} {x.avgRank == null ? '—' : whole(x.avgRank)}{x.surplus > 0 ? ` · ${x.surplus} more than starting spots` : ''}</small></button>
          {open === x.roster && <div className="pm-list">{x.elite.map((e) => <Link key={e.pid} to={`/explore/player/${e.pid}`}>{e.rank}. {playerName(players, e.pid)}{e.started ? '' : ' (bench)'}</Link>)}{!x.elite.length && <span className="small">None in the top {N}.</span>}</div>}
        </div>))}
      </div>
      <h2 className="ww-h">Heat map: share of each top {N}</h2>
      <div className="pm-heat" style={{ gridTemplateColumns: `minmax(90px, 1.4fr) repeat(${heat.length}, 1fr)` }}>
        <span className="hd" />{heat.map((h) => <span key={h.k} className="hd">{POS_LABEL[h.k]}</span>)}
        {sd.teams.map((t) => [<span key={t.key} className="pm-team">{nm(t.rosterId)}</span>, ...heat.map((h) => { const x = h.s.find((y) => y.roster === t.rosterId)!; return <span key={t.key + h.k} className="pm-cell" style={{ background: `rgba(29,95,224,${Math.min(1, x.share * 3)})`, color: x.share * 3 > 0.8 ? '#fff' : undefined }} title={`${x.elite.length} of the top ${N} ${h.k}`}>{x.elite.length || ''}</span>; })])}
      </div>
    </>
  );
}

function Grid({ r, nm, players, m }: { r: ReturnType<typeof rankAt>; nm: (x: number | null) => string; players: Pl; m: Measure }) {
  return (
    <>
      <h2 className="ww-h">Top-player ownership</h2>
      <div className="card sob-table" role="table">
        <div className="sob-row hd td5" role="row"><span>Player</span><span>#</span><span>{m === 'value' ? 'Value' : m === 'ppg' ? 'PPG' : 'Pts'}</span><span>Owner</span></div>
        {r.map((x) => <Link key={x.pid} to={`/explore/player/${x.pid}`} role="row" className={`sob-row td5 ${x.owner == null ? 'pm-fa' : ''}`}><span><b>{playerName(players, x.pid)}</b><small>{x.pos}{x.owner != null && !x.started ? ' · bench' : ''}</small></span><span>{x.rank}</span><span>{m === 'value' ? Math.round(x.v).toLocaleString() : whole(x.v)}</span><span>{nm(x.owner)}</span></Link>)}
      </div>
    </>
  );
}

function History({ all, wr, N, posOf, pos, setPos }: { all: NonNullable<ReturnType<typeof useValues>['all']['data']>; wr: import('../lib/moves').WeekRoster[]; N: number; posOf: (p: string) => string; pos: PosKey; setPos: (k: PosKey) => void }) {
  // points scored while on each GLDL roster that season (from weekly lineups), so it only uses that season's information
  const rows = all.seasons.map((sd) => {
    const w = wr.filter((x) => x.season === sd.season); if (!w.length) return null;
    const pts = new Map<string, number>(), owner = new Map<string, number>();
    for (const x of w) for (const p of x.players) { pts.set(p, (pts.get(p) ?? 0) + (x.pp[p] ?? 0)); owner.set(p, x.roster); }
    const r = rankAt(pos, pts, posOf, (p) => owner.get(p) ?? null, () => false);
    return { sd, s: shares(r, N, sd.teams.map((t) => t.rosterId), 0) };
  }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.sd.season.localeCompare(a.sd.season));
  return (
    <>
      <div className="td-presets">{POS.map((k) => <button key={k} className={`chip ${pos === k ? 'on' : ''}`} onClick={() => setPos(k)}>{POS_LABEL[k]}</button>)}</div>
      <h2 className="ww-h">Top {N} {POS_LABEL[pos]}s by season</h2>
      {!rows.length ? <div className="card empty">No weekly rosters recorded yet.</div> : rows.map(({ sd, s }) => (
        <div key={sd.season} className="card pm-season"><b>{sd.season}</b><div>{s.filter((x) => x.elite.length).map((x) => <span key={x.roster} style={{ flex: x.elite.length }} title={`${x.elite.length}`}>{shortTeam(sd.teams.find((t) => t.rosterId === x.roster)?.people ?? [])} {x.elite.length}</span>)}</div></div>))}
      <p className="small muted">Ranked by GLDL points scored on rosters that season (bench included), with the owner at the end of the season. Uses only that season’s results.</p>
    </>
  );
}

function Insights({ sd, N, ranked, nm, players }: { sd: SeasonData; N: number; ranked: (k: PosKey) => ReturnType<typeof rankAt>; nm: (x: number | null) => string; players: Pl }) {
  const base: PosKey[] = ['QB', 'RB', 'WR', 'TE'];
  const by = base.map((k) => ({ k, s: shares(ranked(k), N, sd.teams.map((t) => t.rosterId), slotsFor(k, sd.league.roster_positions ?? [])) }));
  const multi = by.flatMap(({ k, s }) => s.filter((x) => x.elite.length >= 3).map((x) => `${nm(x.roster)}: ${x.elite.length} top-${N} ${k}s`));
  const none = by.flatMap(({ k, s }) => s.filter((x) => !x.elite.length).map((x) => ({ k, r: x.roster })));
  const benched = by.flatMap(({ k, s }) => s.flatMap((x) => x.elite.filter((e) => !e.started).map((e) => `${playerName(players, e.pid)} (${k}, No. ${e.rank}) on ${nm(x.roster)}’s bench`)));
  const partners: string[] = [];
  for (const a of by) for (const b of by) if (a.k < b.k) for (const ta of a.s) if (ta.elite.length >= 3) for (const tb of b.s) if (tb.roster !== ta.roster && tb.elite.length >= 3) {
    const aNeedsB = (b.s.find((x) => x.roster === ta.roster)?.elite.length ?? 0) <= 1, bNeedsA = (a.s.find((x) => x.roster === tb.roster)?.elite.length ?? 0) <= 1;
    if (aNeedsB && bNeedsA) partners.push(`${nm(ta.roster)} (deep at ${a.k}, thin at ${b.k}) ↔ ${nm(tb.roster)} (deep at ${b.k}, thin at ${a.k})`);
  }
  const scarce = by.map(({ k, s }) => ({ k, fa: N - s.reduce((t, x) => t + x.elite.length, 0), hhi: concentration(s) })).sort((a, b) => a.fa - b.fa || b.hhi - a.hhi);
  return (
    <>
      <h2 className="ww-h">Insights</h2>
      <Insight title={`Stacked: 3+ top-${plural(N, 'player')} at one position`} items={multi} />
      <Insight title={`Shut out: no top-${N} player at a position`} items={none.map((x) => `${nm(x.r)}: no ${x.k}`)} />
      <Insight title="Elite players on the bench" items={benched} />
      <Insight title="Possible trade partners" items={partners} />
      <h3 className="ci-bh">Scarcest positions</h3>
      <div className="card nm-lgl">{scarce.map((x) => <div key={x.k} className="nm-lg"><span><b>{x.k}</b><small>{x.fa} of the top {N} are free agents</small></span><span /><em>{Math.round(x.hhi * 100)}</em></div>)}</div>
      <p className="small muted">The number on scarcity is a concentration index (0–100): higher means the top players sit with fewer teams. <Link to="/trade-center?tab=finder">Trade finder ›</Link></p>
    </>
  );
}

const Insight = ({ title, items }: { title: string; items: string[] }) => <><h3 className="ci-bh">{title}</h3><div className="card nm-lgl">{items.length ? items.slice(0, 10).map((x) => <div key={x} className="nm-lg"><span>{x}</span></div>) : <div className="nm-lg"><span>None</span></div>}</div></>;

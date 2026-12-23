// Roster Churn: how often each manager changes the roster and whether it helps. Transaction counts and
// tenure, the roster through a season, what pickups and trades produced, and league-relative styles.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStints } from './stintData';
import { useMyPerson } from '../lib/gameday';
import { playerName } from '../lib/allData';
import { personName, shortName } from '../lib/model';
import { churn, styles, type ChurnStats } from '../lib/churn';
import { howJoined, wk } from '../lib/stints';
import { usePageTab, PLink, PartLink, useScopedParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { rate, whole, pct } from '../lib/format';

const f1 = (x: number | null) => (x == null ? '—' : rate(x));
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

export default function RosterChurn() {
  const D = useStints();
  const [me] = useMyPerson();
  const S = useScopedParams(); const sp = S.P, set = S.set;
  const [, bar, panel, besides] = usePageTab([{ key: 'overview', label: 'Overview', title: 'Moves, tenure and style' }, { key: 'timeline', label: 'Timeline', title: 'The roster through a season' }, { key: 'acq', label: 'Acquisitions', title: 'What the moves produced' }, { key: 'league', label: 'League', title: 'Every manager compared' }]);
  const seasonsAll = [...new Set((D.moves.data?.wr ?? []).map((w) => w.season))].sort().reverse();
  // season and manager are shared with the other parts of the page: a value this part can't show falls back
  const sw = sp.get('season'); const season = sw && seasonsAll.includes(sw) ? sw : 'all';
  const ww = sp.get('who'); const who = ww && D.people.includes(ww) ? ww : (me && D.people.includes(me) ? me : D.people[0]);
  const C = useMemo(() => (D.stints && D.moves.data && who ? churn(season === 'all' ? null : season, D.mineFor(who), D.moves.data.events, D.moves.data.wr, D.stints) : null), [D.stints, D.moves.data, who, season]); // eslint-disable-line react-hooks/exhaustive-deps
  const league = useMemo(() => (D.stints && D.moves.data ? D.people.map((p) => ({ who: p, c: churn(season === 'all' ? null : season, D.mineFor(p), D.moves.data!.events, D.moves.data!.wr, D.stints!) })).filter((r) => r.c.unique > 0) : []), [D.stints, D.moves.data, season, D.people.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const St = useMemo(() => styles(league), [league]);
  if (D.moves.error && !D.moves.data) return <><Head /><div className="card empty">Move history from Sleeper didn’t load, so roster churn can’t be shown right now.</div></>;
  if (!C || !who) return <><Head /><DataStatus states={[D.all, D.moves]} /><Skeleton rows={4} h={60} /></>;
  return (
    <>
      <Head />
      <DataStatus states={[D.all, D.moves, D.players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value === 'all' ? null : e.target.value)}><option value="all">All years</option>{seasonsAll.map((s) => <option key={s} value={s}>Season {s}</option>)}</select>
        {besides('league') && <select aria-label="Manager" value={who} onChange={(e) => set('who', e.target.value)}>{D.people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select>}
      </div>
      {panel('overview', <Overview c={C} who={who} style={St.get(who) ?? []} players={D.players.data} season={season} />)}
      {panel('timeline', season === 'all' ? <div className="card empty">Pick a season in the viewing bar to see the roster week by week.</div> : <Timeline season={season} who={who} D={D} players={D.players.data} a={sp.get('a') ?? 'open'} b={sp.get('b') ?? 'final'} set={set} />)}
      {panel('acq', <Acq c={C} players={D.players.data} />)}
      {panel('league', <League rows={league} S={St} />)}
      <p className="small muted">From Sleeper’s weekly lineups and transactions. Tenure counts weeks on the roster during the season; offseason weeks aren’t counted. {season === 'all' ? 'All-time rates are per season played.' : ''}</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/teams">Franchise HQ</Link></div><h1>Roster churn</h1></div></div>; }

function Overview({ c, who, style, players, season }: { c: ChurnStats; who: string; style: { style: string; why: string }[]; players: Pl; season: string }) {
  return (
    <>
      <h2 className="ww-h">How often {shortName(who)} changes the roster</h2>
      {style.length > 0 && <div className="rc-tags">{style.map((s) => <span key={s.style} className="tag" title={s.why}>{s.style}</span>)}<p className="small">{style.map((s) => `${s.style}: ${s.why}.`).join(' ')}</p></div>}
      <div className="lk-cards"><div><b>{c.adds}</b><span>pickups</span></div><div><b>{c.drops}</b><span>released</span></div><div><b>{c.trades}</b><span>trades</span></div></div>
      <div className="nm-kv">
        <span>Different players rostered</span><b>{c.unique}</b>
        <span>Average stay (released or traded)</span><b>{f1(c.tenureAvg)} weeks</b>
        <span>Median stay</span><b>{f1(c.tenureMed)} weeks</b>
        <span>Longest held</span><b>{c.longest ? `${playerName(players, c.longest.pid)} · ${c.longest.weeks} wk${c.longest.weeks === 1 ? '' : 's'}` : '—'}</b>
        <span>Shortest stay</span><b>{c.shortest ? `${playerName(players, c.shortest.pid)} · ${c.shortest.weeks} wk${c.shortest.weeks === 1 ? '' : 's'}` : '—'}</b>
        <span>Brought back more than once</span><b>{c.multi.length ? c.multi.slice(0, 4).map((p) => playerName(players, p)).join(', ') + (c.multi.length > 4 ? ` +${c.multi.length - 4}` : '') : 'None'}</b>
        <span>Opening roster still there at the end</span><b>{pct(c.openKept)}</b>
        <span>Last season’s roster kept</span><b>{pct(c.prevKept)}</b>
        <span>Final roster that was new</span><b>{pct(c.replaced)}</b>
      </div>
      {season === 'all' && <p className="small muted">Percentages are season averages.</p>}
    </>
  );
}

function Timeline({ season, who, D, players, a, b, set }: { season: string; who: string; D: ReturnType<typeof useStints>; players: Pl; a: string; b: string; set: (k: string, v: string | null) => void }) {
  const mine = D.mineFor(who);
  const ws = (D.moves.data?.wr ?? []).filter((w) => w.season === season && mine(season, w.roster)).sort((x, y) => x.week - y.week);
  const sd = D.all.data?.seasons.find((s) => s.season === season);
  if (!ws.length || !sd) return <div className="card empty">No weekly rosters for {personName(who)} in {season}.</div>;
  const open = ws[0].players;
  const max = Math.max(...ws.map((w) => w.players.length));
  const dl = Number((sd.league.settings as Record<string, number>).trade_deadline) || 0;
  const ps = sd.league.settings.playoff_week_start || 15;
  const next = (D.moves.data?.wr ?? []).filter((w) => w.season === String(Number(season) + 1) && mine(String(Number(season) + 1), w.roster)).sort((x, y) => x.week - y.week)[0];
  const snaps: [string, string, string[] | undefined][] = [['open', `Opening (Wk ${ws[0].week})`, open], ...(dl ? [['deadline', `Trade deadline (Wk ${dl})`, ws.find((w) => w.week === dl)?.players] as [string, string, string[] | undefined]] : []), ['playoff', `Playoffs (Wk ${ps})`, ws.find((w) => w.week === ps)?.players], ['final', `Final (Wk ${ws[ws.length - 1].week})`, ws[ws.length - 1].players], ...(next ? [['next', `Next season (Wk ${next.week})`, next.players] as [string, string, string[] | undefined]] : []), ...ws.map((w) => [`w${w.week}`, `Week ${w.week}`, w.players] as [string, string, string[]])];
  const A = snaps.find((s) => s[0] === a) ?? snaps[0], B = snaps.find((s) => s[0] === b) ?? snaps[3] ?? snaps[snaps.length - 1];
  const keep = (A[2] ?? []).filter((p) => (B[2] ?? []).includes(p)), gone = (A[2] ?? []).filter((p) => !(B[2] ?? []).includes(p)), added = (B[2] ?? []).filter((p) => !(A[2] ?? []).includes(p));
  return (
    <>
      <h2 className="ww-h">The roster through {season}</h2>
      <div className="rc-chart" role="img" aria-label="Opening-roster players and new players each week">{ws.map((w) => { const o = w.players.filter((p) => open.includes(p)).length; return (
        <div key={w.week} title={`Week ${w.week}: ${o} from the opening roster, ${w.players.length - o} new`}><span style={{ height: `${((w.players.length - o) / max) * 100}%` }} className="new" /><span style={{ height: `${(o / max) * 100}%` }} /><small>{w.week}</small></div>); })}</div>
      <div className="dna-key"><span><i className="o-draft" />From the opening roster</span><span><i className="o-trade" />Added during the season</span></div>
      <h2 className="ww-h">Compare two points</h2>
      <div className="pp-sel">{([['a', A], ['b', B]] as const).map(([k, cur]) => <select key={k} aria-label={k === 'a' ? 'From' : 'To'} value={cur[0]} onChange={(e) => set(k, e.target.value)}>{snaps.map((s) => <option key={s[0]} value={s[0]}>{s[1]}</option>)}</select>)}</div>
      {!A[2] || !B[2] ? <div className="card empty">No roster recorded for one of those weeks.</div> : <div className="rc-cmp">
        <div><h4>Kept ({keep.length})</h4>{keep.map((p) => <span key={p}><PLink pid={p} players={players} /></span>)}</div>
        <div><h4>Gone ({gone.length})</h4>{gone.map((p) => <span key={p}><PLink pid={p} players={players} /></span>)}</div>
        <div><h4>Added ({added.length})</h4>{added.map((p) => <span key={p}><PLink pid={p} players={players} /></span>)}</div>
      </div>}
      <p className="small muted">Rosters include bench and IR as Sleeper recorded them for each week’s matchup.</p>
    </>
  );
}

function Acq({ c, players }: { c: ChurnStats; players: Pl }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <h2 className="ww-h">Did the pickups and trades pay off?</h2>
      <div className="lk-cards"><div><b>{c.acqs}</b><span>players added</span></div><div className="up"><b>{c.becameStarters}</b><span>became starters</span></div><div className="dn"><b>{c.neverStarted}</b><span>never started</span></div></div>
      <div className="nm-kv">
        <span>Starter points per player added</span><b>{c.perAcq == null ? '—' : whole(c.perAcq)}</b>
        <span>Weeks on the roster before release</span><b>{f1(c.weeksToRelease)}</b>
        <span>Traded away within two weeks</span><b>{c.flipped}</b>
        <span>Starter points from waiver and free-agent adds</span><b>{whole(c.replacementPts)}</b>
      </div>
      <div className="sob-h"><h2 className="ww-h">Released before breaking out</h2></div>
      {!c.earlyCuts.length ? <div className="card empty">No released player went on to score big for another GLDL team.</div> : <>
        <div className="card nm-lgl">{c.earlyCuts.slice(0, open ? 50 : 5).map(({ s, later }) => (
          <Link key={s.pid + s.from.season + s.from.week} to={`/explore/player/${s.pid}`} className="nm-lg"><span><b>{playerName(players, s.pid)}</b><small>{howJoined(s.acq)} {wk(s.from)} · released {wk(s.to)} after {s.weeks} wk{s.weeks === 1 ? '' : 's'} · {whole(s.startPts)} pts here</small></span><span className="small">later for others</span><em className="down">{whole(later)}</em></Link>))}
        </div>
        {c.earlyCuts.length > 5 && <button className="linkish" onClick={() => setOpen(!open)}>{open ? 'Show fewer' : `All ${c.earlyCuts.length} ›`}</button>}
      </>}
      <p className="small muted">“Later for others” counts starter points on other GLDL rosters after the release.</p>
    </>
  );
}

function League({ rows, S }: { rows: { who: string; c: ChurnStats }[]; S: ReturnType<typeof styles> }) {
  const [sort, setSort] = useState<'adds' | 'trades' | 'tenure' | 'kept'>('adds');
  const [asc, setAsc] = useState(false);
  const v = (c: ChurnStats) => (sort === 'adds' ? c.adds / c.seasons : sort === 'trades' ? c.trades / c.seasons : sort === 'tenure' ? c.tenureAvg ?? -1 : c.openKept ?? -1);
  const sorted = [...rows].sort((a, b) => (asc ? -1 : 1) * (v(b.c) - v(a.c)));
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">League ranks</h2><span><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'adds')}><option value="adds">Pickups per season</option><option value="trades">Trades per season</option><option value="tenure">Average stay</option><option value="kept">Opening roster kept</option></select> <button className="chip" onClick={() => setAsc(!asc)} aria-label="Reverse order">{asc ? '▲' : '▼'}</button></span></div>
      <div className="card sob-table" role="table">
        <div className="sob-row hd lc5" role="row"><span>#</span><span>Manager</span><span>Adds/yr</span><span>Trades/yr</span><span>Stay</span></div>
        {sorted.map((r, i) => <PartLink key={r.who} u={{ who: r.who }} part="overview" role="row" className="sob-row lc5"><span>{i + 1}</span><span><b>{personName(r.who)}</b><small>{(S.get(r.who) ?? []).map((s) => s.style).join(' · ') || 'Middle of the pack'}</small></span><span>{f1(r.c.adds / r.c.seasons)}</span><span>{f1(r.c.trades / r.c.seasons)}</span><span>{f1(r.c.tenureAvg)}</span></PartLink>)}
      </div>
      <p className="small muted">Styles compare each manager with the rest of the league: “among the most” means the top 30% on that measure. Hover a style under “Moves, tenure and style” for the numbers behind it.</p>
    </>
  );
}

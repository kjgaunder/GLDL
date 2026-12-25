import { liveParams } from '../lib/query';
// Roster origins: how a team's starter points were built (draft, trade, free agency), how long the current
// players have been there, and what former players did after leaving.
import { useMemo, useState, useContext } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { acquisitions, formerPlayers, originAt, pointSources, ORIGIN_LABEL, type Origin } from '../lib/origins';
import { EmbedCtx, usePageTab, useResetParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { whole } from '../lib/format';

const ORDER: Origin[] = ['draft', 'trade', 'fa', 'other'];
const kindWord = (k?: string) => (k === 'expansion' ? 'Supplemental draft' : k === 'draft' ? 'Drafted' : k === 'trade' ? 'Traded for' : k === 'waiver' ? 'Waiver claim' : k === 'free_agent' ? 'Free agent' : 'Startup roster');

export default function RosterOrigins() {
  const all = useAll();
  const moves = useMoves(all.data);
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'sources', label: 'Point sources' }, { key: 'tenure', label: 'Tenure' }, { key: 'former', label: 'Former players' }]);
  const reset = useResetParams();
  const embedded = !!useContext(EmbedCtx);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const idx = useMemo(() => (moves.data ? acquisitions(moves.data.events) : null), [moves.data]);
  const seasons = all.data?.seasons.filter((s) => Object.keys(all.data!.raw[s.season]?.raw ?? {}).length) ?? [];
  // on Roster building another part can pick All seasons; this part shows one season, so it falls back to the latest
  const want = sp.get('season'); const season = want && seasons.some((s) => s.season === want) ? want : seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  if (!all.data || !sd) return <><Head /><Skeleton rows={4} h={60} /></>;
  const weeksAll = Object.keys(all.data.raw[season]?.raw ?? {}).map(Number).sort((a, b) => a - b);
  const reg = (sd.league.settings.playoff_week_start || 15) - 1;
  const upTo = Number(sp.get('upto') ?? Math.min(reg, weeksAll[weeksAll.length - 1] ?? reg));
  const pos = sp.get('pos') ?? '';
  const team = sd.teams.find((t) => t.rosterId === Number(sp.get('team'))) ?? sd.teams.find((t) => me && t.people.includes(me)) ?? sd.teams[0];
  // hosted on Roster building, the page head is hidden, so the season picker sits above the tabs
  const seasonSel = <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab, upto: null, pos: null })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>;
  return (
    <>
      {embedded ? <div className="pp-sel">{seasonSel}</div> : <Head>{seasonSel}</Head>}
      <DataStatus states={[all, moves, players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Team" value={team.rosterId} onChange={(e) => set('team', e.target.value)}>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        {tab === 'sources' && <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{[...weeksAll].reverse().map((w) => <option key={w} value={w}>Weeks 1–{w}{w > reg ? ' (with playoffs)' : ''}</option>)}</select>}
        {tab === 'sources' && <select aria-label="Positions" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p} value={p}>{p}</option>)}</select>}
      </div>
      {moves.error && !moves.data ? <div className="card empty">Move history from Sleeper didn’t load, so roster origins can’t be shown right now.</div> : !moves.data || !idx ? <Skeleton rows={4} h={60} />
        : tab === 'sources' ? <Sources_ wr={moves.data.wr} idx={idx} rid={team.rosterId} season={season} upTo={upTo} pos={pos} players={players.data} teams={sd.teams} />
        : tab === 'tenure' ? <Tenure idx={idx} rid={team.rosterId} ids={[...(sd.rosters.find((r) => r.roster_id === team.rosterId)?.players ?? [])]} players={players.data} season={season} />
        : <FormerTab wr={moves.data.wr} events={moves.data.events} rid={team.rosterId} now={[...(sd.rosters.find((r) => r.roster_id === team.rosterId)?.players ?? []), ...(sd.rosters.find((r) => r.roster_id === team.rosterId)?.reserve ?? [])]} players={players.data} teams={sd.teams} />}
    </>
  );
}

function Head({ children }: { children?: React.ReactNode }) { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall?tab=managers">League history</Link></div><h1>Roster origins</h1></div>{children}</div>; }

type P = Record<string, import('../lib/sleeper').SPlayer> | undefined;

function Sources_({ wr, idx, rid, season, upTo, pos, players, teams }: { wr: import('../lib/moves').WeekRoster[]; idx: ReturnType<typeof acquisitions>; rid: number; season: string; upTo: number; pos: string; players: P; teams: import('../lib/model').Team[] }) {
  const [cat, setCat] = useState<Origin>('draft');
  const [open, setOpen] = useState<string | null>(null);
  const [n, setN] = useState(3);
  const [cmp, setCmp] = useState(false);
  const posOk = (pid: string) => !pos || (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : playerPositions(players, pid)[0]) === pos;
  const S = pointSources(wr, idx, rid, season, (w) => w <= upTo, posOk);
  if (!S.total) return <div className="card empty">No starter points for this team in these weeks.</div>;
  const pct = (x: number) => Math.round((x / S.total) * 100);
  const shown = ORDER.filter((o) => S.by[o] > 0);
  const list = S.players.filter((p) => p.origin === cat);
  const catTotal = list.reduce((s, p) => s + p.pts, 0);
  return (
    <>
      <h2 className="ww-h">How this team was built</h2>
      <div className="card ro-top"><b>{whole(S.total)}</b><span>Starter points</span>
        <div className="ro-bar">{shown.map((o) => <i key={o} className={`o-${o}`} style={{ flex: S.by[o] }}>{pct(S.by[o]) >= 8 ? `${pct(S.by[o])}%` : ''}</i>)}</div>
      </div>
      <div className="card ro-tbl">
        <div className="ro-row head"><span>Acquired by</span><span>Points</span><span>Share</span></div>
        {shown.map((o) => <button key={o} className={`ro-row ${cat === o ? 'on' : ''}`} onClick={() => { setCat(o); setOpen(null); }}><span><i className={`sw o-${o}`} />{ORIGIN_LABEL[o]}</span><span>{whole(S.by[o])}</span><span>{pct(S.by[o])}%</span></button>)}
        <details className="lk-note ro-how"><summary>How acquisitions count</summary><p className="small">Each week, a starter’s points go to how he got onto this roster most recently before that week: the draft (rookie drafts and the 2026 supplemental draft), a trade, or free agency (waivers and free-agent adds). “Startup & other” is the original 2021 rosters moved into Sleeper and commissioner moves.</p></details>
      </div>
      <div className="sechead"><h2>{ORIGIN_LABEL[cat] === 'Draft' ? 'Drafted' : ORIGIN_LABEL[cat]} contributors</h2><button className="chip" onClick={() => setCmp(!cmp)}>{cmp ? 'Hide' : 'Compare all teams'}</button></div>
      {list.slice(0, n).map((p) => { const o = open === p.pid || (open == null && p === list[0]); return (
        <div key={p.pid} className={`card ro-p ${o ? 'open' : ''}`}>
          <button className="ro-p-h" onClick={() => setOpen(o ? '' : p.pid)} aria-expanded={o}><b>{playerName(players, p.pid)}</b><span>{whole(p.pts)} pts {o ? '▲' : '▼'}</span></button>
          {o && <div className="ro-p-b">
            <div className="lk-cards three"><div><span>{kindWord(p.since?.kind)}</span><b>{p.since ? (p.since.kind === 'draft' ? p.since.season : `${p.since.season}${p.since.leg ? ` W${p.since.leg}` : ''}`) : '—'}</b></div><div><span>Starts</span><b>{p.starts}</b></div><div><span>PPG</span><b>{whole(p.pts / Math.max(1, p.starts))}</b></div></div>
            {catTotal > 0 && <p className="ro-share">{playerName(players, p.pid).split(' ').slice(-1)[0]} scored {Math.round((p.pts / catTotal) * 100)}% of your {ORIGIN_LABEL[cat].toLowerCase()} players’ points.</p>}
            <Link to={`/explore/player/${p.pid}?tab=history`}>Player timeline ›</Link>
          </div>}
        </div>); })}
      {list.length > n && <button className="chip" onClick={() => setN(list.length)}>All {list.length} {ORIGIN_LABEL[cat].toLowerCase()} players ›</button>}
      {cmp && <div className="card mr-tbl" style={{ marginTop: 10 }}>
        <div className="mr-row head ro4"><span>Team</span><span>Draft</span><span>Trade</span><span>FA</span></div>
        {teams.map((t) => { const x = pointSources(wr, idx, t.rosterId, season, (w) => w <= upTo, posOk); const q = (o: Origin) => (x.total ? `${Math.round((x.by[o] / x.total) * 100)}%` : '—'); return <div key={t.rosterId} className={`mr-row ro4 ${t.rosterId === rid ? 'me' : ''}`}><span>{teamPeopleLabel(t.people)}</span><span>{q('draft')}</span><span>{q('trade')}</span><span>{q('fa')}</span></div>; })}
      </div>}
      <p className="muted small">Points are GLDL starter points from Sleeper lineups.</p>
    </>
  );
}

function Tenure({ idx, rid, ids, players, season }: { idx: ReturnType<typeof acquisitions>; rid: number; ids: string[]; players: P; season: string }) {
  const rows = ids.map((pid) => ({ pid, a: originAt(idx, pid, rid, season, 99) })).sort((x, y) => (x.a.event?.season ?? '0').localeCompare(y.a.event?.season ?? '0') || (x.a.event?.leg ?? 0) - (y.a.event?.leg ?? 0));
  const yrs = (e: typeof rows[number]['a']['event']) => (e ? Number(season) - Number(e.season) : null);
  return (
    <>
      <p className="muted small">Current roster, longest-held first.</p>
      <div className="card mr-tbl">
        <div className="mr-row head w"><span>Player</span><span>How</span><span>Since</span><span>Yrs</span></div>
        {rows.map(({ pid, a }) => <div key={pid} className="mr-row w"><Link to={`/explore/player/${pid}`}>{playerName(players, pid)} <small className="muted">{playerPositions(players, pid)[0] ?? ''}</small></Link><span className="small">{kindWord(a.event?.kind)}</span><span className="small">{a.event ? `${a.event.season}${a.event.leg ? ` W${a.event.leg}` : ''}` : 'startup'}</span><span>{yrs(a.event) ?? '—'}</span></div>)}
      </div>
    </>
  );
}

function FormerTab({ wr, events, rid, now, players, teams }: { wr: import('../lib/moves').WeekRoster[]; events: import('../lib/moves').MoveEvent[]; rid: number; now: string[]; players: P; teams: import('../lib/model').Team[] }) {
  const [n, setN] = useState(15);
  const list = formerPlayers(wr, events, rid, now).filter((f) => f.withUs + f.elsewhere > 0);
  const who = (r: number | null) => (r == null ? 'dropped' : `to ${teamPeopleLabel(teams.find((t) => t.rosterId === r)?.people ?? [])}`);
  return (
    <>
      <p className="muted small">Players who used to be on this roster: starter points here, and starter points on other GLDL teams after they left.</p>
      <div className="card mr-tbl">
        <div className="mr-row head w"><span>Player</span><span>Left</span><span>Here</span><span>After</span></div>
        {list.slice(0, n).map((f) => <div key={f.pid} className="mr-row w"><Link to={`/explore/player/${f.pid}`}>{playerName(players, f.pid)}</Link><span className="small">{f.left ? `${f.left.season} · ${f.left.kind === 'trade' ? 'traded' : ''} ${who(f.to)}` : '—'}</span><span>{whole(f.withUs)}</span><span className={f.elsewhere > f.withUs ? 'down' : ''}>{whole(f.elsewhere)}</span></div>)}
      </div>
      {list.length > n && <button className="chip" onClick={() => setN(list.length)}>Show all {list.length}</button>}
    </>
  );
}

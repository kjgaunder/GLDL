import { pickLabel } from '../lib/moves';
import { liveParams } from '../lib/query';
// Still on the board: for every GLDL draft pick, the players taken right after it and how they turned out,
// by today's value, GLDL points since the draft, or weeks started. Then by drafter, and by round.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { usePickRows } from './DraftHindsight';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { byManager, metricOf, redraftRound, review, type BoardPick, type Metric, type Window } from '../lib/stillOnBoard';
import { usePageTab, PLink, useParamKey, useResetParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { whole } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';

const pl = (r: { round: number; slot: number }) => `${pickLabel(r)}`;
const METRICS: [Metric, string][] = [['value', 'Current value'], ['rookie', 'Rookie points'], ['points', 'GLDL points'], ['starts', 'Starts']];
const WINDOWS: [Window, string][] = [['3', 'Next 3 picks'], ['5', 'Next 5 picks'], ['10', 'Next 10 picks'], ['round', 'Rest of the round'], ['all', 'Rest of the draft']];
const fmt = (m: Metric, v: number | null) => (v == null ? '—' : m === 'value' ? Math.round(v).toLocaleString() : m === 'points' || m === 'rookie' ? whole(v) : String(v));
const UNIT: Record<Metric, string> = { value: 'Value', rookie: 'Rookie pts', points: 'Points', starts: 'Starts' };
const signed = (m: Metric, v: number | null) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(m, Math.abs(v))}`);
const NOTE: Record<Metric, string> = {
  value: 'Values are today’s rankings, which nobody knew on draft day. Kickers and defenses have no rating and show “—”.',
  rookie: 'NFL fantasy points in the draft year’s regular season, scored with that season’s GLDL settings (from Sleeper stats). The current season is so far.',
  points: 'Every point the player has scored on any GLDL roster since the draft, starting or not.',
  starts: 'Weeks the player was in a GLDL starting lineup since the draft, for any team.',
};

export default function StillOnBoard() {
  const V = usePickRows();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'review', label: 'Pick review' }, { key: 'manager', label: 'By manager' }, { key: 'round', label: 'By round' }]);
  // its filters get their own names on the Draft history page, which also hosts the Pick trail (same filter names)
  const K = useParamKey();
  const reset = useResetParams(K);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(K(k)); else n.set(K(k), v); return n; }, { replace: true });
  const metric = (sp.get(K('by')) as Metric) || 'value';
  const win = (sp.get(K('win')) as Window) || '3';
  const wr = V.moves.data?.wr;
  const draftSeasons = useMemo(() => [...new Set(V.rows.map((r) => r.season))], [V.rows]);
  const rookieStats = useAsync(() => (metric === 'rookie' ? Promise.all(draftSeasons.map((s) => sleeper.seasonStats(s).then((r) => [s, r.data ?? []] as const).catch(() => [s, null] as const))) : Promise.resolve([])), [metric, draftSeasons.join(',')]);
  const rookieOf = useMemo(() => {
    const m = new Map<string, number>();
    for (const [s, list] of rookieStats.data ?? []) {
      if (!list) continue;
      m.set(`loaded|${s}`, 1); // a season that loaded: no stat line there means he didn't record any points
      const sc = (V.all.data?.seasons.find((x) => x.season === s) ?? V.cur)?.league.scoring_settings ?? {};
      for (const x of list) m.set(`${x.player_id}|${s}`, fantasyPoints(x.stats, sc));
    }
    return m;
  }, [rookieStats.data, V.all.data, V.cur]);
  const picks = useMemo<BoardPick[]>(() => {
    if (!wr) return [];
    const starts = new Map<string, number>();
    for (const w of wr) for (const p of w.starters) if (p) starts.set(`${p}|${w.season}`, (starts.get(`${p}|${w.season}`) ?? 0) + 1);
    const seasons = [...new Set(wr.map((w) => w.season))];
    return V.rows.filter((r) => r.round > 0).map((r) => ({ id: r.e.id, pid: r.pid, season: r.season, round: r.round, slot: r.slot, pickNo: r.pickNo, people: r.people, value: r.value, rookie: rookieOf.get(`${r.pid}|${r.season}`) ?? (rookieOf.has(`loaded|${r.season}`) ? 0 : null), points: r.total, starts: seasons.filter((s) => s >= r.season).reduce((t, s) => t + (starts.get(`${r.pid}|${s}`) ?? 0), 0), specialist: r.specialist }));
  }, [V.rows, wr, rookieOf]);
  if (V.moves.error && !V.moves.data) return <><Head /><div className="card empty">Draft history from Sleeper didn’t load, so this page can’t be shown right now.</div></>;
  if (!V.all.data || !wr) return <><Head /><DataStatus states={[V.all, V.moves]} /><Skeleton rows={4} h={60} /></>;
  const drafts = [...new Set(picks.map((r) => r.season))].sort().reverse();
  if (!drafts.length) return <><Head />{bar}<div className="card empty">No draft picks recorded from Sleeper yet.</div></>;
  const season = sp.get(K('draft')) ?? drafts[0];
  const draft = picks.filter((r) => r.season === season);
  const rounds = [...new Set(draft.map((r) => r.round))].sort((a, b) => a - b);
  const round = Number(sp.get(K('round')) ?? rounds[0]);
  const inRound = draft.filter((r) => r.round === round).sort((a, b) => a.slot - b.slot);
  const pick = inRound.find((r) => pl(r) === sp.get(K('pick'))) ?? inRound.find((r) => me && r.people.includes(me)) ?? inRound[0];
  const players = V.players.data;
  return (
    <>
      <Head />
      <DataStatus states={[V.all, V.moves]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Draft" value={season} onChange={(e) => reset({ draft: e.target.value, tab, by: metric, win, round: null, pick: null })}>{drafts.map((d) => <option key={d} value={d}>Draft {d}</option>)}</select>
        {tab !== 'manager' && <select aria-label="Round" value={round} onChange={(e) => { set('round', e.target.value); set('pick', null); }}>{rounds.map((r) => <option key={r} value={r}>Round {r}</option>)}</select>}
        {tab === 'review' && pick && <select aria-label="Pick" value={pl(pick)} onChange={(e) => set('pick', e.target.value)}>{inRound.map((r) => <option key={r.id} value={pl(r)}>Pick {pl(r)} · {playerName(players, r.pid)}</option>)}</select>}
        {tab !== 'round' && <select aria-label="Compare with" value={win} onChange={(e) => set('win', e.target.value)}>{WINDOWS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
      </div>
      <div className="sob-metric"><span>Compare by</span><div className="seg">{METRICS.map(([k, l]) => <button key={k} className={metric === k ? 'on' : ''} aria-pressed={metric === k} onClick={() => set('by', k)}>{l}</button>)}</div></div>
      {tab === 'review' && pick && <PickReview draft={draft} pick={pick} m={metric} w={win} players={players} />}
      {tab === 'manager' && <ByManager draft={draft} m={metric} w={win} players={players} me={me} />}
      {tab === 'round' && <ByRound round={inRound} m={metric} players={players} />}
      <p className="small muted">{NOTE[metric]}{metric === 'value' && <> Values: the site’s RosterAudit-based ratings (see Trade lab → How it works).</>}</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/draft">Draft Central</Link></div><h1>Still on the board</h1></div></div>; }
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
const Pos = ({ players, pid }: { players: Pl; pid: string }) => { const p = playerPositions(players, pid)[0] ?? (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : '?'); return <span className={`pos ${p}`}>{p}</span>; };

function PickReview({ draft, pick, m, w, players }: { draft: BoardPick[]; pick: BoardPick; m: Metric; w: Window; players: Pl }) {
  const [sp] = useSearchParams();
  // the Pick trail is another part of Draft history: open its draft board there, keeping this part's own filters
  const trailHref = (p: BoardPick) => { const n = new URLSearchParams(sp); n.set('draft', p.season); n.set('round', String(p.round)); n.set('trail-tab', 'results'); n.set('tab', 'history'); n.set('part', 'trail'); return `/draft?${n.toString()}`; };
  const [sort, setSort] = useState<'pick' | 'metric'>('pick');
  const [open, setOpen] = useState<string | null>(null);
  const r = review(draft, pick, m, w);
  const mine = metricOf(pick, m);
  const later = sort === 'pick' ? r.later : [...r.later].sort((a, b) => (metricOf(b, m) ?? -Infinity) - (metricOf(a, m) ?? -Infinity));
  const show = open ? r.later.find((x) => x.id === open) ?? null : r.gap != null && r.gap > 0 ? r.best : null;
  const sv = show ? metricOf(show, m) : null;
  return (
    <>
      <h2 className="ww-h">{teamPeopleLabel(pick.people)} chose</h2>
      <div className="card sob-pick"><b className="sob-no">{pl(pick)}</b><div><Link to={`/explore/player/${pick.pid}`}><b>{playerName(players, pick.pid)}</b></Link> <Pos players={players} pid={pick.pid} /><div className="small">{UNIT[m]} <b className="sob-v">{fmt(m, mine)}</b></div></div></div>
      {!r.later.length ? <div className="card empty">This was the last pick of the draft, so nobody was left on the board.</div> : <>
        <div className="sob-h"><h2 className="ww-h">Who was available?</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'pick' | 'metric')}><option value="pick">Sort by pick</option><option value="metric">Sort by {UNIT[m].toLowerCase()}</option></select></div>
        <p className={`sob-say ${r.gap != null && r.gap > 0 ? 'need' : 'ok'}`}>{mine == null ? `${playerName(players, pick.pid)} has no ${m === 'value' ? 'rating' : 'number'} to compare.` : r.better === 0 ? `Nobody in this window has done better than ${playerName(players, pick.pid)}. Good pick.` : `${r.better} of the next ${r.later.length} pick${r.later.length === 1 ? '' : 's'} ${r.better === 1 ? 'has' : 'have'} done better so far.`}</p>
        <div className="card sob-table" role="table">
          <div className="sob-row hd" role="row"><span>Pick</span><span>Player</span><span>{UNIT[m]}</span><span>Gap</span></div>
          {later.map((x) => { const v = metricOf(x, m); const gap = v != null && mine != null ? v - mine : null; return (
            <button key={x.id} role="row" className={`sob-row ${r.best === x && (r.gap ?? 0) > 0 ? 'best' : ''} ${show === x ? 'sel' : ''}`} onClick={() => setOpen(open === x.id ? null : x.id)}>
              <span>{pl(x)}</span><span><b>{playerName(players, x.pid)}</b> <Pos players={players} pid={x.pid} /></span><span>{fmt(m, v)}</span><span className={gap == null ? '' : gap > 0 ? 'up' : gap < 0 ? 'down' : ''}>{signed(m, gap)}</span>
            </button>); })}
        </div>
        {show && <div className="card sob-detail">
          <h3><PLink pid={show.pid} players={players} /> <Pos players={players} pid={show.pid} /></h3>
          <p>Drafted by {teamPeopleLabel(show.people)} at {pl(show)}</p>
          <p>{show.pickNo - pick.pickNo === 1 ? 'One pick' : `${show.pickNo - pick.pickNo} picks`} later{sv != null && mine != null && mine > 0 ? ` · ${Math.abs(Math.round(((sv - mine) / mine) * 100))}% ${sv >= mine ? 'more' : 'less'} ${m === 'value' ? 'value today' : m === 'starts' ? 'starts' : UNIT[m].replace('pts', 'points')}` : ''}</p>
          <p><Link to={`/compare?tab=players&p=${pick.pid},${show.pid}`}>Compare the two players ›</Link></p>
        </div>}
      </>}
      <p><Link to={trailHref(pick)}>View the full draft board ›</Link></p>
    </>
  );
}

function ByManager({ draft, m, w, players, me }: { draft: BoardPick[]; m: Metric; w: Window; players: Pl; me: string | null }) {
  const rows = byManager(draft, m, w);
  const [open, setOpen] = useState<string | null>(rows.find((x) => me && x.people.includes(me))?.key ?? null);
  const max = Math.max(1, ...rows.map((x) => x.missed));
  return (
    <>
      <h2 className="ww-h">Who left the most on the board?</h2>
      <p className="small muted">For each pick, the best player taken in the window after it. “Left on the board” adds up how much better those players turned out.</p>
      <div className="sob-mgr">
        {rows.map((x) => (
          <div key={x.key} className={`card ${open === x.key ? 'open' : ''}`}>
            <button className="sob-mh" onClick={() => setOpen(open === x.key ? null : x.key)} aria-expanded={open === x.key}>
              <b>{teamPeopleLabel(x.people)}</b><span className="sob-bar"><i style={{ width: `${(x.missed / max) * 100}%` }} /></span><em>{fmt(m, x.missed)}</em>
            </button>
            {open === x.key && <div className="sob-mb">
              <p>{x.picks} pick{x.picks === 1 ? '' : 's'} · {x.compared ? <>{x.kept} held up, {x.beaten} had someone better still there</> : 'nothing to compare yet'}</p>
              {x.worst && <p><span className="tag"> Biggest miss</span> {pl(x.worst.pick)} {playerName(players, x.worst.pick.pid)} — {playerName(players, x.worst.best!.pid)} went {pl(x.worst.best!)} ({signed(m, x.worst.gap)})</p>}
              {x.bestCall && <p><span className="tag"> Best call</span> {pl(x.bestCall.pick)} {playerName(players, x.bestCall.pick.pid)}, ahead of everyone in the window by {fmt(m, -(x.bestCall.gap ?? 0))}</p>}
            </div>}
          </div>
        ))}
      </div>
    </>
  );
}

function ByRound({ round, m, players }: { round: BoardPick[]; m: Metric; players: Pl }) {
  const rr = redraftRound(round, m);
  const steal = rr.filter((x) => x.moved != null).sort((a, b) => b.moved! - a.moved!)[0];
  return (
    <>
      <h2 className="ww-h">Round {round[0]?.round} redrafted</h2>
      {steal && steal.moved! > 0 && <p className="sob-say ok"><b>Steal of the round:</b> {playerName(players, steal.p.pid)} went {pl(steal.p)} and would go {steal.would === 1 ? 'first' : `No. ${steal.would}`} today ({teamPeopleLabel(steal.p.people)}).</p>}
      <div className="card sob-table" role="table">
        <div className="sob-row hd four" role="row"><span>Pick</span><span>Player</span><span>{UNIT[m]}</span><span>Redraft</span></div>
        {rr.map(({ p, would, moved }) => (
          <div key={p.id} role="row" className="sob-row four"><span>{pl(p)}</span><span><b>{playerName(players, p.pid)}</b> <Pos players={players} pid={p.pid} /><small>{teamPeopleLabel(p.people)}</small></span><span>{fmt(m, metricOf(p, m))}</span><span className={moved == null ? '' : moved > 0 ? 'up' : moved < 0 ? 'down' : ''}>{would == null ? '—' : `${p.round}.${String(would).padStart(2, '0')}${moved ? ` (${moved > 0 ? '▲' : '▼'}${Math.abs(moved)})` : ''}`}</span></div>
        ))}
      </div>
    </>
  );
}

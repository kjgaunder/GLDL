// Weekly picks (Dec 2026): pick the winner of every GLDL game before the week's first NFL kickoff. Picks stay hidden
// until the lock, then everyone's show; the season leaderboard counts correct picks once games are final.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAuth } from '../lib/auth';
import { backendReady, type PickLock, type SeasonPick, type WeekPicks } from '../lib/backend';
import { isFixtureMode } from '../lib/fixtures';
import { useMyPerson } from '../lib/gameday';
import { personById, type PersonId } from '../data/league';
import { lastSeasonWeek, teamPeopleLabel, type Game } from '../lib/model';
import { chalkScore, dbPicks, firstKickoffs, gameKey, pickBoard, pickRecords, previewPicks, upsetOf, weekGames, weekScores, winnerOf, type PickStore } from '../lib/picks';
import { useAll } from './exploreData';
import { ShareButton } from '../components/ShareButton';
import { ordinal } from '../lib/format';
import { scoreLine } from '../lib/format';
import { fmtLong, relTime } from '../lib/time';
import { DataStatus } from '../components/ui';
import { Fold, Skeleton } from '../components/kit';
import { NotConnected } from './Owners';
import { api } from '../lib/backend';

export default function Picks() {
  const { current, games } = useLeague();
  const { member, official } = useAuth();
  const [myPerson] = useMyPerson();
  const preview = isFixtureMode();
  const me = preview ? (myPerson ? { person: myPerson, name: personById(myPerson as PersonId)?.name ?? myPerson } : null) : member ? { person: member.person_id, name: member.display_name } : null;
  const store: PickStore = useMemo(() => (preview ? previewPicks(me) : dbPicks), [preview, me?.person]); // eslint-disable-line react-hooks/exhaustive-deps
  const season = current.data?.season;
  const all = useMemo(() => (games.data?.games ?? []).filter((g) => g.season === season), [games.data, season]);
  const last = current.data ? lastSeasonWeek(current.data.league, current.data.season) : 17;
  const weeks = useMemo(() => [...new Set(all.map((g) => g.weeks[0]))].filter((w) => w <= last).sort((a, b) => a - b), [all, last]);
  // the week to pick: the first one that isn't over, else the last one played
  const open = weeks.find((w) => weekGames(all, season ?? '', w).some((g) => !g.final)) ?? weeks[weeks.length - 1];
  const [sp, setSp] = useSearchParams();
  const week = Number(sp.get('w')) || open;
  const [locks, setLocks] = useState<PickLock[] | null>(null);
  const [wp, setWp] = useState<WeekPicks | null>(null);
  const [sea, setSea] = useState<SeasonPick[] | null>(null);
  const [err, setErr] = useState<string>();
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  // keep the chosen week's chip in view in the sideways-scrolling row (phones), without moving the page
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = chips.current, c = el?.querySelector<HTMLElement>('[aria-selected="true"]'); if (el && c) el.scrollLeft = c.offsetLeft - el.offsetLeft - (el.clientWidth - c.clientWidth) / 2; }, [week, weeks.length]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!season || (!preview && !backendReady)) return; store.locks(season).then(setLocks, (e: Error) => { setLocks([]); setErr(missing(e)); }); }, [season, store, tick, preview]);
  useEffect(() => { if (!season || !week || (!preview && !backendReady)) return; setWp(null); store.week(season, week).then(setWp, (e: Error) => setErr(missing(e))); }, [season, week, store, tick, preview]);
  useEffect(() => { if (!season || (!preview && !backendReady)) return; store.season(season).then(setSea, () => setSea([])); }, [season, store, tick, preview]);

  if (!preview && !backendReady) return <><Head /><NotConnected what="Weekly picks" /></>;
  if (!current.data || !games.data) return <><Head states={[current, games]} /><Skeleton rows={5} /></>;
  if (!weeks.length) return <><Head /><div className="empty">No GLDL games are on the schedule yet. Picks open once Sleeper posts the season’s matchups.</div></>;

  const lock = locks?.find((l) => l.week === week);
  const lockAt = preview ? null : wp?.lock_at ?? lock?.lock_at ?? null;
  const locked = !preview && (wp?.locked ?? (lockAt ? Date.parse(lockAt) <= now : false));
  const list = weekGames(all, season!, week);
  const mine = new Map((wp?.picks ?? []).filter((p) => p.mine).map((p) => [p.game, p.pick]));
  const canPick = !!me && !locked && (preview || !!lockAt) && list.some((g) => !g.final);
  const choose = async (g: Game, rid: number) => {
    if (!canPick) return;
    const k = gameKey(g); const next = mine.get(k) === rid ? null : rid;
    setWp((x) => x && ({ ...x, picks: [...x.picks.filter((p) => !(p.mine && p.game === k)), ...(next == null ? [] : [{ person_id: me!.person, name: me!.name, game: k, pick: next, mine: true }])] }));
    try { await store.submit(season!, week, k, next); } catch (e) { setErr((e as Error).message); }
    setTick((t) => t + 1);
  };
  const board = sea ? pickBoard(sea, all, season!) : null;
  // weeks to show: the open one, the one asked for, and every week that had picks (a lock or saved picks)
  const shown = [...new Set([open, week, ...(locks ?? []).map((l) => l.week), ...(sea ?? []).map((p) => p.week)])].filter((w) => weeks.includes(w)).sort((a, b) => a - b);
  const ws = locked || preview ? weekScores(wp?.picks ?? [], list) : null;
  const mineScore = ws?.rows.find((r) => r.person === me?.person);
  const weekRank = mineScore && ws ? 1 + ws.rows.filter((r) => r.right > mineScore.right).length : 0;
  const upset = locked && ws?.done ? upsetOf(wp?.picks ?? [], list) : null;
  const chalk = sea?.length ? chalkScore(all, season!, sea.map((p) => p.week)) : null;
  const picked = list.filter((g) => mine.has(gameKey(g))).length;
  return (
    <>
      <Head states={[current, games]} />
      {preview && <div className="notice info">Preview: picks here are saved only in this browser, and the kickoff lock isn’t used. On the league site, picks save to the league database and lock at the week’s first NFL kickoff.</div>}
      <div className="chips pk-weeks" role="tablist" aria-label="Week" ref={chips}>{shown.map((w) => <button key={w} role="tab" aria-selected={w === week} className={`chip ${w === week ? 'on' : ''}`} onClick={() => setSp((p) => { const n = new URLSearchParams(p); if (w === open) n.delete('w'); else n.set('w', String(w)); return n; }, { replace: true })}>Week {w}</button>)}</div>
      <section className="pk-hero">
        <div>
          <h2>Week {week} picks</h2>
          <p className="pk-lock">{preview ? 'No lock in the preview.' : lockAt ? (locked ? <>Locked at kickoff, {fmtLong(new Date(lockAt))}. Everyone’s picks are below.</> : <>Locks at kickoff: <b>{fmtLong(new Date(lockAt))}</b> ({relTime(new Date(now), new Date(lockAt))}).</>) : <>This week’s lock time isn’t set yet. The site sets it on its own from the NFL schedule a few times a day.</>}</p>
          {!preview && !lockAt && official && <SetLock season={season!} week={week} done={() => setTick((t) => t + 1)} />}
          {upset && <p className="pk-upset">Upset of the week: only {upset.count} of {upset.total} picked {upset.side.teamName}.</p>}
          {ws?.done && mineScore && mineScore.decided > 0 && <div className="pk-share"><ShareButton label="Share my week" make={() => ({ kicker: `GLDL weekly picks · ${season} Week ${week}`, title: `${mineScore.right} of ${mineScore.decided} right`, stats: [{ value: `${mineScore.right}/${mineScore.decided}`, label: 'right' }, ...(weekRank && ws.rows.length > 1 ? [{ value: ordinal(weekRank), label: `of ${ws.rows.length} this week` }] : [])], file: `GLDL picks ${season} week ${week}` })} /></div>}
        </div>
        <div className="pk-me">{me ? (list.length ? (mineScore && mineScore.decided > 0
          ? <><b>{mineScore.right}</b> of {mineScore.decided} right{ws!.best.length > 0 && <small>{ws!.done ? 'Best this week' : 'Leading'}: {ws!.best.map((r) => r.name).join(' and ')} ({ws!.top})</small>}</>
          : locked && !mineScore ? <>You didn’t pick this week{ws && ws.best.length > 0 && <small>{ws.done ? 'Best this week' : 'Leading'}: {ws.best.map((r) => r.name).join(' and ')} ({ws.top})</small>}</>
          : <><b>{picked}</b> of {list.length} picked{!locked && wp && wp.pickers > 0 && <small>{wp.pickers} owner{wp.pickers === 1 ? '' : 's'} picked so far</small>}</>) : null)
          : <>{preview ? <>Choose your team with <b>My team</b> at the top to try it.</> : <><Link to="/signin">Sign in</Link> to make picks.</>}</>}</div>
      </section>
      {err && <div className="notice" role="status">{err}</div>}
      {!wp && !err ? <Skeleton rows={4} /> : <div className="pk-games">{list.map((g) => <PickGame key={g.id} g={g} mine={mine.get(gameKey(g))} locked={locked} picks={wp?.picks ?? []} canPick={canPick} choose={choose} />)}</div>}
      <section className="pk-board-wrap">
        <h2 className="ww-h">{season} leaderboard</h2>
        {!board ? <Skeleton rows={3} /> : !board.length ? <p className="muted">No locked picks yet{preview ? ' in this browser' : ''}. The leaderboard starts once a week locks and its games finish.</p> : (
          <table className="tbl pk-board"><thead><tr><th>#</th><th>Owner</th><th className="num">Right</th><th className="num">Decided</th><th className="num">Hit rate</th><th>Best week</th></tr></thead>
            <tbody>{board.map((r) => <tr key={r.person} className={r.person === me?.person ? 'me' : ''}><td>{r.rank}</td><td><Link to={`/explore/manager/${r.person}`}>{r.name}</Link></td><td className="num"><b>{r.right}</b></td><td className="num">{r.decided}</td><td className="num">{r.decided ? `${Math.round((100 * r.right) / r.decided)}%` : '—'}</td><td>{r.best ? `Week ${r.best.week} (${r.best.right})` : '—'}</td></tr>)}</tbody></table>
        )}
        {chalk && chalk.decided > 0 && <p className="pk-chalk">For comparison, always picking the team with the better record would have gone <b>{chalk.right} for {chalk.decided}</b> ({Math.round((100 * chalk.right) / chalk.decided)}%) on the same weeks.</p>}
      </section>
      {sea && season && <PickRecords season={season} sea={sea} games={all} store={store} tick={tick} />}
      <Fold>{'How picks work: pick the winner of every GLDL game in the week, playoff and Toilet Bowl games included. You can change picks until the week’s first NFL kickoff; then they lock and everyone’s picks show. A pick counts once its game is final; a tied game counts for no one. The leaderboard ranks correct picks, and the same number right from fewer decided games ranks higher. Officials can move a lock time in the Official panel.'}</Fold>
    </>
  );
}

const missing = (e: Error) => (/does not exist|schema cache|404/i.test(e.message) ? 'Weekly picks need the league database update (update 8). A League Official runs it once in Supabase.' : e.message);

function Head({ states = [] }: { states?: Parameters<typeof DataStatus>[0]['states'] }) {
  return <>
    <div className="pagehead"><div><div className="eyebrow">Things to do</div><h1>Weekly picks</h1></div>{states.length > 0 && <DataStatus states={states} />}</div>
    <p className="purpose">Pick the winner of every GLDL game before kickoff, then see how everyone picked and who leads the season.</p>
  </>;
}

function PickGame({ g, mine, locked, picks, canPick, choose }: { g: Game; mine?: number; locked: boolean; picks: WeekPicks['picks']; canPick: boolean; choose: (g: Game, rid: number) => void }) {
  const k = gameKey(g); const win = winnerOf(g);
  const started = g.state === 'live' || g.final;
  const sc = started ? scoreLine(g.a.points, g.b.points) : null;
  const who = (rid: number) => picks.filter((p) => p.game === k && p.pick === rid);
  const side = (s: Game['a'], pts?: string) => {
    const on = mine === s.rosterId, n = who(s.rosterId);
    const res = win == null || mine !== s.rosterId ? '' : win === s.rosterId ? ' right' : ' wrong';
    return <button className={`pk-side${on ? ' on' : ''}${win === s.rosterId ? ' won' : ''}${res}`} aria-pressed={on} disabled={!canPick || g.final} onClick={() => choose(g, s.rosterId)}>
      <span className="pk-tn">{s.teamName}</span>
      <span className="pk-pp">{teamPeopleLabel(s.people)}</span>
      {pts && <span className="pk-pts">{pts}</span>}
      {locked && <span className="pk-n">{n.length} pick{n.length === 1 ? '' : 's'}{n.length > 0 && <small>{n.map((p) => p.name.split(' ')[0]).join(', ')}</small>}</span>}
      {on && <span className="pk-mark">{res === ' right' ? 'Right' : res === ' wrong' ? 'Missed' : 'Your pick'}</span>}
    </button>;
  };
  return <div className="pk-game" role="group" aria-label={`${g.a.teamName} vs ${g.b.teamName}`}>
    {g.label && <div className="pk-label">{g.label}</div>}
    <div className="pk-row">{side(g.a, sc?.a)}<span className="pk-vs">{g.final ? 'Final' : g.state === 'live' ? 'Live' : 'vs'}</span>{side(g.b, sc?.b)}</div>
  </div>;
}

/** Officials: set this week's lock from the NFL schedule right now (it also happens on its own). */
function SetLock({ season, week, done }: { season: string; week: number; done: () => void }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string>();
  return <div className="pk-setlock">
    <button className="chip on" disabled={busy} onClick={async () => {
      setBusy(true); setMsg(undefined);
      try { const t = await firstKickoffs(season, [week]); if (!t.length) throw new Error('ESPN’s schedule didn’t answer. Set the time by hand in the Official panel → Weekly picks.'); await api.setPickLocks(season, t); done(); }
      catch (e) { setMsg((e as Error).message); }
      setBusy(false);
    }}>{busy ? 'Setting…' : 'Set it from the NFL schedule now'}</button>
    {msg && <span className="small"> {msg}</span>}
  </div>;
}

const FIRST_PICKS_SEASON = 2026; // weekly picks began with the 2026 season (database update 8)

/** All-time picks records: this season's picks plus every earlier season's (loaded only once there is more than one). */
function PickRecords({ season, sea, games, store, tick }: { season: string; sea: SeasonPick[]; games: Game[]; store: PickStore; tick: number }) {
  return Number(season) > FIRST_PICKS_SEASON ? <EarlierRecords season={season} sea={sea} games={games} store={store} tick={tick} /> : <RecordsView seasons={[{ season, picks: sea }]} games={games} multi={false} />;
}
function EarlierRecords({ season, sea, games, store, tick }: { season: string; sea: SeasonPick[]; games: Game[]; store: PickStore; tick: number }) {
  const earlier = useMemo(() => Array.from({ length: Number(season) - FIRST_PICKS_SEASON }, (_, i) => String(FIRST_PICKS_SEASON + i)), [season]);
  const all = useAll();
  const [old, setOld] = useState<{ season: string; picks: SeasonPick[] }[]>([]);
  useEffect(() => { Promise.all(earlier.map((s) => store.season(s).then((picks) => ({ season: s, picks }), () => ({ season: s, picks: [] as SeasonPick[] })))).then(setOld); }, [earlier, store, tick]);
  return <RecordsView seasons={[...old, { season, picks: sea }]} games={[...(all.data?.games ?? []).filter((g) => g.season !== season), ...games]} multi />;
}
function RecordsView({ seasons, games, multi }: { seasons: { season: string; picks: SeasonPick[] }[]; games: Game[]; multi: boolean }) {
  const recs = pickRecords(seasons, games);
  if (!recs.length) return null;
  return (
    <section className="pk-records">
      <h2 className="ww-h">Picks records</h2>
      <div className="pk-rec-grid">{recs.map((r) => (
        <div key={r.label} className="pk-rec"><span className="pk-rec-l">{r.label}</span><b>{r.value}</b><span className="small">{r.unit}</span>
          <span className="pk-rec-who">{r.who.slice(0, 3).map((w, i) => <span key={w.person + (w.when ?? '') + i}>{i ? ', ' : ''}<Link to={`/explore/manager/${w.person}`}>{w.name}</Link>{w.when ? ` (${w.when})` : ''}</span>)}{r.who.length > 3 ? ` and ${r.who.length - 3} more` : ''}</span></div>
      ))}</div>
      <p className="small muted">{multi ? `Every season since ${FIRST_PICKS_SEASON}.` : `Weekly picks started in ${FIRST_PICKS_SEASON}, so these are this season’s records so far.`} Perfect weeks need at least three games; weekly wins go to the week’s top score, ties shared.</p>
    </section>
  );
}

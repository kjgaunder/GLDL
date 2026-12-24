import { recentForm, reviewLineup, type Review } from '../lib/lineupReview';
import { liveParams } from '../lib/query';
// Kickoff planner: late-swap tips for the flex spots, an auto-sub helper for questionable starters, and
// every starter and backup by kickoff. Suggestions only; lineups are set in Sleeper.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { usePlayers } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { arrived, settled, useAfter } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { kickoffs, type Kick } from '../lib/weather';
import { lineIndex } from '../lib/weekdata';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { autoSubsFor, backups, lateSwap, type Spot } from '../lib/kickoff';
import { rulesForSeason, ruleHref } from '../data/seasonRules';
import { usePageTab } from '../components/nav';
import { AutoSubHistory } from './AutoSubReview';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { num, whole } from '../lib/format';
import { issueSentence, kickOf, lineupIssues } from '../lib/lineupCheck';

const ZONES: [string, string][] = [['America/Detroit', 'Eastern time'], ['America/Chicago', 'Central time'], ['America/Denver', 'Mountain time'], ['America/Los_Angeles', 'Pacific time']];
const SLOT: Record<string, string> = { SUPER_FLEX: 'SF', REC_FLEX: 'WR/TE', WRRB_FLEX: 'WR/RB' };
const FLEXY = new Set(['FLEX', 'SUPER_FLEX', 'REC_FLEX', 'WRRB_FLEX']);
const QUESTION = new Set(['Questionable', 'Doubtful', 'Out', 'IR', 'Sus', 'Suspended']);

export default function KickoffPlanner() {
  const { current, games, week } = useLeague();
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'review', label: 'Review my lineup' }, { key: 'flex', label: 'Flex spots' }, { key: 'subs', label: 'Auto-subs' }, { key: 'late', label: 'Late games' }, { key: 'saves', label: 'Past saves' }, { key: 'totals', label: 'League totals' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const cur = current.data;
  const season = cur?.season ?? '';
  const wk = Number(sp.get('week') ?? Math.max(1, Math.min(week, 18)));
  const tz = sp.get('tz') ?? 'America/Detroit';
  const sched = useAfter(current, season, () => sleeper.schedule(season).then((r) => r.data).catch(() => []), [season]);
  const kicks = useAfter(sched, sched.data, () => kickoffs(season, wk, sched.data!), [season, wk, sched.data]);
  const proj = useAfter(current, season, () => sleeper.projections(season, wk).then((r) => r.data).catch(() => []), [season, wk]);
  if (!cur || !players.data || !arrived(games) || !settled(kicks)) return <><Head /><Skeleton rows={4} h={60} /></>;
  const ms = games.data?.raw[wk] ?? [];
  const team = cur.teams.find((t) => t.rosterId === Number(sp.get('team'))) ?? cur.teams.find((t) => me && t.people.includes(me)) ?? cur.teams[0];
  const m = ms.find((x) => x.roster_id === team.rosterId);
  const roster = cur.rosters.find((r) => r.roster_id === team.rosterId);
  const slots = (cur.league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s));
  const starters = (m?.starters ?? []);
  const spots: Spot[] = starters.map((pid, i) => ({ slot: slots[i], pid })).filter((x) => x.pid && x.pid !== '0');
  const bench = (m?.players ?? roster?.players ?? []).filter((p) => !starters.includes(p) && !(roster?.reserve ?? []).includes(p));
  const teamOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? pid : players.data![pid]?.team ?? '');
  const kickBy = new Map<string, Kick>(); for (const k of kicks.data ?? []) { kickBy.set(k.home, k); kickBy.set(k.away, k); }
  const kick = (pid: string) => { const k = kickBy.get(teamOf(pid)); return k?.when ? Date.parse(k.when) : null; };
  const exact = (kicks.data ?? []).some((k) => k.source === 'espn');
  const posOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? ['DEF'] : playerPositions(players.data, pid));
  const when = (ms2: number | null) => (ms2 == null ? 'bye / no game' : exact ? new Date(ms2).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: tz }).replace(',', ' ·') : `${new Date(ms2).toLocaleString('en-US', { weekday: 'short', timeZone: tz })} · time TBD`);
  const nm = (pid: string) => playerName(players.data, pid);
  const P = proj.data ? lineIndex(proj.data, cur.league.scoring_settings ?? {}) : null;
  const projOf = (pid: string) => P?.get(pid)?.pts ?? null;
  const book = rulesForSeason(season).book;
  return (
    <>
      <Head><select aria-label="Week" value={wk} onChange={(e) => set('week', e.target.value)}>{Array.from({ length: 18 }, (_, i) => i + 1).filter((w) => w >= Math.max(1, week - 1)).map((w) => <option key={w} value={w}>Week {w}</option>)}</select></Head>
      <DataStatus states={[current, players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Team" value={team.rosterId} onChange={(e) => set('team', e.target.value)}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        <select aria-label="Time zone" value={tz} onChange={(e) => set('tz', e.target.value === 'America/Detroit' ? null : e.target.value)}>{ZONES.map(([z, l]) => <option key={z} value={z}>{l}</option>)}</select>
      </div>
      {spots.length > 0 && kicks.data && (() => {
        // the same lineup check Home shows, for the team picked here
        const issues = lineupIssues({ starters, slots, players: players.data!, kick: kickOf(kicks.data) });
        return issues.length ? <div className="notice ko-check" role="status"><b>Lineup check:</b> {issueSentence(issues, nm)} <a href={`https://sleeper.com/leagues/${cur.leagueId}`} target="_blank" rel="noreferrer">Fix it in Sleeper ↗</a></div> : null;
      })()}
      {!exact && kicks.data && <p className="notice small">ESPN’s kickoff times didn’t load; Sleeper only gives dates, so only the day is shown and the order within a day may be off.</p>}
      {tab === 'saves' || tab === 'totals' ? <AutoSubHistory mode={tab} /> : !spots.length ? <div className="card empty">Sleeper doesn’t have a Week {wk} lineup for {teamPeopleLabel(team.people)} yet. Set one in Sleeper, then come back.</div>
        : tab === 'review' ? <ReviewTab R={reviewLineup({ spots, bench, posOf, projOf, statusOf: (pid) => players.data![pid]?.injury_status ?? null, kick, formOf: recentForm(games.data?.raw, wk), now: Date.now() })} nm={nm} posOf={posOf} when={when} opp={(pid) => { const t = teamOf(pid), k = kickBy.get(t); return k ? (k.home === t ? `vs ${k.away}` : `at ${k.home}`) : ''; }} hasProj={!!P} week={wk} sleeper={`https://sleeper.com/leagues/${cur.leagueId}`} />
        : tab === 'flex' ? <Flex spots={spots} bench={bench} posOf={posOf} kick={kick} when={when} nm={nm} />
        : tab === 'subs' ? <Subs spots={spots} bench={bench} posOf={posOf} kick={kick} when={when} nm={nm} players={players.data} projOf={projOf} allowed={autoSubsFor(book)} rule={book === '2026' ? 'F3' : 'D4'} book={book} />
        : <Late spots={spots} bench={bench} kick={kick} when={when} nm={nm} posOf={posOf} />}
      {/* the review comes first now (4.3); Sleeper is where the lineup is changed, so its link closes the review itself */}
      {tab !== 'review' && <Link className="ww-sleeper blue" to="/kickoff">Review my lineup ›</Link>}
      <p className="muted small center">Suggestions only. Each player locks when his game kicks off. Kickoffs: {exact ? 'ESPN (unofficial)' : 'Sleeper dates'}.</p>
    </>
  );
}

function Head({ children }: { children?: React.ReactNode }) { return <div className="pagehead"><div><div className="eyebrow"><Link to="/players">Players</Link></div><h1>Kickoff planner</h1></div><div className="pp-sel" style={{ margin: 0 }}>{children}</div></div>; }

type F = { spots: Spot[]; bench: string[]; posOf: (p: string) => string[]; kick: (p: string) => number | null; when: (t: number | null) => string; nm: (p: string) => string };

function Flex({ spots, bench, posOf, kick, when, nm }: F) {
  const [why, setWhy] = useState(true);
  const best = lateSwap(spots, posOf, kick);
  const changed = best.map((b, i) => ({ slot: b.slot, cur: spots[i].pid, sug: b.pid })).filter((x) => x.cur !== x.sug);
  const flexSpots = best.filter((s) => FLEXY.has(s.slot));
  const last = (p: string) => nm(p).split(' ').slice(-1)[0];
  const early = changed.length ? [...changed].sort((a, b) => (kick(a.cur) ?? 0) - (kick(b.cur) ?? 0)).find((c) => FLEXY.has(c.slot)) : null;
  const flexOne = flexSpots.sort((a, b) => (kick(a.pid) ?? 0) - (kick(b.pid) ?? 0))[0];
  const bk = flexOne ? backups(bench, flexOne.slot, posOf, kick, kick(flexOne.pid)) : [];
  const timeline: [number | null, string][] = [];
  if (changed.length) for (const c of changed.filter((x) => !FLEXY.has(x.slot))) timeline.push([kick(c.sug), `${nm(c.sug)} locks at ${SLOT[c.slot] ?? c.slot}.`]);
  if (flexOne) timeline.push([kick(flexOne.pid), `If ${last(flexOne.pid)} sits, start a later ${(posOf(flexOne.pid)[0] === 'QB' ? 'QB, RB, WR or TE' : 'RB, WR or TE')} in ${SLOT[flexOne.slot] ?? flexOne.slot}.`]);
  if (bk.length) timeline.push([kick(bk[0]), `Last available backup (${nm(bk[0])}) kicks off.`]);
  timeline.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
  return (
    <>
      <h2 className="ww-h">Keep a late swap open</h2>
      <div className={`ww-need ${changed.length ? '' : 'ok'}`}>{changed.length ? <span>{early ? `Your early ${posOf(early.cur)[0] ?? 'player'} (${nm(early.cur)}) is in ${SLOT[early.slot] ?? early.slot}. Move him before ${when(kick(early.cur))} kickoff.` : 'A few spots could be rearranged so the flex holds a later game.'}</span> : <span>Your flex spots already hold your latest games. Nothing to move.</span>}</div>
      {changed.length > 0 && <>
        <h2 className="ww-h">Same starters, more options</h2>
        <div className="card mr-tbl"><div className="mr-row head ko"><span>Slot</span><span>Current</span><span>Suggested</span></div>
          {changed.map((c) => <div key={c.slot + c.cur} className="mr-row ko"><b>{SLOT[c.slot] ?? c.slot}</b><span>{nm(c.cur)}</span><span><b>{nm(c.sug)}</b></span></div>)}</div>
      </>}
      {timeline.length > 0 && <>
        <button className="linkbtn ko-why" onClick={() => setWhy(!why)}>{changed.length ? 'Why this works' : 'Your kickoff timeline'} {why ? '▲' : '▼'}</button>
        {why && <ol className="ko-time">{timeline.map(([t, s], i) => <li key={i}><b>{when(t)}</b><span>{s}</span></li>)}</ol>}
      </>}
      <div className="sechead"><h2>Eligible backups</h2><span className="muted small">for {flexOne ? `${SLOT[flexOne.slot] ?? flexOne.slot}, after ${last(flexOne.pid)}` : 'the flex'}</span></div>
      {bk.length ? <div className="card mr-tbl">{bk.map((p) => <div key={p} className="mr-row ko2"><b>{nm(p)}</b><span className="ko-pos">{posOf(p)[0]}</span><span>{when(kick(p))}</span></div>)}</div> : <div className="card empty">No bench player kicks off after your flex starter.</div>}
    </>
  );
}

function Subs({ spots, bench, posOf, kick, when, nm, players, projOf, allowed, rule, book }: F & { players: Record<string, import('../lib/sleeper').SPlayer>; projOf: (p: string) => number | null; allowed: number; rule: string; book: string }) {
  const hurt = spots.filter((s) => QUESTION.has(players[s.pid]?.injury_status ?? ''));
  const rows = hurt.map((s) => {
    const opts = backups(bench, s.slot, posOf, kick, null).filter((b) => !QUESTION.has(players[b]?.injury_status ?? '') || players[b]?.injury_status === 'Questionable');
    const later = opts.filter((b) => (kick(b) ?? 0) >= (kick(s.pid) ?? 0));
    const pick = [...(later.length ? later : opts)].sort((a, b) => (projOf(b) ?? -1) - (projOf(a) ?? -1))[0];
    return { s, pick, later: later.length > 0, opts };
  }).sort((a, b) => (kick(a.s.pid) ?? 0) - (kick(b.s.pid) ?? 0));
  return (
    <>
      <div className="ww-need"><b>{allowed} auto-sub{allowed === 1 ? '' : 's'} per week</b><span>Pick a bench player for a questionable starter in the Sleeper app (auto-subs can’t be set on the website). If the starter is ruled inactive, Sleeper swaps in the backup. Both must be set before either player’s game starts. <Link to={ruleHref(rule, book as never)}>Rule {rule} ›</Link></span></div>
      <h2 className="ww-h">Starters to cover</h2>
      {rows.length ? rows.map(({ s, pick, later }) => (
        <div key={s.pid} className="card ko-sub">
          <div className="ko-sub-h"><b>{nm(s.pid)}</b><span className="tag tent"> {players[s.pid]?.injury_status}</span><span className="muted small">{SLOT[s.slot] ?? s.slot} · {when(kick(s.pid))}</span></div>
          {pick ? <p>Best backup: <b>{nm(pick)}</b> ({posOf(pick)[0]}, {when(kick(pick))}{projOf(pick) != null ? `, ${whole(projOf(pick)!)} proj.` : ''}){!later && ' · kicks off earlier, so set it before his game'}.</p> : <p className="muted">No legal backup on the bench for this spot.</p>}
          {(() => { const ts = [kick(s.pid), pick ? kick(pick) : null].filter((x): x is number => x != null); return ts.length ? <p className="small muted">Set it before {when(Math.min(...ts))}.</p> : null; })()}
        </div>
      )) : <div className="card empty">None of your starters are listed questionable, doubtful or out right now.</div>}
      {rows.length > allowed && <p className="notice small">{rows.length} starters are listed but you only get {allowed}. Cover the ones most likely to sit, or swap the rest out yourself.</p>}
      <p className="muted small">Injury tags from Sleeper. The site can’t see which auto-subs you’ve already set; Sleeper doesn’t share them.</p>
    </>
  );
}

function Late({ spots, bench, kick, when, nm, posOf }: F) {
  const all = [...spots.map((s) => ({ pid: s.pid, slot: s.slot, start: true })), ...bench.map((p) => ({ pid: p, slot: 'BN', start: false }))].sort((a, b) => (kick(a.pid) ?? Infinity) - (kick(b.pid) ?? Infinity));
  const groups = new Map<string, typeof all>();
  for (const x of all) { const k = when(kick(x.pid)); groups.set(k, [...(groups.get(k) ?? []), x]); }
  const lastStart = [...spots].sort((a, b) => (kick(b.pid) ?? 0) - (kick(a.pid) ?? 0))[0];
  return (
    <>
      {lastStart && <div className="ww-need ok"><b>Your last starter: {nm(lastStart.pid)}</b><span>{when(kick(lastStart.pid))}. Until then, his spot can still change.</span></div>}
      {[...groups.entries()].map(([k, xs]) => <section key={k} className="card ko-late"><div className="ko-sub-h"><b>{k}</b><span className="muted small">{xs.filter((x) => x.start).length} starting · {xs.filter((x) => !x.start).length} bench</span></div>
        {xs.map((x) => <div key={x.pid} className={`ko-lrow ${x.start ? '' : 'bn'}`}><span>{x.start ? SLOT[x.slot] ?? x.slot : 'Bench'}</span><b>{nm(x.pid)}</b><em>{posOf(x.pid)[0]}</em></div>)}</section>)}
    </>
  );
}


const SLOT_NAME: Record<string, string> = { SUPER_FLEX: 'SFLX', FLEX: 'FLEX', REC_FLEX: 'W/T', WRRB_FLEX: 'W/R' };
const FLAG_TEXT: Record<string, string> = { out: 'Out', bye: 'No game', doubt: 'Questionable', swap: 'Bench option', locked: 'Locked' };
/** Review my lineup: every starter, then the bench, then the way to Sleeper. */
function ReviewTab({ R, nm, posOf, when, opp, hasProj, week, sleeper: url }: { R: Review; nm: (p: string) => string; posOf: (p: string) => string[]; when: (ms: number | null) => string; opp: (p: string) => string; hasProj: boolean; week: number; sleeper: string }) {
  const line = (x: { pid: string; proj: number | null; form: number | null; games: number; kick: number | null; status: string | null }) => [x.proj != null ? `Projected ${num(x.proj)}` : hasProj ? 'No projection' : null, x.form != null ? `last ${x.games === 1 ? 'game' : `${x.games} games`} ${num(x.form)} a game` : 'no games yet', `${when(x.kick)}${x.kick != null && opp(x.pid) ? ` ${opp(x.pid)}` : ''}`].filter(Boolean).join(' · ');
  const trouble = R.rows.filter((r) => r.flag === 'out' || r.flag === 'bye');
  const over = R.rows.length > 0 && R.rows.every((r) => r.locked);
  return (
    <>
      <section className={`card pad lr-top ${R.changes || trouble.length ? 'warn' : 'ok'}`}>
        <h2 className="sent" style={{ margin: 0 }}>{over ? `Week ${week} is locked: every game has kicked off.` : trouble.length ? `${trouble.length} starter${trouble.length === 1 ? '' : 's'} can’t score this week.` : R.changes ? `${R.changes} change${R.changes === 1 ? '' : 's'} worth a look.` : 'This lineup looks set.'}</h2>
        {hasProj && <p style={{ margin: '6px 0 0' }}>Projected for <b>{num(R.projected)}</b>{R.after - R.projected >= 0.05 ? <>, or <b>{num(R.after)}</b> with the bench options below</> : null}.</p>}
        {!hasProj && <p className="small muted" style={{ margin: '6px 0 0' }}>Week {week} projections haven’t loaded, so bench options can’t be compared.</p>}
      </section>
      <div className="sechead"><h2>Starters</h2></div>
      <div className="card lr-list">
        {R.rows.map((r) => (
          <div key={r.slot + r.pid} className={`lr-row ${r.flag ?? ''}`}>
            <span className={`pos ${posOf(r.pid)[0] ?? ''}`}>{SLOT_NAME[r.slot] ?? r.slot}</span>
            <div><b><Link to={`/explore/player/${r.pid}`}>{nm(r.pid)}</Link></b>{r.flag && <span className={`tag lr-${r.flag}`}> {r.flag === 'doubt' || r.flag === 'out' ? r.status ?? FLAG_TEXT[r.flag] : FLAG_TEXT[r.flag]}</span>}
              <small>{line(r)}</small>
              {r.swap && <p className="lr-swap">{r.flag === 'out' || r.flag === 'bye' ? 'He scores nothing this week. ' : ''}<Link to={`/explore/player/${r.swap.pid}`}>{nm(r.swap.pid)}</Link> is on your bench and projected {num(r.swap.gain)} higher for this spot.</p>}
              {!r.swap && (r.flag === 'out' || r.flag === 'bye') && <p className="lr-swap">He scores nothing this week, and nobody on your bench fits this spot. Check the waiver wire.</p>}
              {r.locked && !over && <p className="small muted" style={{ margin: '2px 0 0' }}>His game has kicked off, so this spot can’t change.</p>}
            </div>
          </div>
        ))}
      </div>
      <div className="sechead"><h2>Bench</h2></div>
      <div className="card lr-list">
        {R.bench.length ? R.bench.map((b) => (
          <div key={b.pid} className={`lr-row ${b.for ? 'swap' : ''}`}>
            <span className={`pos ${posOf(b.pid)[0] ?? ''}`}>{posOf(b.pid)[0] ?? ''}</span>
            <div><b><Link to={`/explore/player/${b.pid}`}>{nm(b.pid)}</Link></b>{b.status && <span className="tag"> {b.status}</span>}<small>{line(b)}</small>{b.for && <p className="lr-swap">Projected higher than {nm(b.for)}.</p>}</div>
          </div>
        )) : <div className="empty">Nobody on the bench.</div>}
      </div>
      <a className="ww-sleeper blue" href={url} target="_blank" rel="noreferrer">{R.changes || trouble.length ? 'Make the changes in Sleeper ↗' : 'Open the lineup in Sleeper ↗'}</a>
      <p className="muted small center">Bench options are suggested only when a player fits the spot, can still play, and is projected at least a point higher. Recent form is his last three games played.</p>
    </>
  );
}

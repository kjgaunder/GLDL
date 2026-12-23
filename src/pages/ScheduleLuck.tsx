// Schedule luck: actual vs expected wins, record with every other manager's schedule, the toughest break,
// a week-by-week breakdown, league ranks and how it's worked out.
import { ScheduleNote } from '../components/SeasonAgain';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { shortTeam, teamPeopleLabel } from '../lib/model';
import { luckRows, recordWithSchedule, type ExpMode, type LuckRow } from '../lib/luck';
import { usePageTab, useScopedParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { DataTable, Skeleton } from '../components/kit';
import { need, vsScore } from '../lib/format';
import { matchupLink } from '../components/ui';

export { need } from '../lib/format';
const fx = (x: number, d: number) => (Math.round(x * 10 ** d) / 10 ** d).toFixed(d);
const sgd = (x: number, d: number) => `${x > 0.05 ? '+' : x < -0.05 ? '−' : ''}${fx(Math.abs(x), d)}`;
const rec = (r: { w: number; l: number; t: number }) => `${r.w}–${r.l}${r.t ? `–${r.t}` : ''}`;
const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const midOf = (id?: string) => (id ? id.split('-w')[1]?.split('-')[1] : undefined);

export default function ScheduleLuck() {
  const all = useAll();
  const S = useScopedParams(); const sp = S.P, set = S.set;
  const [me] = useMyPerson();
  const [, bar, panel, besides, on] = usePageTab([{ key: 'mine', label: 'My team' }, { key: 'ranks', label: 'League ranks' }, { key: 'how', label: 'How it works' }]);
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.type === 'regular' && g.final));
  // season and team are shared with the rest of the page; a season with no finished games falls back to the newest
  const sw = sp.get('season');
  const season = (sw && seasons.some((s) => s.season === sw) ? sw : null) ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const games = useMemo(() => (all.data ? all.data.games.filter((g) => g.season === season && g.type === 'regular' && g.final) : []), [all.data, season]);
  const lastWeek = Math.max(0, ...games.map((g) => g.weeks[0]));
  const upTo = Math.min(Number(sp.get('upto') ?? lastWeek), lastWeek);
  const mode: ExpMode = sp.get('exp') === 'median' ? 'median' : 'allplay';
  const keys = sd?.teams.map((t) => t.key) ?? [];
  const rows = useMemo(() => (sd ? luckRows(games, keys, upTo, mode) : []), [games, sd, upTo, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.data || !sd) return <><Head />{all.data ? <div className="card empty">No finished games yet.</div> : <Skeleton rows={4} h={60} />}</>;
  const tm = (k: string) => sd.teams.find((t) => t.key === k)!;
  const nm = (k: string) => teamPeopleLabel(tm(k).people);
  const tw = sp.get('team');
  const focus = (tw && keys.includes(tw) ? tw : null) ?? sd.teams.find((t) => me && t.people.includes(me))?.key ?? keys[0];
  return (
    <>
      <Head><select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select></Head>
      <DataStatus states={[all]} />
      {bar}
      {besides('how') && <>
        <div className="pp-sel">
          {on('mine') && <select aria-label="Manager" value={focus} onChange={(e) => set('team', e.target.value)}>{keys.map((k) => <option key={k} value={k}>{nm(k)}</option>)}</select>}
          <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{Array.from({ length: lastWeek }, (_, i) => lastWeek - i).map((w) => <option key={w} value={w}>Weeks 1–{w}</option>)}</select>
          <select aria-label="Expected wins from" value={mode} onChange={(e) => set('exp', e.target.value === 'median' ? 'median' : null)}><option value="allplay">vs everyone</option><option value="median">vs the median</option></select>
        </div>
        <ScheduleNote season={season} rid={on('mine') ? tm(focus).rosterId : undefined} />
        {panel('mine', <Mine rows={rows} focus={focus} nm={nm} short={(k) => shortTeam(tm(k).people)} games={games} upTo={upTo} season={season} mode={mode} set={set} />, false, `${nm(focus)}’s schedule luck`)}
        {panel('ranks', <Ranks rows={rows} nm={nm} games={games} upTo={upTo} keys={keys} open={(k) => S.show({ team: k }, 'mine')} />)}
      </>}
      {panel('how', <How mode={mode} />, true)}
    </>
  );
}

function Head({ children }: { children?: React.ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow"><Link to="/teams?tab=power">League analytics</Link></div><h1>Schedule luck</h1></div>{children}</div>;
}

function Mine({ rows, focus, nm, short, games, upTo, season, mode, set }: { rows: LuckRow[]; focus: string; nm: (k: string) => string; short: (k: string) => string; games: Parameters<typeof recordWithSchedule>[0]; upTo: number; season: string; mode: ExpMode; set: (k: string, v: string | null) => void }) {
  const [allSched, setAllSched] = useState(false);
  const r = rows.find((x) => x.key === focus);
  if (!r || !r.weeks.length) return <div className="card empty">No finished games for this manager yet.</div>;
  const first = short(focus);
  const d = need([r.wins + r.ties / 2, r.exp, r.luck]);
  const one = (x: number) => fx(x, d), sg = (x: number) => sgd(x, d);
  const sched = rows.map((o) => ({ k: o.key, rec: o.key === focus ? { w: r.wins, l: r.losses, t: r.ties } : recordWithSchedule(games, focus, o.key, upTo) })).sort((a, b) => (b.rec.w + b.rec.t / 2) - (a.rec.w + a.rec.t / 2) || (a.k === focus ? -1 : 1));
  const shown = allSched ? sched : [...new Set([sched.find((s) => s.k === focus)!, ...sched.slice(0, 3)])].sort((a, b) => sched.indexOf(a) - sched.indexOf(b));
  const maxV = Math.max(1, ...sched.map((x) => x.rec.w + x.rec.t / 2));
  const tough = [...r.weeks].filter((w) => w.result === 'L').sort((a, b) => a.rank - b.rank || b.pts - a.pts)[0];
  const lucky = [...r.weeks].filter((w) => w.result === 'W').sort((a, b) => b.rank - a.rank || a.pts - b.pts)[0];
  const better = sched.filter((s) => s.k !== focus && s.rec.w + s.rec.t / 2 > r.wins + r.ties / 2).length;
  const brk = (w: typeof tough, label: string) => { const mid = midOf(w.gameId); return (
    <details className="card lk-break" open={label === 'Toughest break'}>
      <summary><b>Week {w.week} · {label}</b></summary>
      <div className="lk-score"><span>{nm(focus)}</span><b>{vsScore(w.pts, w.oppPts)}</b></div>
      <div className="lk-score"><span>{nm(w.opp)}</span><b>{vsScore(w.oppPts, w.pts)}</b></div>
      <div className="lk-cards three"><div><span>Weekly rank</span><b>{ord(w.rank)} of {w.of}</b></div><div><span>All-play</span><b>{w.apW}–{w.apL}{w.apT ? `–${w.apT}` : ''}</b></div><div><span>Expected wins</span><b>{w.exp.toFixed(2)}</b></div></div>
      {mid && <Link to={matchupLink(season, w.week, mid)}>Review matchup ›</Link>}
    </details>); };
  return (
    <>
      <div className="lk-cards"><div><span>Actual wins</span><b>{r.wins + r.ties / 2}</b></div><div><span>Expected</span><b>{one(r.exp)}</b></div><div className={r.luck > 0.05 ? 'up' : r.luck < -0.05 ? 'dn' : ''}><span>Luck</span><b>{sg(r.luck)}</b></div></div>
      <p className="small">{Math.abs(r.luck) < 0.5 ? `${first}’s record is about what the scores earned.` : r.luck > 0 ? `${first} has ${one(r.luck)} more wins than the scores earned: good schedule luck.` : `${first} has ${one(-r.luck)} fewer wins than the scores earned: bad schedule luck.`} {better === 0 ? 'No other schedule would have done better.' : `${better} of the other ${rows.length - 1} schedules would have given a better record.`}</p>
      <h2 className="ww-h">With each team’s schedule</h2>
      <div className="card lk-sched">
        {shown.map((s) => { const v = s.rec.w + s.rec.t / 2; return (
          <button key={s.k} className={`lk-bar ${s.k === focus ? 'me' : ''}`} onClick={() => set('team', s.k)} title={`Open ${nm(s.k)}’s luck`}>
            <span>{s.k === focus ? 'The real one' : short(s.k)}</span><i style={{ width: `${(v / maxV) * 100}%` }} /><b>{rec(s.rec)}</b>
          </button>); })}
        <div className="lk-note">Same weekly scores, different opponents.{!allSched && rows.length > shown.length && <> <button className="linkbtn" onClick={() => setAllSched(true)}>See all {rows.length} schedules ›</button></>}</div>
      </div>
      {tough && <><h2 className="ww-h">Toughest break</h2>{brk(tough, 'Toughest break')}</>}
      {lucky && lucky.rank > 1 && brk(lucky, 'Luckiest win')}
      <div className="card pad lk-how"><b>How luck is calculated</b><p>{r.wins + r.ties / 2} actual wins − {one(r.exp)} expected wins = {sg(r.luck)}</p></div>
      <details className="card lk-weeks"><summary><b>Full weekly breakdown</b></summary>
        <div className="lk-wk head"><span>Wk</span><span>Score</span><span>Rank</span><span>All-play</span><span>Exp.</span></div>
        {r.weeks.map((w) => <div key={w.week} className={`lk-wk r-${w.result}`}><span>{w.week}</span><span><b>{w.result}</b> {vsScore(w.pts, w.oppPts)}–{vsScore(w.oppPts, w.pts)} <small>vs {short(w.opp)}</small></span><span>{ord(w.rank)}</span><span>{w.apW}–{w.apL}</span><span>{w.exp.toFixed(2)}</span></div>)}
      </details>
      <p className="muted small center">Expected wins use your weekly {mode === 'allplay' ? 'all-play results' : 'results against the league median'}. Weeks 1–{upTo}, regular season only.</p>
    </>
  );
}

function Ranks({ rows, nm, games, upTo, keys, open }: { rows: LuckRow[]; nm: (k: string) => string; games: Parameters<typeof recordWithSchedule>[0]; upTo: number; keys: string[]; open: (key: string) => void }) {
  const data = rows.map((r) => {
    const sch = keys.filter((k) => k !== r.key).map((k) => recordWithSchedule(games, r.key, k, upTo)).map((x) => x.w + x.t / 2);
    return { r, best: Math.max(r.wins, ...sch), worst: Math.min(r.wins, ...sch) };
  });
  const avgRank = (r: LuckRow) => r.weeks.reduce((s2, w) => s2 + w.rank, 0) / Math.max(1, r.weeks.length);
  const de = need(rows.map((r) => r.exp)), dl = need(rows.map((r) => r.luck)), dr = need(rows.map(avgRank));
  return (
    <>
      <DataTable rows={data} rowKey={(x) => x.r.key} initial={{ key: 'luck', dir: 'desc' }} cols={[
        { key: 'mgr', label: 'Manager', value: (x) => nm(x.r.key), render: (x) => <button className="linklike" onClick={() => open(x.r.key)}>{nm(x.r.key)}</button> },
        { key: 'w', label: 'Actual', num: true, value: (x) => x.r.wins + x.r.ties / 2, render: (x) => `${x.r.wins}–${x.r.losses}${x.r.ties ? `–${x.r.ties}` : ''}` },
        { key: 'exp', label: 'Expected', num: true, value: (x) => x.r.exp, render: (x) => fx(x.r.exp, de) },
        { key: 'luck', label: 'Luck', num: true, value: (x) => x.r.luck, render: (x) => <b className={x.r.luck > 0.05 ? 'up' : x.r.luck < -0.05 ? 'down' : ''}>{sgd(x.r.luck, dl)}</b> },
        { key: 'range', label: 'Wins, best–worst schedule', num: true, value: (x) => x.best - x.worst, render: (x) => `${x.best}–${x.worst}`, hideMobile: true, info: 'Most and fewest wins this team’s scores get across all ten schedules (its own included).' },
        { key: 'ppg', label: 'Avg rank', num: true, value: (x) => -(x.r.weeks.reduce((s, w) => s + w.rank, 0) / Math.max(1, x.r.weeks.length)), render: (x) => fx(avgRank(x.r), dr), hideMobile: true, info: 'Average weekly scoring rank (1 = top score that week).' },
      ]} />
      <p className="muted small">Luck = actual wins − expected wins. Positive means the schedule helped. Tap a manager for the full breakdown.</p>
    </>
  );
}

function How({ mode }: { mode: ExpMode }) {
  return (
    <div className="card pad lk-explain">
      <h3>Expected wins</h3>
      <p><b>All-play</b> (default): each week, your score is compared with every other manager’s. Outscore 8 of 9 and that week is worth 0.89 expected wins. Add up the weeks.</p>
      <p><b>Vs median</b>: each week you get 1 expected win for beating the league median score (the middle of all ten), ½ for matching it, 0 below it. It’s here for comparison; every other luck number on the site uses all-play.</p>
      <h3>Luck</h3>
      <p>Actual wins minus expected wins. +2.0 means two more wins than your scores earned, because you kept drawing opponents on bad weeks.</p>
      <p>This counts every team every week. The 10,000 schedules on team and season pages count only ones that could really have happened: Week 1’s rivalry games stay put and division opponents come up twice. The two can differ by about a win.</p>
      <h3>With each team’s schedule</h3>
      <p>Your real weekly scores played against another manager’s opponents. In the week you two met, you play them instead. Your own row is your real record.</p>
      <h3>Toughest break</h3>
      <p>The loss where your score ranked highest in the league that week; the luckiest win is the win where it ranked lowest.</p>
      <p className="muted small">Regular-season games that are final, from Sleeper. Showing: {mode === 'allplay' ? 'all-play' : 'vs median'}.</p>
    </div>
  );
}

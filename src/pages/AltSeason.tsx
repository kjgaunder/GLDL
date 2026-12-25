// The alternate season's pages inside the rule sandbox: playoffs, teams, records and awards, each as played and under
// the rules being tested. The numbers come from lib/altSeason; this only shows them.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AltRecord, AltSeason, AltTeam } from '../lib/altSeason';
import { seasonAwards, type Ranked } from '../lib/awards';
import { DIVISIONAL_FROM, regularWeeks, shortPeople, type SeasonData } from '../lib/model';
import type { AllData } from '../lib/allData';
import { playerName, playerPositions } from '../lib/allData';
import { HISTORY } from '../data/history';
import { isRookie } from '../lib/rookie';
import { margin, num, vsScore } from '../lib/format';
import { Skeleton, TeamBadge } from '../components/kit';
import { useMyTeam } from '../lib/myTeam';
import { useMoves, usePlayers } from './exploreData';

interface P { alt: AltSeason; sd: SeasonData }
const teamIn = (sd: SeasonData, id: string) => sd.teams.find((t) => String(t.rosterId) === id)!;
const Nm = ({ sd, id }: { sd: SeasonData; id: string }) => { const t = teamIn(sd, id); return <span className="as-nm"><TeamBadge people={t.people} size="sm" />{shortPeople(t.people)}</span>; };
/** The official champions of a finished season: two teams in 2022, when the title was shared. */
const champsOf = (sd: SeasonData, alt: AltSeason): string[] => {
  const real = HISTORY.find((h) => h.season === sd.season)?.champions.flatMap((c) => sd.teams.filter((t) => t.people.some((p) => c.people.includes(p))).map((t) => String(t.rosterId))) ?? [];
  return real.length ? [...new Set(real)] : alt.now.play.champion ? [alt.now.play.champion] : [];
};
const rec = (t: AltTeam) => `${t.w}–${t.l}${t.t ? `–${t.t}` : ''}`;
/** A sentence that may end in a short name ("Kyle K.") without a second full stop. */
const stop = (x: string) => (x.endsWith('.') ? x : `${x}.`);
const place = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** What changed, at a glance, right after a test: each line opens its own page. */
export function AltSummary({ alt, sd, go }: P & { go: (tab: string) => void }) {
  const n = alt.now, t = alt.test, hi = (r: AltRecord[]) => r.find((x) => x.key === 'high');
  const inNow = new Set(n.play.playoffs), newIn = alt.full ? t.play.playoffs.filter((k) => !inNow.has(k)) : [];
  const Row = ({ tab, title, a, b, same, soft }: { tab: string; title: string; a: React.ReactNode; b: React.ReactNode; same: boolean; /** same game, only the number moved: shown, not highlighted */ soft?: boolean }) => (
    <button className={`as-sum ${same ? '' : soft ? 'soft' : 'chg'}`} onClick={() => go(tab)}><small>{title}</small><span>{a}</span><i aria-hidden="true">→</i><b>{same ? 'No change' : b}</b></button>);
  const champs = champsOf(sd, alt);
  const h1 = hi(n.records), h2 = hi(t.records), one = (s: typeof n) => s.play.table[0].id;
  return (
    <section>
      <div className="sechead"><h2>Your alternate season</h2></div>
      <div className="card as-card">
        {n.play.champion && t.play.champion ? <Row tab="post" title="Champion" a={champs.map((k) => <Nm key={k} sd={sd} id={k} />)} b={<Nm sd={sd} id={t.play.champion} />} same={champs.length === 1 && champs[0] === t.play.champion} />
          : alt.full && <Row tab="post" title="New to the playoffs" a={`${n.play.playoffs.length} teams`} b={newIn.map((k) => <Nm key={k} sd={sd} id={k} />)} same={!newIn.length} />}
        <Row tab="teams" title="Best record" a={<><Nm sd={sd} id={one(n)} /> {rec(n.teams.get(one(n))!)}</>} b={<><Nm sd={sd} id={one(t)} /> {rec(t.teams.get(one(t))!)}</>} same={one(n) === one(t) && rec(n.teams.get(one(n))!) === rec(t.teams.get(one(t))!)} />
        {h1 && h2 && <Row tab="records" title="Highest score" a={<><Nm sd={sd} id={h1.teams[0]} /> {num(h1.value)}</>} b={<><Nm sd={sd} id={h2.teams[0]} /> {num(h2.value)}</>} same={h1.value === h2.value && h1.teams[0] === h2.teams[0]} soft={h1.week === h2.week && h1.teams[0] === h2.teams[0]} />}
        <button className="as-sum" onClick={() => go('awards')}><small>Awards</small><span>MVP and the rest</span><i aria-hidden="true">→</i><b>See who wins</b></button>
      </div>
    </section>
  );
}

/** The bracket under the test, with what really happened under each game's slot. */
export function AltPlayoffs({ alt, sd, special }: P & { /** a playoff-size or no-divisions change is on: there's no rule for that bracket */ special: boolean }) {
  const { now, test } = alt, champs = champsOf(sd, alt), real = champs.map((k) => shortPeople(teamIn(sd, k).people)).join(' and ');
  if (!alt.full) return <div className="card empty">The playoffs need the whole regular season. Set the weeks to 1–{regularWeeks(sd.league)} and recalculate.</div>;
  const order = ['Championship', 'Third place', 'Division 1 final', 'Division 2 final', 'Semifinal', 'Division 1 wild card', 'Division 2 wild card', 'Fifth place', 'Toilet Bowl', 'Division 1 Toilet Bowl opener', 'Division 2 Toilet Bowl opener', 'Toilet Bowl opener'];
  const at = (n: string) => { const i = order.indexOf(n); return i < 0 ? 99 : i; }, games = [...test.post].sort((a, b) => at(a.name) - at(b.name));
  const inNow = new Set(now.play.playoffs), inTest = new Set(test.play.playoffs);
  const came = test.play.playoffs.filter((k) => !inNow.has(k)), left = now.play.playoffs.filter((k) => !inTest.has(k));
  const wasPlayed = (g: { name: string; a: string; b: string; w: string }) => now.post.find((x) => x.name === g.name && new Set([x.a, x.b, g.a, g.b]).size === 2);
  return (
    <section>
      <div className="sechead"><h2>Alternate playoffs</h2></div>
      {special && <p className="notice small">This bracket keeps the league’s real format. Your change to playoff teams or divisions shows on Standings only, because there’s no rule for how that bracket would run.</p>}
      {test.play.champion ? <div className="card as-champ"><small>Champion under your rules</small><TeamBadge people={teamIn(sd, test.play.champion).people} /><b>{shortPeople(teamIn(sd, test.play.champion).people)}</b><span>{champs.length > 1 ? stop(`Really shared by ${real}`) : champs[0] === test.play.champion ? 'The same team that really won it.' : real ? stop(`Really won by ${real}`) : ''}</span></div>
        : <p className="notice small">These playoffs aren’t over yet, so there’s no champion. Each round fills in here once its real week is final.</p>}
      <p className="small">{came.length ? <><b>In:</b> {stop(came.map((k) => shortPeople(teamIn(sd, k).people)).join(', '))} <b>Out:</b> {stop(left.map((k) => shortPeople(teamIn(sd, k).people)).join(', '))}</> : 'The same teams make the playoffs.'}</p>
      <div className="as-games">{games.map((g, i) => { const same = wasPlayed(g); return (
        <div key={i} className={`card as-game ${g.name === 'Championship' ? 'final' : ''}`}>
          <div className="as-h"><b>{g.name}</b><small>Week{g.weeks.length > 1 ? `s ${g.weeks[0]}–${g.weeks[g.weeks.length - 1]}` : ` ${g.weeks[0]}`}</small></div>
          {([[g.a, g.as, g.bs], [g.b, g.bs, g.as]] as const).map(([id, x, y]) => <div key={id} className={g.w === id ? 'w' : ''}><Nm sd={sd} id={id} /><small>seed {test.teams.get(id)!.seed}</small><strong>{vsScore(x, y)}</strong></div>)}
          <p className="small muted">{same ? (g.name === 'Championship' && champs.length > 1 ? 'The real one ended with a shared title.' : same.w === g.w ? 'Same matchup and winner as the real one.' : `${shortPeople(teamIn(sd, same.w).people)} really won this one.`) : 'This game never happened.'}{g.as === g.bs ? ' A tie goes to the better seed.' : ''}</p>
        </div>); })}</div>
      <p className="muted small">Scores are the lineups each team really started that week. A team that was already out may not have set one, so its score can be low.</p>
    </section>
  );
}

/** One team at a time: record, seed, points, best player, how its season ends and every week. */
export function AltTeams({ alt, sd }: P) {
  const { team: mine } = useMyTeam(), players = usePlayers().data, { now, test } = alt;
  const own = mine && sd.teams.find((t) => t.people.join() === mine.people.join());
  const [id, setId] = useState(String(own?.rosterId ?? test.play.table[0].id));
  const champs = champsOf(sd, alt), ends = champs.length > 1 && champs.includes(id) ? 'Shared the title' : now.teams.get(id)!.finish;
  const divisional = Number(sd.season) >= DIVISIONAL_FROM, a = now.teams.get(id)!, b = test.teams.get(id)!, T = teamIn(sd, id);
  const pfRank = (s: typeof now) => [...s.teams.values()].filter((x) => x.pf > s.teams.get(id)!.pf).length + 1;
  const line = (label: string, x: React.ReactNode, y: React.ReactNode, same: boolean) => <div className={same ? '' : 'chg'}><span>{label}</span><span>{x}</span><b>{y}</b></div>;
  const pl = (t: AltTeam) => (t.top ? <><Link to={`/explore/player/${t.top.pid}?tab=stats&season=${sd.season}`}>{playerName(players, t.top.pid)}</Link> {num(t.top.pts)}</> : '—');
  const seed = (t: AltTeam) => `${place(t.seed)}${divisional ? ` in Division ${T.division}` : ''}`;
  const weeks = now.play.weeks.map((wk, i) => { const find = (gs: typeof wk) => { const g = gs.find((x) => x.a === id || x.b === id)!; return g.a === id ? { op: g.b, me: g.as, them: g.bs } : { op: g.a, me: g.bs, them: g.as }; }; const x = find(wk), y = find(test.play.weeks[i]); return { week: i + 1, x, y }; });
  const wl = (g: { me: number; them: number }) => (g.me > g.them ? 'W' : g.me < g.them ? 'L' : 'T');
  return (
    <section>
      <div className="sechead"><h2>Alternate team</h2><select aria-label="Team" value={id} onChange={(e) => setId(e.target.value)}>{test.play.table.map((t) => <option key={t.id} value={t.id}>{shortPeople(teamIn(sd, t.id).people)}</option>)}</select></div>
      <div className="card as-team">
        <div className="head"><span><Nm sd={sd} id={id} /></span><span>As played</span><b>Your rules</b></div>
        {line('Record', rec(a), rec(b), rec(a) === rec(b))}
        {line(alt.full ? 'Seed' : 'Place', seed(a), seed(b), a.seed === b.seed)}
        {line('Points for', `${num(a.pf)} (${place(pfRank(now))})`, `${num(b.pf)} (${place(pfRank(test))})`, pfRank(now) === pfRank(test))}
        {line('Points against', num(a.pa), num(b.pa), true)}
        {line('Best starter', pl(a), pl(b), a.top?.pid === b.top?.pid)}
        {alt.full && line('Season ends', ends ?? 'Still playing', b.finish ?? 'Still playing', ends === b.finish)}
      </div>
      <h3 className="ta-h">Week by week</h3>
      <div className="card as-weeks">{weeks.map(({ week, x, y }) => <div key={week} className={wl(x) !== wl(y) ? 'chg' : ''}><i>Week {week}</i><span><Nm sd={sd} id={x.op} /></span><span>{wl(x)} {vsScore(x.me, x.them)}–{vsScore(x.them, x.me)}</span><b>{wl(y)} {vsScore(y.me, y.them)}–{vsScore(y.them, y.me)}</b></div>)}</div>
      <p className="muted small">Left score as played, right score under your rules. Highlighted rows are the ones where a result, a place or a name changes. The best starter counts only the weeks he was in this lineup.</p>
    </section>
  );
}

export function AltRecords({ alt, sd }: P) {
  const who = (r: AltRecord) => <>{r.teams.map((id, i) => <span key={id}>{i > 0 && <small> {r.key === 'both' ? 'and' : 'over'} </small>}<Nm sd={sd} id={id} /></span>)}<small className="as-wk">Week {r.week}{r.score ? `, ${vsScore(r.score[0], r.score[1])}–${vsScore(r.score[1], r.score[0])}` : ''}</small></>;
  const val = (r: AltRecord) => (r.key === 'blowout' || r.key === 'close' ? margin(r.value) : num(r.value));
  return (
    <section>
      <div className="sechead"><h2>Alternate records</h2><span className="eyebrow">Weeks 1–{alt.weeks}</span></div>
      {alt.test.records.map((r) => { const o = alt.now.records.find((x) => x.key === r.key)!, moved = o.week !== r.week || o.teams.join() !== r.teams.join(); return (
        <div key={r.key} className={`card as-rec ${moved ? 'chg' : ''}`}><h3>{r.title}</h3>
          <div><small>As played</small><strong>{val(o)}</strong><div>{who(o)}</div></div>
          <div><small>Your rules</small><strong>{val(r)}</strong><div>{moved ? who(r) : <span className="muted">Same game</span>}</div></div></div>); })}
      <p className="muted small">Regular season only. Highlighted records go to a different game under your rules.</p>
    </section>
  );
}

/** The scoring awards, worked out the same way as the real ones, from the test's scores. */
export function AltAwards({ alt, sd, all, nflSeason }: P & { all: AllData; nflSeason: string }) {
  const moves = useMoves(all).data, players = usePlayers().data, season = sd.season;
  const [A, B] = useMemo(() => {
    if (!moves || !players) return [null, null];
    const i = all.seasons.findIndex((s) => s.season === season), prev = alt.full ? all.seasons[i + 1] : undefined;
    return [alt.now, alt.test].map((s) => seasonAwards({ season, sd, prev, games: [...s.games, ...(prev ? all.games.filter((g) => g.season === prev.season) : [])], regW: alt.weeks, wr: s.wr, events: moves.events, hasPP: s.wr.some((w) => Object.keys(w.pp).length), isRookie: (pid) => isRookie(players[pid], season, nflSeason), posOf: (pid) => playerPositions(players, pid)[0], n: 3 }));
  }, [moves, players, alt, sd, all, season, nflSeason]);
  if (!A || !B) return <Skeleton rows={6} />;
  const pl = (x: { pid: string; team: number }) => <><Link to={`/explore/player/${x.pid}?tab=stats&season=${season}`}>{playerName(players, x.pid)}</Link> <small><Nm sd={sd} id={String(x.team)} /></small></>;
  const tm = (x: { t: { rosterId: number } }) => <Nm sd={sd} id={String(x.t.rosterId)} />;
  type R = Ranked<unknown>;
  const rows: { title: string; how: string; a: R[]; b: R[]; key: (x: never) => string; show: (x: never) => React.ReactNode; val: (r: never) => string }[] = [
    { title: 'MVP', how: 'Most points on a GLDL roster', a: A.mvp, b: B.mvp, key: (x: { pid: string }) => x.pid, show: pl, val: (r: Ranked<unknown>) => num(r.v) },
    { title: 'Manager of the Year', how: 'Most points for', a: A.moty, b: B.moty, key: (x: { t: { rosterId: number } }) => String(x.t.rosterId), show: tm, val: (r: Ranked<unknown>) => num(r.v) },
    { title: 'Most Improved Team', how: 'Most wins added on last season', a: A.improved, b: B.improved, key: (x: { t: { rosterId: number } }) => String(x.t.rosterId), show: tm, val: (r: Ranked<{ dw: number }>) => `${r.x.dw > 0 ? '+' : r.x.dw < 0 ? '−' : ''}${Math.abs(r.x.dw)} win${Math.abs(r.x.dw) === 1 ? '' : 's'}` },
    { title: 'Unluckiest Team', how: 'Most points against', a: A.unlucky, b: B.unlucky, key: (x: { t: { rosterId: number } }) => String(x.t.rosterId), show: tm, val: (r: Ranked<unknown>) => num(r.v) },
    { title: 'Free Agent Acquisition', how: 'Most started points after a pickup', a: A.freeAgent, b: B.freeAgent, key: (x: { pid: string; team: number }) => `${x.pid}-${x.team}`, show: pl, val: (r: Ranked<unknown>) => num(r.v) },
    { title: 'Rookie of the Year', how: 'Most started points by a rookie pick', a: A.rookie, b: B.rookie, key: (x: { pid: string }) => x.pid, show: pl, val: (r: Ranked<unknown>) => num(r.v) },
    { title: 'Playoff MVP', how: 'Most points in the playoffs', a: A.playoffMvp, b: B.playoffMvp, key: (x: { pid: string }) => x.pid, show: pl, val: (r: Ranked<unknown>) => num(r.v) },
  ] as never;
  const col = (r: (typeof rows)[number], list: R[]) => (list.length ? <ol>{list.map((x, i) => <li key={i} className={x.rank === 1 ? 'one' : ''}><i>{x.rank}</i><span>{r.show(x.x as never)}</span><b>{r.val(x as never)}</b></li>)}</ol> : <p className="muted small">Nobody yet.</p>);
  return (
    <section>
      <div className="sechead"><h2>Alternate awards</h2><span className="eyebrow">Top three</span></div>
      {rows.filter((r) => r.a.length || r.b.length).map((r) => { const win = (l: R[]) => l.filter((x) => x.rank === 1).map((x) => r.key(x.x as never)).sort().join(), moved = win(r.a) !== win(r.b); return (
        <div key={r.title} className={`card as-aw ${moved ? 'chg' : ''}`}><h3>{r.title}{moved && <em>New winner</em>}<small>{r.how}</small></h3><div><small>As played</small>{col(r, r.a)}</div><div><small>Your rules</small>{col(r, r.b)}</div></div>); })}
      <p className="muted small">Trade Maker isn’t here: it counts trades, so scoring can’t change it.{alt.full ? ' Most Improved compares with last season’s real record.' : ' Most Improved needs the whole regular season.'}{!alt.test.play.champion && alt.full ? ' Playoff MVP counts the playoff weeks finished so far.' : ''}</p>
    </section>
  );
}

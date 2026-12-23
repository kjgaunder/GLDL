import { TitleRace } from '../components/TitleRace';
import { liveParams } from '../lib/query';
// Playoff picture: the race for each division's playoff spots as of any week, who each manager should root
// for, plain-English clinch and elimination lines, "what if they lose", and a side-by-side tiebreaker check.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { pairWeek, regularWeeks, teamPeopleLabel, DIVISIONAL_FROM, type Game, type SeasonData, type Team, shortLabel, shortTeam } from '../lib/model';
import { verb } from '../lib/pronoun';
import { scenario, type OTeam, type Played, type Remaining } from '../lib/odds';
import { chance, ODDS_RUNS, oddsAfter, oddsView, proofsAfter, swings } from '../lib/playoffOdds';
import { analyze, describe, type Lit, type Picture } from '../lib/playoffPicture';
import { rulesForSeason, ruleHref } from '../data/seasonRules';
import { DataStatus } from '../components/ui';
import { Fold, Skeleton } from '../components/kit';
import { usePageTab, useResetParams } from '../components/nav';
import { whole, plural } from '../lib/format';

export default function PlayoffPicture() {
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'scen', label: 'Scenarios' }, { key: 'stand', label: 'Standings' }]);
  const reset = useResetParams();
  const set = (k: string, v: string | null) => setSp((prev) => { const n = liveParams(prev); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.type === 'regular'));
  const season = sp.get('season') ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const inp = useMemo(() => {
    if (!all.data || !sd) return null;
    const reg = all.data.games.filter((g) => g.season === season && g.type === 'regular');
    const done = reg.filter((g) => g.final);
    const regW = regularWeeks(sd.league);
    const lastDone = Math.max(0, ...done.map((g) => g.weeks[0]));
    const future: Remaining[] = [];
    const sched = all.data.sched?.[season] ?? all.data.raw[season]?.raw ?? {};
    for (let w = lastDone + 1; w <= regW; w++) for (const p of pairWeek(sd, w, sched[w] ?? [])) future.push({ a: p.a.key, b: p.b.key, week: w });
    return { done, regW, lastDone, future };
  }, [all.data, sd, season]);
  if (!all.data || !sd || !inp) return <><Head />{all.data ? <div className="card empty">No regular-season games yet.</div> : <Skeleton rows={4} h={60} />}</>;
  const divisional = Number(season) >= DIVISIONAL_FROM;
  const cut = divisional ? 3 : sd.league.settings.playoff_teams || 4;
  const byeCut = divisional ? 1 : 0;
  const h2h = rulesForSeason(season).headToHead;
  // "Before week N": results through week N-1 count, everything after is still to play
  const firstOpen = inp.future.length ? inp.lastDone + 1 : inp.regW;
  const wk = Math.max(1, Math.min(Number(sp.get('week') ?? firstOpen), inp.lastDone + 1, inp.regW));
  const played: Played[] = inp.done.filter((g) => g.weeks[0] < wk).map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
  const remaining: Remaining[] = [...inp.done.filter((g) => g.weeks[0] >= wk).map((g) => ({ a: g.a.key, b: g.b.key, week: g.weeks[0] })), ...inp.future];
  const teams = oddsView(sd, all.data.games, wk - 1).teams;
  const tm = (k: string) => sd.teams.find((t) => t.key === k)!;
  const nm = (k: string) => teamPeopleLabel(tm(k).people);
  const divs = [...new Set(teams.map((t) => t.div))].sort();
  const div = divs.find((d) => d === Number(sp.get('div'))) ?? divs.find((d) => teams.some((t) => t.div === d && me && tm(t.key).people.includes(me))) ?? divs[0];
  const asked = sp.get('team'), focus = (teams.some((t) => t.key === asked) ? asked : null) ?? sd.teams.find((t) => me && t.people.includes(me) && (divisional ? t.division === div : true))?.key ?? teams.filter((t) => t.div === div)[0]?.key;
  return (
    <>
      <Head>{<DataStatus states={[all]} />}</Head>
      {!inp.future.length && season === seasons[0].season && <TitleRace />}
      {!inp.future.length && <div className="sechead"><h2>How the race went</h2></div>}
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="Week" value={wk} onChange={(e) => set('week', e.target.value)}>{Array.from({ length: Math.min(inp.lastDone + 1, inp.regW) }, (_, i) => i + 1).map((w) => <option key={w} value={w}>Before Week {w}</option>)}</select>
      </div>
      {!inp.future.length && wk === inp.regW && <p className="muted small">The {season} regular season is over. This is the race before its final week; pick any week to rewind.</p>}
      {tab === 'stand' ? <StandingsAsOf teams={teams} played={played} divs={divs} nm={nm} cut={cut} byeCut={byeCut} h2h={h2h} wk={wk} />
        : <Scenarios key={`${season}-${wk}`} sd={sd} games={all.data.games} wk={wk} teams={teams} played={played} remaining={remaining} cut={cut} byeCut={byeCut} h2h={h2h} divs={divs} div={div} focus={focus} nm={nm} tm={tm} set={set} season={season} divisional={divisional} />}
      <p className="small"><Link to="/hall?tab=titles&part=byes">Does a bye help? See the bye week effect ›</Link></p>
    </>
  );
}

function Head({ children }: { children?: React.ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow"><Link to="/league">League</Link></div><h1>Playoff picture</h1></div>{children}</div>;
}

function Scenarios({ sd, games, wk, teams, played, remaining, cut, byeCut, h2h, divs, div, focus, nm, tm, set, season, divisional }: {
  sd: SeasonData; games: Game[]; /** results before this week count */ wk: number;
  teams: OTeam[]; played: Played[]; remaining: Remaining[]; cut: number; byeCut: number; h2h: boolean; divs: number[]; div: number; focus: string; nm: (k: string) => string; tm: (k: string) => Team; set: (k: string, v: string | null) => void; season: string; divisional: boolean;
}) {
  // inputs are rebuilt on every render; key the heavy work on what they contain
  const sig = `${season}|${cut}|${byeCut}|${h2h}|${teams.map((t) => t.key + t.div).join()}|${played.length}|${remaining.map((g) => g.week + g.a + g.b).join()}`;
  const pic: Picture | null = useMemo(() => (remaining.length <= 16 ? analyze(teams, played, remaining, cut, byeCut, h2h) : null), [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const odds = oddsAfter(sd, games, wk - 1), proof = proofsAfter(sd, games, wk - 1), now = scenario(teams, played, [], {}, h2h);
  const dTeams = teams.filter((t) => t.div === div).sort((a, b) => now.seedOf.get(a.key)! - now.seedOf.get(b.key)!);
  const rec = (k: string) => { const s = now.st.get(k)!; return `${s.wins}–${s.losses}${s.ties ? `–${s.ties}` : ''}`; };
  const settled = (k: string) => { const p = proof.get(k); return p === 'clinched-bye' ? ['Clinched bye', 'ok'] : p === 'clinched' ? ['Clinched', 'ok'] : p === 'eliminated' ? ['Eliminated', 'out'] : null; };
  if (!remaining.length) return <div className="card empty">No regular-season games left from this week.</div>;
  return (
    <>
      <section>
        <div className="sechead"><h2>Race for the {cut === 3 ? 'last spot' : 'playoffs'}</h2>{divs.length > 1 && <span className="seg">{divs.map((d) => <button key={d} type="button" className={d === div ? 'on' : ''} aria-pressed={d === div} onClick={() => { set('div', String(d)); set('team', null); }}>Division {d}</button>)}</span>}</div>
        <div className="card pp-race">
          <div className="pp-row head"><span>Seed</span><span>Manager</span><span>Record</span><span>Playoffs</span></div>
          {dTeams.map((t, i) => { const tg = settled(t.key), p = odds.get(t.key)?.playoff ?? 0; return (
            <div key={t.key} className={`pp-row ${i + 1 === cut ? 'line' : ''} ${t.key === focus ? 'me' : ''}`}>
              <span className="mono">{i + 1}</span>
              <button className="linklike" onClick={() => set('team', t.key)}>{nm(t.key)}{tg && <span className={`pp-tag ${tg[1]}`}>{tg[0]}</span>}</button>
              <span className="mono">{rec(t.key)}</span>
              <span className="pp-pct"><span className="trk"><i style={{ width: `${p * 100}%` }} /></span><b>{tg ? (tg[1] === 'ok' ? '100%' : '0%') : chance(p)}</b></span>
            </div>); })}
        </div>
        <p className="muted small">The chance of a top-{cut} finish{divisional ? ' in the division' : ''}. Tap a team to see the race from its side.</p>
        <Fold>From playing out the last {plural(remaining.length, 'game')} {ODDS_RUNS.toLocaleString('en-US')} times with each team’s scoring this season. The same chances appear everywhere on the site. Clinched and Eliminated are proven from every way those games could go. The dashed line is the cut.</Fold>
      </section>
      {!settled(focus) && <RootFor tm={tm} sd={sd} games={games} wk={wk} remaining={remaining} teams={teams} focus={focus} nm={nm} set={set} div={div} divisional={divisional} />}
      <Conditions pic={pic} left={remaining.length} focus={focus} nm={nm} tm={tm} byeCut={byeCut} played={played} />
      <Tiebreakers teams={teams} played={played} div={div} now={now} nm={nm} h2h={h2h} season={season} focus={focus} cut={cut} />
    </>
  );
}

/** Which results help one team, and by how much: next week's games first, only the ones that move its chances. */
function RootFor({ tm, sd, games, wk, remaining, teams, focus, nm, set, div, divisional }: { tm: (k: string) => Team; sd: SeasonData; games: Game[]; wk: number; remaining: Remaining[]; teams: OTeam[]; focus: string; nm: (k: string) => string; set: (k: string, v: string | null) => void; div: number; divisional: boolean }) {
  const [showAll, setShowAll] = useState(false), given = swings(sd, games, wk - 1).get(focus) ?? [], weeks = [...new Set(remaining.map((g) => g.week))], shown = showAll ? weeks : weeks.slice(0, 1), opts = teams.filter((t) => !divisional || t.div === div), who = shortTeam(tm(focus).people);
  return (
    <section>
      <div className="sechead"><h2>Who to root for</h2><select aria-label="Manager" value={focus} onChange={(e) => set('team', e.target.value)}>{opts.map((t) => <option key={t.key} value={t.key}>{nm(t.key)}</option>)}</select></div>
      {shown.map((w) => {
        // later weeks are compared across seasons, so only a clear difference counts there
        const l = remaining.map((g, i) => ({ g, a: given[i]?.[0] ?? null, b: given[i]?.[1] ?? null })).filter((x) => x.g.week === w).map((x) => ({ ...x, d: x.a == null || x.b == null ? 0 : x.a - x.b })), big = l.filter((x) => Math.abs(x.d) >= (w === weeks[0] ? 0.005 : 0.03)).sort((x, y) => Number(y.g.a === focus || y.g.b === focus) - Number(x.g.a === focus || x.g.b === focus) || Math.abs(y.d) - Math.abs(x.d)), flat = l.filter((x) => !big.includes(x));
        return (
          <div key={w} className="pp-week">
            <h3>Week {w}</h3>
            {big.map(({ g, a, b, d }) => <div key={g.a + g.b} className="rf">{([[g.a, a, d > 0], [g.b, b, d < 0]] as const).map(([k, p, good]) => <span key={k} className={good ? 'on' : ''}><b>{shortTeam(tm(k).people)} {verb(tm(k).people, 'wins', 'win')}</b><em>{chance(p!)}</em></span>)}</div>)}
            {flat.length > 0 && <p className="small muted">{big.length ? 'Makes no difference' : 'Nothing this week makes a difference'}: {flat.map((x) => `${shortTeam(tm(x.g.a).people)} against ${shortTeam(tm(x.g.b).people)}`).join('; ')}.</p>}
          </div>);
      })}
      {weeks.length > 1 && <button className="chip" onClick={() => setShowAll(!showAll)}>{showAll ? 'Next week only' : `All ${plural(weeks.length, 'week')} left`}</button>}
      <p className="muted small">{who}’s playoff chances after each result. Gold is the one to root for.</p>
    </section>
  );
}

export function litText(l: Lit, games: Remaining[], idx: number[], focus: string, nm: (k: string) => string) {
  const g = games[idx[l.game]];
  const winner = l.aWins ? g.a : g.b, loser = l.aWins ? g.b : g.a;
  if (winner === focus) return 'a win';
  if (loser === focus) return 'a loss';
  return `a ${nm(loser)} loss`;
}

function Conditions({ pic, left, focus, nm, tm, byeCut, played }: { pic: Picture | null; left: number; focus: string; nm: (k: string) => string; tm: (k: string) => Team; byeCut: number; played: Played[] }) {
  const n = pic?.next;
  const first = tm(focus).people.length > 1 ? nm(focus) : shortLabel(nm(focus));
  if (!pic || !n) return <p className="small muted">What clinches a spot can be worked out once 16 or fewer games are left. There are {left} now.</p>;
  const st = n.status.get(focus)!, by = n.byeStatus.get(focus)!;
  const say = (d: ReturnType<typeof describe>, verb: string) => {
    if (!d) return `${first} ${verb} in some combinations of Week ${n.week} results (too many to list here).`;
    if (d.all) return `${first} ${verb} no matter what happens in Week ${n.week}.`;
    if (d.none) return null;
    return `${first} ${verb} with ${d.any.map((t) => t.map((l) => litText(l, pic.games, n.idx, focus, nm)).join(' AND ')).join(' OR ')}.`;
  };
  const myGame = n.idx.findIndex((gi) => pic.games[gi].a === focus || pic.games[gi].b === focus);
  const already = st.every((s) => s === 'clinched') ? 'clinched' : st.every((s) => s === 'eliminated') ? 'eliminated' : null;
  const clinch = already ? null : say(describe(n.idx.length, (c) => st[c] === 'clinched'), n.last ? 'makes the playoffs' : 'clinches a playoff spot');
  const elim = already ? null : say(describe(n.idx.length, (c) => st[c] === 'eliminated'), 'is eliminated');
  const bye = byeCut && !by.every((s) => s === 'clinched') && by.some((s) => s === 'clinched') ? say(describe(n.idx.length, (c) => by[c] === 'clinched'), 'clinches the bye') : null;
  const s = played.reduce((r, g) => { if (g.a === focus) r[g.aPts > g.bPts ? 0 : 1]++; if (g.b === focus) r[g.bPts > g.aPts ? 0 : 1]++; return r; }, [0, 0]);
  // what if they lose: each other game that changes their fate
  const lose = myGame >= 0 ? (() => {
    const g = pic.games[n.idx[myGame]]; const loseBit = g.a === focus ? 0 : 1;
    const combos = Array.from({ length: 1 << n.idx.length }, (_, c) => c).filter((c) => ((c >> myGame) & 1) === loseBit);
    const fate = (cs: number[]) => { const v = new Set(cs.map((c) => st[c])); return v.size === 1 ? [...v][0] : 'depends'; };
    const lines: string[] = [];
    n.idx.forEach((gi, j) => {
      if (j === myGame) return;
      const og = pic.games[gi];
      const fa = fate(combos.filter((c) => ((c >> j) & 1) === 1)), fb = fate(combos.filter((c) => ((c >> j) & 1) === 0));
      if (fa === fb) return;
      const say1 = (f: string) => (f === 'clinched' ? `${first} is in` : f === 'eliminated' ? `${first} is out` : f === 'tb' ? 'it goes to the tiebreakers' : f === 'alive' ? `${first} is still alive` : 'it depends on other games');
      lines.push(`${nm(og.b)} loses → ${say1(fa)}.`, `${nm(og.a)} loses → ${say1(fb)}.`);
    });
    const overall = fate(combos);
    return { lines, overall };
  })() : null;
  const tone = already === 'clinched' || (clinch && !elim) ? 'good' : already === 'eliminated' ? 'bad' : '';
  return (
    <section>
      <div className={`pp-cond ${tone}`}>
        {already === 'clinched' && <h3>{first} has clinched a playoff spot</h3>}
        {already === 'eliminated' && <h3>{first} is eliminated</h3>}
        {clinch && <h3>{clinch}</h3>}
        {myGame >= 0 && !already && <p className="small">Record now {s[0]}–{s[1]}; a win in Week {n.week} makes it {s[0] + 1}–{s[1]}.</p>}
        {elim && <p>{elim}</p>}
        {bye && <p>{bye}</p>}
        {!clinch && !already && !elim && <p>{first}’s spot won’t be settled in Week {n.week}.</p>}
      </div>
      {lose && !already && (
        <details className="card pp-lose" open>
          <summary>What if {first} loses?</summary>
          {lose.lines.length ? lose.lines.map((l) => <p key={l}>{l}</p>) : <p>{lose.overall === 'clinched' ? `${first} is in either way.` : lose.overall === 'eliminated' ? `${first} is out with a loss.` : lose.overall === 'tb' ? 'It goes to the tiebreakers.' : `No single other game decides it; ${first} stays alive.`}</p>}
          {n.last && lose.lines.some((l) => l.includes('tiebreakers')) && <p className="small muted">“Tiebreakers” means teams finish with the same record; the order is decided as shown in Compare tiebreakers below.</p>}
        </details>
      )}
      {!already && <p className="muted small">Checked against every combination of the {plural(pic.games.length, 'game')} left. A tie that would come down to Points For can’t be known ahead of time, so it never counts as clinched or eliminated.</p>}
    </section>
  );
}

function Tiebreakers({ teams, played, div, now, nm, h2h, season, focus, cut }: { teams: OTeam[]; played: Played[]; div: number; now: ReturnType<typeof scenario>; nm: (k: string) => string; h2h: boolean; season: string; focus: string; cut: number }) {
  const dt = teams.filter((t) => t.div === div).sort((a, b) => now.seedOf.get(a.key)! - now.seedOf.get(b.key)!);
  const dflt = dt.find((t) => t.key === focus) ? [focus, dt[now.seedOf.get(focus)! === cut ? cut : cut - 1]?.key ?? dt[0].key] : [dt[cut - 1]?.key, dt[cut]?.key];
  const [pair, setPair] = useState<[string, string]>([dflt[0] ?? dt[0].key, dflt[1] && dflt[1] !== dflt[0] ? dflt[1] : dt[1]?.key ?? dt[0].key]);
  const [x, y] = pair;
  const sx = now.st.get(x)!, sy = now.st.get(y)!;
  const wp = (s: { wins: number; losses: number; ties: number }) => { const g = s.wins + s.losses + s.ties; return g ? (s.wins + s.ties / 2) / g : 0; };
  let hx = 0, hy = 0; for (const g of played) { if ((g.a === x && g.b === y) || (g.a === y && g.b === x)) { const xp = g.a === x ? g.aPts : g.bPts, yp = g.a === x ? g.bPts : g.aPts; if (xp > yp) hx++; else if (yp > xp) hy++; } }
  const sr = rulesForSeason(season);
  const steps: [string, string, string, number][] = [
    ['Record', `${sx.wins}–${sx.losses}${sx.ties ? `–${sx.ties}` : ''}`, `${sy.wins}–${sy.losses}${sy.ties ? `–${sy.ties}` : ''}`, Math.sign(wp(sx) - wp(sy))],
    ...(h2h ? [['Head-to-head', `${hx}–${hy}`, `${hy}–${hx}`, Math.sign(hx - hy)] as [string, string, string, number]] : []),
    ['Points for', whole(sx.pf), whole(sy.pf), Math.sign(sx.pf - sy.pf)],
    ['Points against', whole(sx.pa), whole(sy.pa), Math.sign(sy.pa - sx.pa)],
  ];
  const decider = steps.findIndex((s) => s[3] !== 0);
  return (
    <section>
      <div className="sechead"><h2>Compare tiebreakers</h2></div>
      <div className="card pad">
        <div className="pp-sel">{[0, 1].map((i) => <select key={i} aria-label={i ? 'Second manager' : 'First manager'} value={pair[i]} onChange={(e) => setPair(i ? [x, e.target.value] : [e.target.value, y])}>{teams.filter((t) => t.div === div).map((t) => <option key={t.key} value={t.key}>{nm(t.key)}</option>)}</select>)}</div>
        <div className="pp-tb">
          <div className="pp-tb-row head"><span>Step</span><span>{nm(x)}</span><span>{nm(y)}</span></div>
          {steps.map((s, i) => <div key={s[0]} className={`pp-tb-row ${i === decider ? 'dec' : ''}`}><span>{i + 1}. {s[0]}</span><span className={s[3] > 0 ? 'win' : ''}>{s[1]}</span><span className={s[3] < 0 ? 'win' : ''}>{s[2]}</span></div>)}
        </div>
        <p className="small">{x === y ? 'Pick two different managers.' : decider < 0 ? 'Dead even on every step: a recorded coin flip decides.' : decider === 0 ? `${nm(steps[0][3] > 0 ? x : y)} is ahead on record; the tiebreakers only matter if the records end up the same.` : `If they finish tied, ${steps[decider][0].toLowerCase()} decides it right now: ${nm(steps[decider][3] > 0 ? x : y)}.`} {decider >= 0 && steps[decider][0] === 'Points against' ? '(Fewer points against wins.)' : ''}</p>
        <p className="muted small">Order from <Link to={ruleHref(sr.tiebreakRule, sr.book)}>{sr.tiebreakRule}</Link> ({sr.label}){h2h ? '' : '; no head-to-head step that season'}. Points against: fewer is better. Three-way ties restart from the top for the teams still tied.</p>
      </div>
    </section>
  );
}

function StandingsAsOf({ teams, played, divs, nm, cut, byeCut, h2h, wk }: { teams: OTeam[]; played: Played[]; divs: number[]; nm: (k: string) => string; cut: number; byeCut: number; h2h: boolean; wk: number }) {
  const sc = scenario(teams, played, [], {}, h2h);
  return (
    <div className={divs.length > 1 ? 'grid g2e' : ''}>
      {divs.map((d) => (
        <section key={d} className="card pad">
          <h3 style={{ marginTop: 0 }}>{divs.length > 1 ? `Division ${d}` : 'Standings'} <span className="muted small">before Week {wk}</span></h3>
          <div className="pp-race flat">
            <div className="pp-row head s"><span>Seed</span><span>Manager</span><span>Record</span><span>PF</span><span>PA</span></div>
            {teams.filter((t) => t.div === d).sort((a, b) => sc.seedOf.get(a.key)! - sc.seedOf.get(b.key)!).map((t, i) => { const s = sc.st.get(t.key)!; return (
              <div key={t.key} className={`pp-row s ${i + 1 === cut ? 'line' : ''}`}><span className="mono">{i + 1}{i < byeCut ? '*' : ''}</span><span>{nm(t.key)}</span><span className="mono">{s.wins}–{s.losses}{s.ties ? `–${s.ties}` : ''}</span><span className="mono">{whole(s.pf)}</span><span className="mono">{whole(s.pa)}</span></div>); })}
          </div>
        </section>
      ))}
      <p className="muted small">Seeds with the league tiebreakers, counting only games before this week.{byeCut ? ' * first-round bye.' : ''} Dashed line: the playoff cut.</p>
    </div>
  );
}

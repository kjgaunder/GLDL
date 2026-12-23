import { cap, he, his } from '../lib/pronoun';
import { liveParams } from '../lib/query';
// Championship Graveyard: the best GLDL teams that didn't win the title. Ranked by a season-adjusted rating,
// with a card for each team (record, seed, best players, best week, how it ended, the missed chance) and
// "what if" checks against the other playoff teams that week.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { memoOn } from '../lib/memo';
import { useAll, usePlayers } from './exploreData';
import { playerName, playerPositions, type AllData } from '../lib/allData';
import { personName, teamPeopleLabel, shortTeam } from '../lib/model';
import { FINISH_LABEL, GRAVE_PARTS, strength, teamSeasons, type TeamSeason } from '../lib/seasonTeams';
import { optimalLineup } from '../lib/analytics';
import { isTitleRace } from '../lib/byeEffect';
import { gameHref } from '../lib/games';
import { usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole, pct, scoreLine } from '../lib/format';

type Key = 'rating' | 'pct' | 'avg' | 'allPlay' | 'diff' | 'maxPf' | 'rel' | 'seed' | 'sd';
const SORTS: [Key, string][] = [['rating', 'Graveyard rating'], ['pct', 'Win %'], ['avg', 'Points per game'], ['rel', 'vs league average'], ['allPlay', 'All-play win %'], ['diff', 'Point differential'], ['maxPf', 'Best possible points'], ['seed', 'Playoff seed'], ['sd', 'Consistency']];
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
const rec = (t: TeamSeason) => `${t.w}–${t.l}${t.t ? `–${t.t}` : ''}`;

export default function Graveyard() {
  const all = useAll();
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'rank', label: 'Rankings' }, { key: 'cats', label: 'Categories' }, { key: 'how', label: 'How it’s rated' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const posOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? ['DEF'] : playerPositions(players.data, pid));
  const ts = useMemo(() => (all.data && players.data ? memoOn([all.data, players.data], 'teamSeasons', () => teamSeasons(all.data!.seasons, all.data!.games, all.data!.raw, posOf)) : null), [all.data, players.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const S = useMemo(() => (ts ? strength(ts) : null), [ts]);
  if (!all.data || !ts || !S) return <><Head /><DataStatus states={[all, players]} /><Skeleton rows={4} h={60} /></>;
  const done = ts.filter((t) => t.complete && t.finish !== 'champion');
  const seasons = [...new Set(done.map((t) => t.season))].sort().reverse();
  const season = sp.get('season') ?? 'all', fin = sp.get('fin') ?? 'all', who = sp.get('who') ?? '';
  const people = [...new Set(done.flatMap((t) => t.people))].filter((p) => !p.startsWith('unmapped:')).sort((a, b) => personName(a).localeCompare(personName(b)));
  const rows = done.filter((t) => (season === 'all' || t.season === season) && (fin === 'all' || (fin === 'playoff' ? t.playoff : !t.playoff)) && (!who || t.people.includes(who)));
  return (
    <>
      <Head />
      <DataStatus states={[all, players]} />
      {bar}
      {tab !== 'how' && <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value === 'all' ? null : e.target.value)}><option value="all">All finished seasons</option>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="How it ended" value={fin} onChange={(e) => set('fin', e.target.value === 'all' ? null : e.target.value)}><option value="all">Every non-champion</option><option value="playoff">Made the playoffs</option><option value="missed">Missed the playoffs</option></select>
        <select aria-label="Manager" value={who} onChange={(e) => set('who', e.target.value || null)}><option value="">Everyone</option>{people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select>
      </div>}
      {!done.length && tab !== 'how' ? <div className="card empty">No finished GLDL seasons in the Sleeper data yet. The Graveyard fills in when a season ends.</div> : <>
        {tab === 'rank' && <Rankings rows={rows} S={S} all={ts} raw={all.data.raw} players={players.data} posOf={posOf} sort={(sp.get('sort') as Key) || 'rating'} setSort={(k) => set('sort', k === 'rating' ? null : k)} />}
        {tab === 'cats' && <Cats rows={rows} S={S} all={ts} raw={all.data.raw} players={players.data} posOf={posOf} />}
      </>}
      {tab === 'how' && <How />}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall">League history</Link></div><h1>Championship Graveyard</h1></div></div>; }
type Str = ReturnType<typeof strength>;
const val = (t: TeamSeason, k: Key, S: Str): number => k === 'rating' ? S.get(t)!.score : k === 'pct' ? t.pct : k === 'avg' ? t.avg : k === 'rel' ? t.relAvg : k === 'allPlay' ? t.allPlay : k === 'diff' ? t.diff / Math.max(1, t.games) : k === 'maxPf' ? (t.maxPf ?? -1) / Math.max(1, t.games) : k === 'seed' ? -(t.seed ?? 99) : -t.sd;
const show = (t: TeamSeason, k: Key, S: Str) => k === 'rating' ? String(S.get(t)!.score) : k === 'pct' ? pct(t.pct) : k === 'avg' ? whole(t.avg) : k === 'rel' ? `${t.relAvg >= 1 ? '+' : '−'}${Math.abs(Math.round((t.relAvg - 1) * 100))}%` : k === 'allPlay' ? pct(t.allPlay) : k === 'diff' ? `${t.diff >= 0 ? '+' : '−'}${margin(Math.abs(t.diff))}` : k === 'maxPf' ? (t.maxPf == null ? '—' : whole(t.maxPf)) : k === 'seed' ? (t.seed == null ? '—' : `No. ${t.seed}`) : whole(t.sd);

function Rankings({ rows, S, all, raw, players, posOf, sort, setSort }: { rows: TeamSeason[]; S: Str; all: TeamSeason[]; raw: AllData['raw']; players: Pl; posOf: (p: string) => string[]; sort: Key; setSort: (k: Key) => void }) {
  const [asc, setAsc] = useState(false);
  const [open, setOpen] = useState<TeamSeason | null>(null);
  const [count, setCount] = useState(15);
  const sorted = [...rows].sort((a, b) => (asc ? -1 : 1) * (val(b, sort, S) - val(a, sort, S)));
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">Best teams that didn’t win</h2><span><select aria-label="Rank by" value={sort} onChange={(e) => setSort(e.target.value as Key)}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select> <button className="chip" onClick={() => setAsc(!asc)} aria-label="Reverse order">{asc ? '▲' : '▼'}</button></span></div>
      <div className="sob-mgr">{sorted.slice(0, count).map((t, i) => (
        <div key={t.season + t.key} className={`card ${open === t ? 'open' : ''}`}>
          <button className="sob-mh gy-h" onClick={() => setOpen(open === t ? null : t)} aria-expanded={open === t}><span className="gy-rk">{asc ? sorted.length - i : i + 1}</span><span><b>{t.season} · {teamPeopleLabel(t.people)}</b><small>{rec(t)} · {FINISH_LABEL[t.finish]}</small></span><em>{show(t, sort, S)}</em></button>
          {open === t && <SeasonCard t={t} S={S} all={all} raw={raw} players={players} posOf={posOf} />}
        </div>))}
      </div>
      {sorted.length > count && <button className="linkish" onClick={() => setCount(count + 30)}>Show more ({sorted.length - count} left) ›</button>}
    </>
  );
}

function SeasonCard({ t, S, all, raw, players, posOf }: { t: TeamSeason; S: Str; all: TeamSeason[]; raw: AllData['raw']; players: Pl; posOf: (p: string) => string[] }) {
  const A = useAll().data;
  const sd = A?.seasons.find((s) => s.season === t.season);
  const weeks = raw[t.season]?.raw ?? {};
  const top = new Map<string, number>();
  for (const w of t.weekly.map((x) => x.week)) { const m = weeks[w]?.find((x) => x.roster_id === t.rosterId); for (const p of m?.starters ?? []) if (p && p !== '0') top.set(p, (top.get(p) ?? 0) + (m?.players_points?.[p] ?? 0)); }
  const best = [...top].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const bestWeek = [...t.weekly].sort((a, b) => b.pts - a.pts)[0];
  const e = t.elim;
  const opp = e ? (e.a.key === t.key ? e.b : e.a) : null, me = e ? (e.a.key === t.key ? e.a : e.b) : null;
  // the missed chance: the best legal lineup in the elimination game
  let missed: { opt: number; gain: number } | null = null;
  if (e && me && e.weeks.length === 1 && sd) {
    const m = weeks[e.weeks[0]]?.find((x) => x.roster_id === t.rosterId);
    if (m?.players?.length) { const opt = optimalLineup(m.players.map((id) => ({ id, positions: posOf(id), points: m.players_points?.[id] ?? 0 })), sd.league.roster_positions ?? []).total; missed = { opt, gain: opt - me.points }; }
  }
  // what if: this team's score that week against every other playoff team still alive
  const rivals = e && me ? (A?.games ?? []).filter((g) => g.season === t.season && isTitleRace(g) && g.weeks[0] === e.weeks[0]).flatMap((g) => [g.a, g.b]).filter((s) => s.key !== t.key) : [];
  const beat = me ? rivals.filter((s) => me.points > s.points).length : 0;
  const later = e && me ? (A?.games ?? []).filter((g) => g.season === t.season && isTitleRace(g) && g.weeks[0] > e.weeks[e.weeks.length - 1] && (g.a.key === opp!.key || g.b.key === opp!.key)) : [];
  const parts = S.get(t)!.parts;
  return (
    <div className="sob-mb">
      <div className="nm-kv">
        <span>Owner</span><b>{teamPeopleLabel(t.people)}</b>
        <span>Team name</span><b>{t.teamName}</b>
        <span>Record</span><b>{rec(t)} ({pct(t.pct)})</b>
        <span>Seed</span><b>{t.seedLabel || '—'}</b>
        <span>Finish</span><b>{FINISH_LABEL[t.finish]}</b>
        <span>Points</span><b>{whole(t.pf)} · No. {t.pfRank} · {whole(t.avg)} a week</b>
        <span>All-play</span><b>{t.allPlayW}–{t.allPlayL} ({pct(t.allPlay)})</b>
        <span>Graveyard rating</span><b>{S.get(t)!.score} / 100</b>
      </div>
      <p className="small muted">Season z-scores: {GRAVE_PARTS.map(([l], i) => `${l} ${parts[i] == null ? '—' : (parts[i]! >= 0 ? '+' : '') + parts[i]!.toFixed(1)}`).join(' · ')}</p>
      {best.length > 0 && <p><b>Best players:</b> {best.map(([p, x]) => `${playerName(players, p)} (${whole(x)})`).join(', ')}</p>}
      {bestWeek && <p><b>Best week:</b> Week {bestWeek.week}, {whole(bestWeek.pts)} points.</p>}
      {e && me && opp ? <div className="bye-wi">
        <h4>How it ended</h4>
        <p>{e.label} · Week {e.weeks.join('–')}: <Link to={gameHref(e)}>{scoreLine(me.points, opp.points).pair}</Link> to {teamPeopleLabel(opp.people)}, by {scoreLine(me.points, opp.points).margin}.</p>
        {missed && <p className="sob-say need">{(() => { const sl = scoreLine(missed.opt, opp.points); return missed.gain > opp.points - me.points ? `The best legal lineup that week scored ${sl.a} to ${shortTeam(opp.people)}’s ${sl.b}, enough to win by ${sl.margin}. Biggest missed opportunity.` : missed.gain > 0.005 ? `The best legal lineup scored ${sl.a} to ${shortTeam(opp.people)}’s ${sl.b}, still ${sl.margin} short.` : `${cap(he(t.people))} started the best lineup ${he(t.people)} had.`; })()}</p>}
        {rivals.length > 0 && <p className="small"><b>What if (hypothetical):</b> that week’s {whole(me.points)} would have beaten {beat} of the {rivals.length} other playoff teams.</p>}
        {later.length > 0 && <p className="small"><b>Later rounds (hypothetical):</b> {later.map((g) => { const o = g.a.key === opp.key ? g.b : g.a; const m = (A?.raw ?? {})[t.season]?.raw[g.weeks[0]]?.find((x) => x.roster_id === t.rosterId); const mine = m ? m.custom_points ?? m.points ?? null : null; return mine == null || !m?.starters?.length ? `${g.label}: no lineup recorded` : `${g.label}: ${his(t.people)} lineup scored ${whole(mine)} vs ${shortTeam(o.people)}’s ${whole(o.points)} (${mine > o.points ? 'would have won' : 'would have lost'})`; }).join('; ')}.</p>}
      </div> : !t.playoff ? <p className="sob-say">Missed the playoffs{all.some((x) => x.season === t.season && x.playoff && x.pf < t.pf) ? `, while outscoring ${all.filter((x) => x.season === t.season && x.playoff && x.pf < t.pf).length} playoff team(s)` : ''}.</p> : null}
    </div>
  );
}

function Cats({ rows, S, all, raw, players, posOf }: { rows: TeamSeason[]; S: Str; all: TeamSeason[]; raw: AllData['raw']; players: Pl; posOf: (p: string) => string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const by = (f: (t: TeamSeason) => number, filter: (t: TeamSeason) => boolean = () => true) => rows.filter(filter).sort((a, b) => f(b) - f(a))[0];
  const elimMargin = (t: TeamSeason) => (t.elim ? Math.abs(t.elim.a.points - t.elim.b.points) : Infinity);
  const seasonBest = (t: TeamSeason) => all.filter((x) => x.season === t.season && x.playoff).sort((a, b) => S.get(b)!.score - S.get(a)!.score)[0] === t;
  const cats: [string, string, TeamSeason | undefined][] = [
    ['best', 'Best team to never win', by((t) => S.get(t)!.score)],
    ['collapse', 'Biggest playoff collapse', by((t) => S.get(t)!.score, (t) => t.playoff && t.finish === 'firstround' || (t.playoff && t.seed === 1 && t.finish !== 'runnerup'))],
    ['wasted', 'Most dominant regular season wasted', by((t) => t.pct * 100 + t.allPlay)],
    ['points', 'Highest-scoring non-champion', by((t) => t.relAvg)],
    ['final', 'Most heartbreaking championship loss', by((t) => -elimMargin(t), (t) => t.finish === 'runnerup')],
    ['semi', 'Best eliminated semifinalist', by((t) => S.get(t)!.score, (t) => t.finish === 'semifinal')],
    ['missed', 'Strongest team to miss the playoffs', by((t) => S.get(t)!.score, (t) => !t.playoff)],
    ['talent', 'Most talented roster without a title', by((t) => (t.maxPf ?? -1) / Math.max(1, t.games), (t) => t.maxPf != null)],
    ['favorite', 'Biggest favorite to fall short', by((t) => S.get(t)!.score, (t) => t.playoff && seasonBest(t))],
  ];
  return (
    <>
      <h2 className="ww-h">Graveyard categories</h2>
      <div className="sob-mgr">{cats.map(([k, l, t]) => (
        <div key={k} className={`card ${open === k ? 'open' : ''}`}>
          <button className="sob-mh" onClick={() => setOpen(open === k ? null : k)} disabled={!t} aria-expanded={open === k}><span><b>{l}</b><small>{t ? `${t.season} · ${teamPeopleLabel(t.people)} · ${rec(t)} · ${FINISH_LABEL[t.finish]}` : 'Nobody yet'}</small></span><span /><em>{t ? S.get(t)!.score : '—'}</em></button>
          {open === k && t && <SeasonCard t={t} S={S} all={all} raw={raw} players={players} posOf={posOf} />}
        </div>))}
      </div>
      <p className="small muted">The number on each row is the Graveyard rating. Categories use the filters above.</p>
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>Graveyard rating (0–100)</h3>
      <p>Each team gets a z-score <i>within its own season</i> for five things: win %, points per game, all-play win %, point differential per game, and best possible points per game (the best legal lineup each week, when Sleeper has the full roster). The rating is the average z-score, shown as 50 + 15 × z and kept between 0 and 100. 50 is a normal team for that season; 80 is about two standard deviations above.</p>
      <p>Comparing inside each season is what makes 8-team and 10-team years, 4-team and 6-team playoffs, and different scoring settings fair to compare.</p>
      <h3>Other numbers</h3>
      <ul>
        <li><b>All-play:</b> your score against every other team each week.</li>
        <li><b>vs league average:</b> your weekly average compared with that season’s league average.</li>
        <li><b>Consistency:</b> the standard deviation of weekly scores (lower is steadier).</li>
        <li><b>Biggest missed opportunity:</b> the best legal lineup in the elimination game, from that week’s full roster.</li>
        <li><b>What if:</b> hypothetical. Your real score that week against the other teams still alive, and your real lineup in later weeks against the team that knocked you out’s next opponent. Never part of official results.</li>
      </ul>
      <p className="small muted">Only finished seasons count. Champions are never in the Graveyard.</p>
    </div>
  );
}

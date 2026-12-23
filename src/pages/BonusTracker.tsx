import { liveParams } from '../lib/query';
// 50+ Yard Bonus Tracker: every long touchdown that earned GLDL's bonus, who got the points (and whether they
// were started), the games the bonus decided, and a simulator for other bonus values and distances.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { loadWeekStats } from './statsData';
import { useAfter } from '../lib/hooks';
import { playerName } from '../lib/allData';
import { personName, shortTeam, teamPeopleLabel, type Game, type SeasonData } from '../lib/model';
import { fantasyPoints } from '../lib/scoring';
import { bonusPlays, bonusRules, distinctPlays, keyAt, rescore, won, type BonusGame, type BonusPlay, type BonusRule } from '../lib/bonus';
import { ctxFor, field } from '../lib/replay';
import { isTitleGame } from '../lib/byeEffect';
import { usePageTab, useResetParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, rate, whole, scorePair } from '../lib/format';

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
const KIND: Record<BonusRule['kind'], string> = { pass: 'Passing TD', rush: 'Rushing TD', rec: 'Receiving TD' };
interface SeasonPack { sd: SeasonData; raw: Record<number, import('../lib/sleeper').SMatchup[]>; rules: BonusRule[]; plays: BonusPlay[]; stats: Map<number, Map<string, Record<string, number>>>; games: Game[]; missing: number[] }

export default function BonusTracker() {
  const all = useAll();
  const players = usePlayers();
  const moves = useMoves(all.data);
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'overview', label: 'Overview' }, { key: 'log', label: 'Play log' }, { key: 'sim', label: 'Simulator' }, { key: 'impact', label: 'History' }, { key: 'how', label: 'How it’s verified' }]);
  const reset = useResetParams();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.final));
  const season = sp.get('season') ?? seasons[0]?.season ?? '';
  const chosen = season === 'all' ? seasons : seasons.filter((s) => s.season === season);
  const packs = useAfter(moves, (all.data && moves.data) || tab === 'how', async () => {
    if (!all.data || !moves.data || tab === 'how') return null;
    const out: SeasonPack[] = [];
    for (const sd of chosen) {
      const games = all.data.games.filter((g) => g.season === sd.season && g.final && g.weeks.length === 1);
      const weeks = [...new Set(games.map((g) => g.weeks[0]))].sort((a, b) => a - b);
      const rules = bonusRules(sd.league.scoring_settings ?? {});
      const { stats, meta, missing } = await loadWeekStats(sd.season, weeks);
      const wr = moves.data.wr.filter((w) => w.season === sd.season);
      const at = (week: number, pid: string) => { const r = wr.find((w) => w.week === week && w.players.includes(pid)); return r ? { roster: r.roster, started: r.starters.includes(pid) } : null; };
      const sc = sd.league.scoring_settings ?? {};
      out.push({ sd, raw: all.data.raw[sd.season]?.raw ?? {}, rules, games, stats, missing, plays: rules.length ? bonusPlays(sd.season, stats, meta, rules, (st) => fantasyPoints(st, sc), at) : [] });
    }
    return out;
  }, [all.data, moves.data, season, tab === 'how']);
  if (!all.data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  const P = packs.data ?? [];
  const noRule = P.length > 0 && P.every((p) => !p.rules.length);
  return (
    <>
      <Head />
      <DataStatus states={[all, players, moves, packs]} />
      {bar}
      {tab !== 'how' && <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab })}><option value="all">All years</option>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        {(tab === 'log' || tab === 'overview') && <select aria-label="Type" value={sp.get('kind') ?? ''} onChange={(e) => set('kind', e.target.value || null)}><option value="">All play types</option><option value="rush">Rushing</option><option value="rec">Receiving</option><option value="pass">Passing</option></select>}
      </div>}
      {tab !== 'how' && (packs.loading || !packs.data) && <Skeleton rows={3} h={60} />}
      {noRule && tab !== 'how' && <div className="card empty">This season’s Sleeper scoring has no long-touchdown bonus setting, so qualifying plays can’t be identified from Sleeper data. The rulebook lists +5 for 50+ yard touchdowns; see How it’s verified.</div>}
      {P.some((p) => p.missing.length) && tab !== 'how' && <p className="small muted">Weeks without Sleeper stats are left out: {P.filter((p) => p.missing.length).map((p) => `${p.sd.season} wk ${p.missing.join(', ')}`).join('; ')}.</p>}
      {P.length > 0 && !noRule && <>
        {tab === 'overview' && <Overview P={P} kind={sp.get('kind')} players={players.data} />}
        {tab === 'log' && <Log P={P} kind={sp.get('kind')} players={players.data} />}
        {tab === 'sim' && <Sim P={P} allGames={all.data.games} />}
        {tab === 'impact' && <Impact P={P} players={players.data} />}
      </>}
      {tab === 'how' && <How rules={bonusRules((seasons[0]?.league.scoring_settings) ?? {})} />}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/teams?tab=power">League analytics</Link></div><h1>50+ yard bonus tracker</h1></div></div>; }
const nmOf = (P: SeasonPack[], season: string, rid: number | null) => (rid == null ? 'Free agent' : shortTeam(P.find((p) => p.sd.season === season)?.sd.teams.find((t) => t.rosterId === rid)?.people ?? []));
const allPlays = (P: SeasonPack[], kind?: string | null) => P.flatMap((p) => p.plays).filter((x) => !kind || x.kind === kind);

function Overview({ P, kind, players }: { P: SeasonPack[]; kind: string | null; players: Pl }) {
  const ps = allPlays(P, kind);
  const owned = ps.filter((x) => x.owner != null);
  const weeks = new Set(P.flatMap((p) => [...p.stats.keys()].map((w) => `${p.sd.season}|${w}`))).size;
  const by = <K extends string>(f: (x: BonusPlay) => K) => { const m = new Map<K, number>(); for (const x of ps) m.set(f(x), (m.get(f(x)) ?? 0) + x.bonus); return [...m].sort((a, b) => b[1] - a[1]); };
  const decided = P.reduce((t, p) => t + rescore(p.games, rawOf(p), p.stats, p.rules, 0, p.rules[0].dist).filter((g) => won(g.cur, 0) !== won(g.test, 0) && g.cur[0] !== g.cur[1]).length, 0);
  return (
    <>
      <h2 className="ww-h">League overview</h2>
      <div className="lk-cards"><div><b>{distinctPlays(ps)}</b><span>qualifying plays</span></div><div><b>{whole(ps.reduce((t, x) => t + x.bonus, 0))}</b><span>bonus points</span></div><div><b>{decided}</b><span>games decided</span></div></div>
      <div className="nm-kv"><span>Average bonuses a week (all NFL players)</span><b>{weeks ? rate(ps.reduce((t, x) => t + x.count, 0) / weeks) : '—'}</b><span>On GLDL rosters · started</span><b>{owned.length} · {owned.filter((x) => x.started).length}</b></div>
      <Bars title="By season" rows={by((x) => x.season)} label={(k) => k} />
      <Bars title="By franchise (started)" rows={(() => { const m = new Map<string, number>(); for (const x of ps) if (x.owner != null && x.started) m.set(nmOf(P, x.season, x.owner), (m.get(nmOf(P, x.season, x.owner)) ?? 0) + x.bonus); return [...m].sort((a, b) => b[1] - a[1]); })()} label={(k) => k} />
      <Bars title="By player" rows={by((x) => x.pid)} label={(k) => playerName(players, k)} />
      <Bars title="By position" rows={by((x) => players?.[x.pid]?.position ?? '?')} label={(k) => k} />
      <Bars title="By play type" rows={by((x) => x.kind)} label={(k) => KIND[k as BonusRule['kind']]} />
      <p className="small muted">Bonus points for every NFL player, GLDL-rostered or not. “Games decided” are GLDL games whose winner changes with no bonus at all.</p>
    </>
  );
}
const rawOf = (p: SeasonPack) => p.raw;

function Log({ P, kind, players }: { P: SeasonPack[]; kind: string | null; players: Pl }) {
  const [only, setOnly] = useState<'all' | 'gldl' | 'started'>('gldl');
  const [open, setOpen] = useState<string | null>(null);
  const ps = allPlays(P, kind).filter((x) => only === 'all' || (only === 'gldl' ? x.owner != null : x.started)).sort((a, b) => b.season.localeCompare(a.season) || b.week - a.week || b.bonus - a.bonus);
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">Play log</h2><select aria-label="Which players" value={only} onChange={(e) => setOnly(e.target.value as 'all')}><option value="gldl">On GLDL rosters</option><option value="started">Started in GLDL</option><option value="all">Every NFL player</option></select></div>
      {!ps.length ? <div className="card empty">No qualifying plays for these filters.</div> : <div className="sob-mgr">{ps.slice(0, 80).map((x) => { const k = `${x.season}${x.week}${x.pid}${x.kind}`; return (
        <div key={k} className={`card ${open === k ? 'open' : ''}`}>
          <button className="sob-mh" onClick={() => setOpen(open === k ? null : k)}><span><b>{playerName(players, x.pid)}</b><small>{x.season} Wk {x.week} · {KIND[x.kind]}{x.count > 1 ? ` ×${x.count}` : ''} · {x.owner == null ? 'free agent' : `${nmOf(P, x.season, x.owner)}${x.started ? ', started' : ', bench'}`}</small></span><span /><em className={x.started ? 'up' : ''}>+{whole(x.bonus)}</em></button>
          {open === k && <div className="sob-mb"><div className="nm-kv">
            <span>NFL game</span><b>{x.team && x.opp ? `${x.team} vs ${x.opp}` : '—'}</b>
            <span>Fantasy owner then</span><b>{x.owner == null ? 'Not on a GLDL roster' : nmOf(P, x.season, x.owner)}</b>
            <span>Lineup</span><b>{x.owner == null ? '—' : x.started ? 'Started' : 'Bench'}</b>
            <span>Distance</span><b>{x.longest ? `${x.longest} yards (his longest play that week)` : `${P.find((p) => p.sd.season === x.season)!.rules.find((r) => r.kind === x.kind)!.dist}+ yards`}</b>
            <span>Base · bonus · total points</span><b>{whole(x.base)} · +{whole(x.bonus)} · {whole(x.total)}</b>
            <span>Play description</span><b>Not in Sleeper’s stats</b>
          </div></div>}
        </div>); })}</div>}
      {ps.length > 80 && <p className="small muted">Showing the newest 80 of {ps.length}.</p>}
    </>
  );
}

function Sim({ P, allGames }: { P: SeasonPack[]; allGames: Game[] }) {
  const cur = P[0].rules[0];
  const [val, setVal] = useState(cur.value), [dist, setDist] = useState(cur.dist), [custom, setCustom] = useState('');
  const has40 = P.some((p) => [...p.stats.values()].some((m) => [...m.values()].some((s) => keyAt(cur, 40) in s)));
  const v = custom !== '' ? Number(custom) : val;
  const res = P.map((p) => ({ p, g: rescore(p.games, rawOf(p), p.stats, p.rules, v, dist) }));
  const flips = res.flatMap(({ p, g }) => g.filter((x) => won(x.cur, 0) !== won(x.test, 0) && x.cur[0] !== x.cur[1]).map((x) => ({ p, x })));
  return (
    <>
      <h2 className="ww-h">What if the bonus were different?</h2>
      <div className="td-presets">{[cur.value, 0, 1, 2, 3, 10].map((x, i) => <button key={i} className={`chip ${custom === '' && val === x ? 'on' : ''}`} onClick={() => { setVal(x); setCustom(''); }}>{i === 0 ? `Existing +${x}` : x === 0 ? 'No bonus' : `+${x}`}</button>)}</div>
      <div className="td-vals"><label><span>Custom bonus</span><input type="number" step={0.5} value={custom} placeholder="e.g. 4" onChange={(e) => setCustom(e.target.value)} /></label>
        <label><span>Qualifying distance</span><select value={dist} onChange={(e) => setDist(Number(e.target.value))}><option value={cur.dist}>{cur.dist}+ yards</option>{has40 && cur.dist !== 40 && <option value={40}>40+ yards</option>}</select></label></div>
      {!has40 && <p className="small muted">Sleeper’s stats here only count {cur.dist}+ yard touchdowns, so the distance can’t change.</p>}
      <SimResult P={P} res={res} flips={flips} allGames={allGames} />
    </>
  );
}

function SimResult({ P, res, flips, allGames }: { P: SeasonPack[]; res: { p: SeasonPack; g: BonusGame[] }[]; flips: { p: SeasonPack; x: BonusGame }[]; allGames: Game[] }) {
  return (
    <>
      <p className="sob-say need"><b>Hypothetical.</b> {flips.length} game{flips.length === 1 ? '' : 's'} change winner. Lineups stay as set; only bonus points change.</p>
      {res.map(({ p, g }) => {
        const rec = (rid: number, k: 'cur' | 'test') => g.filter((x) => (x.a === rid || x.b === rid) && x.type === 'regular').reduce((t, x) => { const i = x.a === rid ? 0 : 1; return t + (won(x[k], i as 0 | 1) ? 1 : 0); }, 0);
        const ctx = ctxFor(p.sd, allGames);
        const full = ctx.reg.length > 0 && allGames.filter((x) => x.season === p.sd.season && x.type === 'regular').every((x) => x.final);
        const by = new Map(g.map((x) => [x.id, x]));
        const fa = full ? field(ctx) : null, fb = full ? field(ctx, ctx.reg.map((x) => { const s = by.get(x.id); return s ? { ...x, a: { ...x.a, points: s.test[0] }, b: { ...x.b, points: s.test[1] } } : x; })) : null;
        const title = g.find((x) => allGames.find((y) => y.id === x.id && isTitleGame(y)));
        const changed = p.sd.teams.filter((t) => rec(t.rosterId, 'cur') !== rec(t.rosterId, 'test'));
        return (
          <div key={p.sd.season} className="card sob-detail">
            <h3>{p.sd.season}</h3>
            {changed.length ? <div className="nm-kv">{changed.flatMap((t) => [<span key={t.key}>{teamPeopleLabel(t.people)}</span>, <b key={t.key + 'b'}>{rec(t.rosterId, 'cur')} → {rec(t.rosterId, 'test')} wins</b>])}</div> : <p className="small">No regular-season record changes.</p>}
            {fa && fb && <p className="small">{[...fb.inKeys].some((k) => !fa.inKeys.has(k)) ? `Playoffs: ${[...fb.inKeys].filter((k) => !fa.inKeys.has(k)).map((k) => shortTeam(p.sd.teams.find((t) => t.key === k)!.people)).join(', ')} in, ${[...fa.inKeys].filter((k) => !fb.inKeys.has(k)).map((k) => shortTeam(p.sd.teams.find((t) => t.key === k)!.people)).join(', ')} out.` : 'Same playoff teams.'}{[...fb.byeKeys].some((k) => !fa.byeKeys.has(k)) ? ' Byes change.' : ''}</p>}
            {title && won(title.cur, 0) !== won(title.test, 0) && <p className="sob-say need">The title game flips.</p>}
          </div>);
      })}
      {flips.length > 0 && <div className="card nm-lgl">{flips.map(({ p, x }) => <div key={x.id} className="nm-lg"><span><b>{p.sd.season} Wk {x.week}: {nmOf(P, p.sd.season, x.a)} vs {nmOf(P, p.sd.season, x.b)}</b><small>{scorePair(x.cur[0], x.cur[1])} → {scorePair(x.test[0], x.test[1])}</small></span><span /><em>{nmOf(P, p.sd.season, x.test[0] > x.test[1] ? x.a : x.b)}</em></div>)}</div>}
    </>
  );
}

function Impact({ P, players }: { P: SeasonPack[]; players: Pl }) {
  const games = P.flatMap((p) => rescore(p.games, rawOf(p), p.stats, p.rules, 0, p.rules[0].dist).map((g) => ({ p, g })));
  const gained = new Map<string, number>(), lost = new Map<string, number>(), allowed = new Map<string, number>(), bench = new Map<string, number>(), teamPts = new Map<string, number>(), teamTot = new Map<string, number>();
  const per = (p: SeasonPack, rid: number) => personName(p.sd.teams.find((t) => t.rosterId === rid)?.people[0] ?? '');
  let bestGap: { p: SeasonPack; g: BonusGame; d: number } | null = null, bestWeek: { p: SeasonPack; g: BonusGame; i: 0 | 1 } | null = null;
  for (const { p, g } of games) for (const i of [0, 1] as const) {
    const me = i ? g.b : g.a, op = i ? g.a : g.b, n = per(p, me), o = per(p, op);
    if (g.cur[0] !== g.cur[1] && won(g.cur, i) && !won(g.test, i)) { gained.set(n, (gained.get(n) ?? 0) + 1); lost.set(o, (lost.get(o) ?? 0) + 1); }
    allowed.set(o, (allowed.get(o) ?? 0) + g.bonus[i]); bench.set(n, (bench.get(n) ?? 0) + g.bench[i]); teamPts.set(n, (teamPts.get(n) ?? 0) + g.bonus[i]); teamTot.set(n, (teamTot.get(n) ?? 0) + g.cur[i]);
    const d = g.bonus[i] - g.bonus[1 - i]; if (!bestGap || d > bestGap.d) bestGap = { p, g, d };
    if (!bestWeek || g.bonus[i] > bestWeek.g.bonus[bestWeek.i]) bestWeek = { p, g, i };
  }
  const plays = P.flatMap((p) => p.plays);
  const kings = new Map<string, number>(); for (const x of plays) if (x.owner != null) kings.set(playerName(players, x.pid), (kings.get(playerName(players, x.pid)) ?? 0) + x.count);
  const devastating = games.filter(({ g }) => won(g.cur, 0) !== won(g.test, 0) && g.cur[0] !== g.cur[1]).sort((a, b) => Math.abs(b.g.bonus[0] - b.g.bonus[1]) - Math.abs(a.g.bonus[0] - a.g.bonus[1]));
  const longest = plays.filter((x) => x.longest).sort((a, b) => b.longest! - a.longest!).slice(0, 5);
  const dep = new Map([...teamPts].map(([k, v]) => [k, teamTot.get(k) ? v / teamTot.get(k)! : 0]));
  return (
    <>
      <h2 className="ww-h">Historical impact</h2>
      <LBox title="Most fortunate managers (wins gained from bonuses)" m={gained} fmt={String} />
      <LBox title="Wins lost to bonuses" m={lost} fmt={String} />
      <LBox title="Most explosive franchises (bonus points started)" m={teamPts} />
      <LBox title="Most bonus-dependent teams" m={dep} fmt={(x) => `${(x * 100).toFixed(1)}%`} />
      <LBox title="Most bonuses allowed" m={allowed} />
      <LBox title="Most bonuses wasted on the bench" m={bench} />
      <LBox title="Bonus kings (qualifying TDs on GLDL rosters)" m={kings} fmt={String} />
      {bestGap && bestGap.d > 0 && <p className="sob-say"><b>Largest single-game bonus edge:</b> {bestGap.p.sd.season} Wk {bestGap.g.week}, {nmOf(P, bestGap.p.sd.season, bestGap.g.bonus[0] > bestGap.g.bonus[1] ? bestGap.g.a : bestGap.g.b)} +{margin(bestGap.d)}.</p>}
      {bestWeek && bestWeek.g.bonus[bestWeek.i] > 0 && <p className="sob-say"><b>Most bonus points in one week:</b> {nmOf(P, bestWeek.p.sd.season, bestWeek.i ? bestWeek.g.b : bestWeek.g.a)}, {bestWeek.p.sd.season} Wk {bestWeek.g.week}, {whole(bestWeek.g.bonus[bestWeek.i])}.</p>}
      <h3 className="ci-bh">Most devastating bonus plays (games they decided)</h3>
      {!devastating.length ? <div className="card empty">No GLDL game has been decided by the bonus yet.</div> : <div className="card nm-lgl">{devastating.slice(0, 6).map(({ p, g }) => <div key={g.id} className="nm-lg"><span><b>{p.sd.season} Wk {g.week}: {nmOf(P, p.sd.season, g.a)} {scorePair(g.cur[0], g.cur[1])} {nmOf(P, p.sd.season, g.b)}</b><small>Without bonuses: {scorePair(g.test[0], g.test[1])}</small></span><span /><em>{whole(Math.abs(g.bonus[0] - g.bonus[1]))}</em></div>)}</div>}
      <h3 className="ci-bh">Longest qualifying plays</h3>
      {!longest.length ? <div className="card empty">Sleeper’s stats here don’t include play lengths.</div> : <div className="card nm-lgl">{longest.map((x) => <div key={x.season + x.week + x.pid} className="nm-lg"><span><b>{playerName(players, x.pid)}</b><small>{x.season} Wk {x.week} · {KIND[x.kind]}</small></span><span /><em>{x.longest} yds</em></div>)}</div>}
    </>
  );
}

function How({ rules }: { rules: BonusRule[] }) {
  return (
    <div className="card sc-how">
      <h3>Which plays qualify</h3>
      <p>The rulebook (G1–G3) gives a +5 bonus for 50+ yard passing, rushing and receiving touchdowns. This page doesn’t guess from play lengths: it reads GLDL’s own Sleeper scoring settings for long-touchdown bonus rules{rules.length ? `, which right now are ${rules.map((r) => `${r.key} = ${r.value}`).join(', ')}` : ' (none found for the newest season)'}, and Sleeper’s weekly count of those touchdowns for each player.</p>
      <h3>No double counting</h3>
      <ul>
        <li>Each player-week counts once per bonus rule; a player with two long TDs shows ×2.</li>
        <li>A long passing touchdown gives a bonus to the quarterback <i>and</i> the receiver, both by rule. Bonus points count both; “qualifying plays” counts the play once when a passing and receiving bonus come from the same NFL team that week.</li>
        <li>Starter or bench comes from the GLDL lineup that week; only starters change results.</li>
      </ul>
      <h3>What’s an estimate</h3>
      <ul>
        <li><b>Actual:</b> bonus points, who got them, and every result.</li>
        <li><b>Estimated:</b> distance shows the player’s longest play that week when Sleeper has it; it may not be the touchdown itself.</li>
        <li><b>Hypothetical:</b> the simulator. Lineups stay as set, only bonus points change, and official results never do.</li>
        <li><b>Not available:</b> play descriptions aren’t in Sleeper’s stats.</li>
      </ul>
    </div>
  );
}

const Bars = ({ title, rows, label }: { title: string; rows: [string, number][]; label: (k: string) => string }) => { const max = Math.max(1, ...rows.map((r) => r[1])); return <><h3 className="ci-bh">{title}</h3><div className="card bye-bars">{rows.slice(0, 8).map(([k, v]) => <div key={k} className="bye-row"><span>{label(k)}</span><span className="bye-trk"><i style={{ width: `${(v / max) * 100}%` }} /></span><b>{whole(v)}</b></div>)}{!rows.length && <div className="bye-row"><span>None</span></div>}</div></>; };

const LBox = ({ title, m, fmt = (x: number) => whole(x) }: { title: string; m: Map<string, number>; fmt?: (x: number) => string }) => <><h3 className="ci-bh">{title}</h3><div className="card nm-lgl">{[...m].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => <div key={k} className="nm-lg"><span><b>{k}</b></span><span /><em>{fmt(v)}</em></div>)}{![...m].some(([, v]) => v > 0) && <div className="nm-lg"><span>Nobody</span></div>}</div></>;

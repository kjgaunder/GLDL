import { kdefLast } from '../lib/kdef';
import { pickLabel } from '../lib/moves';
import { liveParams } from '../lib/query';
// One Player Away: the single player who could have changed a matchup, a season or a title. Seven kinds of
// alternatives (lineup, waiver pickup, keeping a released or traded player, a different draft pick, cover for an
// injured starter), with reasonable-at-the-time or perfect-hindsight decisions, and a league leaderboard.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { useStints } from './stintData';
import { useWeekStats } from './statsData';
import { usePickRows } from './DraftHindsight';
import { useMyPerson } from '../lib/gameday';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { lineIndex } from '../lib/weekdata';
import { fantasyPoints } from '../lib/scoring';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam, teamPeopleLabel, type SeasonData } from '../lib/model';
import { addPlayer, lossWithout, merge, replay, weekGain, type Ctx, type Mode, type Replay } from '../lib/onePlayer';
import { ctxFor, field } from '../lib/replay';
import { isTitleRace } from '../lib/byeEffect';
import { gameHref } from '../lib/games';
import { usePageTab, PLink, useResetParams, useTabHref } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole } from '../lib/format';

export type Kind = 'starter' | 'fa' | 'release' | 'trade' | 'draft' | 'injury';
export const KIND: Record<Kind, string> = { starter: 'One different starter', fa: 'One different waiver pickup', release: 'Kept instead of released', trade: 'Kept instead of traded', draft: 'One different draft pick', injury: 'Cover for an injured starter' };
type Pool = 'any' | 'roster' | 'fa' | 'draft';
export const POOL: Record<Pool, Kind[]> = { any: ['starter', 'fa', 'release', 'trade', 'draft', 'injury'], roster: ['starter'], fa: ['fa', 'injury'], draft: ['draft'] };
export interface Cand { kind: Kind; alt: string; used: string | null; when: string; note: string; r: Replay; playoff: string | null; title: string | null }
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

export default function OnePlayerAway() {
  const all = useAll();
  const players = usePlayers();
  const D = useStints();
  const P = usePickRows();
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'team', label: 'Your team' }, { key: 'league', label: 'Leaderboard' }, { key: 'how', label: 'How it works' }]);
  const reset = useResetParams();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.final && g.type === 'regular'));
  const season = sp.get('season') ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const games = useMemo(() => (all.data ? all.data.games.filter((g) => g.season === season) : []), [all.data, season]);
  const weeks = [...new Set(games.filter((g) => g.final && g.weeks.length === 1).map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const mode: Mode = sp.get('mode') === 'hindsight' ? 'hindsight' : 'reasonable';
  const { S, proj, ctxFor: ctxFor2 } = useOnePlayerCtx(sd, all.data?.raw[season]?.raw, games, weeks, mode, players.data, tab !== 'how');
  if (!all.data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  if (!sd) return <><Head />{bar}<div className="card empty">No finished regular-season games yet.</div></>;
  const team = sd.teams.find((t) => t.rosterId === Number(sp.get('team'))) ?? sd.teams.find((t) => me && t.people.includes(me)) ?? sd.teams[0];
  const pool = (sp.get('pool') as Pool) || 'any';
  return (
    <>
      <Head />
      <DataStatus states={[all, players, S, proj]} />
      {bar}
      {tab !== 'how' && <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab, mode })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        {tab === 'team' && <select aria-label="Team" value={team.rosterId} onChange={(e) => set('team', e.target.value)}>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>}
        <select aria-label="Decisions" value={mode} onChange={(e) => set('mode', e.target.value === 'reasonable' ? null : e.target.value)}><option value="reasonable">Reasonable decisions</option><option value="hindsight">Perfect hindsight</option></select>
        {tab === 'team' && <select aria-label="Player pool" value={pool} onChange={(e) => set('pool', e.target.value === 'any' ? null : e.target.value)}><option value="any">Any alternative</option><option value="roster">Current roster only</option><option value="fa">Free agency only</option><option value="draft">Draft alternatives</option></select>}
      </div>}
      {tab !== 'how' && (!ctxFor2 ? (S.data && !S.data.stats.size ? <div className="card empty">Sleeper’s weekly stats didn’t load, so alternatives can’t be scored.</div> : <Skeleton rows={4} h={70} />) : <>
        {mode === 'reasonable' && proj.data?.every((x) => !x?.length) && <p className="notice small">No Sleeper projections for these weeks, so “reasonable” can’t judge decisions. Switch to Perfect hindsight.</p>}
        {tab === 'team' && <TeamTab key={`${season}${team.rosterId}${mode}${pool}`} c={ctxFor2(team.rosterId)} sd={sd} kinds={POOL[pool]} D={D} picks={P.rows} players={players.data} allGames={all.data.games} mode={mode} />}
        {tab === 'league' && <League sd={sd} mk={ctxFor2} allGames={all.data.games} players={players.data} mode={mode} />}
      </>)}
      {tab === 'how' && <How />}
      <p className="small muted">Hypothetical. Opponents’ scores stay as played. <Link to="/explore/whatif-rosters">What could have been (whole rosters) ›</Link></p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/whatif-rosters">History · What if</Link></div><h1>One player away</h1></div></div>; }

/** Everything a one-player replay needs for a season: weekly stats, projections (for "reasonable" decisions) and
 *  each team's lineups. The team page uses the same builder, so its numbers match this page. */
export function useOnePlayerCtx(sd: SeasonData | undefined, raw: Record<number, import('../lib/sleeper').SMatchup[]> | undefined, games: import('../lib/model').Game[], weeks: number[], mode: Mode, players: Pl, enabled = true) {
  const season = sd?.season ?? '';
  const S = useWeekStats(season, weeks, enabled);
  const proj = useAsync(() => (mode === 'reasonable' && season && enabled ? Promise.all(weeks.map((w) => sleeper.projections(season, w).then((r) => r.data).catch(() => null))) : Promise.resolve(null)), [mode, season, weeks.join(), enabled]);
  const ctxFor = useMemo(() => {
    if (!sd || !S.data || !players || (mode === 'reasonable' && !proj.data)) return null;
    const sc = sd.league.scoring_settings ?? {};
    const idx = mode === 'reasonable' ? new Map(weeks.map((w, i) => [w, proj.data?.[i] ? lineIndex(proj.data[i]!, sc) : null])) : null;
    const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players, p));
    const ptsCache = new Map<string, number | null>();
    const pts = (pid: string, w: number) => { const k = `${pid}|${w}`; if (ptsCache.has(k)) return ptsCache.get(k)!; const st = S.data!.stats.get(w); const v = !st ? null : st.get(pid) ? fantasyPoints(st.get(pid), sc) : 0; ptsCache.set(k, v); return v; };
    const projF = idx ? (pid: string, w: number) => idx.get(w)?.get(pid)?.pts ?? null : null;
    const statPids = (w: number) => [...(S.data!.stats.get(w)?.keys() ?? [])];
    return (rid: number): Ctx => ({ season, rid, games, raw: raw ?? {}, slots: sd.league.roster_positions ?? [], posOf, pts, statPids, proj: projF });
  }, [sd, S.data, players, proj.data, mode, games]); // eslint-disable-line react-hooks/exhaustive-deps
  return { S, proj, ctxFor };
}
const rec = (r: [number, number, number]) => `${r[0]}–${r[1]}${r[2] ? `–${r[2]}` : ''}`;

/** Playoff and title implications of a replay for one team. */
/** Biggest impact first: a title, then a playoff change, then games flipped, then points. */
export const byImpact = (a: Cand, b: Cand) => Number(!!b.title) - Number(!!a.title) || Number(!!b.playoff) - Number(!!a.playoff) || b.r.flips.length - a.r.flips.length || b.r.gained - a.r.gained;

function implications(c: Ctx, r: Replay, sd: SeasonData, allGames: import('../lib/model').Game[]) {
  const ctx = ctxFor(sd, allGames);
  const full = allGames.filter((g) => g.season === sd.season && g.type === 'regular').every((g) => g.final) && ctx.reg.length > 0;
  let playoff: string | null = null;
  if (full && r.flips.some((f) => f.game.type === 'regular')) {
    const by = new Map(r.flips.filter((f) => f.game.type === 'regular').map((f) => [f.game.id, f]));
    const mod = ctx.reg.map((g) => { const f = by.get(g.id); if (!f) return g; return g.a.rosterId === c.rid ? { ...g, a: { ...g.a, points: f.after } } : { ...g, b: { ...g.b, points: f.after } }; });
    const a = field(ctx), b = field(ctx, mod); const key = sd.teams.find((t) => t.rosterId === c.rid)!.key;
    if (!a.inKeys.has(key) && b.inKeys.has(key)) playoff = 'Makes the playoffs';
    else if (!a.byeKeys.has(key) && b.byeKeys.has(key)) playoff = 'Earns a first-round bye';
    else if (a.seed.get(key)!.rank !== b.seed.get(key)!.rank) playoff = `Seed ${a.seed.get(key)!.rank} → ${b.seed.get(key)!.rank}`;
  }
  const po = r.flips.filter((f) => isTitleRace(f.game) && f.after > f.opp);
  const title = po.length ? `Wins the ${po.map((f) => f.game.label).join(' and ')}${po.some((f) => /championship/i.test(f.game.label ?? '')) ? ' — the title' : ''}` : null;
  return { playoff, title };
}

function TeamTab({ c, sd, kinds, D, picks, players, allGames, mode }: { c: Ctx; sd: SeasonData; kinds: Kind[]; D: ReturnType<typeof useStints>; picks: ReturnType<typeof usePickRows>['rows']; players: Pl; allGames: import('../lib/model').Game[]; mode: Mode }) {
  const [open, setOpen] = useState<number | null>(0);
  const [sort, setSort] = useState<'impact' | 'points'>('impact');
  const list = useMemo(() => candidates(c, sd, kinds, D, picks, allGames, mode), [c, kinds.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // kickers and defenses always come after everyone else, whatever their number (4.3)
  const kd = kdefLast<Cand>((x) => x.alt, (pid) => players?.[pid]?.position);
  const sorted = [...list].sort((a, b) => kd(a, b) || (sort === 'points' ? b.r.gained - a.r.gained : byImpact(a, b)));
  const nm = (rid: number) => shortTeam(sd.teams.find((t) => t.rosterId === rid)?.people ?? []);
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">One player that changes things</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'impact')}><option value="impact">Biggest impact</option><option value="points">Most points</option></select></div>
      {!sorted.length ? <div className="card empty">No single player would have changed a result for these settings.</div> : <div className="sob-mgr">{sorted.slice(0, 25).map((x, i) => {
        const pos = c.posOf(x.alt)[0] ?? '';
        return (
          <div key={i} className={`card ${open === i ? 'open' : ''}`}>
            <button className="sob-mh" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}><span><b>{playerName(players, x.alt)} · {pos}</b><small>{KIND[x.kind]} · {x.when}</small></span><span className="small">{x.title ?? x.playoff ?? (x.r.flips.length ? `${x.r.flips.length} game${x.r.flips.length === 1 ? '' : 's'} flip` : 'no result change')}</span><em className={x.r.gained < 0 ? 'down' : 'up'}>{x.r.gained < 0 ? '−' : '+'}{margin(Math.abs(x.r.gained))}</em></button>
            {open === i && <div className="sob-mb"><div className="nm-kv">
              <span>Opportunity</span><b>{x.note}</b>
              <span>When</span><b>{x.when}</b>
              <span>Player actually used</span><b>{x.used ? <PLink pid={x.used} players={players} /> : '—'}</b>
              <span>Replacement</span><b><PLink pid={x.alt} players={players} /></b>
              <span>Points gained</span><b>{margin(x.r.gained)}</b>
              <span>Record</span><b>{rec(x.r.record)} → {rec(x.r.newRecord)}</b>
              <span>Playoffs</span><b>{x.playoff ?? 'No change'}</b>
              <span>Title run</span><b>{x.title ?? 'No change'}</b>
            </div>
            {x.r.flips.length > 0 && <><h4>Games that flip</h4><div className="card nm-lgl">{x.r.flips.map((f) => <Link key={f.game.id} to={gameHref(f.game)} className="nm-lg"><span><b>{f.game.type === 'regular' ? `Week ${f.game.weeks[0]}` : f.game.label} vs {nm(f.game.a.rosterId === c.rid ? f.game.b.rosterId : f.game.a.rosterId)}</b><small>{whole(f.before)} → {margin(f.after)} vs {whole(f.opp)}</small></span><span /><em className={f.after > f.opp ? 'up' : 'down'}>{f.after > f.opp ? 'W' : 'L'}</em></Link>)}</div></>}
            </div>}
          </div>);
      })}</div>}
    </>
  );
}

export function candidates(c: Ctx, sd: SeasonData, kinds: Kind[], D: Pick<ReturnType<typeof useStints>, 'stints' | 'moves'> | null, picks: ReturnType<typeof usePickRows>['rows'], allGames: import('../lib/model').Game[], mode: Mode): Cand[] {
  const out: Cand[] = [];
  const weeks = [...new Set(c.games.filter((g) => g.final && g.weeks.length === 1).map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const last = weeks[weeks.length - 1] ?? 0;
  const rostered = (w: number) => new Set((c.raw[w] ?? []).flatMap((m) => m.players ?? []));
  const push = (kind: Kind, alt: string, used: string | null, when: string, note: string, r: Replay) => { if (!r.flips.length && r.gained < 5) return; const im = implications(c, r, sd, allGames); out.push({ kind, alt, used, when, note, r, ...im }); };
  const mostSwapped = (r: Replay) => { const m = new Map<string, number>(); for (const d of r.deltas) if (d.swapped) m.set(d.swapped, (m.get(d.swapped) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
  if (kinds.includes('starter') || kinds.includes('injury')) for (const w of weeks) {
    const m = c.raw[w]?.find((x) => x.roster_id === c.rid); if (!m?.starters) continue;
    for (const b of (m.players ?? []).filter((p) => !m.starters!.includes(p))) {
      const d = weekGain(c, b, w, mode); if (!d.swapped || d.gain <= 0) continue;
      const injured = (m.players_points?.[d.swapped] ?? 0) === 0 && c.pts(d.swapped, w) === 0;
      const kind: Kind = injured ? 'injury' : 'starter'; if (!kinds.includes(kind)) continue;
      push(kind, b, d.swapped, `${c.season} Week ${w}`, injured ? `${b} was on the bench while the starter didn’t play` : 'Already on the roster, on the bench that week', replay(c, [d]));
    }
  }
  if (kinds.includes('fa') || kinds.includes('injury')) {
    const seen = new Set<string>();
    for (const w of weeks) {
      const ros = rostered(w);
      const pool = new Map<string, number>();
      for (const w2 of weeks.filter((x) => x >= w)) for (const pid of c.statPids?.(w2) ?? []) if (!ros.has(pid)) pool.set(pid, (pool.get(pid) ?? 0) + (c.pts(pid, w2) ?? 0));
      for (const [pid] of [...pool].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
        if (seen.has(pid)) continue;
        const r = addPlayer(c, pid, w, last, mode);
        if (r.flips.length || r.gained >= 15) { seen.add(pid); push('fa', pid, mostSwapped(r), `${c.season} Week ${w} (pickup)`, 'Available on waivers or free agency that week; assumes the lowest-scoring bench player is dropped', r); }
      }
    }
  }
  if (kinds.includes('release') && D?.stints) for (const s of D.stints.filter((x) => x.roster === c.rid && x.left && x.left.kind !== 'trade' && (x.left.season === c.season))) {
    const from = s.to.season === c.season ? s.to.week + 1 : 1;
    const r = addPlayer(c, s.pid, from, last, mode);
    push('release', s.pid, mostSwapped(r), `${s.left!.season} Wk ${s.left!.leg}${s.to.season !== c.season ? ' (offseason cut)' : ''}`, s.to.season !== c.season ? 'Cut before the season instead of kept' : 'Released instead of kept', r);
  }
  if (kinds.includes('trade') && D?.moves.data) for (const e of D.moves.data.events.filter((x) => x.kind === 'trade' && x.season === c.season && x.legs.some((l) => l.from === c.rid))) {
    const outP = e.legs.filter((l) => l.from === c.rid && l.asset.startsWith('player:')).map((l) => l.asset.slice(7));
    const inP = e.legs.filter((l) => l.to === c.rid && l.asset.startsWith('player:')).map((l) => l.asset.slice(7));
    for (const pid of outP) {
      const add = weeks.filter((w) => w >= Math.max(1, e.leg)).map((w) => weekGain(c, pid, w, mode));
      const lose = inP.flatMap((p) => lossWithout(c, p, weeks.filter((w) => w >= e.leg)));
      const r = replay(c, merge(add, lose));
      push('trade', pid, mostSwapped(r), `${e.season} Wk ${e.leg}`, `Traded away${inP.length ? ` for ${inP.length} player${inP.length === 1 ? '' : 's'} (their starts are taken out)` : ''}`, r);
    }
  }
  if (kinds.includes('draft')) {
    const mine = picks.filter((p) => p.season === c.season && p.to === c.rid && p.round > 0);
    for (const p of mine) {
      const draft = picks.filter((x) => x.season === c.season && x.pickNo > p.pickNo && x.pickNo <= p.pickNo + 3);
      for (const alt of draft) {
        const r = replay(c, merge(weeks.map((w) => weekGain(c, alt.pid, w, mode)), lossWithout(c, p.pid, weeks)));
        push('draft', alt.pid, p.pid, `${c.season} draft, ${pickLabel(p)}`, `Taken ${alt.pickNo - p.pickNo} pick${alt.pickNo - p.pickNo === 1 ? '' : 's'} later instead`, r);
      }
    }
  }
  return out;
}


function League({ sd, mk, allGames, players, mode }: { sd: SeasonData; mk: (rid: number) => Ctx; allGames: import('../lib/model').Game[]; players: Pl; mode: Mode }) {
  const tabHref = useTabHref();
  const rows = useMemo(() => sd.teams.map((t) => { const c = mk(t.rosterId); const list = candidates(c, sd, ['starter', 'injury'], null, [], allGames, mode); const best = [...list].filter((x) => x.playoff || x.title).sort((a, b) => a.r.gained - b.r.gained)[0] ?? [...list].sort((a, b) => b.r.flips.length - a.r.flips.length)[0]; return { t, best }; }), [sd, mk, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <h2 className="ww-h">Closest to a different season</h2>
      <p className="small">The smallest lineup change on each team’s own roster that changes its playoffs or title run (or, failing that, flips the most games).</p>
      <div className="card nm-lgl">{rows.sort((a, b) => Number(!!b.best?.title) - Number(!!a.best?.title) || Number(!!b.best?.playoff) - Number(!!a.best?.playoff) || (a.best?.r.gained ?? 999) - (b.best?.r.gained ?? 999)).map(({ t, best }) => (
        <Link key={t.rosterId} to={tabHref('team', { team: String(t.rosterId), season: sd.season })} className="nm-lg"><span><b>{teamPeopleLabel(t.people)}</b><small>{best ? `${playerName(players, best.alt)} instead of ${best.used ? playerName(players, best.used) : '—'}, ${best.when} · ${best.title ?? best.playoff ?? `${best.r.flips.length} game${best.r.flips.length === 1 ? '' : 's'} flip`}` : 'No single lineup change flips a game'}</small></span><span /><em>{best ? `+${margin(best.r.gained)}` : '—'}</em></Link>))}
      </div>
      <p className="small muted">Leaderboard uses the team’s own bench, so every team has the same kind of option. The Your team tab adds waivers, trades, releases and draft picks.</p>
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>How a season is replayed</h3>
      <ul>
        <li>The alternative player is added to the team from the week he was available. Each week he takes the starting spot where he helps most, if he’s eligible for it.</li>
        <li><b>Reasonable decisions:</b> he starts only when his Sleeper projection that week was at least the starter’s, so the move made sense with what was known then (and can lose points).</li>
        <li><b>Perfect hindsight:</b> he starts only when he really scored more.</li>
        <li>Opponents’ scores stay exactly as played. Records use the regular season; playoff seeds are redone with the real tiebreakers when the regular season is finished; title-run changes come from playoff games that flip.</li>
      </ul>
      <h3>The seven kinds of alternatives</h3>
      <ul>
        <li><b>One different starter / cover for an injured starter:</b> a bench player already on the roster, for one week.</li>
        <li><b>Waiver pickup:</b> a player on no GLDL roster that week. Roster limits are respected by dropping the lowest-scoring bench player; waiver priority isn’t modeled.</li>
        <li><b>Kept instead of released</b> (including offseason keeper cuts): he stays for the rest of the season.</li>
        <li><b>Kept instead of traded:</b> he stays, and the players received in that trade are taken out (their spots go to the best legal bench player).</li>
        <li><b>Different draft pick:</b> a player taken in the next three picks, in place of the actual pick.</li>
      </ul>
      <p className="small muted">Free-agent searches look at the 10 best available players from each week on, by points from that week forward. Hypothetical only; official results never change.</p>
    </div>
  );
}

// "Could I have won the championship?" (4.3, rebuilt in 4.4). One season, every team. For each team it replays the
// same season with one change (a different starter, pickup, pick or a player kept) or with his best lineup every week:
// the standings and seeds are redone and the whole bracket is played again, so a team that missed the playoffs can
// make them and win. It also says how good the team's chance was to begin with (replays on random schedules, playoff
// games scored from each team's own regular-season weeks). All of it is hindsight; nothing here changes a result.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { useStints } from './stintData';
import { usePickRows } from './DraftHindsight';
import { byImpact, candidates, KIND, POOL, useOnePlayerCtx, type Cand } from './OnePlayerAway';
import { useMyPerson } from '../lib/gameday';
import { liveParams } from '../lib/query';
import { HISTORY } from '../data/history';
import { mKey, mShort, useGm, useInjuries, useUniverse } from '../lib/gmData';
import { seasonTax, taxOf } from '../lib/injuryText';
import { whyParts } from '../lib/whySeason';
import { pctOf } from '../lib/universeText';
import { kdefLast } from '../lib/kdef';
import { playerName } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin } from '../lib/format';
import { uniInput } from '../lib/universeData';
import { playSeason } from '../lib/universe';
import { lineupDeltas, type Mode } from '../lib/onePlayer';
import { answer, formOdds, reach, REACH_N, REACH_TEXT, replayReach, type Reach } from '../lib/titlePath';

/** A slow sum done just after the page has drawn, so a tap on a team answers at once. Kept by key for the visit. */
function useLater<T>(key: string, fn: () => T | null): T | null {
  const cache = useRef(new Map<string, T>()), [, tick] = useState(0);
  useEffect(() => {
    if (!key || cache.current.has(key)) return;
    const id = setTimeout(() => { const v = fn(); if (v != null) { cache.current.set(key, v); tick((x) => x + 1); } }, 30);
    return () => clearTimeout(id);
  });
  return key ? cache.current.get(key) ?? null : null;
}
const REAL: Record<Reach, string> = { champion: 'Won the title', final: 'Lost the final', playoffs: 'Lost in the playoffs', out: 'Missed the playoffs' };
interface Move extends Cand { reach: Reach | null }
interface TeamRow { rid: number; real: Reach | null; one: Move | null; lineups: Reach | null }

export default function CouldIHaveWon() {
  const all = useAll(), players = usePlayers(), D = useStints(), P = usePickRows(), [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const set = (k: string, v: string) => setSp((p) => { const n = liveParams(p); n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.final && g.type === 'regular'));
  const season = sp.get('season') ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const games = useMemo(() => (all.data ? all.data.games.filter((g) => g.season === season) : []), [all.data, season]);
  // every finished week, the two-week playoff rounds of 2022 to 2025 included
  const weeks = useMemo(() => [...new Set(games.filter((g) => g.final).flatMap((g) => g.weeks))].sort((a, b) => a - b), [games]);
  const mode: Mode = sp.get('calls') === 'fair' ? 'reasonable' : 'hindsight';
  const { S, proj, ctxFor } = useOnePlayerCtx(sd, all.data?.raw[season]?.raw, games, weeks, mode, players.data, true);
  const U = useUniverse(season), inj = useInjuries().data, gm = useGm().data;
  const UI = useMemo(() => (all.data && season ? uniInput(all.data, season) : null), [all.data, season]);
  const team = sd?.teams.find((t) => t.rosterId === Number(sp.get('team'))) ?? sd?.teams.find((t) => me && t.people.includes(me)) ?? sd?.teams[0];
  // not while a newly picked season's stats are still loading: the last season's would be used and remembered under this one
  const ready = !!(sd && all.data && ctxFor && UI && players.data) && !S.loading && !(mode === 'reasonable' && proj.loading);
  const form = useLater(`form|${season}`, () => (UI ? { v: formOdds(UI) } : null))?.v ?? null;
  const pick = (list: Cand[], id: string): Move[] => list.map((x) => ({ ...x, reach: replayReach(UI!, id, x.r.deltas) }));
  const league = useLater<TeamRow[]>(`lg|${season}|${mode}`, () => {
    if (!ready) return null;
    const real = playSeason(UI!, UI!.real);
    return sd!.teams.map((t) => {
      const id = String(t.rosterId), c = { ...ctxFor!(t.rosterId), weeks }, was = reach(real, id);
      const one = pick(candidates(c, sd!, ['starter', 'injury'], null, [], all.data!.games, mode), id).filter((x) => x.reach && was && REACH_N[x.reach] > REACH_N[was]).sort((a, b) => REACH_N[b.reach!] - REACH_N[a.reach!] || a.r.gained - b.r.gained)[0] ?? null;
      return { rid: t.rosterId, real: was, one, lineups: replayReach(UI!, id, lineupDeltas(c)) };
    });
  });
  const moves = useLater<Move[]>(team ? `mv|${season}|${team.rosterId}|${mode}` : '', () => {
    if (!ready || !team) return null;
    const c = { ...ctxFor!(team.rosterId), weeks }, kd = kdefLast<Move>((x) => x.alt, (pid) => players.data?.[pid]?.position);
    // only changes that help: a move that scores fewer points isn't a way to get further
    return pick(candidates(c, sd!, POOL.any, D, P.rows, all.data!.games, mode).filter((x) => x.r.gained > 0), String(team.rosterId))
      .sort((a, b) => REACH_N[b.reach ?? 'out'] - REACH_N[a.reach ?? 'out'] || kd(a, b) || byImpact(a, b));
  });
  if (!all.data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  if (!sd || !team) return <><Head /><div className="card empty">No finished regular-season games yet.</div></>;
  const short = (people: readonly string[]) => mShort(mKey(people as string[])), name = short(team.people), nm = (pid: string) => playerName(players.data, pid), id = String(team.rosterId);
  const ut = U.data?.teams.find((t) => t.id === id), sims = U.data?.sims ?? 0, fo = form?.teams.get(id), fs = form?.sims ?? 0;
  const champs = HISTORY.find((h) => h.season === season)?.champions ?? [], over = champs.length > 0, isChamp = (people: readonly string[]) => champs.some((c) => c.people.some((p) => people.includes(p)));
  const row = league?.find((r) => r.rid === team.rosterId), was = row?.real ?? null;
  const say = (x: Move) => `${KIND[x.kind]}: ${nm(x.alt)}${x.used ? ` instead of ${nm(x.used)}` : ''} (${x.when}). ${x.reach ? REACH_TEXT[x.reach] : ''}.`.replace(' .', '.');
  const top = moves?.find((x) => x.reach && was && REACH_N[x.reach] > REACH_N[was]) ?? row?.one ?? null;
  const V = answer({ name, season, over, champion: isChamp(team.people), move: top?.reach ? { text: say(top), reach: top.reach } : null, lineups: row?.lineups ?? null, real: was, ti: fo?.ti ?? 0, sims: fs, pct: pctOf(fo?.ti ?? 0, fs) });
  const why = whyParts({ season, name, joint: team.people.length > 1, u: U.data ?? null, S: seasonTax(inj, season), t: taxOf(inj, season, team.rosterId), line: gm?.lines.find((x) => x.season === season && x.rid === team.rosterId) ?? null, rid: team.rosterId });
  const waiting = !league || (mode === 'reasonable' && proj.loading) || S.loading;
  const better = (r: TeamRow, to: Reach | null | undefined) => !!to && !!r.real && REACH_N[to] > REACH_N[r.real];
  const nOne = league?.filter((r) => !isChamp(sd.teams.find((t) => t.rosterId === r.rid)!.people) && r.one?.reach === 'champion').length ?? 0;
  const nLine = league?.filter((r) => !isChamp(sd.teams.find((t) => t.rosterId === r.rid)!.people) && r.lineups === 'champion').length ?? 0;
  return (
    <>
      <Head />
      <DataStatus states={[all, players, S]} />
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}>{seasons.map((s) => <option key={s.season} value={s.season}>{s.season}</option>)}</select>
        <select aria-label="Team" value={team.rosterId} onChange={(e) => set('team', e.target.value)}>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
      </div>
      <div className="chips" role="radiogroup" aria-label="Which lineup calls count" style={{ marginBottom: 10 }}>
        <button role="radio" aria-checked={mode === 'hindsight'} className={`chip${mode === 'hindsight' ? ' on' : ''}`} onClick={() => set('calls', 'any')}>Any call, with hindsight</button>
        <button role="radio" aria-checked={mode === 'reasonable'} className={`chip${mode === 'reasonable' ? ' on' : ''}`} onClick={() => set('calls', 'fair')}>Only calls the projections backed</button>
      </div>
      <section className={`card pad ciw-top ciw-${waiting ? 'open' : V.tone}`} aria-live="polite">
        <div className="eyebrow">Could {name} have won the {season} championship?</div>
        {waiting ? <><h2 className="sent" style={{ margin: '4px 0 6px' }}>Working it out…</h2><p style={{ margin: 0 }} className="muted">Replaying {name}’s {season} season.</p></> : <><h2 className="sent" style={{ margin: '4px 0 6px' }}>{V.answer}</h2><p style={{ margin: 0 }}>{V.text}</p></>}
        <span className="tag">Hindsight</span>
      </section>
      <section>
        <div className="sechead"><h2>Every team in {season}</h2></div>
        {!league ? <Skeleton rows={5} h={52} /> : <>
          {over && <p style={{ margin: '0 0 8px' }}><b>{nOne === 0 ? 'No other team' : nOne === 1 ? 'One other team' : `${nOne} other teams`}</b> could have won the {season} title with a single different starter. With their best lineup every week, <b>{nLine === 0 ? 'none' : nLine}</b> could have.</p>}
          <div className="card ciw-list">{[...sd.teams].sort((a, b) => (form?.teams.get(String(b.rosterId))?.ti ?? 0) - (form?.teams.get(String(a.rosterId))?.ti ?? 0)).map((t) => {
            const r = league.find((x) => x.rid === t.rosterId)!, f = form?.teams.get(String(t.rosterId)), champ = isChamp(t.people);
            return (
              <button key={t.rosterId} className={`ciw-team${t.rosterId === team.rosterId ? ' on' : ''}`} aria-pressed={t.rosterId === team.rosterId} onClick={() => set('team', String(t.rosterId))}>
                <span className="ciw-who"><b>{short(t.people)}</b><small>{champ ? 'Won the title' : r.real ? REAL[r.real] : 'Season in progress'}</small></span>
                <span className="ciw-how">
                  {champ ? <em className="hc good">Champion</em> : <>
                    {better(r, r.one?.reach) && <em className={`hc ${r.one!.reach === 'champion' ? 'good' : 'mid'}`}>One starter: {REACH_TEXT[r.one!.reach!].toLowerCase()}</em>}
                    {better(r, r.lineups) && (!r.one || REACH_N[r.lineups!] > REACH_N[r.one.reach ?? 'out']) && <em className={`hc ${r.lineups === 'champion' ? 'good' : 'mid'}`}>Best lineups: {REACH_TEXT[r.lineups!].toLowerCase()}</em>}
                    {over && !better(r, r.one?.reach) && !better(r, r.lineups) && <em className="hc bad">No lineup gets further</em>}
                  </>}
                </span>
                <span className="ciw-pct"><b>{f ? pctOf(f.ti, form!.sims) : '—'}</b><small>title chance</small></span>
              </button>
            );
          })}</div>
          <p className="muted small">Tap a team for its answer. Title chance: the season replayed {(form?.sims ?? 0).toLocaleString('en-US')} times on a random schedule, each playoff game scored from one of that team’s own regular-season weeks. Each team’s “one starter” and “best lineups” are worked out alone, with every other team as it really played.</p>
        </>}
      </section>
      {(ut || fo) && (
        <section>
          <div className="sechead"><h2>{name}’s chances</h2><Link to={`/explore/whatif-rosters?tab=alt&season=${season}`} className="eyebrow">All 10,000 schedules ›</Link></div>
          <div className="stat">{ut && <div><b>{ut.w}–{ut.l}</b><span>Real record</span></div>}{ut && sims > 0 && <div><b>{margin(ut.avg)}</b><span>Wins on an average schedule</span></div>}{fo && <div><b>{pctOf(fo.po, fs)}</b><span>Make the playoffs</span></div>}{fo && <div><b>{pctOf(fo.fin, fs)}</b><span>Reach the final</span></div>}{fo && <div><b>{pctOf(fo.ti, fs)}</b><span>Win the title</span></div>}</div>
        </section>
      )}
      <section>
        <div className="sechead"><h2>The moves that change the most</h2><Link to={`/explore/whatif-rosters?tab=one&season=${season}&team=${team.rosterId}`} className="eyebrow">One player away ›</Link></div>
        {!moves ? <Skeleton rows={3} /> : moves.length ? <div className="card lr-list">{moves.slice(0, 8).map((x, i) => {
          const up = !!x.reach && !!was && REACH_N[x.reach] > REACH_N[was];
          return <div key={i} className="lr-row" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}><div><b>{nm(x.alt)}</b><small>{KIND[x.kind]} · {x.when}{x.used ? ` · instead of ${nm(x.used)}` : ''}</small><small>{x.note}</small></div><div style={{ textAlign: 'right' }}><b className={up ? 'ciw-up' : undefined}>{up ? REACH_TEXT[x.reach!] : x.r.flips.length ? `${x.r.flips.length} game${x.r.flips.length === 1 ? '' : 's'} flip` : 'Same finish'}</b><small>+{margin(x.r.gained)} points</small></div></div>;
        })}</div> : <div className="card empty">No single player changes a result for {name} in {season}.</div>}
        <p className="muted small">One change at a time: a different starter, waiver pickup, draft pick, or a player kept. The whole season is replayed with it, playoffs included. Kickers and defenses are listed after everyone else.</p>
      </section>
      {why.length > 0 && <section><div className="sechead"><h2>Why it went the way it did</h2></div>{why.map((w) => <div key={w.key} className={`card pad why-${w.tone}`} style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>{w.title}</h3><p style={{ margin: '4px 0 0' }}>{w.text}</p></div>)}</section>}
      <p className="small"><Link to={`/team/${season}/${team.rosterId}?tab=history`}>{name}’s team page ›</Link></p>
    </>
  );
}
function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/whatif-rosters">Alternate history</Link></div><h1>Could I have won?</h1></div></div>; }

// "Could I have won the championship?" (4.3). One page for one team and season that answers the question in plain
// words, then lays out what would have had to go differently: the schedule (10,000 replays of the same scores), the
// single move that changes the most (One player away), and why the season went the way it did. It builds nothing
// new: every number comes from pages the site already has, gathered around the one question. All of it is hindsight.
import { useMemo } from 'react';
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

/** The plain answer. Kept apart from the page so it can be tested: it must never claim more than the numbers show. */
export function verdict(i: { name: string; champion: boolean; titleMove: string | null; playoffMove: string | null; made: boolean; ti: number; po: number; sims: number }): { answer: string; text: string } {
  const share = i.sims ? i.ti / i.sims : 0;
  if (i.champion) return { answer: 'He did.', text: `${i.name} won it all. The same scores win the title in ${pctOf(i.ti, i.sims)} of the 10,000 possible schedules.` };
  if (i.titleMove) return { answer: 'Yes, with one change.', text: `${i.titleMove} The schedule on its own wins ${i.name} the title in ${pctOf(i.ti, i.sims)} of 10,000 seasons.` };
  if (share >= 0.1) return { answer: 'Yes, on a different schedule.', text: `No single move gets there, but the same scores win the title in ${pctOf(i.ti, i.sims)} of the 10,000 possible schedules${i.made ? '' : `, and make the playoffs in ${pctOf(i.po, i.sims)}`}.` };
  if (i.playoffMove) return { answer: 'Not the title, but further.', text: `${i.playoffMove} A title was a long shot either way: ${pctOf(i.ti, i.sims)} of 10,000 schedules.` };
  return { answer: i.sims ? 'Not this year.' : 'Not from one change.', text: i.sims ? `No single move changes how far ${i.name} got, and the same scores win the title in only ${pctOf(i.ti, i.sims)} of 10,000 schedules.` : `No single move changes how far ${i.name} got.` };
}

export default function CouldIHaveWon() {
  const all = useAll(), players = usePlayers(), D = useStints(), P = usePickRows(), [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const set = (k: string, v: string) => setSp((p) => { const n = liveParams(p); n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.final && g.type === 'regular'));
  const season = sp.get('season') ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const games = useMemo(() => (all.data ? all.data.games.filter((g) => g.season === season) : []), [all.data, season]);
  const weeks = [...new Set(games.filter((g) => g.final && g.weeks.length === 1).map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const { S, proj, ctxFor } = useOnePlayerCtx(sd, all.data?.raw[season]?.raw, games, weeks, 'reasonable', players.data, true);
  const U = useUniverse(season), inj = useInjuries().data, gm = useGm().data;
  const team = sd?.teams.find((t) => t.rosterId === Number(sp.get('team'))) ?? sd?.teams.find((t) => me && t.people.includes(me)) ?? sd?.teams[0];
  const list = useMemo<Cand[]>(() => {
    if (!sd || !team || !all.data || !S.data || !ctxFor) return [];
    const kd = kdefLast<Cand>((x) => x.alt, (pid) => players.data?.[pid]?.position);
    // only changes that help: a move that scores fewer points isn't a way to get further
    return candidates(ctxFor(team.rosterId), sd, POOL.any, D, P.rows, all.data.games, 'reasonable').filter((x) => x.title || x.playoff || x.r.gained > 0).sort((a, b) => kd(a, b) || byImpact(a, b));
  }, [sd, team?.rosterId, S.data, proj.data, D.stints, P.rows.length, players.data, ctxFor]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  if (!sd || !team) return <><Head /><div className="card empty">No finished regular-season games yet.</div></>;
  const name = mShort(mKey(team.people)), nm = (pid: string) => playerName(players.data, pid);
  const ut = U.data?.teams.find((t) => t.id === String(team.rosterId)), sims = U.data?.sims ?? 0;
  const champion = !!HISTORY.find((h) => h.season === season)?.champions.some((c) => c.people.some((p) => team.people.includes(p)));
  const over = !!HISTORY.find((h) => h.season === season)?.champions.length;
  const say = (x: Cand) => `${KIND[x.kind]}: ${nm(x.alt)} (${x.when}). ${x.title ?? x.playoff ?? ''}`.trim();
  const tMove = list.find((x) => x.title), pMove = list.find((x) => x.playoff);
  const post = !!U.data?.post; // the 10,000 schedules only run through the playoffs once the playoffs have been played
  const V = !over ? { answer: 'Still being decided.', text: `The ${season} playoffs aren’t finished. Below is how the regular season could have gone differently for ${name}.` } : verdict({ name, champion, titleMove: tMove ? say(tMove) : null, playoffMove: pMove ? say(pMove) : null, made: !!ut?.made, ti: ut?.ti ?? 0, po: ut?.po ?? 0, sims: post ? sims : 0 });
  const why = whyParts({ season, name, joint: team.people.length > 1, u: U.data ?? null, S: seasonTax(inj, season), t: taxOf(inj, season, team.rosterId), line: gm?.lines.find((x) => x.season === season && x.rid === team.rosterId) ?? null, rid: team.rosterId });
  const loading = S.loading || U.loading;
  return (
    <>
      <Head />
      <DataStatus states={[all, players, S]} />
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}>{seasons.map((s) => <option key={s.season} value={s.season}>{s.season}</option>)}</select>
        <select aria-label="Team" value={team.rosterId} onChange={(e) => set('team', e.target.value)}>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
      </div>
      {!over && <p className="notice small">The {season} season isn’t finished, so this is where things stand so far.</p>}
      {loading ? <Skeleton rows={3} h={70} /> : (
        <section className="card pad ciw-top"><div className="eyebrow">Could {name} have won the {season} championship?</div><h2 className="sent" style={{ margin: '4px 0 6px' }}>{V.answer}</h2><p style={{ margin: 0 }}>{V.text}</p><span className="tag">Hindsight</span></section>
      )}
      {ut && sims > 0 && (
        <section>
          <div className="sechead"><h2>The schedule</h2><Link to={`/explore/whatif-rosters?tab=alt&season=${season}`} className="eyebrow">All 10,000 ›</Link></div>
          <div className="stat"><div><b>{ut.w}–{ut.l}</b><span>Real record</span></div><div><b>{margin(ut.avg)}</b><span>Wins on an average schedule</span></div><div><b>{pctOf(ut.po, sims)}</b><span>Make the playoffs</span></div>{post && <div><b>{pctOf(ut.fin, sims)}</b><span>Reach the final</span></div>}{post && <div><b>{pctOf(ut.ti, sims)}</b><span>Win the title</span></div>}</div>
          <p className="muted small">The same weekly scores for every team, replayed on 10,000 possible schedules. Nothing about the rosters or lineups changes.</p>
        </section>
      )}
      <section>
        <div className="sechead"><h2>The moves that change the most</h2><Link to={`/explore/whatif-rosters?tab=one&season=${season}&team=${team.rosterId}`} className="eyebrow">Every one ›</Link></div>
        {S.loading ? <Skeleton rows={3} /> : list.length ? <div className="card lr-list">{list.slice(0, 6).map((x, i) => (
          <div key={i} className="lr-row" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}><div><b>{nm(x.alt)}</b><small>{KIND[x.kind]} · {x.when}</small><small>{x.note}</small></div><div style={{ textAlign: 'right' }}><b>{x.title ?? x.playoff ?? (x.r.flips.length ? `${x.r.flips.length} game${x.r.flips.length === 1 ? '' : 's'} flip` : 'no result change')}</b><small>{x.r.gained < 0 ? '−' : '+'}{margin(Math.abs(x.r.gained))} points</small></div></div>
        ))}</div> : <div className="card empty">No single player changes a result for {name} in {season}.</div>}
        <p className="muted small">One change at a time: a different starter, waiver pickup, draft pick, or a player kept. Kickers and defenses are listed after everyone else.</p>
      </section>
      {why.length > 0 && <section><div className="sechead"><h2>Why it went the way it did</h2></div>{why.map((w) => <div key={w.key} className={`card pad why-${w.tone}`} style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>{w.title}</h3><p style={{ margin: '4px 0 0' }}>{w.text}</p></div>)}</section>}
      <p className="small"><Link to={`/team/${season}/${team.rosterId}?tab=history`}>{name}’s team page ›</Link></p>
    </>
  );
}
function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/whatif-rosters">Alternate history</Link></div><h1>Could I have won?</h1></div></div>; }

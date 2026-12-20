import { margin } from '../lib/format';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useAssets } from './TradeLab';
import { playerName, playerPositions, type AllData, type MovesData } from '../lib/allData';
import { regularWeeks, teamPeopleLabel, type Game, type SeasonData } from '../lib/model';
import type { SPlayer } from '../lib/sleeper';
import { closeGames, closeRecord, core, coreAge, deadWeight, draftClass, gradeClasses, leagueMvps, startsFor, weeklyMvps, windowLabel, type StoryCtx } from '../lib/seasonStories';
import { teamStrength } from './Rosters';
import { isFixtureMode } from '../lib/fixtures';
import { AwardsPanel } from './Insights';
import { DataStatus, matchupLink, h2hLink } from '../components/ui';
import { Skeleton, TeamBadge, Fold } from '../components/kit';

const f1 = (x: number) => margin(x), f2 = (x: number) => margin(x);
const pctS = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`);

/** Everything the seven stories need for one season, computed once and shared by every view. */
export function useStories(season: string) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const sd = all.data?.seasons.find((s) => s.season === season);
  const ctx = useMemo<StoryCtx | null>(() => (all.data && moves.data && sd ? {
    season, games: all.data.games.filter((g) => g.season === season), wr: moves.data.wr, regWeeks: regularWeeks(sd.league),
    pos: (pid: string) => playerPositions(players.data, pid)[0] ?? '?',
  } : null), [all.data, moves.data, sd, season, players.data]);
  const done = ctx ? ctx.games.filter((g) => g.type === 'regular' && g.final) : [];
  const lastWeek = Math.max(0, ...done.map((g) => g.weeks[0]));
  const partial = !!sd && lastWeek < (ctx?.regWeeks ?? 14);
  const hasLineups = !!ctx && ctx.wr.some((w) => w.season === season && Object.keys(w.pp).length);
  return { all, moves, players, sd, ctx, lastWeek, partial, hasLineups, states: [all, moves] };
}
type S = ReturnType<typeof useStories>;

export default function AroundLeague() {
  const [sp, setSp] = useSearchParams();
  const all = useAll();
  const season = sp.get('season') ?? all.data?.seasons[0]?.season ?? '';
  const S = useStories(season);
  const team = (rid: number) => S.sd?.teams.find((t) => t.rosterId === rid);
  const rid = Number(sp.get('team') ?? S.sd?.teams[0]?.rosterId ?? 0);
  const tab = sp.get('tab') ?? 'league';
  const set = (k: string, v: string) => setSp((prev) => { const n = new URLSearchParams(prev); n.set(k, v); return n; }, { replace: true });
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Around the League</div><h1>Around the League</h1></div><DataStatus states={S.states} /></div>
      <div className="chips" style={{ alignItems: 'center' }}>
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}>{all.data?.seasons.map((s) => <option key={s.season}>{s.season}</option>)}</select>
        <select aria-label="Team" value={rid} onChange={(e) => set('team', e.target.value)}>{S.sd?.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        {S.sd && <Link className="btn ghost" to={`/wrapped/${season}/${rid}`}>{S.partial ? 'Season so far' : 'Season Wrapped'} ›</Link>}
      </div>
      <div className="chips" role="tablist" style={{ marginTop: 6 }}>{[['league', 'League-wide'], ['report', team(rid) ? `${teamPeopleLabel(team(rid)!.people)}’s season report` : 'Season report']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => set('tab', k)}>{l}</button>)}</div>
      {S.partial && S.lastWeek > 0 && <p className="muted small">Season in progress: through Week {S.lastWeek}. Stories cover completed regular-season games only.</p>}
      {tab === 'league' && <section><AwardsPanel /></section>}
      {!S.ctx ? <Skeleton rows={8} /> : !S.hasLineups ? <NoLineups season={season} />
        : tab === 'league' ? <LeagueWide S={S} pick={(r) => { set('team', String(r)); set('tab', 'report'); }} /> : <SeasonReport S={S} rid={rid} />}
    </>
  );
}

function LeagueWide({ S, pick }: { S: S; pick: (rid: number) => void }) {
  const c = S.ctx!, sd = S.sd!;
  const [lim, setLim] = useState(10);
  const close = closeGames(c, lim);
  const rows = sd.teams.map((t) => { const cr = closeRecord(close, t.rosterId); const co = core(startsFor(c, t.rosterId)); return { t, cr, co }; });
  const mvps = leagueMvps(c);
  const nm = (pid: string) => playerName(S.players.data, pid);
  const tn = (rid: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const draft = draftClass(c, S.moves.data!.events, S.lastWeek || c.regWeeks);
  const grades = gradeClasses(draft.rows);
  return (
    <>
      <section>
        <div className="sechead"><h2>Down to the wire</h2><div className="chips">{[10, 5, 1].map((n) => <button key={n} className={`chip ${lim === n ? 'on' : ''}`} onClick={() => setLim(n)}>Under {n}</button>)}</div></div>
        <div className="tbl-wrap card"><table className="tbl">
          <thead><tr><th>Team</th><th className="num">Close</th><th>Best win</th><th>Worst loss</th></tr></thead>
          <tbody>{[...rows].sort((a, b) => b.cr.w - a.cr.w || a.cr.l - b.cr.l).map(({ t, cr }) => (
            <tr key={t.rosterId}><td className="mgr"><button className="linkbtn" onClick={() => pick(t.rosterId)}><span className="who"><TeamBadge people={t.people} size="sm" />{teamPeopleLabel(t.people)}</span></button></td>
              <td className="num"><b>{cr.w}–{cr.l}{cr.t ? `–${cr.t}` : ''}</b></td>
              <td>{cr.closestWin ? <Link className="nowrap" to={matchupLink(c.season, cr.closestWin.g.weeks[0], cr.closestWin.g.id.split('-').pop()!)}>+{f2(cr.closestWin.margin)} <span className="muted">W{cr.closestWin.g.weeks[0]}</span></Link> : <span className="muted">—</span>}</td>
              <td>{cr.toughestLoss ? <Link className="nowrap" to={matchupLink(c.season, cr.toughestLoss.g.weeks[0], cr.toughestLoss.g.id.split('-').pop()!)}>−{f2(cr.toughestLoss.margin)} <span className="muted">W{cr.toughestLoss.g.weeks[0]}</span></Link> : <span className="muted">—</span>}</td></tr>
          ))}</tbody>
        </table></div>
        <div className="sechead"><h3>Narrowest finishes</h3></div>
        <div className="wire-list">{close.slice(0, 6).map(({ g, margin }) => (
          <Link key={g.id} to={matchupLink(c.season, g.weeks[0], g.id.split('-').pop()!)} className="card pad wire">
            <span className="wire-side"><TeamBadge people={g.a.people} size="sm" /><b>{teamPeopleLabel(g.a.people)}</b><span className="mono">{f2(g.a.points)}</span></span>
            <span className="wire-mid"><span className="eyebrow">Wk {g.weeks[0]}</span><b className="mono">{f2(margin)}</b></span>
            <span className="wire-side r"><span className="mono">{f2(g.b.points)}</span><b>{teamPeopleLabel(g.b.people)}</b><TeamBadge people={g.b.people} size="sm" /></span>
          </Link>))}</div>
        <p className="muted small">Close means a final margin strictly under {lim}.00 points, regular season, final games only. Every close win is someone’s close loss, so the column totals match.</p>
      </section>
      <section>
        <div className="sechead"><h2>Who carried whom</h2><span className="eyebrow">Share of starter points from the top players</span></div>
        <div className="tbl-wrap card"><table className="tbl">
          <thead><tr><th>Team</th><th className="num">Top 1</th><th className="num">Top 3</th><th className="num">Top 5</th><th>Biggest contributor</th></tr></thead>
          <tbody>{[...rows].sort((a, b) => (b.co.top5 ?? 0) - (a.co.top5 ?? 0)).map(({ t, co }) => <tr key={t.rosterId}><td className="mgr">{teamPeopleLabel(t.people)}</td><td className="num">{pctS(co.top1)}</td><td className="num">{pctS(co.top3)}</td><td className="num"><b>{pctS(co.top5)}</b></td><td>{co.list[0] ? <Link to={`/explore/player/${co.list[0].pid}`}>{nm(co.list[0].pid)}</Link> : '—'}</td></tr>)}</tbody>
        </table></div>
        <p className="muted small">Most concentrated first. Only points from actual starts count; bench points never do.</p>
      </section>
      <section>
        <div className="sechead"><h2>League MVP of the week</h2></div>
        <div className="mvp-grid">{mvps.map((m) => <div key={m.week} className="card pad mvp"><span className="eyebrow">Wk {m.week}</span><Link to={`/explore/player/${m.pid}`}><b>{nm(m.pid)}</b></Link><span className="mono">{f1(m.pts)}</span><span className="muted small">{tn(m.rid)}</span></div>)}</div>
      </section>
      <section>
        <div className="sechead"><h2>Draft awards</h2><span className="eyebrow">{S.partial ? 'Provisional' : 'Final'} · {draft.basis === 'expected' ? 'points vs earlier GLDL picks in the same range' : 'scoring finish vs draft order'}</span></div>
        {!draft.rows.length ? <div className="card empty">No {c.season} draft picks found.</div> : (
          <div className="grid g2e">
            <div className="card pad">{grades.map((g) => <div key={g.rid} className="ev"><span>{tn(g.rid)} <span className="muted small">{g.picks.length} picks</span></span><b className="mono">{g.grade ?? 'Too few'}</b></div>)}</div>
            <div className="card pad small">
              {(() => { const pl = draft.rows.filter((r) => !['K', 'DEF'].includes(c.pos(r.pid))); const scored = pl.filter((r) => r.surplus != null); const steal = [...scored].sort((a, b) => b.surplus! - a.surplus!)[0], bust = [...scored].sort((a, b) => a.surplus! - b.surplus!)[0], top = [...pl].sort((a, b) => b.pts - a.pts)[0], big = [...pl].sort((a, b) => b.best - a.best)[0];
                return <>
                  {steal && <p><b>Steal:</b> {nm(steal.pid)} ({steal.round}.{String(steal.slot).padStart(2, '0')}, {tn(steal.to)}) · {draft.basis === 'expected' ? `+${f1(steal.surplus!)} pts vs expected` : `${steal.surplus! > 0 ? '+' : ''}${steal.surplus} places vs pick`}</p>}
                  {bust && bust !== steal && <p><b>Bust:</b> {nm(bust.pid)} ({bust.round}.{String(bust.slot).padStart(2, '0')}, {tn(bust.to)}) · {draft.basis === 'expected' ? `${f1(bust.surplus!)} pts vs expected` : `${bust.surplus} places vs pick`}</p>}
                  {top && <p><b>Top scorer:</b> {nm(top.pid)} · {f1(top.pts)} GLDL pts</p>}
                  {big && <p><b>Biggest game:</b> {nm(big.pid)} · {f1(big.best)}</p>}
                </>; })()}
              <Fold>Production counts every GLDL week the player was rostered by anyone, bench included, through Week {S.lastWeek || c.regWeeks}. Expected points come from GLDL picks within three spots in earlier drafts ({draft.seasonsBack} earlier draft{draft.seasonsBack === 1 ? '' : 's'}); with fewer than two, picks are compared by scoring finish against draft order. Teams need three picks for a grade; grades are relative to that year’s spread, so nobody is forced to an F.</Fold>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

function NoLineups({ season }: { season: string }) {
  return <div className="card empty">{isFixtureMode() ? 'The test fixture holds team scores only, so player-level stories can’t be shown here. They appear on the live site.' : `Sleeper has no player-level lineup data for ${season}, so these stories can’t be built for it. Team totals alone can’t show who contributed what.`}</div>;
}

export interface Card { key: string; title: string; headline: string; big: string; body: React.ReactNode }
/** The seven cards for one franchise and season. Shared by the season report and Season Wrapped. */
export function useCards(S: S, rid: number): Card[] | null {
  const V = useAssets();
  return useMemo(() => {
    const c = S.ctx; if (!c || !S.sd || !S.hasLineups) return null;
    const nm = (pid: string) => playerName(S.players.data, pid);
    const starts = startsFor(c, rid);
    const co = core(starts), dw = deadWeight(c, rid), mv = weeklyMvps(c, rid), cr = closeRecord(closeGames(c), rid);
    const dc = draftClass(c, S.moves.data!.events, S.lastWeek || c.regWeeks); const gr = gradeClasses(dc.rows).find((g) => g.rid === rid);
    const cards: Card[] = [];
    cards.push({ key: 'core', title: 'Your core', big: pctS(co.top5), headline: co.list[0] ? `${nm(co.list[0].pid)} carried ${pctS(co.top1)} of the load` : 'No starts recorded',
      body: <><Donut parts={co.list.slice(0, 5).map((x) => x.pts)} total={co.total} /><ol className="small">{co.list.slice(0, 5).map((x) => <li key={x.pid}><Link to={`/explore/player/${x.pid}`}>{nm(x.pid)}</Link> <span className="muted">{x.pos} · {x.starts} starts · {f1(x.pts)} pts · {pctS(co.total > 0 ? x.pts / co.total : null)}</span></li>)}</ol><p className="muted small">Top five share of all {f1(co.total)} starter points.</p></> });
    const lv = dw.raw[0];
    cards.push({ key: 'dead', title: 'Dead weight', big: lv ? f1(lv.pps) : '—', headline: lv ? `${nm(lv.pid)}: ${f1(lv.pps)} points a start` : 'Nobody with four starts struggled',
      body: <>{dw.raw.length ? <ul className="small">{dw.raw.map((x) => <li key={x.pid}>{nm(x.pid)} <span className="muted">{x.pos} · {x.starts} starts · {f1(x.pts)} pts · {f1(x.pps)}/start · {x.adjPps >= 0 ? '+' : ''}{f1(x.adjPps)} vs other GLDL {x.pos}s</span></li>)}</ul> : <p className="small">No regular starter met the four-start minimum while struggling.</p>}
        {dw.lowest && <p className="small">Lowest single start: {nm(dw.lowest.pid)}, {f1(dw.lowest.pts)} in Week {dw.lowest.week}.</p>}<p className="muted small">Minimum four starts. The “vs other” number compares each start with the average of every other GLDL starter at that position that week. Kickers and defenses are left out of the raw list.</p></> });
    cards.push({ key: 'mvp', title: 'Weekly MVPs', big: mv.most ? String(mv.most.weeks) : '—', headline: mv.most ? `${nm(mv.most.pid)} led the team ${mv.most.weeks} times` : 'No weeks played',
      body: <MvpBody mv={mv} league={leagueMvps(c)} nm={nm} tn={(r) => teamPeopleLabel(S.sd!.teams.find((t) => t.rosterId === r)?.people ?? [])} rid={rid} /> });
    cards.push({ key: 'wire', title: 'Down to the wire', big: `${cr.w}–${cr.l}${cr.t ? `–${cr.t}` : ''}`, headline: cr.games.length ? `${cr.w}–${cr.l} in games decided by under 10` : 'No games decided by under 10',
      body: <><ul className="small">{cr.games.map((x) => <li key={x.g.id}><Link to={matchupLink(c.season, x.g.weeks[0], x.g.id.split('-').pop()!)}><b className={x.r === 'W' ? 'up' : x.r === 'L' ? 'down' : ''}>{x.r}</b> Wk {x.g.weeks[0]} vs {teamPeopleLabel((x.g.a.rosterId === rid ? x.g.b : x.g.a).people)}: {f2((x.g.a.rosterId === rid ? x.g.a : x.g.b).points)}–{f2((x.g.a.rosterId === rid ? x.g.b : x.g.a).points)} · margin {f2(x.margin)}</Link> · <Link to={h2hLink(x.g.a.people, x.g.b.people)}>H2H</Link></li>)}</ul><p className="muted small">Final scores, margin strictly under 10.00.</p></> });
    { const mine = dc.rows.filter((r) => r.to === rid); const plr = dc.rows.filter((r) => !['K', 'DEF'].includes(c.pos(r.pid))); const sc = plr.filter((r) => r.surplus != null);
      const steal = [...sc].sort((a, b) => b.surplus! - a.surplus!)[0], bust = [...sc].sort((a, b) => a.surplus! - b.surplus!)[0], top = [...plr].sort((a, b) => b.pts - a.pts)[0];
      const won = [steal?.to === rid && ['Steal of the draft', steal], top?.to === rid && ['Top-scoring pick', top], bust?.to === rid && ['Bust of the draft', bust]].filter(Boolean) as [string, typeof steal][];
      const bestMine = [...mine].sort((a, b) => (b.surplus ?? 0) - (a.surplus ?? 0))[0];
      const pk = (p: typeof steal) => `${p.round}.${String(p.slot).padStart(2, '0')} ${nm(p.pid)}`;
      cards.push({ key: 'awards', title: 'Draft awards', big: won.length ? String(won.length) : mine.length ? '0' : '—', headline: !mine.length ? 'No selections this year' : won.length ? `${won.map((w) => w[0]).join(' and ')}` : bestMine ? `Best value: ${nm(bestMine.pid)}` : 'No awards this year',
        body: mine.length ? <><ul className="small">{won.map(([t, p]) => <li key={t}><b>{t}:</b> {pk(p)} · {f1(p.pts)} pts</li>)}{bestMine && <li>Best value pick: {pk(bestMine)}{bestMine.surplus != null ? ` (${dc.basis === 'expected' ? `${bestMine.surplus >= 0 ? '+' : ''}${f1(bestMine.surplus)} pts vs expected` : `${bestMine.surplus > 0 ? '+' : ''}${bestMine.surplus} places vs pick`})` : ''}</li>}</ul>
          <p className="muted small">{S.partial ? 'Provisional: the season isn’t over. ' : ''}Awards go to the team that made the pick, judged on {c.season} production {dc.basis === 'expected' ? 'against earlier GLDL picks in the same range' : 'against draft order (not enough earlier GLDL drafts for expected points)'}.</p></> : <p className="small">No selections.</p> }); }
    cards.push({ key: 'draft', title: 'Draft class', big: gr?.grade ?? (gr ? 'Too few' : 'None'), headline: !gr ? 'No selections this year' : gr.grade ? `Graded ${gr.grade}, ${gr.rank} of ${gradeClasses(dc.rows).length}` : `${gr.picks.length} pick${gr.picks.length === 1 ? '' : 's'}: too few to grade`,
      body: gr ? <><ul className="small">{[...gr.picks].sort((a, b) => a.pickNo - b.pickNo).map((p) => <li key={p.e.id}>{p.round}.{String(p.slot).padStart(2, '0')} <Link to={`/explore/player/${p.pid}`}>{nm(p.pid)}</Link> <span className="muted">· {f1(p.pts)} pts (finished {p.finish} of {dc.rows.length} new picks) · best {f1(p.best)} · {p.startsFor} starts, {f1(p.deliveredFor)} pts for this team{p.surplus != null ? ` · ${dc.basis === 'expected' ? `${p.surplus >= 0 ? '+' : ''}${f1(p.surplus)} vs expected` : `${p.surplus > 0 ? '+' : ''}${p.surplus} places`}` : ''}</span></li>)}</ul>
        <p className="muted small">Original grade from {c.season} production; it never changes with later trades.</p>
        {V.vals && <><div className="eyebrow" style={{ marginTop: 8 }}>Where are they now? · as of {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</div><ul className="small">{[...gr.picks].sort((a, b) => a.pickNo - b.pickNo).map((p) => { const v = V.vals!.get(p.pid); const holder = V.cur?.rosters.find((r) => [...(r.players ?? []), ...(r.taxi ?? []), ...(r.reserve ?? [])].includes(p.pid)); const ht = holder && S.sd?.teams.find((t) => t.rosterId === holder.roster_id);
          return <li key={p.e.id}>{nm(p.pid)} <span className="muted">· {holder ? (holder.roster_id === rid ? 'still here' : `now with ${ht ? teamPeopleLabel(ht.people) : 'another team'}`) : 'not on a GLDL roster'}{v ? ` · Trade value ${Math.round(v.trade)}` : ''}</span></li>; })}</ul></>}</> : <p className="small">No selections.</p> });
    // dynasty outlook: only for the current season (needs today's rosters and values)
    const current = S.all.data?.seasons[0]?.season === c.season;
    if (current && !(V.vals && V.cur)) cards.push({ key: 'outlook', title: 'Dynasty outlook', big: '…', headline: 'Player values aren’t available yet', body: <p className="small">The outlook uses today’s player values. They’re still loading or couldn’t be read from Sleeper; reopen this page in a moment.</p> });
    else if (current && V.vals && V.cur) {
      const str0 = teamStrength(V.cur, V.vals);
      const picksOf = (r: number) => (V.assets.get(r) ?? []).filter((a) => a.kind === 'pick');
      // future picks count like bench depth (half value) toward the long-term rank
      const lt = str0.map((x) => ({ rid: x.team.rosterId, v: x.longTerm + 0.5 * picksOf(x.team.rosterId).reduce((a, p) => a + p.value, 0) })).sort((a, b) => b.v - a.v);
      const str = str0.map((x) => ({ ...x, longTermRank: lt.findIndex((y) => y.rid === x.team.rosterId) + 1 }));
      const me = str.find((x) => x.team.rosterId === rid);
      const myPicks = picksOf(rid); const firsts = myPicks.filter((p) => / round 1( |$)/.test(p.label)).length;
      const pickSum = myPicks.reduce((a, p) => a + p.value, 0);
      const pickRank = [...str0].map((x) => ({ r: x.team.rosterId, v: picksOf(x.team.rosterId).reduce((a, p) => a + p.value, 0) })).sort((a, b) => b.v - a.v).findIndex((x) => x.r === rid) + 1;
      const ageOf = (pid: string) => V.vals!.get(pid)?.age;
      const ca = coreAge(starts, ageOf);
      if (me) {
        const label = windowLabel(me.winNowRank, me.longTermRank, ca, str.length);
        const roster = V.cur.rosters.find((r) => r.roster_id === rid);
        const ids = [...new Set([...(roster?.players ?? []), ...(roster?.reserve ?? []), ...(roster?.taxi ?? [])])].map((id) => V.vals!.get(id)).filter(Boolean) as NonNullable<ReturnType<typeof V.vals.get>>[];
        const keepers = [...ids].sort((a, b) => b.dyn - a.dyn).slice(0, 20);
        const young = keepers.filter((v) => (v.age ?? 99) <= 24).length, old = keepers.filter((v) => (v.age ?? 0) >= 29 && v.pos !== 'K' && v.pos !== 'DEF').length;
        const thin = (['QB', 'RB', 'WR', 'TE'] as const).filter((p) => me.rank[p] >= str.length - 2);
        const strong = (['QB', 'RB', 'WR', 'TE'] as const).filter((p) => me.rank[p] <= 3);
        const ordn = (n: number) => (n === 1 ? 'Best' : `${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}-best`);
        const reasons = [`${ordn(me.winNowRank)} lineup in GLDL right now (Win-Now).`, `${ordn(me.longTermRank)} long-term outlook counting future picks, ${young} keeper-quality players 24 or younger.`];
        if (strong.length) reasons[1] += ` Strongest at ${strong.join(', ')}.`;
        const concern = pickRank >= str.length - 1 && firsts === 0 ? `No first-round picks in the next three drafts, and the ${pickRank === str.length ? 'thinnest' : 'second-thinnest'} pick stash in GLDL.` : thin.length ? `Thin at ${thin.join(' and ')} compared with the league.` : old >= 5 ? `${old} of the likely keepers are 29 or older.` : ca != null && ca >= 28 ? `Core age ${f1(ca)} is on the older side.` : 'No glaring hole; depth is the next lever.';
        const move = label === 'Win Now' ? 'Trade future picks or a young bench piece for a starter at the thinnest spot.' : label === 'Built to Last' ? 'Hold the core; only consolidate depth into a starter.' : label === 'On the Rise' ? 'Keep the young core and add one proven starter when the price is fair.' : label === 'Rebuild' ? 'Turn productive veterans into picks and players 24 or younger.' : 'Pick a direction: package depth for one difference-maker, or sell the oldest starters.';
        cards.push({ key: 'outlook', title: 'Dynasty outlook', big: label, headline: `Championship window: ${label}`,
          body: <><ul className="small"><li>{reasons[0]}</li><li>{reasons[1]}</li><li className="down">Concern: {concern}</li><li><b>Next move:</b> {move}</li></ul>
            <p className="small">Future picks: {myPicks.length} in the next three drafts ({firsts} first{firsts === 1 ? '' : 's'}), worth {Math.round(pickSum).toLocaleString()} on the Trade scale, {pickRank}{pickRank === 1 ? 'st' : pickRank === 2 ? 'nd' : pickRank === 3 ? 'rd' : 'th'} in GLDL.</p>
            <p className="muted small">Core age {ca != null ? f1(ca) : '—'} (starts-weighted, offense only). Likely keepers: the top 20 by Dynasty. Picks count at half value toward the long-term rank, like bench depth. Based on today’s roster and model values, so it applies to now, not to past seasons.</p></> });
      }
    } else cards.push({ key: 'outlook', title: 'Dynasty outlook', big: '—', headline: 'Outlook is for the current season only', body: <p className="small">The outlook needs that season’s rosters and values as they were. GLDL doesn’t have dated snapshots for {c.season}, so only verified results are shown for past years.</p> });
    return cards;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S.ctx, S.sd, S.players.data, S.moves.data, S.lastWeek, S.hasLineups, S.all.data, rid, V.vals, V.cur, V.assets]);
}

function MvpBody({ mv, league, nm, tn, rid }: { mv: ReturnType<typeof weeklyMvps>; league: ReturnType<typeof leagueMvps>; nm: (p: string) => string; tn: (r: number) => string; rid: number }) {
  const [lg, setLg] = useState(false);
  const last = (n: string) => n.split(' ').slice(-1)[0];
  return <>
    <div className="chips"><button className={`chip ${!lg ? 'on' : ''}`} onClick={() => setLg(false)}>This team</button><button className={`chip ${lg ? 'on' : ''}`} onClick={() => setLg(true)}>Whole league</button></div>
    {!lg ? <>
      <div className="mvp-grid sm">{mv.rows.map((r) => <span key={r.week} className={`mvp-tile ${r.result ?? ''}`} title={`Week ${r.week}: ${r.leaders.map(nm).join(' & ')}`}><em>{r.week}</em><b>{r.leaders.map((p) => last(nm(p))).join(' & ')}</b><span className="mono">{f1(r.pts)}</span><i>{r.result ?? ''}</i></span>)}</div>
      <p className="small">{mv.high && `Season high: ${mv.high.leaders.map(nm).join(' & ')}, ${f1(mv.high.pts)} in Week ${mv.high.week}. `}{mv.streak && `Longest run: ${nm(mv.streak.pid)}, ${mv.streak.n} straight weeks. `}{mv.most?.record && `Team went ${mv.most.record[0]}–${mv.most.record[1]}${mv.most.record[2] ? `–${mv.most.record[2]}` : ''} when ${nm(mv.most.pid)} led.`}</p>
      <p className="muted small">Ties share the week. W/L/T is the team’s result that week.</p></>
    : <><div className="mvp-grid sm">{league.map((r) => <span key={r.week} className={`mvp-tile ${r.rid === rid ? 'W' : ''}`} title={`Week ${r.week}: ${nm(r.pid)} (${tn(r.rid)})`}><em>{r.week}</em><b>{last(nm(r.pid))}</b><span className="mono">{f1(r.pts)}</span><i>{r.rid === rid ? '★' : ''}</i></span>)}</div>
      <p className="muted small">The top starter in all of GLDL each week. ★ marks weeks this team started him.</p></>}
  </>;
}

/** The seven cards for the Team page. */
export function TeamSeasonReport({ season, rid }: { season: string; rid: number }) {
  const S = useStories(season);
  if (!S.ctx) return <Skeleton rows={3} />;
  if (!S.hasLineups) return <NoLineups season={season} />;
  return <><div className="sechead"><h2>{S.partial ? 'Season so far' : 'Season report'}</h2><Link className="eyebrow" to={`/wrapped/${season}/${rid}`}>Season Wrapped ›</Link></div><SeasonReport S={S} rid={rid} /></>;
}

function SeasonReport({ S, rid }: { S: S; rid: number }) {
  const cards = useCards(S, rid);
  if (!cards) return <Skeleton rows={6} />;
  return <div className="story-grid">{cards.map((c) => <section key={c.key} className="card pad story"><div className="eyebrow">{c.title}</div><div className="story-big">{c.big}</div><h3>{c.headline}</h3>{c.body}</section>)}</div>;
}

function Donut({ parts, total }: { parts: number[]; total: number }) {
  if (total <= 0 || parts.some((p) => p < 0)) return null;
  const colors = ['#007eae', '#f36032', '#1f8a57', '#d49b00', '#8a5cc2', 'color-mix(in srgb, currentColor 15%, transparent)'];
  const rest = Math.max(0, total - parts.reduce((a, b) => a + b, 0));
  let acc = 0; const segs = [...parts, rest].map((p, i) => { const a0 = (acc / total) * 2 * Math.PI; acc += p; const a1 = (acc / total) * 2 * Math.PI; return { a0, a1, c: colors[i] }; });
  const pt = (a: number, r: number) => `${50 + r * Math.sin(a)},${50 - r * Math.cos(a)}`;
  return <svg viewBox="0 0 100 100" style={{ width: 120, float: 'right' }} role="img" aria-label="Share of starter points">{segs.map((s, i) => s.a1 - s.a0 > 0.001 && <path key={i} d={`M${pt(s.a0, 46)} A46 46 0 ${s.a1 - s.a0 > Math.PI ? 1 : 0} 1 ${pt(s.a1, 46)} L${pt(s.a1, 28)} A28 28 0 ${s.a1 - s.a0 > Math.PI ? 1 : 0} 0 ${pt(s.a0, 28)} Z`} fill={s.c} />)}</svg>;
}

/** Season Wrapped: the same seven cards, one at a time, with swipe, keys, autoplay and a shareable link. Never posts anything. */
export function Wrapped() {
  const { season = '', rid = '0' } = useParams();
  const S = useStories(season);
  const cards = useCards(S, Number(rid));
  const [cmp, setCmp] = useState<'none' | 'all' | number>('none');
  const otherCards = useCards(S, typeof cmp === 'number' ? cmp : Number(rid));
  const V = useAssets();
  const nav = useNavigate();
  const [qs] = useSearchParams();
  const [i, setI] = useState(() => Math.max(0, Number(qs.get('card')) || 0));
  const [play, setPlay] = useState(true);
  const [copied, setCopied] = useState(false);
  const touch = useRef<number | null>(null);
  const n = cards?.length ?? 0;
  useEffect(() => { if (n && i >= n) setI(n - 1); }, [n, i]);
  useEffect(() => { if (!play || !n) return; const t = setTimeout(() => setI((x) => (x + 1 < n ? x + 1 : x)), 6000); return () => clearTimeout(t); }, [i, play, n]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') setI((x) => Math.min(n - 1, x + 1)); if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1)); if (e.key === ' ') { e.preventDefault(); setPlay((p) => !p); } if (e.key === 'Escape') nav(-1); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [n, nav]);
  const t = S.sd?.teams.find((x) => x.rosterId === Number(rid));
  const share = async () => { const url = `${location.origin}${location.pathname}#/wrapped/${season}/${rid}?card=${i}`; try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { prompt('Copy this link', url); } };
  return (
    <div className="wrapped" onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (touch.current == null) return; const d = e.changedTouches[0].clientX - touch.current; if (Math.abs(d) > 40) setI((x) => Math.max(0, Math.min(n - 1, x + (d < 0 ? 1 : -1)))); touch.current = null; }}>
      <div className="wr-top">
        <Link to={`/league/around?season=${season}&team=${rid}&tab=report`} className="eyebrow">‹ Around the League</Link>
        <div className="wr-dots">{Array.from({ length: n }, (_, k) => <button key={k} aria-label={`Card ${k + 1}`} className={k === i ? 'on' : k < i ? 'seen' : ''} onClick={() => setI(k)} />)}</div>
      </div>
      <div className="eyebrow">{season} · {S.partial ? 'Season so far' : 'Season Wrapped'}</div>
      <h1 style={{ margin: '2px 0 8px' }}>{t ? <span className="who"><TeamBadge people={t.people} size="sm" />{teamPeopleLabel(t.people)}</span> : ''}</h1>
      {S.ctx && !S.hasLineups ? <NoLineups season={season} /> : !cards ? <Skeleton rows={4} /> : (
        <div className={typeof cmp === 'number' ? 'wr-pair' : ''}>
          <section className="card pad wr-card" key={i} aria-live="polite">
            <div className="eyebrow">{i + 1} / {n} · {cards[i].title}</div>
            <div className="story-big">{cards[i].big}</div>
            <h2 style={{ marginTop: 0 }}>{cards[i].headline}</h2>
            {cards[i].body}
          </section>
          {typeof cmp === 'number' && otherCards?.[i] && <section className="card pad wr-card" key={`o${i}`}>
            <div className="eyebrow">{teamPeopleLabel(S.sd?.teams.find((x) => x.rosterId === cmp)?.people ?? [])} · {otherCards[i].title}</div>
            <div className="story-big">{otherCards[i].big}</div>
            <h2 style={{ marginTop: 0 }}>{otherCards[i].headline}</h2>
            {otherCards[i].body}
          </section>}
        </div>
      )}
      {cards && S.ctx && S.hasLineups && cmp === 'all' && <CompareAll S={S} V={V} cardKey={cards[i].key} me={Number(rid)} />}
      <div className="chips" style={{ justifyContent: 'center', marginTop: 10 }}>
        <button className="chip" disabled={i === 0} onClick={() => setI(i - 1)}>‹ Previous</button>
        <button className="chip" onClick={() => setPlay(!play)} aria-pressed={!play}>{play ? 'Pause' : 'Play'}</button>
        <button className="chip" disabled={i >= n - 1} onClick={() => setI(i + 1)}>Next ›</button>
        <button className="chip" onClick={share}>{copied ? 'Link copied' : 'Copy link to this card'}</button>
      </div>
      <div className="chips" style={{ justifyContent: 'center', marginTop: 6, alignItems: 'center' }}>
        <span className="eyebrow">Compare</span>
        <button className={`chip ${cmp === 'none' ? 'on' : ''}`} onClick={() => setCmp('none')}>Off</button>
        <button className={`chip ${cmp === 'all' ? 'on' : ''}`} onClick={() => { setCmp('all'); setPlay(false); }}>Every team</button>
        <select aria-label="Compare with one team" value={typeof cmp === 'number' ? cmp : ''} onChange={(e) => { if (e.target.value) { setCmp(Number(e.target.value)); setPlay(false); } }}><option value="">One team…</option>{S.sd?.teams.filter((x) => x.rosterId !== Number(rid)).map((x) => <option key={x.rosterId} value={x.rosterId}>{teamPeopleLabel(x.people)}</option>)}</select>
      </div>
      <p className="muted small" style={{ textAlign: 'center' }}>Swipe or use ← → keys · space pauses. Nothing is posted anywhere; sharing only copies a link.</p>
    </div>
  );
}

/** The current card's story for every team, ranked, with this team highlighted. */
function CompareAll({ S, V, cardKey, me }: { S: S; V: ReturnType<typeof useAssets>; cardKey: string; me: number }) {
  const c = S.ctx!, sd = S.sd!;
  const nm = (pid: string) => playerName(S.players.data, pid);
  const dc = draftClass(c, S.moves.data!.events, S.lastWeek || c.regWeeks); const gr = gradeClasses(dc.rows);
  const close = closeGames(c);
  const str = V.vals && V.cur && S.all.data?.seasons[0]?.season === c.season ? teamStrength(V.cur, V.vals) : null;
  const rows = sd.teams.map((t) => {
    const st = startsFor(c, t.rosterId);
    switch (cardKey) {
      case 'core': { const co = core(st); return { t, text: `${pctS(co.top5)} from top 5${co.list[0] ? ` · led by ${nm(co.list[0].pid)}` : ''}`, score: co.top5 ?? 0 }; }
      case 'dead': { const d = deadWeight(c, t.rosterId).raw[0]; return { t, text: d ? `${nm(d.pid)} · ${f1(d.pps)} a start` : 'nobody qualified', score: d ? -d.pps : -99 }; }
      case 'mvp': { const m = weeklyMvps(c, t.rosterId).most; return { t, text: m ? `${nm(m.pid)} led ${m.weeks} weeks` : '—', score: m?.weeks ?? 0 }; }
      case 'wire': { const r = closeRecord(close, t.rosterId); return { t, text: `${r.w}–${r.l}${r.t ? `–${r.t}` : ''} in close games`, score: r.w - r.l + r.w * 0.01 }; }
      case 'awards': case 'draft': { const g = gr.find((x) => x.rid === t.rosterId); return { t, text: g ? `${g.grade ?? 'Too few'} · ${g.picks.length} picks` : 'No selections', score: g ? g.avg : -1e9 }; }
      case 'outlook': { const x = str?.find((y) => y.team.rosterId === t.rosterId); return { t, text: x ? `${windowLabel(x.winNowRank, x.longTermRank, coreAge(st, (pid) => V.vals!.get(pid)?.age), str!.length)} · now ${x.winNowRank} · later ${x.longTermRank}` : '—', score: x ? -x.winNowRank - x.longTermRank : 0 }; }
      default: return { t, text: '—', score: 0 };
    }
  }).sort((a, b) => b.score - a.score);
  return (
    <section className="card pad" style={{ marginTop: 10 }}>
      <div className="eyebrow">Every team · this card</div>
      <ol className="cmp-all">{rows.map((r) => <li key={r.t.rosterId} className={r.t.rosterId === me ? 'me' : ''}><span className="who"><TeamBadge people={r.t.people} size="sm" />{teamPeopleLabel(r.t.people)}</span><span className="small">{r.text}</span></li>)}</ol>
    </section>
  );
}

/** Rotating highlights for Home: the latest week's story first, then the season so far. */
export function aroundItems(all: AllData, moves: MovesData | undefined, players?: Record<string, SPlayer>): { text: string; to: string; tag: string }[] {
  const sd: SeasonData = all.seasons[0];
  const c: StoryCtx = { season: sd.season, games: all.games.filter((g) => g.season === sd.season), wr: moves?.wr ?? [], regWeeks: regularWeeks(sd.league), pos: () => '?' };
  const done = c.games.filter((g) => g.final && g.weeks.length === 1).sort((a, b) => a.weeks[0] - b.weeks[0]);
  if (!done.length) return [];
  const lw = done[done.length - 1].weeks[0];
  const nmT = (s: { people: string[] }) => teamPeopleLabel(s.people as never);
  const link = (g: Game) => matchupLink(c.season, g.weeks[0], g.id.split('-').pop()!);
  const wk = done.filter((g) => g.weeks[0] === lw);
  const sides = (gs: Game[]) => gs.flatMap((g) => [{ g, me: g.a, op: g.b }, { g, me: g.b, op: g.a }]);
  const out: { text: string; to: string; tag: string }[] = [];
  const W = `Week ${lw}`;
  // this week
  const top = sides(wk).sort((a, b) => b.me.points - a.me.points)[0];
  if (top) out.push({ tag: W, text: `${nmT(top.me)} put up the week’s top score: ${f2(top.me.points)}`, to: link(top.g) });
  const low = sides(wk).sort((a, b) => a.me.points - b.me.points)[0];
  if (low && low !== top) out.push({ tag: W, text: `${nmT(low.me)} managed just ${f2(low.me.points)}, the week’s lowest`, to: link(low.g) });
  const blow = [...wk].sort((a, b) => Math.abs(b.a.points - b.b.points) - Math.abs(a.a.points - a.b.points))[0];
  if (blow) { const [w, l] = blow.a.points > blow.b.points ? [blow.a, blow.b] : [blow.b, blow.a]; out.push({ tag: W, text: `Blowout: ${nmT(w)} beat ${nmT(l)} by ${f2(w.points - l.points)}`, to: link(blow) }); }
  const close = closeGames(c).filter((x) => x.g.weeks[0] === lw)[0];
  if (close) { const g = close.g; const [w, l] = g.a.points > g.b.points ? [g.a, g.b] : [g.b, g.a]; out.push({ tag: W, text: `Photo finish: ${nmT(w)} edged ${nmT(l)} by ${f2(close.margin)}`, to: link(g) }); }
  // upset: the team with the worse record going in won
  const recBefore = (rid: number) => done.filter((g) => g.weeks[0] < lw && g.type === 'regular' && (g.a.rosterId === rid || g.b.rosterId === rid)).reduce((a, g) => { const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a; return a + (me.points > op.points ? 1 : me.points < op.points ? -1 : 0); }, 0);
  const ups = wk.map((g) => { const [w, l] = g.a.points > g.b.points ? [g.a, g.b] : [g.b, g.a]; return { g, w, l, d: recBefore(l.rosterId) - recBefore(w.rosterId) }; }).filter((x) => x.d >= 4).sort((a, b) => b.d - a.d)[0];
  if (ups) out.push({ tag: W, text: `Upset: ${nmT(ups.w)} knocked off ${nmT(ups.l)}`, to: link(ups.g) });
  // player of the week (needs lineups)
  const lm = leagueMvps(c).find((x) => x.week === lw);
  if (lm?.pid && players) out.push({ tag: W, text: `${playerName(players, lm.pid)} was GLDL’s top starter with ${f1(lm.pts)} for ${teamPeopleLabel(sd.teams.find((t) => t.rosterId === lm.rid)?.people ?? [])}`, to: `/explore/player/${lm.pid}` });
  // season so far
  const reg = done.filter((g) => g.type === 'regular');
  const hi = sides(reg).sort((a, b) => b.me.points - a.me.points)[0];
  if (hi) out.push({ tag: 'Season', text: `Season high: ${nmT(hi.me)}’s ${f2(hi.me.points)} in Week ${hi.g.weeks[0]}`, to: link(hi.g) });
  const streak = (rid: number) => { let n = 0, kind = ''; for (const g of [...done].reverse()) { if (g.a.rosterId !== rid && g.b.rosterId !== rid) continue; const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a; const r = me.points > op.points ? 'W' : 'L'; if (!kind) kind = r; if (r !== kind) break; n++; } return { n, kind }; };
  const st = sd.teams.map((t) => ({ t, ...streak(t.rosterId) }));
  const hot = st.filter((x) => x.kind === 'W').sort((a, b) => b.n - a.n)[0], cold = st.filter((x) => x.kind === 'L').sort((a, b) => b.n - a.n)[0];
  if (hot && hot.n >= 3) out.push({ tag: 'Streak', text: `${nmT(hot.t)} has won ${hot.n} straight`, to: `/team/${sd.season}/${hot.t.rosterId}` });
  if (cold && cold.n >= 3) out.push({ tag: 'Streak', text: `${nmT(cold.t)} has lost ${cold.n} in a row`, to: `/team/${sd.season}/${cold.t.rosterId}` });
  const recs = sd.teams.map((t) => ({ t, r: closeRecord(closeGames(c), t.rosterId) })).filter((x) => x.r.games.length >= 2);
  const clutch = [...recs].sort((a, b) => b.r.w - b.r.l - (a.r.w - a.r.l))[0]; const unlucky = [...recs].sort((a, b) => a.r.w - a.r.l - (b.r.w - b.r.l))[0];
  if (clutch && clutch.r.w > clutch.r.l) out.push({ tag: 'Clutch', text: `${nmT(clutch.t)} is ${clutch.r.w}–${clutch.r.l} in games decided by under 10`, to: `/league/around?team=${clutch.t.rosterId}&tab=report` });
  if (unlucky && unlucky !== clutch && unlucky.r.l > unlucky.r.w) out.push({ tag: 'Heartbreak', text: `${nmT(unlucky.t)} has lost ${unlucky.r.l} games by under 10`, to: `/league/around?team=${unlucky.t.rosterId}&tab=report` });
  const pa = [...sd.teams].sort((a, b) => b.pa - a.pa)[0];
  if (pa) out.push({ tag: 'Season', text: `Nobody has faced tougher opponents than ${teamPeopleLabel(pa.people)}: ${f2(pa.pa)} points against`, to: `/team/${sd.season}/${pa.rosterId}` });
  return out;
}

export function AroundHighlights({ all, moves, players }: { all?: AllData; moves?: MovesData; players?: Record<string, SPlayer> }) {
  const [k, setK] = useState(0);
  const [paused, setPaused] = useState(false);
  const items = useMemo(() => (all ? aroundItems(all, moves, players) : []), [all, moves, players]);
  useEffect(() => { if (items.length < 2 || paused) return; const t = setInterval(() => setK((x) => (x + 1) % items.length), 6000); return () => clearInterval(t); }, [items.length, paused]);
  if (!items.length) return null;
  const it = items[k % items.length];
  return (
    <div className="card around-hl" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="ahl-top"><span className="eyebrow">Around the League · {it.tag}</span>
        <span className="ahl-nav"><button aria-label="Previous" onClick={() => setK((x) => (x - 1 + items.length) % items.length)}>‹</button><span className="mono small">{(k % items.length) + 1}/{items.length}</span><button aria-label="Next" onClick={() => setK((x) => (x + 1) % items.length)}>›</button></span></div>
      <Link to={it.to} className="ahl-text"><b>{it.text}</b> ›</Link>
    </div>
  );
}

/** Home entry point: loads league history in the background, then rotates highlights. */
export function HomeAround() { const all = useAll(); const moves = useMoves(all.data); const players = usePlayers(); return <AroundHighlights all={all.data} moves={moves.data} players={players.data} />; }

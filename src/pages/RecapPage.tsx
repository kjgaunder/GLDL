import { margin, num } from '../lib/format';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers, useSeasonParam } from './exploreData';
import { buildRecap, type MatchStory } from '../lib/recapStory';
import { seasonAnalytics } from '../lib/analytics';
import { DIVISIONAL_FROM, pairWeek, regularWeeks, shortTeam, teamPeopleLabel, type Game } from '../lib/model';
import { proveStatus, type OTeam, type Played, type Remaining } from '../lib/odds';
import { rivalries } from '../lib/rivalries';
import { rulesForSeason } from '../data/seasonRules';
import { isManagerMove } from '../lib/moves';
import { playerName, playerPositions } from '../lib/allData';
import { DataStatus, MatchCard } from '../components/ui';
import { gameHref } from '../lib/games';
import { Skeleton, TeamBadge, teamColor } from '../components/kit';
import { WeeklyAwards } from './HomeParts';
import { LeagueWrap } from '../components/LeagueWrap';

const f2 = (x: number) => margin(x);

/** A sports-page recap for any week of any Sleeper season. */
export default function RecapPage() {
  const all = useAll(); const players = usePlayers(); const moves = useMoves(all.data);
  const { season, sp, set } = useSeasonParam(all.data);
  const sd = all.data?.seasons.find((s) => s.season === season);
  const sg = all.data?.raw[season];
  const seasonGames = useMemo(() => all.data?.games.filter((g) => g.season === season) ?? [], [all.data, season]);
  const weeks = useMemo(() => [...new Set(seasonGames.filter((g) => g.final).map((g) => g.weeks[g.weeks.length - 1]))].sort((a, b) => a - b), [seasonGames]);
  const week = Math.min(Number(sp.get('week') ?? weeks[weeks.length - 1] ?? 1), weeks[weeks.length - 1] ?? 1);
  const regW = sd ? regularWeeks(sd.league) : 14, at = weeks.indexOf(week), before = at > 0 ? weeks[at - 1] : null, after = at >= 0 && at < weeks.length - 1 ? weeks[at + 1] : null; // two-week playoff rounds skip a week

  const view = useMemo(() => {
    if (!all.data || !sd || !sg) return null;
    const keys = sd.teams.map((t) => t.key);
    const regDone = seasonGames.filter((g) => g.type === 'regular' && g.final);
    const thru = (w: number) => regDone.filter((g) => g.weeks[0] <= w);
    const now = seasonAnalytics(thru(Math.min(week, regW)), keys);
    const before = seasonAnalytics(thru(Math.min(week, regW) - 1), keys);
    const byRid = (rid: number) => sd.teams.find((t) => t.rosterId === rid)!;
    const an = (rid: number) => now.find((x) => x.key === byRid(rid)?.key);
    const prior: Record<number, typeof sg.raw[number]> = {};
    for (let w = 1; w < week; w++) prior[w] = sg.raw[w] ?? [];
    const earlier = all.data.games.filter((g) => g.final && g.weeks.length === 1 && (g.season < season || (g.season === season && g.weeks[0] < week)));
    const allTimeHigh = earlier.length ? Math.max(...earlier.flatMap((g) => [g.a.points, g.b.points])) : undefined;
    const rivalPairs = new Set(rivalries(all.data.games).slice(0, 6).map((r) => [r.a, r.b].sort().join('|')));
    const recap = buildRecap({
      season, week, games: seasonGames, raw: sg.raw[week] ?? [], prior, slots: sd.league.roster_positions, players: players.data, teams: sd.teams,
      rank: (rid) => (week <= regW ? before.find((x) => x.key === byRid(rid)?.key)?.powerRank ?? null : null),
      record: (rid) => { const a = an(rid); return a ? `${a.wins}–${a.losses}${a.ties ? `–${a.ties}` : ''}` : ''; },
      label: (rid) => teamPeopleLabel(byRid(rid)?.people ?? []), allTimeHigh, rivalPairs,
    });
    // playoff picture after a regular-season week
    let proofs: Map<string, string> | null = null;
    if (week <= regW) {
      const divisional = Number(season) >= DIVISIONAL_FROM;
      const played: Played[] = thru(week).map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
      const remaining: Remaining[] = [];
      const sched = all.data?.sched?.[season] ?? sg.raw;
      for (let w = week + 1; w <= regW; w++) for (const p of pairWeek(sd, w, sched[w] ?? [])) remaining.push({ a: p.a.key, b: p.b.key, week: w });
      for (const g of regDone.filter((x) => x.weeks[0] > week)) if (!remaining.some((r) => r.week === g.weeks[0] && r.a === g.a.key)) remaining.push({ a: g.a.key, b: g.b.key, week: g.weeks[0] });
      const teams: OTeam[] = sd.teams.map((t) => { const x = now.find((y) => y.key === t.key); return { key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: x?.ppg || 100, sd: x?.sd ?? 20 }; });
      proofs = proveStatus(teams, played, remaining, divisional ? 3 : sd.league.settings.playoff_teams || 4, divisional ? 1 : 0, rulesForSeason(season).headToHead);
    }
    const next = week < 17 ? pairWeek(sd, week + 1, (all.data?.sched?.[season] ?? sg.raw)[week + 1] ?? []) : [];
    const wkMoves = (moves.data?.events ?? []).filter((e) => e.season === season && e.leg === week && isManagerMove(e) && e.kind !== 'commissioner');
    return { recap, now, before, proofs, next, wkMoves, byRid };
  }, [all.data, sd, sg, seasonGames, week, players.data, moves.data, season, regW]);

  const rid2 = (rid: number) => view?.byRid(rid);
  const lbl = (rid: number) => teamPeopleLabel(rid2(rid)?.people ?? []);
  const pos = (pid: string) => playerPositions(players.data, pid)[0] ?? '';
  const card = (s: MatchStory, big = false) => (
    <div key={s.game.id} className={`card pad recap-story ${big ? 'gotw' : ''}`}>
      {big && <div className="eyebrow" style={{ color: 'var(--deadline-ink)' }}>Game of the Week</div>}
      <MatchCard head={`${s.game.type === 'regular' ? `Week ${week}` : s.game.label ?? 'Playoffs'}${s.game.weeks.length > 1 ? ', two-week total' : ''}`.replace(' · ', ', ')} status="final" a={s.game.a} b={s.game.b} winner={s.game.winner}
        to={gameHref(s.game)} />
      <p style={{ fontSize: big ? 15 : 14, margin: '8px 0 0' }}>{s.text}</p>
      {s.tags.length > 0 && <div className="chips" style={{ marginTop: 6 }}>{s.tags.filter((t) => t !== s.game.label).map((t) => <span key={t} className="tag">{t}</span>)}</div>}
    </div>
  );

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Weekly recap</div><h1>{week > regW ? 'Playoff' : `Week ${week}`} recap</h1></div><DataStatus states={[all, players]} /></div>
      <div className="chips" style={{ alignItems: 'center' }}>
        <select aria-label="Season" value={season} onChange={(e) => { set('season', e.target.value); set('week', null); }}>{all.data?.seasons.map((s) => <option key={s.season}>{s.season}</option>)}</select>
        <select aria-label="Week" value={week} onChange={(e) => set('week', e.target.value)}>{weeks.map((w) => <option key={w} value={w}>{w > regW ? `Week ${w} (playoffs)` : `Week ${w}`}</option>)}</select>
        <button className="chip" disabled={before == null} onClick={() => set('week', String(before))}>‹ Prev</button>
        <button className="chip" disabled={after == null} onClick={() => set('week', String(after))}>Next ›</button>
      </div>
      {!all.data ? <Skeleton rows={8} /> : !view?.recap ? <div className="card empty">No completed games for {season} Week {week}.</div> : (() => {
        const r = view.recap!;
        return (
          <>
            <header className="recap-hero">
              <div className="eyebrow">{season} · Week {week}{week > regW ? ' · Playoffs' : ''}</div>
              <h2 className="sent">{r.headline}</h2>
              <p>{r.dek}</p>
            </header>
            <LeagueWrap season={season} week={week} />
            <ScoreBars games={seasonGames.filter((g) => g.final && g.weeks.length === 1 && g.weeks[0] === week)} median={r.median} label={lbl} />
            <div className="grid g2">
              <div>
                {r.gotw && card(r.gotw, true)}
                <div className="sechead"><h2>Every game</h2></div>
                <div className="grid" style={{ gap: 10 }}>{r.stories.filter((s) => s !== r.gotw).map((s) => card(s))}</div>
              </div>
              <aside className="grid" style={{ alignContent: 'start', gap: 12 }}>
                {sd && sg && <WeeklyAwards cur={sd} sg={sg} week={week} />}
                <section className="card pad">
                  <h3>Standouts</h3>
                  {!players.data ? (players.error ? <p className="small muted">Player names didn’t load from Sleeper.</p> : <Skeleton rows={3} h={24} />) : r.standouts.map((p) => <div key={p.pid} className="ev"><div className="what"><span className={`pos ${pos(p.pid)}`}>{pos(p.pid)}</span> <Link to={`/explore/player/${p.pid}`}>{playerName(players.data, p.pid)}</Link><div className="when">for {lbl(p.rid)}</div></div><div className="mono">{f2(p.pts)}</div></div>)}
                </section>
                {r.duds.length > 0 && <section className="card pad">
                  <h3>Disappointments</h3>
                  {r.duds.map((p) => <div key={p.pid} className="ev"><div className="what"><Link to={`/explore/player/${p.pid}`}>{playerName(players.data, p.pid)}</Link><div className="when">{lbl(p.rid)} · averaging {num(p.avg)} before this week</div></div><div className="mono down">{f2(p.pts)}</div></div>)}
                </section>}
                <section className="card pad">
                  <h3>Lineup calls</h3>
                  {r.perfect.length > 0 && <p className="small" style={{ marginTop: 0 }}><b>Perfect lineups:</b> {r.perfect.map(lbl).join(', ')}. Every start/sit call was right.</p>}
                  {r.costly.length ? r.costly.map((x) => <p key={x.rid} className="small"><b>{lbl(x.rid)}</b> lost by {f2(x.lostBy)} with {f2(x.left)} points on the bench{x.bestBench ? `, including ${playerName(players.data, x.bestBench.pid)} (${f2(x.bestBench.pts)})` : ''}. The best lineup would have won.</p>)
                    : <p className="small muted">{players.data ? 'No loss this week would have flipped with a better lineup.' : 'Loading lineup data…'}</p>}
                </section>
                {week <= regW && <section className="card pad">
                  <h3>Power moves</h3>
                  {[...view.now].sort((a, b) => a.powerRank - b.powerRank).map((t) => { const b = view.before.find((x) => x.key === t.key); const d = b ? b.powerRank - t.powerRank : 0; const tm = sd!.teams.find((x) => x.key === t.key)!;
                    return <div key={t.key} className="ev"><div className="what">{t.powerRank}. {teamPeopleLabel(tm.people)} <span className="muted small">{t.wins}–{t.losses}{t.ties ? `–${t.ties}` : ''}</span></div><div className={`mono ${d > 0 ? 'up' : d < 0 ? 'down' : 'muted'}`}>{week === 1 ? '' : d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '—'}</div></div>; })}
                  <Link to={`/teams?tab=power&season=${season}&power-week=${week}`} className="eyebrow">Power rankings ›</Link>
                </section>}
                {view.proofs && [...view.proofs.values()].some((v) => v !== 'alive' && v !== 'too-early') && <section className="card pad">
                  <h3>Playoff picture</h3>
                  {[...view.proofs.entries()].filter(([, v]) => v !== 'alive' && v !== 'too-early').sort((a, b) => ['clinched-bye', 'clinched', 'eliminated'].indexOf(a[1]) - ['clinched-bye', 'clinched', 'eliminated'].indexOf(b[1])).map(([k, v]) => { const tm = sd!.teams.find((x) => x.key === k)!; return <div key={k} className="ev"><div className="what">{teamPeopleLabel(tm.people)}</div><span className={`tag ${v === 'eliminated' ? '' : 'conf'}`}> {v === 'clinched-bye' ? 'Clinched a bye' : v === 'clinched' ? 'Clinched playoffs' : 'Eliminated'}</span></div>; })}
                  <Link to={`/teams?tab=odds&season=${season}&odds-asof=${week}`} className="eyebrow">Odds as of this week ›</Link>
                </section>}
                {view.wkMoves.length > 0 && <section className="card pad">
                  <h3>Moves this week</h3>
                  <ul className="mvs">{view.wkMoves.slice(0, 8).map((e) => {
                    const who = (r: number | null) => shortTeam(sd!.teams.find((x) => x.rosterId === r)?.people ?? []), names = (l: typeof e.legs) => l.filter((x) => x.asset.startsWith('player:')).map((x) => playerName(players.data, x.asset.slice(7))).join(', ');
                    if (e.kind === 'trade') return <li key={e.id}><Link to={`/explore/trade/${e.id}`}><b>Trade</b> {[...new Set(e.legs.map((l) => l.to).filter((r): r is number => r != null))].map(who).join(' and ')} ›</Link></li>;
                    const got = names(e.legs.filter((l) => l.from == null && l.to != null)), cut = names(e.legs.filter((l) => l.from != null && l.to == null)), r = e.legs.find((l) => l.to != null)?.to ?? e.legs.find((l) => l.from != null)?.from ?? null;
                    return !got && !cut ? null : <li key={e.id}><b>{who(r)}</b> {[got && `added ${got}`, cut && `cut ${cut}`].filter(Boolean).join(', ')}</li>; })}</ul>
                  <Link to={`/explore/trades?tab=moves&season=${season}`} className="eyebrow">All moves ›</Link>
                </section>}
                {view.next.length > 0 && <section className="card pad">
                  <h3>Up next · Week {week + 1}</h3>
                  {view.next.map((p) => <div key={p.matchupId} className="ev"><div className="what small" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}><span className="who"><TeamBadge people={p.a.people} size="sm" />{teamPeopleLabel(p.a.people)}</span><span className="muted">vs</span><span className="who"><TeamBadge people={p.b.people} size="sm" />{teamPeopleLabel(p.b.people)}</span></div></div>)}
                </section>}
              </aside>
            </div>
            <p className="muted" style={{ fontSize: 12 }}>Written from final Sleeper scores and player points for this week only, with records and rankings through this week. Upsets compare power ranks entering the week. “Disappointments” are starters averaging 12+ who scored under 45% of their average. Stat corrections can change a story.</p>
          </>
        );
      })()}
    </>
  );
}

/** Every team's score this week, highest first, with the league median marked. */
function ScoreBars({ games, median, label }: { games: Game[]; median: number; label: (rid: number) => string }) {
  const sides = games.flatMap((g) => [{ g, s: g.a, won: g.winner === 'a' }, { g, s: g.b, won: g.winner === 'b' }]).sort((a, b) => b.s.points - a.s.points);
  if (!sides.length) return null;
  const max = Math.max(...sides.map((x) => x.s.points), 1);
  return (
    <section className="card pad" style={{ margin: '10px 0' }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>The scoreboard</h3><span className="eyebrow">Dashed line: league median {num(median)}</span></div>
      <div className="sbars">
        {sides.map((x) => (
          <Link key={x.s.rosterId} className="sbar-row" to={gameHref(x.g)} aria-label={`${label(x.s.rosterId)} ${num(x.s.points)}, open the matchup`}>
            <span className="sbar-name">{shortTeam(x.s.people)}</span>
            <span className="sbar-track"><i className={x.won ? 'won' : ''} style={{ width: `${(x.s.points / max) * 100}%`, background: teamColor(x.s.people) }} /><em style={{ left: `${(median / max) * 100}%` }} /></span>
            <b className="mono">{num(x.s.points)}</b>
          </Link>
        ))}
      </div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>Faded bars lost their game.</p>
    </section>
  );
}

import { int, plural, num, scorePair } from '../lib/format';
import { useMemo, useState } from 'react';
import type { SMatchup } from '../lib/sleeper';
import { benchFor } from '../lib/scoreRecords';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName } from '../lib/allData';
import { seasonAnalytics } from '../lib/analytics';
import { gameWeeks, usage } from '../lib/usage';
import { isManagerMove, pickLabel } from '../lib/moves';
import { playerPositions } from '../lib/allData';
import { HISTORY } from '../data/history';
import { shortTeam, teamPeopleLabel, type Game, type SeasonData } from '../lib/model';
import { gameHref } from '../lib/games';
import { TeamBadge, TeamPick } from '../components/kit';
import { usePickRows } from './DraftHindsight';

interface Fact { label: string; big: string; who?: string[]; text: string; to?: string }

/** A season in one screen: title run, the year's standouts, the moves that mattered, the punishment. */
export function SeasonReview({ season }: { season: string }) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const picks = usePickRows();
  const sd: SeasonData | undefined = all.data?.seasons.find((s) => s.season === season);
  const games = useMemo(() => (all.data?.games ?? []).filter((g) => g.season === season && g.final), [all.data, season]);
  const facts = useMemo(() => {
    if (!sd || !games.length) return [] as Fact[];
    const out: Fact[] = [];
    const reg = games.filter((g) => g.type === 'regular');
    const tn = (rid: number) => sd.teams.find((t) => t.rosterId === rid);
    // title run
    const champ = HISTORY.find((h) => h.season === season)?.champions[0];
    if (champ) {
      const run = games.filter((g) => g.type === 'playoff' && [g.a, g.b].some((s) => s.people.join() === champ.people.join())).sort((a, b) => a.weeks[0] - b.weeks[0]);
      if (run.length) out.push({ label: 'Title run', big: run.map((g) => { const me = g.a.people.join() === champ.people.join() ? g.a : g.b, op = me === g.a ? g.b : g.a; return `${scorePair(me.points, op.points)}`; }).join(' · '), who: champ.people, text: run.map((g) => { const op = g.a.people.join() === champ.people.join() ? g.b : g.a; return `${g.label ?? 'Playoff'} vs ${teamPeopleLabel(op.people)}`; }).join(', ') });
    }
    const an = seasonAnalytics(reg, sd.teams.map((t) => t.key));
    const lucky = [...an].sort((a, b) => b.luck - a.luck)[0], unlucky = [...an].sort((a, b) => a.luck - b.luck)[0];
    const team = (k: string) => sd.teams.find((t) => t.key === k)!;
    const topPF = [...sd.teams].sort((a, b) => b.pf - a.pf)[0];
    out.push({ label: 'Most points', big: num(topPF.pf), who: topPF.people, text: `${topPF.teamName}, ${topPF.wins}–${topPF.losses}`, to: `/team/${season}/${topPF.rosterId}` });
    const sides = reg.flatMap((g) => [{ g, s: g.a, o: g.b }, { g, s: g.b, o: g.a }]);
    const hi = [...sides].sort((a, b) => b.s.points - a.s.points)[0];
    if (hi) out.push({ label: 'Week’s best, all year', big: num(hi.s.points), who: hi.s.people, text: `Week ${hi.g.weeks[0]} vs ${teamPeopleLabel(hi.o.people)}`, to: gameHref(hi.g) });
    if (lucky && lucky.luck > 0.5) out.push({ label: 'Luckiest schedule', big: `+${lucky.luck.toFixed(1)} W`, who: team(lucky.key).people, text: `${plural(lucky.wins, 'win')} on scores worth about ${lucky.expectedWins.toFixed(1)}` });
    if (unlucky && unlucky.luck < -0.5) out.push({ label: 'Toughest schedule', big: `${unlucky.luck.toFixed(1)} W`, who: team(unlucky.key).people, text: `${plural(unlucky.wins, 'win')} on scores worth about ${unlucky.expectedWins.toFixed(1)}` });
    if (moves.data && players.data) {
      const slots = { [season]: sd.league.roster_positions.filter((p) => p !== 'BN') };
      const u = usage(moves.data.wr.filter((w) => w.season === season), gameWeeks(games), (pid) => playerPositions(players.data, pid), slots);
      const mvp = [...u].sort((a, b) => b.counted - a.counted)[0];
      if (mvp) { const t = tn(mvp.roster); out.push({ label: 'Most points that counted', big: num(mvp.counted), who: t?.people, text: `${playerName(players.data, mvp.pid)} for ${t?.teamName ?? ''}`, to: `/explore/player/${mvp.pid}` }); }
      const bm = new Map<number, number>(); u.forEach((x) => bm.set(x.roster, (bm.get(x.roster) ?? 0) + x.missed));
      const worst = [...bm.entries()].sort((a, b) => b[1] - a[1])[0];
      if (worst) { const t = tn(worst[0]); out.push({ label: 'Most lineup points missed', big: num(worst[1]), who: t?.people, text: 'Bench players who outscored a starter they could have replaced' }); }
      // trade that paid off most within the season: lineup points from assets received
      const trades = moves.data.events.filter((e) => e.kind === 'trade' && e.season === season);
      const lineupPts = (rid: number, from: number, pids: string[]) => {
        const per = new Map<string, number>(pids.map((p) => [p, 0]));
        for (const w of moves.data!.wr) if (w.season === season && w.roster === rid && w.week >= from) for (const p of pids) if (w.starters.includes(p)) per.set(p, per.get(p)! + (w.pp[p] ?? 0));
        return { total: [...per.values()].reduce((a, b) => a + b, 0), per };
      };
      let bestT: { e: typeof trades[number]; rid: number; pts: number; per: Map<string, number> } | null = null;
      for (const e of trades) for (const rid of new Set(e.legs.map((l) => l.to).filter((x): x is number => x != null))) {
        const got = e.legs.filter((l) => l.to === rid && l.from != null && l.asset.startsWith('player:')).map((l) => l.asset.slice(7));
        const r = lineupPts(rid, e.leg, got);
        if (!bestT || r.total > bestT.pts) bestT = { e, rid, pts: r.total, per: r.per };
      }
      if (bestT && bestT.pts > 0) {
        const b = bestT; const t = tn(b.rid);
        const partners = [...new Set(b.e.legs.filter((l) => l.to === b.rid && l.from != null).map((l) => l.from!))];
        const otherBack = partners.map((pr) => { const got = b.e.legs.filter((l) => l.to === pr && l.from === b.rid && l.asset.startsWith('player:')).map((l) => l.asset.slice(7)); return { pr, pts: lineupPts(pr, b.e.leg, got).total }; });
        const gotTxt = [...b.per.entries()].sort((x, y) => y[1] - x[1]).map(([p, v]) => `${playerName(players.data, p)} ${num(v)}`).join(', ');
        const picksGot = b.e.legs.filter((l) => l.to === b.rid && l.from != null && !l.asset.startsWith('player:')).length;
        out.push({ label: 'Trade that paid off most', big: num(b.pts), who: t?.people,
          text: `Week ${b.e.leg}, from ${partners.map((pr) => (tn(pr) ? shortTeam(tn(pr)!.people) : 'another team')).join(' and ')}: ${gotTxt}${picksGot ? `, plus ${plural(picksGot, 'pick')}` : ''}. What went the other way returned ${otherBack.map((o) => num(o.pts)).join(' and ')}.`,
          to: `/explore/trade/${b.e.id}` });
      }
      out.push({ label: 'Moves', big: String(moves.data.events.filter((e) => e.season === season && isManagerMove(e)).length), text: `${plural(trades.length, 'trade')}, ${moves.data.events.filter((e) => e.season === season && e.kind === 'waiver').length} waiver claims, ${moves.data.events.filter((e) => e.season === season && e.kind === 'free_agent').length} free-agent adds` });
    }
    const dr = picks.rows.filter((r) => r.season === season && !r.specialist); // awards go to players, never K/DEF
    if (dr.length) {
      const steal = [...dr].sort((a, b) => b.over - a.over)[0];
      const miss = [...dr].filter((r) => r.round === 1).sort((a, b) => a.over - b.over)[0];
      out.push({ label: 'Draft steal', big: `${pickLabel(steal)}`, who: steal.people, text: `${playerName(players.data, steal.pid)}, now worth ${Math.round(steal.value).toLocaleString('en-US')}`, to: `/explore/player/${steal.pid}` });
      if (miss && miss.e.id !== steal.e.id) out.push({ label: 'First-round miss', big: `${pickLabel(miss)}`, who: miss.people, text: `${playerName(players.data, miss.pid)}, ${Math.round(Math.abs(miss.over)).toLocaleString('en-US')} below what the spot usually returns`, to: `/explore/player/${miss.pid}` });
    }
    const pun = HISTORY.find((h) => h.season === season)?.punishment;
    if (pun) out.push({ label: 'Punishment', big: HISTORY.find((h) => h.season === season)?.bottom?.label ?? 'Last place', who: HISTORY.find((h) => h.season === season)?.bottom?.people, text: pun });
    return out;
  }, [sd, games, moves.data, players.data, picks.rows, season]);
  if (!facts.length) return null;
  return (
    <section className="srv-s">
      <div className="sechead"><h2>{season} in review</h2><Link to={`/league/around?season=${season}`} className="eyebrow">Around the League ›</Link></div>
      {sd && <p className="small muted" style={{ margin: '0 0 2px' }}>Season Wrapped, team by team</p>}
      {sd && <TeamPick teams={sd.teams} on={() => false} to={(t) => `/wrapped/${season}/${t.rosterId}`} label="Season Wrapped" />}
      <ul className="srv">{facts.map((f, i) => {
        const body = <><span><small>{f.label}</small>{f.who && <b><TeamBadge people={f.who} size="sm" />{shortTeam(f.who)}</b>}<em>{f.text}</em></span><strong>{f.big}</strong></>;
        return <li key={i}>{f.to ? <Link to={f.to}>{body}</Link> : <div>{body}</div>}</li>;
      })}</ul>
    </section>
  );
}

/** Team × week heat table of scores. Darker = higher. Tap a cell for that matchup. */
export type GridMode = 'actual' | 'max' | 'left';
/** Every team, every week. Colours compare each score with that week’s league median, so a 110 in a low week still reads as good. */
export function WeeklyGrid({ sd, games, raw }: { sd: SeasonData; games: Game[]; raw?: Record<number, SMatchup[]> }) {
  const [mode, setMode] = useState<GridMode>('actual');
  const players = usePlayers(mode !== 'actual' && !!raw);
  const reg = games.filter((g) => g.type === 'regular' && g.final);
  const weeks = [...new Set(reg.map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const slots = sd.league.roster_positions;
  const maxOf = useMemo(() => {
    const m = new Map<string, number>();
    if (!raw || !players.data) return m;
    for (const w of weeks) for (const x of raw[w] ?? []) { const b = benchFor(x, slots, players.data); if (b) m.set(`${w}|${x.roster_id}`, b.optimal); }
    return m;
  }, [raw, players.data, weeks.join(','), slots]);
  if (!weeks.length) return null;
  const cell = (rid: number, w: number) => { const g = reg.find((x) => x.weeks[0] === w && (x.a.rosterId === rid || x.b.rosterId === rid)); if (!g) return null; const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a; return { g, me, op }; };
  const valueOf = (rid: number, w: number): number | null => {
    const c = cell(rid, w); if (!c) return null;
    if (mode === 'actual') return c.me.points;
    const mx = maxOf.get(`${w}|${rid}`); if (mx == null) return null;
    return mode === 'max' ? mx : mx - c.me.points;
  };
  const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2 : 0; };
  const median = new Map(weeks.map((w) => [w, med(sd.teams.map((t) => valueOf(t.rosterId, w)).filter((x): x is number => x != null))]));
  const spread = Math.max(1, ...weeks.flatMap((w) => sd.teams.map((t) => { const v = valueOf(t.rosterId, w); return v == null ? 0 : Math.abs(v - median.get(w)!); })));
  // Diverging scale: green above the week’s median, red below (Kyle, Dec 24, 2026; the site's own green and red, the
  // ones the player tables use). For "points left", less is better, so it flips. A loss is an outline in the ink
  // colour, so it reads on a red cell and a green one alike.
  const color = (v: number, w: number) => {
    let d = (v - median.get(w)!) / spread; if (mode === 'left') d = -d;
    const k = Math.min(1, Math.abs(d) * 1.6);
    // text keeps the page's ink color (readable on every shade in light and dark mode); strong cells go bold
    return { background: `color-mix(in srgb, ${d >= 0 ? '#1f9d4c' : '#c0392b'} ${Math.round(12 + k * 50)}%, transparent)`, fontWeight: k > 0.5 ? 800 : undefined };
  };
  const teams = [...sd.teams].sort((a, b) => b.wins - a.wins || b.pf - a.pf);
  const waiting = mode !== 'actual' && (!raw ? 'Max lineup needs this season’s weekly lineups.' : !players.data ? 'Loading player data…' : null);
  const label = mode === 'actual' ? 'Actual score' : mode === 'max' ? 'Best possible lineup' : 'Points left on the bench';
  return (
    <section>
      <div className="sechead"><h2>Every score</h2><span className="eyebrow">{label}</span></div>
      <div className="chips" role="tablist" aria-label="What to show">
        {([['actual', 'Actual'], ['max', 'Max lineup'], ['left', 'Points left']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={mode === k} className={`chip ${mode === k ? 'on' : ''}`} disabled={k !== 'actual' && !raw} onClick={() => setMode(k)}>{l}</button>
        ))}
      </div>
      <div className="wg-legend" aria-hidden>
        <span><i style={color(median.get(weeks[0])! - (mode === 'left' ? -spread : spread), weeks[0])} />{mode === 'left' ? 'Left a lot' : 'Well below median'}</span>
        <span><i style={{ background: 'color-mix(in srgb, var(--ink) 8%, transparent)' }} />Near the week’s median</span>
        <span><i style={color(median.get(weeks[0])! + (mode === 'left' ? -spread : spread), weeks[0])} />{mode === 'left' ? 'Left almost nothing' : 'Well above median'}</span>
        {mode === 'actual' && <span><i className="ring" />Lost that week</span>}
      </div>
      {waiting ? <div className="card empty">{waiting}</div> : (
      <div className="tbl-wrap card grid-wrap">
        <table className="tbl wgrid">
          <thead><tr><th>Team</th>{weeks.map((w) => <th key={w} className="num">{w}</th>)}<th className="num">{mode === 'actual' ? 'Above median' : mode === 'max' ? 'Total' : 'Total left'}</th></tr></thead>
          <tbody>{teams.map((t) => {
            const vals = weeks.map((w) => valueOf(t.rosterId, w));
            const above = weeks.filter((w, i) => vals[i] != null && vals[i]! > median.get(w)!).length;
            return (
              <tr key={t.key}>
                <td className="mgr"><Link to={`/team/${sd.season}/${t.rosterId}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={t.people} size="sm" /><span className="hide-m">{teamPeopleLabel(t.people)}</span></Link></td>
                {weeks.map((w, i) => { const c = cell(t.rosterId, w); const v = vals[i]; if (!c || v == null) return <td key={w} className="num muted">—</td>;
                  return <td key={w} className="num"><Link to={gameHref(c.g)} className={`wg ${mode === 'actual' && c.me.points < c.op.points ? 'l' : ''} ${color(v, w).fontWeight ? 'strong' : ''}`} style={color(v, w)} title={`Week ${w}: ${scorePair(c.me.points, c.op.points)} vs ${teamPeopleLabel(c.op.people)}${mode !== 'actual' ? ` · ${label.toLowerCase()} ${num(v)}` : ''}`}>{int(v)}</Link></td>; })}
                <td className="num">{mode === 'actual' ? <><b>{above}</b>/{weeks.length}</> : <b>{num(vals.reduce<number>((s, v) => s + (v ?? 0), 0))}</b>}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>)}
      <p className="muted" style={{ fontSize: 12 }}>{mode === 'actual' ? 'Above median: weeks the team outscored at least half the league. A good test of how a team really played, whatever the schedule did.' : mode === 'max' ? 'Max lineup: the best legal lineup from the players on the roster that week, using Sleeper’s points. Shows what the roster could do.' : 'Points left: max lineup minus actual score. Lower is better; zero means the best lineup was started.'} Tap any cell for the matchup.</p>
    </section>
  );
}

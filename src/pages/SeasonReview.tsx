import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName } from '../lib/allData';
import { seasonAnalytics } from '../lib/analytics';
import { gameWeeks, usage } from '../lib/usage';
import { playerPositions } from '../lib/allData';
import { HISTORY } from '../data/history';
import { teamPeopleLabel, type Game, type SeasonData } from '../lib/model';
import { matchupLink } from '../components/ui';
import { TeamBadge } from '../components/kit';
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
      if (run.length) out.push({ label: 'Title run', big: run.map((g) => { const me = g.a.people.join() === champ.people.join() ? g.a : g.b, op = me === g.a ? g.b : g.a; return `${me.points.toFixed(1)}–${op.points.toFixed(1)}`; }).join(' · '), who: champ.people, text: run.map((g) => { const op = g.a.people.join() === champ.people.join() ? g.b : g.a; return `${g.label ?? 'Playoff'} vs ${teamPeopleLabel(op.people)}`; }).join(', ') });
    }
    const an = seasonAnalytics(reg, sd.teams.map((t) => t.key));
    const lucky = [...an].sort((a, b) => b.luck - a.luck)[0], unlucky = [...an].sort((a, b) => a.luck - b.luck)[0];
    const team = (k: string) => sd.teams.find((t) => t.key === k)!;
    const topPF = [...sd.teams].sort((a, b) => b.pf - a.pf)[0];
    out.push({ label: 'Most points', big: topPF.pf.toFixed(1), who: topPF.people, text: `${topPF.teamName}, ${topPF.wins}–${topPF.losses}`, to: `/team/${season}/${topPF.rosterId}` });
    const sides = reg.flatMap((g) => [{ g, s: g.a, o: g.b }, { g, s: g.b, o: g.a }]);
    const hi = [...sides].sort((a, b) => b.s.points - a.s.points)[0];
    if (hi) out.push({ label: 'Week’s best, all year', big: hi.s.points.toFixed(2), who: hi.s.people, text: `Week ${hi.g.weeks[0]} vs ${teamPeopleLabel(hi.o.people)}`, to: matchupLink(season, hi.g.weeks[0], hi.g.id.split('-').pop()!) });
    if (lucky && lucky.luck > 0.5) out.push({ label: 'Luckiest schedule', big: `+${lucky.luck.toFixed(1)} W`, who: team(lucky.key).people, text: `${lucky.wins} wins on scores worth about ${lucky.expectedWins.toFixed(1)}` });
    if (unlucky && unlucky.luck < -0.5) out.push({ label: 'Toughest schedule', big: `${unlucky.luck.toFixed(1)} W`, who: team(unlucky.key).people, text: `${unlucky.wins} wins on scores worth about ${unlucky.expectedWins.toFixed(1)}` });
    if (moves.data && players.data) {
      const slots = { [season]: sd.league.roster_positions.filter((p) => p !== 'BN') };
      const u = usage(moves.data.wr.filter((w) => w.season === season), gameWeeks(games), (pid) => playerPositions(players.data, pid), slots);
      const mvp = [...u].sort((a, b) => b.counted - a.counted)[0];
      if (mvp) { const t = tn(mvp.roster); out.push({ label: 'Most points that counted', big: mvp.counted.toFixed(1), who: t?.people, text: `${playerName(players.data, mvp.pid)} for ${t?.teamName ?? ''}`, to: `/explore/player/${mvp.pid}` }); }
      const bm = new Map<number, number>(); u.forEach((x) => bm.set(x.roster, (bm.get(x.roster) ?? 0) + x.missed));
      const worst = [...bm.entries()].sort((a, b) => b[1] - a[1])[0];
      if (worst) { const t = tn(worst[0]); out.push({ label: 'Most lineup points missed', big: worst[1].toFixed(1), who: t?.people, text: 'Bench players who outscored a starter they could have replaced' }); }
      // trade that paid off most within the season: lineup points from assets received
      const trades = moves.data.events.filter((e) => e.kind === 'trade' && e.season === season);
      let bestT: { e: typeof trades[number]; rid: number; pts: number } | null = null;
      for (const e of trades) for (const rid of new Set(e.legs.map((l) => l.to).filter((x): x is number => x != null))) {
        const got = e.legs.filter((l) => l.to === rid && l.from != null && l.asset.startsWith('player:')).map((l) => l.asset.slice(7));
        const pts = moves.data.wr.filter((w) => w.season === season && w.roster === rid && w.week >= e.leg).reduce((s, w) => s + got.filter((p) => w.starters.includes(p)).reduce((q, p) => q + (w.pp[p] ?? 0), 0), 0);
        if (!bestT || pts > bestT.pts) bestT = { e, rid, pts };
      }
      if (bestT && bestT.pts > 0) { const t = tn(bestT.rid); out.push({ label: 'Trade that paid off most', big: bestT.pts.toFixed(1), who: t?.people, text: `Lineup points ${t ? teamPeopleLabel(t.people) : ''} got from week ${bestT.e.leg} on`, to: `/explore/trade/${bestT.e.id}` }); }
      out.push({ label: 'Moves', big: String(moves.data.events.filter((e) => e.season === season && e.kind !== 'draft').length), text: `${trades.length} trades, ${moves.data.events.filter((e) => e.season === season && e.kind === 'waiver').length} waiver claims, ${moves.data.events.filter((e) => e.season === season && e.kind === 'free_agent').length} free-agent adds` });
    }
    const dr = picks.rows.filter((r) => r.season === season);
    if (dr.length) {
      const steal = [...dr].sort((a, b) => b.over - a.over)[0];
      const miss = [...dr].filter((r) => r.round === 1).sort((a, b) => a.over - b.over)[0];
      out.push({ label: 'Draft steal', big: `${steal.round}.${String(steal.slot).padStart(2, '0')}`, who: steal.people, text: `${playerName(players.data, steal.pid)}, now worth ${Math.round(steal.value)}`, to: `/explore/player/${steal.pid}` });
      if (miss && miss.e.id !== steal.e.id) out.push({ label: 'First-round miss', big: `${miss.round}.${String(miss.slot).padStart(2, '0')}`, who: miss.people, text: `${playerName(players.data, miss.pid)}, ${Math.round(miss.over)} vs the slot so far`, to: `/explore/player/${miss.pid}` });
    }
    const pun = HISTORY.find((h) => h.season === season)?.punishment;
    if (pun) out.push({ label: 'Punishment', big: HISTORY.find((h) => h.season === season)?.bottom?.label ?? 'Last place', who: HISTORY.find((h) => h.season === season)?.bottom?.people, text: pun });
    return out;
  }, [sd, games, moves.data, players.data, picks.rows, season]);
  if (!facts.length) return null;
  return (
    <section>
      <div className="sechead"><h2>{season} in review</h2></div>
      <div className="review">
        {facts.map((f, i) => {
          const body = <><div className="eyebrow">{f.label}</div><div className="rv-big">{f.big}</div>{f.who && <div className="who" style={{ fontSize: 13.5 }}><TeamBadge people={f.who} size="sm" />{teamPeopleLabel(f.who)}</div>}<div className="muted" style={{ fontSize: 12.5 }}>{f.text}</div></>;
          return f.to ? <Link key={i} to={f.to} className="rv rise" style={{ ['--i' as string]: i }}>{body}</Link> : <div key={i} className="rv rise" style={{ ['--i' as string]: i }}>{body}</div>;
        })}
      </div>
    </section>
  );
}

/** Team × week heat table of scores. Darker = higher. Tap a cell for that matchup. */
export function WeeklyGrid({ sd, games }: { sd: SeasonData; games: Game[] }) {
  const reg = games.filter((g) => g.type === 'regular' && g.final);
  const weeks = [...new Set(reg.map((g) => g.weeks[0]))].sort((a, b) => a - b);
  if (!weeks.length) return null;
  const all = reg.flatMap((g) => [g.a.points, g.b.points]);
  const lo = Math.min(...all), hi = Math.max(...all);
  const cell = (rid: number, w: number) => { const g = reg.find((x) => x.weeks[0] === w && (x.a.rosterId === rid || x.b.rosterId === rid)); if (!g) return null; const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a; return { g, me, op }; };
  const median = new Map(weeks.map((w) => { const s = reg.filter((g) => g.weeks[0] === w).flatMap((g) => [g.a.points, g.b.points]).sort((a, b) => a - b); return [w, (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2]; }));
  const teams = [...sd.teams].sort((a, b) => b.wins - a.wins || b.pf - a.pf);
  return (
    <section>
      <div className="sechead"><h2>Every score</h2><span className="eyebrow">Darker = higher · ring = loss</span></div>
      <div className="tbl-wrap card grid-wrap">
        <table className="tbl wgrid">
          <thead><tr><th>Team</th>{weeks.map((w) => <th key={w} className="num">{w}</th>)}<th className="num">Above median</th></tr></thead>
          <tbody>{teams.map((t) => {
            const above = weeks.filter((w) => { const c = cell(t.rosterId, w); return c && c.me.points > median.get(w)!; }).length;
            return (
              <tr key={t.key}>
                <td className="mgr"><Link to={`/team/${sd.season}/${t.rosterId}`} className="who" style={{ color: 'inherit', textDecoration: 'none' }}><TeamBadge people={t.people} size="sm" /><span className="hide-m">{teamPeopleLabel(t.people)}</span></Link></td>
                {weeks.map((w) => { const c = cell(t.rosterId, w); if (!c) return <td key={w} />; const k = (c.me.points - lo) / Math.max(1, hi - lo);
                  return <td key={w} className="num"><Link to={matchupLink(sd.season, w, c.g.id.split('-').pop()!)} className={`wg ${c.me.points < c.op.points ? 'l' : ''}`} style={{ background: `color-mix(in srgb, var(--blue-2) ${Math.round(8 + k * 70)}%, transparent)`, color: k > 0.6 ? '#fff' : undefined }} title={`Week ${w}: ${c.me.points.toFixed(2)}–${c.op.points.toFixed(2)} vs ${teamPeopleLabel(c.op.people)}`}>{Math.round(c.me.points)}</Link></td>; })}
                <td className="num"><b>{above}</b>/{weeks.length}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>Above median: weeks the team outscored at least half the league. A good test of how a team really played, whatever the schedule did.</p>
    </section>
  );
}

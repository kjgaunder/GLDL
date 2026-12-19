import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { standings, type Game, type SeasonData, type Team } from '../lib/model';
import type { Ranked } from '../lib/standings';
import { DataStatus, People, realError } from '../components/ui';
import { ErrorPanel } from './Home';
import { DIVISIONS } from '../data/league';
import { rulesForSeason, ruleHref } from '../data/seasonRules';

export function StandingsTables({ cur, games, compact }: { cur: SeasonData; games: Game[]; compact?: boolean }) {
  const st = standings(cur.teams, games);
  const hasDivs = cur.teams.some((t) => t.division);
  const table = (rows: Ranked<Team>[], title: string, cut?: number, seedLabel = 'Seed') => (
    <div>
      <div className="sechead" style={{ marginTop: compact ? 10 : 18 }}><h3>{title}</h3><span className="eyebrow">Weeks 01–{String((cur.league.settings.playoff_week_start || 15) - 1).padStart(2, '0')}</span></div>
      <div className="tbl-wrap card">
        <table className="tbl">
          <thead><tr><th scope="col">{seedLabel}</th><th scope="col">Manager</th>{!compact && <th scope="col" className="hide-m">Team</th>}<th scope="col" className="num">W–L{rows.some((r) => r.team.ties) ? '–T' : ''}</th><th scope="col" className="num">PF</th>{!compact && <th scope="col" className="num hide-m">PA</th>}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.team.key} className={cut && r.rank === cut + 1 ? 'cutline' : ''}>
                <td className="rk">{r.rank}</td>
                <td className="mgr"><People ids={r.team.people} /><span className={`sub ${compact ? '' : 'show-m'}`}>{r.team.teamName}</span>{r.note && <span className="sub" title="C4 tiebreaker">{r.note}{r.coinFlipNeeded ? ' — officials must record the flip' : ''}</span>}</td>
                {!compact && <td className="hide-m">{r.team.teamName}<span className="sub">{r.team.usernames.map((u) => '@' + u).join(' · ')}</span></td>}
                <td className="num">{r.team.wins}–{r.team.losses}{r.team.ties ? `–${r.team.ties}` : ''}</td>
                <td className="num">{r.team.pf.toFixed(2)}</td>
                {!compact && <td className="num hide-m">{r.team.pa.toFixed(2)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
  if (!hasDivs) return table(st.overall, 'Standings', undefined, 'Rank');
  return (
    <div className={compact ? 'grid' : 'grid g2e'}>
      {st.divs.map((d, i) => <div key={i}>{table(d, DIVISIONS[i]?.name ?? `Division ${i + 1}`, 3)}</div>)}
    </div>
  );
}

export default function League() {
  const { current, games } = useLeague();
  const cur = current.data, sg = games.data;
  const err = realError(current);
  const reg = sg?.games.filter((g) => g.type === 'regular') ?? [];
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow">{cur ? `${cur.season} · ${cur.teams.length} teams` : 'League'}</div><h1>League</h1></div>
        <DataStatus states={[current, games]} onRefresh={() => current.refresh(true)} />
      </div>
      <div className="chips" style={{ marginBottom: 6 }}>
        <Link className="chip" to="/">Brackets</Link><Link className="chip" to="/calendar">Calendar</Link><Link className="chip" to="/explore">History</Link><Link className="chip" to="/rules/C4">Tiebreakers (C4)</Link><Link className="chip" to="/proposals">Proposals</Link><Link className="chip" to="/vote">Votes</Link><Link className="chip" to="/meeting">Meeting</Link>
      </div>
      {err && !cur && <ErrorPanel error={err} />}
      {cur && (
        <>
          <StandingsTables cur={cur} games={reg} />
          {rulesForSeason(cur.season).book === '2026'
            ? <p className="muted" style={{ fontSize: 13 }}>Dashed line: top three in each division, as Sleeper is pairing the 2026 playoffs (the 2026–27 edition’s <Link to={ruleHref('D1', '2026')}>D1</Link> describes an overall top six; flagged for officials). 2026 ties use <Link to={ruleHref('F7', '2026')}>F7</Link>: Win %, then Points For, Points Against, coin flip. No head-to-head step.</p>
            : <p className="muted" style={{ fontSize: 13 }}>Dashed line: top three in each division make the championship bracket (<Link to="/rules/F1">F1</Link>). Ties use <Link to="/rules/C4">C4</Link>: head-to-head among tied teams with restart, then Points For, Points Against, coin flip.{!sg && ' Head-to-head tiebreaks apply once weekly results load.'}</p>}
          <OverallTable cur={cur} games={reg} />
        </>
      )}
    </>
  );
}

function OverallTable({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const st = standings(cur.teams, games);
  return (
    <section>
      <div className="sechead"><h2>Overall</h2><span className="eyebrow">Regardless of division</span></div>
      <div className="tbl-wrap card">
        <table className="tbl">
          <thead><tr><th>Rank</th><th>Manager</th><th className="num">W–L</th><th className="num">PF</th><th className="num hide-m">PA</th><th className="hide-m">Div</th></tr></thead>
          <tbody>
            {st.overall.map((r) => (
              <tr key={r.team.key}><td className="rk">{r.rank}</td><td className="mgr"><People ids={r.team.people} /><span className="sub">{r.team.teamName}</span></td><td className="num">{r.team.wins}–{r.team.losses}</td><td className="num">{r.team.pf.toFixed(2)}</td><td className="num hide-m">{r.team.pa.toFixed(2)}</td><td className="mono hide-m">{r.team.division ?? '—'}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>Overall rank sets regular-season lottery entries for the four non-playoff teams ({rulesForSeason(cur.season).book === '2026' ? <Link to={ruleHref('F8', '2026')}>F8</Link> : <Link to="/rules/G1">G1</Link>}).</p>
    </section>
  );
}

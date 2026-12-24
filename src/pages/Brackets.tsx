import { Link, useSearchParams } from 'react-router-dom';
import { AwardIcon } from '../components/art';
import { useResetParams } from '../components/nav';
import { useLeague } from '../lib/context';
import { useAll } from './exploreData';
import { DIVISIONAL_FROM, type SeasonData, type SeasonGames } from '../lib/model';
import { DataStatus } from '../components/ui';
import { Fold, Skeleton } from '../components/kit';
import { PastBrackets, PlayoffBrackets } from './Home';
import { payouts } from '../data/seasonRules';
import { HISTORY } from '../data/history';
import { divisionalBracket, standings, teamPeopleLabel } from '../lib/model';
import type { BGame } from '../lib/bracket';
import { TeamBadge } from '../components/kit';
import { matchupLink } from '../components/ui';
import { scorePair } from '../lib/format';
import { PlayoffShow } from './PlayoffShow';

/** Every season's postseason, in the format that season actually used. */
export default function Brackets() {
  const { current, games, week } = useLeague();
  const all = useAll();
  const [sp] = useSearchParams();
  const reset = useResetParams(); // a new season; on Standings & playoffs the other parts keep their place
  const seasons = all.data?.seasons.map((s) => s.season) ?? (current.data ? [current.data.season] : []);
  const season = sp.get('season') ?? current.data?.season ?? seasons[0];
  const isCur = season === current.data?.season;
  const sd: SeasonData | undefined = isCur ? current.data : all.data?.seasons.find((s) => s.season === season);
  const sg: SeasonGames | undefined = isCur ? games.data : all.data?.raw[season ?? ''];
  const pay = season ? payouts(season) : null;
  const start = sd?.league.settings.playoff_week_start || 15;
  const started = !isCur || week >= start;
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Postseason</div><h1>Brackets</h1></div><DataStatus states={[current, all]} /></div>
      <div className="chips" role="tablist" aria-label="Season">{seasons.map((s) => <button key={s} role="tab" aria-selected={s === season} className={`chip ${s === season ? 'on' : ''}`} onClick={() => reset({ season: s })}>{s}</button>)}</div>
      {season && <Fold>
        {Number(season) >= DIVISIONAL_FROM
          ? <>Six-team divisional playoff (<Link to="/rules/F1">F1–F2</Link>): each division winner gets a bye, seeds 2 and 3 play a Wild Card, and the division winners meet in the Championship. Seeds 4 and 5 go to the Toilet Bowl, whose loser finishes last.</>
          : <>Four-team playoff with two-week matchups (2024 rulebook III.3–III.4). The losers bracket set the next draft lottery order.</>}
        {pay && <> Payouts: champion {pay.champion}, runner-up {pay.runnerUp}, third place {pay.third} ({pay.source}).</>}
        {season === '2021' && ' 2021 was played before the league moved to Sleeper; only the champion is recorded.'}
      </Fold>}
      {!sd || !sg ? (season === '2021' ? <div className="card empty">No bracket data for 2021.</div> : <Skeleton rows={6} />)
        : !started ? <div className="card empty">The {season} postseason starts in Week {start}. The bracket fills in as seeds are set.</div>
        : Number(season) >= DIVISIONAL_FROM ? <><PlayoffShow cur={sd} sg={sg} week={isCur ? week : 99} /><details className="card pad" style={{ marginTop: 12 }}><summary style={{ cursor: 'pointer', fontWeight: 800 }}>Full bracket, stakes and each team’s road</summary><StakesPanel season={season} /><PlayoffBrackets cur={sd} sg={sg} week={isCur ? week : 99} /><PlayoffField cur={sd} sg={sg} week={isCur ? week : 99} /></details></>
        : <PastBrackets games={sg.games.filter((g) => g.type !== 'regular')} season={season} />}
    </>
  );
}


/** What's on the line: prize money and the Toilet Bowl punishment, like the league's own graphic. */
function StakesPanel({ season }: { season: string }) {
  const pay = payouts(season);
  const pun = HISTORY.find((h) => h.season === season)?.punishment;
  const pool = [pay.champion, pay.runnerUp, pay.third].map((x) => Number(x.replace(/[^0-9]/g, '')) || 0).reduce((a, b) => a + b, 0);
  return (
    <div className="stakes">
      <div className="card pad stake">
        <div className="eyebrow">Championship{pool ? ` · $${pool.toLocaleString()} prize pool` : ''}</div>
        <div className="stake-row"><span><b>1st</b> {pay.champion}</span><span><b>2nd</b> {pay.runnerUp}</span></div>
        <div className="small muted">Third-place game winner: {pay.third}</div>
      </div>
      <div className="card pad stake stake-tb">
        <div className="eyebrow"><AwardIcon name="Toilet Bowl" size={26} /> Toilet Bowl Final</div>
        <div className="stake-row"><span>Loser must</span></div>
        <div className="stake-pun">{pun ? pun.charAt(0).toLowerCase() + pun.slice(1) : 'complete the punishment voted at the meeting'}</div>
      </div>
    </div>
  );
}

/** Every playoff team's road: seed, record, and each postseason game with its result. */
function PlayoffField({ cur, sg, week }: { cur: SeasonData; sg: SeasonGames; week: number }) {
  const reg = sg.games.filter((g) => g.type === 'regular');
  const b = divisionalBracket(cur, reg, week, sg.raw);
  const st = standings(cur.teams, reg);
  const keys = [...new Set(b.games.flatMap((g) => [g.a?.key, g.b?.key]).filter((k): k is string => !!k))];
  if (!keys.length) return null;
  const T = (k: string) => cur.teams.find((t) => t.key === k)!;
  const seedOf = (k: string) => b.games.flatMap((g) => [g.a, g.b]).find((x) => x?.key === k);
  const href = (g: BGame) => { const ta = g.a && T(g.a.key), tb = g.b && T(g.b.key); const m = ta && tb ? (sg.raw[g.week] ?? []).find((x) => x.roster_id === ta.rosterId) : undefined; return m?.matchup_id != null ? matchupLink(cur.season, g.week, m.matchup_id) : undefined; };
  const champ = keys.filter((k) => b.games.some((g) => g.bracket === 'champ' && (g.a?.key === k || g.b?.key === k)));
  const rest = keys.filter((k) => !champ.includes(k));
  const row = (k: string) => {
    const t = T(k), sd = seedOf(k), mine = b.games.filter((g) => g.a?.key === k || g.b?.key === k).sort((x, y) => x.week - y.week);
    const ov = st.overall.find((r) => r.team.key === k)?.rank;
    return (
      <div key={k} className="card pad pf-team">
        <div className="who"><TeamBadge people={t.people} size="sm" /><b><Link to={`/team/${cur.season}/${t.rosterId}`}>{t.teamName}</Link></b></div>
        <div className="small muted">{teamPeopleLabel(t.people)} · Division {sd?.div} seed {sd?.seed} · {t.wins}–{t.losses} · overall {ov}</div>
        <div className="pf-games">{mine.map((g) => {
          const me = g.a?.key === k ? 'a' : 'b'; const op = me === 'a' ? g.b : g.a; const res = g.status === 'final' ? (g.winner?.key === k ? 'W' : 'L') : g.status === 'live' ? 'LIVE' : '';
          const body = <><span className="mono muted">Wk {g.week}</span> <span>{g.label}</span> {op ? <>vs {teamPeopleLabel(T(op.key).people)}</> : <span className="muted">opponent TBD</span>} {res === 'LIVE' ? <span className="tag live"> LIVE</span> : res ? <span className={`res ${res}`}>{res}</span> : null} {g.score && (g.status === 'live' || g.status === 'final') ? <span className="mono">{scorePair(me === 'a' ? g.score.a : g.score.b, me === 'a' ? g.score.b : g.score.a)}</span> : g.status === 'awaiting' ? <span className="tag tent"> Anticipated</span> : null}</>;
          const h = href(g); return h ? <Link key={g.id} to={h} className="pf-g">{body}</Link> : <div key={g.id} className="pf-g">{body}</div>;
        })}</div>
      </div>
    );
  };
  return (
    <>
      <section><div className="sechead"><h2>The road for each playoff team</h2></div><div className="pf-grid">{champ.map(row)}</div></section>
      {rest.length > 0 && <section><div className="sechead"><h2>Toilet Bowl side</h2></div><div className="pf-grid">{rest.map(row)}</div></section>}
    </>
  );
}

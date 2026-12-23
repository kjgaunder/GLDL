// Momentum on the matchup page: the running score after every real scoring play, the lead changes and the plays behind
// them. Weeks without a play file show the score day by day instead (Momentum in MatchupTabs).
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAsync } from '../lib/hooks';
import { loadPlays } from '../lib/plays';
import { flowOf } from '../lib/flow';
import { playerName } from '../lib/allData';
import { shortPeople, teamPeopleLabel } from '../lib/model';
import { margin, plural, scorePair, whole } from '../lib/format';
import type { SPlayer } from '../lib/sleeper';
import { LineChart } from '../components/LineChart';
import { LEAGUE_TZ } from '../data/league';
import type { MSide } from './MatchupTabs';

const when = (ts: number) => new Date(ts).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: LEAGUE_TZ });
export function GameFlow({ A, B, players, season, week, done, fallback }: { A: MSide; B: MSide; players?: Record<string, SPlayer>; season: string; week: number; done: boolean; fallback: ReactNode }) {
  const file = useAsync(() => (done ? loadPlays(season, week) : Promise.resolve(null)), [season, week, done]);
  const F = useMemo(() => (file.data && players ? flowOf(file.data, A.m, B.m, (p) => playerName(players, p)) : null), [file.data, players, A.m, B.m]);
  if (!F) return file.loading && done ? <div className="card empty">Loading the week’s scoring plays…</div> : <>{fallback}</>;
  const na = shortPeople(A.t.people), nb = shortPeople(B.t.people), P = F.points, last = P[P.length - 1];
  const winA = last.a > last.b, W = winA ? A : B, L = winA ? B : A;
  const text = (i: number) => P[i].plays.filter((x) => !x.quiet).map((x) => x.text).join('; ');
  const wonText = F.won != null ? text(F.won) : '';
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const wonBehind = F.won != null && F.won > 0 ? Math.abs(P[F.won - 1].a - P[F.won - 1].b) : 0;
  return (
    <>
      <section className="card pad">
        <div className="ms-head"><h3>Every scoring play</h3><Link to={`/live?season=${season}&week=${week}`} className="eyebrow">Replay the week ›</Link></div>
        <LineChart label={`Running score, ${teamPeopleLabel(A.t.people)} and ${teamPeopleLabel(B.t.people)}`} step height={230} min={0} fmt={(v) => String(Math.round(v))}
          labels={P.map((p) => when(p.ts))} ticks={[]} bands={F.windows}
          series={[{ id: 'a', name: na, color: 'var(--c1)', values: P.map((p) => p.a) }, { id: 'b', name: nb, color: 'var(--c5)', values: P.map((p) => p.b) }]}
          marks={F.leadChanges.map((i) => ({ i, id: P[i].a > P[i].b ? 'a' : 'b', title: `Lead change: ${scorePair(P[i].a, P[i].b)}`, big: i === F.won }))}
          tip={(i) => (P[i].plays.length ? <small>{text(i) || P[i].plays[0].text}</small> : null)} />
        <div className="lk-cards flow-n">
          <div><b>{F.leadChanges.length}</b><span>lead {F.leadChanges.length === 1 ? 'change' : 'changes'}</span></div>
          <div><b>{pct(F.led.a)}</b><span>{na} in front</span></div>
          <div><b>{pct(F.led.b)}</b><span>{nb} in front</span></div>
          <div><b>{margin(Math.max(F.biggest.a, F.biggest.b))}</b><span>biggest lead ({F.biggest.a >= F.biggest.b ? na : nb})</span></div>
        </div>
      </section>
      {last.a !== last.b && F.won != null && <section className="card pad call"><h3>{F.wire ? 'Led from the start' : 'The play that won it'}</h3>
        {F.wire ? <p>{teamPeopleLabel(W.t.people)} never trailed.{(winA ? F.biggest.a : F.biggest.b) > 0 ? ` The lead got as big as ${margin(winA ? F.biggest.a : F.biggest.b)}.` : ''}</p>
          : <p>{wonText ? <><b>{wonText}</b> ({when(P[F.won].ts)}{P[F.won].plays[0]?.clock ? `, ${P[F.won].plays[0].clock}` : ''}) put {teamPeopleLabel(W.t.people)} ahead for good, {scorePair(winA ? P[F.won].a : P[F.won].b, winA ? P[F.won].b : P[F.won].a)}.</> : <>{teamPeopleLabel(W.t.people)} went ahead for good {when(P[F.won].ts)}.</>}{wonBehind > 0 ? ` ${teamPeopleLabel(L.t.people)} had led by ${margin(wonBehind)} just before.` : ''}</p>}</section>}
      {F.key.length > 0 && <section>
        <div className="sechead"><h2>Biggest plays</h2><span className="eyebrow">Starters</span></div>
        <div className="card nm-lgl flow-k">{F.key.slice(0, 8).map((k, j) => <Link key={j} to={`/explore/player/${k.pid}`} className="nm-lg"><span><b><i className={k.side === 'a' ? 'sa' : 'sb'} />{k.play.text}</b><small>{when(P[k.i].ts)}{k.play.clock ? ` · ${k.play.clock}` : ''} · {k.side === 'a' ? na : nb}</small></span><span className="small">{scorePair(P[k.i].a, P[k.i].b)}</span><em className="up">+{whole(k.pts)}</em></Link>)}</div>
        <p className="small muted">{plural(F.key.length, 'play')} worth 4 or more points to a starter. The score after each play is on the right, {na} first. Plays: nflverse, scored with that season’s GLDL settings.</p>
      </section>}
    </>
  );
}

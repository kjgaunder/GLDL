import { num } from '../lib/format';
// A drawn bracket: rounds left to right, with lines joining each game to the one its winner plays next.
import { Link } from 'react-router-dom';
import type { BGame, Seeded } from '../lib/bracket';
import { teamPeopleLabel, type Team } from '../lib/model';
import { matchupLink } from './ui';
import type { SMatchup } from '../lib/sleeper';

interface Props { teams: Team[]; raw?: Record<number, SMatchup[]>; season: string; noScores?: boolean }

function Slot({ s, from, pts, win, done, noScores, teams }: { s: Seeded | null; from?: string; pts?: number; win: boolean; done: boolean; noScores?: boolean; teams: Team[] }) {
  const t = s ? teams.find((x) => x.key === s.key) : undefined;
  return (
    <div className={`bt-slot ${done ? (win ? 'w' : 'l') : ''}`}>
      {t ? <><span className="bt-seed">{s!.seed}</span><span className="bt-name">{teamPeopleLabel(t.people)}</span></> : <><span className="bt-seed" /><span className="bt-name muted">{from ?? 'TBD'}</span></>}
      {!noScores && pts != null && <span className="bt-pts mono">{num(pts)}</span>}
    </div>
  );
}

export function BMini({ g, teams, raw, season, noScores, title, note }: Props & { g?: BGame; title?: string; note?: string }) {
  if (!g) return <div className="bt-m empty" />;
  const done = g.status === 'final';
  const wa = !!g.winner && g.winner.key === g.a?.key;
  const ta = g.a && teams.find((t) => t.key === g.a!.key), tb = g.b && teams.find((t) => t.key === g.b!.key);
  const ms = raw?.[g.week] ?? [];
  const ma = ta && ms.find((m) => m.roster_id === ta.rosterId), mb = tb && ms.find((m) => m.roster_id === tb.rosterId);
  const href = ma && mb && ma.matchup_id != null && ma.matchup_id === mb.matchup_id ? matchupLink(season, g.week, ma.matchup_id) : undefined;
  const body = (
    <>
      <div className="bt-head"><span>{title ?? g.label}</span>{g.status === 'live' ? <span className="tag live"> LIVE</span> : g.status === 'awaiting' ? <span className="tag tent" title="Set by last week's results; Sleeper hasn't posted it yet"> Anticipated</span> : null}</div>
      <Slot s={g.a} from={g.aFrom} pts={g.status === 'live' || done ? g.score?.a : undefined} win={wa} done={done} noScores={noScores} teams={teams} />
      <Slot s={g.b} from={g.bFrom} pts={g.status === 'live' || done ? g.score?.b : undefined} win={!wa} done={done} noScores={noScores} teams={teams} />
      {note && <div className="bt-note">{note}</div>}
    </>
  );
  return href ? <Link to={href} className="bt-m">{body}</Link> : <div className="bt-m">{body}</div>;
}

/** Two first-round games feeding two semifinals feeding a final (Championship), or two games feeding a final (Toilet Bowl). */
export function BracketTree({ rounds, ...p }: Props & { rounds: { title: string; games: (BGame | undefined)[]; notes?: (string | undefined)[] }[] }) {
  return (
    <div className="btree" style={{ ['--cols' as string]: rounds.length }}>
      {rounds.map((r, i) => (
        <div key={i} className={`bt-col ${i < rounds.length - 1 ? 'feeds' : ''} ${i > 0 ? 'fed' : ''}`}>
          <div className="bt-title">{r.title}</div>
          <div className={`bt-games ${i < rounds.length - 1 && rounds[i + 1].games.length < r.games.length ? 'pair' : ''}`}>
            {r.games.map((g, k) => <div key={k} className={`bt-cell n${r.games.length}`}><BMini g={g} {...p} note={r.notes?.[k]} /></div>)}
          </div>
        </div>
      ))}
    </div>
  );
}

import { PlayerCell } from '../components/nav';
import { int, num } from '../lib/format';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useValues } from './valueData';
import { playerName, playerPositions } from '../lib/allData';
import { pickLabel as pickNum, production, type MoveEvent } from '../lib/moves';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { pickLabel, PICK_LABELS } from '../lib/draftGrades';
import { useDraftCalls } from '../components/ThatDay';
import { VerdictTag } from '../components/Calls';

export interface PickRow { e: MoveEvent; pid: string; season: string; round: number; slot: number; pickNo: number; people: string[]; teamName: string; orig: number; to: number; counted: number; total: number; value: number; expected: number; over: number; specialist: boolean }

/** Every GLDL draft pick with what it produced for the drafter, what it's worth now, and value over what that slot usually gives. */
export function usePickRows() {
  const V = useValues();
  const every = useMemo(() => {
    const m = V.moves.data, all = V.all.data;
    if (!m || !all) return [] as PickRow[];
    const peopleOf = (season: string, rid: number) => all.seasons.find((s: SeasonData) => s.season === season)?.teams.find((t) => t.rosterId === rid);
    return m.events.filter((e) => e.kind === 'draft' && e.draft).map((e) => {
      const pid = e.legs[0].asset.slice(7), to = e.legs[0].to!;
      const t = peopleOf(e.season, to);
      const counted = production(m.wr, pid, to, e).started;
      const total = m.wr.filter((w) => w.season >= e.season && w.players.includes(pid)).reduce((s, w) => s + (w.pp[pid] ?? 0), 0);
      const value = V.vals?.get(pid)?.value ?? 0;
      const expected = V.curve?.curve[e.draft!.n - 1] ?? 0;
      return { e, pid, season: e.season, round: e.draft!.round, slot: e.draft!.slot, pickNo: e.draft!.pickNo, people: t?.people ?? [], teamName: t?.teamName ?? '', orig: e.draft!.orig, to, counted, total: Math.round(total * 100) / 100, value, expected, over: value - expected, specialist: ['K', 'DEF'].includes(playerPositions(V.players.data, pid)[0] ?? (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : '')) };
    });
  }, [V.moves.data, V.all.data, V.vals, V.curve, V.players.data]);
  // the 2026 compensation picks are listed on their own: they were compensation, not a round, so nothing grades them
  const rows = useMemo(() => every.filter((r) => r.round > 0), [every]), supp = useMemo(() => every.filter((r) => r.round === 0), [every]);
  return { ...V, rows, supp };
}

const pickCols = (players: Parameters<typeof playerName>[0], showSeason: boolean, currentSeason?: string) => [
  { key: 'pick', label: 'Pick', value: (r: PickRow) => r.season + String(r.pickNo).padStart(3, '0'), render: (r: PickRow) => <span className="rk">{showSeason ? `${r.season} ` : ''}{pickNum(r)}</span> },
  { key: 'player', label: 'Player', value: (r: PickRow) => playerName(players, r.pid), render: (r: PickRow) => <PlayerCell pid={r.pid} name={playerName(players, r.pid)} pos={playerPositions(players, r.pid)[0] ?? ''} line={players?.[r.pid]?.team} /> },
  { key: 'by', label: 'Drafted by', value: (r: PickRow) => teamPeopleLabel(r.people), render: (r: PickRow) => <span className="who"><TeamBadge people={r.people} size="sm" /><span className="hide-m">{teamPeopleLabel(r.people)}</span>{r.orig !== r.to && <span className="tag"> traded pick</span>}</span> },
  { key: 'counted', label: 'Counted', num: true, value: (r: PickRow) => r.counted, render: (r: PickRow) => num(r.counted), info: 'Points he scored in the drafter’s starting lineup while the drafter held him.' },
  { key: 'total', label: 'GLDL pts', num: true, value: (r: PickRow) => r.total, render: (r: PickRow) => num(r.total), hideMobile: true, info: 'Every point he has scored on any GLDL roster since the draft, starting or not.' },
  { key: 'value', label: 'Value now', num: true, value: (r: PickRow) => r.value, render: (r: PickRow) => Math.round(r.value), info: 'Today’s estimated value (see Trade lab → How it works).' },
  { key: 'over', label: 'vs slot', num: true, value: (r: PickRow) => r.over, render: (r: PickRow) => <span className={r.over > 5 ? 'up' : r.over < -5 ? 'down' : ''} style={{ fontSize: 13 }}>{r.over >= 0 ? '+' : ''}{Math.round(r.over)}</span>, info: 'Value now minus what GLDL picks around that slot are usually worth. Positive means the pick beat its spot.' },
  ...(currentSeason ? [{ key: 'label', label: 'Result', value: (r: PickRow) => pickLabel(r, currentSeason), render: (r: PickRow) => { const l = pickLabel(r, currentSeason); return <span className={`tag lbl-${l}`} title={PICK_LABELS[l]}> {l === 'early' ? 'too early' : l === 'miss' ? 'below slot' : l}</span>; }, info: 'Steal, hit, below slot, bust or too early. Hover a tag for its definition.' }] : []),
];

export function BestPicks() {
  const { rows, players, loading, cur } = usePickRows();
  const top = rows.filter((r) => !r.specialist).sort((a, b) => b.over - a.over).slice(0, 25);
  return (
    <section>
      <div className="sechead"><h2>Best draft picks</h2><span className="eyebrow">By value over the slot</span></div>
      {loading && !rows.length ? <Skeleton rows={6} /> : !rows.length ? <div className="card empty">Draft data loads from Sleeper.</div> : <DataTable rows={top} rowKey={(r) => r.e.id} initial={{ key: 'over', dir: 'desc' }} cols={pickCols(players.data, true, cur?.season)} />}
      <p className="muted" style={{ fontSize: 12.5 }}>Sort by Counted to see which picks actually put points on the board for the team that made them.</p>
    </section>
  );
}

/** Draft-class hindsight for one season: every drafter's haul, then every pick. Numbers only, no letter grades. */
export function DraftClass({ season }: { season: string }) {
  const { rows, players, cur } = usePickRows(), calls = useDraftCalls();
  const list = rows.filter((r) => r.season === season);
  if (!list.length) return null;
  const by = new Map<string, { people: string[]; teamName: string; picks: number; counted: number; value: number; over: number; best?: PickRow }>();
  for (const r of list) {
    const k = r.people.join('+');
    const x = by.get(k) ?? { people: r.people, teamName: r.teamName, picks: 0, counted: 0, value: 0, over: 0 };
    x.picks++; x.counted += r.counted; x.value += r.value; x.over += r.over; if (!r.specialist && (!x.best || r.value > x.best.value)) x.best = r;
    by.set(k, x);
  }
  const drafters = [...by.values()];
  return (
    <>
      <section>
        <div className="sechead"><h2>{season} class in hindsight</h2><span className="eyebrow">By drafter</span></div>
        <DataTable rows={drafters} rowKey={(x) => x.people.join('+')} initial={{ key: 'over', dir: 'desc' }} cols={[
          { key: 'who', label: 'Drafter', value: (x) => teamPeopleLabel(x.people), render: (x) => <span className="who"><TeamBadge people={x.people} size="sm" />{teamPeopleLabel(x.people)}</span> },
          { key: 'picks', label: 'Picks', num: true, value: (x) => x.picks },
          { key: 'counted', label: 'Counted', num: true, value: (x) => x.counted, render: (x) => num(x.counted), info: 'Lineup points the whole class has given its drafter.' },
          { key: 'value', label: 'Value now', num: true, value: (x) => x.value, render: (x) => int(x.value) },
          { key: 'over', label: 'vs slots', num: true, value: (x) => x.over, render: (x) => <span className={x.over > 5 ? 'up' : x.over < -5 ? 'down' : ''} style={{ fontSize: 13 }}>{x.over >= 0 ? '+' : ''}{Math.round(x.over)}</span>, info: 'Total value now minus what those slots usually produce. Accounts for having earlier or more picks.' },
          { key: 'best', label: 'Best pick', render: (x) => x.best ? <Link to={`/explore/player/${x.best.pid}`}>{playerName(players.data, x.best.pid)}</Link> : '—', hideMobile: true },
        ]} />
      </section>
      <section>
        <div className="sechead"><h3>Every pick</h3></div>
        <DataTable rows={list} rowKey={(r) => r.e.id} initial={{ key: 'pick', dir: 'asc' }} cols={(() => { const c = pickCols(players.data, false, cur?.season), k = (r: PickRow) => calls.get(r.e.id)?.call; return calls.size ? [...c.slice(0, 3), { key: 'that', label: 'That day', value: (r: PickRow) => (k(r) ? ['good', 'fair', 'hindsight', 'questionable', 'mistake'].indexOf(k(r)!) : 9), desc: false, render: (r: PickRow) => (k(r) ? <VerdictTag v={k(r)!} /> : '—'), info: 'Judged by who was still on the board and what the market said that day, not by how it turned out.' }, ...c.slice(3)] : c; })()} />
        <p className="small muted"><Link to={`/explore/report?tab=drafting`}>Every drafter’s calls</Link>, with who else was on the board.</p>
      </section>
    </>
  );
}

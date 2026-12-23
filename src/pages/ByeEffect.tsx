import { liveParams } from '../lib/query';
// The bye week effect: did the teams that earned a first-round bye go on to win? Bye teams against teams
// that played the first round, what a bye team's lineup scored in its week off, and every title game.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { playerName } from '../lib/allData';
import { DIVISIONAL_FROM, standings, teamPeopleLabel, type Game, type SeasonData, shortTeam } from '../lib/model';
import { playoffSeason, summarize, type PSeason, type PTeam } from '../lib/byeEffect';
import { usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { gameHref } from '../lib/gameLink';
import type { AllData } from '../lib/allData';
import { Skeleton } from '../components/kit';
import { margin, vsScore, whole } from '../lib/format';

export default function ByeEffect() {
  const all = useAll();
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'byes', label: 'Bye teams' }, { key: 'nobye', label: 'Without a bye' }, { key: 'finals', label: 'Finals' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const data = useMemo(() => {
    if (!all.data) return null;
    return all.data.seasons.map((sd) => { const seeds = seedLabels(sd, all.data!.games); const byeKeys = Number(sd.season) >= DIVISIONAL_FROM ? [...seeds].filter(([, v]) => v.n === 1).map(([k]) => k) : []; const ps = playoffSeason(sd, all.data!.games, all.data!.raw[sd.season]?.raw ?? {}, byeKeys); return ps ? { ps, sd, seeds } : null; }).filter((x): x is { ps: PSeason; sd: SeasonData; seeds: Map<string, { label: string; div: number | null; n: number }> } => !!x).sort((a, b) => b.ps.season.localeCompare(a.ps.season));
  }, [all.data]);
  if (!all.data || !data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  const withByes = data.filter((x) => x.ps.teams.some((t) => t.bye));
  const range = sp.get('season') ?? 'all';
  const div = sp.get('div') ?? 'all';
  const newest = sp.get('order') !== 'old';
  const chosen = (range === 'all' ? data : data.filter((x) => x.ps.season === range)).slice().sort((a, b) => (newest ? b.ps.season.localeCompare(a.ps.season) : a.ps.season.localeCompare(b.ps.season)));
  const keepTeam = (x: { sd: SeasonData }, t: PTeam) => div === 'all' || x.sd.teams.find((y) => y.key === t.key)?.division === Number(div);
  const filtered = chosen.map((x) => ({ ...x, ps: { ...x.ps, teams: x.ps.teams.filter((t) => keepTeam(x, t)) } }));
  const sum = summarize(filtered.map((x) => x.ps));
  const years = data.map((x) => x.ps.season);
  return (
    <>
      <Head />
      <DataStatus states={[all]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Seasons" value={range} onChange={(e) => set('season', e.target.value === 'all' ? null : e.target.value)}><option value="all">{years.length > 1 ? `${years[years.length - 1]}–${years[0]}` : 'All seasons'}</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
        <select aria-label="Division" value={div} onChange={(e) => set('div', e.target.value === 'all' ? null : e.target.value)}><option value="all">All divisions</option><option value="1">Division 1</option><option value="2">Division 2</option></select>
      </div>
      {!withByes.length && <div className="card empty">No GLDL playoffs have had first-round byes yet.</div>}
      {tab !== 'finals' && <Deliver sum={sum} tab={tab as 'byes' | 'nobye'} />}
      {tab !== 'finals' && <>
        <div className="sob-h"><h2 className="ww-h">Season results</h2><select aria-label="Order" value={newest ? 'new' : 'old'} onChange={(e) => set('order', e.target.value === 'old' ? 'old' : null)}><option value="new">Newest first</option><option value="old">Oldest first</option></select></div>
        <Seasons list={filtered} bye={tab === 'byes'} raw={all.data.raw} players={players.data} />
      </>}
      {tab === 'finals' && <Finals list={filtered} raw={all.data.raw} />}
      <p className="small muted">A bye team’s week-off score is what its lineup actually scored that week. It isn’t an official game, so it never counts in the standings or record book.</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall">Postseason history</Link></div><h1>The bye week effect</h1></div></div>; }

function seedLabels(sd: SeasonData, games: Game[]) {
  const st = standings(sd.teams, games.filter((g) => g.season === sd.season && g.type === 'regular'));
  const out = new Map<string, { label: string; div: number | null; n: number }>();
  if (Number(sd.season) >= DIVISIONAL_FROM) st.divs.forEach((d, i) => d.forEach((r) => out.set(r.team.key, { label: `Division ${i + 1} · No. ${r.rank} seed`, div: i + 1, n: r.rank })));
  else st.overall.forEach((r) => out.set(r.team.key, { label: `No. ${r.rank} seed`, div: null, n: r.rank }));
  return out;
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
function Deliver({ sum, tab }: { sum: ReturnType<typeof summarize>; tab: 'byes' | 'nobye' }) {
  const s = sum[tab === 'byes' ? 'bye' : 'nobye'], o = sum[tab === 'byes' ? 'nobye' : 'bye'];
  if (!s.teams) return null;
  const rows: [string, number, number, number, number][] = [
    [tab === 'byes' ? 'Earned a bye' : 'Played the first round', s.teams, s.teams, o.teams, o.teams],
    [tab === 'byes' ? 'Won their first game' : 'Won the first round', s.wonFirst, s.firstPlayed, o.wonFirst, o.firstPlayed],
    ['Reached the final', s.reachedFinal, s.finished, o.reachedFinal, o.finished],
    ['Won the title', s.wonTitle, s.finished, o.wonTitle, o.finished],
  ];
  return (
    <>
      <h2 className="ww-h">{tab === 'byes' ? 'Did the top seeds deliver?' : 'Did the wild cards make a run?'}</h2>
      <div className="card bye-bars">
        {rows.map(([l, n, of, on, oof], i) => (
          <div key={l} className="bye-row"><span>{l}</span><span className="bye-trk"><i style={{ width: `${(n / Math.max(1, i === 0 ? s.teams : of)) * 100}%` }} /></span><b>{i > 0 && !of ? '—' : `${n} team${n === 1 ? '' : 's'}`}</b>{i > 0 && <small>{of ? `${pct(n, of)} of ${of} · ${tab === 'byes' ? 'teams that played' : 'bye teams'}: ${pct(on, oof)}` : i === 1 ? 'First games not played yet' : 'No finished postseason in these seasons yet'}</small>}</div>
        ))}
      </div>
      {s.vsAvg != null && <p className="sob-say">{tab === 'byes' ? 'Coming off the bye' : 'In the first round'}, these teams scored {margin(Math.abs(s.vsAvg))} {s.vsAvg >= 0 ? 'more' : 'fewer'} points than their regular-season average{o.vsAvg != null ? ` (${tab === 'byes' ? 'teams that played' : 'bye teams'}: ${o.vsAvg >= 0 ? '+' : '−'}${margin(Math.abs(o.vsAvg))})` : ''}.</p>}
    </>
  );
}

function Seasons({ list, bye, raw, players }: { raw?: AllData['raw']; players?: Record<string, import('../lib/sleeper').SPlayer>; list: { ps: PSeason; sd: SeasonData; seeds: Map<string, { label: string; div: number | null; n: number }> }[]; bye: boolean }) {
  const groups = list.flatMap((x) => {
    const ts = x.ps.teams.filter((t) => t.bye === bye);
    const divs = [...new Set(ts.map((t) => x.seeds.get(t.key)?.div ?? null))].sort((a, b) => (a ?? 0) - (b ?? 0));
    return divs.map((d) => ({ x, d, key: `${x.ps.season}-${d}`, teams: ts.filter((t) => (x.seeds.get(t.key)?.div ?? null) === d).sort((a, b) => (x.seeds.get(a.key)?.n ?? 0) - (x.seeds.get(b.key)?.n ?? 0)) }));
  });
  const [open, setOpen] = useState<Set<string>>(() => new Set(groups[0] ? [groups[0].key] : []));
  if (!groups.length) return <div className="card empty">{bye ? 'No bye teams in these seasons.' : 'No first-round teams in these seasons.'}</div>;
  const toggle = (k: string) => setOpen((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const total = groups.reduce((t, g) => t + g.teams.length, 0);
  return (
    <>
      <div className="sob-mgr">
        {groups.map(({ x, d, key, teams }) => (
          <div key={key} className={`card ${open.has(key) ? 'open' : ''}`}>
            <button className="sob-mh" onClick={() => toggle(key)} aria-expanded={open.has(key)}><b>{x.ps.season}{d ? ` · Division ${d}` : ''}</b><span className="small">{teams.length} team{teams.length === 1 ? '' : 's'}</span><em>{open.has(key) ? '▲' : '▼'}</em></button>
            {open.has(key) && teams.map((t) => <TeamBlock key={t.key} x={x} t={t} raw={raw} players={players} />)}
          </div>
        ))}
      </div>
      {groups.length > 1 && <button className="linkish" onClick={() => setOpen(open.size === groups.length ? new Set() : new Set(groups.map((g) => g.key)))}>{open.size === groups.length ? 'Close all' : `All ${total} ${bye ? 'bye' : 'first-round'} teams ›`}</button>}
    </>
  );
}

function TeamBlock({ x, t, raw, players }: { x: { ps: PSeason; seeds: Map<string, { label: string }> }; t: PTeam; raw?: AllData['raw']; players?: Record<string, import('../lib/sleeper').SPlayer> }) {
  const [lineup, setLineup] = useState(false);
  const name = teamPeopleLabel(t.people); const first = name.split(' ')[0];
  const m = t.byeWeek ? raw?.[x.ps.season]?.raw[t.byeWeek]?.find((y) => y.roster_id === t.rosterId) : undefined;
  return (
    <div className="sob-mb bye-team">
      <div className="sob-h"><h4>{name}</h4><span className="small">{x.seeds.get(t.key)?.label.replace(/^Division \d · /, '') ?? ''} · <b className={t.wonTitle ? 'up' : ''}>{t.wonTitle ? 'Champion' : t.reachedFinal ? (x.ps.done ? 'Runner-up' : 'Finalist') : t.wonFirst === false || x.ps.done ? 'Out' : 'Alive'}</b></span></div>
      <div className="bye-tbl"><span className="hd">Week</span><span className="hd">Round</span><span className="hd">Score</span>
        {t.bye && <><span>{t.byeWeek}</span><span>Bye</span><b>{t.byeScore == null ? '—' : `${whole(t.byeScore)}${t.byeFinal ? '' : ' so far'}*`}</b></>}
        {gamesOf(x, t).map((g) => { const me = g.a.key === t.key ? g.a : g.b, op = g.a.key === t.key ? g.b : g.a; const w = g.winner && g.winner !== 'tie' ? (g.winner === 'a' ? g.a : g.b).key === t.key : null; return (
          <span key={g.id} className="bye-g"><span>{g.weeks.join('–')}</span><span>{(g.label ?? '').replace(/ · Division \d/, '')} vs {shortTeam(op.people)}</span><b className={w == null ? '' : w ? 'up' : 'down'}><Link to={gameHref(g, raw?.[x.ps.season]?.raw)}>{vsScore(me.points, op.points)}–{vsScore(op.points, me.points)}</Link>{w == null ? '' : w ? ' W' : ' L'}</b></span>); })}
      </div>
      {t.bye && <p className="bye-foot">{t.byeScore == null ? 'Sleeper has no lineup for this team in its bye week.' : '*What the lineup actually scored in the week off. Not an official game.'}</p>}
      {t.whatIf && <div className="bye-wi"><h4>What if {first} had played?</h4><p className="small">Week {t.byeWeek}: next opponent {teamPeopleLabel(t.whatIf.opp)} scored {vsScore(t.whatIf.oppScore, t.byeScore!)}</p><p><b>{first} would have {t.whatIf.margin > 0 ? 'won' : t.whatIf.margin < 0 ? 'trailed' : 'tied'}{t.whatIf.margin ? ` by ${margin(Math.abs(t.whatIf.margin))}` : ''}.</b> Hypothetical: the bye-week lineup as set, against what that opponent really scored.</p></div>}
      {t.bye && m?.starters?.length ? <><button className="linkish" onClick={() => setLineup(!lineup)}>{lineup ? 'Hide' : 'View'} the bye-week lineup ›</button>
        {lineup && <ol className="nm-list">{(m.starters ?? []).filter((p) => p && p !== '0').map((p) => <li key={p}><span>{playerName(players, p)}</span><span /><b>{whole(m.players_points?.[p] ?? 0)}</b><span /></li>)}</ol>}</> : null}
      {!t.bye && t.regAvg != null && t.firstScore != null && <p className="small">First-round score {whole(t.firstScore)} against a regular-season average of {whole(t.regAvg)}.</p>}
    </div>
  );
}
const gamesOf = (x: { ps: PSeason }, t: PTeam) => x.ps.games.filter((g) => g.a.key === t.key || g.b.key === t.key);

function Finals({ list, raw }: { raw?: AllData['raw']; list: { ps: PSeason; sd: SeasonData; seeds: Map<string, { label: string }> }[] }) {
  const fin = list.filter((x) => x.ps.titleGame);
  const byeIn = fin.filter((x) => x.ps.teams.some((t) => t.bye && t.reachedFinal && x.ps.titleGame!.final));
  const byeWon = fin.filter((x) => x.ps.teams.some((t) => t.bye && t.wonTitle));
  if (!fin.length) return <div className="card empty">No title games in these seasons yet.</div>;
  return (
    <>
      <h2 className="ww-h">Title games</h2>
      {byeIn.length > 0 && <p className="sob-say">A bye team reached {byeIn.length} of {fin.filter((x) => x.ps.titleGame!.final).length} finished finals and won {byeWon.length}.</p>}
      <div className="sob-mgr">
        {fin.map((x) => { const g = x.ps.titleGame!; const tA = x.ps.teams.find((t) => t.key === g.a.key), tB = x.ps.teams.find((t) => t.key === g.b.key); return (
          <div key={x.ps.season} className="card bye-final">
            <div className="small">{x.ps.season} · Week {g.weeks.join('–')} · {g.label}</div>
            {[[g.a, tA, g.b], [g.b, tB, g.a]].map(([s, t, o]) => { const S = s as Game['a'], O = o as Game['a'], T = t as PTeam | undefined; const w = g.final && g.winner && g.winner !== 'tie' && (g.winner === 'a' ? g.a : g.b).key === S.key; return (
              <div key={S.key} className={`bye-fr ${w ? 'w' : ''}`}><b>{teamPeopleLabel(S.people)}</b><span className="small">{x.seeds.get(S.key)?.label ?? ''}{T?.bye ? ' · had a bye' : ' · played the first round'}</span><em>{g.final ? vsScore(S.points, O.points) : '—'}</em></div>); })}
            <Link className="small" to={gameHref(g, raw?.[x.ps.season]?.raw)}>Box score ›</Link>
          </div>); })}
      </div>
    </>
  );
}

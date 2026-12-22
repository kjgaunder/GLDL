import { dp, plural } from '../lib/format';
import { Fold } from '../components/kit';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { benchFor, gamesInRange, scoreRecords, type Range, type RecCategory, type RecRow } from '../lib/scoreRecords';
import { peopleSorted } from '../lib/history';
import { teamPeopleLabel } from '../lib/model';
import { DataStatus, matchupLink } from '../components/ui';
import { Skeleton, TeamBadge } from '../components/kit';
import { PEOPLE } from '../data/league';

const RANGES: [Range, string][] = [['all', 'All-time'], ['season', 'Entire season'], ['regular', 'Regular season'], ['playoffs', 'Playoffs and placement games'], ['first7', 'First 7 regular-season games'], ['last7', 'Last 7 regular-season games'], ['week', 'One week'], ['custom', 'Custom week range']];

export default function ScoreRecords() {
  const all = useAll();
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const range = (sp.get('range') ?? 'all') as Range;
  const seasons = all.data?.seasons.map((s) => s.season) ?? [];
  const season = sp.get('season') ?? seasons[0];
  const owner = sp.get('owner') ?? 'all';
  const week = Number(sp.get('week') ?? 1), from = Number(sp.get('from') ?? 1), to = Number(sp.get('to') ?? 7);
  const set = (k: string, v: string) => setSp((prev) => { const n = new URLSearchParams(prev); n.set(k, v); return n; }, { replace: true });
  const regOf = (s: string) => all.data?.raw[s]?.regularWeeks ?? 14;
  const cats = useMemo(() => {
    if (!all.data) return [] as RecCategory[];
    const list = gamesInRange(all.data.games, { range, season, week, from, to, owner }, regOf);
    const slotsOf = (s: string) => all.data!.seasons.find((x) => x.season === s)?.league.roster_positions.filter((p) => p !== 'BN') ?? [];
    return scoreRecords(list, { bench: (g, sd) => benchFor(all.data!.raw[g.season]?.raw[g.weeks[0]]?.find((m) => m.roster_id === sd.rosterId), slotsOf(g.season), players.data) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all.data, players.data, range, season, week, from, to, owner]);
  const maxWeek = season ? Math.max(...Object.keys(all.data?.raw[season]?.raw ?? { 1: 0 }).map(Number), 1) : 17;
  const n = all.data ? gamesInRange(all.data.games, { range, season, week, from, to, owner }, regOf).length : 0;
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Records</div><h1>Score records</h1></div><DataStatus states={[all]} /></div>
      <div className="intro-card card pad">
        <b>Every single-game score in GLDL history, ranked.</b>
        <ul>
          <li><b>{cats.length || 'All'} categories:</b> highest and lowest scores, biggest blowouts, closest games, highest losing scores, lowest winning scores and more, top 5 each.</li>
          <li><b>Filter it:</b> all-time, one season, one week, a range of weeks, regular season or playoffs, or just one manager.</li>
          <li><b>Tap any game</b> to open the full matchup.</li>
        </ul>
        <Fold>Rebuilt from every individual Sleeper matchup since 2022, compared to the hundredth of a point before anything is rounded. Two-week finals count as two separate weeks here. 2021 isn’t included because its scores weren’t recorded.</Fold>
      </div>
      <div className="chips" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <select aria-label="Time period" value={range} onChange={(e) => set('range', e.target.value)}>{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {range !== 'all' && <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value)}>{seasons.map((s) => <option key={s}>{s}</option>)}</select>}
        {range === 'week' && <select aria-label="Week" value={week} onChange={(e) => set('week', e.target.value)}>{Array.from({ length: maxWeek }, (_, i) => i + 1).map((w) => <option key={w} value={w}>Week {w}</option>)}</select>}
        {range === 'custom' && <><label className="muted" style={{ fontSize: 13 }}>Weeks <input type="number" min={1} max={maxWeek} value={from} onChange={(e) => set('from', e.target.value)} style={{ width: 60 }} aria-label="From week" /></label><label className="muted" style={{ fontSize: 13 }}>to <input type="number" min={1} max={maxWeek} value={to} onChange={(e) => set('to', e.target.value)} style={{ width: 60 }} aria-label="To week" /></label></>}
        <select aria-label="Owner" value={owner} onChange={(e) => set('owner', e.target.value)}><option value="all">Every owner</option>{peopleSorted().map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}</select>
      </div>
      <div className="status" style={{ margin: '8px 0' }}>{plural(n, 'game')}{owner !== 'all' ? ` involving ${PEOPLE.find((p) => p.id === owner)?.name}` : ''} · {range === 'last7' && season ? `regular season was ${regOf(season)} weeks` : ''}</div>
      {!all.data ? <Skeleton rows={8} /> : !n ? <div className="card empty">No finished games in that period.</div> : (
        <div className="grid g2e">{cats.map((c) => <Category key={c.key} c={c} />)}</div>
      )}
    </>
  );
}

function Category({ c }: { c: RecCategory }) {
  const [more, setMore] = useState(false);
  const rows = c.rows.slice(0, more ? 10 : 5);
  return (
    <section className="card pad">
      <div className="sechead" style={{ margin: '0 0 2px' }}><h3>{c.title}</h3></div>
      <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>{c.how}</div>
      {!c.rows.length ? <div className="empty">{c.key === 'bench' ? 'Needs Sleeper player points, which aren’t available for these games.' : 'Nothing qualifies.'}</div> : rows.map((r, i) => <Row key={`${r.game.id}-${r.first.rosterId}`} r={r} i={i} />)}
      {c.rows.length > 5 && <button className="chip" onClick={() => setMore(!more)} style={{ marginTop: 6 }}>{more ? 'Show fewer' : `View more (${Math.min(10, c.rows.length)})`}</button>}
    </section>
  );
}

function Row({ r, i }: { r: RecRow; i: number }) {
  const g = r.game;
  const to = g.type === 'regular' ? matchupLink(g.season, g.weeks[0], g.id.split('-').pop()!) : undefined;
  const body = (
    <>
      <span className="rk" style={{ width: 22 }}>{i + 1}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="rec-side"><TeamBadge people={r.first.people} size="sm" /><b>{teamPeopleLabel(r.first.people)}</b> <span className="muted">{r.firstRole}</span> <span className="mono">{r.first.points.toFixed(dp())}</span></span>
        <span className="rec-side"><TeamBadge people={r.second.people} size="sm" />{teamPeopleLabel(r.second.people)} <span className="muted">{r.secondRole}</span> <span className="mono">{r.second.points.toFixed(dp())}</span></span>
        <span className="muted" style={{ fontSize: 12 }}>{g.season} · Week {g.weeks[0]}{g.type !== 'regular' ? ` · ${g.label ?? 'Playoffs'}` : ''}{r.note ? ` · ${r.note}` : ''}</span>
      </span>
      <span className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.value}</span>
    </>
  );
  return to ? <Link to={to} className="rec-row">{body}</Link> : <div className="rec-row">{body}</div>;
}

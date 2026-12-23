// Heartbreak Index: the most painful losses in GLDL history, each with a 0–100 rating and the reasons for it,
// a franchise-by-franchise breakdown, and the all-time categories. Every event links to its matchup.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDamage } from './damageData';
import { useMyPerson } from '../lib/gameday';
import { playerName } from '../lib/allData';
import { personName, teamPeopleLabel, shortName, shortTeam } from '../lib/model';
import { HB_WEIGHTS, TAG_LABEL, type Event, type Tag } from '../lib/damage';
import { gameHref } from '../lib/gameLink';
import { usePageTab, PLink, PartLink, useScopedParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { whole, scoreLine } from '../lib/format';

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
const first = (p: string[]) => shortTeam(p);

export default function Heartbreak() {
  const D = useDamage();
  const [me] = useMyPerson();
  const S = useScopedParams(); const sp = S.P, set = S.set;
  const [, bar, panel, besides] = usePageTab([{ key: 'events', label: 'Rankings' }, { key: 'franchise', label: 'Franchises' }, { key: 'cats', label: 'Categories' }, { key: 'how', label: 'How it’s rated' }]);
  if (!D.events) return <><Head /><DataStatus states={[D.all, D.players]} /><Skeleton rows={4} h={60} /></>;
  const seasons = [...new Set(D.events.map((e) => e.season))].sort().reverse();
  // season and manager are shared with the rest of the page; a value this page can't show falls back
  const sw = sp.get('season'), ww = sp.get('who'), pw = sp.get('p');
  const season = sw && seasons.includes(sw) ? sw : 'all', type = sp.get('type') ?? 'all', who = ww && D.people.includes(ww) ? ww : '';
  const person = pw && D.people.includes(pw) ? pw : (me && D.people.includes(me) ? me : D.people[0]);
  const ev = D.events.filter((e) => (season === 'all' || e.season === season) && (type === 'all' || e.type === type || (type === 'post' && e.type !== 'regular')));
  return (
    <>
      <Head />
      <DataStatus states={[D.all, D.players]} />
      {bar}
      {besides('how') && <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value === 'all' ? null : e.target.value)}><option value="all">All seasons</option>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Games" value={type} onChange={(e) => set('type', e.target.value === 'all' ? null : e.target.value)}><option value="all">All games</option><option value="regular">Regular season</option><option value="playoff">Playoffs</option><option value="consolation">Consolation & Toilet Bowl</option></select>
      </div>}
      {panel('events', <><div className="pp-sel"><select aria-label="Manager" value={who} onChange={(e) => set('who', e.target.value || null)}><option value="">Every manager</option>{D.people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select></div>
        <Events ev={ev.filter((e) => !who || e.loser.people.includes(who))} players={D.players.data} raw={D.all.data?.raw} /></>)}
      {panel('franchise', <><div className="pp-sel"><select aria-label="Franchise" value={person} onChange={(e) => set('p', e.target.value)}>{D.people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select></div>
        <Franchise ev={ev} person={person} people={D.people} players={D.players.data} raw={D.all.data?.raw} /></>)}
      {panel('cats', <Cats ev={ev} people={D.people} players={D.players.data} raw={D.all.data?.raw} />)}
      {panel('how', <How />, true)}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall">League history</Link></div><h1>Heartbreak Index</h1></div><Link className="small" to="/explore/villains">Who caused it? GLDL Villains ›</Link></div>; }

export function EventCard({ e, players, raw, open, toggle, mode = 'heartbreak' }: { e: Event; players: Pl; raw?: Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }>; open: boolean; toggle: () => void; mode?: 'heartbreak' | 'villain' }) {
  const score = mode === 'heartbreak' ? e.heartbreak : e.villain;
  return (
    <div className={`card ${open ? 'open' : ''}`}>
      <button className="sob-mh hb-h" onClick={toggle} aria-expanded={open}><span><b>{mode === 'heartbreak' ? `${first(e.loser.people)} lost to ${first(e.winner.people)}` : `${first(e.winner.people)} beat ${first(e.loser.people)}`}</b><small>{e.season} · {e.label} · by {scoreLine(e.winner.points, e.loser.points).margin}</small></span><span /><em className="hb-score">{score}</em></button>
      {open && <div className="sob-mb">
        <div className="sc-tbl"><span className="hd">Team</span><span className="hd" /><span className="hd">Score</span>
          {[e.winner, e.loser].map((s, i) => <span key={i} className="sc-r"><b>{teamPeopleLabel(s.people)}</b><span /><b className={i === 0 ? 'win' : ''}>{i === 0 ? scoreLine(e.winner.points, e.loser.points).a : scoreLine(e.winner.points, e.loser.points).b}</b></span>)}
        </div>
        <h4>Why it rated {score}</h4>
        <ul className="hb-why">{(mode === 'heartbreak' ? e.reasons : e.reasons.filter((r) => e.villainTags.includes(r.tag))).map((r) => <li key={r.tag}><span>{r.label}</span><b>+{mode === 'heartbreak' ? r.pts : ''}</b></li>)}{!e.reasons.length && <li>An ordinary loss.</li>}</ul>
        {e.bench && <p className="small">The best legal lineup from {first(e.loser.people)}’s roster scored {whole(e.bench.opt)}, enough to win (hindsight).</p>}
        {e.former && <p className="small"><PLink pid={e.former.pid} players={players} />, once on {first(e.loser.people)}’s roster, scored {whole(e.former.pts)} for {first(e.winner.people)}.</p>}
        {e.topOpp && !e.former && <p className="small">Top scorer for {first(e.winner.people)}: <PLink pid={e.topOpp.pid} players={players} /> ({whole(e.topOpp.pts)}).</p>}
        {e.rankInWeek && e.teamsInWeek ? <p className="small">{first(e.loser.people)}’s {whole(e.loser.points)} was No. {e.rankInWeek} of {e.teamsInWeek} scores that week.</p> : null}
        <Link to={gameHref(e.game, raw?.[e.season]?.raw)}>Open the matchup ›</Link>
      </div>}
    </div>
  );
}

function Events({ ev, players, raw }: { ev: Event[]; players: Pl; raw?: Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }> }) {
  const [asc, setAsc] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [count, setCount] = useState(15);
  const list = [...ev].sort((a, b) => (asc ? -1 : 1) * (b.heartbreak - a.heartbreak) || a.margin - b.margin);
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">The most painful losses</h2><button className="chip" onClick={() => setAsc(!asc)}>{asc ? 'Least first ▲' : 'Worst first ▼'}</button></div>
      {!list.length ? <div className="card empty">No finished losses for these filters.</div> : <div className="sob-mgr">{list.slice(0, count).map((e, i) => <EventCard key={e.id} e={e} players={players} raw={raw} open={(open ?? (i === 0 ? e.id : '')) === e.id} toggle={() => setOpen(open === e.id ? '' : e.id)} />)}</div>}
      {list.length > count && <button className="linkish" onClick={() => setCount(count + 30)}>Show more ({list.length - count} left) ›</button>}
    </>
  );
}

function Franchise({ ev, person, people, players, raw }: { ev: Event[]; person: string; people: string[]; players: Pl; raw?: Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }> }) {
  const [open, setOpen] = useState<string | null>(null);
  const mine = ev.filter((e) => e.loser.people.includes(person));
  const games = ev.filter((e) => e.loser.people.includes(person) || e.winner.people.includes(person)).length;
  const career = mine.reduce((t, e) => t + e.heartbreak, 0);
  const bySeason = new Map<string, number>(); for (const e of mine) bySeason.set(e.season, (bySeason.get(e.season) ?? 0) + e.heartbreak);
  const worstSeason = [...bySeason].sort((a, b) => b[1] - a[1])[0];
  const tags = new Map<Tag, number>(); for (const e of mine) for (const r of e.reasons) tags.set(r.tag, (tags.get(r.tag) ?? 0) + 1);
  const common = [...tags].filter(([t]) => !t.startsWith('margin')).sort((a, b) => b[1] - a[1])[0];
  const villains = new Map<string, number>(); for (const e of mine) for (const p of e.winner.people) villains.set(p, (villains.get(p) ?? 0) + e.heartbreak);
  const pl = new Map<string, number>(); for (const e of mine) if (e.topOpp) pl.set(e.topOpp.pid, (pl.get(e.topOpp.pid) ?? 0) + e.heartbreak);
  const league = people.map((p) => { const m = ev.filter((e) => e.loser.people.includes(p)); const s = new Set(m.map((e) => e.season)).size; return { p, score: m.reduce((t, e) => t + e.heartbreak, 0), per: s ? m.reduce((t, e) => t + e.heartbreak, 0) / s : 0 }; }).filter((x) => x.score).sort((a, b) => b.per - a.per);
  const worst = [...mine].sort((a, b) => b.heartbreak - a.heartbreak)[0];
  return (
    <>
      <h2 className="ww-h">{personName(person)}’s heartbreak</h2>
      <div className="lk-cards"><div><b>{career}</b><span>career</span></div><div><b>{whole(career / Math.max(1, bySeason.size))}</b><span>per season</span></div><div><b>{whole(career / Math.max(1, games))}</b><span>per matchup</span></div></div>
      <div className="nm-kv">
        <span>Most devastating season</span><b>{worstSeason ? `${worstSeason[0]} (${worstSeason[1]})` : '—'}</b>
        <span>Most common source</span><b>{common ? `${TAG_LABEL[common[0]]} (${common[1]})` : '—'}</b>
        <span>Managers behind the most heartbreak</span><b>{[...villains].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, s]) => `${shortName(p)} ${s}`).join(', ') || '—'}</b>
        <span>Players behind the most heartbreak</span><b>{[...pl].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => playerName(players, p)).join(', ') || '—'}</b>
      </div>
      {worst && <><h3 className="ci-bh">Worst loss</h3><div className="sob-mgr"><EventCard e={worst} players={players} raw={raw} open={open !== 'x'} toggle={() => setOpen(open === 'x' ? null : 'x')} /></div></>}
      <h2 className="ww-h">League: heartbreak per season</h2>
      <div className="card nm-lgl">{league.map((x, i) => <PartLink key={x.p} u={{ p: x.p }} part="franchise" className={`nm-lg ${x.p === person ? 'me' : ''}`}><span><b>{i + 1}. {personName(x.p)}</b><small>{x.score} career</small></span><span /><em>{whole(x.per)}</em></PartLink>)}</div>
    </>
  );
}

function Cats({ ev, people, players, raw }: { ev: Event[]; people: string[]; players: Pl; raw?: Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }> }) {
  const [open, setOpen] = useState<string | null>(null);
  const top = (f: (e: Event) => number, keep: (e: Event) => boolean = () => true) => ev.filter(keep).sort((a, b) => f(b) - f(a))[0];
  const has = (t: Tag) => (e: Event) => e.reasons.some((r) => r.tag === t);
  const cursed = people.map((p) => { const m = ev.filter((e) => e.loser.people.includes(p)); const s = new Set(ev.filter((e) => e.loser.people.includes(p) || e.winner.people.includes(p)).map((e) => e.season)).size; return { p, v: s ? m.reduce((t, e) => t + e.heartbreak, 0) / s : 0 }; }).sort((a, b) => b.v - a.v)[0];
  const cats: [string, string, Event | undefined][] = [
    ['ever', 'Most heartbreaking loss ever', top((e) => e.heartbreak)],
    ['final', 'Worst championship heartbreak', top((e) => e.heartbreak, has('final'))],
    ['missed', 'Most painful missed playoffs', top((e) => e.heartbreak, (e) => has('spot')(e) || has('eliminated')(e))],
    ['needless', 'Most unnecessary loss', top((e) => (e.bench ? e.bench.opt - e.winner.points : -1), has('bench'))],
    ['brutal', 'Most brutal elimination', top((e) => e.heartbreak, (e) => has('semi')(e) || has('firstround')(e))],
    ['toilet', 'Most painful Toilet Bowl', top((e) => e.heartbreak, has('toilet'))],
  ];
  return (
    <>
      <h2 className="ww-h">Heartbreak categories</h2>
      {cursed && cursed.v > 0 && <div className="sob-say need"><b>Most cursed franchise:</b> {personName(cursed.p)}, {whole(cursed.v)} heartbreak a season.</div>}
      <div className="sob-mgr">{cats.map(([k, l, e]) => (
        <div key={k}>
          <h3 className="ci-bh">{l}</h3>
          {e ? <EventCard e={e} players={players} raw={raw} open={open === k} toggle={() => setOpen(open === k ? null : k)} /> : <div className="card empty">Nothing yet.</div>}
        </div>))}
        <div><h3 className="ci-bh">Most heartbreaking Monday night</h3><div className="card empty">Needs GLDL LIVE’s saved scores, which start with the 2026 season. It fills in as Monday games are recorded.</div></div>
      </div>
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>Heartbreak rating (0–100)</h3>
      <p>Every finished loss adds up the reasons below (capped at 100). Each event shows exactly which ones it got.</p>
      <ul>{(Object.keys(HB_WEIGHTS) as Tag[]).map((t) => <li key={t}><b>{TAG_LABEL[t]}</b> +{HB_WEIGHTS[t]}</li>)}</ul>
      <ul>
        <li><b>Championship loss</b> weighs the most: it’s the difference between $875 and $250. A <b>Toilet Bowl</b> loss carries the punishment.</li>
        <li><b>Eliminated</b> means the team could still make the playoffs before the game and couldn’t after (checked through every remaining result, so only when 16 or fewer games were left).</li>
        <li><b>Cost a playoff spot / bye</b>: with only this result reversed, the final standings would have put the loser in (or given a bye). If “cost a playoff spot” applies, “eliminated” isn’t added on top.</li>
        <li><b>Missed on a tiebreaker</b>: the loser finished with the same record as the last team in.</li>
        <li><b>The bench would have won</b>: the best legal lineup from the full roster beat the opponent. This is hindsight; a projection-based version comes with Boom or Bust.</li>
        <li><b>Beaten by a former player</b>: an opposing starter who used to be on the loser’s roster scored more than the margin.</li>
      </ul>
      <p className="small muted">Coming as data allows: losses flipped by a score correction (from GLDL LIVE), by the 50-yard bonus (Phase 2), and after a big projected advantage.</p>
    </div>
  );
}

// GLDL Villains: which managers did the most damage to everyone else. A villain score per win (biggest
// consequence counts in full, extras add a little), league rankings and titles, personal profiles, and a timeline.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDamage } from './damageData';
import { useMyPerson } from '../lib/gameday';
import { personName, shortName } from '../lib/model';
import { TAG_LABEL, V_MAIN, V_WEIGHTS, type Event, type Tag } from '../lib/damage';
import { EventCard } from './Heartbreak';
import { usePageTab, PartLink, useScopedParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
type Raw = Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }> | undefined;
const fn = (p: string) => shortName(p);
const TITLES: { title: string; desc: string; tags?: Tag[]; f?: (ev: Event[], p: string) => number }[] = [
  { title: 'The Dream Crusher', desc: 'Most opponents knocked out of playoff contention', tags: ['eliminated', 'spot'] },
  { title: 'The Playoff Executioner', desc: 'Most playoff eliminations', tags: ['semi', 'firstround'] },
  { title: 'The Championship Thief', desc: 'Most title games won', tags: ['final'] },
  { title: 'The Giant Killer', desc: 'Most wins over teams with a better record (2+ wins)', tags: ['giant'] },
  { title: 'The Streak Breaker', desc: 'Most winning streaks and unbeaten starts ended', tags: ['streak', 'unbeaten'] },
  { title: 'The Spoiler', desc: 'Most byes denied', tags: ['bye'] },
  { title: 'The Heartbreaker', desc: 'Most heartbreak inflicted (Heartbreak Index)', f: (ev, p) => ev.filter((e) => e.winner.people.includes(p)).reduce((t, e) => t + e.heartbreak, 0) },
  { title: 'The 5K Coach', desc: 'Most Toilet Bowl punishments handed out', tags: ['toilet'] },
];

export default function Villains() {
  const D = useDamage();
  const [me] = useMyPerson();
  const S = useScopedParams(); const sp = S.P, set = S.set;
  const [, bar, panel, besides] = usePageTab([{ key: 'rank', label: 'Rankings' }, { key: 'profile', label: 'My villains', title: 'Villain profile' }, { key: 'timeline', label: 'Timeline', title: 'Damage timeline' }, { key: 'how', label: 'How it’s scored' }]);
  if (!D.events) return <><Head /><DataStatus states={[D.all, D.players]} /><Skeleton rows={4} h={60} /></>;
  const seasons = [...new Set(D.events.map((e) => e.season))].sort().reverse();
  // season and manager are shared with the rest of the page (the manager follows the viewing bar, like Nemeses)
  const sw = sp.get('season'), ww = sp.get('who');
  const season = sw && seasons.includes(sw) ? sw : 'all';
  const ev = D.events.filter((e) => season === 'all' || e.season === season);
  const person = ww && D.people.includes(ww) ? ww : (me && D.people.includes(me) ? me : D.people[0]);
  return (
    <>
      <Head />
      <DataStatus states={[D.all, D.players]} />
      {bar}
      {besides('how') && <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value === 'all' ? null : e.target.value)}><option value="all">All seasons</option>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        {besides('rank') && <select aria-label="Manager" value={person} onChange={(e) => set('who', e.target.value)}>{D.people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select>}
      </div>}
      {panel('rank', <Rank ev={ev} all={D.events} people={D.people} seasons={seasons} />)}
      {panel('profile', <Profile ev={ev} person={person} people={D.people} players={D.players.data} raw={D.all.data?.raw} />)}
      {panel('timeline', <Timeline ev={ev.filter((e) => e.winner.people.includes(person) && e.villainTags.some((t) => V_MAIN.includes(t) || t === 'giant' || t === 'streak' || t === 'unbeaten'))} person={person} players={D.players.data} raw={D.all.data?.raw} />)}
      {panel('how', <How />, true)}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall">League history</Link></div><h1>GLDL Villains</h1></div><Link className="small" to="/explore/heartbreak">The other side: Heartbreak Index ›</Link></div>; }
const score = (ev: Event[], p: string) => ev.filter((e) => e.winner.people.includes(p)).reduce((t, e) => t + e.villain, 0);
const count = (ev: Event[], p: string, tags: Tag[]) => ev.filter((e) => e.winner.people.includes(p) && e.villainTags.some((t) => tags.includes(t))).length;

function Rank({ ev, all, people, seasons }: { ev: Event[]; all: Event[]; people: string[]; seasons: string[] }) {
  const rows = people.map((p) => ({ p, s: score(ev, p), elim: count(ev, p, ['eliminated', 'spot', 'semi', 'firstround', 'final']) })).filter((r) => r.s).sort((a, b) => b.s - a.s);
  const max = Math.max(1, ...rows.map((r) => r.s));
  const titles = TITLES.map((t) => { const vals = people.map((p) => ({ p, v: t.f ? t.f(ev, p) : count(ev, p, t.tags!) })).sort((a, b) => b.v - a.v); return { ...t, w: vals[0] && vals[0].v > 0 ? vals[0] : null, tie: vals[1] && vals[0] && vals[1].v === vals[0].v && vals[0].v > 0 }; });
  const vos = seasons.map((s) => { const e = all.filter((x) => x.season === s); const r = people.map((p) => ({ p, v: score(e, p) })).sort((a, b) => b.v - a.v)[0]; return { s, r }; });
  return (
    <>
      <h2 className="ww-h">Villain rankings</h2>
      {!rows.length ? <div className="card empty">No finished games yet.</div> : <div className="card bye-bars">{rows.map((r, i) => <PartLink key={r.p} u={{ who: r.p }} part="profile" className="bye-row vl-row"><span>{i + 1}. {personName(r.p)}</span><span className="bye-trk"><i style={{ width: `${(r.s / max) * 100}%` }} /></span><b>{r.s}</b><small>{r.elim} season{r.elim === 1 ? '' : 's'} ended for others</small></PartLink>)}</div>}
      <h2 className="ww-h">Titles</h2>
      <div className="vl-titles">{titles.map((t) => <div key={t.title} className="card"><b>{t.title}</b><span>{t.w ? `${personName(t.w.p)}${t.tie ? ' (tied)' : ''}` : 'Unclaimed'}</span><small>{t.desc}{t.w ? ` · ${t.w.v}` : ''}</small></div>)}</div>
      <h2 className="ww-h">Villain of the season</h2>
      <div className="card nm-lgl">{vos.map(({ s, r }) => <div key={s} className="nm-lg"><span><b>{s}</b></span><span>{r && r.v ? personName(r.p) : '—'}</span><em>{r?.v || ''}</em></div>)}</div>
    </>
  );
}

function Profile({ ev, person, people, players, raw }: { ev: Event[]; person: string; people: string[]; players: Pl; raw: Raw }) {
  const [open, setOpen] = useState<string | null>(null);
  const against = ev.filter((e) => e.loser.people.includes(person)), by = ev.filter((e) => e.winner.people.includes(person));
  const sum = (xs: Event[], who: (e: Event) => string[]) => { const m = new Map<string, number>(); for (const e of xs) for (const p of who(e)) if (p !== person) m.set(p, (m.get(p) ?? 0) + e.villain); return [...m].sort((a, b) => b[1] - a[1]); };
  const myVillain = sum(against, (e) => e.winner.people)[0], myVictim = sum(by, (e) => e.loser.people)[0];
  const worst = [...against].sort((a, b) => b.villain - a.villain)[0];
  const worstPO = [...against].filter((e) => e.type === 'playoff').sort((a, b) => b.villain - a.villain)[0];
  const h2h = (o: string) => { const g = ev.filter((e) => (e.winner.people.includes(person) && e.loser.people.includes(o)) || (e.loser.people.includes(person) && e.winner.people.includes(o))); return `${g.filter((e) => e.winner.people.includes(person)).length}–${g.filter((e) => e.loser.people.includes(person)).length}`; };
  return (
    <>
      <h2 className="ww-h">{personName(person)}</h2>
      <div className="lk-cards"><div><b>{score(ev, person)}</b><span>villain score</span></div><div><b>{count(ev, person, ['eliminated', 'spot', 'semi', 'firstround', 'final'])}</b><span>seasons ended</span></div><div><b>{by.reduce((t, e) => t + e.heartbreak, 0)}</b><span>heartbreak inflicted</span></div></div>
      <div className="nm-kv">
        <span>Biggest villain to {fn(person)}</span><b>{myVillain ? `${personName(myVillain[0])} (${myVillain[1]}) · ${h2h(myVillain[0])}` : '—'}</b>
        <span>Hurt the most by {fn(person)}</span><b>{myVictim ? `${personName(myVictim[0])} (${myVictim[1]}) · ${h2h(myVictim[0])}` : '—'}</b>
        <span>Seasons affected (by others)</span><b>{new Set(against.filter((e) => e.villainTags.some((t) => V_MAIN.includes(t))).map((e) => e.season)).size}</b>
      </div>
      {worst && <><h3 className="ci-bh">Most damaging matchup against {fn(person)}</h3><div className="sob-mgr"><EventCard e={worst} players={players} raw={raw} mode="villain" open={open === 'w'} toggle={() => setOpen(open === 'w' ? null : 'w')} /></div></>}
      {worstPO && worstPO !== worst && <><h3 className="ci-bh">Most damaging playoff loss</h3><div className="sob-mgr"><EventCard e={worstPO} players={players} raw={raw} mode="villain" open={open === 'p'} toggle={() => setOpen(open === 'p' ? null : 'p')} /></div></>}
      <h2 className="ww-h">Victim breakdown</h2>
      <div className="card sob-table" role="table">
        <div className="sob-row hd nm" role="row"><span>Opponent</span><span>H2H</span><span>Dealt</span><span>Taken</span></div>
        {people.filter((p) => p !== person).map((o) => ({ o, dealt: by.filter((e) => e.loser.people.includes(o)).reduce((t, e) => t + e.villain, 0), taken: against.filter((e) => e.winner.people.includes(o)).reduce((t, e) => t + e.villain, 0) })).filter((x) => x.dealt || x.taken).sort((a, b) => b.dealt - b.taken - (a.dealt - a.taken)).map((x) => (
          <PartLink key={x.o} u={{ who: x.o }} part="profile" role="row" className="sob-row nm"><span><b>{personName(x.o)}</b></span><span>{h2h(x.o)}</span><span className="up">{x.dealt}</span><span className="down">{x.taken}</span></PartLink>))}
      </div>
    </>
  );
}

function Timeline({ ev, person, players, raw }: { ev: Event[]; person: string; players: Pl; raw: Raw }) {
  const [open, setOpen] = useState<string | null>(null);
  const list = [...ev].sort((a, b) => b.season.localeCompare(a.season) || b.week - a.week);
  return (
    <>
      <h2 className="ww-h">{fn(person)}’s damage, newest first</h2>
      {!list.length ? <div className="card empty">No damaging wins for these filters.</div> : <div className="sob-mgr">{list.map((e) => <div key={e.id}><small className="vl-tags">{e.villainTags.map((t) => TAG_LABEL[t].replace('Lost by less than', 'Won by less than').replace('Lost', 'Gave them').replace('loss', 'win')).join(' · ')}</small><EventCard e={e} players={players} raw={raw} mode="villain" open={open === e.id} toggle={() => setOpen(open === e.id ? null : e.id)} /></div>)}</div>}
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>Villain score</h3>
      <p>Every win gets 1 point, plus the damage it did to the loser. These consequences overlap (a loss that cost a playoff spot usually also eliminated the team), so only the biggest one counts in full:</p>
      <ul>{V_MAIN.map((t) => <li key={t}><b>{TAG_LABEL[t]}</b> {V_WEIGHTS[t]}</li>)}</ul>
      <p>Then smaller extras are added on top: {(['unbeaten', 'streak', 'margin1', 'giant'] as Tag[]).map((t) => `${TAG_LABEL[t].toLowerCase()} +${V_WEIGHTS[t]}`).join(', ')}.</p>
      <p>The same game is the loser’s entry in the <Link to="/explore/heartbreak">Heartbreak Index</Link>, so “heartbreak inflicted” adds up the losers’ heartbreak ratings.</p>
      <p className="small muted">Elimination needs every remaining result to be checkable (16 or fewer games left). Comeback wins and wins against better projections need GLDL LIVE and projection history; they’ll be added as that data builds up. Division titles are first-round byes from 2026 on, so they count once, as “Cost a first-round bye.”</p>
    </div>
  );
}

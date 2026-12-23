// Ticking time bombs (Players · Player values): older players who are still producing, how long the fuse is and which team
// is holding each one, and everyone who already went off, with who was stuck and who got out in time. Numbers come from the
// data job (lib/bombs, lib/bombMath).
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAll, usePlayers } from '../pages/exploreData';
import { useMyPerson } from '../lib/gameday';
import { playerName } from '../lib/allData';
import { blast, fuse, fuseOf, handling, pc, useBombs, type BombFile, type Like, type Ticking, type WentOff } from '../lib/bombs';
import type { BPos } from '../lib/bombMath';
import { mKey, mPeople, mShort, monthOf } from '../lib/gmData';
import { isPick, pickName } from '../lib/moves';
import { dot, int, plural, whole } from '../lib/format';
import { planHref } from '../lib/tradeLinks';
import type { Team } from '../lib/model';
import { More, Skeleton, TeamBadge, TeamPick } from './kit';
import { usePageTab } from './nav';
import { LineChart } from './LineChart';
import { SureTag } from './Calls';

const POS_NAME: Record<BPos, string> = { RB: 'running backs', WR: 'receivers', TE: 'tight ends', QB: 'quarterbacks' };

/** A bomb with his age on it and a rope as long as the seasons he has left, with the chance he's gone by each one. */
export function Fuse({ t, season, head }: { t: Pick<Ticking, 'age' | 'gone'>; season: string; head?: boolean }) {
  const left = fuse(t.gone), y = (i: number) => String(Number(season) + 1 + i), at = Math.min(1, left / t.gone.length);
  return (
    <div className="fus" role="img" aria-label={`Age ${t.age}. ${t.gone.map((g, i) => `${pc(g)} gone by ${y(i)}`).join(', ')}.`}>
      <b className="fus-b">{t.age}</b>
      <div className="fus-r"><i style={{ width: `${at * 100}%` }} /><svg viewBox="0 0 24 24" style={{ left: `${at * 100}%` }} aria-hidden="true"><path d="M12 0l2.6 7 6.9-3.5L18 10l6 2-6 2 3.5 6.5-6.9-3.5L12 24l-2.6-7-6.9 3.5L6 14l-6-2 6-2-3.5-6.500 6.900 3.500z" /></svg></div>
      <ol>{t.gone.map((g, i) => <li key={i} className={g >= 0.5 ? 'hi' : ''}>{head && <span>{y(i)}</span>}{pc(g)}</li>)}</ol>
    </div>
  );
}

/** What happened to a player who looked like him. */
const fate = (l: Like, seen: number) => (l.off === l.s + 1 ? (l.next == null ? 'never played again' : `fell to ${whole(l.next)} the next season`) : l.off ? `${l.next != null ? `${whole(l.next)} the next season, ` : ''}gone in ${l.off}` : `still going in ${seen}`);
/** What to notice about him: only things that are true this season. */
function notes(t: Ticking, f: BombFile): string[] {
  const out: string[] = [], a = f.ages[t.pos].find((x) => x[0] === t.age), pct = t.worth[0] >= 200 ? t.worth[1] / t.worth[0] - 1 : 0;
  if (a) out.push(`${Math.round(a[1] * 100)}% of ${t.age}-year-old starting ${POS_NAME[t.pos]} were gone the next season.`);
  if (t.missed >= 4) out.push(`Has missed ${plural(t.missed, 'game')} this season.`);
  if (t.last && t.ppg && t.g >= 4 && Math.abs(t.ppg / t.last - 1) >= 0.15) out.push(`${t.ppg > t.last ? 'Up' : 'Down'} from ${whole(t.last)} points a game last season to ${whole(t.ppg)}.`);
  if (t.snaps[0] != null && t.snaps[1] != null && Math.abs(t.snaps[1] - t.snaps[0]) >= 8) out.push(`On the field for ${t.snaps[1]}% of his team’s plays, ${t.snaps[1] > t.snaps[0] ? 'up' : 'down'} from ${t.snaps[0]}% last season.`);
  if (Math.abs(pct) >= 0.25) out.push(`Trade value is ${pct > 0 ? 'up' : 'down'} ${Math.round(Math.abs(pct) * 100)}% in a year.`);
  return out;
}
function useNames() {
  const all = useAll(), players = usePlayers(), cur = all.data?.seasons[0], teams = useMemo(() => new Map((cur?.teams ?? []).map((t) => [t.rosterId, t])), [cur]);
  return { cur, teams, name: (p: string) => playerName(players.data, p) };
}

/** One ticking player: the fuse, and what's behind it when opened. */
function TickRow({ t, f, name, team, mine, bare }: { t: Ticking; f: BombFile; name: (p: string) => string; team?: Team; mine?: boolean; /** on a page about his team or him */ bare?: boolean | 'player' }) {
  const [open, setOpen] = useState(false), [, word] = fuseOf(t.gone);
  return (
    <li className={`tkb ${mine ? 'me' : ''}`}>
      <button type="button" className="tkb-h" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="tkb-n"><b>{bare === 'player' ? word : name(t.p)}</b><small>{t.pos}, {whole(t.usual)} a game{bare === 'player' ? '' : `. ${word}`}</small></span>
        {team && !bare && <span className="tkb-t"><TeamBadge people={team.people} size="sm" />{mShort(mKey(team.people))}</span>}
      </button>
      <Fuse t={t} season={f.season} />
      {open && <div className="tkb-b">
        <ul className="gm-pts">{notes(t, f).map((x) => <li key={x}>{x}</li>)}</ul>
        <h4>Most like him, and what happened</h4>
        <ul className="tkb-l">{t.like.map((l) => <li key={l.n}><b>{l.n}</b><span>{l.s}, age {l.age}, {whole(l.u)} a game</span><em className={l.off === l.s + 1 ? 'bad' : ''}>{fate(l, f.seen)}</em></li>)}</ul>
        <p className="tkb-a"><Link to={`/explore/player/${t.p}?tab=dynasty`}>His dynasty page ›</Link>{mine && <Link to={planHref({ shop: `player:${t.p}`, team: t.rid })}>See what he’d bring ›</Link>}</p>
      </div>}
    </li>
  );
}

const SORTS = { lose: ['Most to lose', (a: Ticking, b: Ticking) => blast(b) - blast(a)], fuse: ['Shortest fuse', (a: Ticking, b: Ticking) => fuse(a.gone) - fuse(b.gone)], age: ['Oldest', (a: Ticking, b: Ticking) => b.age - a.age || fuse(a.gone) - fuse(b.gone)] } as const;
function Ticker({ f }: { f: BombFile }) {
  const { cur, teams, name } = useNames(), [me] = useMyPerson(), [sort, setSort] = useState<keyof typeof SORTS>('lose'), [rid, setRid] = useState<number | null>(null);
  const mine = cur?.teams.find((t) => me && t.people.includes(me)), list = f.now.filter((t) => rid == null || t.rid === rid).sort(SORTS[sort][1]), y = Number(f.season), my = mine ? f.now.filter((t) => t.rid === mine.rosterId).sort((a, b) => fuse(a.gone) - fuse(b.gone)) : [];
  return (
    <>
      <p className="tkb-lead">{mine ? (my.length ? <>{plural(my.length, 'of your players is', 'of your players are')} ticking: {my.map((t, i) => <span key={t.p}>{i ? (i === my.length - 1 ? ' and ' : ', ') : ''}<b>{name(t.p)}</b></span>)}.</> : 'Nobody on your roster is ticking.') : <>{plural(f.now.length, 'older player')} on GLDL rosters are still worth starting. Each one has a fuse.</>}</p>
      <TeamPick teams={cur?.teams ?? []} on={(t) => t.rosterId === rid} pick={(t) => setRid(t.rosterId === rid ? null : t.rosterId)} label="Show one team’s" />
      <div className="tkb-s"><span>The rope is how long he should last. Under it: the chance he’s gone for good by {y + 1}, {y + 2}, {y + 3} and {y + 4}.</span><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
      {list.length ? <><div className="tkb-y" aria-hidden="true"><i />{[1, 2, 3, 4].map((i) => <span key={i}>{y + i}</span>)}</div><More key={`${rid}${sort}`} first={8} step={12} className="tkb-list">{list.map((t) => <TickRow key={t.p} t={t} f={f} name={name} team={teams.get(t.rid)} mine={!!mine && t.rid === mine.rosterId} />)}</More></> : <div className="card empty">Nobody old enough to be ticking on this roster.</div>}
      <h3 className="gm-h">When starters fall off</h3>
      <AgeChart f={f} />
      <How f={f} />
    </>
  );
}
function AgeChart({ f, pos }: { f: BombFile; pos?: BPos }) {
  const P = (['RB', 'WR', 'TE', 'QB'] as BPos[]), all = P.flatMap((p) => f.ages[p].map((x) => x[0])), lo = Math.min(...all), hi = Math.max(...all), labels = Array.from({ length: hi - lo + 1 }, (_, i) => String(lo + i));
  return <LineChart label="Share of starters gone for good the next season, by age" labels={labels} fmt={(v) => `${Math.round(v * 100)}%`} min={0} height={220} focus={pos ?? null}
    series={P.map((p) => ({ id: p, name: { RB: 'Running backs', WR: 'Receivers', TE: 'Tight ends', QB: 'Quarterbacks' }[p], short: p, values: labels.map((a) => f.ages[p].find((x) => x[0] === Number(a))?.[1] ?? null) }))} tip={(i) => `Age ${labels[i]}`} />;
}
function How({ f }: { f: BombFile }) {
  const n = Object.values(f.odds).reduce((s, x) => s + x.n, 0), fell = Object.values(f.odds).reduce((s, x) => s + x.fell, 0), back = Object.values(f.odds).reduce((s, x) => s + x.back, 0), y = Number(f.season);
  return (
    <details className="emb-how"><summary>How the fuse is measured</summary>
      <p><SureTag s="est" /> It comes from what happened to {int(n)} older starters since {f.from}: running backs 27 and up, receivers 29, tight ends 30, quarterbacks 34. Four things set the fuse: his age, how good he has been, this season against his usual, and games missed. We tested career workload too. Once you know his age, it adds nothing.</p>
      <p>“Gone” means he never gets back over 65% of the points a game he’d been giving over his last two seasons, that season or the next. One bad or hurt year he comes back from doesn’t count. Of {fell} older players who fell that far in a season, {back} ever got back to 80%.</p>
      <table className="tbl"><caption className="sr-only">How the forecast did on seasons it hadn’t seen</caption><thead><tr><th>Chance it gave</th><th className="num">Players</th><th className="num">Gone</th></tr></thead><tbody>{f.test.map(([a, b, k, , was]) => <tr key={a}><td>{Math.round(a * 100)}–{Math.round(b * 100)}%</td><td className="num">{k}</td><td className="num"><b>{Math.round(was * 100)}%</b></td></tr>)}</tbody></table>
      <p className="small muted">Tested one season ahead, on seasons it hadn’t seen. Points are GLDL’s from 2022 on and PPR before that, from nflverse. The fuses are read from {y}{f.week < 17 ? `, through Week ${f.week}` : ''}, and only cover players on GLDL rosters.</p>
    </details>
  );
}

// ---------- went off ----------
/** What each side of a player's fall says. */
function OffRow({ x, name, showSeason }: { x: WentOff; name: (p: string) => string; showSeason?: boolean }) {
  const [open, setOpen] = useState(false), sold = x.out.filter((o) => o.id && o.m !== x.held), now = x.ppg ?? 0, /** that season, or his best since when he hardly played in it */ after = x.g >= 6 ? now : x.since ?? 0, asset = (a: string) => (isPick(a as never) ? pickName(a) : name(a.slice(7)));
  return (
    <li className="ofb">
      <button type="button" className="ofb-h" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="ofb-n"><b>{showSeason ? 'Points a game' : name(x.p)}</b></span>
        <span className="ofb-p"><s>{whole(x.usual)}</s><b>{after ? whole(after) : 'out'}</b></span>
      </button>
      <p className="ofb-w">{x.pos}, {x.age}{showSeason ? `, in ${x.s}` : ''}. {x.held ? <>On<TeamBadge people={mPeople(x.held)} size="sm" /><b>{mShort(x.held)}</b></> : 'Nobody had him'}{sold.map((o) => <span key={o.ts} className="ok">, {mShort(o.m)} got out {monthOf(o.ts)}</span>)}</p>
      {open && <div className="ofb-b"><ul className="gm-pts">
        <li>He’d been giving {whole(x.usual)} points a game. In {x.s} he {x.g ? `gave ${whole(now)} in ${plural(x.g, 'game')}` : 'didn’t play'}{x.since != null ? (x.since ? `, and his best since is ${whole(x.since)}` : ', and he hasn’t played regularly since') : ''}.</li>
        {x.hurt && <li>He was out hurt that season: {x.hurt}.</li>}
        {x.worth[0] >= 100 && <li>Trade value at kickoff: {int(x.worth[0])}. {x.open && x.s === String(new Date().getFullYear()) ? 'Now' : 'A year later'}: {int(x.worth[1])}.</li>}
        {x.out.map((o) => <li key={o.ts}>{o.id ? <><Link to={`/explore/trade/${o.id}`}>{mShort(o.m)} traded him to {mShort(o.to)}</Link> in {monthOf(o.ts)}, when he was worth {int(o.v)}, for {o.got.length ? o.got.map(asset).join(', ') : 'nothing listed'}{o.gv ? ` (${int(o.gv)} that day)` : ''}.</> : <>{dot(`${mShort(o.m)} let him go in ${monthOf(o.ts)}, when he was worth ${int(o.v)}`)}</>}</li>)}
      </ul><p className="tkb-a"><Link to={`/explore/player/${x.p}`}>His page ›</Link></p></div>}
    </li>
  );
}
function Blasts({ f }: { f: BombFile }) {
  const { cur, name } = useNames(), [me] = useMyPerson(), [who, setWho] = useState('all'), H = handling(f.off), now = new Set((cur?.teams ?? []).map((t) => mKey(t.people))), lost = (l: WentOff[]) => l.reduce((s, x) => s + Math.max(0, x.worth[0] - x.worth[1]), 0);
  const list = f.off.filter((x) => who === 'all' || x.held === who || x.out.some((o) => o.id && o.m === who)), years = [...new Set(list.map((x) => x.s))], caught = f.off.filter((x) => x.held), best = [...H].sort((a, b) => b.out.reduce((s, o) => s + o.o.v, 0) - a.out.reduce((s, o) => s + o.o.v, 0))[0], worst = [...H].sort((a, b) => lost(b.held) - lost(a.held))[0], fell = Object.values(f.odds).reduce((s, x) => s + x.fell, 0), back = Object.values(f.odds).reduce((s, x) => s + x.back, 0), big = best ? [...best.out].sort((a, b) => b.o.v - a.o.v) : [];
  const rows = [...H].sort((a, b) => lost(b.held) - lost(a.held));
  return (
    <>
      <p className="tkb-lead"><b>{plural(caught.length, 'older starter')}</b> have gone off on GLDL rosters since 2022. Across the NFL, {back} of {fell} who fell this hard ever got back.</p>
      <ul className="gm-pts">
        {worst && <li><b>Burned the most:</b> {mShort(worst.m)}, {int(lost(worst.held))} of trade value gone, led by {[...worst.held].sort((a, b) => b.worth[0] - b.worth[1] - (a.worth[0] - a.worth[1])).slice(0, 2).map((x) => name(x.p)).join(' and ')}.</li>}
        {best && !!big.length && <li><b>Best at getting out:</b> {mShort(best.m)}, who traded away {big.slice(0, 3).map((x) => name(x.x.p)).join(', ').replace(/, ([^,]*)$/, ' and $1')} before they went off.</li>}
      </ul>
      <div className="tkb-s"><span>Points a game before, and after. Tap a name for the story.</span><select aria-label="Manager" value={who} onChange={(e) => setWho(e.target.value)}><option value="all">Everyone</option>{[...H].sort((a, b) => Number(now.has(b.m)) - Number(now.has(a.m)) || mShort(a.m).localeCompare(mShort(b.m))).map((h) => <option key={h.m} value={h.m}>{mShort(h.m)}</option>)}</select></div>
      {years.map((y) => { const l = list.filter((x) => x.s === y); return <section key={y} className="ofb-y"><h3 className="gm-h">{y}{y === f.season && f.week < 17 ? ', so far' : ''}</h3><More key={who} first={5} step={20} className="tkb-list">{l.map((x) => <OffRow key={x.p} x={x} name={name} />)}</More></section>; })}
      {!!f.alarms.length && who === 'all' && <><h3 className="gm-h">False alarms</h3><p className="small muted">Older players who looked finished, then got back to at least 80% of what they’d been.</p><ul className="gm-pts">{f.alarms.filter((x) => x.held).map((x) => <li key={x.p + x.s}><Link to={`/explore/player/${x.p}`}><b>{name(x.p)}</b></Link>, {x.s}: {whole(x.usual)} a game before, {x.g ? `${whole(x.ppg ?? 0)} in ${plural(x.g, 'game')}` : 'no games'} that season, back in {x.back}. {mShort(x.held)} had him.</li>)}</ul></>}
      <h3 className="gm-h">Who gets caught</h3>
      <div className="tbl-wrap card"><table className="tbl"><thead><tr><th>Manager</th><th className="num">Held</th><th className="num">Got out</th><th className="num">Value lost</th></tr></thead><tbody>{rows.map((h) => <tr key={h.m} className={me && mPeople(h.m).includes(me) ? 'me' : ''}><td>{mShort(h.m)}</td><td className="num">{h.held.length}</td><td className="num">{h.out.length}</td><td className="num">{int(lost(h.held))}</td></tr>)}</tbody></table></div>
      <p className="small muted">Held: he had the player for most of the season it happened. Got out: he traded the player away in the year before. Value lost: market value at kickoff, less a year later.</p>
      <How f={f} />
    </>
  );
}

export default function TimeBombs() {
  const q = useBombs(), f = q.data, [tab, bar] = usePageTab([{ key: 'now', label: 'Ticking now' }, { key: 'off', label: 'Went off' }]);
  if (!f) return q.loading ? <Skeleton rows={6} h={70} /> : <div className="card empty">The saved time bombs didn’t load. Check your connection and try again.</div>;
  return <>{bar}{tab === 'now' ? <Ticker f={f} /> : <Blasts f={f} />}</>;
}

/** On a team's Dynasty tab: his ticking players. */
export function TeamBombs({ rosterId, people }: { rosterId: number; people: string[] }) {
  const f = useBombs().data, { name } = useNames(), [me] = useMyPerson(), mine = !!me && people.includes(me), l = (f?.now ?? []).filter((t) => t.rid === rosterId).sort((a, b) => blast(b) - blast(a)); if (!f || !l.length) return null;
  const y = Number(f.season);
  return (
    <section><div className="sechead"><h2>Time bombs</h2><Link className="small" to="/players/values?tab=bombs">Every team’s ›</Link></div>
      <p className="small muted" style={{ marginTop: 0 }}>Older starters, and the chance each one is gone for good by {y + 1}, {y + 2}, {y + 3} and {y + 4}.</p>
      <More first={4} step={10} className="tkb-list">{l.map((t) => <TickRow key={t.p} t={t} f={f} name={name} mine={mine} bare />)}</More></section>
  );
}
/** On a player's page: his fuse, or the season he went off. */
export function PlayerBomb({ pid }: { pid: string }): ReactNode {
  const f = useBombs().data, { cur, name } = useNames(), [me] = useMyPerson(), t = f?.now.find((x) => x.p === pid), x = f?.off.find((y) => y.p === pid); if (!f || (!t && !x)) return null;
  const team = t ? cur?.teams.find((y) => y.rosterId === t.rid) : undefined, y = Number(f.season);
  return (
    <section className="pbm"><div className="mrs-t"><h3 className="gm-h">{t ? 'Ticking time bomb' : `Went off in ${x!.s}`}</h3><Link className="small" to={`/players/values?tab=bombs${t ? '' : '&bomb-tab=off'}`}>All of them ›</Link></div>
      {t ? <><p className="small muted" style={{ marginTop: 0 }}>The chance he’s gone for good by {y + 1}, {y + 2}, {y + 3} and {y + 4}, from what happened to older starters like him.</p><ul className="tkb-list"><TickRow t={t} f={f} name={name} team={team} mine={!!me && !!team?.people.includes(me)} bare="player" /></ul></> : <ul className="tkb-list"><OffRow x={x!} name={name} showSeason /></ul>}
    </section>
  );
}

import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { type AllData } from '../lib/allData';
import { allTime, headToHead, pct, recordBook, peopleSorted } from '../lib/history';
import { useAll, useRows } from './exploreData';
import { AwardsPanel } from './Insights';
import { HISTORY, type HistSeason } from '../data/history';
import { OFFICIAL_FLAGS, personById, type PersonId } from '../data/league';
import { personName, teamPeopleLabel, type Game } from '../lib/model';
import { DataStatus, MatchCard, People, Person, Trophy, realError, h2hLink } from '../components/ui';

const fmtRec = (w: number, l: number, t = 0) => `${w}–${l}${t ? `–${t}` : ''}`;
const coverageNote = (all?: AllData, err?: Error) => err && !all ? <div className="notice" style={{ margin: '10px 0' }}>Sleeper game logs are unavailable, so head-to-head and records are limited to the documented season summaries. <Link to="/status">Connection check</Link></div> : null;

export function ExploreHub() {
  const all = useAll();
  const rows = useRows(all.data);
  const lines = allTime(rows, all.data?.games ?? []);
  const titles = HISTORY.flatMap((h) => h.champions.map((c) => ({ season: h.season, ...c })));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Since 2021</div><h1>Explore</h1></div><DataStatus states={[all]} /></div>
      {coverageNote(all.data, realError(all))}
      <div className="grid g2">
        <div>
          <div className="sechead"><h2>Seasons</h2><span className="eyebrow">2021–{HISTORY[0].season}</span></div>
          <div className="chips">{HISTORY.map((h) => <Link key={h.season} className="chip" to={`/explore/season/${h.season}`}>{h.season}{h.coverage === 'partial' ? ' · partial' : ''}</Link>)}</div>
          <div className="sechead"><h2>Go deeper</h2></div>
          <div className="list-links">
            <Link className="card" to="/explore/alltime">All-time standings <span>Regular season by manager ›</span></Link>
            <Link className="card" to="/explore/h2h">Head-to-head <span>Any two managers, every game ›</span></Link>
            <Link className="card" to="/explore/records">Record book <span>Highs, lows, blowouts, streaks ›</span></Link>
            <Link className="card" to="/explore/managers">Managers <span>Profiles and team names ›</span></Link>
          </div>
          <div className="sechead"><h2>Moves</h2></div>
          <div className="list-links">
            <Link className="card" to="/explore/moves">Transactions <span>Search every trade, claim and drop ›</span></Link>
            <Link className="card" to="/explore/trades">Trades & trade trees <span>Follow every asset ›</span></Link>
            <Link className="card" to="/explore/drafts">Draft classes <span>Picks, owners, production ›</span></Link>
          </div>
          <div className="sechead"><h2>Insights</h2></div>
          <div className="list-links">
            <Link className="card" to="/explore/power">Power rankings <span>All-play, luck, schedule, missed points ›</span></Link>
            <Link className="card" to="/explore/odds">Playoff odds & scenarios <span>Pick winners, see seeds ›</span></Link>
            <Link className="card" to="/explore/whatif">What If <span>Same scores, different schedule ›</span></Link>
            <Link className="card" to="/explore/recap">Weekly recap <span>From verified scores ›</span></Link>
          </div>
        </div>
        <aside>
          <div className="sechead"><h2>Trophy room</h2></div>
          <div className="card pad">
            {titles.map((t, i) => (
              <div className="ev" key={i}>
                <div><div className="what"><People ids={t.people} /></div><div className="when">{t.label ?? 'Champion'}{t.points != null ? ` · ${t.points.toFixed(2)}` : ''}</div></div>
                <Link className="mono" to={`/explore/season/${t.season}`}>{t.season}</Link>
              </div>
            ))}
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 0 }}>2022 has two recognized champions. Both are kept.</p>
          </div>
          <div className="sechead"><h3>Most titles</h3></div>
          <div className="card pad">{lines.filter((l) => l.titles.length).map((l) => <div className="ev" key={l.person}><div className="what"><Person id={l.person} /></div><div className="mono">{l.titles.join(', ')}</div></div>)}</div>
        </aside>
      </div>
    </>
  );
}

export function SeasonPage() {
  const { season = '' } = useParams();
  const all = useAll();
  const rows = useRows(all.data);
  const h = rows.find((x) => x.season === season);
  if (!h) return <div className="empty">No season {season}.</div>;
  const games = (all.data?.games ?? []).filter((g) => g.season === season);
  const post = games.filter((g) => g.type !== 'regular');
  const weeks = [...new Set(games.filter((g) => g.type === 'regular').map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const sd = all.data?.seasons.find((s) => s.season === season);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/explore">Explore</Link> / Season</div><h1>League history</h1></div><span className="yr">{season}</span></div>
      <SeasonSummary h={h} />
      <div className="sechead"><h2>Regular season</h2><span className="eyebrow">{h.teams} teams</span></div>
      <div className="tbl-wrap card">
        <table className="tbl">
          <thead><tr><th>{h.standings[0]?.division ? 'Seed' : 'Rank'}</th><th>Manager</th><th>Team</th><th className="num">Record</th><th className="num">Points for</th></tr></thead>
          <tbody>{h.standings.map((r, i) => {
            const team = r.team ?? sd?.teams.find((t) => t.people.join() === r.people.join())?.teamName;
            return <tr key={i}><td className="rk">{r.rank ?? '?'}{r.division ? <span className="sub">Div {r.division}</span> : null}</td><td className="mgr"><People ids={r.people} /></td><td>{team ?? <span className="muted">—</span>}</td><td className="num">{r.wins != null ? fmtRec(r.wins, r.losses ?? 0) : 'Unknown'}</td><td className="num">{r.pf != null ? r.pf.toFixed(2) : 'Unknown'}</td></tr>;
          })}</tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 12.5 }}>Source: {h.source}. {h.notes?.join(' ')}</p>
      {post.length > 0 && (<><div className="sechead"><h2>Postseason</h2></div><div className="mlist">{post.map((g) => <GameCard key={g.id} g={g} />)}</div></>)}
      {weeks.length > 0 ? (
        <>
          <div className="sechead"><h2>Weekly results</h2><span className="eyebrow">From Sleeper</span></div>
          {weeks.map((w) => (
            <details key={w} className="rule"><summary><span className="id">W{w}</span><span className="ti">Week {w}</span></summary>
              <div className="body mlist">{games.filter((g) => g.type === 'regular' && g.weeks[0] === w).map((g) => <GameCard key={g.id} g={g} />)}</div>
            </details>
          ))}
        </>
      ) : season === '2021' ? <div className="notice" style={{ marginTop: 14 }}>2021 was played outside Sleeper. Weekly results are unknown and are left blank rather than estimated.</div> : !all.data && <div className="empty">Weekly results load from Sleeper.</div>}
    </>
  );
}

function SeasonSummary({ h }: { h: HistSeason }) {
  return (
    <div className="grid g2e">
      {h.champions.length ? (
        <div className="champ-hero" style={{ alignItems: 'start' }}>
          <Trophy />
          <div>
            {h.champions.map((c, i) => <div key={i} style={{ marginBottom: 6 }}><div className="eyebrow">{c.label ?? 'Champion'} · Weeks {h.championshipWeeks}</div><h2><People ids={c.people} plain /></h2><div className="mono">{c.points != null ? c.points.toFixed(2) : 'Score unknown'}</div></div>)}
            {h.runnerUp && <div style={{ opacity: 0.8 }}><div className="eyebrow" style={{ color: 'var(--s2)' }}>Runner-up</div><b><People ids={h.runnerUp.people} plain /></b> <span className="mono">{h.runnerUp.points != null ? h.runnerUp.points.toFixed(2) : 'Unknown'}</span></div>}
            {h.season === '2022' && <div style={{ fontSize: 12.5, marginTop: 6, opacity: 0.85 }}>{OFFICIAL_FLAGS.find((f) => f.id === 'co-champs-2022')?.text}</div>}
          </div>
        </div>
      ) : <div className="notice info">Champion not yet decided. Brackets are on the <Link to="/">home page</Link> while the postseason runs.</div>}
      <div className="card pad" style={{ borderLeft: '4px solid var(--s5)', background: 'var(--warn-bg)' }}>
        <div className="eyebrow" style={{ color: 'var(--s5)' }}>{h.bottom?.label ?? 'Toilet Bowl loser'}</div>
        <h3>{h.bottom ? <People ids={h.bottom.people} /> : 'To be determined'}</h3>
        <div className="eyebrow" style={{ color: 'var(--s5)', marginTop: 10 }}>Punishment</div>
        <h3>{h.punishment ?? 'None'}</h3>
      </div>
    </div>
  );
}

function GameCard({ g }: { g: Game }) {
  return <MatchCard head={`${g.type === 'regular' ? `Week ${g.weeks[0]}` : `${g.label} · Wk ${g.weeks.join('–')}`}${g.weeks.length > 1 ? ' (two-week total)' : ''}`} status={g.final ? 'final' : 'live'} a={g.a} b={g.b} winner={g.winner} to={h2hLink(g.a.people, g.b.people)} />;
}

export function AllTime() {
  const all = useAll();
  const rows = useRows(all.data);
  const lines = allTime(rows, all.data?.games ?? []).sort((a, b) => pct(b) - pct(a));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/explore">Explore</Link> / All-time</div><h1>All-time standings</h1></div><DataStatus states={[all]} /></div>
      <div className="tbl-wrap card">
        <table className="tbl">
          <thead><tr><th>#</th><th>Manager</th><th className="num">Seasons</th><th className="num">Reg. season</th><th className="num">Win %</th><th className="num">Points for</th><th className="num">Playoffs</th><th className="num">Titles</th></tr></thead>
          <tbody>{lines.map((l, i) => {
            const p = personById(l.person);
            return <tr key={l.person}><td className="rk">{i + 1}</td><td className={`mgr ${p?.former ? 'former' : ''}`}><Person id={l.person} />{l.jointSeasons.length > 0 && <span className="sub">Joint team: {l.jointSeasons.join(', ')}</span>}</td>
              <td className="num">{l.seasons.length}</td><td className="num">{fmtRec(l.wins, l.losses, l.ties)}</td><td className="num">{pct(l).toFixed(3).replace(/^0/, '')}</td>
              <td className="num">{l.pf.toFixed(2)}</td><td className="num">{l.playoffW + l.playoffL ? fmtRec(l.playoffW, l.playoffL) : '—'}</td><td className="num">{l.titles.length || '—'}</td></tr>;
          })}</tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 12.5 }}>Records follow the manager, never the roster slot. 2021 records are unknown and excluded from totals but counted in seasons played. Joint-team results are credited to each co-manager and labeled; league totals count each game once. Playoff records use championship-bracket games from Sleeper (2022 onward){all.data ? '' : ' and appear once game logs load'}.</p>
    </>
  );
}

export function Managers() {
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/explore">Explore</Link> / Managers</div><h1>Managers</h1></div></div>
      <div className="list-links">
        {peopleSorted().map((p) => <Link key={p.id} className="card" to={`/explore/manager/${p.id}`}><span className={p.former ? 'former' : ''} style={{ color: p.former ? undefined : 'var(--ink)', fontWeight: p.former ? 400 : 700 }}>{p.name}{p.former && <span className="tag">former member</span>}</span><span>Profile ›</span></Link>)}
      </div>
    </>
  );
}

export function ManagerPage() {
  const { id = '' } = useParams();
  const all = useAll();
  const rows = useRows(all.data);
  const p = personById(id);
  const line = allTime(rows, all.data?.games ?? []).find((l) => l.person === id);
  if (!p) return <div className="empty">Unknown manager.</div>;
  const others = peopleSorted().filter((o) => o.id !== id);
  const games = all.data?.games ?? [];
  const teamNames = (all.data?.seasons ?? []).flatMap((s) => s.teams.filter((t) => t.people.includes(id)).map((t) => ({ season: s.season, name: t.teamName, user: t.usernames.join(' · '), joint: t.joint })));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/managers">Managers</Link></div><h1 className={p.former ? 'former' : ''}>{p.name}</h1>{p.former && <span className="tag">former member</span>}{p.note && <div className="muted" style={{ fontSize: 13 }}>{p.note}</div>}</div><DataStatus states={[all]} /></div>
      {line && (
        <div className="stat">
          <div><b>{line.seasons.length}</b><span>Seasons</span></div>
          <div><b>{fmtRec(line.wins, line.losses)}</b><span>Regular season</span></div>
          <div><b>{line.playoffW + line.playoffL ? fmtRec(line.playoffW, line.playoffL) : '—'}</b><span>Playoffs</span></div>
          <div><b>{line.titles.length}</b><span>Titles {line.titles.join(', ')}</span></div>
          <div><b>{line.runnerUps.length}</b><span>Runner-up</span></div>
          <div><b>{line.bottoms.length}</b><span>Last / Toilet Bowl</span></div>
        </div>
      )}
      <div className="grid g2e">
        <section>
          <div className="sechead"><h2>Season by season</h2></div>
          <div className="tbl-wrap card"><table className="tbl">
            <thead><tr><th>Season</th><th>Team</th><th className="num">Record</th><th className="num">PF</th><th className="num">Rank</th></tr></thead>
            <tbody>{rows.flatMap((h) => h.standings.filter((r) => r.people.includes(id)).map((r) => {
              const tn = r.team ?? teamNames.find((t) => t.season === h.season)?.name;
              return <tr key={h.season}><td className="mono"><Link to={`/explore/season/${h.season}`}>{h.season}</Link></td><td>{tn ?? '—'}{r.people.length > 1 && <span className="tag joint">joint</span>}{teamNames.find((t) => t.season === h.season)?.user && <span className="sub">@{teamNames.find((t) => t.season === h.season)!.user}</span>}</td><td className="num">{r.wins != null ? fmtRec(r.wins, r.losses ?? 0) : '?'}</td><td className="num">{r.pf?.toFixed(2) ?? '?'}</td><td className="num">{r.rank ?? '?'}{r.division ? ` · D${r.division}` : ''}</td></tr>;
            }))}</tbody>
          </table></div>
        </section>
        <section>
          <div className="sechead"><h2>Versus everyone</h2><span className="eyebrow">Sleeper era</span></div>
          <div className="tbl-wrap card"><table className="tbl">
            <thead><tr><th>Opponent</th><th className="num">Regular</th><th className="num">Postseason</th></tr></thead>
            <tbody>{others.map((o) => { const h = headToHead(id, o.id, games); if (!h.games.length) return null; return <tr key={o.id}><td className={`mgr ${o.former ? 'former' : ''}`}><Link to={`/explore/h2h?a=${id}&b=${o.id}`} style={{ color: 'inherit' }}>{o.name}</Link></td><td className="num">{fmtRec(...h.reg)}</td><td className="num">{h.post[0] + h.post[1] + h.post[2] ? fmtRec(...h.post) : '—'}</td></tr>; })}</tbody>
          </table></div>
          {!all.data && <div className="empty">Loads from Sleeper game logs.</div>}
        </section>
      </div>
    </>
  );
}

export function H2HPage() {
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate(); void nav;
  const a = (sp.get('a') ?? 'kyle-gaunder') as PersonId, b = (sp.get('b') ?? 'ryan-gaunder') as PersonId;
  const all = useAll();
  const rows = useRows(all.data);
  const h = headToHead(a, b, all.data?.games ?? []);
  const lines = allTime(rows, all.data?.games ?? []);
  const la = lines.find((l) => l.person === a), lb = lines.find((l) => l.person === b);
  const pick = (k: 'a' | 'b', v: string) => { const n = new URLSearchParams(sp); n.set(k, v); setSp(n, { replace: true }); };
  const sel = (k: 'a' | 'b', v: string) => (
    <select aria-label={k === 'a' ? 'First manager' : 'Second manager'} value={v} onChange={(e) => pick(k, e.target.value)}>
      {peopleSorted().map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}
    </select>
  );
  const jointNote = [a, b].some((x) => x === 'curtis-elliot' || x === 'josiah-goff');
  const rowsCmp: [string, string, string][] = la && lb ? [
    ['Seasons', String(la.seasons.length), String(lb.seasons.length)],
    ['Regular season', fmtRec(la.wins, la.losses), fmtRec(lb.wins, lb.losses)],
    ['Win %', pct(la).toFixed(3), pct(lb).toFixed(3)],
    ['Playoffs', fmtRec(la.playoffW, la.playoffL), fmtRec(lb.playoffW, lb.playoffL)],
    ['Titles', String(la.titles.length), String(lb.titles.length)],
  ] : [];
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/explore">Explore</Link> / Head-to-head</div><h1>Head-to-head</h1></div><DataStatus states={[all]} /></div>
      <div className="chips" style={{ alignItems: 'center' }}>{sel('a', a)} <span className="mono">vs</span> {sel('b', b)}<button className="chip" onClick={() => { const n = new URLSearchParams(sp); n.set('a', b); n.set('b', a); setSp(n, { replace: true }); }}>Swap</button></div>
      {coverageNote(all.data, realError(all))}
      <div className="stat" style={{ marginTop: 12 }}>
        <div><b>{fmtRec(...h.reg)}</b><span>{personName(a)} regular season</span></div>
        <div><b>{h.post[0] + h.post[1] + h.post[2] ? fmtRec(...h.post) : '—'}</b><span>Postseason</span></div>
        <div><b>{h.pfA.toFixed(1)}–{h.pfB.toFixed(1)}</b><span>Combined points</span></div>
        <div><b>{h.games.length}</b><span>Meetings (2022–)</span></div>
      </div>
      {jointNote && <p className="muted" style={{ fontSize: 12.5 }}>Curtis Elliot and Josiah Goff manage one team together. Its games count for each of them and are labeled joint.</p>}
      <div className="grid g2">
        <section>
          <div className="sechead"><h2>Game log</h2><span className="eyebrow">2021 not available</span></div>
          <div className="mlist" style={{ gridTemplateColumns: '1fr' }}>
            {h.games.length ? h.games.slice().reverse().map((g) => <GameCard key={g.id} g={g} />) : <div className="card empty">{all.data ? 'These two have not met in a recorded game.' : 'Game logs load from Sleeper.'}</div>}
          </div>
        </section>
        <aside>
          <div className="sechead"><h2>Side by side</h2></div>
          <div className="tbl-wrap card"><table className="tbl">
            <thead><tr><th></th><th className="num">{personName(a)}</th><th className="num">{personName(b)}</th></tr></thead>
            <tbody>{rowsCmp.map(([k, x, y]) => <tr key={k}><td className="mgr">{k}</td><td className="num">{x}</td><td className="num">{y}</td></tr>)}</tbody>
          </table></div>
        </aside>
      </div>
    </>
  );
}

export function Records() {
  const all = useAll();
  const rows = useRows(all.data);
  const book = recordBook(all.data?.games ?? [], rows.filter((r) => r.coverage !== 'partial'), (p) => teamPeopleLabel(p));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/explore">Explore</Link> / Records</div><h1>Record book</h1></div><DataStatus states={[all]} /></div>
      {coverageNote(all.data, realError(all))}
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Single-week records use one-week games from Sleeper (2022 onward). Two-week playoff totals from 2022–2025 are excluded from single-week marks. Tap a record to open that matchup's head-to-head.</p>
      <div className="grid g2e">
        {Object.entries(book).map(([title, list]) => (
          <section key={title} className="card pad">
            <h3>{title}</h3>
            {list.length ? list.map((r, i) => (
              <div className="ev" key={i}>
                <div><div className="what">{r.game ? <Link to={h2hLink(r.game.a.people, r.game.b.people)} style={{ color: 'inherit' }}>{r.who}</Link> : r.who}</div><div className="when">{r.label}{r.detail ? ` · ${r.detail}` : ''}</div></div>
                <div className="mono" style={{ fontSize: 17 }}>{r.season ? <Link to={`/explore/season/${r.season}`}>{r.value}</Link> : r.value}</div>
              </div>
            )) : <div className="empty">{all.data ? 'No data.' : 'Loads from Sleeper.'}</div>}
          </section>
        ))}
        <AwardsPanel />
      </div>
    </>
  );
}


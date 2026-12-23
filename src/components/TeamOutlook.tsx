// Team hub "Outlook" tab: where a current team stands as a dynasty roster, and what to do about it.
// Built from the shared value model (estimates) and Sleeper rosters.
import { Link } from 'react-router-dom';
import { useFinder } from '../pages/TradeFinder';
import { needsOf, NEED_SLOTS } from '../lib/tradeFinder';
import { teamPeopleLabel, type Team } from '../lib/model';
import { whole } from '../lib/format';
import { Skeleton, TeamBadge } from './kit';
import { finderHref } from '../lib/tradeLinks';

const rankOf = (vals: number[], v: number) => vals.filter((x) => x > v).length + 1;
const AGES: [string, (a: number) => boolean][] = [['24 & under', (a) => a <= 24], ['25–27', (a) => a >= 25 && a <= 27], ['28–30', (a) => a >= 28 && a <= 30], ['31+', (a) => a >= 31]];
const AGE_COLORS = ['#1f8a57', 'var(--blue-2)', 'var(--gold)', '#e0603a'];

export function TeamOutlook({ t }: { t: Team }) {
  const { A, teams, strengths } = useFinder();
  const cur = A.cur;
  if (!cur || !A.vals) return A.loading ? <Skeleton rows={6} /> : <div className="card empty">The outlook needs player values, which didn't load.</div>;
  const n = cur.teams.length;
  const sum = (rid: number, f: (pid: string) => number, top = 27) => (teams.get(rid) ?? []).filter((a) => a.kind === 'player').map((a) => f(a.id.slice(7))).sort((x, y) => y - x).slice(0, top).reduce((s, v) => s + v, 0);
  const winNow = (rid: number) => sum(rid, (p) => A.vals!.get(p)?.win ?? 0, 11);
  const longTerm = (rid: number) => sum(rid, (p) => A.vals!.get(p)?.dyn ?? 0, 20);
  const pickVal = (rid: number) => (teams.get(rid) ?? []).filter((a) => a.kind === 'pick').reduce((s, a) => s + a.value, 0);
  const rids = cur.teams.map((x) => x.rosterId);
  const wn = winNow(t.rosterId), lt = longTerm(t.rosterId), pv = pickVal(t.rosterId);
  const wnR = rankOf(rids.map(winNow), wn), ltR = rankOf(rids.map(longTerm), lt), pvR = rankOf(rids.map(pickVal), pv);
  const label = wnR <= 3 && ltR <= 4 ? 'Dynasty power' : wnR <= 4 ? 'Win-now contender' : ltR <= 4 || pvR <= 3 ? 'Building for later' : wnR > 7 && ltR > 7 ? 'Needs a reset' : 'In the middle';
  const advice: Record<string, string> = {
    'Dynasty power': 'Strong now and later. Trade surplus depth for the last piece at your thinnest spot.',
    'Win-now contender': 'Built to win this year. Picks and young bench players are your trade currency for upgrades.',
    'Building for later': 'Young talent or picks lead the way. Older starters may be worth more to contenders than to you.',
    'Needs a reset': 'Short on both. Turning older starters into picks and young players gets you back faster.',
    'In the middle': 'Not clearly a contender or a rebuilder. Picking a direction usually beats staying in the middle.',
  };
  const st = strengths.get(t.rosterId) ?? [];
  const needs = needsOf(st, n);
  const players = (teams.get(t.rosterId) ?? []).filter((a) => a.kind === 'player' && a.pos !== 'K' && a.pos !== 'DEF');
  const ageVal = AGES.map(([, f]) => players.filter((a) => { const age = A.vals!.get(a.id.slice(7))?.age; return age != null && f(age); }).reduce((s, a) => s + a.value, 0));
  const ageTot = ageVal.reduce((s, v) => s + v, 0) || 1;
  const starters = Object.entries(NEED_SLOTS).flatMap(([pos, k]) => players.filter((a) => a.pos === pos).sort((a, b) => (b.win ?? 0) - (a.win ?? 0)).slice(0, k));
  const ages = starters.map((a) => A.vals!.get(a.id.slice(7))?.age).filter((x): x is number => x != null);
  const avgAge = ages.length ? ages.reduce((s, v) => s + v, 0) / ages.length : null;
  const r = cur.rosters.find((x) => x.roster_id === t.rosterId);
  const rosterN = new Set([...(r?.players ?? []), ...(r?.reserve ?? []), ...(r?.taxi ?? [])]).size;
  const best = [...players].sort((a, b) => b.value - a.value).slice(0, 3);
  // partners: strong where this team is thin
  const partners = [...strengths].filter(([rid]) => rid !== t.rosterId).map(([rid, s]) => ({ rid, help: s.filter((x) => x.rank <= 3 && needs.includes(x.pos)).map((x) => x.pos) })).filter((x) => x.help.length).slice(0, 3);
  const nameOf = (rid: number) => teamPeopleLabel(cur.teams.find((x) => x.rosterId === rid)?.people ?? []);
  return (
    <>
      <section className="card pad to-head">
        <div className="eyebrow">Team identity</div>
        <h2 style={{ margin: '2px 0' }}>{label}</h2>
        <p className="small" style={{ margin: 0 }}>{advice[label]}</p>
      </section>
      <div className="stat" style={{ marginTop: 10 }}>
        <div><b>#{wnR}</b><span>Win now (best lineup)</span></div>
        <div><b>#{ltR}</b><span>Long term (best 20)</span></div>
        <div><b>#{pvR}</b><span>Draft capital · {whole(pv)}</span></div>
        <div><b>{avgAge != null ? avgAge.toFixed(1) : '—'}</b><span>Avg starter age</span></div>
      </div>
      <section>
        <div className="sechead"><h2>Position strength</h2><span className="eyebrow">Starters vs. league average</span></div>
        <div className="card pad">{st.map((s) => (
          <div key={s.pos} className="to-pos">
            <span className={`pos ${s.pos}`}>{s.pos}</span>
            <span className="to-bar"><i style={{ width: `${Math.min(100, (s.score / Math.max(1, ...[...strengths.values()].map((x) => x.find((y) => y.pos === s.pos)?.score ?? 0))) * 100)}%`, background: s.rank <= 3 ? 'var(--ok)' : s.rank > n / 2 ? 'var(--red)' : 'var(--blue-2)' }} /><span className="to-avg" style={{ left: `${(s.leagueAvg / Math.max(1, ...[...strengths.values()].map((x) => x.find((y) => y.pos === s.pos)?.score ?? 0))) * 100}%` }} /></span>
            <b className="mono small">#{s.rank}</b>
            <Link className="small" to={`/trade-center?tab=finder&tf-mode=need&tf-pos=${s.pos}&team=${t.rosterId}`}>{s.rank > n / 2 ? 'Upgrade ›' : ''}</Link>
          </div>
        ))}<p className="muted small" style={{ marginBottom: 0 }}>Uses the top {Object.entries(NEED_SLOTS).map(([p, k]) => `${k} ${p}`).join(', ')} by this season's rating, which is what a GLDL lineup with flex and superflex really starts. The line is the league average.</p></div>
      </section>
      <section>
        <div className="sechead"><h2>Age profile</h2><span className="eyebrow">Share of roster value</span></div>
        <div className="card pad">
          <div className="rv-stack">{ageVal.map((v, i) => v > 0 && <span key={i} style={{ flex: v, background: AGE_COLORS[i] }}>{Math.round((v / ageTot) * 100)}%</span>)}</div>
          <div className="lo-legend" style={{ marginTop: 6 }}>{AGES.map(([l], i) => <span key={l}><i style={{ background: AGE_COLORS[i] }} />{l}</span>)}</div>
          {best.length > 0 && <p className="small" style={{ margin: 0 }}>Most valuable: {best.map((a, i) => <span key={a.id}>{i > 0 && ', '}<Link to={`/explore/player/${a.id.slice(7)}`}>{a.label}</Link> ({whole(a.value)})</span>)}.</p>}
        </div>
      </section>
      <section>
        <div className="sechead"><h2>Moves to make</h2></div>
        <div className="grid g2">
          <div className="card pad">
            <h3 style={{ marginTop: 0 }}>Thin spots</h3>
            {needs.length ? <p className="small">{needs.join(', ')} rank in the bottom half.</p> : <p className="small">No bottom-half positions.</p>}
            {partners.length > 0 && <p className="small" style={{ margin: 0 }}>Teams with extra there: {partners.map((p, i) => <span key={p.rid}>{i > 0 && ', '}<b>{nameOf(p.rid)}</b> ({p.help.join(', ')})</span>)}</p>}
            <div className="chips" style={{ marginTop: 8 }}><Link className="chip on" to={finderHref({ team: t.rosterId, mode: needs[0] ? 'need' : null, pos: needs[0] ?? null })}>Open the trade finder</Link><Link className="chip" to={`/trade-center?tab=finder&team=${t.rosterId}&tf-mode=partners`}>Best partners</Link></div>
          </div>
          <div className="card pad">
            <h3 style={{ marginTop: 0 }}>Offseason checklist</h3>
            <div className="ev"><div className="what small">Keeper cuts</div><span className="mono small">{rosterN} on roster · {Math.max(0, rosterN - 20)} to cut</span></div>
            <div className="ev"><div className="what small">Draft picks</div><span className="mono small">{(teams.get(t.rosterId) ?? []).filter((a) => a.kind === 'pick').length} owned</span></div>
            <div className="chips" style={{ marginTop: 8 }}><Link className="chip" to="/draft?tab=keepers">Plan keepers</Link><Link className="chip" to="/draft?tab=capital">Pick values</Link></div>
          </div>
        </div>
      </section>
    </>
  );
}

/** All ten teams at a glance: identity, win-now and long-term ranks, thin spots, and a way in to each team. */
export function TeamsIndex() {
  const { A, teams, strengths } = useFinder();
  const cur = A.cur;
  if (!cur || !A.vals) return <><div className="pagehead"><div><div className="eyebrow">League</div><h1>Teams</h1></div></div>{A.loading ? <Skeleton rows={8} /> : <div className="card empty">Team outlooks need player values, which didn't load.</div>}</>;
  const n = cur.teams.length;
  const top = (rid: number, f: (pid: string) => number, k: number) => (teams.get(rid) ?? []).filter((a) => a.kind === 'player').map((a) => f(a.id.slice(7))).sort((x, y) => y - x).slice(0, k).reduce((s, v) => s + v, 0);
  const rows = cur.teams.map((t) => ({ t, wn: top(t.rosterId, (p) => A.vals!.get(p)?.win ?? 0, 11), lt: top(t.rosterId, (p) => A.vals!.get(p)?.dyn ?? 0, 20), pv: (teams.get(t.rosterId) ?? []).filter((a) => a.kind === 'pick').reduce((s, a) => s + a.value, 0) }));
  const rk = (k: 'wn' | 'lt' | 'pv', v: number) => rows.filter((r) => r[k] > v).length + 1;
  const ranked = rows.map((r) => ({ ...r, wnR: rk('wn', r.wn), ltR: rk('lt', r.lt), pvR: rk('pv', r.pv) })).sort((a, b) => (a.wnR + a.ltR) - (b.wnR + b.ltR));
  const ident = (w: number, l: number, p: number) => (w <= 3 && l <= 4 ? 'Dynasty power' : w <= 4 ? 'Win-now contender' : l <= 4 || p <= 3 ? 'Building for later' : w > 7 && l > 7 ? 'Needs a reset' : 'In the middle');
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">League</div><h1>Teams</h1></div></div>
      <p className="small" style={{ marginTop: 0 }}>Every team's direction by the value model: how strong its best lineup is now, how strong its best 20 are long term, and its draft capital. Tap a team for its full outlook and trade ideas.</p>
      <div className="teams-grid">{ranked.map((r) => {
        const needs = needsOf(strengths.get(r.t.rosterId), n);
        return (
          <Link key={r.t.rosterId} to={`/team/${cur.season}/${r.t.rosterId}?tab=outlook`} className="card pad team-card">
            <b>{teamPeopleLabel(r.t.people)}</b>
            <span className="muted small">{r.t.teamName} · {r.t.wins}–{r.t.losses}{r.t.ties ? `–${r.t.ties}` : ''}</span>
            <span className="tag" style={{ alignSelf: 'flex-start', margin: '4px 0' }}>{ident(r.wnR, r.ltR, r.pvR)}</span>
            <span className="tc3"><span><em>Now</em><b>#{r.wnR}</b></span><span><em>Long term</em><b>#{r.ltR}</b></span><span><em>Picks</em><b>#{r.pvR}</b></span></span>
            <span className="small muted">{needs.length ? `Thin at ${needs.join(', ')}` : 'No thin spots'}</span>
          </Link>
        );
      })}</div>
      <div className="sechead"><h2>The three rankings</h2><span className="eyebrow">Best to worst</span></div>
      <div className="rank3">
        {([
          ['wn', 'Win now', 'Best starting lineup this season (11 players)', 'wnR'],
          ['lt', 'Long term', 'Best 20 players by dynasty value', 'ltR'],
          ['pv', 'Draft picks', 'Value of every pick the team owns', 'pvR'],
        ] as const).map(([k, title, sub, rkKey]) => {
          const list = [...ranked].sort((a, b) => a[rkKey] - b[rkKey]);
          const max = Math.max(1, ...list.map((r) => r[k]));
          return (
            <section key={k} className="rank3-col">
              <h3>{title}</h3>
              <p className="muted small">{sub}</p>
              <ol>
                {list.map((r) => (
                  <li key={r.t.rosterId}>
                    <Link to={`/team/${cur.season}/${r.t.rosterId}?tab=outlook`}>
                      <span className="r3-rk">{r[rkKey]}</span>
                      <TeamBadge people={r.t.people} size="sm" />
                      <span className="r3-nm">{teamPeopleLabel(r.t.people)}</span>
                      <span className="r3-v">{r[k] > 0 ? Math.round(r[k]).toLocaleString() : '—'}</span>
                      <span className="r3-bar" aria-hidden="true"><i style={{ width: `${Math.round((r[k] / max) * 100)}%` }} /></span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
      <p className="muted small">Values come from the GLDL model blended with the superflex market from <a href="https://rosteraudit.com" target="_blank" rel="noreferrer">RosterAudit.com</a>. Estimates, not official.</p>
    </>
  );
}

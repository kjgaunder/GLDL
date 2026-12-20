import { dp } from '../lib/format';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { playerName, playerPositions } from '../lib/allData';
import { peopleSorted } from '../lib/history';
import { personName, teamPeopleLabel, type Team } from '../lib/model';
import { assetValueNow, draftedMap } from '../lib/values';
import { draftAlternatives, faAlternatives, flips, quip, tradeDelta, type Flip, type WeekGame } from '../lib/whatIfRosters';
import { sideReturns } from '../lib/tradeStats';
import { tradeTree, type MoveEvent } from '../lib/moves';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import type { PersonId } from '../data/league';

const n1 = (x: number) => (Math.round(x * 10) / 10).toFixed(dp());
const r0 = (x: number | null | undefined) => (x == null ? '—' : String(Math.round(x)));

/** "What could have been": a team's draft picks, free-agent adds and trades, replayed with hindsight. */
export default function WhatIfRosters() {
  const V = useValues();
  const [sp, setSp] = useSearchParams();
  const me = (sp.get('owner') ?? 'kyle-gaunder') as PersonId;
  const season = sp.get('season') ?? 'all';
  const set = (k: string, v: string, def: string) => setSp((prev) => { const n = new URLSearchParams(prev); if (v === def) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const all = V.all.data, moves = V.moves.data, players = V.players.data;

  const data = useMemo(() => {
    if (!all || !moves || !V.vals || !V.cur) return null;
    const teamOf = (s: string, rid: number | null | undefined): Team | undefined => (rid == null ? undefined : all.seasons.find((x) => x.season === s)?.teams.find((t) => t.rosterId === rid));
    const mineRoster = (s: string, rid: number | null | undefined) => !!teamOf(s, rid)?.people.includes(me);
    const inScope = (e: MoveEvent) => season === 'all' || e.season === season;
    const ctx = { vals: V.vals, curve: V.curve?.curve, drafted: draftedMap(moves.events), currentSeason: V.cur.season, teams: V.cur.teams.length };
    const pval = (pid: string) => assetValueNow(`player:${pid}`, ctx);
    const aval = (a: string) => assetValueNow(a, ctx);

    const draft = draftAlternatives(moves.events, moves.wr, (e) => inScope(e) && mineRoster(e.season, e.legs[0].to), pval);
    const fa = faAlternatives(moves.events, moves.wr, (e) => inScope(e) && e.legs.some((l) => l.from == null && mineRoster(e.season, l.to)), undefined, (pid) => playerPositions(players, pid)[0] ?? '')
      .filter((x) => mineRoster(x.event.season, x.event.legs.find((l) => l.asset === `player:${x.pid}`)?.to));

    // the team's games, for working out which results a trade flipped
    const games: WeekGame[] = all.games.filter((g) => g.final && (g.a.people.includes(me) || g.b.people.includes(me))).map((g) => {
      const mine = g.a.people.includes(me) ? g.a : g.b, opp = mine === g.a ? g.b : g.a;
      return { season: g.season, weeks: g.weeks, me: mine.points, opp: opp.points, playoff: g.type !== 'regular', label: g.label };
    });

    const trades = moves.events.filter((e) => e.kind === 'trade' && inScope(e) && e.legs.some((l) => mineRoster(e.season, l.from) || mineRoster(e.season, l.to))).map((e) => {
      const rid = e.legs.map((l) => l.from).concat(e.legs.map((l) => l.to)).find((r) => mineRoster(e.season, r))!;
      const tt = tradeTree(moves.ctx, e.id);
      const ret = tt ? sideReturns(tt, moves.wr) : [];
      const mineRet = ret.find((x) => x.roster === rid);
      const gave = e.legs.filter((l) => l.from === rid).map((l) => l.asset);
      const got = e.legs.filter((l) => l.to === rid && l.from != null).map((l) => l.asset);
      const partners = [...new Set(e.legs.filter((l) => l.to === rid && l.from != null).map((l) => l.from!))];
      const sum = (xs: string[]) => xs.reduce<number | null>((t, a) => { const v = aval(a); return v == null ? t : (t ?? 0) + v; }, null);
      const gaveValue = sum(gave), gotValue = sum(got);
      // what the given-away players started for their new teams (all later weeks they stayed there)
      const gaveStarted = ret.filter((x) => x.roster !== rid).reduce((t, x) => t + x.started, 0);
      const delta = tradeDelta(e, rid, moves.wr);
      const fl = flips(games.filter((g) => g.season === e.season), delta);
      // better ask: one player the partner had that week, not in the deal, worth more than what you got
      // but no more than 15% over what you gave, by today's values
      let better: { pid: string; value: number } | null = null;
      if (gaveValue != null && gotValue != null) for (const pr of partners) {
        const roster = moves.wr.find((w) => w.season === e.season && w.week === Math.max(1, e.leg || 1) && w.roster === pr);
        for (const p of roster?.players ?? []) {
          if (e.legs.some((l) => l.asset === `player:${p}`)) continue;
          const v = pval(p); if (v == null) continue;
          if (v > gotValue && v <= gaveValue * 1.15 && (!better || v > better.value)) better = { pid: p, value: v };
        }
      }
      return { e, rid, partners, gave, got, gaveValue, gotValue, started: mineRet?.started ?? 0, gaveStarted, flips: fl, better };
    });

    // every trade undone at once, season by season
    const undoAll = new Map<string, number>();
    for (const t of trades) for (const [k, v] of tradeDelta(t.e, t.rid, moves.wr)) undoAll.set(k, (undoAll.get(k) ?? 0) + v);
    const undoFlips = flips(games, undoAll);
    return { draft, fa, trades, undoFlips, teamOf };
  }, [all, moves, V.vals, V.curve, V.cur, me, season, players]);

  const name = (pid: string) => playerName(players, pid);
  const seasons = all?.seasons.map((s) => s.season) ?? [];
  const draftMiss = data?.draft.filter((d) => d.alt) ?? [];
  const draftGap = draftMiss.reduce((t, d) => t + ((d.alt!.value ?? 0) - (d.mineValue ?? 0)), 0);
  const faMiss = data?.fa.filter((f) => f.alt) ?? [];
  const faGap = faMiss.reduce((t, f) => t + (f.alt!.pts.total - f.mine.total), 0);
  const tradeNetPts = data?.trades.reduce((t, x) => t + x.started - x.gaveStarted, 0) ?? 0;
  const tradeNetVal = data?.trades.reduce((t, x) => t + ((x.gotValue ?? 0) - (x.gaveValue ?? 0)), 0) ?? 0;
  const winsBack = (data?.undoFlips ?? []).filter((f) => f.before === 'L' && f.after === 'W').length;
  const winsLost = (data?.undoFlips ?? []).filter((f) => f.before === 'W' && f.after === 'L').length;
  const flipLabel = (f: Flip) => `the ${f.season} Week ${f.weeks.join('–')}${f.playoff ? ` ${f.label ?? 'playoff game'}` : ''} ${f.before === 'W' ? 'win' : f.before === 'L' ? 'loss' : 'tie'} becomes a ${f.after === 'W' ? 'win' : f.after === 'L' ? 'loss' : 'tie'} (${f.delta >= 0 ? '+' : ''}${n1(f.delta)} pts)`;
  const titleFlip = (data?.undoFlips ?? []).find((f) => f.playoff && /championship/i.test(f.label ?? ''));

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">What If</div><h1>What could have been</h1></div><DataStatus states={V.states} /></div>
      <div className="chips" style={{ alignItems: 'center' }}>
        <select aria-label="Owner" value={me} onChange={(e) => set('owner', e.target.value, 'kyle-gaunder')}>{peopleSorted().map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}</select>
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value, 'all')}><option value="all">Every season</option>{seasons.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>Every draft pick, waiver add and trade {personName(me)} made, replayed with hindsight. It’s for fun and it’s honest: the alternatives are real players who were actually available, scored from real GLDL weeks. Nobody could have known all of this at the time.</p>
      {!data ? (!V.loading && (V.statsMissing || V.moves.error || V.all.error || V.players.error)
        ? <div className="card empty">This page needs Sleeper’s transactions, weekly lineups and season stats, and some of them didn’t load. Try refreshing, or run the <Link to="/status">connection check</Link>.</div>
        : <Skeleton rows={8} />) : (
        <>
          <div className="wir-sum">
            <div className="card pad"><div className="eyebrow">Draft</div><b className="mono">{draftMiss.length}</b><span>pick{draftMiss.length === 1 ? '' : 's'} with a more valuable player still on the board · +{r0(draftGap)} value today</span></div>
            <div className="card pad"><div className="eyebrow">Waiver wire</div><b className="mono">{faMiss.length}</b><span>add{faMiss.length === 1 ? '' : 's'} where a better free agent went to someone else · +{n1(faGap)} pts</span></div>
            <div className="card pad"><div className="eyebrow">Trades</div><b className="mono">{tradeNetPts >= 0 ? '+' : ''}{n1(tradeNetPts)}</b><span>lineup points from trades, net · {tradeNetVal >= 0 ? '+' : ''}{r0(tradeNetVal)} value today</span></div>
            <div className="card pad"><div className="eyebrow">Undo every trade</div><b className="mono">{winsBack ? `+${winsBack}` : '0'} / {winsLost ? `−${winsLost}` : '0'}</b><span>games won back / lost{titleFlip ? ` · would have flipped the ${titleFlip.season} championship` : ''}</span></div>
          </div>

          <section>
            <div className="sechead"><h2>Draft picks</h2><span className="eyebrow">Best player taken later in the same draft</span></div>
            {!data.draft.length ? <div className="card empty">No GLDL draft picks found for this owner{season !== 'all' ? ` in ${season}` : ''}.</div> : (
              <div className="wir-list">{[...data.draft].sort((a, b) => ((b.alt?.value ?? 0) - (b.mineValue ?? 0)) - ((a.alt?.value ?? 0) - (a.mineValue ?? 0))).slice(0, 12).map((d) => {
                const gap = d.alt ? (d.alt.value ?? 0) - (d.mineValue ?? 0) : 0;
                return (
                  <div key={d.event.id} className="card pad wir">
                    <div className="eyebrow">{d.event.season} · pick {d.event.draft!.round}.{String(d.event.draft!.slot).padStart(2, '0')}</div>
                    <div className="wir-row">
                      <div><span className="muted">Took</span> <Link to={`/explore/player/${d.pid}`}>{name(d.pid)}</Link><div className="mono small">value {r0(d.mineValue)} · {n1(d.mine.total)} GLDL pts</div></div>
                      {d.alt ? <div><span className="muted">Could have had</span> <Link to={`/explore/player/${d.alt.pid}`}>{name(d.alt.pid)}</Link><div className="mono small">pick {d.alt.pickNo} · value {r0(d.alt.value)} · {n1(d.alt.pts.total)} GLDL pts</div></div> : <div className="muted">Nobody taken later is worth more today.</div>}
                    </div>
                    <div className="wir-quip">{quip('draft', gap)}</div>
                  </div>
                );
              })}</div>
            )}
          </section>

          <section>
            <div className="sechead"><h2>Waiver wire</h2><span className="eyebrow">Same position, free at the same time</span></div>
            <p className="muted small" style={{ marginTop: 0 }}>Each card is an add you made next to a player at the same position who was also a free agent then, and who another GLDL team picked up within two weeks. Points are GLDL fantasy points for the rest of that season.</p>
            {!faMiss.length ? <div className="card empty">{data.fa.length ? 'Every add held up: nobody else found a better free agent in the next two weeks.' : 'No free-agent or waiver adds found.'}</div> : (
              <div className="wir-list">{[...faMiss].sort((a, b) => (b.alt!.pts.total - b.mine.total) - (a.alt!.pts.total - a.mine.total)).slice(0, 10).map((f) => {
                const gap = f.alt!.pts.total - f.mine.total;
                return (
                  <div key={f.event.id + f.pid} className="card pad wir">
                    <div className="eyebrow">{f.event.season} · week {f.event.leg || '—'} · {playerPositions(players, f.pid)[0] ?? ''}</div>
                    <p className="wir-say">You picked up <Link to={`/explore/player/${f.pid}`}><b>{name(f.pid)}</b></Link>. <Link to={`/explore/player/${f.alt!.pid}`}><b>{name(f.alt!.pid)}</b></Link> was sitting on the wire at the same time, and {data.teamOf(f.alt!.event.season, f.alt!.by) ? teamPeopleLabel(data.teamOf(f.alt!.event.season, f.alt!.by)!.people) : 'another team'} grabbed him soon after.</p>
                    <div className="wir-row">
                      <div><span className="muted">{name(f.pid)}</span><div className="mono"><b>{n1(f.mine.total)}</b> pts</div><div className="muted small">rest of that season, {f.mine.weeks} wk{f.mine.weeks === 1 ? '' : 's'}</div></div>
                      <div><span className="muted">{name(f.alt!.pid)}</span><div className="mono"><b>{n1(f.alt!.pts.total)}</b> pts</div><div className="muted small">rest of that season, {f.alt!.pts.weeks} wk{f.alt!.pts.weeks === 1 ? '' : 's'}</div></div>
                    </div>
                    <div className="small"><b>{n1(gap)} more fantasy points</b> would have been there for the taking. <span className="muted">{quip('fa', gap)}</span></div>
                  </div>
                );
              })}</div>
            )}
          </section>

          <section>
            <div className="sechead"><h2>Trades</h2><span className="eyebrow">Did it pay off?</span></div>
            <p className="muted small" style={{ marginTop: 0 }}>Points = GLDL fantasy points each side scored in a starting lineup after the trade. Worth today = trade value out of 10,000. “Without this trade” lists games that would have flipped that season.</p>
            {!data.trades.length ? <div className="card empty">No trades found.</div> : (
              <div className="wir-list">{data.trades.map((t) => {
                const partner = t.partners.map((p) => data.teamOf(t.e.season, p)).filter(Boolean) as Team[];
                const net = t.started - t.gaveStarted;
                return (
                  <div key={t.e.id} className="card pad wir">
                    <div className="eyebrow">{t.e.season} · week {t.e.leg || '—'} · with {partner.map((p) => teamPeopleLabel(p.people)).join(' & ')} · <Link to={`/explore/trade/${t.e.id}`}>breakdown ›</Link></div>
                    <p className="wir-say"><b>{net > 5 ? 'This one paid off.' : net < -5 ? 'This one cost you.' : 'About even so far.'}</b> {net > 5 ? `What you got has scored ${n1(net)} more in your lineup than what you gave scored for them.` : net < -5 ? `What you gave has scored ${n1(-net)} more for them than what you got scored for you.` : 'Both sides have scored about the same in their lineups.'}</p>
                    <div className="wir-row">
                      <div><span className="muted">You got</span><div>{t.got.map((a) => a.startsWith('player:') ? name(a.slice(7)) : a.replace(/^pick:(\d+):(\d+):\d+$/, '$1 round $2 pick')).join(', ') || '—'}</div><div className="mono small"><b>{n1(t.started)}</b> pts in your lineup</div><div className="muted small">worth {r0(t.gotValue)} today</div></div>
                      <div><span className="muted">You gave</span><div>{t.gave.map((a) => a.startsWith('player:') ? name(a.slice(7)) : a.replace(/^pick:(\d+):(\d+):\d+$/, '$1 round $2 pick')).join(', ') || '—'}</div><div className="mono small"><b>{n1(t.gaveStarted)}</b> pts in their lineup</div><div className="muted small">worth {r0(t.gaveValue)} today</div></div>
                    </div>
                    {t.flips.length > 0 && <div className="small" style={{ marginTop: 6 }}><b>Without this trade:</b> {t.flips.map(flipLabel).join('; ')}.</div>}
                    {t.better && <div className="small" style={{ marginTop: 4 }}><b>Could have asked for:</b> {name(t.better.pid)}, who was on their roster and is worth {r0(t.better.value)} today, still fair for what you gave.</div>}
                  </div>
                );
              })}</div>
            )}
            {data.undoFlips.length > 0 && <div className="card pad small" style={{ marginTop: 8 }}><b>Undo every trade at once:</b> {data.undoFlips.map(flipLabel).join(' · ')}</div>}
          </section>

          <details className="card pad" style={{ marginTop: 12, fontSize: 13 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>How this works</summary>
            <ul style={{ paddingLeft: 18, lineHeight: 1.5 }}>
              <li><b>Draft:</b> only players taken later in the same GLDL draft count as alternatives, so they were provably still available. Ranked by today’s dynasty value; GLDL points are every point he scored on any GLDL roster since.</li>
              <li><b>Waiver wire:</b> a player another GLDL team added within 14 days after your add was free when you made your move. Points are what he scored on GLDL rosters for the rest of that season. Weeks he wasn’t rostered anywhere aren’t known and aren’t counted.</li>
              <li><b>Undo a trade:</b> the players you gave away are assumed to have started for you in the weeks they started for their new team; the players you got stop counting. Only that season’s games are re-scored, because later seasons depend on too many other moves. A flip means the result would have changed.</li>
              <li><b>Better ask:</b> one player the partner had that week, not in the deal, worth more today than what you got but no more than 15% over what you gave. It’s hindsight with today’s values, not a claim they’d have said yes.</li>
              <li>Values are estimates from the <Link to="/players/values">dynasty value model</Link>. Nothing here changes any record.</li>
            </ul>
          </details>
        </>
      )}
    </>
  );
}


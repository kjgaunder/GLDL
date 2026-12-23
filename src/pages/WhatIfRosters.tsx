import { him, his } from '../lib/pronoun';
import { liveParams } from '../lib/query';
import { randomTimeline, type RandomCtx } from '../lib/whatIfRandom';
import { int, num } from '../lib/format';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { playerName, playerPositions } from '../lib/allData';
import { peopleSorted } from '../lib/history';
import { shortTeam, personName, teamPeopleLabel, type Team } from '../lib/model';
import { assetValueNow, draftedMap } from '../lib/values';
import { draftAlternatives, faAlternatives, flips, quip, tradeDelta, type Flip, type WeekGame } from '../lib/whatIfRosters';
import { sideReturns } from '../lib/tradeStats';
import { tradeTree, type MoveEvent, pickLabel } from '../lib/moves';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { PlayerRow, usePageTab } from '../components/nav';
import type { PersonId } from '../data/league';

const n1 = (x: number) => num((Math.round(x * 10) / 10));
const r0 = (x: number | null | undefined) => (x == null ? '—' : int(x));

/** "What could have been": a team's draft picks, free-agent adds and trades, replayed with hindsight. */
export default function WhatIfRosters() {
  const V = useValues();
  const [sp, setSp] = useSearchParams();
  const me = (sp.get('owner') ?? 'kyle-gaunder') as PersonId;
  const season = sp.get('season') ?? 'all';
  const set = (k: string, v: string, def: string) => setSp((prev) => { const n = liveParams(prev); if (v === def) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const all = V.all.data, moves = V.moves.data, players = V.players.data;
  const [tab, tabBar] = usePageTab([{ key: 'best', label: 'Best possible roster' }, { key: 'draft', label: 'Draft' }, { key: 'waivers', label: 'Waiver wire' }, { key: 'trades', label: 'Trades' }, { key: 'random', label: 'Random timeline' }]);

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
    // Best possible roster today: the current roster with every hindsight move applied, oldest first.
    // Draft and waiver misses swap in the better player; trades that lost value are undone (players only).
    const curTeam = V.cur.teams.find((t) => t.people.includes(me));
    const curRoster = curTeam ? V.cur.rosters.find((r) => r.roster_id === curTeam.rosterId) : undefined;
    let best: { actual: string[]; ideal: string[]; changes: { kind: string; out: string[]; in: string[]; when: string; ts: number }[] } | null = null;
    if (curRoster) {
      const actual = [...new Set([...(curRoster.players ?? []), ...(curRoster.reserve ?? []), ...(curRoster.taxi ?? [])])];
      const S = new Set(actual);
      const allDraft = draftAlternatives(moves.events, moves.wr, (e) => mineRoster(e.season, e.legs[0].to), pval);
      const allFa = faAlternatives(moves.events, moves.wr, (e) => e.legs.some((l) => l.from == null && mineRoster(e.season, l.to)), undefined, (pid) => playerPositions(players, pid)[0] ?? '')
        .filter((x) => mineRoster(x.event.season, x.event.legs.find((l) => l.asset === `player:${x.pid}`)?.to));
      const changes: { kind: string; out: string[]; in: string[]; when: string; ts: number }[] = [];
      // Only real, current NFL players come in: on an NFL team today and worth something. Retired, released
      // or out-of-the-league players are never swapped in, and a swap must be an upgrade by today's value.
      const live = (pid: string) => { const p = players?.[pid]; return !!p?.team && p.active !== false && (pval(pid) ?? 0) > 0; };
      for (const d of allDraft) if (d.alt && live(d.alt.pid) && (d.alt.value ?? 0) > (pval(d.pid) ?? 0)) changes.push({ kind: 'Draft', out: [d.pid], in: [d.alt.pid], when: `${d.event.season} draft`, ts: d.event.ts });
      for (const f of allFa) if (f.alt && live(f.alt.pid) && (pval(f.alt.pid) ?? 0) > (pval(f.pid) ?? 0)) changes.push({ kind: 'Waiver', out: [f.pid], in: [f.alt.pid], when: `${f.event.season} Wk ${f.event.leg}`, ts: f.event.ts });
      for (const e of moves.events.filter((x) => x.kind === 'trade' && x.legs.some((l) => mineRoster(x.season, l.from) || mineRoster(x.season, l.to)))) {
        const rid = e.legs.map((l) => l.from).concat(e.legs.map((l) => l.to)).find((r) => mineRoster(e.season, r))!;
        const gave = e.legs.filter((l) => l.from === rid).map((l) => l.asset), got = e.legs.filter((l) => l.to === rid && l.from != null).map((l) => l.asset);
        const sum = (xs: string[]) => xs.reduce((t, a) => t + (aval(a) ?? 0), 0);
        const back = gave.filter((a) => a.startsWith('player:')).map((a) => a.slice(7)).filter(live);
        const away = got.filter((a) => a.startsWith('player:')).map((a) => a.slice(7));
        // undo only when the players you'd get back are worth more today than the players you'd give up
        const pv = (xs: string[]) => xs.reduce((t, p) => t + (pval(p) ?? 0), 0);
        if (back.length && sum(gave) > sum(got) && pv(back) > pv(away)) changes.push({ kind: 'Trade undone', out: away, in: back, when: `${e.season} Wk ${e.leg}`, ts: e.ts });
      }
      changes.sort((a, b) => a.ts - b.ts);
      const used: typeof changes = [];
      for (const c of changes) {
        // only counts if it touches the roster as it would stand by then (the player you'd lose is still there, or the swap brings someone new)
        const outs = c.out.filter((p) => S.has(p)); const ins = c.in.filter((p) => !S.has(p));
        if (!outs.length && !ins.length) continue;
        if (c.kind !== 'Trade undone' && !outs.length) continue;
        outs.forEach((p) => S.delete(p)); ins.forEach((p) => S.add(p));
        used.push({ ...c, out: outs, in: ins });
      }
      best = { actual, ideal: [...S].filter((p) => actual.includes(p) || live(p)), changes: used };
    }
    const liveP = (pid: string) => { const p = players?.[pid]; return !!p?.team && p.active !== false && (pval(pid) ?? 0) > 0; };
    const actualNow = curRoster ? [...new Set([...(curRoster.players ?? []), ...(curRoster.reserve ?? []), ...(curRoster.taxi ?? [])])] : [];
    return { draft, fa, trades, undoFlips, teamOf, best, curTeam, rand: { actual: actualNow, mine: mineRoster, live: liveP, events: moves.events } };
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
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value, 'all')}><option value="all">All years</option>{seasons.map((s) => <option key={s}>{s}</option>)}</select>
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

          {tabBar}
          {tab === 'best' && data.best && <BestRoster best={data.best} players={players} value={(pid) => V.vals?.get(pid)?.trade ?? 0} team={data.curTeam ? `${shortTeam(data.curTeam.people)}’s roster` : undefined} />}
          {tab === 'random' && data.curTeam && <RandomTimeline actual={data.rand.actual} ctx={{ events: data.rand.events, mine: data.rand.mine, live: data.rand.live, pos: (pid) => playerPositions(players, pid)[0] ?? '', name: (pid) => playerName(players, pid) }} players={players} value={(pid) => V.vals?.get(pid)?.trade ?? 0} />}
          {tab === 'random' && !data.curTeam && <div className="card empty">This owner doesn’t have a current team.</div>}
          {tab === 'best' && !data.best && <div className="card empty">This owner doesn’t have a current team.</div>}
          {tab === 'draft' && <section>
            <div className="sechead"><h2>Draft picks</h2><span className="eyebrow">Best player taken later in the same draft</span></div>
            {!data.draft.length ? <div className="card empty">No GLDL draft picks found for this owner{season !== 'all' ? ` in ${season}` : ''}.</div> : (
              <div className="wir-list">{[...data.draft].sort((a, b) => ((b.alt?.value ?? 0) - (b.mineValue ?? 0)) - ((a.alt?.value ?? 0) - (a.mineValue ?? 0))).slice(0, 12).map((d) => {
                const gap = d.alt ? (d.alt.value ?? 0) - (d.mineValue ?? 0) : 0;
                return (
                  <div key={d.event.id} className="card pad wir">
                    <div className="eyebrow">{d.event.season} · pick {pickLabel(d.event.draft!)}</div>
                    <div className="wir-row">
                      <div><span className="muted">Took</span> <Link to={`/explore/player/${d.pid}`}>{name(d.pid)}</Link><div className="mono small">value {r0(d.mineValue)} · {n1(d.mine.total)} GLDL pts</div></div>
                      {d.alt ? <div><span className="muted">Could have had</span> <Link to={`/explore/player/${d.alt.pid}`}>{name(d.alt.pid)}</Link><div className="mono small">pick {d.alt.pickNo} · value {r0(d.alt.value)} · {n1(d.alt.pts.total)} GLDL pts</div></div> : <div className="muted">Nobody taken later is worth more today.</div>}
                    </div>
                    <div className="wir-quip">{quip('draft', gap)}</div>
                  </div>
                );
              })}</div>
            )}
          </section>}

          {tab === 'waivers' && <section>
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
          </section>}

          {tab === 'trades' && <section>
            <div className="sechead"><h2>Trades</h2><span className="eyebrow">Did it pay off?</span></div>
            <p className="muted small" style={{ marginTop: 0 }}>Points = GLDL fantasy points each side scored in a starting lineup after the trade. Worth today = trade value out of 10,000. “Without this trade” lists games that would have flipped that season.</p>
            {!data.trades.length ? <div className="card empty">No trades found.</div> : (
              <div className="wir-list">{data.trades.map((t) => {
                const partner = t.partners.map((p) => data.teamOf(t.e.season, p)).filter(Boolean) as Team[];
                const net = t.started - t.gaveStarted;
                return (
                  <div key={t.e.id} className="card pad wir">
                    <div className="eyebrow">{t.e.season} · week {t.e.leg || '—'} · with {partner.map((p) => teamPeopleLabel(p.people)).join(' & ')} · <Link to={`/explore/trade/${t.e.id}`}>breakdown ›</Link></div>
                    <p className="wir-say"><b>{net > 5 ? 'This one paid off.' : net < -5 ? 'This one cost you.' : 'About even so far.'}</b> {net > 5 ? `What you got has scored ${n1(net)} more in your lineup than what you gave scored for ${him(partner.flatMap((p) => p.people))}.` : net < -5 ? `What you gave has scored ${n1(-net)} more for ${him(partner.flatMap((p) => p.people))} than what you got scored for you.` : 'Both sides have scored about the same in their lineups.'}</p>
                    <div className="wir-row">
                      <div><span className="muted">You got</span><div>{t.got.map((a) => a.startsWith('player:') ? name(a.slice(7)) : a.replace(/^pick:(\d+):(\d+):\d+$/, '$1 round $2 pick')).join(', ') || '—'}</div><div className="mono small"><b>{n1(t.started)}</b> pts in your lineup</div><div className="muted small">worth {r0(t.gotValue)} today</div></div>
                      <div><span className="muted">You gave</span><div>{t.gave.map((a) => a.startsWith('player:') ? name(a.slice(7)) : a.replace(/^pick:(\d+):(\d+):\d+$/, '$1 round $2 pick')).join(', ') || '—'}</div><div className="mono small"><b>{n1(t.gaveStarted)}</b> pts in {his(partner.flatMap((p) => p.people))} lineup</div><div className="muted small">worth {r0(t.gaveValue)} today</div></div>
                    </div>
                    {t.flips.length > 0 && <div className="small" style={{ marginTop: 6 }}><b>Without this trade:</b> {t.flips.map(flipLabel).join('; ')}.</div>}
                    {t.better && <div className="small" style={{ marginTop: 4 }}><b>Could have asked for:</b> {name(t.better.pid)}, who was on {his(partner.flatMap((p) => p.people))} roster and is worth {r0(t.better.value)} today, still fair for what you gave.</div>}
                  </div>
                );
              })}</div>
            )}
            {data.undoFlips.length > 0 && <div className="card pad small" style={{ marginTop: 8 }}><b>Undo every trade at once:</b> {data.undoFlips.map(flipLabel).join(' · ')}</div>}
          </section>}

          <details className="card pad" style={{ marginTop: 12, fontSize: 13 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>How this works</summary>
            <ul style={{ paddingLeft: 18, lineHeight: 1.5 }}>
              <li><b>Draft:</b> only players taken later in the same GLDL draft count as alternatives, so they were provably still available. Ranked by today’s dynasty value; GLDL points are every point he scored on any GLDL roster since.</li>
              <li><b>Waiver wire:</b> a player another GLDL team added within 14 days after your add was free when you made your move. Points are what he scored on GLDL rosters for the rest of that season. Weeks he wasn’t rostered anywhere aren’t known and aren’t counted.</li>
              <li><b>Undo a trade:</b> the players you gave away are assumed to have started for you in the weeks they started for their new team; the players you got stop counting. Only that season’s games are re-scored, because later seasons depend on too many other moves. A flip means the result would have changed.</li>
              <li><b>Better ask:</b> one player the partner had that week, not in the deal, worth more today than what you got but no more than 15% over what you gave. It’s hindsight with today’s values, not a claim they’d have said yes.</li>
              <li><b>Best possible roster:</b> starts from the roster today and applies every hindsight move in order: a draft or waiver miss swaps in the better player (only if the player you took is still on the roster by then), and a trade is undone only when the players you’d get back are worth more today than the ones you’d give up (players only; picks aren’t replayed). Only players on an NFL team today with real value are ever swapped in, so retired or released players never show up. The top 27 by value make the active roster.</li>
              <li>Values are estimates from the <Link to="/players/values">dynasty value model</Link>. Nothing here changes any record.</li>
            </ul>
          </details>
        </>
      )}
    </>
  );
}



/** The roster this team could have today, as Sleeper-style rows, with every change listed. */
function BestRoster({ best, players, value, team }: { best: { actual: string[]; ideal: string[]; changes: { kind: string; out: string[]; in: string[]; when: string }[] }; players?: Record<string, import('../lib/sleeper').SPlayer>; value: (pid: string) => number; team?: string }) {
  const ACTIVE = 27;
  const byVal = (xs: string[]) => [...xs].sort((a, b) => value(b) - value(a));
  const ideal = byVal(best.ideal), actual = byVal(best.actual);
  const top = (xs: string[]) => xs.slice(0, ACTIVE).reduce((t, p) => t + value(p), 0);
  const gain = top(ideal) - top(actual);
  const added = new Set(best.ideal.filter((p) => !best.actual.includes(p)));
  const gone = best.actual.filter((p) => !best.ideal.includes(p));
  const row = (pid: string, i: number) => { const p = players?.[pid]; const pos = playerPositions(players, pid)[0] ?? ''; return (
    <PlayerRow key={pid} pid={pid} name={playerName(players, pid)} pos={pos} sub={[pos, p?.team ?? 'FA', i >= ACTIVE ? 'outside the top 27' : null].filter(Boolean).join(' · ')}
      tag={added.has(pid) ? <span className="tag ok-tag"> would have</span> : undefined} value={int(value(pid))} valueLabel="value" />); };
  return (
    <>
      <div className="wir-sum">
        <div className="card pad"><div className="eyebrow">Moves replayed</div><b className="mono">{best.changes.length}</b><span>draft picks, waiver adds and trades changed</span></div>
        <div className="card pad"><div className="eyebrow">New players</div><b className="mono">{added.size}</b><span>on the roster who aren’t there now</span></div>
        <div className="card pad"><div className="eyebrow">Top-27 value</div><b className="mono">{gain >= 0 ? '+' : ''}{int(gain)}</b><span>compared with {team ?? 'the roster'} today</span></div>
      </div>
      {best.changes.length === 0 ? <div className="card empty">Nothing to change: no missed pickups or losing trades that touch today’s roster.</div> : <>
        <section>
          <div className="sechead"><h2>The roster that could have been</h2><span className="eyebrow">Sorted by value · top 27 active</span></div>
          <div className="card">{ideal.map(row)}</div>
        </section>
        {gone.length > 0 && <section>
          <div className="sechead"><h2>Who wouldn’t be there</h2></div>
          <div className="card">{byVal(gone).map((pid) => { const p = players?.[pid]; const pos = playerPositions(players, pid)[0] ?? ''; return <PlayerRow key={pid} pid={pid} name={playerName(players, pid)} pos={pos} sub={[pos, p?.team ?? 'FA'].join(' · ')} value={int(value(pid))} valueLabel="value" />; })}</div>
        </section>}
        <section>
          <div className="sechead"><h2>What changed</h2><span className="eyebrow">Oldest first</span></div>
          <div className="card pad">{best.changes.map((c, i) => (
            <div key={i} className="ev"><div><div className="what">{c.kind} · {c.when}</div><div className="small">
              {c.out.length > 0 && <>Without {c.out.map((p, k) => <span key={p}>{k > 0 && ', '}<Link to={`/explore/player/${p}`}>{playerName(players, p)}</Link></span>)}</>}
              {c.out.length > 0 && c.in.length > 0 && ' · '}
              {c.in.length > 0 && <>with {c.in.map((p, k) => <span key={p}>{k > 0 && ', '}<Link to={`/explore/player/${p}`}>{playerName(players, p)}</Link></span>)}</>}
            </div></div></div>
          ))}</div>
        </section>
      </>}
    </>
  );
}

function RandomTimeline({ actual, ctx, players, value }: { actual: string[]; ctx: Omit<RandomCtx, 'chance'>; players?: Record<string, import('../lib/sleeper').SPlayer>; value: (pid: string) => number }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [chance, setChance] = useState(0.35);
  const t = useMemo(() => randomTimeline(actual, { ...ctx, chance }, seed), [actual, ctx.events, seed, chance]); // eslint-disable-line react-hooks/exhaustive-deps
  const ACTIVE = 27;
  const byVal = (xs: string[]) => [...xs].sort((a, b) => value(b) - value(a));
  const top = (xs: string[]) => byVal(xs).slice(0, ACTIVE).reduce((s, p) => s + value(p), 0);
  const gain = top(t.roster) - top(actual);
  const added = new Set(t.roster.filter((p) => !actual.includes(p)));
  const gone = actual.filter((p) => !t.roster.includes(p));
  const verdict = Math.abs(gain) < 300 ? 'About the same team' : gain > 0 ? 'A better team today' : 'A worse team today';
  return (
    <section>
      <p className="small" style={{ marginTop: 0 }}>Each roll replays history with some of this team's decisions made differently at random, in ways that were realistic at the time: a player taken a few picks later in the same draft, a same-position player another team added within two weeks, or a trade that never happened. It's random, not hindsight, so it can turn out better or worse.</p>
      <div className="chips" style={{ alignItems: 'center' }}>
        <button className="chip on" onClick={() => setSeed(Math.floor(Math.random() * 1e6))}>🎲 Roll a new timeline</button>
        <label className="small">How different <select aria-label="How different" value={chance} onChange={(e) => setChance(Number(e.target.value))}><option value={0.15}>A little</option><option value={0.35}>Some</option><option value={0.6}>A lot</option></select></label>
        <span className="mono small muted">timeline #{seed}</span>
      </div>
      <div className="wir-sum">
        <div className="card pad"><div className="eyebrow">Decisions changed</div><b className="mono">{t.changes.length}</b><span>that still affect today's roster</span></div>
        <div className="card pad"><div className="eyebrow">Different players</div><b className="mono">{added.size}</b><span>in, {gone.length} out</span></div>
        <div className="card pad"><div className="eyebrow">{verdict}</div><b className={`mono ${gain >= 0 ? 'up' : 'down'}`}>{gain >= 0 ? '+' : ''}{int(gain)}</b><span>top-27 value vs. real roster</span></div>
      </div>
      {t.changes.length === 0 ? <div className="card empty">This roll changed nothing that reaches today's roster. Roll again.</div> : <>
        <section>
          <div className="sechead"><h2>How this timeline went</h2><span className="eyebrow">Oldest first</span></div>
          <div className="card pad">{t.changes.map((c, i) => <div key={i} className="ev"><div><div className="what">{c.kind} · {c.when}</div><div className="small">{c.story}</div></div></div>)}</div>
        </section>
        <section>
          <div className="sechead"><h2>The roster in this timeline</h2><span className="eyebrow">Sorted by value</span></div>
          <div className="card">{byVal(t.roster).map((pid, i) => { const p = players?.[pid]; const pos = playerPositions(players, pid)[0] ?? ''; return <PlayerRow key={pid} pid={pid} name={playerName(players, pid)} pos={pos} sub={[pos, p?.team ?? 'FA', i >= ACTIVE ? 'outside the top 27' : null].filter(Boolean).join(' · ')} tag={added.has(pid) ? <span className="tag ok-tag"> new here</span> : undefined} value={int(value(pid))} valueLabel="value" />; })}</div>
        </section>
        {gone.length > 0 && <section>
          <div className="sechead"><h2>Not on this roster</h2></div>
          <div className="card">{byVal(gone).map((pid) => { const p = players?.[pid]; const pos = playerPositions(players, pid)[0] ?? ''; return <PlayerRow key={pid} pid={pid} name={playerName(players, pid)} pos={pos} sub={[pos, p?.team ?? 'FA'].join(' · ')} value={int(value(pid))} valueLabel="value" />; })}</div>
        </section>}
      </>}
    </section>
  );
}

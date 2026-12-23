import { liveParams } from '../lib/query';
// Record watch: league, personal and "bad" records this season: who can still reach them and at what pace,
// records just broken, and near misses. Regular season, final games only.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { regularWeeks, teamPeopleLabel, shortLabel } from '../lib/model';
import { better, recordBefore, RECORDS, teamSeasons, type RecordDef, type TeamSeason } from '../lib/recordWatch';
import { usePageTab, useParamKey, useResetParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, vsScore, whole } from '../lib/format';

type Scope = 'league' | 'personal' | 'bad' | 'all';

export default function RecordWatch() {
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'reach', label: 'In reach' }, { key: 'broken', label: 'Just broken' }, { key: 'near', label: 'Near misses' }]);
  const K = useParamKey(); // own names on the record book page, which also hosts Score records
  const reset = useResetParams(K);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(K(k)); else n.set(K(k), v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.type === 'regular' && g.final));
  // on the record book, Season by season can pick All seasons; record watch is one season, so it falls back to the latest
  const want = sp.get('season'); const season = want && seasons.some((s) => s.season === want) ? want : seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const doneW = all.data ? [...new Set(all.data.games.filter((g) => g.season === season && g.type === 'regular' && g.final).map((g) => g.weeks[0]))].sort((a, b) => a - b) : [];
  const lastW = doneW[doneW.length - 1] ?? 0;
  const wk = Math.min(Number(sp.get(K('week')) ?? lastW), lastW);
  const scope = (sp.get(K('scope')) ?? 'all') as Scope;
  const label = (s: string, key: string) => teamPeopleLabel(all.data?.seasons.find((x) => x.season === s)?.teams.find((t) => t.key === key)?.people ?? []);
  const ts = useMemo(() => (all.data ? teamSeasons(all.data.games, label, { season, week: wk }) : []), [all.data, season, wk]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.data || !sd) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  const regW = (s: string) => regularWeeks(all.data!.seasons.find((x) => x.season === s)?.league ?? sd.league);
  const left = Math.max(0, regW(season) - wk);
  const cur = ts.filter((t) => t.season === season);
  const myWho = sd.teams.find((t) => me && t.people.includes(me)) ? teamPeopleLabel(sd.teams.find((t) => me && t.people.includes(me))!.people) : undefined;
  const defs = RECORDS.filter((d) => scope === 'all' || scope === 'personal' || d.group === scope);
  const personal = scope === 'personal' || scope === 'all';
  return (
    <>
      <Head />
      <DataStatus states={[all]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab, week: null })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="Week" value={wk} onChange={(e) => set('week', e.target.value)}>{[...doneW].reverse().map((w) => <option key={w} value={w}>After Week {w}</option>)}</select>
      </div>
      <div className="pp-sel">
        <select aria-label="Records" value={scope} onChange={(e) => set('scope', e.target.value === 'all' ? null : e.target.value)}><option value="all">Everything</option><option value="league">League records</option><option value="personal">Personal bests</option><option value="bad">Bad records</option></select>
        <select aria-label="Games" value="regular" disabled><option value="regular">Regular season</option></select>
      </div>
      {tab === 'reach' && <Reach defs={scope === 'personal' ? [] : defs} ts={ts} cur={cur} season={season} regW={regW} left={left} wk={wk} myWho={myWho} personal={personal} />}
      {tab === 'broken' && <Broken defs={defs} ts={ts} cur={cur} season={season} regW={regW} personal={personal} leagueToo={scope !== 'personal'} />}
      {tab === 'near' && <Near defs={defs} ts={ts} cur={cur} season={season} regW={regW} left={left} personal={personal} leagueToo={scope !== 'personal'} />}
      <p className="muted small">Regular-season games only. Records count seasons before {season}; season totals compare full seasons. Joint teams count under their shared name.</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/records">Records</Link></div><h1>Record watch</h1></div></div>; }

const fmt = (def: RecordDef, v: number) => (def.unit === 'pts' ? whole(v) : String(v));
type P = { ts: TeamSeason[]; cur: TeamSeason[]; season: string; regW: (s: string) => number };

function Reach({ defs, ts, cur, season, regW, left, wk, myWho, personal }: P & { defs: RecordDef[]; left: number; wk: number; myWho?: string; personal: boolean }) {
  const [pace, setPace] = useState<'avg' | 'last4' | 'custom'>('avg');
  const [custom, setCustom] = useState('');
  const [who, setWho] = useState<string | null>(null);
  const [open, setOpen] = useState('pf');
  const [cmp, setCmp] = useState(false);
  const ppg = (t: TeamSeason) => { const xs = pace === 'last4' ? t.weeks.slice(-4) : t.weeks; return pace === 'custom' && custom !== '' ? Number(custom) : xs.reduce((s, w) => s + w.pts, 0) / Math.max(1, xs.length); };
  if (!left) return <><div className="card empty">The {season} regular season is complete after Week {wk}. See Just broken and Near misses.</div></>;
  const pfDef = defs.find((d) => d.id === 'pf' || d.id === 'lowpf');
  const chases = defs.filter((d) => d.kind !== 'game').map((d) => {
    const rec = recordBefore(d, ts, season, regW); if (!rec) return null;
    const rows = cur.map((t) => {
      const now = d.live ? d.live(t) : d.value(t);
      const reach = d.id === 'wins' ? now + left : d.id === 'fewwins' ? now : d.kind === 'streak' ? now + left : d.value(t) + ppg(t) * left;
      const possible = d.dir === 'high' ? reach >= rec.v : d.id === 'fewwins' ? now <= rec.v : reach <= rec.v;
      return { t, now, reach, possible };
    }).filter((r) => r.possible);
    const best = rows.sort((a, b) => (d.dir === 'high' ? b.now - a.now : a.now - b.now))[0];
    return best ? { d, rec, best, rows } : null;
  }).filter(Boolean) as { d: RecordDef; rec: { t: TeamSeason; v: number }; best: { t: TeamSeason; now: number; reach: number }; rows: { t: TeamSeason; now: number }[] }[];
  const main = pfDef ? chases.find((c) => c.d === pfDef) : chases[0];
  const target = main ? (cur.find((t) => t.who === (who ?? myWho)) && main.rows.some((r) => r.t.who === (who ?? myWho)) ? cur.find((t) => t.who === (who ?? myWho))! : main.best.t) : null;
  return (
    <>
      <h2 className="ww-h">{left === 1 ? 'One week left' : `${['', 'One', 'Two', 'Three', 'Four', 'Five'][left] ?? left} weeks left`}</h2>
      {main && target ? (() => {
        const d = main.d; const now = d.value(target); const need = main.rec.v - now; const perWk = need / left; const proj = now + ppg(target) * left; const diff = proj - main.rec.v;
        return (
          <section className="card rw-main">
            <button className="ro-p-h rw-h" onClick={() => setOpen(open === d.id ? '' : d.id)}><b>{d.label}</b><span>{open === d.id ? '▲' : '▼'}</span></button>
            {open === d.id && <div className="ro-p-b">
              <div className="lk-score"><select aria-label="Chaser" value={target.who} onChange={(e) => setWho(e.target.value)}>{main.rows.map((r) => <option key={r.t.who} value={r.t.who}>{r.t.who}</option>)}</select><b>{vsScore(now, main.rec.v)}</b></div>
              <div className="mr-bar"><i style={{ width: `${Math.min(100, (now / main.rec.v) * 100)}%` }} /></div>
              <div className="lk-score"><span>{main.rec.t.who} · {main.rec.t.season}</span><b className="rw-rec">Record {vsScore(main.rec.v, now)}</b></div>
              <div className="lk-cards"><div><span>{d.dir === 'high' ? 'Points to tie' : 'Room left'}</span><b>{margin(Math.abs(need))}</b></div><div><span>{d.dir === 'high' ? 'Per week to beat' : 'Per week to stay under'}</span><b>{margin(Math.abs(perWk))}</b></div></div>
              <div className="rw-pace"><b>Change the pace</b><div className="ww-chips three">{([['avg', 'Season avg'], ['last4', 'Last 4'], ['custom', 'Custom']] as const).map(([k, l]) => <button key={k} className={pace === k ? 'on' : ''} onClick={() => setPace(k)}>{l}</button>)}</div>
                {pace === 'custom' && <label className="small">Points per week <input type="number" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={whole(ppg(target))} /></label>}</div>
              <p className="muted small">At {pace === 'avg' ? 'this season’s average' : pace === 'last4' ? 'the last 4 weeks’' : 'your custom'} pace ({margin(ppg(target))} a week)</p>
              <div className={`ro-share ${(d.dir === 'high' ? diff >= 0 : diff <= 0) ? '' : 'miss'}`}>Projected finish {whole(proj)} · {margin(Math.abs(diff))} points {diff >= 0 ? 'above' : 'below'} the record</div>
              <button className="linkbtn" onClick={() => setCmp(!cmp)}>Compare week by week ›</button>
              {cmp && <div className="card mr-tbl"><div className="mr-row head rw4"><span>Week</span><span>{shortLabel(target.who)}</span><span>{shortLabel(main.rec.t.who)} {main.rec.t.season}</span><span>Gap</span></div>
                {main.rec.t.weeks.map((w, i) => { const a = target.weeks.slice(0, i + 1).reduce((s, x) => s + x.pts, 0), b = main.rec.t.weeks.slice(0, i + 1).reduce((s, x) => s + x.pts, 0); const has = i < target.weeks.length; return <div key={w.week} className="mr-row rw4"><span>{w.week}</span><span>{has ? whole(a) : '—'}</span><span>{whole(b)}</span><span>{has ? `${a - b >= 0 ? '+' : '−'}${margin(Math.abs(a - b))}` : ''}</span></div>; })}</div>}
            </div>}
          </section>);
      })() : <div className="card empty">Nobody can reach a season record from here.</div>}
      <h2 className="ww-h">Other chases</h2>
      <div className="card mr-tbl">
        {chases.filter((c) => c !== main).map((c) => <div key={c.d.id} className="mr-row rw3"><span><b>{c.d.label}</b><small className="muted"> {c.best.t.who}</small></span><span>{c.d.kind === 'streak' ? `${c.best.now} of ${c.rec.v}` : c.d.id === 'wins' ? `${c.best.now} of ${c.rec.v}` : c.d.id === 'fewwins' ? `${c.best.now} (record ${c.rec.v})` : `${fmt(c.d, c.best.now)} of ${fmt(c.d, c.rec.v)}`}</span><span className="small">{c.rows.length} in reach</span></div>)}
        {chases.length <= 1 && <div className="empty">No other records in reach.</div>}
      </div>
      {personal && <Personal ts={ts} cur={cur} season={season} regW={regW} left={left} ppg={ppg} />}
    </>
  );
}

function Personal({ ts, cur, season, regW, left, ppg }: P & { left: number; ppg: (t: TeamSeason) => number }) {
  const defs = RECORDS.filter((d) => ['pf', 'wstreak', 'hi'].includes(d.id));
  const rows = cur.flatMap((t) => defs.map((d) => { const rec = recordBefore(d, ts, season, regW, t.who); if (!rec) return null; const now = d.live ? d.live(t) : d.value(t); const reach = d.kind === 'streak' ? now + left : d.kind === 'game' ? now : d.value(t) + ppg(t) * left; return reach >= rec.v && !(d.kind === 'game') ? { t, d, rec, now, proj: reach } : null; })).filter(Boolean) as { t: TeamSeason; d: RecordDef; rec: { t: TeamSeason; v: number }; now: number; proj: number }[];
  return (
    <>
      <h2 className="ww-h">Personal bests in reach</h2>
      <div className="card mr-tbl">
        {rows.map((r) => <div key={r.t.who + r.d.id} className="mr-row rw3"><span><b>{r.t.who}</b><small className="muted"> {r.d.id === 'pf' ? 'best season' : 'longest win streak'}</small></span><span>{r.d.kind === 'streak' ? `${r.now} of ${r.rec.v}` : `${whole(r.now)} of ${whole(r.rec.v)}`}</span><span className="small">{r.d.kind === 'streak' ? '' : `proj. ${whole(r.proj)}`}</span></div>)}
        {!rows.length && <div className="empty">No personal bests in reach.</div>}
      </div>
    </>
  );
}

function Broken({ defs, ts, cur, season, regW, personal, leagueToo }: P & { defs: RecordDef[]; personal: boolean; leagueToo: boolean }) {
  const out: { label: string; who: string; v: string; was: string; when: string }[] = [];
  const full = (t: TeamSeason) => t.weeks.length >= regW(t.season);
  for (const d of defs) {
    const check = (who?: string) => {
      const rec = recordBefore(d, ts, season, regW, who); if (!rec) return;
      for (const t of cur.filter((x) => !who || x.who === who)) {
        if (d.kind === 'season' && !full(t)) continue;
        if (d.kind === 'game') { for (const w of t.weeks) if (better(d, w.pts, rec.v)) out.push({ label: who ? `Personal best game` : d.label, who: t.who, v: whole(w.pts), was: `${whole(rec.v)} (${rec.t.who === t.who ? '' : rec.t.who + ', '}${rec.t.season})`, when: `Week ${w.week}` }); continue; }
        const v = d.value(t); if (better(d, v, rec.v)) out.push({ label: who ? `Personal best: ${d.label.toLowerCase()}` : d.label, who: t.who, v: fmt(d, v), was: `${fmt(d, rec.v)} (${rec.t.who === t.who ? '' : rec.t.who + ', '}${rec.t.season})`, when: d.kind === 'streak' ? 'this season' : 'full season' });
      }
    };
    if (leagueToo) check();
    if (personal && ['pf', 'hi', 'wstreak'].includes(d.id)) for (const w of new Set(cur.map((t) => t.who))) check(w);
  }
  return (
    <div className="card mr-tbl">
      {out.map((r, i) => <div key={i} className="rw-broke"><b>{r.label}</b><span>{r.who} · <strong>{r.v}</strong> · {r.when}</span><small className="muted">Old mark {r.was}</small></div>)}
      {!out.length && <div className="empty">No records broken in {season} so far.</div>}
    </div>
  );
}

function Near({ defs, ts, cur, season, regW, left, personal, leagueToo }: P & { defs: RecordDef[]; left: number; personal: boolean; leagueToo: boolean }) {
  const out: { label: string; who: string; v: string; rec: string; gap: string }[] = [];
  for (const d of defs) {
    const check = (who?: string) => {
      const rec = recordBefore(d, ts, season, regW, who); if (!rec) return;
      for (const t of cur.filter((x) => !who || x.who === who)) {
        if (d.kind === 'game') { const v = d.value(t); const gap = Math.abs(v - rec.v); if (!better(d, v, rec.v) && gap <= 10 && gap > 0) out.push({ label: who ? 'Personal best game' : d.label, who: t.who, v: whole(v), rec: `${whole(rec.v)} (${rec.t.season})`, gap: `${margin(gap)} short` }); continue; }
        if (left > 0 && d.kind === 'season') continue; // still in play: see In reach
        const v = d.value(t); const gap = Math.abs(v - rec.v);
        const close = d.unit === 'pts' ? gap <= rec.v * 0.03 : gap <= 1;
        if (!better(d, v, rec.v) && close && gap > 0) out.push({ label: who ? `Personal best: ${d.label.toLowerCase()}` : d.label, who: t.who, v: fmt(d, v), rec: `${fmt(d, rec.v)} (${rec.t.season})`, gap: `${d.unit === 'pts' ? margin(gap) : gap} short` });
      }
    };
    if (leagueToo) check();
    if (personal && ['pf', 'hi', 'wstreak'].includes(d.id)) for (const w of new Set(cur.map((t) => t.who))) check(w);
  }
  return (
    <div className="card mr-tbl">
      {out.map((r, i) => <div key={i} className="rw-broke"><b>{r.label}</b><span>{r.who} · <strong>{r.v}</strong> · {r.gap}</span><small className="muted">Record {r.rec}</small></div>)}
      {!out.length && <div className="empty">No near misses in {season} so far.</div>}
      <p className="muted small" style={{ padding: '0 12px' }}>Near miss: within 10 points of a single-game record, or within 3% (or one) of a season record once the season is over.</p>
    </div>
  );
}

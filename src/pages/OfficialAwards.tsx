// Official panel → Awards: record each season's B2 award winners. The site's leaders are offered as the choices
// (ties included); an official ticks the winner (or co-winners) and saves. Saved winners go on trophy shelves,
// the awards panel and the Hall of Fame.
import { useMemo, useState, type ReactNode } from 'react';
import { api, type AwardRow, type AwardWinner } from '../lib/backend';
import { AWARD_NAMES, PLAYER_AWARDS } from '../lib/awardWinners';
import { refreshAwardRows, useAwardRows } from '../lib/useAwardRows';
import { seasonAwards, type Ranked } from '../lib/awards';
import { isRookie } from '../lib/rookie';
import { regularWeeks, teamPeopleLabel, type SeasonData } from '../lib/model';
import { useLeague } from '../lib/context';
import { useAwardExtras } from './awardExtras';
import { useAll, useMoves, usePlayers } from './exploreData';
import { whole, num } from '../lib/format';
import { personName } from '../lib/model';
import { playerName } from '../lib/allData';

/** The rulebook's selection line for each award (B2). */
const HOW: Record<string, string> = {
  MVP: 'Highest-scoring player', 'Manager of the Year': 'Highest-scoring team', 'Most Improved Team': 'Most additional wins and points',
  'Unluckiest Team': 'Most Points Against', 'Trade Maker': 'Most trades', 'Free Agent Acquisition': 'Highest-scoring free agent pickup',
  'Rookie of the Year': 'Highest-scoring draft pick', 'Playoff MVP': 'Highest-scoring playoff player',
};
interface Choice { key: string; rank: number; label: string; value: string; winner: AwardWinner }

function useChoices(season: string | undefined) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers(); const { nfl } = useLeague();
  const X = useAwardExtras(season ?? '');
  return useMemo(() => {
    const out: Record<string, Choice[] | string> = {};
    const sd = all.data?.seasons.find((s) => s.season === season);
    if (!all.data || !sd) return { out, sd: undefined as SeasonData | undefined };
    const nflSeason = nfl.data?.league_season ?? nfl.data?.season;
    const wr = moves.data?.wr.filter((w) => w.season === season) ?? [];
    const prev = all.data.seasons.find((s) => s.season === String(Number(season) - 1));
    const aw = seasonAwards({ season: sd.season, sd, prev, games: all.data.games, regW: regularWeeks(sd.league), wr: moves.data?.wr ?? [], events: moves.data?.events ?? [], hasPP: wr.some((w) => Object.keys(w.pp).length), isRookie: (pid) => isRookie(players.data?.[pid], sd.season, nflSeason), posOf: X.posOf, tradeValue: X.tradeValue });
    const team = (rid: number) => sd.teams.find((t) => t.rosterId === rid);
    const pname = (pid: string) => playerName(players.data, pid);
    const player = (r: Ranked<{ pid: string; team: number; pts: number }>[]) => r.map((e): Choice => {
      const t = team(e.x.team);
      return { key: `${e.x.pid}`, rank: e.rank, label: `${pname(e.x.pid)} (${t ? teamPeopleLabel(t.people) : `roster ${e.x.team}`})`, value: `${num(e.x.pts)} pts`, winner: { people: t?.people ?? [], player_id: e.x.pid, player: pname(e.x.pid), team: t?.teamName } };
    });
    const teamC = <T,>(r: Ranked<T>[], rid: (x: T) => number, value: (x: T) => string) => r.map((e): Choice => {
      const t = team(rid(e.x));
      return { key: String(rid(e.x)), rank: e.rank, label: t ? teamPeopleLabel(t.people) : `Roster ${rid(e.x)}`, value: value(e.x), winner: { people: t?.people ?? [], team: t?.teamName } };
    });
    const need = (r: unknown[], why: string) => (r.length ? null : why);
    out.MVP = need(aw.mvp, 'Needs player points from Sleeper') ?? player(aw.mvp);
    out['Manager of the Year'] = teamC(aw.moty, (x) => x.t.rosterId, (x) => `${whole(x.pf)} PF`);
    out['Most Improved Team'] = need(aw.improved, 'No earlier season to compare') ?? teamC(aw.improved, (x) => x.t.rosterId, (x) => `${x.dw >= 0 ? '+' : ''}${x.dw} wins, ${x.dpf >= 0 ? '+' : ''}${whole(x.dpf)} PF`);
    out['Unluckiest Team'] = teamC(aw.unlucky, (x) => x.t.rosterId, (x) => `${whole(x.pa)} PA`);
    out['Trade Maker'] = !moves.data ? 'Loading transactions…' : need(aw.tradeMaker, 'No trades recorded') ?? teamC(aw.tradeMaker, (x) => x.rosterId, (x) => `${x.trades} trade${x.trades === 1 ? '' : 's'}${x.value != null ? `, ${whole(x.value)} in value` : ''}`);
    out['Free Agent Acquisition'] = need(aw.freeAgent, 'Needs transactions and player points') ?? player(aw.freeAgent);
    out['Rookie of the Year'] = need(aw.rookie, 'No drafted rookies with points yet') ?? player(aw.rookie);
    out['Playoff MVP'] = need(aw.playoffMvp, 'Needs playoff player points') ?? player(aw.playoffMvp);
    return { out, sd };
  }, [all.data, moves.data, players.data, nfl.data, season, X]);
}

const who = (w: AwardWinner) => `${w.player ? `${w.player} · ` : ''}${w.people.map((p) => personName(p as never)).join(' & ') || w.team || '—'}`;

export default function OfficialAwards() {
  const all = useAll();
  const rows = useAwardRows();
  const seasons = all.data?.seasons.map((s) => s.season) ?? [];
  const [season, setSeason] = useState<string>();
  const s = season ?? seasons[0];
  const { out, sd } = useChoices(s);
  const [open, setOpen] = useState<string | null>(null);
  if (!all.data) return <section className="card pad"><h3>Award winners (B2)</h3><div className="empty">Loading seasons from Sleeper…</div></section>;
  return (
    <section className="card pad" style={{ marginBottom: 12 }}>
      <div className="sechead" style={{ margin: 0 }}><h3>Award winners (B2)</h3>
        <label className="small">Season <select value={s} onChange={(e) => { setSeason(e.target.value); setOpen(null); }}>{seasons.map((x) => <option key={x}>{x}</option>)}</select></label>
      </div>
      <p className="muted small" style={{ marginTop: 4 }}>The choices are the site’s leaders by the B2 wording, ties included. Tick the winner, or more than one for a shared award, and save. Saved winners show on trophy shelves, the awards panel and the Hall of Fame.</p>
      <div className="aw-admin">
        {AWARD_NAMES.map((a) => {
          const row = rows.find((r) => r.season === s && r.award === a);
          return <div key={a} className="aw-admin-row">
            <div className="aw-admin-h">
              <div><b>{a}</b> <span className="muted small">{HOW[a]}</span></div>
              <div className="aw-admin-now">{row ? <><span className="tag aw-off"> Official</span> {row.winners.map(who).join(' and ')}</> : <span className="muted">Not recorded</span>}</div>
              <button className="chip" aria-expanded={open === a} onClick={() => setOpen(open === a ? null : a)}>{open === a ? 'Close' : row ? 'Change' : 'Record'}</button>
            </div>
            {open === a && sd && <Editor key={`${s}-${a}`} season={s!} award={a} sd={sd} choices={out[a]} row={row} done={() => setOpen(null)} />}
          </div>;
        })}
      </div>
    </section>
  );
}

function Editor({ season, award, sd, choices, row, done }: { season: string; award: string; sd: SeasonData; choices: Choice[] | string | undefined; row?: AwardRow; done: () => void }) {
  const list = Array.isArray(choices) ? choices : [];
  const startKeys = row ? list.filter((c) => row.winners.some((w) => (w.player_id ? w.player_id === c.winner.player_id : w.people.join() === c.winner.people.join()))).map((c) => c.key) : [];
  const [picked, setPicked] = useState<string[]>(startKeys);
  const [other, setOther] = useState<{ rid: string; player: string } | null>(row && !startKeys.length ? { rid: String(sd.teams.find((t) => t.people.join() === row.winners[0]?.people.join())?.rosterId ?? ''), player: row.winners[0]?.player ?? '' } : null);
  const [note, setNote] = useState(row?.note ?? '');
  const [msg, setMsg] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const isPlayer = PLAYER_AWARDS.has(award);
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const winners = (): AwardWinner[] => {
    const chosen = list.filter((c) => picked.includes(c.key)).map((c) => c.winner);
    if (other?.rid) { const t = sd.teams.find((x) => String(x.rosterId) === other.rid); if (t) chosen.push({ people: t.people, team: t.teamName, ...(isPlayer && other.player.trim() ? { player: other.player.trim() } : {}) }); }
    return chosen;
  };
  const save = async (w: AwardWinner[]) => {
    setBusy(true); setMsg(null);
    try { await api.setAward(season, award, w, note.trim() || null); refreshAwardRows(); done(); }
    catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  const lead = list.filter((c) => c.rank === 1).map((c) => c.key);
  return (
    <div className="aw-admin-edit">
      {typeof choices === 'string' && <p className="muted small">{choices}. You can still record a winner below.</p>}
      {list.length > 0 && <>
        <div className="chips" style={{ margin: '4px 0 6px' }}><button className="chip" onClick={() => setPicked(lead)}>Use the site’s leader{lead.length > 1 ? 's (tied)' : ''}</button></div>
        <ul className="aw-choices">{list.map((c) => <li key={c.key}><label><input type="checkbox" checked={picked.includes(c.key)} onChange={() => toggle(c.key)} /> <span className="muted">{c.rank}.</span> {c.label} <span className="muted">· {c.value}</span></label></li>)}</ul>
      </>}
      {other ? <div className="aw-other">
        <label className="small">Team <select value={other.rid} onChange={(e) => setOther({ ...other, rid: e.target.value })}><option value="">Choose…</option>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)} · {t.teamName}</option>)}</select></label>
        {isPlayer && <label className="small">Player <input value={other.player} onChange={(e) => setOther({ ...other, player: e.target.value })} placeholder="Name" maxLength={60} /></label>}
        <button className="linkbtn small" onClick={() => setOther(null)}>Remove</button>
      </div> : <button className="linkbtn small" onClick={() => setOther({ rid: '', player: '' })}>Someone not listed</button>}
      <label className="small" style={{ display: 'block', marginTop: 8 }}>Note (optional) <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="For example: tie broken by points" style={{ width: '100%' }} /></label>
      {msg && <div className="notice" role="status" style={{ marginTop: 8 }}>{msg}</div>}
      <div className="chips" style={{ marginTop: 8 }}>
        <button className="chip on" disabled={busy || !winners().length} onClick={() => save(winners())}>{busy ? 'Saving…' : 'Save winner'}</button>
        {row && <button className="chip" disabled={busy} onClick={() => save([])}>Clear this award</button>}
      </div>
    </div>
  );
}

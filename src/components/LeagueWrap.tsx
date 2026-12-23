// League Wrap: the week's story lines from the stats pages, on the weekly recap.
// Each line appears only when the week has a real case for it.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDamage } from '../pages/damageData';
import { carryRows } from '../lib/carry';
import { memoOn } from '../lib/memo';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam } from '../lib/model';
import { margin, whole } from '../lib/format';
import { mPeople, mShort, useInjuries, useNemeses } from '../lib/gmData';

export function LeagueWrap({ season, week }: { season: string; week: number }) {
  const { all, players, events } = useDamage();
  const [copied, setCopied] = useState(false), tax = useInjuries().data, nem = useNemeses().data;
  const lines = useMemo(() => {
    if (!events || !all.data || !players.data) return [];
    const wk = events.filter((e) => e.season === season && e.weeks.includes(week));
    const out: { k: string; title: string; text: string; to: string }[] = [];
    const hb = [...wk].sort((a, b) => b.heartbreak - a.heartbreak)[0];
    if (hb && hb.heartbreak >= 20) out.push({ k: 'hb', title: 'Heartbreak of the week', text: `${shortTeam(hb.loser.people)} lost to ${shortTeam(hb.winner.people)} by ${margin(hb.margin)}${hb.reasons[0] ? ` (${hb.reasons[0].label.toLowerCase()})` : ''}.`, to: `/explore/heartbreak?season=${season}` });
    const v = [...wk].sort((a, b) => b.villain - a.villain)[0];
    if (v && v.villain >= 10 && v.id !== hb?.id) out.push({ k: 'v', title: 'Villain of the week', text: `${shortTeam(v.winner.people)} beat ${shortTeam(v.loser.people)}${v.reasons.find((r) => r.tag !== 'margin1' && r.tag !== 'margin5' && r.tag !== 'margin10') ? `: ${v.reasons.find((r) => !r.tag.startsWith('margin'))!.label.toLowerCase()}` : ''}.`, to: `/explore/heartbreak?tab=villains&season=${season}` });
    else if (v && v.villain >= 10) out.push({ k: 'v', title: 'Villain of the week', text: `${shortTeam(v.winner.people)} was the one who did it.`, to: `/explore/heartbreak?tab=villains&season=${season}` });
    const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players.data, p));
    const rows = memoOn([all.data, players.data], 'carry', () => carryRows(all.data!.games, all.data!.raw, (s) => all.data!.seasons.find((x) => x.season === s)?.league.roster_positions ?? [], posOf));
    const best = rows.filter((r) => r.season === season).flatMap((r) => r.weeks.filter((w) => w.week === week).map((w) => ({ r, w, over: w.pts - w.repl }))).sort((a, b) => b.over - a.over)[0];
    if (best && best.over > 0) out.push({ k: 'carry', title: 'Carry game of the week', text: `${playerName(players.data, best.r.pid)} scored ${whole(best.w.pts)} for ${shortTeam(best.r.people)}, ${whole(best.over)} more than the best bench option.`, to: `/explore/analytics?tab=carry&season=${season}` });
    const bench = wk.filter((e) => e.bench && e.bench.opt > e.winner.points).sort((a, b) => b.bench!.opt - b.winner.points - (a.bench!.opt - a.winner.points))[0];
    if (bench) out.push({ k: 'bench', title: 'Left it on the bench', text: `${shortTeam(bench.loser.people)} had a lineup worth ${whole(bench.bench!.opt)} on the roster and lost with ${whole(bench.loser.points)}.`, to: `/explore/report` });
    const fp = wk.filter((e) => e.former && e.former.pts >= 15).sort((a, b) => b.former!.pts - a.former!.pts)[0];
    if (fp) out.push({ k: 'former', title: 'Revenge game', text: `${playerName(players.data, fp.former!.pid)}, a former ${shortTeam(fp.loser.people)} player, scored ${whole(fp.former!.pts)} against them.`, to: `/explore/movement?tab=revolving` });
    // what a healthy lineup would have changed, and a nemesis doing it again
    const S = tax?.seasons.find((x) => x.season === season), flip = S?.teams.flatMap((t) => t.weeks.filter((w) => w.w === week && w.won === false && w.would?.[1] && w.out.length).map((w) => ({ t, w }))).sort((a, b) => b.w.cost - a.w.cost)[0];
    if (flip) out.push({ k: 'hurt', title: 'Lost to the injury report', text: `Healthy, ${mShort(flip.t.m)} most likely wins. Out: ${flip.w.out.map((p) => playerName(players.data, p)).join(', ')}.`, to: `/team/${season}/${flip.t.rid}?tab=injuries` });
    const again = nem?.teams.flatMap((t) => t.list.flatMap((x) => x.meets.filter((y) => y.season === season && y.week === week && y.decided && x.n >= 3).map((y) => ({ t, x, y })))).sort((a, b) => b.x.score - a.x.score)[0];
    if (again) out.push({ k: 'nem', title: 'Nemesis strikes again', text: `${playerName(players.data, again.x.pid)} scored ${whole(again.y.pts)} against ${mShort(again.t.m)}, more than enough to decide it. In ${again.x.n} meetings he averages ${whole(again.x.avg)}.`, to: `/explore/heartbreak?tab=nem-against&who=${mPeople(again.t.m)[0]}` });
    return out;
  }, [events, all.data, players.data, season, week, tax, nem]);
  if (!lines.length) return null;
  const share = () => {
    const text = `GLDL League Wrap, ${season} Week ${week}\n` + lines.map((l) => `${l.title}: ${l.text}`).join('\n') + `\n${location.origin}${location.pathname}#/explore/recap?season=${season}&week=${week}`;
    navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {});
  };
  return (
    <section className="card wrap-card" id="wrap">
      <div className="sechead" style={{ marginTop: 0 }}><h2>League Wrap</h2><button className="chip" onClick={share}>{copied ? 'Copied' : 'Copy for the group chat'}</button></div>
      {lines.map((l) => <Link key={l.k} to={l.to} className="fy-item"><b>{l.title}</b><span>{l.text}</span><em>›</em></Link>)}
    </section>
  );
}

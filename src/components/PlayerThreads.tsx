// The most surprising things in a player's GLDL history, each a line that opens the evidence further down his page:
// who let him go, who he keeps beating, what his injuries cost.
import { useInjuries, useNemeses, useRegrets, mShort } from '../lib/gmData';
import { ROLE, isNemesis, type Role } from '../lib/nemesis';
import { jumpTo } from './JumpCards';
import { plural, rate } from '../lib/format';
import { pw } from '../lib/pronoun';

export function PlayerThreads({ pid }: { pid: string }) {
  const R = useRegrets(), N = useNemeses(), J = useInjuries(), W = pw(pid), out: { key: string; to: string; text: string }[] = [];
  const r = (R.data?.list ?? []).filter((x) => x.pid === pid && ['trade', 'cut', 'keeper'].includes(x.type)).sort((a, b) => b.score - a.score)[0]; if (r && r.score >= 30) out.push({ key: 'r', to: 'regret', text: `${mShort(r.m)} ${r.type === 'trade' ? 'traded' : 'cut'} ${W.him}${r.type === 'trade' ? ' away' : ''} in ${new Date(r.ts).getUTCFullYear()}${r.score >= 60 ? ', one of the most expensive goodbyes in league history' : ' and has missed him since'}.` });
  const n = (N.data?.teams ?? []).flatMap((t) => { const x = t.list.find((y) => y.pid === pid); return x && isNemesis(x) ? [{ t, x }] : []; }).sort((a, b) => b.x.score - a.x.score)[0], top = n && N.data!.teams.find((t) => t.m === n.t.m)!.list[0].pid === pid, role = n && (Object.entries(n.t.roles) as [Role, string][]).find(([, p]) => p === pid)?.[0];
  if (n) out.push({ key: 'n', to: 'nemesis', text: top ? `${W.He}’s ${mShort(n.t.m)}’s nemesis: ${rate(n.x.avg)} points a game in ${plural(n.x.n, 'meeting')}${n.x.outs ? `, ${plural(n.x.outs, 'playoff exit')} included` : ''}.` : `${W.He} has made a habit of hurting ${mShort(n.t.m)}${role ? `, who knows him as ${ROLE[role].name.replace('The ', 'the ')}` : ''}: ${rate(n.x.avg)} points a game in ${plural(n.x.n, 'meeting')}.` });
  const sp = (J.data?.seasons ?? []).flatMap((S) => S.teams.flatMap((t) => t.spells.filter((s) => s.pid === pid).map((s) => ({ S, t, s })))).sort((a, b) => b.s.cost - a.s.cost)[0]; if (sp && sp.s.cost >= 15) out.push({ key: 'i', to: 'hurt', text: `Losing ${W.him} in ${sp.S.season} cost ${mShort(sp.t.m)} about ${Math.round(sp.s.cost)} points, even after replacements.` });
  if (!out.length) return null;
  return <section className="thr">{out.map((x) => <button key={x.key} type="button" onClick={() => jumpTo(x.to)}>{x.text}</button>)}</section>;
}

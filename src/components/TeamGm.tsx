// A manager's decisions on his team page: the grades at a glance, the one that got away, and the way into the rest.
import { Link } from 'react-router-dom';
import { usePlayers } from '../pages/exploreData';
import { playerName } from '../lib/allData';
import { mKey, mShort, useGm, useRebuilt, useRegrets } from '../lib/gmData';
import { GRADES } from '../lib/gm';
import { GRADE_SHORT, gradeLine } from '../lib/gmText';
import { regretLine } from './Regrets';
import { Letter } from './Calls';
import { Skeleton } from './kit';
import { ordinal } from '../lib/format';

export function TeamGm({ people, brief }: { people: string[]; /** the grades alone: his team page has the rest */ brief?: boolean }) {
  const m = mKey(people), gm = useGm(), R = useRegrets(), B = useRebuilt(), P = usePlayers(), row = gm.data?.managers.find((x) => x.m === m), g = row?.grades.find((x) => x.key === 'overall'), who = people[0], name = (p: string) => playerName(P.data, p);
  if (!row) return gm.loading ? <Skeleton rows={3} /> : null;
  const top = R.data?.list.filter((x) => x.m === m && x.type !== 'draft' && x.type !== 'wire')[0] ?? R.data?.list.find((x) => x.m === m), b = B.data?.teams.find((x) => x.m === m), tot = (x: { value: number; capital: number }) => x.value + x.capital;
  return (
    <>
      <Link className="gmh link" to={`/explore/report?who=${who}`}>{g ? <Letter l={g.letter} size="lg" /> : <span className="gmh-none">Not enough moves yet</span>}<div className="gmh-n"><b>The Perfect GM</b><span>{g ? `${ordinal(g.rank)} of ${g.of} managers in league history` : ''}</span></div><span aria-hidden="true">›</span><p>{gradeLine(g, mShort(m))}</p></Link>
      <div className="tg-g">{GRADES.map((k) => { const x = row.grades.find((y) => y.key === k); return <Link key={k} to={`/explore/report?who=${who}`}>{x ? <Letter l={x.letter} size="sm" /> : <span className="muted">—</span>}<span>{GRADE_SHORT[k]}</span></Link>; })}</div>
      {!brief && top && <Link className="card pad lookb" to={`/explore/report?who=${who}&tab=away`}><span>The one that got away</span><b>{name(top.pid)}</b><p>{regretLine(top, name)}</p></Link>}
      {!brief && b && <Link className="card pad lookb" to={`/explore/report?who=${who}&tab=rebuilt`}><span>With better decisions</span><b>{Math.round(((tot(b.fair) - tot(b.real)) / Math.max(1, tot(b.real))) * 100) > 4 ? `A roster worth ${Math.round((tot(b.fair) / Math.max(1, tot(b.real)) - 1) * 100)}% more` : 'About the roster he has'}</b><p>Rebuilt from only what was known each day. Perfect hindsight builds one worth {(tot(b.hind) / Math.max(1, tot(b.real))).toFixed(1)} times as much.</p></Link>}
    </>
  );
}

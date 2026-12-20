import { useMemo, useState } from 'react';
import { BASE, BONUS, exactOdds } from '../lib/lottery';

// Interactive explainers attached to rules F1, F2, G1 and G2 of the current rulebook.
// They illustrate the written rule; the written rule is what governs.

export function RuleVisual({ id }: { id: string }) {
  if (id === 'F1' || id === 'F2') return <BracketVisual focus={id === 'F2' ? 'losers' : 'champ'} />;
  if (id === 'G1') return <LotteryVisual />;
  if (id === 'G2') return <DraftOrderVisual />;
  return null;
}

type Seed = 'D1-1' | 'D1-2' | 'D1-3' | 'D1-4' | 'D1-5' | 'D2-1' | 'D2-2' | 'D2-3' | 'D2-4' | 'D2-5';
const PATHS: Record<string, { steps: string[]; note: string }> = {
  '1': { steps: ['bye', 'sf', 'ch', 'p3'], note: 'Division winners skip Week 15. Win the semifinal for the Championship; lose it and play for third.' },
  '2': { steps: ['wc', 'sf', 'ch', 'p3', 'p5'], note: 'Seeds 2 and 3 meet in the Wild Card. Win and face your division’s No. 1; lose and play the fifth-place game.' },
  '3': { steps: ['wc', 'sf', 'ch', 'p3', 'p5'], note: 'Same path as the No. 2 seed, from the other side of the Wild Card.' },
  '4': { steps: ['ob', 'p7', 'tb'], note: 'Seeds 4 and 5 open the losers bracket. Win and play for seventh (two bonus lottery entries for 7th, one for 8th); lose and you’re in the Toilet Bowl Final.' },
  '5': { steps: ['ob', 'p7', 'tb'], note: 'Same as the No. 4 seed. The Toilet Bowl Final loser finishes tenth and owes the punishment.' },
};
const BOX: Record<string, { week: string; title: string; sub: string; cls?: string }> = {
  bye: { week: 'Week 15', title: 'First-round bye', sub: 'No. 1 seeds rest' },
  wc: { week: 'Week 15', title: 'Wild Card', sub: 'No. 2 vs No. 3 in each division' },
  ob: { week: 'Week 15', title: 'Toilet Bowl opening round', sub: 'No. 4 vs No. 5 in each division', cls: 'rv-tb' },
  sf: { week: 'Week 16', title: 'Semifinal', sub: 'No. 1 vs the Wild Card winner, per division' },
  p5: { week: 'Week 16', title: 'Fifth-place game', sub: 'Wild Card losers · doesn’t change draft order' },
  p7: { week: 'Week 16', title: 'Seventh-place game', sub: 'Opening-round winners · decides 7th and 8th', cls: 'rv-tb' },
  tb: { week: 'Week 16', title: 'Toilet Bowl Final', sub: 'Opening-round losers · decides 9th and 10th', cls: 'rv-tb' },
  ch: { week: 'Week 17', title: 'Championship', sub: 'Semifinal winners · decides 1st and 2nd', cls: 'gold' },
  p3: { week: 'Week 17', title: 'Third-place game', sub: 'Semifinal losers · decides 3rd and 4th' },
};

function BracketVisual({ focus }: { focus: 'champ' | 'losers' }) {
  const [sel, setSel] = useState<Seed | null>(focus === 'losers' ? 'D1-4' : 'D1-2');
  const seedNo = sel ? sel.split('-')[1] : null;
  const path = seedNo ? PATHS[seedNo] : null;
  const cols: [string, string[]][] = [['Week 15', ['bye', 'wc', 'ob']], ['Week 16', ['sf', 'p5', 'p7', 'tb']], ['Week 17', ['ch', 'p3']]];
  return (
    <div className="rv card pad">
      <div className="eyebrow">Interactive · tap a seed to see its path</div>
      <div className="rv-seeds">
        {(['D1', 'D2'] as const).map((d) => (
          <div key={d}><div className="muted small">{d === 'D1' ? 'Division 1' : 'Division 2'}</div>
            <div className="chips">{[1, 2, 3, 4, 5].map((n) => { const k = `${d}-${n}` as Seed; return <button key={k} className={`chip ${sel === k ? 'on' : ''} ${n <= 3 ? '' : 'tbchip'}`} aria-pressed={sel === k} onClick={() => setSel(k)}>No. {n}</button>; })}</div>
          </div>
        ))}
      </div>
      <div className="rv-cols">
        {cols.map(([w, ids]) => (
          <div key={w} className="rv-col"><div className="eyebrow">{w}</div>
            {ids.map((id) => { const b = BOX[id]; const on = path?.steps.includes(id); return (
              <div key={id} className={`rv-box ${b.cls ?? ''} ${on ? 'on' : path ? 'dim' : ''}`}><b>{b.title}</b><span>{b.sub}</span></div>
            ); })}
          </div>
        ))}
      </div>
      {path && <p className="small" style={{ margin: '8px 0 0' }}><b>{sel!.startsWith('D1') ? 'Division 1' : 'Division 2'} No. {seedNo}:</b> {path.note}</p>}
      <p className="muted small" style={{ margin: '4px 0 0' }}>Top three in each division make the championship bracket; Nos. 4 and 5 go to the losers bracket. Teams stay in their division until Week 17, except the fifth-place game. Ties go to the higher seed (F3).</p>
    </div>
  );
}

function LotteryVisual() {
  const teams = ['7th', '8th', '9th', '10th'];
  const [finish, setFinish] = useState<number[]>([7, 8, 9, 10]); // losers-bracket finish for the team ranked 7th..10th
  const [traded, setTraded] = useState<boolean[]>([false, false, false, false]);
  const rows = teams.map((t, i) => { const base = BASE[i]; const bonus = traded[i] ? 0 : BONUS[finish[i]] ?? 0; return { id: t, base, bonus, entries: base + bonus }; });
  const odds = useMemo(() => exactOdds(rows.map((r) => ({ pick_id: r.id, entries: r.entries }))), [rows.map((r) => r.entries).join()]);
  const total = rows.reduce((s, r) => s + r.entries, 0);
  const setF = (i: number, v: number) => { const n = [...finish]; const j = n.indexOf(v); n[j] = n[i]; n[i] = v; setFinish(n); };
  return (
    <div className="rv card pad">
      <div className="eyebrow">Interactive · try different finishes</div>
      <p className="small" style={{ marginTop: 2 }}>Rank is the regular-season rank among the four lottery teams; losers finish is 7th–10th, where 9th is the Toilet Bowl winner and 10th the loser. Base entries come from the regular-season rank. Bonus entries come from where that team actually finished in the losers bracket. Change a finish or mark a pick as traded and watch the odds move.</p>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>Rank</th><th>Losers finish</th><th>Traded</th><th className="num">Base</th><th className="num">Bonus</th><th className="num">Entries</th><th className="num">1.01</th><th className="num">Top 4</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={r.id}>
            <td><b>{r.id}</b></td>
            <td><select aria-label={`Losers bracket finish for the team ranked ${r.id}`} value={finish[i]} onChange={(e) => setF(i, Number(e.target.value))}>{[7, 8, 9, 10].map((f) => <option key={f} value={f}>{f}th</option>)}</select></td>
            <td><input type="checkbox" aria-label={`Pick of the team ranked ${r.id} was traded`} checked={traded[i]} onChange={(e) => setTraded(traded.map((x, j) => (j === i ? e.target.checked : x)))} /></td>
            <td className="num">{r.base}</td>
            <td className="num">{traded[i] ? <span className="muted" title="Traded pick · Base entries only">none</span> : `+${r.bonus}`}</td>
            <td className="num"><b>{r.entries}</b></td>
            <td className="num">{(odds[r.id][0] * 100).toFixed(1)}%</td>
            <td className="num">{(odds[r.id].reduce((s, x) => s + x, 0) * 100).toFixed(0)}%</td>
          </tr>
        ))}</tbody>
      </table></div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>{total} entries in the pool. Picks 1.01–1.04 are drawn one at a time; after each draw, that pick’s remaining entries leave the pool. A traded pick keeps its base entries and can’t earn a bonus (“Traded pick · Base entries only”). With four lottery teams every one lands in the top four; the draw decides the order.</p>
    </div>
  );
}

function DraftOrderVisual() {
  const r1: { pick: string; who: string; cls: string }[] = [
    ...['1.01', '1.02', '1.03', '1.04'].map((p) => ({ pick: p, who: 'Lottery', cls: 'lot' })),
    { pick: '1.05', who: 'Wild Card loser (worse record)', cls: 'wc' }, { pick: '1.06', who: 'Wild Card loser (better record)', cls: 'wc' },
    { pick: '1.07', who: 'Fourth place', cls: 'semi' }, { pick: '1.08', who: 'Third place', cls: 'semi' },
    { pick: '1.09', who: 'Runner-up', cls: 'fin' }, { pick: '1.10', who: 'Champion', cls: 'fin' },
  ];
  const later = ['10th place', '9th place', '8th place', '7th place', 'Wild Card loser (worse record)', 'Wild Card loser (better record)', '4th place', '3rd place', '2nd place', '1st place'];
  return (
    <div className="rv card pad">
      <div className="eyebrow">How round 1 is filled</div>
      <div className="rv-order">{r1.map((x) => <div key={x.pick} className={`rv-pick ${x.cls}`}><b className="mono">{x.pick}</b><span>{x.who}</span></div>)}</div>
      <div className="eyebrow" style={{ marginTop: 10 }}>Rounds 2–7 · reverse final placement</div>
      <div className="rv-order">{later.map((p, i) => <div key={p} className="rv-pick plain"><b className="mono">x.{String(i + 1).padStart(2, '0')}</b><span>{p}</span></div>)}</div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>The two Wild Card losers are ordered by regular-season record in every round, whatever happens in the fifth-place game. Traded picks go to whoever owns them now; the slot doesn’t change.</p>
    </div>
  );
}

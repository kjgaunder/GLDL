import { useMemo, useState } from 'react';
import { BASE, BONUS, exactOdds } from '../lib/lottery';

// Interactive explainers attached to rules F1, F2, G1 and G2 of the current rulebook.
// They illustrate the written rule; the written rule is what governs.

export function RuleVisual({ id }: { id: string }) {
  if (id === 'F1' || id === 'F2') return <BracketVisual focus={id === 'F2' ? 'losers' : 'champ'} />;
  if (id === 'G1') return <LotteryVisual />;
  if (id === 'G2') return <DraftOrderVisual />;
  if (id === 'C2') return <ScheduleVisual />;
  if (id === 'C4') return <TiebreakVisual />;
  if (id === 'D1') return <RosterVisual />;
  if (id === 'D3') return <LineupVisual />;
  if (id === 'F4') return <PayoutVisual />;
  if (id === 'B3') return <PunishmentVisual />;
  if (id === 'H1' || id === 'H2') return <ScoringVisual />;
  if (id === 'I3') return <AllowedVisual />;
  if (id === 'E1' || id === 'E2') return <SeasonWindowVisual />;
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

function ScheduleVisual() {
  const parts: [string, number, string][] = [['Division opponents (4 × 2)', 8, 'var(--blue-2)'], ['Rival (× 2)', 2, 'var(--gold)'], ['Other division (4 × 1)', 4, '#7a8fa3']];
  return (
    <div className="rv card pad">
      <div className="eyebrow">The 14 games</div>
      <div className="rv-stack">{parts.map(([l, n, c]) => <span key={l} style={{ flex: n, background: c }}>{n}</span>)}</div>
      <div className="lo-legend" style={{ marginTop: 6 }}>{parts.map(([l, , c]) => <span key={l}><i style={{ background: c }} />{l}</span>)}</div>
      <p className="muted small" style={{ margin: 0 }}>Week 1 is always the first rivalry game. Rivals change every year by last season's division seeds. At least three weeks separate any two meetings. <a href="#/rivals">See this year's rivals ›</a></p>
    </div>
  );
}

function TiebreakVisual() {
  const steps = ['Win %', 'Head-to-head among the tied teams', 'Points For', 'Points Against', 'Coin flip'];
  return (
    <div className="rv card pad">
      <div className="eyebrow">Tiebreak ladder · stop at the first step that separates</div>
      <div className="rv-steps">{steps.map((t, i) => <div key={t} className="rv-step"><b className="mono">{i === 0 ? '=' : i}</b><span>{t}</span></div>)}</div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>With three or more tied, once one team separates, start over at head-to-head for the rest.</p>
    </div>
  );
}

function RosterVisual() {
  const cells: [string, number, string][] = [['Active roster', 27, 'var(--blue-2)'], ['IR', 4, '#7a8fa3']];
  return (
    <div className="rv card pad">
      <div className="eyebrow">Roster spots</div>
      <div className="rv-dots">{cells.flatMap(([l, n, c]) => Array.from({ length: n }, (_, i) => <i key={l + i} style={{ background: c }} title={l} />))}</div>
      <div className="lo-legend" style={{ marginTop: 6 }}>{cells.map(([l, n, c]) => <span key={l}><i style={{ background: c }} />{l} · {n}</span>)}</div>
      <div className="rv-limits">{[['QB', 5], ['K', 3], ['DEF', 3]].map(([p, n]) => <div key={p}><span className={`pos ${p}`}>{p}</span><b>max {n}</b></div>)}<div><span className="muted small">RB · WR · TE</span><b>no limit</b></div></div>
      <p className="muted small" style={{ margin: 0 }}>Limits count the active roster only. IR qualifies: Out, NA, DNR/Holdout, Doubtful. Not Suspended.</p>
    </div>
  );
}

function LineupVisual() {
  const slots: [string, string][] = [['QB', 'QB'], ['RB', 'RB'], ['WR', 'WR'], ['TE', 'TE'], ['FLEX', 'WRT'], ['FLEX', 'WRT'], ['FLEX', 'WRT'], ['FLEX', 'WRT'], ['SUPER_FLEX', 'WRTQ'], ['K', 'K'], ['DEF', 'DEF']];
  return (
    <div className="rv card pad">
      <div className="eyebrow">Your 11 starters</div>
      <div className="rv-lineup">{slots.map(([c, l], i) => <span key={i} className={`pos ${c}`}>{l}</span>)}</div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>WRT = RB, WR or TE. WRTQ (Superflex) also takes a QB, so most teams start two QBs.</p>
    </div>
  );
}

function PayoutVisual() {
  const p: [string, number][] = [['Champion', 875], ['Runner-up', 250], ['Third place', 125]];
  return (
    <div className="rv card pad">
      <div className="eyebrow">$1,250 prize pool</div>
      {p.map(([l, v]) => <div key={l} className="rv-pay"><span>{l}</span><span className="rv-paybar"><i style={{ width: `${(v / 875) * 100}%` }} /></span><b className="mono">${v} · {Math.round((v / 1250) * 100)}%</b></div>)}
      <p className="muted small" style={{ margin: '6px 0 0' }}>Ten teams pay $125 at the meeting. Paid within two weeks of the Championship.</p>
    </div>
  );
}

function PunishmentVisual() {
  const steps: [string, string][] = [['Reveal', 'Every proposal is shown. No repeats of past punishments.'], ['Round 1', 'Three votes each. Top three advance.'], ['Round 2', 'One vote each. Most votes is out.'], ['Round 3', 'Each finalist gets an NFL team. CPU vs. CPU Madden decides.'], ['Due June 30', 'The 10th-place team completes it, or is removed.']];
  return (
    <div className="rv card pad">
      <div className="eyebrow">How the punishment is picked</div>
      <div className="rv-flow">{steps.map(([t, d], i) => <div key={t} className="rv-fstep"><b>{i + 1}. {t}</b><span>{d}</span></div>)}</div>
    </div>
  );
}

function ScoringVisual() {
  const ex: [string, string, number][] = [
    ['QB', '300 pass yds, 2 pass TD, 1 INT, 20 rush yds', 12 + 8 - 2 + 2],
    ['RB', '90 rush yds, 1 rush TD, 4 catches, 30 rec yds', 9 + 6 + 4 + 3],
    ['WR', '8 catches, 110 yds, 1 TD (55 yards)', 8 + 11 + 6 + 5],
    ['K', 'FGs of 45 and 30, 3 extra points, 1 miss', 4.5 + 3 + 3 - 1],
  ];
  return (
    <div className="rv card pad">
      <div className="eyebrow">What a game is worth · examples</div>
      {ex.map(([p, d, v]) => <div key={p} className="rv-ex"><span className={`pos ${p}`}>{p}</span><span className="small">{d}</span><b className="mono">{v}</b></div>)}
      <p className="muted small" style={{ margin: '6px 0 0' }}>Worked out with the scoring in H1 and H2.</p>
    </div>
  );
}

function AllowedVisual() {
  const pts: [string, number][] = [['0', 6], ['1–6', 5], ['7–13', 4], ['14–20', 3], ['21–27', 1], ['28–34', -2], ['35+', -4]];
  const yds: [string, number][] = [['<100', 5], ['100s', 3], ['200s', 2], ['300–349', 0], ['350s', -1], ['400s', -3], ['450s', -5], ['500s', -6], ['550+', -7]];
  const chart = (title: string, d: [string, number][]) => (
    <div><div className="small"><b>{title}</b></div>
      <div className="rv-pm">{d.map(([l, v]) => <div key={l} className="rv-pmc"><span className="up">{v > 0 && <i style={{ height: `${(v / 7) * 100}%` }} />}</span><span className="dn">{v < 0 && <i style={{ height: `${(-v / 7) * 100}%` }} />}</span><em>{l}</em><b>{v > 0 ? `+${v}` : v}</b></div>)}</div>
    </div>
  );
  return <div className="rv card pad"><div className="eyebrow">Both scales count, separately</div>{chart('Points allowed', pts)}{chart('Yards allowed', yds)}</div>;
}

function SeasonWindowVisual() {
  const segs: [string, number, string][] = [['Draft → opening day: free agency', 2, '#7a8fa3'], ['Weeks 1–14: waivers + trades', 5, 'var(--blue-2)'], ['Weeks 15–17: waivers, no trades', 2, 'var(--gold)'], ['After the title: trades only', 3, '#b9c4cf']];
  return (
    <div className="rv card pad">
      <div className="eyebrow">When you can add and trade</div>
      <div className="rv-stack">{segs.map(([l, n, c]) => <span key={l} style={{ flex: n, background: c }} />)}</div>
      <div className="rv-steps" style={{ marginTop: 6 }}>{segs.map(([l, , c]) => <div key={l} className="rv-step"><i style={{ background: c, width: 10, height: 10, borderRadius: 2, display: 'inline-block' }} /><span className="small">{l}</span></div>)}</div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>Trade deadline: before the last game of Week 14 ends. Final waiver run: Wednesday of Week 17.</p>
    </div>
  );
}

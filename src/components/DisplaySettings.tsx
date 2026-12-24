// Display settings for this device (wall color, numbers and text size), shown in the Commissioner's Office.
import { useState } from 'react';
import { decMode, setDecMode, DEC_LABELS, type DecMode } from '../lib/format';
import { setTextSize, textSize, TEXT_LABELS, type TextSize } from './prefs';
import { useWall, WALLS, WALL_SWATCH } from './kit';
import { FormerSwitch } from './FormerSwitch';

export function DisplaySettings() {
  const [n, setN] = useState<TextSize>(textSize), [wall, setWall] = useWall();
  return (
    <div className="card pad">
      <b>Wall color</b>
      <div className="chips" role="radiogroup" aria-label="Wall color" style={{ margin: '8px 0 6px' }}>{WALLS.map(([k, label]) => <button key={k} role="radio" aria-checked={wall === k} className={`chip wallchip ${wall === k ? 'on' : ''}`} onClick={() => setWall(k)}><i style={{ background: WALL_SWATCH[k] }} />{label}</button>)}</div>
      <span className="muted small">The color behind everything on this device. Black walnut is the one the site starts with.</span>
      <div style={{ marginTop: 14 }}><b>Numbers</b></div>
      <div className="chips" role="radiogroup" aria-label="Numbers" style={{ margin: '8px 0 6px' }}>{([0, 1, 2] as DecMode[]).map((m) => <button key={m} role="radio" aria-checked={decMode() === m} className={`chip ${decMode() === m ? 'on' : ''}`} onClick={() => setDecMode(m)}>{DEC_LABELS[m]}</button>)}</div>
      <span className="muted small">How scores and point totals show. Whatever you pick, an extra decimal appears when two different scores would otherwise look tied.</span>
      <div style={{ marginTop: 14 }}>
        <b>Former members</b>
        <div className="chips" style={{ margin: '8px 0 6px' }}><FormerSwitch /></div>
        <span className="muted small" style={{ display: 'block', marginBottom: 14 }}>Former managers are left out of manager lists, leaderboards and pickers until this is on. Records and championship banners always show everyone.</span>
        <b>Text size</b>
        <div className="chips" role="radiogroup" aria-label="Text size" style={{ margin: '8px 0 6px' }}>{([0, 1, 2] as TextSize[]).map((m) => <button key={m} role="radio" aria-checked={n === m} className={`chip ${n === m ? 'on' : ''}`} onClick={() => { setTextSize(m); setN(m); }}>{TEXT_LABELS[m]}</button>)}</div>
        <span className="muted small">Makes everything on the site bigger on this device, like zooming in.</span>
      </div>
    </div>
  );
}

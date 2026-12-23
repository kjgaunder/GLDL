// Display settings for this device (numbers and text size), shown on the League office page.
import { useState } from 'react';
import { decMode, setDecMode, DEC_LABELS, type DecMode } from '../lib/format';
import { setTextSize, textSize, TEXT_LABELS, type TextSize } from './prefs';

export function DisplaySettings() {
  const [n, setN] = useState<TextSize>(textSize);
  return (
    <div className="card pad">
      <b>Numbers</b>
      <div className="chips" role="radiogroup" aria-label="Numbers" style={{ margin: '8px 0 6px' }}>{([0, 1, 2] as DecMode[]).map((m) => <button key={m} role="radio" aria-checked={decMode() === m} className={`chip ${decMode() === m ? 'on' : ''}`} onClick={() => setDecMode(m)}>{DEC_LABELS[m]}</button>)}</div>
      <span className="muted small">How scores and point totals show. Whatever you pick, an extra decimal appears when two different scores would otherwise look tied. The button at the top (0 / .0 / .00) does the same.</span>
      <div style={{ marginTop: 14 }}>
        <b>Text size</b>
        <div className="chips" role="radiogroup" aria-label="Text size" style={{ margin: '8px 0 6px' }}>{([0, 1, 2] as TextSize[]).map((m) => <button key={m} role="radio" aria-checked={n === m} className={`chip ${n === m ? 'on' : ''}`} onClick={() => { setTextSize(m); setN(m); }}>{TEXT_LABELS[m]}</button>)}</div>
        <span className="muted small">Makes everything on the site bigger on this device, like zooming in.</span>
      </div>
    </div>
  );
}

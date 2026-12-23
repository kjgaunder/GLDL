// One button that turns a page's headline into a shareable image (see lib/shareCard).
import { useState } from 'react';
import { shareCard, type CardSpec } from '../lib/shareCard';

export function ShareButton({ make, label = 'Share image', light }: { make: () => CardSpec | null; label?: string; light?: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'shared' | 'saved'>('idle');
  const go = async () => {
    const spec = make(); if (!spec) return;
    setState('busy');
    try { const r = await shareCard(spec); setState(r === 'cancelled' ? 'idle' : r); } catch { setState('idle'); }
    setTimeout(() => setState('idle'), 2600);
  };
  return (
    <button type="button" className={`share-btn ${light ? 'light' : ''}`} onClick={go} disabled={state === 'busy'} aria-live="polite">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 002 2h10a2 2 0 002-2v-5" /></svg>
      {state === 'busy' ? 'Making the image…' : state === 'shared' ? 'Shared' : state === 'saved' ? 'Image saved' : label}
    </button>
  );
}

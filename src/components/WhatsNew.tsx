// "New on GLDL" (Dec 2026): a one-time note on Home pointing owners to the newest features. Hidden for good once
// dismissed on this device; a later round of features gets a new key and shows again.
// Not shown at launch (Kyle, Dec 22): no owner has used the site yet, so everything is new to everyone. To bring it
// back for a later round, change ROUND and ITEMS and put <WhatsNew /> back near the top of Home.
import { useState } from 'react';
import { Link } from 'react-router-dom';

const KEY = 'gldl.whatsnew';
const ROUND = '2026-12';
const ITEMS: [string, string][] = [['/picks', 'Weekly picks'], ['/trade-center?tab=block', 'Trade block'], ['/draft?tab=mock', 'Mock draft'], ['/app', 'Phone app and alerts'], ['/hall', 'Award winners'], ['/picks?tab=trivia', 'Trivia league board']];

export function WhatsNew() {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === ROUND; } catch { return false; } });
  if (hidden) return null;
  const hide = () => { try { localStorage.setItem(KEY, ROUND); } catch { /* storage blocked: hidden for this visit */ } setHidden(true); };
  return (
    <aside className="wn" aria-label="New on GLDL">
      <b className="wn-h">New on GLDL</b>
      <ul>{ITEMS.map(([to, label]) => <li key={label}><Link to={to} onClick={hide}>{label}</Link></li>)}</ul>
      <button type="button" className="wn-x" aria-label="Hide what’s new" onClick={hide}>×</button>
    </aside>
  );
}

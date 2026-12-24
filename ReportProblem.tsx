// "Report a problem" (4.3), in the footer of every page. It writes a short note with the page's address and how this
// device is set up, then hands it to the phone's own share sheet so the manager can send it however he already talks to
// the site's owner. No email address or phone number is stored in the site: it is open to anyone who has the link.
import { useState } from 'react';
import { decMode } from '../lib/format';
import { builtFile } from '../lib/freshness';

export function problemNote(href: string, title: string, width: number, wall: string, dec: number, build: string | null) {
  return [`GLDL problem on: ${title}`, `Page: ${href}`, `Screen: ${width} wide · wall ${wall} · ${dec === 0 ? 'whole numbers' : dec === 1 ? 'one decimal' : 'two decimals'}${build ? ` · ${build.replace('assets/', '')}` : ''}`, 'What happened: '].join('\n');
}

export function ReportProblem() {
  const [done, setDone] = useState<string>();
  const go = async () => {
    const root = document.documentElement, wall = root.dataset.theme === 'light' ? 'light' : root.dataset.wall || 'walnut';
    const text = problemNote(location.href, document.querySelector('h1')?.textContent?.trim() || document.title, window.innerWidth, wall, decMode(), builtFile([...document.scripts].map((s) => s.src).join(' ')));
    try {
      if (navigator.share) { await navigator.share({ title: 'GLDL problem', text }); return; }
      await navigator.clipboard.writeText(text); setDone('Copied. Paste it in a message, add what happened, and send it.');
    } catch (e) { if ((e as Error).name !== 'AbortError') setDone('Couldn’t open sharing here. Send a screenshot of this page instead.'); }
  };
  return <><button type="button" className="linkish" onClick={() => void go()}>Report a problem</button>{done && <span role="status"> ({done})</span>}</>;
}

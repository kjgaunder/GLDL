// Simple, original artwork for the site: flat shapes and line drawings in the site's own colors (they follow
// light/dark mode). Placeholders by design: each piece lives here so it can be swapped for custom art later.
import type { ReactElement } from 'react';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function Trophy({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="art-trophy">
      <path d="M15 8h18v9a9 9 0 0 1-18 0z" fill="var(--gold, #d49b00)" />
      <path d="M15 11H9a5 5 0 0 0 6 8M33 11h6a5 5 0 0 1-6 8" {...S} stroke="var(--gold, #d49b00)" />
      <path d="M24 26v7M17 40h14M19 33h10v7H19z" {...S} stroke="var(--gold, #d49b00)" />
      <path d="M20 12v4" {...S} stroke="#fff" strokeWidth={2} opacity=".7" />
    </svg>
  );
}

/** Small round badges for awards and superlatives. */
export function Badge({ kind, size = 30 }: { kind: 'star' | 'bolt' | 'flame' | 'shield' | 'crown'; size?: number }) {
  const inner: Record<string, ReactElement> = {
    star: <path d="M24 13l3.3 6.8 7.4 1-5.4 5.2 1.3 7.4L24 30l-6.6 3.4 1.3-7.4-5.4-5.2 7.4-1z" fill="#fff" />,
    bolt: <path d="M26 11l-9 15h7l-2 11 9-15h-7z" fill="#fff" />,
    flame: <path d="M24 12c4 5 8 8 8 14a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 5 3 5-1-4 0-8 1-11z" fill="#fff" />,
    shield: <path d="M24 12l10 4v7c0 6-4 11-10 13-6-2-10-7-10-13v-7z" fill="#fff" />,
    crown: <path d="M14 31l-2-14 7 6 5-9 5 9 7-6-2 14z" fill="#fff" />,
  };
  const bg = { star: 'var(--blue-2)', bolt: 'var(--orange, #f36032)', flame: '#d9472b', shield: '#2f8f5b', crown: 'var(--gold, #d49b00)' }[kind];
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill={bg} />{inner[kind]}</svg>;
}

const ICONS: Record<string, ReactElement> = {
  league: <g {...S}><path d="M40 10l16 6v12c0 10-7 17-16 20-9-3-16-10-16-20V16z" /><path d="M33 28l5 5 9-10" /></g>,
  scores: <g {...S}><rect x="18" y="12" width="44" height="28" rx="4" /><path d="M40 12v28M26 22v8M52 20h4v10h-4" /><path d="M30 46h20" /></g>,
  insights: <g {...S}><path d="M18 46h46" /><path d="M22 40V30M32 40V22M42 40V26M52 40V14" strokeWidth={6} /></g>,
  players: <g {...S}><path d="M28 12l-10 6 4 9 5-2v21h26V25l5 2 4-9-10-6c-2 4-6 6-12 6s-10-2-12-6z" /><path d="M36 30h8" /></g>,
  trades: <g {...S}><path d="M18 20h40l-8-7M62 36H22l8 7" /></g>,
  history: <g {...S}><path d="M28 10h24v12a12 12 0 0 1-24 0zM40 34v6M32 46h16" /><path d="M28 14h-6a6 6 0 0 0 7 9M52 14h6a6 6 0 0 1-7 9" /></g>,
  more: <g {...S}><rect x="24" y="10" width="32" height="38" rx="4" /><path d="M32 10v-2h16v2M31 22h18M31 30h18M31 38h10" /></g>,
};

/** A short header strip for each section: yard lines, a ball and the section's icon. */
export function HubArt({ hub, title }: { hub: string; title: string }) {
  return (
    <div className="hub-art" aria-hidden="true">
      <svg viewBox="0 0 400 60" preserveAspectRatio="xMaxYMid slice" className="hub-art-bg">
        {Array.from({ length: 12 }, (_, i) => <line key={i} x1={20 + i * 34} x2={20 + i * 34} y1="0" y2="60" stroke="currentColor" strokeWidth={i % 2 ? 1 : 2} opacity=".14" />)}
        {Array.from({ length: 12 }, (_, i) => <g key={'h' + i} opacity=".14">{[14, 46].map((y) => <line key={y} x1={37 + i * 34} x2={37 + i * 34} y1={y - 3} y2={y + 3} stroke="currentColor" />)}</g>)}
        <g transform="translate(250 30) rotate(-20)"><ellipse rx="18" ry="10" fill="var(--orange, #f36032)" opacity=".85" /><path d="M-7 0h14M-4-3v6M0-3v6M4-3v6" stroke="#fff" strokeWidth="1.5" /></g>
        <g transform="translate(300 2) scale(.7)" className="hub-art-icon">{ICONS[hub] ?? ICONS.more}</g>
      </svg>
      <span className="hub-art-title">{title}</span>
    </div>
  );
}

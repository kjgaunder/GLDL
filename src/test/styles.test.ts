// One stylesheet, hundreds of pieces: a class name used for two different things breaks one of them quietly (the phone
// bracket and TV Mode both did, Dec 2026). This finds a class laid out two different ways that two components share.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'test' ? [] : files(p)) : p.endsWith('.tsx') ? [p] : []; });
/** laid out twice on purpose: the second is the same piece on a small screen or a later touch-up */
const SAME = new Set(['cap-row', 'ol-row', 'ww-chips', 'mlist', 'games', 'gm2']);
it('no class name is laid out two ways for two components', () => {
  const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), defs = new Map<string, string[]>(), used = new Map<string, Set<string>>();
  for (const m of css.matchAll(/(?:^|[{};])\s*\.([a-zA-Z][\w-]*)\s*\{([^{}]*)\}/gm)) { const lay = [m[2].match(/display:\s*([\w-]+)/)?.[1], m[2].match(/grid-template-columns:\s*([^;]+)/)?.[1]?.trim()].filter(Boolean).join(' '); if (lay) defs.set(m[1], [...(defs.get(m[1]) ?? []), lay]); }
  for (const f of files('src')) for (const m of readFileSync(f, 'utf8').matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\}|\{([^}]*)\})/g)) for (const w of `${m[1] ?? ''} ${m[2] ?? ''} ${m[3] ?? ''}`.match(/[a-zA-Z][\w-]*/g) ?? []) used.set(w, (used.get(w) ?? new Set()).add(f));
  const bad = [...defs].filter(([c, l]) => !SAME.has(c) && new Set(l).size > 1 && (used.get(c)?.size ?? 0) > 1).map(([c, l]) => `${c}: ${[...new Set(l)].join(' | ')} in ${[...used.get(c)!].map((f) => f.split('/').pop()).join(', ')}`);
  expect(bad).toEqual([]);
});

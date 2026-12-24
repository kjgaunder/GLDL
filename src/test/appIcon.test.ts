// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { WALLS, setWall } from '../components/kit';
import { appIconFiles, applyAppIcon, startAppIcon } from '../lib/appIcon';

const pub = (f: string) => `${process.cwd()}/public/${f.replace(/^\.\//, '')}`;
describe('the app icon wears the wall colour', () => {
  it('every wall has its icons and an install file that only differs from the main one in its icons', () => {
    const base = JSON.parse(readFileSync(pub('manifest.webmanifest'), 'utf8'));
    for (const [w] of WALLS) {
      const f = appIconFiles(w);
      expect(existsSync(pub(f.touch)), w).toBe(true);
      const m = JSON.parse(readFileSync(pub(f.manifest), 'utf8'));
      for (const i of m.icons) expect(existsSync(pub(i.src)), i.src).toBe(true);
      expect(m.icons.map((i: { purpose: string }) => i.purpose)).toEqual(['any', 'any', 'maskable']);
      expect({ ...m, icons: 0 }).toEqual({ ...base, icons: 0 });
    }
  });
  it('the page points at the icon for the wall in use, and follows a change of wall', () => {
    document.head.innerHTML = '<link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">';
    const href = (rel: string) => document.head.querySelector(`link[rel="${rel}"]`)!.getAttribute('href');
    setWall('walnut'); startAppIcon();
    expect(href('apple-touch-icon')).toBe('./icons/wall/walnut-180.png');
    setWall('graphite');
    expect(href('apple-touch-icon')).toBe('./icons/wall/graphite-180.png'); expect(href('manifest')).toBe('./manifest-graphite.webmanifest');
    setWall('mist');
    expect(href('apple-touch-icon')).toBe('./icons/wall/mist-180.png');
    applyAppIcon('black'); expect(document.head.querySelectorAll('link').length).toBe(2);
    setWall('walnut');
  });
});

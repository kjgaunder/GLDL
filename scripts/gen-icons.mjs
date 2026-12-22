// Regenerates src/components/icons.tsx from @phosphor-icons/react (dev only). Run from the repo root:
// node scripts/gen-icons.mjs ArrowRight Fire ...   (list every icon the site uses)
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
const names = process.argv.slice(2);
const W = ['regular', 'bold', 'fill', 'duotone'];
let out = `// Inline Phosphor icons (MIT license, phosphoricons.com): only the icons and weights the site uses,\n// generated from @phosphor-icons/react so the full icon package isn't shipped.\nimport { createElement, type CSSProperties, type SVGProps } from 'react';\n\ntype Weight = 'regular' | 'bold' | 'fill' | 'duotone';\ntype El = [string, Record<string, string>];\nexport interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> { size?: number | string; weight?: Weight; color?: string; style?: CSSProperties }\nexport type Icon = (p: IconProps) => React.ReactElement;\nconst attrName = (k: string) => k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());\nfunction make(name: string, d: Record<Weight, El[]>): Icon {\n  const C = ({ size = '1em', weight = 'regular', color = 'currentColor', ...rest }: IconProps) => createElement('svg', { xmlns: 'http://www.w3.org/2000/svg', width: size, height: size, fill: color, viewBox: '0 0 256 256', ...rest }, d[weight].map(([t, a], i) => createElement(t, { key: i, ...Object.fromEntries(Object.entries(a).map(([k, v]) => [attrName(k), v])) })));\n  C.displayName = name; return C;\n}\n`;
for (const n of names) {
  const mod = await import(pathToFileURL(path.resolve(`node_modules/@phosphor-icons/react/dist/defs/${n}.es.js`)).href);
  const map = Object.values(mod)[0];
  const d = {};
  for (const w of W) {
    const html = renderToStaticMarkup(map.get(w));
    d[w] = [...html.matchAll(/<(\w+)([^>]*?)\/?>/g)].map(([, t, a]) => [t, Object.fromEntries([...a.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))]);
  }
  out += `export const ${n} = make('${n}', ${JSON.stringify(d)});\n`;
}
fs.writeFileSync('src/components/icons.tsx', out);

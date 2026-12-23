// Local only (not uploaded): one-file preview build for the claude.ai artifact, with sample lineups.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
const harness = resolve(__dirname, 'preview-harness/fixtures.ts');
export default defineConfig({
  base: './',
  plugins: [react(), { name: 'preview-fixtures', enforce: 'pre', resolveId(src: string, imp?: string) { if (src === './fixtures' && imp && /src[\\/]lib[\\/]/.test(imp)) return harness; return null; } }],
  build: { outDir: 'dist-preview', assetsInlineLimit: 100_000_000, rollupOptions: { output: { inlineDynamicImports: true } } },
} as never);

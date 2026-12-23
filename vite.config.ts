import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Libraries change far less often than the site, so they get their own files: after a site update, browsers
// keep the cached React, router and Supabase code and download only the app.
const vendor = (id: string) => (id.includes('node_modules/@supabase') || id.includes('node_modules/iceberg-js') ? 'supabase' : /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(id) ? 'react' : undefined);

export default defineConfig(({ isSsrBuild }: { isSsrBuild?: boolean }) => ({
  base: './',
  plugins: [react()],
  // the data job is built the same way, without the site's public files or library chunks
  build: isSsrBuild ? { copyPublicDir: false } : { rollupOptions: { output: { manualChunks: vendor } } },
  test: { environment: 'node', include: ['src/test/**/*.test.ts', 'src/test/**/*.test.tsx'] },
}) as never);

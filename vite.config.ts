import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { routes } from './src/routes.ts';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'github-pages-routes',
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        // GitHub Pages has no SPA rewrite. Each route needs its own entry document.
        const index = bundle['index.html'];
        if (index?.type !== 'asset') this.error('Missing built index.html');
        for (const route of Object.values(routes)) {
          if (route === routes.room) continue;
          this.emitFile({ type: 'asset', fileName: route.slice(1) + '/index.html', source: index.source });
        }
      },
    },
  ],
});

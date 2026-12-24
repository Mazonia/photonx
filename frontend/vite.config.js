import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));

// Stylesheets in <head> hold back the first paint. Load the built CSS right after the
// loading screen instead, so that screen shows at once and covers the page until it is ready.
const bootFirst = () => ({
  name: 'boot-first',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const css = [];
      const page = html.replace(/[ \t]*<link rel="stylesheet"[^>]*href="[^"]*assets\/[^>]*>\n?/g, (tag) => {
        css.push(tag.trim());
        return '';
      });
      return page.replace('<!-- /boot -->', () => ['<!-- /boot -->', ...css].join('\n    '));
    },
  },
});

export default defineConfig({
  plugins: [react(), bootFirst()],
  // Relative asset paths so the build works under https://mazonia.github.io/photonx/
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        // In docker-compose the backend is reachable as http://backend:8000.
        target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
    rollupOptions: {
      // The observatory, plus the scroll-through explainer of how SPHEREx works
      input: { main: 'index.html', story: 'story.html' },
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\/](recharts|d3-[^\/]+|victory-vendor|recharts-scale|decimal\.js-light)[\/]/.test(id)) return 'charts';
          return 'vendor';
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});

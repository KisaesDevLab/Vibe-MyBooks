// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vendor packages that get their own long-cached chunk, by package name.
const VENDOR_CHUNKS: Record<string, string> = {
  react: 'react',
  'react-dom': 'react',
  'react-router-dom': 'react',
  'react-router': 'react',
  scheduler: 'react',
  '@tanstack/react-query': 'query',
  '@tanstack/query-core': 'query',
  recharts: 'charts',
  'lucide-react': 'icons',
  jspdf: 'pdf',
  'jspdf-autotable': 'pdf',
  '@simplewebauthn/browser': 'webauthn',
  '@stripe/react-stripe-js': 'stripe',
  '@stripe/stripe-js': 'stripe',
  'react-plaid-link': 'plaid',
  qrcode: 'qr',
  // Tiny helpers shared by the app and a heavy chunk (see manualChunks).
  clsx: 'react',
};

export default defineConfig(({ command }) => ({
  // Subpath deployment: ONE image serves any prefix.
  //
  // The bundle is built with the sentinel `/__VIBE_BASE_PATH__/` baked into
  // every absolute asset URL, every `import.meta.env.BASE_URL` reference,
  // and every React Router basename. The web container's
  // /docker-entrypoint.d/40-base-path.sh runs at startup, reads the
  // VITE_BASE_PATH env var (default `/`), and `sed -i` replaces the
  // sentinel across html/js/css/json/map files BEFORE nginx starts.
  //
  // single-app: VITE_BASE_PATH=/        → assets at /assets/...
  // multi-app : VITE_BASE_PATH=/mybooks/ → assets at /mybooks/assets/...
  //
  // No rebuild required to switch modes — same image, two URLs.
  // (Same pattern as Vibe TB; see deploy/web-entrypoint.sh in that repo.)
  base: command === 'serve' ? '/' : '/__VIBE_BASE_PATH__/',
  plugins: [react()],
  // Vitest runs both unit + component-render tests. jsdom is needed for
  // the React Testing Library suite (DOM APIs, window, fetch). Pure-helper
  // tests (money, date) run identically under jsdom — the overhead is ~100ms
  // per file, acceptable for our suite size.
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    exclude: ['node_modules', 'dist'],
    // jsdom + recharts + the many-mocked-page tests accumulate heap when
    // tinypool reuses a worker. `pool: 'forks'` with `isolate: true`
    // recycles the worker after each test file so growth is bounded to
    // one file's footprint. execArgv raises the Node heap as headroom
    // for the heavier page-render files — NODE_OPTIONS / .npmrc don't
    // reliably propagate into tinypool-spawned forks, execArgv does.
    pool: 'forks',
    poolOptions: {
      forks: {
        isolate: true,
        execArgv: ['--max-old-space-size=4096'],
      },
    },
  },
  // Split the bundle so first-load doesn't ship every vendor lib in one
  // 2MB blob. Heavy libs (react-pdf, html2canvas, react-hot-toast, the
  // AI markdown renderer, etc.) go in their own chunk and are cached
  // independently. The chart library (recharts) is also large and lazy
  // enough to split. Without this every route shares one giant
  // assets/index-*.js and the "Some chunks are larger than 500 kB"
  // warning fires on every build.
  build: {
    // The main chunk lands around ~625 KB minified (≈72 KB gzipped)
    // after the manualChunks + route-lazy splits below. The default
    // 500 KB Vite warning threshold would fire on every build even
    // though gzipped first-load cost is small. We hold the line at
    // 700 KB so legitimate regressions (e.g., a new eager import that
    // pulls a heavy lib into the main bundle) still trip the warning.
    // If main creeps past this, run `rollup-plugin-visualizer` locally
    // to find the eager import and either lazy-load it or add it to a
    // dedicated manualChunks group.
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Function form, matched on the package's own folder. Rollup puts
        // a manual chunk's unassigned dependencies into that chunk too, so
        // with the old object form small helpers the app itself uses landed
        // in the heavy chunks: clsx (a recharts dependency) in `charts` and
        // Vite's dynamic-import preload helper (jspdf has dynamic imports)
        // in `pdf`. The entry chunk imported those helpers from there, so
        // index.html preloaded ~780 KB of chart and PDF code on the login
        // page. Shared helpers are pinned to the always-loaded `react`
        // chunk below, so charts/PDF load only on pages that use them.
        manualChunks(id: string): string | undefined {
          const m = /.*[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(id);
          if (!m) return id.includes('vite/preload-helper') ? 'react' : undefined;
          const pkg = m[1]!.replace(/\\/g, '/');
          return VENDOR_CHUNKS[pkg];
        },
      },
    },
  },
  server: {
    host: true,
    port: parseInt(process.env.VITE_PORT || '5173'),
    // Windows host -> Linux container bind mounts don't deliver inotify events,
    // so Vite's watcher misses file changes. Polling is the reliable fallback.
    watch: {
      usePolling: true,
      interval: 300,
    },
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || `http://localhost:${process.env.PORT || '3001'}`,
        changeOrigin: true,
      },
      // Peer screen share WebSocket gateway (dev parity with the nginx /ws/
      // location in packages/web/Dockerfile).
      '/ws': {
        target: process.env.VITE_API_URL || `http://localhost:${process.env.PORT || '3001'}`,
        ws: true,
        changeOrigin: true,
      },
      // MCP endpoint, the OAuth discovery documents and the OAuth endpoints
      // (dev parity with the nginx locations in packages/web/Dockerfile).
      // /oauth/consent is a page of the app, so it is not proxied.
      '/mcp': {
        target: process.env.VITE_API_URL || `http://localhost:${process.env.PORT || '3001'}`,
        changeOrigin: true,
      },
      '/.well-known': {
        target: process.env.VITE_API_URL || `http://localhost:${process.env.PORT || '3001'}`,
        changeOrigin: true,
      },
      '/oauth': {
        target: process.env.VITE_API_URL || `http://localhost:${process.env.PORT || '3001'}`,
        changeOrigin: true,
        bypass: (req) => (req.url?.split('?')[0] === '/oauth/consent' ? req.url : undefined),
      },
    },
  },
}));

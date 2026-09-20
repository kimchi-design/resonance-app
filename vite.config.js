import { defineConfig } from 'vite';

// Vite picks up index.html at the project root and serves /src/main.js as the entry.
// API routes under /api/* are served by Vercel serverless functions in production.
// During `npm run dev` those routes are not available — use `vercel dev` (Phase 3) when wiring real APIs.
// Build identifier for diagnostics exports. Vercel exposes the commit SHA at
// build time; locally it is 'dev'. Exposed to the app as __BUILD_ID__.
const sha = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '';
const BUILD_ID = sha ? sha.slice(0, 7) : 'dev';

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});

import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import { duelDevRooms } from './tools/duel-dev-rooms';

/** The day the bundle was built, for the title's version line. */
const BUILD = new Date().toISOString().slice(0, 10);

/**
 * The commit this bundle was built from (short), so a device report says which build it played (docs/PERF.md pass 46).
 * Cloudflare's build names it in WORKERS_CI_COMMIT_SHA; otherwise git, or 'dev' where neither answers.
 */
function commit(): string {
  const env = process.env.WORKERS_CI_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA ?? process.env.GITHUB_SHA;
  if (env) return env.slice(0, 7);
  try { return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev'; } catch { return 'dev'; }
}

export default defineConfig({
  define: { __BUILD__: JSON.stringify(BUILD), __COMMIT__: JSON.stringify(commit()) },
  // the Duel's rooms on the dev server (production: worker/duel.ts on Cloudflare)
  plugins: [duelDevRooms()],
  // Relative asset paths, so the same build works at a domain root
  // (play.example.com/) and under a project path (user.github.io/game/).
  base: './',
  // postprocessing imports three itself; one copy, or its instanceof checks fail
  resolve: { dedupe: ['three'] },
  optimizeDeps: { include: ['three', 'postprocessing'] },
  build: {
    target: 'es2022',
    sourcemap: true,
    // Three.js is most of the download and changes only on an upgrade, so it
    // ships as its own file and stays cached while the game code changes.
    // Vite 8 builds with Rolldown, so this key and codeSplitting are right; rollupOptions would not apply.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
    // Three.js alone is ~540KB minified (~135KB gzipped). That is the
    // engine, not an accident, so the warning starts above it.
    chunkSizeWarningLimit: 700,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

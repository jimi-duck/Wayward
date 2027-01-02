// Race bench (docs/RACE.md "Performance"): what one frame of a race asks of the GPU, per track. Starts its own dev
// server, races each track with bots from a fixed seed, and counts a frame at a few moments of the race: draw calls and
// triangles across every pass (shadow, scene, post), and any shader program linked after the start (RaceView.warm links
// them all behind the lights; one linked mid-race is a stall). Software WebGL here, so the draws themselves are stubbed
// (three.js still counts them); --nostub draws for real (slow).
//
// Run: node tools/race-bench.mjs [--tracks kellern,belt] [--at 4,25,60] [--by] [--budget] [--json out.json] [--query lean=0]
// --by: the same frame with each layer taken out in turn (the ?perf switches), to see what each costs.
// --budget: fail when a track is over the budget (BUDGET below, docs/RACE.md "Performance").
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const flag = (k) => process.argv.includes(`--${k}`);
const TRACKS = arg('tracks', 'kellern,lantern,belt,gates,sentinel,quarry,ice,wreck,hollow,nebula,reef,comet,freeport,flare,well,crown').split(',');
/** Seconds into the race at which a frame is counted: the pack at the start, then every ten seconds of the first two laps. */
const AT = arg('at', '4,14,24,34,44,54,64,74').split(',').map(Number);
const SEED = Number(arg('seed', 7));
const PORT = Number(arg('port', 5232));
const LAYERS = ['post', 'shadow', 'sky', 'far', 'rocks', 'track', 'items', 'ships', 'fx'];
/**
 * The most a race may ask for, over all passes: draw calls on average over a track's frames and in its busiest frame (a
 * bend that sees half the track), triangles in any frame, and programs linked after the start.
 */
export const BUDGET = { draws: 150, peak: 220, tris: 500_000, late: 0 };

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
const base = `http://localhost:${PORT}/`;
for (let i = 0; i < 300; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const rows = [];
let over = 0;
try {
  for (const track of TRACKS) {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    if (!flag('nostub')) await ctx.addInitScript(() => { for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer']) WebGL2RenderingContext.prototype[n] = function () {}; });
    const page = await ctx.newPage();
    page.setDefaultTimeout(180_000);
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${base}?race&go&bots&quality=high&track=${track}&seed=${SEED}${arg('query', '') ? '&' + arg('query', '') : ''}`);
    await page.waitForFunction(() => window.__race?.view?.());
    const res = await page.evaluate(({ at, layers, by }) => {
      const R = window.__race;
      R.loop.stop();
      const r = R.renderer, info = r.info;
      info.autoReset = false;
      // a counted frame is drawn with the race held, so each layer's frame shows the same moment
      const frame = () => { R.loop.paused = true; info.reset(); R.loop.advance(1 / 60); R.loop.paused = false; return { draws: info.render.calls, tris: info.render.triangles }; };
      const programs = () => info.programs?.length ?? 0;
      const out = [];
      // everything linked by now (the first frame and the warm-up) is the start's; anything after is linked mid-race
      const start = programs();
      let t = 0, extra = 0;
      for (const s of at) {
        // the race runs on to that moment, then a few drawn frames so effects and the camera settle
        R.stepN(Math.max(0, Math.round((s - t) * 60) - 30));
        for (let k = 0; k < 30; k++) R.loop.advance(1 / 60);
        t = s;
        const all = frame();
        const row = { at: s, ...all, programs: programs() - extra, late: programs() - extra - start, phase: R.world()?.state.phase };
        if (by) {
          // a frame without the post chain draws straight to the screen, which builds programs of its own: not counted
          const before = programs();
          const v = R.view();
          row.by = {};
          for (const l of layers) { v.off = new Set([l]); const f = frame(); row.by[l] = { draws: all.draws - f.draws, tris: all.tris - f.tris }; }
          v.off = new Set();
          extra += programs() - before;
        }
        out.push(row);
      }
      return out;
    }, { at: AT, layers: LAYERS, by: flag('by') });
    for (const row of res) {
      const bad = row.draws > BUDGET.peak || row.tris > BUDGET.tris || row.late > BUDGET.late;
      if (bad) over++;
      rows.push({ track, ...row });
      console.log(`${track.padEnd(9)} ${String(row.at).padStart(3)} s  draws ${String(row.draws).padStart(4)}  tris ${(row.tris / 1000).toFixed(0).padStart(4)}k  programs ${row.programs}${row.late ? ` (${row.late} linked mid-race)` : ''}${bad ? '  OVER BUDGET' : ''}`);
      if (row.by) console.log('    ' + Object.entries(row.by).map(([l, v]) => `${l} ${v.draws}/${(v.tris / 1000).toFixed(0)}k`).join(' · '));
    }
    const mean = res.reduce((a, r) => a + r.draws, 0) / res.length;
    const heavy = mean > BUDGET.draws;
    if (heavy) over++;
    console.log(`${track.padEnd(9)} mean draws ${mean.toFixed(0)}, busiest ${Math.max(...res.map((r) => r.draws))}${heavy ? '  OVER BUDGET' : ''}`);
    if (errs.length) { console.log(`  page errors: ${errs.slice(0, 3).join(' | ')}`); over++; }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
if (arg('json', '')) writeFileSync(arg('json', ''), JSON.stringify(rows, null, 1));
console.log(`budget: ${BUDGET.draws} draws on average and ${BUDGET.peak} at most, ${BUDGET.tris / 1000}k triangles a frame, ${BUDGET.late} programs linked mid-race`);
if (flag('budget') && over) { console.log(`${over} over budget`); process.exit(1); }

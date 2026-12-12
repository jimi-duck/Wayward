import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { STEP } from '../src/core/loop';
import { arrived, autoControls, newAutoMemo, type AutoGoal } from '../src/sim/autopilot';
import type { Obstacle } from '../src/sim/recovery';
import { newShip, stepShip, topSpeed, type ShipState } from '../src/sim/ship';
import { BASE, flightHull } from '../src/sim/stats';
import { SHIP_R } from '../src/sim/tuning';

// ── the autopilot report ──────────────────────────────────────────────────
// `npm run pilot:autopilot` flies the autopilot (sim/autopilot.ts) through the ship's own flight model over
// seeded courses: open space, a rock field, a built place in the way, hulls crossing, a stop at a place. It
// counts what a player would see go wrong: contact with rock, wobble on the helm, overshoot at a stop, laps
// round the goal, time against a straight run. Writes docs/AUTOPILOT.md.

const RUNS = Number(process.env.PILOT_RUNS ?? 120);
const hull = flightHull({ ...BASE });
const TOP = topSpeed(hull);

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

interface Body extends Obstacle { vx: number; vz: number }
interface Course { name: string; make(r: () => number): { ship: ShipState; goal: AutoGoal; obs: Body[] } }

function start(r: () => number, speed = 0): ShipState {
  const s = newShip(); s.heading = r() * Math.PI * 2;
  s.vx = Math.cos(s.heading) * speed; s.vz = -Math.sin(s.heading) * speed; return s;
}
function goalAt(s: ShipState, r: () => number, dist: number, through: boolean, off = Math.PI): AutoGoal {
  const a = s.heading + (r() * 2 - 1) * off;
  return { x: Math.cos(a) * dist, z: -Math.sin(a) * dist, r: through ? 14 : 12, through };
}
/** Rock strewn along the line to the goal, kept clear of start and goal. */
function field(s: ShipState, g: AutoGoal, r: () => number, n: number, spread: number, big = 1): Body[] {
  const out: Body[] = [], d = Math.hypot(g.x - s.x, g.z - s.z), ux = (g.x - s.x) / d, uz = (g.z - s.z) / d;
  for (let i = 0; i < n * 20 && out.length < n; i++) {
    const t = 30 + r() * (d - 60), side = (r() * 2 - 1) * spread, rad = (1.5 + r() * r() * 9) * big;
    const x = s.x + ux * t - uz * side, z = s.z + uz * t + ux * side;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + rad + 3)) continue;
    out.push({ x, z, r: rad, vx: (r() - 0.5) * 2, vz: (r() - 0.5) * 2 });
  }
  return out;
}

const COURSES: Course[] = [
  { name: 'Open space, gate anywhere', make: (r) => { const s = start(r); return { ship: s, goal: goalAt(s, r, 500, true), obs: [] }; } },
  { name: 'Open space, at speed, gate behind', make: (r) => { const s = start(r, TOP); return { ship: s, goal: goalAt(s, r, 400, true, 0.35) && (() => { const a = s.heading + Math.PI + (r() * 2 - 1) * 0.6; return { x: Math.cos(a) * 400, z: -Math.sin(a) * 400, r: 14, through: true }; })(), obs: [] }; } },
  { name: 'Stop at a place', make: (r) => { const s = start(r, r() * TOP); return { ship: s, goal: goalAt(s, r, 150 + r() * 300, false), obs: [] }; } },
  { name: 'Rock field to the gate', make: (r) => { const s = start(r); const g = goalAt(s, r, 500, true, 0.8); return { ship: s, goal: g, obs: field(s, g, r, 45, 40) }; } },
  { name: 'Dense rock field', make: (r) => { const s = start(r); const g = goalAt(s, r, 450, true, 0.5); return { ship: s, goal: g, obs: field(s, g, r, 80, 35) }; } },
  { name: 'Big rock dead ahead', make: (r) => { const s = start(r); const g = goalAt(s, r, 400, true, 0.2); const mx = g.x * 0.5, mz = g.z * 0.5; return { ship: s, goal: g, obs: [{ x: mx + (r() - 0.5) * 4, z: mz + (r() - 0.5) * 4, r: 22 + r() * 10, vx: 0, vz: 0 }] }; } },
  { name: 'Stop in a rock field', make: (r) => { const s = start(r); const g = goalAt(s, r, 350, false, 1); return { ship: s, goal: g, obs: field(s, g, r, 40, 45) }; } },
  {
    name: 'Thick field all round', make: (r) => {
      const s = start(r); const g = goalAt(s, r, 450, true); const obs: Body[] = [];
      for (let i = 0; i < 4000 && obs.length < 420; i++) {
        const x = (r() * 2 - 1) * 330, z = (r() * 2 - 1) * 330, rad = 2 + r() * r() * 7;
        if (Math.hypot(x, z) < 15 || Math.hypot(x - g.x, z - g.z) < 25 || obs.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + rad + 4)) continue;
        obs.push({ x: x + g.x / 2, z: z + g.z / 2, r: rad, vx: 0, vz: 0 });
      }
      return { ship: s, goal: g, obs: obs.filter((o) => Math.hypot(o.x - s.x, o.z - s.z) > o.r + 12) };
    },
  },
  {
    name: 'Hulls crossing', make: (r) => {
      const s = start(r); const g = goalAt(s, r, 500, true, 0.4); const d = Math.hypot(g.x, g.z), ux = g.x / d, uz = g.z / d, obs: Body[] = [];
      for (let i = 0; i < 6; i++) { const t = 80 + i * 60, side = (r() < 0.5 ? -1 : 1) * (40 + r() * 30), sp = 8 + r() * 10; obs.push({ x: ux * t - uz * side, z: uz * t + ux * side, r: 4, vx: (uz * side > 0 ? 1 : -1) * 0 + (side > 0 ? uz : -uz) * sp, vz: (side > 0 ? -ux : ux) * sp }); }
      return { ship: s, goal: g, obs };
    },
  },
];

interface Run { reached: boolean; t: number; contacts: number; flips: number; overshoot: number; laps: number; straight: number }

function fly(c: Course, seed: number): Run {
  const r = rng(seed * 7919 + c.name.length);
  const { ship: s, goal: g, obs } = c.make(r);
  const straight = Math.hypot(g.x - s.x, g.z - s.z);
  let t = 0, contacts = 0, flips = 0, lastTurn = 0, turned = 0, overshoot = 0, inside = false, reached = false;
  const touching = new Set<number>();
  const memo = newAutoMemo();
  const limit = 90;
  while (t < limit) {
    for (const o of obs) { o.x += o.vx * STEP; o.z += o.vz * STEP; }
    const near = obs.filter((o) => Math.abs(o.x - s.x) < 160 && Math.abs(o.z - s.z) < 160);
    const ctl = autoControls(s, g, hull, near, false, false, memo);
    if (Math.sign(ctl.turn) !== 0 && Math.abs(ctl.turn) > 0.3) { if (lastTurn && Math.sign(ctl.turn) !== lastTurn) flips++; lastTurn = Math.sign(ctl.turn); }
    const h0 = s.heading;
    stepShip(s, ctl, hull, STEP);
    turned += Math.abs(s.heading - h0);
    // contact: the ship pushed out, as the world does
    obs.forEach((o, i) => {
      const dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz), min = o.r + SHIP_R;
      if (d < min) { if (!touching.has(i)) contacts++; touching.add(i); const n = d || 1; s.x = o.x + (dx / n) * min; s.z = o.z + (dz / n) * min; const vn = (s.vx * dx + s.vz * dz) / n; if (vn < 0) { s.vx -= 1.4 * vn * dx / n; s.vz -= 1.4 * vn * dz / n; } }
      else touching.delete(i);
    });
    t += STEP;
    const d = Math.hypot(g.x - s.x, g.z - s.z);
    if (g.through) { if (d < g.r) { reached = true; break; } }
    else {
      if (d <= g.r) inside = true;
      if (inside) overshoot = Math.max(overshoot, d - g.r);
      if (arrived(s, g) && Math.hypot(s.vx, s.vz) < TOP * 0.25) { reached = true; break; }
    }
  }
  return { reached, t, contacts, flips, overshoot, laps: turned / (Math.PI * 2), straight };
}

const f1 = (n: number) => n.toFixed(1), f2 = (n: number) => n.toFixed(2);
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))]! : 0; };

const BEFORE = [
  '| Open space, gate anywhere | 100% | 13.3 s | 1.04x | 0.00 | 0% | 0.00 | 0.51 | 0.0 |',
  '| Open space, at speed, gate behind | 100% | 11.6 s | 1.13x | 0.00 | 0% | 0.00 | 0.53 | 0.0 |',
  '| Stop at a place | 100% | 9.1 s | 1.19x | 0.00 | 0% | 0.00 | 0.51 | 0.0 |',
  '| Rock field to the gate | 93% | 49.1 s | 3.84x | 0.98 | 55% | 1.01 | 28.60 | 0.0 |',
  '| Dense rock field | 52% | 67.5 s | 5.87x | 1.27 | 68% | 0.96 | 34.00 | 0.0 |',
  '| Big rock dead ahead | 100% | 11.4 s | 1.12x | 0.00 | 0% | 0.05 | 0.35 | 0.0 |',
  '| Stop in a rock field | 97% | 46.8 s | 5.23x | 1.07 | 58% | 0.98 | 25.93 | 0.0 |',
  '| Thick field all round | 39% | 27.0 s | 2.35x | 0.99 | 33% | 0.85 | 36.89 | 0.0 |',
  '| Hulls crossing | 100% | 16.0 s | 1.25x | 0.18 | 18% | 0.35 | 1.72 | 0.0 |',
];

it('autopilot report', () => {
  const rows: string[] = [];
  const out: Record<string, unknown> = {};
  for (const c of COURSES) {
    const runs = Array.from({ length: RUNS }, (_, i) => fly(c, i + 1));
    const ok = runs.filter((x) => x.reached);
    const ideal = ok.map((x) => x.t / (x.straight / TOP));
    const row = {
      reached: ok.length / runs.length, time: mean(ok.map((x) => x.t)), slow: mean(ideal), contacts: mean(runs.map((x) => x.contacts)),
      hitRuns: runs.filter((x) => x.contacts > 0).length / runs.length, flips: mean(runs.map((x) => x.flips / x.t)), laps: pct(runs.map((x) => x.laps), 0.9), overshoot: pct(runs.map((x) => x.overshoot), 0.9),
    };
    out[c.name] = row;
    rows.push(`| ${c.name} | ${Math.round(row.reached * 100)}% | ${f1(row.time)} s | ${f2(row.slow)}x | ${f2(row.contacts)} | ${Math.round(row.hitRuns * 100)}% | ${f2(row.flips)} | ${f2(row.laps)} | ${f1(row.overshoot)} |`);
  }
  const md = [
    '# Autopilot report',
    '',
    `\`npm run pilot:autopilot\`: ${RUNS} seeded runs a course, flown through the ship's own flight model (tools/autopilot.pilot.ts).`,
    'Slow is the time against a straight run at top speed. Contacts are touches of rock or hull a run; hit runs, the share with any.',
    'Wobble is helm reversals a second. Laps (90th centile) is how much she turned, in whole turns. Overshoot (90th) is how far past a stop she sailed, units.',
    '',
    '| Course | Reached | Time | Slow | Contacts | Hit runs | Wobble | Laps | Overshoot |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
    '## Before (12 December 2026)',
    '',
    'The same courses flown by the first autopilot (#776), which pointed the nose at the goal and let each rock ahead shove the course',
    'sideways. In a field the shoves fought each other and she span on the spot, scraping rock.',
    '',
    '| Course | Reached | Time | Slow | Contacts | Hit runs | Wobble | Laps | Overshoot |',
    '|---|---|---|---|---|---|---|---|---|',
    ...BEFORE,
    '',
  ].join('\n');
  writeFileSync(process.env.AUTOPILOT_OUT ?? 'docs/AUTOPILOT.md', md);
  console.log(md);
}, 600_000);

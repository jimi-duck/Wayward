import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { budgets } from '../src/sim/bay';
import { isWay } from '../src/content/parts';
import { HOLD_MAX } from '../src/sim/breakout';
import { regionOf, sysById } from '../src/sim/chart';
import { endSortie, newJourney, plot, sortieDef, type Journey } from '../src/sim/journey';
import { World } from '../src/sim/world';
import { flyWorld, type Strategy } from './pilot';
import { planRoute } from './route';

// ── the upgrade economy on the road ───────────────────────────────────────
// `npm run pilot:upgrades` flies the authored road, Cerro to the Threshold, with its hub
// systems, the way pilot:person does (jobs taken, a while mining before each gate), once for
// each build and seed, and writes docs/BALANCE-UPGRADES.md: what a ship has fitted and how
// much Cyrite sits unspent at each stop, where it docked at a work bay, and what the road costs
// a ship that fits nothing. It is the baseline the upgrade rework is measured against.
//
//   UPG_SEEDS=3     seeds a build (5000, 5017, 5034, ...)
//   UPG_BUILDS=...  comma list of builds: wide, torpedo, laser, none (default all four)
//   UPG_LOG=path    a line a stop
//
// Pilot numbers, not playtests: the pilot dodges better than most people and buys by a list.

const SEEDS = Number(process.env.UPG_SEEDS ?? 3);
const LOG = process.env.UPG_LOG;
const BUILDS: Record<string, Strategy | null> = {
  wide: { kind: 'wide' },
  torpedo: { kind: 'focus', branch: 'torpedo', second: 'defence' },
  laser: { kind: 'focus', branch: 'laser', second: 'mobility' },
  none: null,
};
const PICKED = (process.env.UPG_BUILDS ?? Object.keys(BUILDS).join(',')).split(',').filter((b) => b in BUILDS);
const LEG_NAMES = ['The Reach', 'The Marches', 'The Salvage Belt', 'The Drift Deep', 'The Breaker Yards', 'The Free Ports', 'The Hollows', 'The Last Lanes'];

interface Stop {
  n: number;
  name: string;
  leg: number;
  /** Cyrite aboard as the stop ended, and the levels fitted beyond stock. */
  purse: number;
  built: number;
  /** Levels fitted at this stop. */
  bought: number;
  /** Docked at a work bay here. */
  bay: boolean;
  /** The purse sat at the hold's cap at some point here (income past it is lost). */
  capped: boolean;
  time: number;
  combat: number;
  platesLost: number;
  wrecked: boolean;
  load: string;
}

interface Run { build: string; seed: number; reached: boolean; stuck: string | null; stops: Stop[] }

// a way is a level of its Mark (content/parts.ts WAYS), counted there already
const levelsOf = (lv: Record<string, number>) => Object.entries(lv).reduce((a, [id, n]) => a + (isWay(id) ? 0 : n), 0);

function fly(build: string, seed: number): Run {
  const strat = BUILDS[build] ?? { kind: 'wide' as const };
  const j: Journey = newJourney(seed, false, 'road', undefined, true);
  const stock = levelsOf(j.carry.levels ?? {}) || 1;
  const run: Run = { build, seed, reached: false, stuck: null, stops: [] };
  for (let n = 0; j.status !== 'over' && n < 90; n++) {
    if (j.status === 'chart') plot(j, planRoute(j));
    const def = sortieDef(j);
    const leg = Math.max(0, regionOf(sysById(j.chart, j.at)));
    const w = new World(seed * 31 + n * 7 + 1, { mode: 'breakout', sortie: def, carry: j.carry });
    // the barrel-roll secret (world.ts chainRoll) pays 999,999 and lifts the cap; the pilot rolls often enough to find it, which says nothing about the economy
    (w as unknown as { chainRoll: () => void }).chainRoll = () => {};
    const before = levelsOf(w.levels);
    let bay = false, capped = false;
    const res = flyWorld(w, seed * 31 + n, strat, {
      maxTime: 1800, breakout: true, policy: 'take', chase: true, linger: { cyrite: 45, secs: 180 }, noShop: BUILDS[build] === null,
      watch: (ww) => { if (ww.docked) bay = true; if (ww.cyrite >= HOLD_MAX) capped = true; },
    });
    if (w.phase !== 'over') { run.stuck = def.script ?? def.name; break; }
    const { use, cap } = budgets(w.levels);
    const s: Stop = {
      n, name: def.script ?? def.name, leg, purse: Math.round(w.cyrite), built: levelsOf(w.levels) - stock, bought: levelsOf(w.levels) - before,
      bay, capped, time: Math.round(w.runTime), combat: Math.round(res.combat), platesLost: w.run.platesLost, wrecked: !w.alive,
      load: `${use.load}/${cap.load}`,
    };
    run.stops.push(s);
    if (LOG) appendFileSync(LOG, `${build} ${seed} #${n} ${s.name} purse=${s.purse} built=${s.built} bought=${s.bought} bay=${bay} capped=${capped} lost=${s.platesLost} wrecked=${s.wrecked}\n`);
    endSortie(j, w.result());
  }
  run.reached = j.status === 'over' && j.end === 'through';
  return run;
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const range = (a: number[]) => (a.length ? (Math.min(...a) === Math.max(...a) ? `${Math.min(...a)}` : `${Math.min(...a)} to ${Math.max(...a)}`) : '');
const pct = (n: number) => `${Math.round(n * 100)}%`;

it('flies the road for each build and folds the report', { timeout: 14_400_000 }, () => {
  const runs: Run[] = [];
  for (const b of PICKED) for (let i = 0; i < SEEDS; i++) runs.push(fly(b, 5000 + i * 17));

  const ends = PICKED.map((b) => {
    const rs = runs.filter((r) => r.build === b);
    const st = rs.flatMap((r) => r.stops);
    return `| ${b} | ${rs.length} | ${rs.filter((r) => r.reached).length} | ${st.filter((s) => s.wrecked).length} | ${range(rs.map((r) => r.stops[r.stops.length - 1]?.built ?? 0))} | ${range(rs.map((r) => Math.max(0, ...r.stops.map((s) => s.purse))))} | ${st.filter((s) => s.capped).length} | ${Math.round(mean(rs.map((r) => r.stops.reduce((a, s) => a + s.time, 0))) / 60)} |`;
  });

  const legs = PICKED.flatMap((b) => {
    const rs = runs.filter((r) => r.build === b);
    return LEG_NAMES.map((nm, leg) => {
      const st = rs.flatMap((r) => r.stops.filter((s) => s.leg === leg));
      if (!st.length) return '';
      const lastOf = rs.map((r) => r.stops.filter((s) => s.leg === leg).pop()).filter((s): s is Stop => !!s);
      return `| ${b} | ${nm} | ${mean(lastOf.map((s) => s.built)).toFixed(1)} | ${mean(lastOf.map((s) => s.purse)).toFixed(0)} | ${(st.reduce((a, s) => a + s.bought, 0) / rs.length).toFixed(1)} | ${(st.filter((s) => s.bay).length / rs.length).toFixed(1)} | ${pct(mean(st.map((s) => s.combat / Math.max(1, s.time))))} | ${(st.reduce((a, s) => a + s.platesLost, 0) / rs.length).toFixed(1)} | ${st.filter((s) => s.wrecked).length} |`;
    }).filter(Boolean);
  });

  // stop by stop for the first build that fits parts: where the purse stalls
  const lead = PICKED.find((b) => BUILDS[b] !== null);
  const leadRuns = runs.filter((r) => r.build === lead);
  const names = leadRuns[0]?.stops.map((s) => s.name) ?? [];
  const stops = names.map((nm, i) => {
    const st = leadRuns.map((r) => r.stops[i]).filter((s): s is Stop => !!s && s.name === nm);
    return `| ${i + 1} | ${nm} | ${st.filter((s) => s.bay).length}/${st.length} | ${range(st.map((s) => s.bought))} | ${range(st.map((s) => s.built))} | ${range(st.map((s) => s.purse))} |`;
  });

  const md = `# Upgrade economy on the road

Generated by \`npm run pilot:upgrades\` (tools/upgrades.pilot.ts): the scripted pilot flew the authored road,
Cerro to the Threshold with its hub systems, ${SEEDS} seeds for each build. It takes every job, mines a while before
each Jump Gate and fits parts by a list whenever it docks at a work bay: **wide** spreads over every system,
**torpedo** leans on torpedoes then defence, **laser** on lasers then the drive, **none** fits nothing. Pilot numbers,
not playtests: it dodges better than most people and buys by a list. The hold holds ${HOLD_MAX} Cyrite.

The report the upgrade rework (December 2026) is measured against. Its targets: a part worth buying at every dock,
the purse under 300 at every region gate, nothing lost to the hold's cap, and a ship that fits nothing still failing.
The report for the old eight-region chart is in [archive/BALANCE-UPGRADES-2026-11.md](archive/BALANCE-UPGRADES-2026-11.md).

## Each build

| Build | Journeys | Reached the Threshold | Wrecks | Parts at the end | Highest purse | Stops at the cap | Minutes |
|---|---|---|---|---|---|---|---|
${ends.join('\n')}

## Region by region

Parts and purse as each region ends (mean); bought, bay docks and plates lost are per journey over the region.

| Build | Region | Parts | Purse | Bought | Bay docks | In combat | Plates lost | Wrecks |
|---|---|---|---|---|---|---|---|---|
${legs.join('\n')}

## Stop by stop (${lead ?? 'none'})

Where it docked at a work bay, what it bought there, and the purse as it left.

| # | Stop | Bay | Bought | Parts | Purse |
|---|---|---|---|---|---|
${stops.join('\n')}
`;
  writeFileSync(new URL('../docs/BALANCE-UPGRADES.md', import.meta.url), md);
});

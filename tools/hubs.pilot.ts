import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { sysById } from '../src/sim/chart';
import { newJourney, options, plot, sortieDef, type Journey } from '../src/sim/journey';
import { World } from '../src/sim/world';
import { journeyAtHub } from '../src/sim/skip';
import { flyWorld, type Policy, type Strategy } from './pilot';

// ── the hub slice's balance report ────────────────────────────────────────
// `npm run pilot:hubs` flies Halden's Reach as a hub system (content/hubs.ts,
// `?hubs`): the scripted pilot arrives with the opening behind it and flies until
// the dark Jump Gate takes it to the Narrows. Two ways to play it: the story only
// (Ilse's order, the relay, the gate) and everything (each point of interest on
// the scan first). It writes docs/BALANCE-HUBS.md: minutes in the system, how
// many got through, the wrecks, the places visited and the hulls that came.
// HUB_RUNS trades precision for speed.

const RUNS = Number(process.env.HUB_RUNS ?? 6);
/** HUB=kessel flies the Marches' hub (Kessel Hold, through the Narrows) and writes docs/BALANCE-HUBS-MARCHES.md instead; HUB=belt the
 * Salvage Belt's (Kessler's Wreck, through the Rift) and docs/BALANCE-HUBS-BELT.md; HUB=deep the Drift Deep's (Lantern Mile, through the
 * Scrapgate) and docs/BALANCE-HUBS-DEEP.md. */
const KESSEL = process.env.HUB === 'kessel';
const BELT = process.env.HUB === 'belt';
const DEEP = process.env.HUB === 'deep';
const YARDS = process.env.HUB === 'yards';
const HOLLOWS = process.env.HUB === 'hollows';
const LAST = process.env.HUB === 'last';
const STRAT: Strategy = { kind: 'focus', branch: 'torpedo', second: 'defence' };
const WAYS: Array<{ name: string; visit: boolean; policy: Policy }> = [
  { name: 'story only', visit: false, policy: 'fight' },
  { name: 'everything', visit: true, policy: 'fight' },
];

interface Run { time: number; through: boolean; wrecked: boolean; stuck: boolean; visited: number; order: boolean; hulls: number; first: number; clocks: number; calloway: boolean }

/** A hub journey at Halden's Reach, flown there from Ringhold. */
function atHalden(seed: number): Journey {
  const j = newJourney(seed, false, 'road', undefined, true);
  const line = j.chart.systems.filter((s) => s.col >= 1 && s.col <= 3 && s.name !== 'Northfold').sort((a, b) => a.col - b.col);
  j.trail = [j.chart.home, ...line.map((s) => s.id)];
  j.at = line[line.length - 1]!.id;
  j.status = 'chart';
  j.dest = null;
  j.carry.flags.push('archive_woke', 'ship_stolen', 'codes_passed');
  plot(j, options(j)[0]!.to.id);
  return j;
}

function fly(seed: number, visit: boolean, policy: Policy): Run {
  const j = KESSEL ? journeyAtHub(seed, undefined, 'kessel') : BELT ? journeyAtHub(seed, undefined, 'belt') : DEEP ? journeyAtHub(seed, undefined, 'deep') : YARDS ? journeyAtHub(seed, undefined, 'yards') : HOLLOWS ? journeyAtHub(seed, undefined, 'hollows') : LAST ? journeyAtHub(seed, undefined, 'last') : atHalden(seed);
  const def = sortieDef(j);
  if (!def.hub) throw new Error(`not a hub: ${sysById(j.chart, j.at).name}`);
  const w = new World(seed * 31 + 1, { mode: 'breakout', sortie: def, carry: j.carry });
  let hulls = 0, first = Infinity;
  const seen = new Set<number>();
  flyWorld(w, seed * 31, STRAT, {
    maxTime: 3600, breakout: true, policy, visit,
    watch: (ww, evs) => {
      if (process.env.HUB_DEBUG) for (const e of evs) if (e.type === 'shipHit') appendFileSync(process.env.HUB_DEBUG, `    hit ${Math.floor(ww.runTime)}s ${e.source} plates ${e.plates} at ${e.x.toFixed(0)},${e.z.toFixed(0)}\n`);
      if (process.env.HUB_DEBUG && Math.floor(ww.runTime) % 60 === 0 && Math.floor(ww.runTime - 1 / 60) % 60 !== 0) appendFileSync(process.env.HUB_DEBUG, `  ${Math.floor(ww.runTime)}s plates ${ww.plates} heat ${ww.bk!.heat.toFixed(2)} hostiles ${ww.aliens.filter((a) => ww.committed(a)).length} x ${ww.ship.x.toFixed(0)} z ${ww.ship.z.toFixed(0)} uplink ${ww.uplink.toFixed(2)}\n`); for (const a of ww.aliens) if (!seen.has(a.id) && !a.ward && !a.civil && ww.committed(a)) { seen.add(a.id); hulls++; first = Math.min(first, ww.runTime); } },
  });
  const areas = w.bk!.areas ?? [];
  if (process.env.HUB_DEBUG && !w.alive) appendFileSync(process.env.HUB_DEBUG, `  stage ${w.stage?.def.id} st ${Math.round(w.stage?.x ?? 0)},${Math.round(w.stage?.z ?? 0)} taken ${w.stage?.taken} reads ${(w.stage?.run as unknown as {reads?: number})?.reads} enc ${w.encounter?.id} ${Math.round(w.encounter?.x ?? 0)},${Math.round(w.encounter?.z ?? 0)} area ${(w as unknown as {area: string}).area} near: ${w.aliens.filter((a) => Math.hypot(a.x - w.ship.x, a.z - w.ship.z) < 300).map((a) => `${a.variant ?? a.kind}${a.ward ? '(ward ' + a.ward.temper + ')' : ''}:${a.faction}${a.extra ? '+x' : ''}${a.escort ? '+e' : ''}/${a.mode}`).join(' ')}\n`);
  if (process.env.HUB_DEBUG) appendFileSync(process.env.HUB_DEBUG, `${`seed ${seed} visit ${visit} t ${w.runTime.toFixed(0)} alive ${w.alive} heat ${w.bk!.heat.toFixed(2)} hulls ${hulls} flags ${[...w.flags].filter((f) => /poi|relay|order|brook|toll/.test(f)).join(',')}`}\n`);
  return {
    time: w.runTime, through: w.alive && w.phase === 'over', wrecked: !w.alive, stuck: w.alive && w.phase !== 'over',
    visited: areas.filter((a) => w.flags.has(`poi_${a.script}`)).length, order: KESSEL ? w.flags.has('moot_heard') : BELT ? w.flags.has('frag_blackbox') : DEEP ? w.flags.has('ring_seen') : YARDS ? w.flags.has('frag_witnesses') : HOLLOWS ? w.flags.has('voices_heard') : LAST ? w.flags.has('light_3') : w.flags.has('frag_order') || w.flags.has('order_aboard'), hulls, first, clocks: w.clocksHit, calloway: w.callowayMet,
  };
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const mmss = (s: number) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };

it('flies Halden’s Reach as a hub', { timeout: 7_200_000 }, () => {
  const rows: string[] = [];
  for (const way of WAYS) {
    const res: Run[] = [];
    for (let i = 0; i < RUNS; i++) res.push(fly(4000 + i * 17, way.visit, way.policy));
    const ok = res.filter((r) => r.through);
    const firsts = res.map((r) => r.first).filter(Number.isFinite);
    rows.push(`| ${way.name} | ${ok.length}/${res.length} | ${res.filter((r) => r.wrecked).length} | ${res.filter((r) => r.stuck).length} | ${ok.length ? mmss(mean(ok.map((r) => r.time))) : '—'} | ${ok.length ? `${mmss(Math.min(...ok.map((r) => r.time)))} to ${mmss(Math.max(...ok.map((r) => r.time)))}` : '—'} | ${mean(res.map((r) => r.visited)).toFixed(1)} | ${res.filter((r) => r.order).length}/${res.length} | ${mean(res.map((r) => r.hulls)).toFixed(1)} | ${firsts.length ? mmss(mean(firsts)) : '—'} | ${mean(res.map((r) => r.clocks)).toFixed(1)} | ${res.filter((r) => r.calloway).length}/${res.length} |`);
  }
  const doc = `# Balance: the hub slice (Halden's Reach)

Generated by \`npm run pilot:hubs\` (${RUNS} runs a row; the torpedo pilot). Halden's Reach as a hub system
(content/hubs.ts, \`?hubs\`): a ${4000}-unit system with Tallyhouse, Miners' Gap and the Kellern fuel dock as places
off the line, and a Jump Gate that is dark until the order is aboard and the relay is awake. Each run starts at the
arrival with the opening behind it and ends at the jump to the Narrows, a wreck, or an hour.

Targets (docs/HUBS.md, the slice): story only 12 to 20 minutes with the order in hand; everything 30 to 45 minutes;
nobody stuck; at most one wreck in six.

| Way | Through | Wrecked | Stuck | Minutes (mean) | Range | Places visited (of 3) | Order aboard | Hulls that came | First hull | Clocks run (of 3) | Calloway came |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

"Places visited" counts the dock too. "Hulls that came" counts hostile hulls committed to her (the pursuit and any job
or place's fight). The pilot is not a person: it flies straight to each place and sits there while the story comes.

## What the numbers said (4 December 2026)

- First cut (heat rate 0.3, a normal field): story only 6/6, visit everything 2/6 with four wrecks, mostly rock and
  bulwark collisions on the long flights (28 of 37 hits) and rams once the heat passed 0.6.
- Now (heat rate 0.2, 60% of the rock, at most two bulwarks): both ways get through 6/6. The long open flights
  between places were the danger, not the fights.
- Both are quicker than the targets (story only about 8 minutes, everything about 10): the pilot flies straight at
  each place and the next. A person who looks around will take longer. Not played by hand yet.
- With the places' old jobs met in person (Brook's transport at the dock, the pirate toll at Miners' Gap): story only
  6/6, about 8 minutes (one run that let the transport go was through in 4); everything 5/6 with one wreck, a toll
  fight lost with the heat at 0.94. The toll was broken in the other five. Within the target of one wreck in six.
- Story delivery (4 December 2026, 16 runs a row, the pilot answering the Board right as a player who found the clues
  would; \`BOARD=wrong\` answers it blind): story only 15/16, everything 14/16, the same wrecks as before the flight
  voice, the Board, the echo and the chase clocks (16 runs on the commit before them: 15/16 and 14/16). The clocks ran
  0.5 and 1.3 of 3 on average, and Calloway's cutter came in 2 runs of 16. Six-run rows swing by a wreck either way.
`;
  if (LAST) {
    const last = `# Balance: the Last Lanes as a hub (the Last Toll)

Generated by \`HUB=last npm run pilot:hubs\` (${RUNS} runs a row; the torpedo pilot). The Last Toll as a hub system
(content/hubs.ts \`l_toll\`): Oren's three lights (Thin Gap, Dimrim, Lone Step) and Dusk Mark as places, and a Jump Gate dark
until she has answered Oren at each light, in order, and woken the chorus Sentinel. Each run starts at the arrival through the
Seam and ends at the jump to Wane Rest, a wreck, or an hour. Targets as the Reach's.

| Way | Through | Wrecked | Stuck | Minutes (mean) | Range | Places visited (of 4) | Third light answered | Hulls that came | First hull | Clocks run (of 3) | Calloway came |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

- First cut (the stops' own Thren, 0.44, and a hub Thren of 0.1 that only raised it): story only 1/6, everything 0/6. Thren
  swarms, drawn by gunfire, wrecked every run at or just past the Sentinel. A hub's Thren now rules over its stop's
  (sim/journey.ts); at 0.1 still 2/6 and 1/6, so the Last Lanes have none: the Patience is the fight out here.
- With no Thren: story only 6/6, everything 5/6 (one wreck in six), within the target.
`;
    writeFileSync('docs/BALANCE-HUBS-LAST.md', last);
    console.log(last);
    return;
  }
  if (HOLLOWS) {
    const hollows = `# Balance: the Hollows as a hub (Hollowforge)

Generated by \`HUB=hollows npm run pilot:hubs\` (${RUNS} runs a row; the torpedo pilot). Hollowforge as a hub system
(content/hubs.ts \`h_forge\`): the Foundry Berth, an unmanned work bay (nothing human lives here); Palecairn, Coldvault, Ghostcinder and Gaunt Watch as places, and
a Jump Gate dark until she has flown by the pattern, heard the two voices at Palecairn and woken the foundry's loud Sentinel. Each
run starts at the arrival through the Tollgate and ends at the jump to the Seam, a wreck, or an hour. Targets as the Reach's.

| Way | Through | Wrecked | Stuck | Minutes (mean) | Range | Places visited (of 4) | Voices heard | Hulls that came | First hull | Clocks run (of 3) | Calloway came |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

- First cut (Hollowforge's leg chase left on, so its hunt came at once on top of the hub's): story only 3/6, everything 0/6. A
  hub stop no longer takes its leg's chase (sim/journey.ts). Story only then 6/6.
- Everything stayed 0/6 at first. Each run wrecked at an optional job, not on the story's path: Sable's crossing, the Ring's
  Centre at Gaunt Watch, or a distress beacon. Ghostcinder is a place to see (its old scene no longer sits on the place).
- Second pass (19 December 2026). A distress beacon (and the signals that play as one) drew a caller every 5 to 8 s for the whole
  event, held or not; now callers come only while she is at the beacon, three at most (sim/encounters.ts DISTRESS_CALLERS). The
  visiting pilot parked on each place's centre, which at Gaunt Watch is the Ring's Centre's burning core, and only flew a survey
  when it took jobs; it now parks half way in and always climbs out of a survey's core (tools/pilot.ts). Story only is 6/6 in
  every run since. No chance event starts inside a hub's place now (sim/world.ts): a distress call beside the swarm gate drew the
  Thren in. Everything went to 1/6.
- Third pass (24 December 2026). Nobody follows her into a place to see (sight: true, the swarm gate): a pursuer near it breaks off
  and none is sent while she is in it (World.pursue). Everything is 2/6, visiting 3.5 places of 4 (was 2.8). The wrecks left are
  late in a long run (7 to 9 minutes, Wanted about 0.35): the hub's drones and probes and Coldvault's tug strike together, and
  once ramming a Thren drift. One picket fewer on the tug strike changed nothing, so it stays. The story-only way is the one a
  player must get through, and it is 6/6.
- The Foundry Berth (upgrades rework, 24 December 2026) gives Hollowforge a work bay. This pilot flies the stock ship and never
  docks, so the berth only moves the seeds: story only went to 3/6 (wrecks to Thren rams and fire), everything 0/6. On the
  whole road (\`pilot:upgrades\`), ships with their parts lose no journey at Hollowforge, and spend 150 to 800 Cyrite there that
  used to sit in the hold to the Last Toll.
`;
    writeFileSync('docs/BALANCE-HUBS-HOLLOWS.md', hollows);
    console.log(hollows);
    return;
  }
  if (YARDS) {
    const yards = `# Balance: the Yards and Free Ports as a hub (Yard Nine)

Generated by \`HUB=yards npm run pilot:hubs\` (${RUNS} runs a row; the torpedo pilot). Yard Nine as a hub system
(content/hubs.ts \`y_nine\`): with Kellern's claim office (its dock), Mirren's Pier, Ninehaven and Torchwall as places, and a Jump
Gate dark until the first work order is aboard, Mirren's list is read and the yard's Sentinel is awake. Each run starts at the
arrival through the Slow Door and ends at the jump to the Breaker, a wreck, or an hour. Targets as the Reach's.

| Way | Through | Wrecked | Stuck | Minutes (mean) | Range | Places visited (of 4) | The Forty read | Hulls that came | First hull | Clocks run (of 3) | Calloway came |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

- First cut (heat rate 0.15, pickets and enforcers, a thin Thren drift): story only 0/6, everything 1/6. The pilot never went to
  Mirren's Pier: the need named no place, so neither the board nor the course pointed there. The need now names its area
  (\`at: 'area'\`), the board and the course lead to it, and the pilot follows the course as a person would.
- With the pier on the course: 1/2 and 1/2, about 25 to 38 hulls a run. Heat rate down to 0.1, no Thren (they are the Hollows'),
  lancers in place of enforcers: story only 5/6, everything 5/6, one wreck in six each, within the target. Heat starts at 0.4 this
  late on, so the first clock runs early; the yard's spill chase brings the first hull at about 0:55 either way.
`;
    writeFileSync('docs/BALANCE-HUBS-YARDS.md', yards);
    console.log(yards);
    return;
  }
  if (DEEP) {
    const deep = `# Balance: the Drift Deep as a hub (Lantern Mile)

Generated by \`HUB=deep npm run pilot:hubs\` (${RUNS} runs a row; the torpedo pilot). Lantern Mile as a hub system
(content/hubs.ts \`d_lantern\`): with Kindmere's Holdfast Stores (its dock), Hushlight and Stillwater as places, and a Jump Gate
dark until Ossie Raine has shown her the ring and the jammed Sentinel is awake. Each run starts at the arrival through the
Scrapgate (nothing before it played) and ends at the jump to the Slow Door, a wreck, or an hour. Targets as the Reach's.

| Way | Through | Wrecked | Stuck | Minutes (mean) | Range | Places visited (of 3) | Ring seen | Hulls that came | First hull | Clocks run (of 3) | Calloway came |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

- First cut (19 December 2026): story only 6/6 in about 2:45, everything 6/6. But Ossie's ferry only showed 66 to 104 s in (211 to
  217 s for the visiting pilot), and never while she sat at Kindmere's dock or a place: the hub's lead to it was a timer behind a
  radio line, and the hub's chained rows paused inside a place. Until then the marker sat on the dark Jump Gate.
- Now the ferry shows 14 s in, the ring is seen at about 50 s and the gate opens at about 110 s (was about 140). Story only is still
  6/6, but slower to the jump (about 5 minutes): the pilot now flies to Ossie before the dock, comes back to dock once the gate is
  open, and a chase at the clamps holds it there. A pilot's route, not a wait in the story. The visiting row swings by a wreck or two
  run to run (5/6, then 4/6); both wrecks came 15 minutes in, long after the ring, on its tour of jobs and places.
`;
    writeFileSync('docs/BALANCE-HUBS-DEEP.md', deep);
    console.log(deep);
    return;
  }
  if (BELT) {
    const belt = `# Balance: the Salvage Belt as a hub (Kessler's Wreck)

Generated by \`HUB=belt npm run pilot:hubs\` (${RUNS} runs a row; the torpedo pilot). Kessler's Wreck as a hub system
(content/hubs.ts \`b_kessler\`): 4,200 units, with the Scrap Exchange (its dock), the Graveyard, Kiln and Tarik's Lamps as places,
and a Jump Gate dark until Ada's recorder is cut free and the relay is awake. Each run starts at the arrival through the Rift
(nothing before it played) and ends at the jump to the Scrapgate, a wreck, or an hour. Targets as the Reach's.

| Way | Through | Wrecked | Stuck | Minutes (mean) | Range | Places visited (of 4) | Recorder aboard | Hulls that came | First hull | Clocks run (of 3) | Calloway came |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}
`;
    writeFileSync('docs/BALANCE-HUBS-BELT.md', belt);
    console.log(belt);
    return;
  }
  if (KESSEL) {
    const marches = `# Balance: the Marches as a hub (Kessel Hold)

Generated by \`HUB=kessel npm run pilot:hubs\` (${RUNS} runs a row; the torpedo pilot). Kessel Hold as a hub system
(content/hubs.ts \`m_kessel\`): 4,200 units, with the Claim Hall, Tamsin Field, the Long Walk and Gannet Reach as places,
and a Jump Gate dark until the moot has heard her and the relay is awake. Each run starts at the arrival through the
Narrows (nothing of the Reach played) and ends at the jump to the Rift, a wreck, or an hour. Targets as the Reach's.

| Way | Through | Wrecked | Stuck | Minutes (mean) | Range | Places visited (of 4) | Moot heard | Hulls that came | First hull | Clocks run (of 3) | Calloway came |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}
`;
    writeFileSync('docs/BALANCE-HUBS-MARCHES.md', marches);
    console.log(marches);
    return;
  }
  writeFileSync('docs/BALANCE-HUBS.md', doc);
  console.log(doc);
});

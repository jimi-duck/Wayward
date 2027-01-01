import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { STEP } from '../src/core/loop';
import { STORY_PLACES } from '../src/content/script/places';
import type { GameEvent } from '../src/sim/events';
import { guideTarget, hudLead, inFight } from '../src/sim/guide';
import { endSortie, newJourney, plot, sortieDef, type Journey } from '../src/sim/journey';
import { meets } from '../src/sim/places';
import { journeyAtHub, type HubPick } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { planRoute } from './route';

// ── the interaction audit ─────────────────────────────────────────────────
// `npx vitest run --config tools/vitest.config.ts tools/interaction.pilot.ts` flies the Story from a hub on, the way a
// player with the autopilot would: it follows the objective marker (guideTarget) at the ship's own speed, answers each
// card with its first answer, stops when it arrives and waits there. It changes nothing; it writes what a player would
// meet at each objective (INTERACT_OUT, default /tmp/interaction-audit.md):
//   · silence   · she is at the marker and nothing happens (no card, line, notice, flag or new marker) for a while
//   · vanish    · a hull or a story place she can see goes from the sky without being destroyed or jumping
//   · stuck     · the stop never lets her through its Jump Gate
// INTERACT_HUB=halden|kessel|belt picks where it starts; INTERACT_STOPS caps how many stops it flies.

const OUT = process.env.INTERACT_OUT ?? '/tmp/interaction-audit.md';
const HUB = (process.env.INTERACT_HUB ?? 'halden') as HubPick | 'cerro';
const STOPS = Number(process.env.INTERACT_STOPS ?? 40);
const SEED = Number(process.env.INTERACT_SEED ?? 7);
const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;
/** In view: a hull or place this near the ship (units, 1.4 km) is on screen or just off it. */
const VIEW = 140;
/** Seconds of nothing at a reached marker worth reporting. */
const QUIET = 8;

interface Seen { kind: string; faction: string; label: string; x: number; z: number; ward: boolean }

const lines: string[] = [];
const log = (s: string) => lines.push(s);

function flyStop(j: Journey, n: number): { done: boolean; name: string; secs: number } {
  const def = sortieDef(j);
  const w = new World(SEED * 131 + n, { mode: 'breakout', sortie: def, carry: j.carry });
  const name = `${def.name}${def.script ? ` (${def.script})` : ''}`;
  log(`\n## ${n}. ${name}\n`);
  let lead = '', leadAt = 0, arrivedAt = -1, lastResp = 0, quietLogged = false;
  let prevPlace: { id: string; x: number; z: number; look: string } | null = null;
  const prevAliens = new Map<number, Seen>();
  let flags = new Set(w.flags);
  const t0 = Date.now();
  while (w.phase !== 'over' && w.alive && w.runTime < 1200 && Date.now() - t0 < 240_000) {
    const t = w.runTime;
    w.ship.invuln = 99;
    const open = w.comms ?? w.call;
    if (open) {
      // the first answer she can give: one that costs what she lacks (Hollowforge's "Vent six Cyrite" with none aboard) is refused,
      // and the card stays open, as it does for a player
      let said = open.def.choices[0]!.id;
      for (const c of open.def.choices) { said = c.id; w.answer(c.id); if ((w.comms ?? w.call) !== open) break; }
      log(`- ${t.toFixed(0)} s · card **${open.def.id}** (${open.def.from ?? ''}: “${(open.def.title ?? '')}”) · answered ${said}`);
      lastResp = t;
      continue;
    }
    if (w.phase === 'meet') { const b = w.berthDue()!; log(`- ${t.toFixed(0)} s · ${w.berthBoat} alongside · ${b.id}`); w.berthSeen(b.id); lastResp = t; continue; }
    if (w.phase === 'dock') { const b = w.berthDue(); if (b) { log(`- ${t.toFixed(0)} s · berth ${b.id}`); w.berthSeen(b.id); } else w.undock(); log(`- ${t.toFixed(0)} s · docked and out`); lastResp = t; continue; }
    if (w.phase === 'bay') { w.closeBay(); continue; }
    if (w.phase === 'hail') { log(`- ${t.toFixed(0)} s · capital-ship hail answered`); w.answerHail(true); continue; }
    const g = hudLead(w) ?? guideTarget(w);
    const key = g ? `${g.kind}:${g.name}` : '';
    if (key !== lead) {
      const d = g ? Math.hypot(g.x - w.ship.x, g.z - w.ship.z) : 0;
      log(`- ${t.toFixed(0)} s · marker → ${key || 'none'}${g ? ` (${Math.round(d * 10)} m away)` : ''} · goal “${w.storyGoal().main ?? ''}”`);
      lead = key; leadAt = t; arrivedAt = -1; lastResp = t; quietLogged = false;
    }
    if (g && !w.autopilot) w.setAutopilot(true);
    const fight = inFight(w);
    w.step(STEP, { ...NO, fire: fight });
    const ev: GameEvent[] = w.drain();
    // what answered her
    for (const e of ev) {
      if (e.type === 'storyNotice') { log(`  - ${t.toFixed(0)} s · notice [${e.tone}] ${e.headline}${e.reason ? ` · ${e.reason}` : ''}`); lastResp = t; }
      else if (e.type === 'ping') { log(`  - ${t.toFixed(0)} s · radio ${e.from}: ${(e.gist ?? e.text).slice(0, 90)}`); lastResp = t; }
      else if (e.type === 'jobEnd' || e.type === 'sectorEventEnd' || e.type === 'sectorEvent') { log(`  - ${t.toFixed(0)} s · ${e.type} ${'name' in e ? e.name : ''} ${'text' in e ? e.text : ''}`); lastResp = t; }
      else if (e.type === 'placeDone') { log(`  - ${t.toFixed(0)} s · place done (${e.look}${e.pickup ? ', pickup' : ''}) · teal flash`); lastResp = t; }
    }
    const added = [...w.flags].filter((f) => !flags.has(f) && !/^(site:|poi_|seen_)/.test(f));
    if (added.length) { log(`  - ${t.toFixed(0)} s · flags + ${added.join(', ')}`); lastResp = t; }
    flags = new Set(w.flags);
    // she is there: is anything happening?
    if (g) {
      const d = Math.hypot(g.x - w.ship.x, g.z - w.ship.z);
      if (arrivedAt < 0 && d <= Math.max(g.r, 12)) { arrivedAt = t; lastResp = Math.max(lastResp, t); log(`  - ${t.toFixed(0)} s · arrived at ${key} (${(t - leadAt).toFixed(0)} s flying)`); }
      if (arrivedAt >= 0 && !quietLogged && t - lastResp >= QUIET) {
        quietLogged = true;
        log(`  - **SILENCE** ${t.toFixed(0)} s · at ${key} ${QUIET}+ s with nothing new · fight=${fight} gate=“${w.gateWhy}” goal=“${w.storyGoal().main ?? ''}” place=${w.storyPlace?.def.id ?? '-'} busy=${(w as unknown as { busy(): string }).busy()} nowCard=${(w as unknown as { nowCard: { id: string } | null }).nowCard?.id ?? '-'} near=${w.aliens.filter((a) => Math.hypot(a.x - w.ship.x, a.z - w.ship.z) < 120).map((a) => `${a.kind}/${a.faction}${a.ward ? '(ward)' : ''}${a.fleeing ? '(fleeing)' : ''}`).join(',')}${w.stage?.taken ? ` job=${w.stage.def.id} status=“${w.stage.run?.status ?? ''}”` : ''}`);
      }
      if (quietLogged && t - lastResp < 0.5) quietLogged = false;
    }
    // what went from the sky
    const sp = w.storyPlace;
    if (prevPlace && (!sp || sp.def.id !== prevPlace.id)) {
      const p = STORY_PLACES.find((x) => x.id === prevPlace!.id)!;
      const d = Math.hypot(prevPlace.x - w.ship.x, prevPlace.z - w.ship.z);
      const done = w.flags.has(p.done);
      const spent = w.spentPlaces.some((x) => x.id === p.id || (x.look === p.look && Math.hypot(x.x - prevPlace!.x, x.z - prevPlace!.z) < 4));
      const kept = meets(p) && done ? 'hull stays alongside as escort' : 'pickup' in p.act ? 'taken aboard' : spent ? 'stays in the sky, spent' : 'REMOVED from the sky';
      log(`  - ${t.toFixed(0)} s · place ${p.id} (${p.look}) leaves the scope ${done ? 'done' : 'NOT done'} at ${Math.round(d * 10)} m · ${kept}`);
    }
    prevPlace = sp ? { id: sp.def.id, x: sp.x, z: sp.z, look: sp.def.look } : null;
    const now = new Map(w.aliens.map((a) => [a.id, a]));
    for (const [id, a] of prevAliens) {
      if (now.has(id)) continue;
      const d = Math.hypot(a.x - w.ship.x, a.z - w.ship.z);
      if (d > VIEW) continue;
      const killed = ev.some((e) => e.type === 'alienDestroyed' && Math.hypot(e.x - a.x, e.z - a.z) < 8);
      const jumped = ev.some((e) => e.type === 'hullJumped' && Math.hypot(e.x - a.x, e.z - a.z) < 30);
      if (!killed) log(`  - ${t.toFixed(0)} s · hull ${a.kind}/${a.faction} “${a.label}” ${jumped ? 'jumped out' : '**VANISHED**'} ${Math.round(d * 10)} m from her${a.ward ? ' (traffic/ward)' : ''}`);
    }
    prevAliens.clear();
    for (const a of w.aliens) prevAliens.set(a.id, { kind: a.kind, faction: a.faction, label: (a as unknown as { label?: string }).label ?? '', x: a.x, z: a.z, ward: !!a.ward });
  }
  const done = w.phase === 'over' && w.alive;
  if (!done) log(`- **STUCK** at ${w.runTime.toFixed(0)} s · marker ${lead} · gate “${w.gateWhy}” · goal “${w.storyGoal().main ?? ''}” · alive=${w.alive}`);
  else log(`- through the Jump Gate at ${w.runTime.toFixed(0)} s`);
  endSortie(j, w.result());
  return { done, name, secs: w.runTime };
}

it('audits what happens at every objective', { timeout: 7_200_000 }, () => {
  const j = HUB === 'cerro' ? newJourney(SEED, false, 'road', undefined, true) : journeyAtHub(SEED, undefined, HUB);
  const sum: string[] = [];
  for (let n = 0; n < STOPS && j.status !== 'over'; n++) {
    if (j.status === 'chart') plot(j, planRoute(j));
    const r = flyStop(j, n);
    sum.push(`| ${n} | ${r.name} | ${r.done ? 'through' : 'STUCK'} | ${Math.round(r.secs)} |`);
    writeFileSync(OUT, `# Interaction audit (pilot)\n\n| # | Stop | Gate | Seconds |\n|---|---|---|---|\n${sum.join('\n')}\n${lines.join('\n')}\n`);
    if (!r.done) break;
  }
});

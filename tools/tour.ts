import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import type { PageView } from '../src/content/chapters';
import { memoryFlag, memoryOfCard } from '../src/content/memories';
import type { GameEvent } from '../src/sim/events';
import { bankAnswer, endSortie, plot, sortieDef, type Journey } from '../src/sim/journey';
import { storyTarget } from '../src/sim/guide';
import { topSpeed } from '../src/sim/ship';
import { stepOf } from '../src/sim/tutor';
import { World } from '../src/sim/world';
import { flyWorld, type Strategy } from './pilot';
import { planRoute } from './route';

// ── flying the story, and counting what it shows ──────────────────────────
// A scripted player follows the story from system to system: the pacing report (tools/pacing.pilot.ts) and the message budget
// (tests/budget.ts) fly the same one. `tour` also writes down every message she is shown, by kind.

/** The ship the scripted player builds: torpedoes, then plating. */
export const STRAT: Strategy = { kind: 'focus', branch: 'torpedo', second: 'defence' };

const blank = (o: Partial<InputFrame> = {}): InputFrame => ({ turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard', ...o });

/** The opening's lesson, flown plainly: laser the rock, fly to the Work Bay, laser another, refuse the raiders and shoot them. */
export function flyLesson(w: World, card: () => void, watch: (events: readonly GameEvent[]) => void): void {
  w.train();
  while (w.tutor && !w.tutor.done && w.phase !== 'over' && w.runTime < 900) {
    if (w.comms ?? w.call) { card(); const o = (w.comms ?? w.call)!; w.answer(o.choices.find((c) => c.ok && c.id !== 'pay')!.id); continue; }
    if (w.phase === 'dock') { w.undock(); continue; }
    if (w.phase === 'bay') { w.closeBay(); continue; }
    const s = w.ship, step = stepOf(w);
    let to: { x: number; z: number } | null = null, fire = false, torpedo = false, stop = 0;
    if (step === 'shoot') {
      const foe = w.aliens.filter((a) => w.tutor!.pirates.includes(a.id)).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
      to = foe ?? null; fire = true; torpedo = !!foe && Math.floor(w.runTime) % 3 === 0; stop = 26;
    } else if (step === 'bay') { to = w.bk!.port; stop = 4; }
    else {
      const rock = w.field.rocks.find((r) => r.id === w.tutor!.rockId);
      to = rock ?? w.pickups[0] ?? null; fire = !!rock; stop = rock ? 22 : 0;
    }
    let turn = 0, thrust = 0, brk = false;
    if (to) {
      const d = Math.hypot(to.x - s.x, to.z - s.z), want = Math.atan2(-(to.z - s.z), to.x - s.x);
      const off = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading)), v = Math.hypot(s.vx, s.vz) / topSpeed(w.hull);
      turn = Math.max(-1, Math.min(1, -off * 4));
      thrust = d > stop && Math.abs(off) < 0.6 && v < Math.min(0.7, d / 160 + 0.08) ? 1 : 0;
      brk = d < stop + 30 && v > 0.25;
    }
    w.step(STEP, blank({ turn, thrust, fire, torpedo, brk }));
    watch(w.drain());
  }
}

/** The kinds of message a player gets. `fight` is a warning in a fight: it comes on top of a system's budget. */
export type Told = 'pop' | 'dock' | 'radio' | 'notice' | 'page' | 'fight';
export interface Shown { t: number; kind: Told; id: string }
/** A goal as it came up: what it was, and how far off (units, ten metres each). */
export interface Leg { t: number; goal: string; far: number }
export interface Toured { name: string; script: string; through: boolean; shown: Shown[]; legs: Leg[] }

/**
 * Radio lines and notices said because of the fight she is in, or the traffic round her: what just happened, never the story. (So is the
 * owner's secret for ten barrel rolls in a row, which the scripted player sets off by accident, dodging.)
 */
const FIGHT = /^(Secret found$|swarm_warn|now_thren$|mis_|say_.*_threat$|warn_|traffic_|den_|patrol|relay_|now_core_ships|cover_|gantry_|claim_|They heard that$|Custody’s here$|Thren coming$|Sentinel guarded$|Seen$)/;

/**
 * Fly `stops` systems of a journey as a player who follows the story does, and list what each showed her: pop-ups (every card, a job's call
 * with them), dock scenes, radio lines, notices (a job's "complete" or "failed" with them) and the pages between systems. And each goal as it
 * came up, with how far off it was.
 *
 * It is one world all the way, as in the game (main.ts startSortie). Until 2 January 2027 this made a new one for each system, which is a game
 * closed and opened again at every gate, and it hid what was wrong with a system flown into (tests/flown-into.test.ts).
 */
export function tour(j: Journey, stops: number, fly = { cyrite: 45, secs: 180 }): Toured[] {
  const out: Toured[] = [], seed = j.seed;
  let w: World | null = null;
  for (let n = 0; j.status !== 'over' && out.length < stops; n++) {
    if (j.status === 'chart') plot(j, planRoute(j));
    const def = sortieDef(j);
    if (w) w.restart({ mode: 'breakout', sortie: def, carry: j.carry }); else w = new World(seed * 31 + 1, { mode: 'breakout', sortie: def, carry: j.carry });
    const seen = flySystem(w, j, n, fly);
    out.push(seen);
    if (w.phase !== 'over') break;
    // the opening lost before its gate is flown again from the top (main.ts restartOpening); a wreck flies the system again
    if (def.home && !w.run.escaped && n < 6) { out.pop(); continue; }
    endSortie(j, w.result());
    if (!seen.through) { out.pop(); if (n > stops + 6) break; }
  }
  return out;
}

/** One system of it, in the world as it stands. */
function flySystem(w: World, j: Journey, n: number, fly: { cyrite: number; secs: number }): Toured {
  const def = w.sortie, seed = j.seed;
  const shown: Shown[] = [], legs: Leg[] = [], answer = World.prototype.answer.bind(w), berth = World.prototype.berthSeen.bind(w);
  const keep = () => { if (j.status === 'sortie') bankAnswer(j, w.carry(), w.takePaid()); };
  // (a talk that goes on is one pop-up: a Sentinel's two questions share a panel; and one of Ada's memories is a page, wherever it opens)
  const card = (): null => { const o = w.comms ?? w.call; if (o && !o.def.talk) shown.push({ t: w.runTime, kind: memoryOfCard(o.def.id) ? 'page' : 'pop', id: o.def.id }); return null; };
  w.answer = (id) => { const ok = answer(id); if (ok) keep(); return ok; };
  w.berthSeen = (id) => { shown.push({ t: w.runTime, kind: 'dock', id }); berth(id); };
  let goal = '';
  const watch = (events: readonly GameEvent[]) => {
    // (her hull is made good as she goes: what counts here is what a system says to her and where it sends her, not how well the pilot fights)
    if (w.alive) w.plates = Math.max(w.plates, w.stats.maxPlates);
    for (const e of events) if (e.type === 'jobEnd') { shown.push({ t: w.runTime, kind: 'notice', id: `job:${e.id}` }); if (w.alive && w.phase !== 'over') keep(); }
    const g = storyTarget(w), key = g?.name ?? '';
    if (g && key !== goal) legs.push({ t: w.runTime, goal: key, far: Math.hypot(g.x - w.ship.x, g.z - w.ship.z) });
    goal = key;
  };
  if (def.home) flyLesson(w, card, watch);
  flyWorld(w, seed * 31 + n, STRAT, { maxTime: 1800, breakout: true, policy: 'take', chase: true, linger: fly, visit: false, answer: card, watch: (_w, events) => watch(events) });
  const through = w.alive && w.phase === 'over';
  const page: PageView | null = through ? w.pagePending() : null;
  if (page) { shown.push({ t: w.runTime, kind: 'page', id: page.kind === 'memory' ? memoryFlag(page.n) : page.stop }); w.pageSeen(page); }
  for (const l of w.floor.log) if (l.kind === 'voice' || l.kind === 'signal') shown.push({ t: l.t, kind: FIGHT.test(l.id) ? 'fight' : l.kind === 'voice' ? 'radio' : 'notice', id: l.id });
  shown.sort((a, b) => a.t - b.t);
  return { name: def.name, script: def.home ? 'cerro' : def.first ? 'audit' : def.script ?? def.name, through, shown, legs };
}

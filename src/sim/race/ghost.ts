import { TRIAL, type TrackId } from '../../content/race';
import type { DuelShipId } from '../../content/duel';
import { raceBot } from './bot';
import { IDLE_RACE, type RaceControls } from './drive';
import { RaceWorld } from './world';

// ── the time trial and its ghosts ──────────────────────────────────────────
// Alone on the lane, no pods, three laps against the clock (docs/RACE.md "Time trial"). A race steps the same on every
// machine, so a ghost is only the presses: played back into a fresh trial world they fly the same race again, to the
// step. The presses are rounded first (`trialControls`), in the run itself and in the tape, so what is kept is exactly
// what was flown. The tape is kept in runs of the same press, a byte a step at most: a lap is a few kilobytes.

/** A trial world: the pilot alone in seat 0, at Pilot class, on the trial's fixed seed. */
export function trialWorld(track: TrackId, ship: DuelShipId): RaceWorld {
  return new RaceWorld(track, [{ ship, bot: false }], TRIAL.seed, undefined, undefined, { cls: 'pilot', trial: true });
}

/** The controls as a trial keeps them: the steer and thrust rounded to the tape's steps, no item. */
export function trialControls(c: RaceControls): RaceControls {
  const turn = Math.round(Math.max(-1, Math.min(1, c.turn)) * TRIAL.turnSteps) / TRIAL.turnSteps;
  const thrust = Math.round(Math.max(0, Math.min(1, c.thrust)) * TRIAL.thrustSteps) / TRIAL.thrustSteps;
  return { turn: turn === 0 ? 0 : turn, thrust, drift: !!c.drift, boost: !!c.boost, item: false, back: !!c.back };
}

/** One press: the steer's step (0 to 2 × turnSteps), and the thrust's step with the drift, boost and brake bits. */
function packed(c: RaceControls): [number, number] {
  return [Math.round(c.turn * TRIAL.turnSteps) + TRIAL.turnSteps, Math.round(c.thrust * TRIAL.thrustSteps) | (c.drift ? 32 : 0) | (c.boost ? 64 : 0) | (c.back ? 128 : 0)];
}
const START: [number, number] = [TRIAL.turnSteps, 0];

/** A tape as text, in runs of the same press, then base64. A run of one step that only moves the steer is one byte (the
 *  steer's step, under 128); any other run is the steer's step with the top bit set, the thrust byte and the count in
 *  7-bit groups. */
export function encodeGhost(tape: readonly RaceControls[]): string {
  const out: number[] = [];
  let k = 0, prev = START;
  while (k < tape.length) {
    const a = packed(tape[k]!);
    let n = 1;
    while (k + n < tape.length) {
      const b = packed(tape[k + n]!);
      if (b[0] !== a[0] || b[1] !== a[1]) break;
      n++;
    }
    if (n === 1 && a[1] === prev[1]) out.push(a[0]);
    else {
      out.push(a[0] | 0x80, a[1]);
      let m = n;
      while (m >= 0x80) { out.push((m & 0x7f) | 0x80); m >>>= 7; }
      out.push(m);
    }
    prev = a;
    k += n;
  }
  let bin = '';
  for (const b of out) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** The tape back from its text (an empty tape if the text is broken). */
export function decodeGhost(text: string): RaceControls[] {
  let bin: string;
  try { bin = atob(text); } catch { return []; }
  const tape: RaceControls[] = [];
  let k = 0, thrustByte = START[1];
  while (k < bin.length) {
    const head = bin.charCodeAt(k++), turnAt = head & 0x7f;
    let n = 1;
    if (head & 0x80) {
      if (k >= bin.length) return [];
      thrustByte = bin.charCodeAt(k++);
      n = 0;
      let shift = 0, b: number;
      do { if (k >= bin.length) return []; b = bin.charCodeAt(k++); n |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
      if (n <= 0 || n > 60 * 60 * 10) return [];
    }
    if (turnAt > TRIAL.turnSteps * 2) return [];
    const turn = (turnAt - TRIAL.turnSteps) / TRIAL.turnSteps;
    const c: RaceControls = { turn: turn === 0 ? 0 : turn, thrust: (thrustByte & 31) / TRIAL.thrustSteps, drift: !!(thrustByte & 32), boost: !!(thrustByte & 64), item: false, back: !!(thrustByte & 128) };
    for (let j = 0; j < n; j++) tape.push(c);
  }
  return tape;
}

/** A ghost flying its tape in a world of its own, step for step with the race. */
export class Ghost {
  readonly world: RaceWorld;
  private k = 0;
  constructor(track: TrackId, readonly ship: DuelShipId, private readonly tape: readonly RaceControls[]) {
    this.world = trialWorld(track, ship);
  }
  step(): void {
    this.world.step([this.tape[this.k++] ?? IDLE_RACE]);
    this.world.events.length = 0;
  }
}

/** A run: the tape, the time and the laps. */
export interface TrialRun { ship: DuelShipId; time: number; laps: number[]; tape: RaceControls[] }

/** The gold ghost: the best bot alone on the track in the trial's ship, its presses rounded like a pilot's. It holds
 *  thrust down in the start window for the start boost. `TRIAL_GOLD` is this time, rounded up. */
export function goldRun(track: TrackId, ship: DuelShipId = TRIAL.ship): TrialRun {
  const w = trialWorld(track, ship), st = w.state, tape: RaceControls[] = [];
  for (let k = 0; k < 60 * 60 * 6 && st.phase !== 'done'; k++) {
    const c = trialControls(st.phase === 'count' ? { ...IDLE_RACE, thrust: st.t <= TRIAL.startAt ? 1 : 0 } : raceBot(st, w.track, 0));
    tape.push(c);
    w.step([c]);
    w.events.length = 0;
  }
  const r = st.racers[0]!;
  return { ship, time: r.finish, laps: r.laps.slice(), tape };
}

export type MedalId = 'gold' | 'silver' | 'bronze';

/** The medal a trial time earns on a track (null: none). */
export function medalFor(track: TrackId, time: number): MedalId | null {
  if (time < 0) return null;
  // a whole number of steps added up in floating point can land a hair past the tenth it is
  const gold = medalTimes(track), t = time - 1e-6;
  return t <= gold.gold ? 'gold' : t <= gold.silver ? 'silver' : t <= gold.bronze ? 'bronze' : null;
}

/** The three medal times on a track, to the tenth. */
export function medalTimes(track: TrackId): Record<MedalId, number> {
  const g = TRIAL.gold[track];
  const tenth = (x: number): number => Math.ceil(x * 10 - 1e-6) / 10;
  return { gold: g, silver: tenth(g * TRIAL.silver), bronze: tenth(g * TRIAL.bronze) };
}

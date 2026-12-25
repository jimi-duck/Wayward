import { BOOST, BRAKE, CARVE, DRIFT, DUST_DRAG, ITEM, OVER, RACE, TURN_AT_TOP, type RaceStats } from '../../content/race';
import { dcos, dexp, dsin } from '../../core/dmath';
import type { ShipState } from '../ship';

// ── how a ship drives in a race ────────────────────────────────────────────
// Not the open game's flight model: a racer wants a line it can hold. Speed along the nose builds toward the top speed
// and tapers there; a slide across the nose dies away at the ship's grip, and some of what it sheds comes back as speed
// (a carve). Steering softens with speed. A drift drops the grip, opens the turn and builds a charge; let go for a mini
// boost. Plain numbers and dmath only: every device steps it the same.

/** One step's asks of a racer: steer (-1 left, 1 right), thrust (0: the brake), drift and boost held, an item used. */
export interface RaceControls { turn: number; thrust: number; drift: boolean; boost: boolean; item: boolean }
export const IDLE_RACE: RaceControls = { turn: 0, thrust: 0, drift: false, boost: false, item: false };

/** What drives a racer and changes as it goes. */
export interface Drive {
  s: ShipState;
  /** The boost tank, 0 to 1, and whether it burns this step. */
  tank: number;
  boosting: boolean;
  /** A timed boost (a strip, a mini boost, the start): seconds left and how much faster. */
  push: number;
  pushK: number;
  /** -1 drifting left, 1 right, 0 not; the charge built. */
  drift: number;
  charge: number;
  /** Seconds left of a spin-out, a stall at the start, a crawl in a web, a slide in smoke. */
  spin: number;
  stall: number;
  slow: number;
  murk: number;
  /** Off the lane this step (dust): speed capped. */
  dusty: boolean;
}

/** The share of the lap a drift's charge has reached: 0 none, 1 the first stage, 2 the second. */
export function stage(charge: number): number {
  return charge >= DRIFT.stages[1] ? 2 : charge >= DRIFT.stages[0] ? 1 : 0;
}

/** The speed this racer is held to now: top speed, raised by boosts, cut by dust and webs. */
export function capOf(d: Drive, st: RaceStats): number {
  let k = 1;
  if (d.push > 0) k = Math.max(k, d.pushK);
  if (d.boosting) k = d.push > 0 ? Math.max(k, BOOST.k) * 1.04 : Math.max(k, BOOST.k);
  let cap = st.top * k;
  if (d.dusty) cap *= RACE.dust;
  if (d.slow > 0) cap = Math.min(cap, st.top * 0.35);
  return cap;
}

/** Steps a racer's drive: helm, drift, thrust, grip, position. */
export function drive(d: Drive, c: RaceControls, st: RaceStats, dt: number): void {
  const s = d.s, before = s.heading;
  d.push = Math.max(0, d.push - dt);
  d.stall = Math.max(0, d.stall - dt);
  d.slow = Math.max(0, d.slow - dt);
  d.murk = Math.max(0, d.murk - dt);
  const hx = dcos(s.heading), hz = -dsin(s.heading);
  let f = s.vx * hx + s.vz * hz;
  let l = -s.vx * hz + s.vz * hx;
  if (d.spin > 0) {
    // spun out: the nose whips round, the speed bleeds away, the hands do nothing
    d.spin = Math.max(0, d.spin - dt);
    s.heading -= (Math.PI * 2 / RACE.spin) * dt;
    const k = dexp(-2.4 * dt);
    s.vx *= k; s.vz *= k;
    s.x += s.vx * dt; s.z += s.vz * dt;
    s.helm = 0; s.thrust = 0; s.yawRate = (s.heading - before) / dt;
    d.drift = 0; d.charge = 0; d.boosting = false;
    return;
  }
  s.helm += (c.turn - s.helm) * Math.min(1, 8 * dt);
  if (!c.turn && Math.abs(s.helm) < 0.02) s.helm = 0;
  const frac = Math.max(0, Math.min(1, f / st.top));
  // the drift: starts on a hard turn at speed, ends when let go or too slow; a charge past a stage pays out as a boost
  if (d.drift === 0 && c.drift && Math.abs(s.helm) > DRIFT.helm && frac > DRIFT.speed) { d.drift = s.helm > 0 ? 1 : -1; d.charge = 0; }
  else if (d.drift !== 0 && (!c.drift || frac < DRIFT.speed * 0.7)) {
    const k = stage(d.charge);
    if (k > 0 && c.drift === false) { const b = DRIFT.boosts[k - 1]!; d.push = Math.max(d.push, b.t); d.pushK = Math.max(d.push > b.t ? d.pushK : 1, b.k); }
    d.drift = 0; d.charge = 0;
  }
  let helm = s.helm, rate = st.turn * (1 - (1 - TURN_AT_TOP) * frac);
  if (d.drift !== 0) {
    // steering into the drift tightens it, against it widens it; it never straightens out
    const into = Math.max(-1, Math.min(1, s.helm * d.drift));
    helm = d.drift * (DRIFT.least + (1 - DRIFT.least) * (into + 1) / 2);
    rate = st.turn * DRIFT.turn;
    d.charge += dt * DRIFT.rate * (0.6 + 0.6 * Math.abs(helm));
    d.tank = Math.min(1, d.tank + DRIFT.fill * dt);
  }
  s.heading -= rate * helm * dt;
  // the same velocity seen from the new nose
  const nx = dcos(s.heading), nz = -dsin(s.heading);
  const vx = f * hx - l * hz, vz = f * hz + l * hx;
  f = vx * nx + vz * nz;
  l = -vx * nz + vz * nx;
  d.boosting = c.boost && d.tank > 0 && d.stall === 0;
  if (d.boosting) d.tank = Math.max(0, d.tank - dt / BOOST.burn);
  const cap = capOf(d, st);
  const on = c.thrust > 0 && d.stall === 0;
  if (f > cap) f = cap + (f - cap) * dexp(-(d.dusty ? DUST_DRAG : on ? OVER : Math.max(OVER, BRAKE)) * dt);
  else if (on) {
    f += st.accel * Math.max(0, 1 - f / cap) * c.thrust * dt;
    if (d.boosting || d.push > 0) f += BOOST.accel * dt;
    f = Math.min(f, cap);
  } else f *= dexp(-(d.stall > 0 ? 0.4 : BRAKE) * dt);
  // the slide dies away at the ship's grip (much less in a drift), and some of it comes back along the nose
  const g = st.grip * (d.drift !== 0 ? DRIFT.grip : 1) * (d.murk > 0 ? ITEM.smoke.grip : 1);
  const nl = l * dexp(-g * dt);
  if (f > 0) f += (Math.abs(l) - Math.abs(nl)) * CARVE;
  l = nl;
  s.vx = f * nx - l * nz;
  s.vz = f * nz + l * nx;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.thrust = on ? Math.max(c.thrust, d.boosting || d.push > 0 ? 1 : 0) : 0;
  s.yawRate = (s.heading - before) / dt;
  s.rollT = -1;
}

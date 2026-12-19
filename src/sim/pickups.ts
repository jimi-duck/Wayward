import type { PowerKind } from './events';
import { newId } from './ids';
import type { Rng } from './rng';
import type { ShipState } from './ship';
import { SHIP_R } from './tuning';
import { dcos, dhypot, dpow, dsin } from '../core/dmath';

// ── things to pick up ─────────────────────────────────────────────────────
// Krail is the run's currency and its XP: crystals fall out of broken
// rock and dead hulls, drift, and fade after a while, so a field left
// uncollected is a field lost. Inside the tractor radius they are pulled in,
// harder the closer they come, which is what makes flying through a fight
// to collect a reward of its own. Hull repairs and power-ups are rarer and
// are not tractored: you go and get them.

export type PickupKind = 'crystal' | 'cyrite' | 'ore' | 'parts' | 'repair' | PowerKind;
/** What the tractor pulls in by itself: Krail, Cyrite, ore and parts. */
export const LOOSE: ReadonlySet<PickupKind> = new Set(['crystal', 'cyrite', 'ore', 'parts']);

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number; z: number; vx: number; vz: number;
  life: number;
  /** Crystals: krail in it. */
  value: number;
  /** Seconds it has existed (the renderer pops it in). */
  age: number;
}

export const CRYSTAL_LIFE = 11;
const REPAIR_LIFE = 12;
const POWER_LIFE = 14;
const PICKUP_R = SHIP_R + 1.3;
/** How long each booster lasts, seconds. */
export const POWER_TIME: Record<PowerKind, number> = { shield: 7, rapid: 8, yield: 10, overdrive: 8 };
export const POWER_LABEL: Record<PowerKind, string> = {
  shield: 'Hardened plating', rapid: 'Unlimited lasers', yield: 'High-yield torpedoes', overdrive: 'Overdrive',
};
export const POWERS: PowerKind[] = ['shield', 'rapid', 'yield', 'overdrive'];
/** What each does, in a line: shown with the name when you take it. */
export const POWER_HINT: Record<PowerKind, string> = {
  shield: 'Each plate turns one hit', rapid: 'Lasers never run dry, twice as fast', yield: 'Each one hits twice as hard, wider', overdrive: 'Lasers hit half as hard again',
};
/**
 * Plating and warheads are a stock, not a clock: they stay aboard (across systems too) until a hit or a launch
 * uses one. A find gives `POWER_STOCK`, and the racks hold no more than `POWER_STOCK_MAX`. The other boosters run on time.
 */
export const STOCKED: ReadonlySet<PowerKind> = new Set<PowerKind>(['shield', 'yield']);
export const POWER_STOCK: Partial<Record<PowerKind, number>> = { shield: 3, yield: 8 };
export const POWER_STOCK_MAX: Partial<Record<PowerKind, number>> = { shield: 6, yield: 16 };
/** A high-yield torpedo: damage and blast radius, times the usual. */
export const YIELD_DAMAGE = 2;
export const YIELD_BLAST = 1.5;

// ── boosters ──────────────────────────────────────────────────────────────
// A booster is a charged piece of salvage that does one thing, loudly, for a
// few seconds; the HUD counts it down. What a source gives is what the place
// it came from would do for you. Any ordinary hull may also carry one.
//
//   rescue    · the crew you pulled out of a distress signal harden your plating
//   derelict  · unspent warheads in a hulk: high-yield torpedoes
//   elite     · an elite's fire control, stripped from the wreck: unlimited lasers
//   wreck     · a capital ship's own drive, wrenched off: overdrive for your lasers
export type CellSource = 'rescue' | 'derelict' | 'elite' | 'wreck';
export const CELL: Record<CellSource, PowerKind> = { rescue: 'shield', derelict: 'yield', elite: 'rapid', wreck: 'overdrive' };

/** Scatter `total` krail as crystals of 1, 3 and 5 (or Cyrite, ore or parts, as `kind`), thrown out from (x, z); `lifeK` stretches how long they last. */
export function dropCrystals(out: Pickup[], x: number, z: number, total: number, rng: Rng, spread = 6, vx = 0, vz = 0, kind: 'crystal' | 'cyrite' | 'ore' | 'parts' = 'crystal', lifeK = 1): void {
  let left = Math.max(0, Math.round(total));
  while (left > 0) {
    const v = left >= 10 ? 5 : left >= 4 ? 3 : 1;
    left -= v;
    const a = rng.range(0, Math.PI * 2), sp = rng.range(0.4, 1) * spread;
    out.push({ id: newId(), kind, x, z, vx: vx * 0.4 + dcos(a) * sp, vz: vz * 0.4 + dsin(a) * sp, life: (CRYSTAL_LIFE + rng.range(-1, 1)) * lifeK, value: v, age: 0 });
  }
}

export function dropItem(out: Pickup[], kind: PickupKind, x: number, z: number, rng: Rng): Pickup {
  const a = rng.range(0, Math.PI * 2);
  const p: Pickup = {
    id: newId(), kind, x, z, vx: dcos(a) * 2, vz: dsin(a) * 2,
    life: kind === 'repair' ? REPAIR_LIFE : POWER_LIFE, value: 0, age: 0,
  };
  out.push(p);
  return p;
}

/** Drag on a pickup per 1/60 s: light out in open space, so a find carries on the way it was thrown; heavy in the tractor's grip, so it never orbits. */
const DRAG_FREE = 0.975;
const DRAG_PULLED = 0.92;
/** How much of a rock's own drift a pickup that knocks against it takes up, and how much of its bounce it keeps. */
const ROCK_CARRY = 0.6;
const ROCK_BOUNCE = 0.45;

/** Anything a pickup can knock against: a rock, at (x, z), of radius r, drifting. */
export interface Knock { x: number; z: number; r: number; vx: number; vz: number }

/**
 * Drift, tractor and age every pickup. Returns those collected this step.
 * `tractor` is the pull radius for crystals. A pickup drifting free knocks off `rocks` instead of passing through them.
 */
export function stepPickups(list: Pickup[], s: ShipState, tractor: number, dt: number, rocks: readonly Knock[] = []): Pickup[] {
  const got: Pickup[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]!;
    p.life -= dt;
    p.age += dt;
    const dx = s.x - p.x, dz = s.z - p.z, d = dhypot(dx, dz) || 1;
    const loose = LOOSE.has(p.kind);
    const reach = loose ? tractor : 0;
    const pulled = d < reach && p.age > 0.25;
    if (pulled) {
      // the pull grows as it closes, and always outruns the ship
      const pull = 40 + 260 * (1 - d / reach) * (1 - d / reach) + dhypot(s.vx, s.vz) * 1.5;
      p.vx += (dx / d) * pull * dt;
      p.vz += (dz / d) * pull * dt;
    }
    const drag = dpow(pulled ? DRAG_PULLED : DRAG_FREE, dt * 60);
    p.vx *= drag; p.vz *= drag;
    p.x += p.vx * dt; p.z += p.vz * dt;
    // free in space it is a thing among things: it glances off rock (pulled in, the tractor threads it past)
    if (!pulled) knock(p, rocks);
    if (d < PICKUP_R + (loose ? 0.4 : 0.6)) {
      list.splice(i, 1);
      got.push(p);
    } else if (p.life <= 0) list.splice(i, 1);
  }
  return got;
}

/** A pickup inside a rock is put back on its face, with the bounce it had left and some of the rock's drift. */
function knock(p: Pickup, rocks: readonly Knock[]): void {
  for (const r of rocks) {
    const dx = p.x - r.x, dz = p.z - r.z, R = r.r * 0.9 + 0.4;
    if (dx > R || dx < -R || dz > R || dz < -R) continue;
    const d = dhypot(dx, dz);
    if (d >= R) continue;
    const nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0;
    p.x = r.x + nx * R; p.z = r.z + nz * R;
    const rvx = p.vx - r.vx, rvz = p.vz - r.vz, into = rvx * nx + rvz * nz;
    if (into < 0) { p.vx -= (1 + ROCK_BOUNCE) * into * nx; p.vz -= (1 + ROCK_BOUNCE) * into * nz; }
    p.vx += (r.vx - p.vx) * ROCK_CARRY * 0.1; p.vz += (r.vz - p.vz) * ROCK_CARRY * 0.1;
    return;
  }
}

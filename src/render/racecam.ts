import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { Spot, type Ribbon } from './ribbon';

// The race camera: lower and closer than the open game's chase camera, made for a racer. It sits behind the ship and
// looks past her down the lane; the lens widens with speed (60 to 72 degrees, 78 in a boost), it leans into a drift,
// pulls back a moment when a boost kicks in, shakes on a knock, and looks behind while asked. With reduced motion the
// lens holds still and nothing leans, pulls or shakes. On a lane that climbs, banks or twists (render/ribbon.ts) the whole
// rig is worked out flat and then carried by the lane's frame under the ship: it climbs, banks and rolls right over with
// her, so she always sits level in the picture and the world turns round her.

/** The numbers: distance behind and height (world units, for a ship of radius 1.5; a bigger hull stands further off),
 *  the point looked at (ahead of the ship, and its height), the lens (degrees), the lean (radians), the pull back
 *  (a share of the distance) and how fast it all follows (seconds). */
export const RACE_CAM = {
  back: 5.8,
  up: 2.2,
  perR: 2.1,
  ahead: 10,
  aimY: 0,
  fov: { slow: 60, top: 72, boost: 78, still: 64 },
  lean: MathUtils.degToRad(6),
  turnLean: 0.03,
  pull: 0.14,
  follow: 0.05,
  yaw: 0.16,
  lens: 0.35,
} as const;

/** A phone on its side: the camera stands a little further off, so the thumbs never cover the ship. */
const COMPACT_H = 500;
const COMPACT_PULL = 1.1;

/** What the camera needs to know about the ship this frame. */
export interface RaceShot {
  x: number;
  z: number;
  heading: number;
  yawRate: number;
  /** Speed as a share of the ship's top speed. */
  speedFrac: number;
  /** -1 drifting left, 1 right, 0 not. */
  drift: number;
  /** In a boost (the tank, a cell, a strip or a drift's). */
  boost: boolean;
  /** The ship's radius. */
  size: number;
  /** Looking behind (held). */
  behind: boolean;
  /** The ship's nearest sample of the lap (a hint for the ribbon's search). */
  i: number;
}

export const newShot = (): RaceShot => ({ x: 0, z: 0, heading: 0, yawRate: 0, speedFrac: 0, drift: 0, boost: false, size: 1.5, behind: false, i: 0 });

const EYE = new Vector3(), AIM = new Vector3(), BASE = new Vector3();
const UNDER = new Spot();

/** Eases `v` toward `to` with a critically damped spring of time `t` (the rig's smoothDamp, kept here to stay small). */
function damp(v: number, to: number, vel: { v: number }, t: number, dt: number): number {
  const w = 2 / Math.max(1e-4, t), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const d = v - to, tmp = (vel.v + w * d) * dt;
  vel.v = (vel.v - w * tmp) * e;
  return to + (d + tmp) * e;
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class RaceCam {
  readonly camera = new PerspectiveCamera(RACE_CAM.fov.slow, 1, 0.12, 4000);
  private x = 0;
  private z = 0;
  private yaw = 0;
  private readonly vx = { v: 0 };
  private readonly vz = { v: 0 };
  private readonly vyaw = { v: 0 };
  private readonly vfov = { v: 0 };
  private fov: number = RACE_CAM.fov.slow;
  /** How far it stands, as a share of its own distance (Settings: near, normal, far). */
  reach = 1;
  private roll = 0;
  private trauma = 0;
  private punchWant = 0;
  private punchNow = 0;
  private t = 0;
  private compact = 1;
  /** The lane under the ship (render/ribbon.ts); none on a flat track. */
  ribbon: Ribbon | null = null;
  /** The lean now (radians), for the tests. */
  get lean(): number { return this.roll; }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.compact = height > 0 && height < COMPACT_H ? COMPACT_PULL : 1;
    this.camera.updateProjectionMatrix();
  }

  /** A knock: 0 to 1, squared on its way to an offset. */
  shake(amount: number): void { this.trauma = Math.min(1, this.trauma + amount); }

  /** A burst of speed, 0 to 1: the camera falls back a moment and the lens opens a touch. */
  punch(amount: number): void { this.punchWant = Math.max(this.punchWant, Math.min(1, amount)); }

  /** Straight to the ship, nothing easing: a race's start, a jump through a gate. */
  snap(s: RaceShot): void {
    this.x = s.x; this.z = s.z; this.yaw = s.heading;
    this.vx.v = this.vz.v = this.vyaw.v = this.vfov.v = 0;
    this.roll = 0;
  }

  /** The lens this frame would ease toward (degrees). */
  static lens(s: RaceShot, reduceMotion: boolean): number {
    const F = RACE_CAM.fov;
    if (reduceMotion) return F.still;
    const k = Math.max(0, Math.min(1, s.speedFrac));
    return s.boost ? F.boost : F.slow + (F.top - F.slow) * k;
  }

  update(s: RaceShot, dt: number, reduceMotion: boolean): void {
    this.t += dt;
    const C = RACE_CAM, motion = !reduceMotion;
    this.x = damp(this.x, s.x, this.vx, C.follow, dt);
    this.z = damp(this.z, s.z, this.vz, C.follow, dt);
    this.yaw = this.yaw + wrap(damp(0, wrap(s.heading - this.yaw), this.vyaw, C.yaw, dt));
    // the punch comes in fast and goes out slow, so it reads as a shove rather than a zoom
    this.punchWant = Math.max(0, this.punchWant - 1.6 * dt);
    this.punchNow += (this.punchWant - this.punchNow) * Math.min(1, (this.punchWant > this.punchNow ? 14 : 2.6) * dt);
    const punch = motion ? this.punchNow : 0;
    this.fov = damp(this.fov, RaceCam.lens(s, reduceMotion) + 4 * punch, this.vfov, C.lens, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }

    // behind the ship along the eased heading (or in front of her, looking back), lower and closer than the open game
    const reach = (1 + (s.size - 1.5) * C.perR / C.back) * this.compact * this.reach * (1 + C.pull * punch);
    const yaw = s.behind ? s.heading + Math.PI : this.yaw;
    const fx = Math.cos(yaw), fz = -Math.sin(yaw);
    const cx = s.behind ? s.x : this.x, cz = s.behind ? s.z : this.z;
    let px = cx - fx * C.back * reach, py = C.up * reach, pz = cz - fz * C.back * reach;
    this.trauma = Math.max(0, this.trauma - 1.8 * dt);
    if (this.trauma > 0 && motion) {
      const k = this.trauma * this.trauma * 0.3;
      px += Math.sin(this.t * 53.1) * k;
      py += Math.sin(this.t * 47.7 + 1.3) * k * 0.6;
      pz += Math.sin(this.t * 61.3 + 2.1) * k;
    }
    const rb = this.ribbon;
    if (rb && !rb.flat) {
      // worked out flat round the ship, then carried by the lane's frame under her
      const sp = rb.spot(s.x, s.z, s.i, UNDER);
      BASE.set(s.x + sp.d.x, sp.d.y, s.z + sp.d.z);
      EYE.set(px - s.x, py, pz - s.z).applyQuaternion(sp.q).add(BASE);
      AIM.set(cx + fx * C.ahead - s.x, C.aimY, cz + fz * C.ahead - s.z).applyQuaternion(sp.q).add(BASE);
      this.camera.position.copy(EYE);
      this.camera.up.copy(sp.up);
      this.camera.lookAt(AIM);
    } else {
      this.camera.position.set(px, py, pz);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(cx + fx * C.ahead, C.aimY, cz + fz * C.ahead);
    }
    // it leans into a drift (and a touch into any hard turn)
    const want = motion && !s.behind ? s.drift * C.lean + Math.max(-0.05, Math.min(0.05, -s.yawRate * C.turnLean)) : 0;
    this.roll += (want - this.roll) * Math.min(1, 5 * dt);
    if (this.roll) this.camera.rotateZ(this.roll);
  }
}

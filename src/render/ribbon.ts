import { Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { frameAt, frameUnder, newFrame, type LaneFrame } from '../sim/race/ribbon';
import type { Track } from '../sim/race/track';

// ── the ribbon, for the drawing ───────────────────────────────────────────
// sim/race/ribbon.ts in Three's terms: lift a point, or stand an object on the lane (its flat pose turned by the lane's
// frame there). Everything in the race that is placed by a flat spot goes through here; on a flat track every call is
// a no-op, so those tracks draw exactly as before.

const FLAT_BASIS = new Matrix4();
const LANE_BASIS = new Matrix4();
const M = new Matrix4();
const Q = new Quaternion();
const F = new Vector3(), U = new Vector3(), R = new Vector3();

/** The frame under one spot, looked up once for everything standing there (a pod's six parts, a ship's bubble). */
export class Spot {
  readonly d = new Vector3();
  readonly up = new Vector3(0, 1, 0);
  readonly q = new Quaternion();
  flat = true;
  /** The sample the spot was found nearest (a hint for the next look). */
  i = 0;
  /** A flat point (y: height off the lane) lifted in place. */
  point(v: Vector3): Vector3 {
    if (this.flat) return v;
    return v.set(v.x + this.d.x + v.y * this.up.x, this.d.y + v.y * this.up.y, v.z + this.d.z + v.y * this.up.z);
  }
  /** A flat pose stood on the lane: lifted and turned. */
  stand(o: Object3D): Object3D {
    if (this.flat) return o;
    this.point(o.position);
    o.quaternion.premultiply(this.q);
    return o;
  }
  /** A flat point given as numbers, lifted into `out`. */
  lift(x: number, y: number, z: number, out: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    if (this.flat) { out.x = x; out.y = y; out.z = z; return out; }
    out.x = x + this.d.x + y * this.up.x; out.y = this.d.y + y * this.up.y; out.z = z + this.d.z + y * this.up.z;
    return out;
  }
}

export class Ribbon {
  readonly flat: boolean;
  private readonly fr: LaneFrame = newFrame();

  constructor(readonly track: Track) { this.flat = track.flat; }

  /** The frame under a flat spot, near sample `hint` (-1: anywhere). */
  frame(x: number, z: number, hint = -1): LaneFrame { return frameUnder(this.track, x, z, hint, this.fr); }

  /** The frame at sample `i` (fractional), `lat` across. */
  at(i: number, lat: number): LaneFrame { return frameAt(this.track, i, lat, this.fr); }

  /** The turn that takes the flat lane's frame to the lifted one, for the frame last looked up. */
  turn(out: Quaternion, fr: LaneFrame = this.fr): Quaternion {
    if (this.flat) return out.identity();
    FLAT_BASIS.makeBasis(F.set(fr.tx, 0, fr.tz), U.set(0, 1, 0), R.set(-fr.tz, 0, fr.tx));
    LANE_BASIS.makeBasis(F.set(fr.fx, fr.fy, fr.fz), U.set(fr.ux, fr.uy, fr.uz), R.set(fr.rx, fr.ry, fr.rz));
    M.multiplyMatrices(LANE_BASIS, FLAT_BASIS.transpose());
    return out.setFromRotationMatrix(M);
  }

  /** The frame under a flat spot, kept in `out` for the things standing there. */
  spot(x: number, z: number, hint: number, out: Spot): Spot {
    out.flat = this.flat;
    if (this.flat) return out;
    const fr = this.frame(x, z, hint);
    out.i = fr.i;
    out.d.set(fr.dx, fr.dy, fr.dz);
    out.up.set(fr.ux, fr.uy, fr.uz);
    this.turn(out.q, fr);
    return out;
  }

  /** A flat point whose y is its height off the lane, lifted in place. */
  point(v: Vector3, hint = -1): Vector3 {
    if (this.flat) return v;
    const fr = this.frame(v.x, v.z, hint);
    return v.set(v.x + fr.dx + v.y * fr.ux, fr.dy + v.y * fr.uy, v.z + fr.dz + v.y * fr.uz);
  }

  /** The same, for a point given `lat` across the lane at sample `i` (no search). */
  pointAt(v: Vector3, i: number, lat: number): Vector3 {
    if (this.flat) return v;
    const fr = this.at(i, lat);
    return v.set(v.x + fr.dx + v.y * fr.ux, fr.dy + v.y * fr.uy, v.z + fr.dz + v.y * fr.uz);
  }

  /** The lane's up under a flat spot. */
  up(x: number, z: number, hint: number, out: Vector3): Vector3 {
    if (this.flat) return out.set(0, 1, 0);
    const fr = this.frame(x, z, hint);
    return out.set(fr.ux, fr.uy, fr.uz);
  }

  /** Stands an object on the lane: its flat pose (y its height off the lane) lifted and turned with the lane there. */
  stand(o: Object3D, hint = -1): Object3D {
    if (this.flat) return o;
    this.point(o.position, hint);
    o.quaternion.premultiply(this.turn(Q));
    return o;
  }

  /** The same at sample `i` (fractional), `lat` across: no search. */
  standAt(o: Object3D, i: number, lat: number): Object3D {
    if (this.flat) return o;
    this.pointAt(o.position, i, lat);
    o.quaternion.premultiply(this.turn(Q));
    return o;
  }

  /** Only up to the lane's height at the nearest sample, not turned: scenery round the track, which no one touches. */
  raise(o: Object3D, hint = -1): Object3D {
    if (this.flat) return o;
    const fr = this.frame(o.position.x, o.position.z, hint);
    o.position.y += this.track.y[fr.i]!;
    return o;
  }

  /** The lane's height at the nearest sample to a flat spot. */
  heightAt(x: number, z: number, hint = -1): number {
    if (this.flat) return 0;
    return this.track.y[this.frame(x, z, hint).i]!;
  }
}

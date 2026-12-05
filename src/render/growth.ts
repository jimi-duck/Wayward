import {
  BufferAttribute, Color, CylinderGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
  type BufferGeometry, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './kit';

// ── life grown on the rock (NASA meets biotech, owner 2026-12-05) ─────────
// The lichen and veins in the rock shader lie flat on the stone. These stand off it: clusters of glowing-gilled fungus
// and branching tube coral, seated down in a rock's crevices (its baked occlusion) and leaning out of them. Two shared
// instanced meshes for the whole field; how many rocks carry them follows the region's `life`, and which kind the
// region's `coral` share (render/signature.ts). The light they give is the region's one bio colour, kept under the bloom
// line: the gills and the polyp tips glow, the flesh stays dark and takes the scene's light like the stone does.

/** Growth clusters drawn at most, both kinds together. */
const MAX_GROWTH = 360;
/** Seats per field shape, and per bulwark shape (a bulwark is big and close: more of it is grown over). */
const ROCK_SEATS = 3, BULWARK_SEATS = 18;

/** The region's growth: its glow colour and how much of the field is grown (shared with the rock shader), and the coral share. */
export interface GrowthLook {
  colour: { value: Color };
  life: { value: number };
}

/** A piece of a cluster: its own geometry with how much it glows (0 dark flesh, 1 a lit gill or tip) on every vertex. */
function piece(g: BufferGeometry, glow: (y: number, i: number) => number, m: Matrix4): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  const pos = out.attributes.position!, n = pos.count, a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = glow(pos.getY(i), i);
  out.setAttribute('aGlow', new BufferAttribute(a, 1));
  return out.applyMatrix4(m);
}

const UP = new Vector3(0, 1, 0);

/** A tilt off straight up, by `lean` radians toward `turn`. */
function lean(lean: number, turn: number): Quaternion {
  return new Quaternion().setFromAxisAngle(new Vector3(Math.cos(turn), 0, Math.sin(turn)), lean);
}

/**
 * A fungus cluster, base at the origin, growing up +y to about 1: thin stalks leaning apart, each under a low cap whose
 * gills (the underside) glow, the cap's edge a little and its crown not at all.
 */
function fungusGeometry(seed: number): BufferGeometry {
  const rnd = seeded(seed), parts: BufferGeometry[] = [];
  // a tight colony: one tall cap and a crowd of smaller ones round it, the outer ones leaning away from the middle
  const n = 10;
  for (let k = 0; k < n; k++) {
    const main = k === 0, out = main ? 0 : Math.sqrt(rnd()), h = main ? 0.9 : 0.22 + (1 - out) * 0.45 + rnd() * 0.18;
    const rc = main ? 0.22 : 0.08 + rnd() * 0.09, turn = rnd() * Math.PI * 2;
    const q = lean(main ? 0.06 : 0.15 + out * 0.6 + rnd() * 0.15, turn + Math.PI / 2);
    const base = new Vector3(Math.sin(turn) * out * 0.24, 0, -Math.cos(turn) * out * 0.24);
    const top = new Vector3(0, h, 0).applyQuaternion(q).add(base), one = new Vector3(1, 1, 1);
    // the stalk: thin, a little paler and lit just under its cap
    const stalk = new CylinderGeometry(rc * 0.16, rc * 0.24, h, 5, 1, true).translate(0, h / 2, 0);
    parts.push(piece(stalk, (y) => 0.05 + 0.2 * Math.min(1, Math.max(0, y / h)) ** 4, new Matrix4().compose(base, q, one)));
    // the cap: a rounded dome, dark, its thin turned-down rim lit
    const cap = new SphereGeometry(rc, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.58).scale(1, 0.62, 1);
    parts.push(piece(cap, (y) => (y < 0 ? 1 : 0.04), new Matrix4().compose(top.clone().addScaledVector(UP.clone().applyQuaternion(q), -rc * 0.16), q, one)));
    // the gills: a shallow cone under the cap, lit
    const gill = new CylinderGeometry(rc * 0.9, rc * 0.2, rc * 0.2, 9, 1, true).translate(0, -rc * 0.04, 0);
    parts.push(piece(gill, () => 1, new Matrix4().compose(top.clone().addScaledVector(UP.clone().applyQuaternion(q), -rc * 0.1), q, one)));
  }
  return mergeGeometries(parts)!;
}

/**
 * Tube coral, base at the origin, growing up +y to about 1: a short trunk forking twice into open tubes, each mouth a
 * ring of lit polyps. Dark at the root, warming toward the tips.
 */
function coralGeometry(seed: number): BufferGeometry {
  const rnd = seeded(seed), parts: BufferGeometry[] = [];
  const grow = (from: Vector3, q: Quaternion, len: number, r: number, depth: number, h0: number) => {
    const tube = new CylinderGeometry(r * 0.66, r, len, 6, 1, true).translate(0, len / 2, 0);
    const h1 = h0 + len;
    parts.push(piece(tube, (y) => 0.04 + 0.32 * Math.min(1, Math.max(0, h0 + y)) ** 2.5, new Matrix4().compose(from, q, new Vector3(1, 1, 1))));
    const tip = new Vector3(0, len, 0).applyQuaternion(q).add(from);
    if (depth === 0) {
      // the mouth: a lit rim and a bead of light inside it
      const lip = new SphereGeometry(r * 1.05, 6, 2, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.35, 1);
      parts.push(piece(lip, () => 0.8, new Matrix4().compose(tip, q, new Vector3(1, 1, 1))));
      return;
    }
    const forks = depth === 2 ? 3 : 2;
    for (let k = 0; k < forks; k++) {
      const turn = (k / forks) * Math.PI * 2 + rnd() * 1.2, qk = q.clone().multiply(lean(0.35 + rnd() * 0.4, turn));
      grow(tip, qk, len * (0.62 + rnd() * 0.25), r * 0.72, depth - 1, h1);
    }
  };
  // two or three stems from one holdfast, so it reads as a colony and not a tree
  for (let s = 0; s < 3; s++) {
    const q = lean(s ? 0.35 + rnd() * 0.3 : 0.05, rnd() * Math.PI * 2);
    grow(new Vector3((rnd() - 0.5) * 0.12, 0, (rnd() - 0.5) * 0.12), q, (s ? 0.22 : 0.3) + rnd() * 0.08, s ? 0.036 : 0.048, 2, 0);
  }
  return mergeGeometries(parts)!;
}

/**
 * Where growth sits on a rock shape: down in its crevices (the baked occlusion in the colour attribute, rocks.ts bakeAO),
 * spread over the shape, each leaning a little off the surface's normal. `size` is a cluster's height against the shape.
 */
export function growthSeats(g: BufferGeometry, count: number, size: number, seed: number): Matrix4[] {
  const p = g.attributes.position!, nrm = g.attributes.normal!, ao = g.attributes.color, rnd = seeded(seed);
  const order = Array.from({ length: p.count }, (_, i) => i);
  // the shaded third of the surface; a shape with no baked occlusion takes its hollows (nearest the centre)
  const key = (i: number) => (ao ? ao.getX(i) : Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
  order.sort((a, b) => key(a) - key(b));
  const pool = order.slice(0, Math.max(8, Math.floor(p.count * 0.5)));
  const seats: Matrix4[] = [], dirs: Vector3[] = [];
  const n = new Vector3(), v = new Vector3(), q = new Quaternion(), tw = new Quaternion();
  for (let tries = 0; tries < 800 && seats.length < count; tries++) {
    const i = pool[Math.floor(rnd() * pool.length)]!;
    v.fromBufferAttribute(p, i);
    const d = v.clone().normalize();
    if (dirs.some((o) => o.dot(d) > (count > 6 ? 0.8 : 0.35))) continue;
    dirs.push(d);
    n.fromBufferAttribute(nrm, i).normalize();
    // half its way out of the crevice's own lean, half straight out from the rock, so it does not lie along the stone
    n.lerp(d, 0.45).normalize();
    q.setFromUnitVectors(UP, n).premultiply(tw.setFromAxisAngle(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), (rnd() - 0.5) * 0.5));
    q.multiply(tw.setFromAxisAngle(UP, rnd() * Math.PI * 2));
    const s = size * (0.7 + rnd() * 0.6);
    // seated a little into the stone, so no gap shows at its foot
    seats.push(new Matrix4().compose(v.addScaledVector(n, -s * 0.08), q, new Vector3(s, s * (0.85 + rnd() * 0.3), s)));
  }
  return seats;
}

/** Dark flesh lit by the scene, with its gills and tips glowing in the region's colour and breathing slowly. */
function growthMaterial(look: GrowthLook, time: { value: number }, kind: string): MeshStandardMaterial {
  // coral's tubes are pale like bone, so the colony reads as grown; fungus flesh stays dark under its lit gills
  const m = new MeshStandardMaterial({ color: kind === 'coral' ? new Color(0.13, 0.115, 0.1) : new Color(0.04, 0.036, 0.034), roughness: 0.7, metalness: 0, envMapIntensity: 0.2 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBio = look.colour;
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;\nvarying float vBeat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvBeat = dot(instanceMatrix[3].xyz, vec3(0.37, 0.11, 0.53));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uBio;\nuniform float uTime;\nvarying float vGlow;\nvarying float vBeat;')
      // the flesh is translucent where it glows: it takes a little of the colour in its body, not just on top
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uBio * 0.06, min(1.0, ${kind === 'coral' ? '0.0' : '0.45'} + vGlow * 1.5));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float beat = 0.78 + 0.22 * sin(uTime * 0.7 + vBeat);
        totalEmissiveRadiance += uBio * (vGlow * vGlow * 1.3 + vGlow * 0.08) * beat;`);
  };
  m.customProgramCacheKey = () => `growth1-${kind}`;
  return m;
}

/** The two growth pools: filled each frame by RockView from its rocks' matrices and the seats of their shapes. */
export class Growth {
  readonly fungus: InstancedMesh;
  readonly coral: InstancedMesh;
  private nf = 0;
  private nc = 0;
  private readonly m = new Matrix4();

  constructor(scene: Scene, look: GrowthLook, time: { value: number }) {
    this.fungus = new InstancedMesh(fungusGeometry(7), growthMaterial(look, time, 'fungus'), MAX_GROWTH);
    this.coral = new InstancedMesh(coralGeometry(11), growthMaterial(look, time, 'coral'), MAX_GROWTH);
    for (const mesh of [this.fungus, this.coral]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }

  begin(): void {
    this.nf = this.nc = 0;
  }

  /** One cluster on a rock: `rock` is its world matrix, `seat` the cluster's place on its shape. */
  add(coral: boolean, rock: Matrix4, seat: Matrix4): void {
    if (this.nf + this.nc >= MAX_GROWTH) return;
    this.m.multiplyMatrices(rock, seat);
    if (coral) this.coral.setMatrixAt(this.nc++, this.m);
    else this.fungus.setMatrixAt(this.nf++, this.m);
  }

  end(hidden: boolean): void {
    this.fungus.count = this.nf;
    this.coral.count = this.nc;
    this.fungus.visible = this.nf > 0 && !hidden;
    this.coral.visible = this.nc > 0 && !hidden;
    this.fungus.instanceMatrix.needsUpdate = true;
    this.coral.instanceMatrix.needsUpdate = true;
  }
}

export { ROCK_SEATS, BULWARK_SEATS };

import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Points, PointsMaterial, RepeatWrapping, RingGeometry, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, type Texture, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Prop } from '../content/situations';
import { FENCE, kitOf, type DressDef, type KitId } from '../content/race';
import { t as tr } from '../i18n';
import { fenceSide, place, type Track, type TrackFence } from '../sim/race/track';
import { hex } from '../ui/palette';
import { buildLane, materials, strut, truss } from './breakout';
import { Kit, seeded } from './kit';
import { haulerModel } from './monuments';
import { Sentinel, sentinelAt, SENTINEL_LINK_Y, SENTINEL_LOD } from './sentinel';
import { BUILD } from './site';
import { animateStation, buildStation, type StationAnim } from './stations';
import { bakeStill } from './bake';
import { kitParts, type KitParts } from './racekit';
import { Ribbon } from './ribbon';

// ── the race track, drawn ─────────────────────────────────────────────────
// What makes a lane in empty space read as a circuit (docs/RACE.md "Looks"): a lit lane with a pulse of light running
// round its edges faster than any ship, rumble chevrons inside the edges pointing the way, pylons along both edges whose
// lamps the pulse lights as it passes; hoops at the checkpoints, a gantry over the line with the lights and the track's
// name; gold chevron boards on the outside of the bends (caution); and the place round it: stations, rigs, spectator
// ships parked in loose rows with their lamps on (content/race.ts `dress`). Nothing on the track is red: red is a hit.

const col = (name: string, k = 1): Color => new Color(hex(name)).multiplyScalar(k);
/** Past 1 for the bloom: the lane's lights are information (teal), the bends' boards caution (gold). */
export const TEAL = col('teal', 1.6);
export const GOLD = col('caution', 1.5);
/** The Sentinel fences' beams: caution, like the Duel's fence. */
const FENCE_RGB = col('caution', 2.2);
/** The pulse round the lane: speed (units a second, ships top out near 45) and the gap between pulses. */
const PULSE = { speed: 64, gap: 220, width: 5 } as const;

/** A glow that adds light: drawn in one pass even two-sided, since adding is the same either way round. */
const additive = (color: Color, extra: Partial<MeshBasicMaterial> = {}): MeshBasicMaterial =>
  Object.assign(new MeshBasicMaterial({ color, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, forceSinglePass: true }), extra);

/** A chevron on a transparent ground, for the bends' boards and the strips. */
export function chevronTexture(rows: number): Texture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128 * rows;
  const g = c.getContext('2d')!;
  // a soft glow round a bright core, so it reads as light on the lane, not paint
  for (const [blur, alpha] of [[14, 0.45], [0, 0.9]] as const) {
    g.shadowColor = '#ffffff'; g.shadowBlur = blur;
    g.fillStyle = `rgba(255,255,255,${alpha})`;
    for (let r = 0; r < rows; r++) {
      const y = r * 128;
      g.beginPath();
      g.moveTo(26, y + 98); g.lineTo(64, y + 42); g.lineTo(102, y + 98); g.lineTo(86, y + 98); g.lineTo(64, y + 68); g.lineTo(42, y + 98);
      g.closePath(); g.fill();
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  return tex;
}

const V = new Vector3();
/** A point `lat` across the lane at sample i, `up` off its face, lifted with the ribbon (render/ribbon.ts). */
function laneAt(rb: Ribbon, i: number, lat: number, up: number): Vector3 {
  const p = place(rb.track, i, lat);
  return rb.pointAt(V.set(p.x, up, p.z), i, lat);
}

/** The lane, one strip round the loop: across (units, right +), the half width, the distance along. */
function laneGeometry(rb: Ribbon, pad: number): BufferGeometry {
  const t = rb.track, n = t.n, step = t.len / n, pos = new Float32Array((n + 1) * 6), lane = new Float32Array((n + 1) * 6), idx: number[] = [];
  const gap = new Float32Array((n + 1) * 4), fade = new Float32Array((n + 1) * 2), fog = gasFade(t);
  for (let k = 0; k <= n; k++) {
    const i = k % n, h = t.half[i]!;
    laneAt(rb, i, -h - pad, -0.7).toArray(pos, k * 6);
    laneAt(rb, i, h + pad, -0.7).toArray(pos, k * 6 + 3);
    lane.set([-h - pad, h, k * step, h + pad, h, k * step], k * 6);
    // a shortcut's open side: the edge line there goes to gold dashes
    const l = t.open[i] === -1 ? 1 : 0, r = t.open[i] === 1 ? 1 : 0;
    gap.set([l, r, l, r], k * 4);
    // in gas the lane fades (the buoys show the way)
    fade.set([fog[i]!, fog[i]!], k * 2);
    // no lane through a warp
    if (k < n && !t.warp[i] && !t.warp[(i + 1) % n]) { const o = k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aLane', new BufferAttribute(lane, 3));
  g.setAttribute('aGap', new BufferAttribute(gap, 2));
  g.setAttribute('aFade', new BufferAttribute(fade, 1));
  g.setIndex(idx);
  return g;
}

/** How far into a bank of gas each sample is (0 to 1): it eases in and out over 30 units either end. */
function gasFade(t: Track): Float32Array {
  const out = new Float32Array(t.n), r = Math.max(1, Math.round(15 / (t.len / t.n)));
  if (!t.gas.some((v) => v)) return out;
  for (let i = 0; i < t.n; i++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += t.gas[(i + k + t.n) % t.n]!;
    out[i] = sum / (2 * r + 1);
  }
  return out;
}

/** The lane's light: edge lines and their glow, rumble chevrons inside the edges, a faint cross line every 16 units,
 *  and the pulse running round. Additive, so it lies on whatever is under it like light on glass. */
function laneMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uTeal: { value: TEAL.clone() }, uGold: { value: GOLD.clone().multiplyScalar(1.0) } },
    vertexShader: /* glsl */ `
      attribute vec3 aLane;
      attribute vec2 aGap;
      attribute float aFade;
      varying vec3 vLane;
      varying vec2 vGap;
      varying float vFade;
      void main() {
        vLane = aLane;
        vGap = aGap;
        vFade = aFade;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTeal, uGold;
      varying vec3 vLane;
      varying vec2 vGap;
      varying float vFade;
      void main() {
        float e = vLane.y - abs(vLane.x);       // inside the edge (units); below 0 outside
        float d = vLane.z;
        float aa = fwidth(d) + 0.001;
        float inside = smoothstep(-0.05, 0.05, e);
        float line = exp(-abs(e) * 3.4) * 0.5;
        float glow = e > 0.0 ? exp(-e / 2.2) * 0.14 : exp(e / 1.2) * 0.14;
        // rumble chevrons just inside each edge, leaning the way round
        float band = inside * (1.0 - smoothstep(0.7, 1.0, e));
        float c = fract((d + e * 0.9) / 2.4);
        float chev = band * smoothstep(0.5 - aa * 0.3, 0.5 + aa * 0.3, c) * 0.08 * clamp(1.4 - aa * 0.6, 0.0, 1.0);
        // a thin cross line every 16 units (it reads the speed), gone where it would shimmer
        float m = abs(fract(d / 16.0) - 0.5) * 16.0;
        float cross = inside * (1.0 - smoothstep(0.0, 0.16 + aa, m)) * 0.03 * clamp(1.5 - aa, 0.0, 1.0);
        // the pulse: a band of light running round the edges
        float w = fract((d - uTime * ${PULSE.speed.toFixed(1)}) / ${PULSE.gap.toFixed(1)}) * ${PULSE.gap.toFixed(1)};
        float q = (w - ${(PULSE.gap / 2).toFixed(1)}) / ${PULSE.width.toFixed(1)}, p = exp(-q * q); // a product: pow of a negative is NaN on a GPU
        float pulse = p * exp(-abs(e) * 0.8) * 0.9 + p * inside * 0.035;
        // in gas only a ghost of the edge and the pulse are left
        float clear = 1.0 - vFade;
        line *= 1.0 - 0.75 * vFade; glow *= 1.0 - 0.7 * vFade; chev *= clear; cross *= clear; pulse *= 1.0 - 0.45 * vFade;
        float k = line + glow + chev + cross + pulse + inside * 0.006 * clear;
        // a shortcut's open side: its edge is gold dashes, and no glow spills out over the dust
        float open = vLane.x < 0.0 ? vGap.x : vGap.y;
        float dash = step(0.5, fract(d / 3.0));
        vec3 col = uTeal * k;
        if (open > 0.0) {
          float side = (line * dash + glow * 0.4) * (e > -0.6 ? 1.0 : 0.0);
          col = mix(col, uTeal * (chev + cross + pulse * 0.4 + inside * 0.006) + uGold * side * 1.3, open);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
    blending: AdditiveBlending, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
  });
}

/** How lit the pulse leaves a point `d` units round the lap at time `time` (0 to 1), as the lane shader has it. */
function pulseAt(d: number, time: number): number {
  const w = (((d - time * PULSE.speed) / PULSE.gap) % 1 + 1) % 1 * PULSE.gap;
  return Math.exp(-(((w - PULSE.gap / 2) / PULSE.width) ** 2));
}

/** The rail along both edges of the lane (the kit's), a band of a few faces along the pylons' line, lifted with the
 *  ribbon; none through a warp. */
function railGeometry(rb: Ribbon, kit: KitParts): BufferGeometry {
  const t = rb.track, { y0, y1, w } = kit.rail, pos: number[] = [], idx: number[] = [];
  for (const side of [-1, 1]) {
    const base = pos.length / 3, per = 8;
    for (let k = 0; k <= t.n; k++) {
      const i = k % t.n, c = side * (t.half[i]! + 1.1), a = c - w / 2, b = c + w / 2;
      // top a-b, bottom a-b: each face gets its own corners so its edges stay hard
      for (const [lat, y] of [[a, y1], [b, y1], [a, y0], [b, y0], [a, y1], [a, y0], [b, y1], [b, y0]] as const) laneAt(rb, i, lat, y).toArray(pos, pos.length);
      if (k === t.n || t.warp[i] || t.warp[(i + 1) % t.n]) continue;
      // a shortcut's gap: no rail; in gas the buoys stand for it
      if (t.open[i] === side || t.open[(i + 1) % t.n] === side) continue;
      if (t.gas[i] || t.gas[(i + 1) % t.n]) continue;
      const v = base + k * per, n = v + per;
      // faces toward +up / -up / -right / +right (corners in each: 0-1 top, 2-3 bottom, 4-5 the a side, 6-7 the b side)
      idx.push(v, v + 1, n, v + 1, n + 1, n);
      idx.push(v + 2, n + 2, v + 3, v + 3, n + 2, n + 3);
      idx.push(v + 4, n + 4, v + 5, v + 5, n + 4, n + 5);
      idx.push(v + 6, v + 7, n + 6, v + 7, n + 7, n + 6);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The marks that make the lane: the lit lane, pylons, boards, hoops, the line and the strips. Built once. */
export class TrackMarks {
  readonly root = new Group();
  private readonly lane: ShaderMaterial;
  private readonly stripTex = chevronTexture(1);
  private readonly stripMats: MeshBasicMaterial[] = [];
  /** Each hoop's place (its frame turns about it) and its flash as you go through. */
  private readonly hoops: Array<{ at: Object3D; flash: number }> = [];
  private frames: InstancedMesh | null = null;
  private lights: InstancedMesh | null = null;
  private spin = 0;
  private readonly lamps: Points;
  private readonly lampAt: Float32Array;
  private readonly lampBase = TEAL.clone().multiplyScalar(0.55);
  private readonly lampHot = new Color(1.6, 3.2, 3.2);
  private readonly lampGold: Uint8Array;
  /** Each lamp's brightness over the usual (the buoys' in gas are brighter). */
  private readonly lampGain: Float32Array;
  private readonly gold = GOLD.clone().multiplyScalar(1.4);
  private time = 0;

  constructor(private readonly track: Track, glow: Texture, rb: Ribbon = new Ribbon(track), kitId: KitId = kitOf(track.def)) {
    const t = track, step = t.len / t.n, kit = kitParts(kitId);
    this.lane = laneMaterial();
    const laneMesh = new Mesh(laneGeometry(rb, 3), this.lane);
    laneMesh.frustumCulled = false;
    this.root.add(laneMesh);
    // the rail along both edges, in the kit's material
    const rail = new Mesh(railGeometry(rb, kit), kit.body);
    rail.frustumCulled = false;
    rail.receiveShadow = true;
    this.root.add(rail);
    // pylons each side every 14 units, a lamp on each that the pulse lights
    const every = Math.max(1, Math.round(14 / step)), spots: Array<{ x: number; z: number; d: number; h: number; i: number; lat: number }> = [];
    for (let i = 0; i < t.n; i += every) {
      if (t.warp[i]) continue;
      for (const s of [-1, 1]) {
        if (t.open[i] === s) continue;
        const lat = s * (t.half[i]! + 1.1), p = place(t, i, lat);
        spots.push({ x: p.x, z: p.z, d: i * step, h: Math.atan2(-t.tz[i]!, t.tx[i]!), i, lat });
      }
    }
    // buoys float off the lane along the straights, every 48 units each side
    const floats: typeof spots = [], stepF = Math.max(1, Math.round(48 / step)), still = Math.round(12 / step);
    for (let i = 0; i < t.n; i += stepF) {
      let calm = true;
      for (let k = -still; k <= still && calm; k++) { const j = (i + k + t.n) % t.n; if (Math.abs(t.bend[j]!) > 1 / 240 || t.warp[j]) calm = false; }
      if (!calm) continue;
      for (const s of [-1, 1]) {
        if (t.open[i] === s) continue;
        const lat = s * (t.half[i]! + 6.5), p = place(t, i, lat);
        floats.push({ x: p.x, z: p.z, d: i * step, h: Math.atan2(-t.tz[i]!, t.tx[i]!), i, lat });
      }
    }
    // the pylons either end of a shortcut's gap blink gold (caution: dust past here)
    this.lampGold = new Uint8Array(spots.length + floats.length);
    for (const c of t.cuts) for (const end of [c.i0, c.i1]) {
      let best = -1, bd = Infinity;
      spots.forEach((sp, k) => { if (Math.sign(sp.lat) !== c.side) return; const d = Math.abs(((sp.i - end + t.n * 1.5) % t.n) - t.n / 2); if (d < bd) { bd = d; best = k; } });
      if (best >= 0) this.lampGold[best] = 1;
    }
    // in gas a buoy stands where each pylon would, its lamp brighter: they are the way through
    const gassed = spots.map((sp) => t.gas[sp.i] === 1), inGas = gassed.filter(Boolean).length;
    const pylons = new InstancedMesh(kit.pylon, kit.body, Math.max(1, spots.length - inGas));
    pylons.count = spots.length - inGas;
    const buoys = new InstancedMesh(kit.buoy, kit.body, Math.max(1, floats.length + inGas));
    buoys.count = floats.length + inGas;
    this.lampGain = new Float32Array(spots.length + floats.length).fill(1);
    const lamps = spots.length + floats.length;
    const o = new Object3D(), lp = new Float32Array(lamps * 3), lc = new Float32Array(lamps * 3);
    this.lampAt = new Float32Array(lamps);
    let pk = 0, bk = floats.length;
    spots.forEach((sp, k) => {
      this.lampAt[k] = sp.d;
      if (gassed[k]) {
        const y = 0.2 + 0.25 * Math.sin(sp.i * 1.3 + sp.lat);
        o.position.set(sp.x, y, sp.z); o.rotation.set(0, sp.h + sp.i * 0.7, 0); o.scale.setScalar(1.15);
        rb.standAt(o, sp.i, sp.lat).updateMatrix();
        buoys.setMatrixAt(bk++, o.matrix);
        laneAt(rb, sp.i, sp.lat, y + kit.buoyLampY * 1.15).toArray(lp, k * 3);
        this.lampGain[k] = 2.2;
        return;
      }
      o.position.set(sp.x, -0.2, sp.z); o.rotation.set(0, sp.h, 0); o.scale.setScalar(1);
      rb.standAt(o, sp.i, sp.lat).updateMatrix();
      pylons.setMatrixAt(pk++, o.matrix);
      laneAt(rb, sp.i, sp.lat, kit.lampY).toArray(lp, k * 3);
    });
    floats.forEach((f, k) => {
      const y = 0.4 + 0.5 * Math.sin(f.i * 1.7 + f.lat);
      o.position.set(f.x, y, f.z); o.rotation.set(0, f.h + f.i * 0.9, 0); o.scale.setScalar(1);
      rb.standAt(o, f.i, f.lat).updateMatrix();
      buoys.setMatrixAt(k, o.matrix);
      laneAt(rb, f.i, f.lat, y + kit.buoyLampY).toArray(lp, (spots.length + k) * 3);
      this.lampAt[spots.length + k] = f.d;
    });
    pylons.frustumCulled = buoys.frustumCulled = false;
    buoys.castShadow = true;
    this.root.add(pylons, buoys);
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(lp, 3));
    lg.setAttribute('color', new BufferAttribute(lc, 3));
    this.lamps = new Points(lg, new PointsMaterial({ map: glow, size: 1.5, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.lamps.frustumCulled = false;
    this.root.add(this.lamps);
    // a shortcut's dust: faint motes over its infield, from the open edge to the straight line across
    if (t.cuts.length) {
      const motes: number[] = [], tint: number[] = [];
      let seed = 0x5eed;
      const rnd = (): number => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
      for (const c of t.cuts) {
        const A = place(t, c.i0, c.side * t.half[c.i0]!), B = place(t, c.i1, c.side * t.half[c.i1]!);
        const span = (c.i1 - c.i0 + t.n) % t.n;
        for (let m = 0; m < 260; m++) {
          const i = (c.i0 + Math.floor(rnd() * span)) % t.n, e = place(t, i, c.side * (t.half[i]! + 1.5));
          // the nearest point of the line across, and somewhere between it and the edge (a little past it too)
          const dx = B.x - A.x, dz = B.z - A.z, u = Math.max(0, Math.min(1, ((e.x - A.x) * dx + (e.z - A.z) * dz) / (dx * dx + dz * dz)));
          const cx = A.x + dx * u, cz = A.z + dz * u, f = rnd() * 1.15;
          const x = e.x + (cx - e.x) * f, z = e.z + (cz - e.z) * f, y = -0.6 + rnd() * 2.4 + t.y[i]!;
          motes.push(x, y, z);
          const k = 0.16 + rnd() * 0.22;
          tint.push(0.75 * k, 0.62 * k, 0.45 * k);
        }
      }
      const dg = new BufferGeometry();
      dg.setAttribute('position', new BufferAttribute(new Float32Array(motes), 3));
      dg.setAttribute('color', new BufferAttribute(new Float32Array(tint), 3));
      const dust = new Points(dg, new PointsMaterial({ map: glow, size: 1.1, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
      dust.frustumCulled = false;
      this.root.add(dust);
    }
    // the bends' boards: gold chevrons standing on the outside, facing the racer, pointing the way the lane turns
    const board = additive(GOLD, { map: chevronTexture(1), side: DoubleSide });
    const boardGeo = new PlaneGeometry(3.2, 3.2);
    const boards: Matrix4[] = [];
    const stepB = Math.max(1, Math.round(9 / step));
    for (let i = 0; i < t.n; i += stepB) {
      const b = t.bend[i]!;
      if (Math.abs(b) < 1 / 48) continue;
      const out = b > 0 ? -1 : 1; // a right-hander's outside is on the left
      const lat = out * (t.half[i]! + 3.4), p = place(t, i, lat);
      o.position.set(p.x, 1.3, p.z);
      o.rotation.set(0, 0, 0);
      o.lookAt(p.x - t.tx[i]!, 1.3, p.z - t.tz[i]!);
      o.rotateZ(b > 0 ? -Math.PI / 2 : Math.PI / 2);
      rb.standAt(o, i, lat).updateMatrix();
      boards.push(o.matrix.clone());
    }
    if (boards.length) {
      const m = new InstancedMesh(boardGeo, board, boards.length);
      boards.forEach((mm, k) => m.setMatrixAt(k, mm));
      m.frustumCulled = false;
      this.root.add(m);
    }
    // the hoops: a segmented frame round the lane at each checkpoint, lit inside; the line has the gantry instead. All of
    // them are one turning frame and one light, instanced (two draws, not two a hoop), each sized to its lane.
    const rings = t.rings.slice(1);
    if (rings.length) {
      const R = rings.reduce((a, ri) => a + t.half[ri]! + 3.5, 0) / rings.length;
      this.frames = new InstancedMesh(kit.arch(R), kit.frame, rings.length);
      this.lights = new InstancedMesh(new TorusGeometry(R - 0.5, 0.09, 4, 96), additive(TEAL.clone()), rings.length);
      rings.forEach((ri, k) => {
        const at = new Object3D();
        at.position.set(t.x[ri]!, 0, t.z[ri]!);
        at.lookAt(t.x[ri]! + t.tx[ri]!, 0, t.z[ri]! + t.tz[ri]!);
        rb.standAt(at, ri, 0);
        at.scale.setScalar((t.half[ri]! + 3.5) / R);
        this.hoops.push({ at, flash: 0 });
        at.updateMatrix();
        this.lights!.setMatrixAt(k, at.matrix);
        this.lights!.setColorAt(k, HOOP.setScalar(HOOP_BASE));
      });
      this.spinHoops(0);
      this.frames.computeBoundingSphere();
      this.lights.computeBoundingSphere();
      this.root.add(this.frames, this.lights);
    }
    // boost strips: teal chevrons on the lane that run forward, a light bar down each side
    for (const sp of t.strips) {
      const mat = additive(TEAL.clone().multiplyScalar(0.8), { map: this.stripTex.clone(), side: DoubleSide });
      const len = ((sp.i1 - sp.i0 + t.n) % t.n) * step;
      mat.map!.repeat.set(1, Math.max(1, Math.round(len / sp.w)));
      this.stripMats.push(mat);
      const n = ((sp.i1 - sp.i0 + t.n) % t.n) + 1, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx: number[] = [];
      const rails: number[] = [];
      for (let k = 0; k < n; k++) {
        const i = (sp.i0 + k) % t.n, la = sp.off - sp.w / 2, lb = sp.off + sp.w / 2;
        laneAt(rb, i, la, -0.55).toArray(pos, k * 6);
        laneAt(rb, i, lb, -0.55).toArray(pos, k * 6 + 3);
        uv.set([0, k / (n - 1), 1, k / (n - 1)], k * 4); // v grows forward: the chevrons point and run the way round
        if (k < n - 1) { const oo = k * 2; idx.push(oo, oo + 1, oo + 2, oo + 1, oo + 3, oo + 2); }
        if (k % 2 === 0) { const a = laneAt(rb, i, la, -0.4); rails.push(a.x, a.y, a.z); const b = laneAt(rb, i, lb, -0.4); rails.push(b.x, b.y, b.z); }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3));
      g.setAttribute('uv', new BufferAttribute(uv, 2));
      g.setIndex(idx);
      this.root.add(new Mesh(g, mat));
      const rg = new BufferGeometry();
      rg.setAttribute('position', new BufferAttribute(new Float32Array(rails), 3));
      this.root.add(new Points(rg, new PointsMaterial({ map: glow, color: TEAL.clone().multiplyScalar(1.1), size: 0.9, sizeAttenuation: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })));
    }
  }

  /** This device's ship went through checkpoint `k` (1 on: the line has the gantry). */
  passed(k: number): void {
    const h = this.hoops[k - 1];
    if (h) h.flash = 1;
  }

  update(dt: number): void {
    this.time += dt;
    this.lane.uniforms.uTime!.value = this.time;
    for (const m of this.stripMats) if (m.map) m.map.offset.y = -(this.time * 1.6) % 1;
    // the pylons' lamps: a steady teal, white-hot as the pulse runs by
    const c = this.lamps.geometry.getAttribute('color') as BufferAttribute, a = c.array as Float32Array;
    const blink = 0.35 + 0.65 * (Math.sin(this.time * 5) > 0 ? 1 : 0.2);
    for (let k = 0; k < this.lampAt.length; k++) {
      if (this.lampGold[k]) { a[k * 3] = this.gold.r * blink; a[k * 3 + 1] = this.gold.g * blink; a[k * 3 + 2] = this.gold.b * blink; continue; }
      const p = pulseAt(this.lampAt[k]!, this.time), gain = this.lampGain[k]!;
      a[k * 3] = (this.lampBase.r + (this.lampHot.r - this.lampBase.r) * p) * gain;
      a[k * 3 + 1] = (this.lampBase.g + (this.lampHot.g - this.lampBase.g) * p) * gain;
      a[k * 3 + 2] = (this.lampBase.b + (this.lampHot.b - this.lampBase.b) * p) * gain;
    }
    c.needsUpdate = true;
    this.spinHoops(dt);
  }

  /** The hoops' frames turn slowly; a light flashes as you go through its hoop. */
  private spinHoops(dt: number): void {
    if (!this.frames || !this.lights) return;
    this.spin += dt * 0.12;
    TURN.makeRotationZ(this.spin);
    this.hoops.forEach((h, k) => {
      HOOP_M.multiplyMatrices(h.at.matrix, TURN);
      this.frames!.setMatrixAt(k, HOOP_M);
      if (h.flash > 0 || dt === 0) {
        h.flash = Math.max(0, h.flash - dt * 1.6);
        this.lights!.setColorAt(k, HOOP.setScalar(HOOP_BASE + 1.6 * h.flash));
      }
    });
    this.frames.instanceMatrix.needsUpdate = true;
    this.lights.instanceColor!.needsUpdate = true;
  }
}

// ── the gantry over the line ──────────────────────────────────────────────

/** A holo panel: the text in clean caps on a dark teal glass, a hairline rim. `sub` small under it; `high` puts the
 *  text in the top half and leaves the rest dark (the gantry's lights hang there). */
function panelTexture(text: string, sub: string, tone: 'teal' | 'gold' = 'teal', high = false): Texture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  const ink = tone === 'gold' ? 'rgba(236, 200, 120, 0.98)' : 'rgba(205, 240, 244, 0.98)';
  const rim = tone === 'gold' ? 'rgba(226, 180, 80, 0.75)' : 'rgba(120, 210, 220, 0.7)';
  g.fillStyle = 'rgba(4, 16, 20, 0.82)';
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = rim; g.lineWidth = 4;
  g.strokeRect(6, 6, 1012, 244);
  g.fillStyle = rim;
  g.fillRect(6, 6, 1012, 10);
  g.fillStyle = ink;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 112px "Barlow Condensed", "Barlow", sans-serif';
  const letters = text.toUpperCase().split('').join(String.fromCharCode(8202));
  g.fillText(letters, 512, high ? 78 : sub ? 118 : 132, 960);
  if (sub) {
    g.font = '500 44px "Barlow Condensed", "Barlow", sans-serif';
    g.fillStyle = rim;
    g.fillText(sub.toUpperCase(), 512, 206, 940);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A chequer band across the lane at the line: white and teal squares, faint. */
function chequerTexture(): Texture {
  // two squares along the lane (u), eight across it (v), repeated across
  const c = document.createElement('canvas');
  c.width = 16; c.height = 64;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#ffffff' : '#1c3c40'; g.fillRect(x * 8, y * 8, 8, 8); }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = 1003; // NearestFilter
  return tex;
}

/**
 * The start gantry: two lattice towers either side of the line, a truss across the top with the three start lights
 * (gold as they come on, all teal at the go, like the HUD's) and a holo panel with the track's name facing the grid, a
 * chequer band on the lane under it. Lit white for a moment at the finish of a lap; fireworks over it at the end.
 */
/** A hoop light's brightness at rest (times teal); a flash adds to it. Scratch for its colour and the frames' turn. */
const HOOP_BASE = 0.5;
const HOOP = new Color(), TURN = new Matrix4(), HOOP_M = new Matrix4();

/** A start light's colour as it is set (scratch). */
const LIGHT = new Color();

export class Gantry {
  readonly root = new Group();
  /** Where it stands and how high the truss is, for the fireworks. */
  readonly at = new Vector3();
  readonly height: number;
  private readonly lights: InstancedMesh;
  private readonly beam: MeshBasicMaterial;
  private flash = 0;

  constructor(track: Track, glow: Texture, rb: Ribbon = new Ribbon(track)) {
    const i = track.rings[0]!, h = track.half[i]! + 4.5, H = 13;
    this.height = H;
    const k = new Kit(), rnd = seeded(track.def.seed);
    for (const s of [-1, 1]) {
      const z = s * h;
      truss(k, [0, -8, z], [0, H + 1.5, z], 1.6, 9, 3);
      k.box('dark', [2.4, 1.2, 2.4], [0, -8.4, z]);
      k.box('hull', [2.2, 0.6, 2.2], [0, H + 1.9, z]);
      strut(k, 'dark', [0, H + 2.2, z], [0, H + 5.4, z], 0.08, 4);
      k.box('lamp', [0.3, 0.3, 0.3], [0, H + 5.6, z]);
    }
    truss(k, [0, H, -h], [0, H, h], 1.3, 12, 4);
    k.box('hull', [1.4, 0.5, h * 1.34], [0, H - 1.0, 0]);
    k.greebles('dark', rnd, -0.6, 0.6, -h * 0.9, h * 0.9, H + 0.9, 14, 0.5);
    const body = k.build(materials(), 0.3);
    // the panel: the track's name toward the grid, and on its back the same for those who've passed
    const name = tr(track.def.name);
    // the name in the panel's top half, the lights in front of its bottom half: a scoreboard under the truss
    const ph = h * 0.36, pc = H - 1.1 - ph / 2;
    const g = new Group();
    g.add(body);
    // both faces from one texture, the grid's above the back's, so the two bake into one draw
    const faces = [panelTexture(name, '', 'teal', true), panelTexture(name, '', 'teal', false)];
    const sheet = document.createElement('canvas');
    sheet.width = 1024; sheet.height = 512;
    faces.forEach((f, k) => { sheet.getContext('2d')!.drawImage(f.image as HTMLCanvasElement, 0, k * 256); f.dispose(); });
    const both = new CanvasTexture(sheet);
    both.colorSpace = SRGBColorSpace;
    both.anisotropy = 4;
    const panelMat = new MeshBasicMaterial({ map: both, transparent: true, toneMapped: false, depthWrite: false });
    panelMat.color.setScalar(1.25);
    for (const s of [-1, 1]) {
      const geo = new PlaneGeometry(h * 1.3, ph), uv = geo.getAttribute('uv') as BufferAttribute;
      // the grid's face (s < 0) is the sheet's top half (v 0.5 to 1), the back's the bottom half
      for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * 0.5 + (s < 0 ? 0.5 : 0));
      const panel = new Mesh(geo, panelMat);
      panel.position.set(s * 0.7, pc, 0);
      panel.rotation.y = s * Math.PI / 2;
      g.add(panel);
    }
    // the three start lights hang under the truss: one draw, each its own colour
    this.lights = new InstancedMesh(new BoxGeometry(0.5, 1.7, 1.7), new MeshBasicMaterial({ toneMapped: false }), 3);
    const at = new Object3D();
    for (let j = 0; j < 3; j++) {
      at.rotation.x = Math.PI / 4;
      at.position.set(-1.1, pc - ph * 0.22, (j - 1) * 3.4);
      at.updateMatrix();
      this.lights.setMatrixAt(j, at.matrix);
    }
    this.setLights(0, false);
    this.lights.computeBoundingSphere();
    g.add(this.lights);
    // a light bar along the truss, both faces
    this.beam = additive(TEAL.clone().multiplyScalar(0.35), { side: DoubleSide });
    const band = new Mesh(new PlaneGeometry(h * 2, 0.5), this.beam);
    band.rotation.y = -Math.PI / 2;
    band.position.set(0, H - 0.75, 0);
    g.add(band);
    const halo = new Sprite(new SpriteMaterial({ map: glow, color: TEAL.clone().multiplyScalar(0.4), transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.35 }));
    halo.scale.setScalar(h * 2.2);
    halo.position.set(0, H, 0);
    g.add(halo);
    // the chequer across the lane, a band two units deep
    const cq = new MeshBasicMaterial({ map: chequerTexture(), transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false, toneMapped: false, side: DoubleSide });
    cq.map!.repeat.set(1, Math.max(1, Math.round(track.half[i]! / 4)));
    const strip = new Mesh(new PlaneGeometry(2.4, track.half[i]! * 2), cq);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, -0.62, 0);
    g.add(strip);
    // the holder's +X is the lane's way, +Z its right (place: right = (-tz, tx))
    g.position.set(track.x[i]!, 0, track.z[i]!);
    g.rotation.y = Math.atan2(-track.tz[i]!, track.tx[i]!);
    rb.standAt(g, i, 0);
    this.at.copy(g.position);
    this.root.add(g);
    // nothing on the gantry moves (its lights change colour): one draw a material
    bakeStill(this.root, Infinity);
  }

  /** The lights as the HUD shows them: how many are lit, and whether it's the go. */
  setLights(lit: number, go: boolean): void {
    for (let j = 0; j < 3; j++) {
      if (go) LIGHT.copy(TEAL).multiplyScalar(1.6);
      else if (j < lit) LIGHT.copy(GOLD).multiplyScalar(1.4);
      else LIGHT.setRGB(0.06, 0.07, 0.08);
      this.lights.setColorAt(j, LIGHT);
    }
    this.lights.instanceColor!.needsUpdate = true;
  }

  /** A lap done, or the line crossed at the end: the light bar under the truss flashes. */
  hit(): void { this.flash = 1; }

  update(dt: number): void {
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.beam.color.copy(TEAL).multiplyScalar(0.35 + 1.4 * this.flash);
  }
}

// ── the place round the track ─────────────────────────────────────────────

const SITE_KINDS: readonly Prop[] = ['settlement', 'relay', 'wreck', 'beacon', 'checkpoint', 'yard', 'foundry', 'seam', 'rig'];

/** A small ship parked to watch: a hull, two pods; instanced, so a crowd costs a draw. */
function watcherGeometry(): BufferGeometry {
  const hull = new BoxGeometry(3.2, 0.7, 1.1);
  const bridge = new BoxGeometry(0.9, 0.5, 0.7).translate(0.9, 0.5, 0);
  const pods = [-1, 1].map((s) => new CylinderGeometry(0.32, 0.32, 1.6, 6).rotateZ(Math.PI / 2).translate(-0.9, -0.1, s * 0.85));
  return mergeGeometries([hull.toNonIndexed(), bridge.toNonIndexed(), ...pods.map((p) => p.toNonIndexed())])!;
}

/** The lamps a crowd shows: warm cabin lights, and nav lights (teal and the player's blue, never red) that blink. */
interface Blinker { k: number; beat: number; rate: number; base: Color }

/** Everything that stands round the track and only stands there (content/race.ts `dress`): sites from the open game,
 *  its stations, big haulers, crowds of parked ships and holo panels. Never solid: it stands well off the lane. */
/** The side of a square of ground whose still dressing is baked together (render/bake.ts): about a bend of track. */
export const BAKE_CELL = 480;

/** The parts of any station under `root` that move (StationAnim: turning rings, working craft), kept out of a bake. */
export function movingParts(root: Object3D): Set<Object3D> {
  const out = new Set<Object3D>();
  root.traverse((o) => {
    const a = o.userData.anim as StationAnim | undefined;
    if (a) { for (const s of a.spin) out.add(s.o); for (const c of a.craft) out.add(c.o); }
  });
  return out;
}

/** Bake a group of stations (render/bake.ts): the still parts by cell, and each turning ring or craft in itself, so it turns as one mesh a material. */
export function bakeStations(root: Object3D, own: ReadonlySet<Material> | null = null): void {
  const moving = movingParts(root);
  const tint = own ? { own: new Set([...own, ...animated(root)]) } : null;
  bakeStill(root, BAKE_CELL, moving, tint);
  for (const part of moving) bakeStill(part, Infinity, new Set([...moving].filter((o) => o !== part)), tint);
}

/** The materials any station under `root` changes as it runs (StationAnim: the strobe, the neon), kept out of a tinted bake. */
function animated(root: Object3D): Set<Material> {
  const out = new Set<Material>();
  root.traverse((o) => {
    const a = o.userData.anim as StationAnim | undefined;
    if (a) { out.add(a.strobe); if (a.neon) out.add(a.neon); }
  });
  return out;
}

export class Scenery {
  readonly root = new Group();
  private readonly stations: Group[] = [];
  private lamps: Points | null = null;
  private readonly blink: Blinker[] = [];
  private readonly panels: Array<{ mat: MeshBasicMaterial; beat: number }> = [];
  private time = 0;

  constructor(track: Track, glow: Texture) {
    const list = track.def.dress ?? [];
    // round a lane that climbs, the dressing stands at the lane's height there (only the lane itself banks and twists)
    const rnd = seeded(track.def.seed ^ 0x5ce4);
    const crowd: Matrix4[] = [];
    const lampPos: number[] = [];
    const lampCol: number[] = [];
    const o = new Object3D();
    const warm = new Color(2.4, 1.8, 1.1), teal = TEAL.clone().multiplyScalar(1.2), blue = col('blue', 1.8);
    for (const d of list) {
      const i = Math.round(d.at * track.n) % track.n;
      const p = place(track, i, d.off);
      const face = Math.atan2(-track.tz[i]!, track.tx[i]!) + (d.turn ?? 0);
      const y = (d.y ?? 0) + track.y[i]!, sc = d.scale ?? 1;
      if (d.kind === 'crowd') {
        // a loose block of parked ships facing the lane, rows stepped up like a stand, lamps on
        const rows = 3, per = Math.max(3, Math.round(6 * sc));
        for (let r = 0; r < rows; r++) for (let c = 0; c < per; c++) {
          if (rnd() < 0.15) continue;
          const along = (c - (per - 1) / 2) * 6.5 + (rnd() - 0.5) * 2, out = r * 6 + (rnd() - 0.5) * 1.5;
          const side = Math.sign(d.off) || 1;
          const q = place(track, i + Math.round(along / (track.len / track.n)), d.off + side * out);
          o.position.set(q.x, y + r * 2.2 + (rnd() - 0.5) * 0.6, q.z);
          // nose toward the lane (the hull's nose is +X), a little each way
          o.rotation.set(0, Math.atan2(side * track.tx[i]!, side * track.tz[i]!) + (rnd() - 0.5) * 0.5, 0);
          o.scale.setScalar(0.9 + rnd() * 0.5);
          o.updateMatrix();
          crowd.push(o.matrix.clone());
          // a cabin light and a nav light
          const cab = new Vector3(0.9, 0.55, 0).applyMatrix4(o.matrix), nav = new Vector3(-1.6, 0.4, 0).applyMatrix4(o.matrix);
          lampPos.push(cab.x, cab.y, cab.z, nav.x, nav.y, nav.z);
          lampCol.push(warm.r, warm.g, warm.b, 0, 0, 0);
          this.blink.push({ k: lampPos.length / 3 - 1, beat: rnd() * 6, rate: 1.2 + rnd() * 1.4, base: rnd() < 0.6 ? teal : blue });
        }
      } else if (d.kind === 'hauler') {
        const g = haulerModel();
        g.scale.setScalar(34 * sc);
        g.position.set(p.x, y, p.z);
        g.rotation.y = face;
        this.root.add(g);
        // its running lights, so it reads as a ship with people aboard and not a block
        g.updateMatrix();
        for (const x of [-0.5, 0, 0.45]) {
          const v = new Vector3(x, 0.1, 0).applyMatrix4(g.matrix);
          lampPos.push(v.x, v.y, v.z); lampCol.push(0, 0, 0);
          this.blink.push({ k: lampPos.length / 3 - 1, beat: rnd() * 6, rate: 0.8 + rnd(), base: teal });
        }
      } else if (d.kind === 'panel') {
        const mat = new MeshBasicMaterial({ map: panelTexture(tr(d.text ?? track.def.name), d.sub ? tr(d.sub) : '', d.tone ?? 'teal'), transparent: true, toneMapped: false, side: DoubleSide, depthWrite: false });
        mat.color.setScalar(1.15);
        const g = new Group();
        const w = 16 * sc, panel = new Mesh(new PlaneGeometry(w, w / 4), mat);
        panel.position.y = w / 8 + 2;
        const k = new Kit();
        strut(k, 'dark', [-w * 0.3, -12, 0], [-w * 0.3, 2, 0], 0.25, 5);
        strut(k, 'dark', [w * 0.3, -12, 0], [w * 0.3, 2, 0], 0.25, 5);
        k.box('hull', [w * 1.04, 0.5, 0.5], [0, 2, 0]);
        k.box('lamp', [0.4, 0.4, 0.4], [-w * 0.52, 2, 0]);
        k.box('lamp', [0.4, 0.4, 0.4], [w * 0.52, 2, 0]);
        g.add(k.build(materials(), 0.2), panel);
        g.position.set(p.x, y, p.z);
        // it faces the racers coming down the lane, turned a little toward the middle of it (a plane faces +Z)
        const side = Math.sign(d.off) || 1, nx = -track.tx[i]! + side * track.tz[i]! * 0.6, nz = -track.tz[i]! - side * track.tx[i]! * 0.6;
        g.rotation.y = Math.atan2(nx, nz) + (d.turn ?? 0);
        this.root.add(g);
        this.panels.push({ mat, beat: rnd() * 10 });
      } else if ((SITE_KINDS as readonly string[]).includes(d.kind)) {
        const g = BUILD[d.kind as Prop]().clone();
        g.scale.setScalar(sc);
        g.position.set(p.x, y, p.z);
        g.rotation.y = face;
        this.root.add(g);
      } else {
        const g = buildStation(d.kind as 'frontier' | 'kellern' | 'gutter' | 'holdfast' | 'guild', d.text ? tr(d.text) : '');
        g.scale.setScalar(sc);
        g.position.set(p.x, y, p.z);
        g.rotation.y = face;
        this.stations.push(g);
        this.root.add(g);
      }
    }
    if (crowd.length) {
      const mats: Material = materials().hull!;
      const m = new InstancedMesh(watcherGeometry(), mats, crowd.length);
      crowd.forEach((mm, k) => m.setMatrixAt(k, mm));
      m.frustumCulled = false;
      this.root.add(m);
    }
    if (lampPos.length) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(lampPos), 3));
      g.setAttribute('color', new BufferAttribute(new Float32Array(lampCol), 3));
      const lamps = new Points(g, new PointsMaterial({ map: glow, size: 1.3, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
      lamps.frustumCulled = false;
      this.root.add(lamps);
      this.lamps = lamps;
    }
    // the dressing never moves but for the stations' turning parts: baked into a draw a material per section of track
    // and coats that differ only in colour share a draw (render/tint.ts), but for the panels, which flicker
    bakeStations(this.root, new Set(this.panels.map((p) => p.mat)));
  }

  update(dt: number): void {
    this.time += dt;
    for (const g of this.stations) animateStation(g, this.time, dt);
    if (this.lamps) {
      const c = this.lamps.geometry.getAttribute('color') as BufferAttribute, a = c.array as Float32Array;
      for (const b of this.blink) {
        const on = Math.sin(this.time * b.rate * Math.PI * 2 + b.beat) > 0.55 ? 1 : 0.12;
        a[b.k * 3] = b.base.r * on; a[b.k * 3 + 1] = b.base.g * on; a[b.k * 3 + 2] = b.base.b * on;
      }
      c.needsUpdate = true;
    }
    // holo panels: steady, a faint flicker now and then
    for (const p of this.panels) p.mat.opacity = Math.sin(this.time * 0.7 + p.beat) > 0.985 ? 0.55 : 1;
  }
}

// ── the warps' gates and the Sentinel fences ──────────────────────────────

/** A jump gate at each end of a warp: the game's ring standing across the lane, a turning skin in its throat and a soft
 *  glow, so it reads from down the lane. Flares when a ship goes through. */
export class GateMarks {
  readonly root = new Group();
  private readonly skins: Mesh[] = [];
  private readonly mat = additive(TEAL.clone().multiplyScalar(0.55), { side: DoubleSide, opacity: 0.5 });
  private flare = 0;
  private t = 0;

  constructor(track: Track, glow: Texture, rb: Ribbon = new Ribbon(track)) {
    for (const w of track.warps) for (const i of [w.i0, w.i1]) {
      const r = track.half[i]! + 2.5, g = new Group();
      const ring = buildLane();
      ring.scale.setScalar((r * 1.12) / 17.2);
      ring.rotation.z = -Math.PI / 2;
      const skin = new Mesh(new RingGeometry(0.4, r * 1.02, 48, 2).rotateY(Math.PI / 2), this.mat);
      skin.renderOrder = 2;
      this.skins.push(skin);
      const halo = new Sprite(new SpriteMaterial({ map: glow, color: TEAL.clone().multiplyScalar(0.6), transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.4 }));
      halo.scale.setScalar(r * 3.4);
      g.add(ring, skin, halo);
      // across the lane, facing along it (the exit faces the way out)
      g.position.set(track.x[i]!, 0, track.z[i]!);
      g.rotation.y = Math.atan2(-track.tz[i]!, track.tx[i]!);
      rb.standAt(g, i, 0);
      this.root.add(g);
    }
  }

  hit(): void { this.flare = 0.6; }

  update(dt: number): void {
    this.t += dt;
    this.flare = Math.max(0, this.flare - dt);
    for (const sk of this.skins) sk.rotation.x = this.t * 0.8;
    this.mat.opacity = 0.42 + 0.08 * Math.sin(this.t * 1.6) + this.flare * 0.6;
  }
}

/** A Sentinel fence across half the lane: a Sentinel at each edge and amber beams from the edge to the middle on the side
 *  it blocks. The beams blink in the last moment before it changes sides. */
/** The fence towers' size against the Sentinel at the Narrows. */
const TOWER_SCALE = 0.32;
/**
 * Inside this many units of the camera a fence tower is its own Sentinel at full detail; past it, one of the batch at
 * its plain level. Plain is what it would show as itself out to 64 units anyway, at a sixth of the draws (about 40 a
 * tower as itself: two towers in view used to cost 80).
 */
const TOWER_NEAR = SENTINEL_LOD[0] * TOWER_SCALE;

export class FenceMarks {
  readonly root = new Group();
  private readonly beams: Array<{ f: TrackFence; left: Group; right: Group; mat: MeshBasicMaterial; sheet: MeshBasicMaterial }> = [];
  private readonly towers: Sentinel[] = [];
  /** The far towers: one tower never in the scene whose materials animate every copy, its plain level baked into one instanced mesh a material. */
  private proto: Sentinel | null = null;
  private readonly batches: InstancedMesh[] = [];
  /** Which towers the batch draws (the rest are near and drawn as themselves). */
  private far: boolean[] = [];

  constructor(track: Track, rb: Ribbon = new Ribbon(track)) {
    for (const f of track.fences) {
      // a bulkhead door is the wreck's own (render/racewreck.ts)
      if (f.door) continue;
      const i = f.i, h = track.half[i]! + 1.5, mat = additive(FENCE_RGB.clone());
      // a faint wash between the beams, so the shut half reads as a wall from down the lane
      const sheet = additive(FENCE_RGB.clone().multiplyScalar(0.1), { side: DoubleSide });
      const across = Math.atan2(-track.tz[i]!, track.tx[i]!);
      for (const side of [-1, 1]) {
        const s = sentinelAt('locked');
        s.root.scale.setScalar(TOWER_SCALE);
        const p = place(track, i, side * (h + 1));
        s.root.position.set(p.x, -SENTINEL_LINK_Y * TOWER_SCALE, p.z);
        s.root.rotation.y = across + (side < 0 ? -Math.PI / 2 : Math.PI / 2);
        rb.standAt(s.root, i, side * (h + 1));
        this.towers.push(s);
        this.root.add(s.root);
      }
      // each half: three beams from the edge to the centre line, across the lane (the holder's +Z is the lane's right)
      const half = (side: number): Group => {
        const holder = new Group();
        for (const y of [-0.6, 0.4, 1.4]) {
          const beam = new Mesh(new CylinderGeometry(0.07, 0.07, h, 5, 1, true), mat);
          beam.rotation.x = Math.PI / 2;
          beam.position.set(0, y, side * h / 2);
          holder.add(beam);
        }
        const wash = new Mesh(new PlaneGeometry(h, 2.4).rotateY(Math.PI / 2), sheet);
        wash.position.set(0, 0.4, side * h / 2);
        holder.add(wash);
        holder.position.set(track.x[i]!, 0, track.z[i]!);
        holder.rotation.y = across;
        rb.standAt(holder, i, 0);
        this.root.add(holder);
        bakeStill(holder, Infinity);
        return holder;
      };
      this.beams.push({ f, left: half(-1), right: half(1), mat, sheet });
    }
    if (this.towers.length) this.batch();
  }

  /**
   * The far towers as instances (as the Duel's fence, render/duel.ts): a handful of draws for all of them, not a dozen
   * each. A race's towers stay locked, so their unlit runs and mark are black for good: those share one black material.
   */
  private batch(): void {
    const proto = this.proto = sentinelAt('locked');
    proto.setLevel(1, true);
    proto.root.updateMatrixWorld(true);
    const dark = new MeshBasicMaterial({ color: 0x000000 });
    const parts = new Map<Material, BufferGeometry[]>();
    proto.root.traverseVisible((o) => {
      const m = o as Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new BufferAttribute(new Float32Array((g.attributes.position as BufferAttribute).count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(m.matrixWorld);
      const unlit = (m.material as MeshBasicMaterial).isMeshBasicMaterial && !(m.material as MeshBasicMaterial).map && (m.material as MeshBasicMaterial).color.getHex() === 0;
      const key = unlit ? dark : m.material;
      const list = parts.get(key) ?? [];
      list.push(g);
      parts.set(key, list);
    });
    const n = this.towers.length;
    for (const [material, list] of parts) {
      const geo = mergeGeometries(list);
      if (!geo) continue;
      const im = new InstancedMesh(geo, material, n);
      im.count = 0;
      this.batches.push(im);
      this.root.add(im);
    }
    this.far = this.towers.map(() => false);
  }

  /** Tower `k` drawn by the batch (`far`) or as itself; the batch draws only the far ones, culled as a whole. */
  private place(k: number, far: boolean): void {
    this.far[k] = far;
    this.towers[k]!.root.visible = !far;
    let c = 0;
    this.towers.forEach((s, i) => {
      if (!this.far[i]) return;
      s.root.updateMatrix();
      for (const im of this.batches) im.setMatrixAt(c, s.root.matrix);
      c++;
    });
    for (const im of this.batches) {
      im.count = c;
      im.visible = c > 0;
      im.instanceMatrix.needsUpdate = true;
      if (c) im.computeBoundingSphere();
    }
  }

  update(clock: number, dt: number, eye: Vector3): void {
    for (const b of this.beams) {
      const { side, left } = fenceSide(b.f, clock);
      b.left.visible = side < 0;
      b.right.visible = side > 0;
      const warn = left < FENCE.warn;
      b.mat.opacity = warn ? (Math.sin(clock * 28) > 0 ? 1 : 0.25) : 0.85 + 0.15 * Math.sin(clock * 2.2);
      b.sheet.opacity = warn ? b.mat.opacity * 0.6 : 1;
    }
    this.towers.forEach((s, k) => {
      const d = eye.distanceTo(s.root.position), far = d > TOWER_NEAR;
      if (far !== this.far[k]) this.place(k, far);
      if (!far) { s.detailFor(d / TOWER_SCALE); s.update(dt); }
    });
    this.proto?.update(dt);
  }
}

export type { DressDef };

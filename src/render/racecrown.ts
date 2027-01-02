import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Float32BufferAttribute, Group,
  InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, ShaderMaterial, Sprite, SpriteMaterial, type Texture, TubeGeometry, Vector3, Vector4,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flareAt, moverAt, place, type Track, type TrackMover } from '../sim/race/track';
import { Ribbon } from './ribbon';

// ── the Crown's hazards: Freeport Market's cargo cranes and Flare Sprint's flares ─────────────────────────
// (docs/RACE.md "Freeport Market", "Flare Sprint".) A cargo pod hangs from a trolley on a crane's beam over the lane
// and is shuttled across it where the race has it (moverAt), the trolley a moment ahead, so the pod leans as it goes.
// A flare's stretch is marked on the lane with dull gold chevrons pointing the way it blows: faint while calm,
// blinking while it warns, streaming across while it blows. Over each stretch a flare arches up out of the star
// below the track, brightening as it warns; while it blows, streaks of light cross the lane with it.

const P = new Vector3(), Q = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), M = new Matrix4(), R = new Matrix4();

/** A crane: its beam this far over the lane, its legs this far past the edges and down under it; the pod's size
 *  (along, up, across) and how far over the lane its floor rides; how far ahead of the pod the trolley runs. */
export const CRANE = { beam: 16, out: 2.5, down: 14, pod: [5.2, 3.6, 4.6] as const, floor: 0.6, lead: 0.14 } as const;

/** A box with a colour on every vertex, moved to (x, y, z). */
function box(w: number, h: number, d: number, x: number, y: number, z: number, c: Color): BufferGeometry {
  const g = new BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const col = new Float32Array(g.getAttribute('position').count * 3);
  for (let k = 0; k < col.length; k += 3) { col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

/** A cargo pod, centred, along +Z: a ribbed box with dull gold bands round both ends (it's a hazard). */
function podGeometry(): BufferGeometry {
  const [l, h, w] = CRANE.pod, body = new Color(0xffffff), rib = new Color(0xb8b8b8), gold = new Color(0xa58238), dark = new Color(0x2a2b2e);
  const parts = [box(w, h, l, 0, 0, 0, body)];
  // corrugation down the sides and a frame round the ends
  for (let k = -5; k <= 5; k++) for (const sx of [-1, 1]) parts.push(box(0.14, h - 0.3, 0.22, sx * (w / 2 + 0.05), 0, (k / 11) * l, rib));
  for (const y of [-1, 1]) parts.push(box(w + 0.2, 0.26, l + 0.1, 0, y * (h / 2 - 0.1), 0, rib));
  for (const s of [-1, 1]) parts.push(box(w + 0.16, h + 0.16, 0.42, 0, 0, s * (l / 2 - 0.25), gold));
  // the lifting eye on top and a lamp on each end
  parts.push(box(0.5, 0.5, 0.5, 0, h / 2 + 0.25, 0, dark));
  return mergeGeometries(parts, false)!;
}

/** Freeport Market's cranes: a gantry over the lane at every pod, the pod shuttled across on its trolley. */
export class PodMarks {
  readonly root = new Group();
  private readonly pods: TrackMover[];
  private readonly pod: InstancedMesh | null = null;
  private readonly cable: InstancedMesh | null = null;
  private readonly trolley: InstancedMesh | null = null;

  constructor(private readonly track: Track, private readonly rb: Ribbon = new Ribbon(track)) {
    const t = track;
    this.pods = t.movers.filter((m) => m.look === 'pod');
    if (!this.pods.length) return;
    const brass = new Color(0x6f5c38), steel = new Color(0x34383e), gold = new Color(0x9a7a36), lamp = new Color(0xd9a44a);
    // the gantries: static, one merged mesh for them all
    const parts: BufferGeometry[] = [];
    for (const m of this.pods) {
      const half = t.half[m.i]! + CRANE.out, H = CRANE.beam, legH = H + CRANE.down;
      const g = mergeGeometries([
        box(1.3, legH, 1.3, -half, H - legH / 2, 0, steel), box(1.3, legH, 1.3, half, H - legH / 2, 0, steel),
        // each leg a pair of posts with rungs between, so it reads as a lattice
        box(0.7, legH, 0.7, -half, H - legH / 2, 2.2, steel), box(0.7, legH, 0.7, half, H - legH / 2, 2.2, steel),
        ...Array.from({ length: 7 }, (_, k) => [-1, 1].map((sx) => box(0.35, 0.35, 2.2, sx * half, H - ((k + 0.5) / 7) * legH, 1.1, steel))).flat(),
        box(half * 2 + 1.3, 1.5, 1.8, 0, H + 0.75, 0, brass),
        // the beam's bottom flange and rail for the trolley: dark steel, so lit from below it stays dark
        box(half * 2 + 1.34, 0.22, 2.0, 0, H - 0.05, 0, steel),
        // a gold band along the beam's face, and lamps on the legs where they pass the lane
        box(half * 2 + 1.32, 0.3, 1.84, 0, H + 0.2, 0, gold),
        box(0.5, 0.5, 0.5, -half, 1.2, 0, lamp), box(0.5, 0.5, 0.5, half, 1.2, 0, lamp),
      ], false)!;
      g.applyMatrix4(this.frame(m.i, 0, 0, M));
      parts.push(g);
    }
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15, envMapIntensity: 0.3 });
    const gantries = new Mesh(mergeGeometries(parts, false)!, mat);
    gantries.castShadow = true;
    this.root.add(gantries);
    const n = this.pods.length;
    this.pod = new InstancedMesh(podGeometry(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.3, envMapIntensity: 0.45 }), n);
    // the market's containers: rust, olive, slate and umber (no red, no teal, no steel blue: those mean things)
    const coats = [0x6a4634, 0x4f5537, 0x55585c, 0x6b5a3c, 0x5a4a44];
    for (let k = 0; k < n; k++) this.pod.setColorAt(k, new Color(coats[(k * 3 + (t.def.seed & 7)) % coats.length]!));
    this.cable = new InstancedMesh(new BoxGeometry(0.16, 1, 0.16).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0x24262a, roughness: 0.6, metalness: 0.6 }), n * 2);
    this.trolley = new InstancedMesh(box(2.2, 1.1, 2.4, 0, 0, 0, steel), mat, n);
    for (const o of [this.pod, this.cable, this.trolley]) { o.frustumCulled = false; o.castShadow = true; this.root.add(o); }
    this.update(0);
  }

  /** The lane's frame at sample i, `lat` across and `y` over it, as a matrix: +X right across, +Y up, +Z back. */
  private frame(i: number, lat: number, y: number, out: Matrix4): Matrix4 {
    const t = this.track, p = place(t, i, lat), fr = this.rb.at(i, lat);
    this.rb.pointAt(P.set(p.x, y, p.z), i, lat);
    return out.makeBasis(X.set(fr.rx, fr.ry, fr.rz), Y.set(fr.ux, fr.uy, fr.uz), Z.set(-fr.fx, -fr.fy, -fr.fz)).setPosition(P);
  }

  /** The pods where the race has them at `clock`, their trolleys a moment ahead. */
  update(clock: number): void {
    if (!this.pod) return;
    const t = this.track, [, h] = CRANE.pod, top = CRANE.floor + h, drop = CRANE.beam - top;
    this.pods.forEach((m, k) => {
      const half = t.half[m.i]!, lat = moverAt(m, half, clock), ahead = moverAt(m, half, clock + CRANE.lead);
      // the pod leans toward its trolley: hung on a cable from it, it swings behind
      const lean = Math.atan2(ahead - lat, drop);
      this.frame(m.i, lat, CRANE.floor + h / 2, M);
      M.multiply(R.makeRotationZ(lean));
      this.pod!.setMatrixAt(k, M);
      this.frame(m.i, ahead, CRANE.beam - 0.55, M);
      this.trolley!.setMatrixAt(k, M);
      // two cables from the trolley to the pod's top corners
      for (const s of [-1, 1]) {
        const a = this.point(m.i, ahead + s * 0.6, CRANE.beam - 1.1, P), b = this.point(m.i, lat + s * 1.2, top + 0.1, Q);
        Y.subVectors(a, b);
        const len = Y.length();
        Y.divideScalar(len);
        const fr = this.rb.at(m.i, lat);
        Z.set(fr.fx, fr.fy, fr.fz);
        X.crossVectors(Y, Z).normalize();
        Z.crossVectors(X, Y);
        M.makeBasis(X, Y.multiplyScalar(len), Z).setPosition(b);
        this.cable!.setMatrixAt(k * 2 + (s + 1) / 2, M);
      }
    });
    this.pod.instanceMatrix.needsUpdate = true;
    this.trolley!.instanceMatrix.needsUpdate = true;
    this.cable!.instanceMatrix.needsUpdate = true;
  }

  private point(i: number, lat: number, y: number, out: Vector3): Vector3 {
    const p = place(this.track, i, lat);
    return this.rb.pointAt(out.set(p.x, y, p.z), i, lat);
  }
}

/** The flare gold and white: never red. */
const FLARE_GOLD = new Color(0.9, 0.66, 0.3), FLARE_HOT = new Color(1.0, 0.86, 0.6);

/** How bright a flare's marks are now: calm, warning (blinking) and blowing. */
function flareLevel(now: 'calm' | 'warn' | 'blow', k: number, clock: number): { warn: number; blow: number } {
  if (now === 'warn') return { warn: 0.35 + 0.65 * (Math.sin(clock * Math.PI * 5) > 0 ? 1 : 0.25) * (0.5 + 0.5 * k), blow: 0 };
  if (now === 'blow') return { warn: 0, blow: k < 0.85 ? 1 : (1 - k) / 0.15 };
  return { warn: 0, blow: 0 };
}

/** Flare Sprint's flares: the chevrons on their stretches, the streaks across them, the arches over them, the star. */
export class FlareMarks {
  readonly root = new Group();
  private readonly mats: ShaderMaterial[] = [];
  private readonly warn = new Vector4();
  private readonly blow = new Vector4();

  constructor(private readonly track: Track, glow: Texture, rb: Ribbon = new Ribbon(track)) {
    const t = track, step = t.len / t.n, fl = t.flares.slice(0, 4);
    if (!fl.length) return;
    const dirs = new Vector4(...[0, 1, 2, 3].map((k) => fl[k]?.dir ?? 1) as [number, number, number, number]);
    const shared = { uWarn: { value: this.warn }, uBlow: { value: this.blow }, uDir: { value: dirs }, uTime: { value: 0 } };
    const pick = /* glsl */ `
      uniform vec4 uWarn, uBlow, uDir; uniform float uTime;
      vec4 sel(float f) { return vec4(equal(vec4(floor(f + 0.5)), vec4(0.0, 1.0, 2.0, 3.0))); }`;
    // the chevrons: a strip over each stretch, just inside the edge lines
    {
      const pos: number[] = [], uv: number[] = [], ff: number[] = [], hh: number[] = [], idx: number[] = [];
      fl.forEach((f, k) => {
        const count = ((f.i1 - f.i0 + t.n) % t.n) + 1, base = pos.length / 3;
        for (let j = 0; j < count; j++) {
          const i = (f.i0 + j) % t.n, h = t.half[i]! - 0.4;
          for (const s of [-1, 1]) {
            const p = place(t, i, s * h);
            rb.pointAt(P.set(p.x, 0.06, p.z), i, s * h).toArray(pos, pos.length);
            uv.push(s * h, j * step); ff.push(k); hh.push(h, (count - 1) * step);
          }
          if (j > 0) { const a = base + (j - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        }
      });
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      g.setAttribute('aF', new Float32BufferAttribute(ff, 1));
      g.setAttribute('aSpan', new Float32BufferAttribute(hh, 2));
      g.setIndex(idx);
      const mat = new ShaderMaterial({
        uniforms: { ...shared, uCol: { value: FLARE_GOLD } },
        vertexShader: /* glsl */ `
          attribute float aF; attribute vec2 aSpan; varying vec2 vUv; varying float vF; varying vec2 vSpan;
          void main() { vUv = uv; vF = aF; vSpan = aSpan; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `${pick}
          uniform vec3 uCol; varying vec2 vUv; varying float vF; varying vec2 vSpan;
          void main() {
            vec4 s = sel(vF);
            float dir = dot(uDir, s), warn = dot(uWarn, s), blow = dot(uBlow, s);
            // rows of arrows pointing the way it blows (a cell 7 across and 9 along each), running that way while it blows
            vec2 p = vec2((fract(vUv.x * dir / 7.0 - uTime * blow * 1.4) - 0.5) * 7.0, (fract(vUv.y / 9.0) - 0.5) * 9.0);
            p.y = abs(p.y);
            vec2 tip = vec2(1.3, 0.0), back = vec2(-1.3, 2.3), ab = back - tip;
            float d = length(p - tip - ab * clamp(dot(p - tip, ab) / dot(ab, ab), 0.0, 1.0));
            float mark = 1.0 - smoothstep(0.22, 0.42, d);
            float edge = 1.0 - smoothstep(vSpan.x - 1.5, vSpan.x, abs(vUv.x));
            float ends = smoothstep(0.0, 12.0, vUv.y) * (1.0 - smoothstep(vSpan.y - 12.0, vSpan.y, vUv.y));
            float a = mark * edge * ends * (0.1 + 0.5 * warn + 0.4 * blow);
            gl_FragColor = vec4(uCol * a, a);
          }`,
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
      });
      const mesh = new Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      this.root.add(mesh);
      this.mats.push(mat);
    }
    // the streaks: thin flat quads facing down the lane, crossing it with the flare while it blows
    {
      const per = 70, base: number[] = [], right: number[] = [], up: number[] = [], seed: number[] = [], corner: number[] = [], ff: number[] = [], span: number[] = [], idx: number[] = [];
      let s = t.def.seed ^ 0xf1a, q = 0;
      const rnd = (): number => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; };
      fl.forEach((f, k) => {
        const count = (f.i1 - f.i0 + t.n) % t.n;
        for (let j = 0; j < per; j++) {
          const i = (f.i0 + Math.floor(rnd() * count)) % t.n, y = 0.3 + rnd() * rnd() * 3.5, fr = rb.at(i, 0), p = place(t, i, 0);
          rb.pointAt(P.set(p.x, y, p.z), i, 0);
          const sd = rnd(), len = 3 + rnd() * 5;
          for (const [cx, cy] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
            base.push(P.x, P.y, P.z); right.push(fr.rx, fr.ry, fr.rz); up.push(fr.ux, fr.uy, fr.uz);
            seed.push(sd, len); corner.push(cx, cy); ff.push(k); span.push(t.half[i]! + 14);
          }
          idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
          q += 4;
        }
      });
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(base, 3));
      g.setAttribute('aRight', new Float32BufferAttribute(right, 3));
      g.setAttribute('aUp', new Float32BufferAttribute(up, 3));
      g.setAttribute('aSeed', new Float32BufferAttribute(seed, 2));
      g.setAttribute('aCorner', new Float32BufferAttribute(corner, 2));
      g.setAttribute('aF', new Float32BufferAttribute(ff, 1));
      g.setAttribute('aSpan', new Float32BufferAttribute(span, 1));
      g.setIndex(idx);
      const mat = new ShaderMaterial({
        uniforms: { ...shared, uCol: { value: FLARE_HOT } },
        vertexShader: /* glsl */ `${pick}
          attribute vec3 aRight, aUp; attribute vec2 aSeed, aCorner; attribute float aF, aSpan; varying float vA;
          void main() {
            vec4 s = sel(aF);
            float dir = dot(uDir, s), blow = dot(uBlow, s);
            // across the lane and beyond it, the way it blows, about once a second each
            float u = fract(aSeed.x + uTime * (0.8 + 0.4 * aSeed.x));
            float lat = (u * 2.0 - 1.0) * aSpan * dir;
            vec3 p = position + aRight * (lat + aCorner.x * 0.5 * aSeed.y * dir) + aUp * aCorner.y * 0.09 * step(0.001, blow);
            vA = blow * 0.7 * (0.2 + 0.8 * (aCorner.x * dir * 0.5 + 0.5)) * sin(u * 3.14159);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uCol; varying float vA;
          void main() { gl_FragColor = vec4(uCol * vA, vA); }`,
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
      });
      const mesh = new Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      this.root.add(mesh);
      this.mats.push(mat);
    }
    // the arches: each flare a loop of light up out of the star below, over its stretch and back down
    {
      let lo = Infinity, cx = 0, cz = 0;
      for (let i = 0; i < t.n; i++) { lo = Math.min(lo, t.y[i]!); cx += t.x[i]!; cz += t.z[i]!; }
      cx /= t.n; cz /= t.n;
      const tubes = fl.map((f, k) => {
        const count = (f.i1 - f.i0 + t.n) % t.n, i = (f.i0 + Math.floor(count / 2)) % t.n, reach = t.half[i]! + 150;
        const pts: Vector3[] = [];
        for (let j = 0; j <= 12; j++) {
          const u = j / 12, lat = (u * 2 - 1) * reach * f.dir, p = place(t, i, lat);
          // a little along the lane as it goes over, so it reads as a loop, not a wall
          const along = Math.sin(u * Math.PI * 2) * 30, y = -90 + 200 * Math.sin(u * Math.PI);
          pts.push(new Vector3(p.x + t.tx[i]! * along, t.y[i]! + y, p.z + t.tz[i]! * along));
        }
        const g = new TubeGeometry(new CatmullRomCurve3(pts), 80, 4, 8, false);
        g.setAttribute('aF', new Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(k), 1));
        return g;
      });
      const mat = new ShaderMaterial({
        uniforms: { ...shared, uGold: { value: FLARE_GOLD }, uHot: { value: FLARE_HOT } },
        vertexShader: /* glsl */ `
          attribute float aF; varying float vF; varying vec2 vUv; varying vec3 vN, vV;
          void main() {
            vF = aF; vUv = uv;
            vec4 w = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `${pick}
          uniform vec3 uGold, uHot; varying float vF; varying vec2 vUv; varying vec3 vN, vV;
          void main() {
            vec4 s = sel(vF);
            float dir = dot(uDir, s), warn = dot(uWarn, s), blow = dot(uBlow, s);
            float face = abs(dot(normalize(vN), normalize(vV)));
            // light running up the loop, faster while it blows; the core white-hot, the edge gold
            float run = 0.55 + 0.45 * sin(vUv.x * 70.0 - uTime * (3.0 + 9.0 * blow));
            float ends = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
            float a = pow(face, 1.5) * ends * run * (0.14 + 0.3 * warn + 0.55 * blow);
            vec3 col = mix(uGold, uHot, pow(face, 3.0));
            gl_FragColor = vec4(col * a, a);
          }`,
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
      });
      const arches = new Mesh(mergeGeometries(tubes, false)!, mat);
      arches.frustumCulled = false;
      arches.renderOrder = 2;
      this.root.add(arches);
      this.mats.push(mat);
      // the star: far below the track, warm gold and white
      const star = new Sprite(new SpriteMaterial({ map: glow, color: new Color(1.0, 0.74, 0.4), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
      star.position.set(cx, lo - 700, cz); star.scale.setScalar(2200);
      const core = new Sprite(star.material.clone()); core.material.color.setRGB(1.1, 1.0, 0.85); core.position.copy(star.position); core.scale.setScalar(700);
      this.root.add(star, core);
    }
    this.update(0);
  }

  /** The flares as the race has them at `clock`. */
  update(clock: number): void {
    if (!this.mats.length) return;
    const fl = this.track.flares;
    const w = [0, 0, 0, 0], b = [0, 0, 0, 0];
    for (let k = 0; k < Math.min(4, fl.length); k++) {
      const s = flareAt(fl[k]!, clock), lv = flareLevel(s.now, s.k, clock);
      w[k] = lv.warn; b[k] = lv.blow;
    }
    this.warn.set(w[0]!, w[1]!, w[2]!, w[3]!);
    this.blow.set(b[0]!, b[1]!, b[2]!, b[3]!);
    for (const m of this.mats) m.uniforms.uTime!.value = clock;
  }
}

import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, Object3D, OctahedronGeometry, PlaneGeometry, Points, PointsMaterial, RingGeometry, ShaderMaterial, SphereGeometry, SRGBColorSpace, type Texture, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { duelShip } from '../content/duel';
import { ITEM, RACE } from '../content/race';
import type { Track } from '../sim/race/track';
import type { RaceWorld } from '../sim/race/world';
import { hex } from '../ui/palette';
import { materials } from './breakout';
import { GOLD, TEAL } from './racetrack';
import { Ribbon, Spot } from './ribbon';
import { cloudTexture } from './textures';

// ── what the items put on the lane ────────────────────────────────────────
// The crates are supply pods: a dark emitter on the lane throwing up a column of light, a holographic cube turning in
// it with a bright core; taken, it breaks into light and the emitter's rim charges back round until the cube builds
// itself again from the bottom up. Mines are spiked and dark with a red blink and a faint red ring for their reach
// (a threat), and a mine held ready rides behind its ship; seekers are small red-nosed darts; a bolt a short red-white
// streak; webs gold (caution: they slow, they don't hurt); smoke grey; a shield a teal bubble round the hull, Overdrive a
// white-hot sheath; a tow line a teal beam. Teal is information, gold caution, red a threat.

const col = (name: string, k = 1): Color => new Color(hex(name)).multiplyScalar(k);
const RED = col('alert', 2.2);
const RACE_SEATS = RACE.seats;
const MAX_CRATES = 32, MAX_MINES = 16, MAX_WEBS = 8, MAX_SMOKE = 24, MAX_SEEKERS = 8, MAX_RINGS = 6, MAX_BOLTS = 8, MAX_OVER = 4;
/** Overdrive's sheath: the drift's white-hot stage. */
const HOT = new Color(0.95, 1.0, 1.1);

/** A glow that adds light: drawn in one pass even two-sided, since adding is the same either way round. */
const additive = (color: Color, extra: Partial<MeshBasicMaterial> = {}): MeshBasicMaterial =>
  Object.assign(new MeshBasicMaterial({ color, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, forceSinglePass: true }), extra);

/** A web on the lane: rings and spokes, white on clear (tinted gold: it slows, it doesn't hurt). */
function webTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#ffffff'; g.lineWidth = 2.2;
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); g.stroke(); }
  for (const r of [14, 28, 42, 58]) {
    g.beginPath();
    for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI * 2, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r; if (k) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Bright at the bottom (v 0), gone at the top: the pods' column of light. */
function columnTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const g = c.getContext('2d')!, grad = g.createLinearGradient(0, 64, 0, 0);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.3, '#6a6a6a'); grad.addColorStop(1, '#000000');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 64);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** The twelve edges of a cube, as thin bars: the pod's frame. */
function frameGeometry(s: number, w: number): BufferGeometry {
  const h = s / 2, parts: BufferGeometry[] = [];
  for (const a of [-h, h]) for (const b of [-h, h]) {
    parts.push(new BoxGeometry(s + w, w, w).translate(0, a, b).toNonIndexed());
    parts.push(new BoxGeometry(w, s + w, w).translate(a, 0, b).toNonIndexed());
    parts.push(new BoxGeometry(w, w, s + w).translate(a, b, 0).toNonIndexed());
  }
  return mergeGeometries(parts)!;
}

/** A mine: a dark ball with twelve short spikes. */
function mineGeometry(): BufferGeometry {
  const core = new IcosahedronGeometry(0.62, 1);
  const parts: BufferGeometry[] = [core.toNonIndexed()];
  const ico = new IcosahedronGeometry(1, 0), p = ico.getAttribute('position') as BufferAttribute, seen = new Set<string>();
  const up = new Vector3(0, 1, 0), v = new Vector3();
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k).normalize();
    const key = `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const spike = new ConeGeometry(0.12, 0.5, 5).translate(0, 0.78, 0);
    spike.applyQuaternion(new Object3D().quaternion.setFromUnitVectors(up, v));
    parts.push(spike.toNonIndexed());
  }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }))!;
}

/** A seeker: a short dart, nose +X. */
function dartGeometry(): BufferGeometry {
  const body = new CylinderGeometry(0.16, 0.2, 1.3, 6).rotateZ(-Math.PI / 2);
  const nose = new ConeGeometry(0.16, 0.5, 6).rotateZ(-Math.PI / 2).translate(0.9, 0, 0);
  const fins = [0, 1, 2, 3].map((k) => new BoxGeometry(0.4, 0.5, 0.04).translate(-0.5, 0.25, 0).rotateX((k * Math.PI) / 2));
  return mergeGeometries([body, nose, ...fins].map((g) => { const n = g.toNonIndexed(); n.deleteAttribute('uv'); return n; }))!;
}

/** A shield: a bubble, clear in the middle and lit at its rim, faint bands running up it. */
function bubbleMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uColor: { value: TEAL.clone() }, uAlpha: { value: 1 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        vY = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uAlpha; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6);
        float bands = 0.5 + 0.5 * sin(vY * 14.0 - uTime * 5.0);
        float k = (rim * 0.7 + rim * bands * 0.2 + 0.015) * uAlpha;
        gl_FragColor = vec4(uColor * k, 1.0);
      }`,
    blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
  });
}

export class ItemMarks {
  readonly root = new Group();
  // the pods
  private readonly emitters: InstancedMesh;
  private readonly rims: InstancedMesh;
  private readonly columns: InstancedMesh;
  private readonly frames: InstancedMesh;
  private readonly faces: InstancedMesh;
  private readonly cores: InstancedMesh;
  private readonly sparks: Points;
  // the rest
  private readonly mines: InstancedMesh;
  private readonly mineRings: InstancedMesh;
  private readonly mineLights: Points;
  private readonly guardLights: Points;
  private readonly webs: InstancedMesh;
  private readonly smoke: Points;
  private readonly darts: InstancedMesh;
  private readonly seekers: Points;
  private readonly bolts: InstancedMesh;
  private readonly boltLights: Points;
  private readonly sheaths: Array<{ mesh: Mesh; mat: ShaderMaterial }> = [];
  private readonly bubbles: Array<{ mesh: Mesh; mat: ShaderMaterial }> = [];
  private readonly beams: Array<{ mesh: Mesh; mat: MeshBasicMaterial }> = [];
  private readonly o = new Object3D();
  private readonly rimColor = new Color();
  private t = 0;
  /** The lane's frame under each thing (render/ribbon.ts), and the sample each loose item was last found near. */
  private readonly sp = new Spot();
  private readonly sq = new Spot();
  private readonly hints = new WeakMap<object, number>();
  private readonly v = new Vector3();
  private readonly w = new Vector3();

  constructor(glow: Texture, private readonly track: Track, private readonly rb: Ribbon = new Ribbon(track)) {
    const add = <T extends Object3D>(x: T): T => { x.frustumCulled = false; this.root.add(x); return x; };
    const n = MAX_CRATES;
    this.emitters = add(new InstancedMesh(new CylinderGeometry(1.0, 1.25, 0.32, 8), materials().dark!, n));
    this.rims = add(new InstancedMesh(new TorusGeometry(1.08, 0.07, 4, 24).rotateX(Math.PI / 2), additive(new Color(1, 1, 1)), n));
    for (let k = 0; k < n; k++) this.rims.setColorAt(k, TEAL);
    const colGeo = new CylinderGeometry(0.85, 1.0, 3.2, 12, 1, true).translate(0, 1.6, 0);
    this.columns = add(new InstancedMesh(colGeo, additive(TEAL.clone().multiplyScalar(0.28), { map: columnTexture(), side: DoubleSide }), n));
    this.frames = add(new InstancedMesh(frameGeometry(1.7, 0.09), additive(TEAL.clone().multiplyScalar(1.1)), n));
    this.faces = add(new InstancedMesh(new BoxGeometry(1.7, 1.7, 1.7), additive(TEAL.clone().multiplyScalar(0.09), { side: DoubleSide }), n));
    this.cores = add(new InstancedMesh(new OctahedronGeometry(0.42), additive(new Color(1.8, 3, 3)), n));
    const pts = (count: number, color: Color, size: number): Points => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage));
      g.setDrawRange(0, 0);
      return add(new Points(g, new PointsMaterial({ map: glow, color, size, sizeAttenuation: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })));
    };
    // a few motes rising in each column
    this.sparks = pts(n * 3, TEAL.clone().multiplyScalar(1.3), 0.45);
    this.mines = add(new InstancedMesh(mineGeometry(), new MeshStandardMaterial({ color: col('void', 2.4), roughness: 0.4, metalness: 0.7, flatShading: true }), MAX_MINES));
    this.mineRings = add(new InstancedMesh(new RingGeometry(ITEM.mine.r + 0.6, ITEM.mine.r + 0.85, 40).rotateX(-Math.PI / 2), additive(RED.clone().multiplyScalar(0.35), { side: DoubleSide }), MAX_MINES));
    this.mineLights = pts(MAX_MINES, RED.clone(), 1.6);
    // a held mine rides close in front of the camera: a pinpoint, not a mine's blink on the lane
    this.guardLights = pts(RACE_SEATS, RED.clone().multiplyScalar(0.8), 0.35);
    const webGeo = new PlaneGeometry(ITEM.web.r * 2.2, ITEM.web.r * 2.2);
    webGeo.rotateX(-Math.PI / 2);
    this.webs = add(new InstancedMesh(webGeo, additive(GOLD.clone().multiplyScalar(0.55), { map: webTexture(), side: DoubleSide }), MAX_WEBS));
    this.smoke = pts(MAX_SMOKE, col('ink-3', 0.5), ITEM.smoke.r * 2.6);
    const sm = this.smoke.material as PointsMaterial;
    sm.map = cloudTexture();
    sm.blending = NormalBlending; // smoke hides, it doesn't glow
    sm.opacity = 0.5;
    this.darts = add(new InstancedMesh(dartGeometry(), new MeshStandardMaterial({ color: col('void', 3), roughness: 0.35, metalness: 0.7, flatShading: true }), MAX_SEEKERS));
    this.seekers = pts(MAX_SEEKERS, RED.clone().multiplyScalar(1.3), 2.2);
    // a bolt: a short streak along its flight, white at the core and red round it
    this.bolts = add(new InstancedMesh(new CylinderGeometry(0.16, 0.16, 2.4, 6, 1).rotateZ(Math.PI / 2), additive(new Color(2.6, 1.5, 1.3)), MAX_BOLTS));
    this.boltLights = pts(MAX_BOLTS, RED.clone().multiplyScalar(1.2), 2.6);
    const sphere = new SphereGeometry(1, 28, 18);
    for (let k = 0; k < MAX_RINGS; k++) {
      const mat = bubbleMaterial(), mesh = add(new Mesh(sphere, mat));
      mesh.visible = false;
      this.bubbles.push({ mesh, mat });
      const bm = additive(TEAL.clone().multiplyScalar(1.4)), beam = add(new Mesh(new CylinderGeometry(0.09, 0.09, 1, 6, 1, true).rotateZ(Math.PI / 2), bm));
      beam.visible = false;
      this.beams.push({ mesh: beam, mat: bm });
    }
    for (let k = 0; k < MAX_OVER; k++) {
      const mat = bubbleMaterial(), mesh = add(new Mesh(sphere, mat));
      mat.uniforms.uColor!.value.copy(HOT);
      mesh.visible = false;
      this.sheaths.push({ mesh, mat });
    }
  }

  private setPoints(p: Points, list: ReadonlyArray<{ x: number; y: number; z: number }>): void {
    const a = p.geometry.getAttribute('position') as BufferAttribute, n = Math.min(list.length, a.count);
    for (let k = 0; k < n; k++) a.setXYZ(k, list[k]!.x, list[k]!.y, list[k]!.z);
    a.needsUpdate = true;
    p.geometry.setDrawRange(0, n);
  }

  /** The frame under a loose item (a mine, a web), searched from where it was found last. */
  private under(thing: { x: number; z: number }, sp: Spot): Spot {
    if (this.rb.flat) { sp.flat = true; return sp; }
    this.rb.spot(thing.x, thing.z, this.hints.get(thing) ?? -1, sp);
    this.hints.set(thing, sp.i);
    return sp;
  }

  /** `pos(i)`: where seat i's ship is drawn this frame. */
  update(st: RaceWorld['state'], pos: (i: number) => { x: number; z: number } | null, dt: number): void {
    this.t += dt;
    const it = st.items, o = this.o, t = this.track, T = this.t, rb = this.rb, sp = this.sp;
    /** The frame under seat i's ship as drawn. */
    const at = (i: number, p: { x: number; z: number }, out: Spot): Spot => rb.spot(p.x, p.z, st.racers[i]?.i ?? -1, out);
    // the pods: the cube turns and bobs in its column; taken, it is gone, the rim charges round, then it builds again
    const sparks: Array<{ x: number; y: number; z: number }> = [];
    // a time trial has no pods
    const nC = st.trial ? 0 : Math.min(MAX_CRATES, t.crates.length);
    for (let k = 0; k < nC; k++) {
      const c = t.crates[k]!, back = it.crates[k]!;
      // 0 while gone, building up over the last 0.45 s, 1 when there
      const there = back > 0 ? Math.max(0, 1 - back / 0.45) : 1;
      const charge = back > 0 ? 1 - back / ITEM.crate.back : 1;
      rb.spot(c.x, c.z, c.i, sp);
      o.rotation.set(0, 0, 0); o.scale.setScalar(1);
      o.position.set(c.x, -0.62, c.z); sp.stand(o).updateMatrix();
      this.emitters.setMatrixAt(k, o.matrix);
      o.rotation.set(0, 0, 0); o.position.set(c.x, -0.4, c.z); sp.stand(o).updateMatrix();
      this.rims.setMatrixAt(k, o.matrix);
      this.rimColor.copy(TEAL).multiplyScalar(back > 0 ? 0.25 + 0.9 * charge * (0.7 + 0.3 * Math.sin(T * 12)) : 0.9 + 0.2 * Math.sin(T * 2 + k));
      this.rims.setColorAt(k, this.rimColor);
      o.rotation.set(0, 0, 0); o.position.set(c.x, -0.55, c.z); o.scale.set(1, there > 0 ? 0.6 + 0.4 * there : 0.25, 1); sp.stand(o).updateMatrix();
      this.columns.setMatrixAt(k, o.matrix);
      // the cube: grows from the bottom as it builds, and flickers while it does
      const bob = 0.25 * Math.sin(T * 2 + k);
      const flick = there < 1 ? (Math.sin(T * 60 + k) > 0 ? 1 : 0.55) : 1;
      o.position.set(c.x, 0.9 + bob - (1 - there) * 0.8, c.z);
      o.rotation.set(0.5, T * 1.3 + k, 0.35);
      o.scale.set(Math.max(0.001, there * flick), Math.max(0.001, there), Math.max(0.001, there * flick));
      sp.stand(o).updateMatrix();
      this.frames.setMatrixAt(k, o.matrix);
      this.faces.setMatrixAt(k, o.matrix);
      o.position.set(c.x, 0.9 + bob - (1 - there) * 0.8, c.z);
      o.rotation.set(0, -T * 2.4 - k, 0);
      o.scale.setScalar(Math.max(0.001, there * (0.85 + 0.25 * Math.sin(T * 5 + k))));
      sp.stand(o).updateMatrix();
      this.cores.setMatrixAt(k, o.matrix);
      if (there > 0) for (let j = 0; j < 3; j++) {
        const f = ((T * 0.5 + j / 3 + k * 0.17) % 1), a = j * 2.1 + k;
        sparks.push(sp.lift(c.x + Math.cos(a) * 0.6, -0.4 + f * 2.8, c.z + Math.sin(a) * 0.6, { x: 0, y: 0, z: 0 }));
      }
    }
    for (const m of [this.emitters, this.rims, this.columns, this.frames, this.faces, this.cores]) { m.count = nC; m.instanceMatrix.needsUpdate = true; }
    if (this.rims.instanceColor) this.rims.instanceColor.needsUpdate = true;
    this.setPoints(this.sparks, sparks);
    // mines: a slow turn, a red blink quicker the fresher, and a faint ring for their reach
    const lights: Array<{ x: number; y: number; z: number }> = [];
    const mines = it.mines.slice(-MAX_MINES);
    mines.forEach((mn, k) => {
      this.under(mn, sp);
      o.position.set(mn.x, 0, mn.z); o.rotation.set(0.3, T * 0.8 + k, 0.2); o.scale.setScalar(1); sp.stand(o).updateMatrix();
      this.mines.setMatrixAt(k, o.matrix);
      o.position.set(mn.x, -0.6, mn.z); o.rotation.set(0, 0, 0); o.scale.setScalar(1 + 0.06 * Math.sin(T * 4 + k)); sp.stand(o).updateMatrix();
      this.mineRings.setMatrixAt(k, o.matrix);
      if (Math.sin(T * 6 + k * 1.3) > -0.2) lights.push(sp.lift(mn.x, 0.95, mn.z, { x: 0, y: 0, z: 0 }));
    });
    // a mine held ready rides a little behind its ship, bobbing: it guards against a seeker
    let nm = mines.length;
    const guards: Array<{ x: number; y: number; z: number }> = [];
    st.racers.forEach((r, i) => {
      if (!r || r.item !== 'mine' || r.roll > 0 || r.finish >= 0 || nm >= MAX_MINES) return;
      const p = pos(i);
      if (!p) return;
      const hx = Math.cos(r.s.heading), hz = -Math.sin(r.s.heading), back = duelShip(r.ship).r + 3;
      // small and low, so from the chase camera it trails under your ship rather than hiding it
      const gx = p.x - hx * back, gy = 0.05 + 0.12 * Math.sin(T * 4 + i), gz = p.z - hz * back;
      at(i, { x: gx, z: gz }, sp);
      o.position.set(gx, gy, gz); o.rotation.set(0.3, T * 1.6 + i, 0.2); o.scale.setScalar(0.5); sp.stand(o).updateMatrix();
      this.mines.setMatrixAt(nm++, o.matrix);
      if (Math.sin(T * 6 + i) > -0.2) guards.push(sp.lift(gx, gy + 0.4, gz, { x: 0, y: 0, z: 0 }));
    });
    this.setPoints(this.guardLights, guards);
    this.mines.count = nm;
    this.mineRings.count = mines.length;
    this.mines.instanceMatrix.needsUpdate = this.mineRings.instanceMatrix.needsUpdate = true;
    this.setPoints(this.mineLights, lights);
    const webs = it.webs.slice(-MAX_WEBS);
    webs.forEach((w, k) => {
      const grow = Math.min(1, w.t / 0.25);
      this.under(w, sp);
      o.position.set(w.x, -0.4, w.z); o.rotation.set(0, w.t * 0.2 + k, 0); o.scale.setScalar(0.3 + 0.7 * grow); sp.stand(o).updateMatrix();
      this.webs.setMatrixAt(k, o.matrix);
    });
    this.webs.count = webs.length;
    this.webs.instanceMatrix.needsUpdate = true;
    const puffs: Array<{ x: number; y: number; z: number }> = [];
    for (const s of it.smokes) {
      if (s.t < 0) continue;
      this.under(s, sp);
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1 + s.x, r = 1.6 + s.t * 0.3;
        puffs.push(sp.lift(s.x + Math.cos(a) * r, 0.6 + k * 0.4, s.z + Math.sin(a) * r, { x: 0, y: 0, z: 0 }));
      }
    }
    this.setPoints(this.smoke, puffs.slice(0, MAX_SMOKE));
    // seekers: a dart down the lane, its nose the lane's way and a little toward its mark, a red light at its tail
    const step = t.len / t.n, darts = it.seekers.slice(0, MAX_SEEKERS);
    const tails: Array<{ x: number; y: number; z: number }> = [];
    darts.forEach((s, k) => {
      const i = ((Math.round(s.along / step) % t.n) + t.n) % t.n;
      rb.spot(s.x, s.z, i, sp);
      o.position.set(s.x, 0.6, s.z); o.rotation.set(T * 9, Math.atan2(-t.tz[i]!, t.tx[i]!), 0, 'YXZ'); o.scale.setScalar(1.1); sp.stand(o).updateMatrix();
      this.darts.setMatrixAt(k, o.matrix);
      tails.push(sp.lift(s.x, 0.6, s.z, { x: 0, y: 0, z: 0 }));
    });
    this.darts.count = darts.length;
    this.darts.instanceMatrix.needsUpdate = true;
    this.setPoints(this.seekers, tails);
    const bolts = it.bolts.slice(0, MAX_BOLTS), bl: Array<{ x: number; y: number; z: number }> = [];
    bolts.forEach((b, k) => {
      this.under(b, sp);
      o.position.set(b.x, 0.55, b.z); o.rotation.set(0, Math.atan2(-b.vz, b.vx), 0); o.scale.setScalar(1); sp.stand(o).updateMatrix();
      this.bolts.setMatrixAt(k, o.matrix);
      bl.push(sp.lift(b.x, 0.55, b.z, { x: 0, y: 0, z: 0 }));
    });
    this.bolts.count = bolts.length;
    this.bolts.instanceMatrix.needsUpdate = true;
    this.setPoints(this.boltLights, bl);
    // shields, Overdrive and tow lines, on the ships as drawn
    let ns = 0, nl = 0, no = 0;
    st.racers.forEach((r, i) => {
      if (!r) return;
      const p = pos(i);
      if (!p) return;
      const on = r.shield > 0 || r.over > 0 || r.tether > 0;
      if (on) at(i, p, sp);
      if (r.shield > 0 && ns < MAX_RINGS) {
        const b = this.bubbles[ns++]!;
        const fade = Math.min(1, r.shield / 0.6), flick = r.shield < 1.5 ? 0.55 + 0.45 * Math.sin(T * 30) : 1;
        b.mesh.visible = true;
        b.mesh.position.set(p.x, 0.1, p.z);
        b.mesh.quaternion.identity();
        sp.stand(b.mesh);
        b.mesh.scale.set(1, 0.62, 1).multiplyScalar(duelShip(r.ship).r * (1.55 + 0.04 * Math.sin(T * 5)));
        b.mat.uniforms.uAlpha!.value = fade * flick;
        b.mat.uniforms.uTime!.value = T;
      }
      if (r.over > 0 && no < MAX_OVER) {
        // a sheath stretched along the hull, flaring as it starts and flickering out at the end
        const b = this.sheaths[no++]!, rad = duelShip(r.ship).r;
        const fade = Math.min(1, r.over / 0.5) * (r.over < 1 ? 0.6 + 0.4 * Math.sin(T * 30) : 1);
        b.mesh.visible = true;
        b.mesh.position.set(p.x, 0.1, p.z);
        b.mesh.rotation.set(0, r.s.heading, 0);
        sp.stand(b.mesh);
        b.mesh.scale.set(rad * 2.1, rad * 0.75, rad * 1.35);
        b.mat.uniforms.uAlpha!.value = fade * 0.85;
        b.mat.uniforms.uTime!.value = T * 2.5;
      }
      if (r.tether > 0 && nl < MAX_RINGS) {
        const q = pos(r.tetherTo);
        if (q) {
          const bm = this.beams[nl++]!;
          // from ship to ship as drawn, lifted at each end
          const a = sp.point(this.v.set(p.x, 0.3, p.z)), b = at(r.tetherTo, q, this.sq).point(this.w.set(q.x, 0.3, q.z));
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz);
          bm.mesh.visible = true;
          bm.mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
          bm.mesh.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)), 'YZX');
          bm.mesh.scale.set(Math.max(0.01, len), 1 + 0.4 * Math.sin(T * 24), 1 + 0.4 * Math.sin(T * 24));
          bm.mat.color.copy(TEAL).multiplyScalar(1.1 + 0.5 * Math.sin(T * 18));
        }
      }
    });
    for (let k = ns; k < MAX_RINGS; k++) this.bubbles[k]!.mesh.visible = false;
    for (let k = nl; k < MAX_RINGS; k++) this.beams[k]!.mesh.visible = false;
    for (let k = no; k < MAX_OVER; k++) this.sheaths[k]!.mesh.visible = false;
  }
}

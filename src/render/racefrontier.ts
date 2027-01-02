import {
  AdditiveBlending, BufferAttribute, DoubleSide, BufferGeometry, CanvasTexture, Color, CylinderGeometry, InstancedMesh, type Material, Mesh, MeshBasicMaterial, Object3D, Points, PointsMaterial, RepeatWrapping, SRGBColorSpace, type Texture, Vector3,
} from 'three';
import { BLAST } from '../content/race';
import { blastIn, place, type Track } from '../sim/race/track';
import { GOLD } from './racetrack';
import { Ribbon } from './ribbon';

// ── the Frontier's hazards: ice and blast charges ─────────────────────────
// (docs/RACE.md "Ice", "Blast charges".) Ice is a frost over the whole lane where a patch lies, with glints that catch
// the light, and on a track with ice the ring's own ice drifting round it. A blast charge is a squat canister on the
// lane with a lamp and a gold ring on the lane as far out as it reaches; the lamp blinks faster and the ring brightens
// for BLAST.warn seconds before it goes (caution is gold). The blast itself is the race view's (render/race.ts hear).

const P = new Vector3(), O = new Object3D();

/** Frost: a pale sheen with bright crystal cracks over it, tiling along the lane (every `FROST` units). */
const FROST = 16;
function frostTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  let seed = 0x1ce;
  const rnd = (): number => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  // the sheen, thicker in patches, then the cracks: strokes that branch off at sixty degrees, drawn on every edge
  // of the tile as well so it wraps without a seam
  g.fillStyle = 'rgba(214,234,255,0.07)'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 40; k++) {
    const x = rnd() * 256, y = rnd() * 256, r = 18 + rnd() * 40;
    for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]] as const) {
      const grd = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      grd.addColorStop(0, 'rgba(236,246,255,0.12)'); grd.addColorStop(1, 'rgba(236,246,255,0)');
      g.fillStyle = grd; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  g.strokeStyle = 'rgba(248,252,255,0.42)'; g.lineCap = 'round';
  for (let k = 0; k < 26; k++) {
    let x = rnd() * 256, y = rnd() * 256, a = rnd() * Math.PI * 2;
    g.lineWidth = 0.8 + rnd() * 0.9;
    for (let s = 0; s < 5; s++) {
      const l = 10 + rnd() * 22, nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
      const b = a + (rnd() < 0.5 ? 1 : -1) * Math.PI / 3, mx = (x + nx) / 2, my = (y + ny) / 2;
      for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]] as const) {
        g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(nx + dx, ny + dy); g.stroke();
        g.beginPath(); g.moveTo(mx + dx, my + dy); g.lineTo(mx + dx + Math.cos(b) * l * 0.45, my + dy + Math.sin(b) * l * 0.45); g.stroke();
      }
      x = nx; y = ny; a += (rnd() - 0.5) * 0.9;
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export class IceMarks {
  readonly root = new Object3D();
  private readonly glints: Points | null = null;
  private readonly beat: Float32Array = new Float32Array(0);
  private time = 0;

  constructor(track: Track, glow: Texture, rb: Ribbon = new Ribbon(track)) {
    const t = track, n = t.n, step = t.len / n;
    let any = false;
    for (let i = 0; i < n && !any; i++) if (t.icy[i]) any = true;
    if (!any) return;
    // the frost: a strip over the lane on every run of icy samples, just inside the edge lines so they still read
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!t.icy[i] || t.icy[(i + n - 1) % n]) continue;
      let j = i;
      const base = pos.length / 3;
      for (let k = 0; ; k++) {
        const h = t.half[j]! - 0.35;
        for (const s of [-1, 1]) {
          const p = place(t, j, s * h);
          rb.pointAt(P.set(p.x, 0.05, p.z), j, s * h).toArray(pos, pos.length);
          uv.push(((s + 1) * h) / FROST, (k * step) / FROST);
        }
        if (k > 0) { const a = base + (k - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        if (!t.icy[(j + 1) % n] || k > n) break;
        j = (j + 1) % n;
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    const frost = new Mesh(g, new MeshBasicMaterial({ map: frostTexture(), color: new Color(0.62, 0.74, 0.86), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, side: DoubleSide }));
    frost.frustumCulled = false;
    this.root.add(frost);
    // glints on the ice, and the ring's ice drifting round the whole track, below and either side of the lane
    let seed = 0x91a;
    const rnd = (): number => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
    const gp: number[] = [];
    for (let i = 0; i < n; i += 2) {
      if (!t.icy[i]) continue;
      for (let k = 0; k < 3; k++) {
        const lat = (rnd() * 2 - 1) * t.half[i]!, p = place(t, i, lat);
        rb.pointAt(P.set(p.x, 0.15, p.z), i, lat).toArray(gp, gp.length);
      }
    }
    const glintsAt = gp.length / 3;
    for (let k = 0; k < 1400; k++) {
      const i = Math.floor(rnd() * n), side = rnd() < 0.5 ? -1 : 1, lat = side * (t.half[i]! + 24 + rnd() * 150), p = place(t, i, lat);
      gp.push(p.x + (rnd() - 0.5) * 6, t.y[i]! - 8 - rnd() * 26, p.z + (rnd() - 0.5) * 6);
    }
    const gg = new BufferGeometry();
    gg.setAttribute('position', new BufferAttribute(new Float32Array(gp), 3));
    gg.setAttribute('color', new BufferAttribute(new Float32Array(gp.length), 3));
    this.glints = new Points(gg, new PointsMaterial({ map: glow, size: 0.6, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.glints.frustumCulled = false;
    this.root.add(this.glints);
    this.beat = new Float32Array(gp.length / 3);
    for (let k = 0; k < this.beat.length; k++) this.beat[k] = k < glintsAt ? rnd() * 20 : -1 - rnd();
    this.update(0);
  }

  update(dt: number): void {
    if (!this.glints) return;
    this.time += dt;
    const col = this.glints.geometry.getAttribute('color') as BufferAttribute, a = col.array as Float32Array;
    for (let k = 0; k < this.beat.length; k++) {
      const b = this.beat[k]!;
      // a glint flashes now and then; the ring's ice is a steady faint pale
      const v = b >= 0 ? 0.25 + 2.2 * Math.max(0, Math.sin(this.time * 1.7 + b)) ** 24 : 0.35 + 0.25 * (-1 - b);
      a[k * 3] = 0.78 * v; a[k * 3 + 1] = 0.9 * v; a[k * 3 + 2] = 1.05 * v;
    }
    col.needsUpdate = true;
  }
}

export class BlastMarks {
  readonly root = new Object3D();
  private readonly lamps: Points | null = null;
  private readonly rings: Mesh | null = null;
  /** Each charge's marks on the lane: its first vertex, and for every vertex whether it is the ring (1) or the fill
   *  inside it (0). */
  private readonly first: number[] = [];
  private readonly ringy: Uint8Array = new Uint8Array(0);
  private readonly gold = GOLD.clone();

  constructor(private readonly track: Track, glow: Texture, body: Material, rb: Ribbon = new Ribbon(track)) {
    const t = track, step = t.len / t.n;
    if (!t.blasts.length) return;
    const cans = new InstancedMesh(new CylinderGeometry(1.1, 1.4, 1.5, 12), body, t.blasts.length);
    const bands = new InstancedMesh(new CylinderGeometry(1.32, 1.32, 0.22, 12, 1, true), new MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(0.7), toneMapped: false }), t.blasts.length);
    cans.frustumCulled = bands.frustumCulled = false;
    cans.castShadow = true;
    const lp: number[] = [], rp: number[] = [], idx: number[] = [], ringy: number[] = [];
    const seg = 48, band = 0.6;
    const on = (b: (typeof t.blasts)[number], along: number, lat: number, y: number): void => {
      const j = (b.i + Math.round(along / step) + t.n) % t.n, q = place(t, j, lat);
      rb.pointAt(P.set(q.x, y, q.z), j, lat).toArray(rp, rp.length);
    };
    t.blasts.forEach((b, k) => {
      const p = place(t, b.i, b.lat);
      O.position.set(p.x, 0.75, p.z); O.quaternion.identity(); O.scale.setScalar(1);
      rb.standAt(O, b.i, b.lat).updateMatrix();
      cans.setMatrixAt(k, O.matrix);
      O.position.set(p.x, 1.05, p.z); O.quaternion.identity();
      rb.standAt(O, b.i, b.lat).updateMatrix();
      bands.setMatrixAt(k, O.matrix);
      rb.pointAt(P.set(p.x, 1.9, p.z), b.i, b.lat).toArray(lp, lp.length);
      // the fill: a fan out to the ring's inside; then the ring, a band out to the charge's reach
      const v0 = rp.length / 3;
      this.first.push(v0);
      on(b, 0, b.lat, 0.07); ringy.push(0);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2, r = BLAST.r - band;
        on(b, Math.cos(a) * r, b.lat + Math.sin(a) * r, 0.07); ringy.push(0);
        if (s > 0) idx.push(v0, v0 + s, v0 + s + 1);
      }
      const v1 = rp.length / 3;
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        for (const r of [BLAST.r - band, BLAST.r]) { on(b, Math.cos(a) * r, b.lat + Math.sin(a) * r, 0.08); ringy.push(1); }
        // dashed, like hazard paint: every other piece
        if (s > 0 && s % 2) { const v = v1 + (s - 1) * 2; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
      }
    });
    this.first.push(rp.length / 3);
    this.ringy = new Uint8Array(ringy);
    this.root.add(cans, bands);
    const rg = new BufferGeometry();
    rg.setAttribute('position', new BufferAttribute(new Float32Array(rp), 3));
    rg.setAttribute('color', new BufferAttribute(new Float32Array(rp.length), 3));
    rg.setIndex(idx);
    this.rings = new Mesh(rg, new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide }));
    this.rings.frustumCulled = false;
    this.root.add(this.rings);
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(new Float32Array(lp), 3));
    lg.setAttribute('color', new BufferAttribute(new Float32Array(lp.length), 3));
    this.lamps = new Points(lg, new PointsMaterial({ map: glow, size: 3.2, sizeAttenuation: true, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.lamps.frustumCulled = false;
    this.root.add(this.lamps);
    this.update(0);
  }

  update(clock: number): void {
    if (!this.lamps || !this.rings) return;
    const lc = this.lamps.geometry.getAttribute('color') as BufferAttribute, la = lc.array as Float32Array;
    const rc = this.rings.geometry.getAttribute('color') as BufferAttribute, ra = rc.array as Float32Array;
    const g = this.gold;
    this.track.blasts.forEach((b, k) => {
      const left = blastIn(b, clock), warn = left < BLAST.warn, near = warn ? 1 - left / BLAST.warn : 0;
      // armed: the lamp blinks faster the nearer it is, the ring and the ground inside it brighten; otherwise the lamp
      // breathes slowly over a dim ring
      const rate = warn ? 3 + 9 * near : 0.6;
      const lamp = warn ? (Math.sin(clock * rate * Math.PI * 2) > -0.2 ? 1.8 : 0.25) : 0.45 + 0.25 * Math.sin(clock * rate * Math.PI * 2);
      const ring = warn ? 0.55 + 0.7 * near : 0.3, fill = warn ? 0.04 + 0.16 * near : 0.02;
      la[k * 3] = g.r * lamp; la[k * 3 + 1] = g.g * lamp; la[k * 3 + 2] = g.b * lamp;
      for (let v = this.first[k]!; v < this.first[k + 1]!; v++) {
        const w = this.ringy[v] ? ring : fill;
        ra[v * 3] = g.r * w; ra[v * 3 + 1] = g.g * w; ra[v * 3 + 2] = g.b * w;
      }
    });
    lc.needsUpdate = rc.needsUpdate = true;
  }
}

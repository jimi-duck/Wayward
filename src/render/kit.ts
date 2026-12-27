import {
  Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, ExtrudeGeometry, Group, LatheGeometry, Matrix4, Mesh,
  MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, RepeatWrapping, SRGBColorSpace, Shape, TorusGeometry, Vector2,
  Vector3, Vector4, type Material, type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scratchAnisotropy, scratchTexture, WEAR_NOISE } from './wear';

// ── the industrial kit ────────────────────────────────────────────────────
// Every hull in the game, ours and theirs, is built from this kit: boxes,
// drums, wedges and greebles merged into one mesh per material, so a ship
// with hundreds of parts is still three or four draws.
//
// The look is weathered metal. One plating texture is painted at startup
// (panels, seams, rivets, grime streaks, rust, scratches, the odd hazard
// stripe) with a matching height map, and both are projected triplanar in
// the model's own space: no UVs to unwrap, and the same density of detail on
// a tiny vent as on a hull plate. The height map perturbs the normal, so
// seams and rivets catch the light.

const SIZE = 1024;
let plating: { map: Texture; bump: Texture; paint: Texture } | null = null;
let platingAniso = 4;

/**
 * Anisotropic filtering on the hull plating and its wear: 4, and 2 on Low (8 until pass 41). The hull shader reads its textures twelve
 * times a pixel (three ways, four maps); Chrome on an M1 timed it as its dearest draw (docs/PERF.md pass 26), and Low
 * draws a small picture where the sharper grazing texture hardly shows.
 */
export function kitAnisotropy(n: number): void {
  platingAniso = n;
  scratchAnisotropy(n);
  if (!plating) return;
  for (const t of [plating.map, plating.bump, plating.paint]) if (t.anisotropy !== n) { t.anisotropy = n; t.needsUpdate = true; }
}

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** The plating, painted once: albedo and height. */
function platingTextures(): { map: Texture; bump: Texture; paint: Texture } {
  if (plating) return plating;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    return [c, c.getContext('2d', { willReadFrequently: true })!] as const;
  };
  const [ca, a] = make(); // albedo
  const [cb, b] = make(); // height: mid grey is the plate surface
  const r = rand(4711);

  a.fillStyle = '#86807a';
  a.fillRect(0, 0, SIZE, SIZE);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, SIZE, SIZE);

  // panels: split the square again and again, unevenly, like real plating
  const panels: Array<[number, number, number, number]> = [];
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    if (depth > 5 || (w < 90 && h < 90) || (depth > 2 && r() < 0.18)) { panels.push([x, y, w, h]); return; }
    if (w > h) { const k = w * (0.3 + r() * 0.4); split(x, y, k, h, depth + 1); split(x + k, y, w - k, h, depth + 1); }
    else { const k = h * (0.3 + r() * 0.4); split(x, y, w, k, depth + 1); split(x, y + k, w, h - k, depth + 1); }
  };
  split(0, 0, SIZE, SIZE, 0);

  for (const [x, y, w, h] of panels) {
    const v = 112 + r() * 46, warm = r() * 10;
    a.fillStyle = `rgb(${v + warm},${v + warm * 0.5},${v - 4})`;
    a.fillRect(x + 2, y + 2, w - 4, h - 4);
    const lift = 128 + (r() - 0.5) * 30;
    b.fillStyle = `rgb(${lift},${lift},${lift})`;
    b.fillRect(x + 3, y + 3, w - 6, h - 6);
    // seams: a dark groove with a light lip
    a.strokeStyle = 'rgba(28,24,22,.9)'; a.lineWidth = 3; a.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    a.strokeStyle = 'rgba(210,200,185,.18)'; a.lineWidth = 1; a.strokeRect(x + 4, y + 4, w - 8, h - 8);
    b.strokeStyle = '#141414'; b.lineWidth = 5; b.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    // rivets along some edges
    if (r() < 0.55) {
      const step = 16 + r() * 10;
      for (let px = x + 10; px < x + w - 8; px += step) {
        for (const py of [y + 8, y + h - 8]) {
          a.fillStyle = 'rgba(40,36,32,.8)'; a.beginPath(); a.arc(px, py, 2.4, 0, Math.PI * 2); a.fill();
          a.fillStyle = 'rgba(220,210,190,.35)'; a.beginPath(); a.arc(px - 0.6, py - 0.6, 1.1, 0, Math.PI * 2); a.fill();
          b.fillStyle = '#e0e0e0'; b.beginPath(); b.arc(px, py, 2.6, 0, Math.PI * 2); b.fill();
        }
      }
    }
    // inset hatches and vents
    if (r() < 0.25 && w > 60 && h > 60) {
      const iw = w * (0.3 + r() * 0.3), ih = h * (0.25 + r() * 0.3), ix = x + (w - iw) * r(), iy = y + (h - ih) * r();
      a.fillStyle = 'rgba(30,28,26,.55)'; a.fillRect(ix, iy, iw, ih);
      b.fillStyle = '#4a4a4a'; b.fillRect(ix, iy, iw, ih);
      if (r() < 0.6) {
        for (let k = iy + 5; k < iy + ih - 4; k += 7) {
          a.fillStyle = 'rgba(10,9,8,.8)'; a.fillRect(ix + 4, k, iw - 8, 3);
          b.fillStyle = '#202020'; b.fillRect(ix + 4, k, iw - 8, 3);
        }
      }
    }
    // the odd hazard stripe or faded red marking
    if (r() < 0.05 && w > 80) {
      a.save(); a.beginPath(); a.rect(x + 6, y + h - 26, w - 12, 18); a.clip();
      for (let k = -30; k < w + 30; k += 20) {
        a.fillStyle = 'rgba(190,150,40,.75)';
        a.beginPath(); a.moveTo(x + k, y + h - 8); a.lineTo(x + k + 10, y + h - 8); a.lineTo(x + k + 28, y + h - 26); a.lineTo(x + k + 18, y + h - 26); a.fill();
      }
      a.restore();
    } else if (r() < 0.06) {
      a.fillStyle = 'rgba(120,30,26,.7)'; a.fillRect(x + 8, y + 8, Math.min(w - 16, 40 + r() * 80), 10 + r() * 14);
    }
  }

  // the paint: the same panels in a light coat (the material's tint makes it
  // hazard amber), chipped through to dark metal along the edges and in
  // scuffed patches, as on the boards. The seams match the height map.
  const [cp, p] = make();
  p.fillStyle = '#d9d4cb';
  p.fillRect(0, 0, SIZE, SIZE);
  const pr = rand(9031);
  for (const [x, y, w, h] of panels) {
    const v = 205 + pr() * 40;
    p.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
    p.fillRect(x + 2, y + 2, w - 4, h - 4);
    p.strokeStyle = 'rgba(24,20,18,.6)'; p.lineWidth = 2; p.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    // edge wear: the paint gone along a panel edge or two
    for (let e = 0; e < 4; e++) {
      if (pr() > 0.45) continue;
      const along = e % 2 === 0 ? w : h, n = Math.floor(along / 6);
      for (let i = 0; i < n; i++) {
        if (pr() < 0.35) continue;
        const t = i * 6 + pr() * 4, depth = 2 + pr() * pr() * 16, wd = 3 + pr() * 9;
        p.fillStyle = `rgba(${38 + pr() * 20},${34 + pr() * 16},${30 + pr() * 12},${0.75 + pr() * 0.25})`;
        if (e === 0) p.fillRect(x + t, y + 3, wd, depth);
        else if (e === 2) p.fillRect(x + t, y + h - 3 - depth, wd, depth);
        else if (e === 1) p.fillRect(x + w - 3 - depth, y + t, depth, wd);
        else p.fillRect(x + 3, y + t, depth, wd);
      }
    }
    // a scuffed patch: a cluster of chips, the dark camouflage of hard use
    if (pr() < 0.4) {
      const cx = x + pr() * w, cy = y + pr() * h, rad = 12 + pr() * 50;
      for (let i = 0; i < 40 + rad; i++) {
        const a2 = pr() * Math.PI * 2, d2 = Math.sqrt(pr()) * rad;
        const px = cx + Math.cos(a2) * d2, py = cy + Math.sin(a2) * d2 * 0.6, sz = 2 + pr() * 9;
        p.fillStyle = `rgba(40,36,32,${0.6 + pr() * 0.4})`;
        p.beginPath(); p.moveTo(px, py); p.lineTo(px + sz, py + pr() * 3); p.lineTo(px + sz * 0.6, py + sz * 0.7); p.lineTo(px - pr() * 3, py + sz * 0.5); p.fill();
      }
    }
    // stencilled marks and a faded old coat
    if (pr() < 0.08 && w > 70) { p.fillStyle = 'rgba(30,26,22,.85)'; p.fillRect(x + 10, y + 10, Math.min(w - 20, 30 + pr() * 60), 5 + pr() * 6); }
    if (pr() < 0.12) { p.fillStyle = 'rgba(255,250,235,.12)'; p.fillRect(x + 4, y + 4, w - 8, h * (0.2 + pr() * 0.5)); }
  }
  for (let i = 0; i < 220; i++) {
    const x = pr() * SIZE, y = pr() * SIZE, len = 30 + pr() * 170, wd = 2 + pr() * 12;
    const g = p.createLinearGradient(x, y, x, y + len);
    g.addColorStop(0, `rgba(40,30,20,${0.2 + pr() * 0.35})`);
    g.addColorStop(1, 'rgba(40,30,20,0)');
    p.fillStyle = g;
    p.fillRect(x, y, wd, len);
  }
  p.lineCap = 'round';
  for (let i = 0; i < 500; i++) {
    const x = pr() * SIZE, y = pr() * SIZE, ang = pr() * Math.PI, len = 4 + pr() * 30;
    p.strokeStyle = `rgba(50,44,38,${0.35 + pr() * 0.4})`;
    p.lineWidth = 0.7 + pr() * 1.6;
    p.beginPath(); p.moveTo(x, y); p.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); p.stroke();
  }

  // grime: streaks running down from seams
  for (let i = 0; i < 260; i++) {
    const x = r() * SIZE, y = r() * SIZE, len = 30 + r() * 160, wd = 2 + r() * 14;
    const g = a.createLinearGradient(x, y, x, y + len);
    g.addColorStop(0, `rgba(28,22,18,${0.25 + r() * 0.35})`);
    g.addColorStop(1, 'rgba(28,22,18,0)');
    a.fillStyle = g;
    a.fillRect(x, y, wd, len);
  }
  // rust and burn patches
  for (let i = 0; i < 70; i++) {
    const x = r() * SIZE, y = r() * SIZE, rad = 10 + r() * 60;
    const rust = r() < 0.6;
    const g = a.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rust ? `rgba(110,52,24,${0.3 + r() * 0.3})` : `rgba(18,14,12,${0.35 + r() * 0.3})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    a.fillStyle = g;
    a.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // scratches and chipped paint: bare metal shows through
  a.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = r() * SIZE, y = r() * SIZE, ang = r() * Math.PI, len = 4 + r() * 26;
    a.strokeStyle = `rgba(215,208,196,${0.15 + r() * 0.3})`;
    a.lineWidth = 0.6 + r() * 1.2;
    a.beginPath(); a.moveTo(x, y); a.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); a.stroke();
  }
  // roughness, its own map (packed into the height map's green): each plate its own finish, satin, matt or rubbed bright,
  // with the seams dull, the rivet heads polished and long wiped streaks where hands and hoses rub. Under hard light
  // this is what makes metal read as metal: some plates catch the sun and their neighbours do not
  const [, g] = make();
  const rr = rand(2741);
  g.fillStyle = '#9a9a9a';
  g.fillRect(0, 0, SIZE, SIZE);
  for (const [x, y, w, h] of panels) {
    const k = rr(), v = k < 0.3 ? 70 + rr() * 30 : k < 0.8 ? 130 + rr() * 50 : 190 + rr() * 40;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x + 2, y + 2, w - 4, h - 4);
    g.strokeStyle = '#e6e6e6'; g.lineWidth = 4; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    // a rubbed patch or a wiped streak: polished back toward bare steel
    if (rr() < 0.45) {
      const sx = x + rr() * w, sy = y + rr() * h, rad = 10 + rr() * 40;
      const grad = g.createRadialGradient(sx, sy, 0, sx, sy, rad);
      grad.addColorStop(0, 'rgba(40,40,40,.7)'); grad.addColorStop(1, 'rgba(40,40,40,0)');
      g.fillStyle = grad; g.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
    }
  }
  // a ship's clean plating, in the height map's blue: each sheet one of a few close shades with a faint sheen across it and a
  // fine seam round it, and nothing else. A ship (the `vary` uniform) takes its colour from this, not from the grimy map: its
  // dirt comes from the wear shader, where it follows the hull (seams, stern, underside), not one pattern everywhere
  // (filled here in plain numbers, not painted on a canvas and read back: a few milliseconds less at start-up on a phone)
  const clean = new Uint8ClampedArray(SIZE * SIZE).fill(184), qr = rand(6173);
  for (const [x, y, w, h] of panels) {
    const v = [171, 184, 197][Math.floor(qr() * 3)]! + (qr() - 0.5) * 8, s = (qr() - 0.5) * 16, across = qr() < 0.5;
    const x0 = Math.round(x), y0 = Math.round(y), x1 = Math.min(SIZE, Math.round(x + w)), y1 = Math.min(SIZE, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      const ey = py - y0, fy = y1 - 1 - py, row = py * SIZE;
      for (let px = x0; px < x1; px++) {
        const ex = px - x0, fx = x1 - 1 - px;
        const seam = (ex >= 1 && ex <= 2) || (fx >= 1 && fx <= 2) || (ey >= 1 && ey <= 2) || (fy >= 1 && fy <= 2);
        clean[row + px] = seam ? 104 : v + s * ((across ? ex / (x1 - x0) : ey / (y1 - y0)) * 2 - 1);
      }
    }
  }
  // fine grain on the height map, so flat plates are not glass; the roughness goes in its green
  const img = b.getImageData(0, 0, SIZE, SIZE), d = img.data, gr = g.getImageData(0, 0, SIZE, SIZE).data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 14;
    // rivet heads (the height map's brightest) are polished
    const rv = d[i]! > 200 ? 60 : gr[i]! + (r() - 0.5) * 22;
    d[i] = d[i]! + n; d[i + 1] = rv; d[i + 2] = clean[i >> 2]!;
  }
  b.putImageData(img, 0, 0);

  const map = new CanvasTexture(ca);
  map.colorSpace = SRGBColorSpace;
  const bump = new CanvasTexture(cb);
  const paintMap = new CanvasTexture(cp);
  paintMap.colorSpace = SRGBColorSpace;
  for (const t of [map, bump, paintMap]) { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = platingAniso; }
  plating = { map, bump, paint: paintMap };
  return plating;
}

/** GLSL: the normal perturbed by a height `h` (three's perturbNormalArb, without a bump map). */
export const PERTURB = /* glsl */ `
  vec3 kitPerturb(vec3 surfPos, vec3 surfNorm, float h, float faceDir) {
    vec3 sx = dFdx(surfPos), sy = dFdy(surfPos), n = surfNorm;
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1) * faceDir;
    vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    vec3 p = abs(det) * n - grad;
    // degenerate at silhouettes and under multisampling: a NaN here would be
    // smeared across the whole frame by bloom, so fall back to the plain normal
    float l = dot(p, p);
    return (l > 1e-20 && l == l) ? p * inversesqrt(l) : n;
  }`;

/**
 * One read of a plating texture (docs/PERF.md pass 48). A flat plate is projected straight along its own best axis, chosen
 * once when the hull is built (`kitAx`: 1, 2, 3 for x, y, z), so it takes one read where the three-way blend took three,
 * and shows no faint second image of the plating on an angled plate. A curved part (a bell, a drum) and any mesh not built
 * by the kit (`kitAx` 0, or no USE_KITAX) keep the three-way blend. `kitAx` is the same over a whole triangle, so every pixel of
 * a 2x2 block takes the same branch and the texture's mip level stays defined.
 */
export const PLATE_READ = /* glsl */ `
  vec4 kitRead(sampler2D t, vec3 p, vec3 w) {
    if (vKitAx > 0.5) return texture2D(t, vKitAx < 1.5 ? p.zy : vKitAx < 2.5 ? p.xz : p.xy);
    return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z;
  }`;

/** A plate whose vertex normals all lie within this of its face normal is flat (one projection); anything else is curved. */
const FLAT_DOT = 0.9995;

/** `kitAx` for each vertex of a triangle list: the flat triangles' best projection axis (1 x, 2 y, 3 z), 0 for curved ones. */
export function plateAxes(g: BufferGeometry): Float32Array {
  const p = g.attributes.position!.array, nrm = g.attributes.normal?.array, n = g.attributes.position!.count;
  const ax = new Float32Array(n);
  if (!nrm) return ax;
  for (let t = 0; t + 2 < n; t += 3) {
    const a = t * 3, b = a + 3, c = a + 6;
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const fl = Math.hypot(fx, fy, fz);
    if (fl < 1e-12) continue;
    fx /= fl; fy /= fl; fz /= fl;
    let flat = true;
    for (let k = 0; k < 3 && flat; k++) {
      const i = (t + k) * 3, nl = Math.hypot(nrm[i]!, nrm[i + 1]!, nrm[i + 2]!) || 1;
      flat = Math.abs((nrm[i]! * fx + nrm[i + 1]! * fy + nrm[i + 2]! * fz) / nl) >= FLAT_DOT;
    }
    if (!flat) continue;
    const X = Math.abs(fx), Y = Math.abs(fy), Z = Math.abs(fz);
    ax[t] = ax[t + 1] = ax[t + 2] = X >= Y && X >= Z ? 1 : Y >= Z ? 2 : 3;
  }
  return ax;
}

/**
 * Turning parts (a Voice drum, a gimbal cage): seconds of game time, shared by every kit material. A part spins about its
 * model's +X axis at the rate it was built with (`Kit.spin`), in the vertex shader, so it costs no draw and no upload.
 * Time wraps at SPIN_LOOP and rates are whole turns per loop, so the wrap never shows.
 */
export const SPIN_TIME = { value: 0 };
export const SPIN_LOOP = 600;

/** Patch a material's vertex shader to turn `kitSpin` parts (needs the USE_KITSPIN define, which Kit.build sets). */
export function spinShader(shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string }): void {
  shader.uniforms.uSpinT = SPIN_TIME;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n#ifdef USE_KITSPIN\nattribute float kitSpin; uniform float uSpinT;\nmat2 kitTurn() { float a = kitSpin * uSpinT, c = cos(a), s = sin(a); return mat2(c, s, -s, c); }\n#endif')
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n#ifdef USE_KITSPIN\nobjectNormal.yz = kitTurn() * objectNormal.yz;\n#endif')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_KITSPIN\ntransformed.yz = kitTurn() * transformed.yz;\n#endif');
}

/** The sky's light on every kit surface that faces away from the key: a faint rim in the nebula's colour (set by the environment). */
export const WORLD_RIM = { value: new Color(0.03, 0.035, 0.07) };

export interface MetalOptions {
  /** Light from the hull's own drives, washing forward along the aft of the model (HDR colour). */
  engine?: Color;
  tint: number | Color;
  roughness?: number;
  metalness?: number;
  /** Texture repeats per model unit. */
  scale?: number;
  /** Strength of the seams and rivets. */
  bump?: number;
  /** How much of the sky's rim light it takes (1 the usual). Far works take little: distance takes contrast first. */
  rim?: number;
  emissive?: Color;
  /** Painted plate (the worn coat) instead of bare metal. */
  painted?: boolean;
  /**
   * Hard use, 0 to 1 (wear.ts): chipped edges, scratches, dents, grime,
   * scorches. Needs the kit's `wear` attribute, so only for kit-built meshes.
   */
  worn?: number;
  /** With `worn`: soot from the drives, rising from nothing at x = soot[0] to full at soot[1] (model units, aft is -X). */
  soot?: [number, number];
  /** With `worn`: broad shading over the whole model (plate-to-plate tone and hue, light from above, a sooty underside), for the hero ship. */
  shade?: boolean;
  /** With `worn`: old hits, [x, y, z, reach] in model space, up to ten: scorched, the paint burnt back round each. */
  hits?: Array<[number, number, number, number]>;
  /** With `worn`: ten shared [x, y, z, reach] uniforms to use as they are, so a caller can write into them at runtime (`hits` is then unused). */
  hitUniforms?: Vector4[];
  /** With `worn`: how hard the run has used her, 0 to 1 (shared, written at runtime): more paint chipped, more grime and soot. */
  run?: { value: number };
  /**
   * With `worn`, 0 to 1: how far a ship's plates differ (each its own shade, some faded, some fresh, each its own gloss,
   * the plating's panel lines shifted plate to plate) and how far its paint is faded and mottled over the hull. A
   * uniform, so every hull shares one program; 0 leaves a surface as it was.
   */
  vary?: number;
}

/** Weathered metal: the plating, triplanar in model space, with bump from the height map. */
export function metal(o: MetalOptions): MeshStandardMaterial {
  const { map: bare, bump, paint } = platingTextures();
  const map = o.painted ? paint : bare;
  const m = new MeshStandardMaterial({
    color: o.tint, map, roughness: o.roughness ?? 0.62, metalness: o.metalness ?? 0.55, envMapIntensity: 0.9,
    emissive: o.emissive ?? new Color(0, 0, 0),
  });
  m.userData.kitSpin = true;
  const scale = o.scale ?? 0.9, strength = o.bump ?? 0.004, worn = o.worn ?? 0, painted = o.painted ? 1 : 0;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uKitBump = { value: bump };
    if (worn > 0) {
      shader.uniforms.uWearTex = { value: scratchTexture() };
      shader.uniforms.uWorn = { value: worn };
      shader.uniforms.uSoot = { value: o.soot ? new Vector2(...o.soot) : new Vector2(-1e4, -1e4 - 1) };
      const hits = o.hitUniforms ?? (o.hits ?? []).slice(0, HITS_MAX).map((h) => new Vector4(...h));
      while (hits.length < HITS_MAX) hits.push(new Vector4(0, -1e4, 0, 0.001));
      shader.uniforms.uHits = { value: hits };
      shader.uniforms.uRun = o.run ?? { value: 0 };
      shader.uniforms.uVary = { value: o.vary ?? 0 };
    }
    shader.uniforms.uKitScale = { value: scale };
    shader.uniforms.uRim = WORLD_RIM;
    shader.uniforms.uRimK = { value: o.rim ?? 1 };
    if (o.engine) shader.uniforms.uEngine = { value: o.engine };
    shader.uniforms.uKitStrength = { value: strength };
    spinShader(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKitP; varying vec3 vKitN; uniform float uKitScale;\n#ifdef USE_KITOCC\nattribute float kitOcc;\n#endif\nvarying float vKitOcc;\n#ifdef USE_KITAX\nattribute float kitAx;\n#endif\nflat varying float vKitAx;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKitP = position * uKitScale; vKitN = normal;\n#ifdef USE_KITAX\nvKitAx = kitAx;\n#else\nvKitAx = 0.0;\n#endif\n#ifdef USE_KITOCC\nvKitOcc = kitOcc;\n#else\nvKitOcc = 0.0;\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vKitP; varying vec3 vKitN; varying float vKitOcc; flat varying float vKitAx; uniform sampler2D uKitBump; uniform float uKitStrength;
        uniform vec3 uRim; uniform float uRimK; uniform float uKitScale;${o.engine ? ' uniform vec3 uEngine;' : ''}
        ${PERTURB}
        ${PLATE_READ}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float kitRim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += uRim * uRimK * kitRim * (0.5 + 0.5 * metalnessFactor);
        ${o.engine ? (o.shade
          ? 'totalEmissiveRadiance += uEngine * diffuseColor.rgb * (1.0 - smoothstep(-1.0, -0.1, vKitP.x / uKitScale)) * 0.9;'
          // another ship's drives light only the stern faces that look back at them, not the whole aft half (which lit every
          // scratch on a Voice ring green)
          : 'totalEmissiveRadiance += uEngine * diffuseColor.rgb * smoothstep(-0.55, -1.0, vKitP.x / uKitScale) * max(0.0, -normalize(vKitN).x) * 1.4;') : ''}`)
      .replace('#include <map_fragment>', `
        vec3 kitW = pow(abs(normalize(vKitN)), vec3(4.0)); kitW /= (kitW.x + kitW.y + kitW.z);
        vec4 kitC = kitRead(map, vKitP, kitW);
        // the height (r), the roughness (g) and a ship's clean plating (b) in one read
        vec3 kitHR = kitRead(uKitBump, vKitP, kitW).rgb;
        float kitH = kitHR.x;
        diffuseColor *= kitC;
        // grooves and seams hold shadow and grime; raised edges stay clean and catch the light
        float kitCavity = smoothstep(0.46, 0.14, kitH), kitEdge = smoothstep(0.62, 0.9, kitH);
        diffuseColor.rgb *= (1.0 - 0.38 * kitCavity) * (1.0 - 0.72 * vKitOcc);
        diffuseColor.rgb += diffuseColor.rgb * 0.16 * kitEdge;
        // long streaks of grime, laid along the flight direction
        vec2 kitS = vec2(vKitP.x * 0.55, (vKitP.y * 7.0 + vKitP.z * 5.0));
        vec2 kitI = floor(kitS), kitF = fract(kitS); kitF = kitF * kitF * (3.0 - 2.0 * kitF);
        float kitN = mix(mix(fract(sin(dot(kitI, vec2(12.9898, 78.233))) * 43758.5453), fract(sin(dot(kitI + vec2(1.0, 0.0), vec2(12.9898, 78.233))) * 43758.5453), kitF.x),
                         mix(fract(sin(dot(kitI + vec2(0.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453), fract(sin(dot(kitI + vec2(1.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453), kitF.x), kitF.y);
        diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.5, 0.95, kitN);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float kitR = kitHR.y;
        roughnessFactor = clamp(roughnessFactor + (kitR - 0.58) * 1.0 + (0.5 - kitC.g) * 0.2, 0.14, 1.0);
        // kit:roughness`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // close up, a finer relief from the same map at seven times the scale, faded out by screen size before it shimmers
        vec3 kitD = vKitP * 7.0;
        float kitHD = kitRead(uKitBump, kitD, kitW).r;
        float kitNear = 1.0 - smoothstep(0.08, 0.35, length(fwidth(kitD)));
        float kitBump = (kitH + (kitHD - 0.5) * 0.18 * kitNear) * uKitStrength;
        // kit:bump
        normal = kitPerturb(-vViewPosition, normal, kitBump, faceDirection);
        // highlights that hold still: where the relief turns faster than a pixel can show (a hull far off, plating at a grazing
        // angle), the surface reads a little rougher instead of sparkling (Kaplanyan and Hoffman 2016). three.js already does
        // this for the mesh's own normals; this adds the relief's.
        vec3 kitDn = fwidth(normal);
        float kitA2 = pow(roughnessFactor, 4.0) + min(0.5 * dot(kitDn, kitDn), 0.18);
        roughnessFactor = sqrt(sqrt(kitA2));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // the sky's reflection stays out of the seams and recesses (the baked occlusion and the plating's grooves), so they read
        // as deep instead of glowing at a grazing angle; the sun's own light is unchanged
        reflectedLight.indirectSpecular *= (1.0 - 0.75 * vKitOcc) * (1.0 - 0.45 * kitCavity);`);
    if (worn > 0) wearShader(shader, painted, !!o.shade);
  };
  // the scale and the bump strength are uniforms, not part of the shader text, so they stay out of the key: every hull size then shares
  // one program, and none of them is first linked on the frame it comes into view
  m.customProgramCacheKey = () => `kit-metal9-${worn > 0 ? 1 : 0}-${painted}-${o.engine ? 1 : 0}-${o.shade ? 1 : 0}`;
  return m;
}

/**
 * The hero hull's own stains (the Wayward, model units): the metal round each drive's bell tempered to a dark, faintly blued
 * gunmetal, heaviest at the lip; and the stern's radiator weeping streaks of grease down the bulkhead below its slits. Both deepen
 * with the run's use.
 */
const HERO_STAINS = `
      float wHeat = smoothstep(-1.95, -2.75, wp.x) * (1.0 - smoothstep(0.32, 0.78, length(vec2(wp.y + 0.04, abs(wp.z) - 1.04))));
      wCol = mix(wCol, vec3(0.075, 0.075, 0.09) * (0.8 + 0.4 * wN), wHeat * (0.5 + 0.35 * uRun) * uWorn);
      wCol += vec3(0.05, 0.03, 0.09) * wHeat * smoothstep(0.45, 0.7, wFbm(wp * 9.0)) * uWorn;
      float wGrease = step(wp.x, -2.45) * step(abs(wp.z), 0.48) * smoothstep(0.05, -0.3, wp.y) * smoothstep(0.52, 0.78, wFbm(wp * vec3(1.0, 0.45, 16.0) + 1.3));
      wCol = mix(wCol, vec3(0.06, 0.045, 0.03), wGrease * (0.55 + 0.4 * uRun) * uWorn);`;

/**
 * Layer hard use onto a kit metal shader (after metal() has patched it):
 * see wear.ts. `painted` decides what wear does to the colour: paint comes
 * off to bright steel; bare metal only scuffs lighter.
 */
function wearShader(shader: { vertexShader: string; fragmentShader: string }, painted: number, shade: boolean): void {
  shader.vertexShader = shader.vertexShader
    .replace('varying vec3 vKitP;', 'varying vec3 vKitP; attribute vec2 wear; varying vec2 vWear; varying vec3 vKitM;')
    .replace('vKitP = position * uKitScale;', 'vKitP = position * uKitScale; vKitM = position; vWear = wear;');
  shader.fragmentShader = shader.fragmentShader
    .replace('varying vec3 vKitP;', `varying vec3 vKitP; varying vec3 vKitM; varying vec2 vWear;
      uniform sampler2D uWearTex; uniform float uWorn; uniform vec2 uSoot; uniform vec4 uHits[10]; uniform float uRun; uniform float uVary;
      ${WEAR_NOISE}`)
    // each plate reads the plating from its own place (uVary), so panel lines do not run on unbroken from plate to plate
    .replace('vec4 kitC = kitRead(map, vKitP, kitW);', 'vec3 kitQ = vKitP + uVary * vWear.y * vec3(3.71, 5.29, 2.93);\n        vec4 kitC = kitRead(map, kitQ, kitW);')
    .replace('kitRead(uKitBump, vKitP, kitW).rgb', 'kitRead(uKitBump, kitQ, kitW).rgb')
    .replace('vec3 kitD = vKitP * 7.0;', 'vec3 kitD = kitQ * 7.0;')
    // a ship's plating (uVary) takes its colour and its relief from the clean sheets in the height map's blue, not from the
    // grimy map (a trace of that is kept): fine seams, each sheet a shade proud or shy of its neighbour, grooves less dark,
    // and none of the hatches, vents and rivets that a polished hull at a glancing light turned into black slats
    .replace('float kitH = kitHR.x;', 'float kitH = mix(kitHR.x, (kitHR.z - 0.72) * 2.0 + 0.5, 0.55 * uVary);')
    .replace('float kitHD = kitRead(uKitBump, kitD, kitW).r;', 'vec2 kitHB = kitRead(uKitBump, kitD, kitW).rb;\n        float kitHD = mix(kitHB.x, (kitHB.y - 0.72) * 2.0 + 0.5, 0.55 * uVary);')
    .replace('float kitCavity = smoothstep(0.46, 0.14, kitH)', 'float kitCavity = smoothstep(0.46, 0.14, kitH) * (1.0 - 0.2 * uVary)')
    .replace('(1.0 - 0.38 * kitCavity)', '(1.0 - (0.38 - 0.06 * uVary) * kitCavity)')
    .replace('diffuseColor *= kitC;', `diffuseColor *= mix(kitC, vec4(vec3(kitHR.z), 1.0), 0.45 * uVary);
      vec3 wp = vKitM;
      float wEdge = vWear.x, wTone = vWear.y;
      // a ship (uVary) is weathered where use puts it (edges, seams, the stern, the underside, its old hits), so the random
      // chips, scrapes, dents and burns that cover a prop evenly are mostly left off it
      float wCalm = 1.0 - 0.35 * uVary;
      float wScr = kitRead(uWearTex, wp * 0.9, kitW).r;
      vec2 wDent = wCells(wp * 2.8, 0.55);
      float wN = wFbm(wp * 7.0);
      float wLow = wFbm(wp * 1.4 + 1.7);
      // paint lost: along the edges, round the dents, in scrapes, in chipped patches
      float wChip = smoothstep(0.7, 0.76, wN + (wLow - 0.5) * 0.3) * wCalm + wEdge * smoothstep(0.5, 0.58, wFbm(wp * 22.0) + (wLow - 0.5) * 0.4);
      float wScrape = smoothstep(0.25, 0.6, wScr) * smoothstep(0.25, 0.5, wLow) * wCalm;
      // paint worn thin to the dark undercoat in patches, round the dents too
      float wThin = smoothstep(0.64, 0.7, wN * 0.6 + wFbm(wp * 2.2 + 5.3) * 0.6 + wDent.x * 0.25 + wEdge * 0.1) * wCalm;
      float wBare = clamp((max(wChip, wScrape) + uRun * (0.55 * wEdge + 0.3 * smoothstep(0.5, 0.68, wN))) * uWorn, 0.0, 1.0);
      ${shade && painted ? '// the hero hull: the paint chipped back from every pressed edge, more the harder the run\n      wBare = max(wBare, wEdge * smoothstep(0.46, 0.56, wFbm(wp * 30.0) + (wLow - 0.5) * 0.3) * (0.35 + 0.65 * uRun) * uWorn);' : ''}
      // rust and dirt run down from the seams in streaks
      float wStreak = smoothstep(0.5, 0.85, wFbm(wp * vec3(7.0, 0.7, 7.0) + 2.3)) * smoothstep(0.35, 0.6, wLow);
      // bare steel where the paint is gone: worked dark, never a pale grey that washes a hull out at range (owner 2026-11-21)
      vec3 wSteel = vec3(0.27, 0.265, 0.255) * (0.7 + 0.5 * wN);
      // each plate its own shade; a few sun-faded
      diffuseColor.rgb *= ${shade ? (painted ? '0.66 + 0.62 * wTone' : '0.76 + 0.5 * wTone') : (painted ? 'mix(0.84 + 0.3 * wTone, 0.64 + 0.72 * wTone, uVary)' : '0.88 + 0.24 * wTone')};
      ${!shade && painted ? `// a ship's plates (uVary): the plating's own panel-to-panel shade drawn out, the lighter panels sun-faded paler and
      // greyer, the darker ones fresh and deeper
      float wPan = clamp((kitHR.z - 0.72) * 3.5, -1.0, 1.0) * uVary;
      diffuseColor.rgb *= max(1.0 + wPan * 0.3, 0.4);
      float wLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
      diffuseColor.rgb = mix(diffuseColor.rgb, wPan > 0.0 ? vec3(wLum) * 1.15 : max(mix(vec3(wLum), diffuseColor.rgb, 1.2), 0.0), abs(wPan) * 0.45);
      // and whole plates: some faded, some fresh
      float wFade = smoothstep(0.5, 0.85, fract(wTone * 5.7)) * uVary;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.3, wFade * 0.55);
      float wDeep = smoothstep(0.6, 0.9, fract(wTone * 3.1 + 0.37)) * uVary;
      vec3 wSat = max(mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 1.2), 0.0) * 0.88;
      diffuseColor.rgb = mix(diffuseColor.rgb, wSat, wDeep * 0.5);` : ''}
      ${shade ? (painted ? 'diffuseColor.rgb *= mix(vec3(1.0), vec3(1.12, 0.92, 0.66), smoothstep(0.5, 0.9, fract(wTone * 5.7)) * 0.8);' : 'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.96, 1.18), smoothstep(0.4, 0.8, fract(wTone * 3.1)) * 0.85);') : ''}
      ${painted ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.2, step(0.85, wTone) * 0.16 * uWorn);' : ''}
      // grime worked in, heaviest in the dents; soot astern; scorch marks from old hits
      float wGrime = smoothstep(0.38, 0.78, wFbm(wp * vec3(0.8, 3.2, 3.2) + 3.7)) * 0.6 + wDent.x * 0.45 * wCalm + wStreak * 0.35 + uRun * 0.4 * wLow;
      float wSoot = smoothstep(uSoot.x - uRun * 1.3, uSoot.y, -wp.x) * (0.45 + 0.7 * wFbm(wp * 2.6));
      vec2 wBurn = wCells(wp * 0.85 + 4.0, 0.78);
      float wScorch = wBurn.x * smoothstep(0.35, 0.65, wFbm(wp * 5.0 + 9.0)) * wCalm;
      // the old hits: charred at the heart, paint blistered and burnt back round them
      for (int i = 0; i < 10; i++) {
        float d = length(wp - uHits[i].xyz) / uHits[i].w * (0.8 + 0.4 * wN);
        wScorch = max(wScorch, 1.0 - smoothstep(0.15, 0.75, d));
        wBare = max(wBare, (smoothstep(0.3, 0.5, d) - smoothstep(0.5, 0.75, d)) * step(0.45, wN) * uWorn);
      }
      vec3 wCol = ${painted ? 'mix(diffuseColor.rgb, vec3(0.24, 0.2, 0.15), wThin * 0.8 * uWorn)' : 'diffuseColor.rgb'};
      wCol = mix(wCol, ${painted ? 'wSteel' : 'wSteel * 1.15'}, wBare * ${painted ? '1.0' : '0.4'});
      wCol *= 1.0 - min(wGrime + step(0.62, fract(wTone * 7.3)) * 0.3, 0.65) * uWorn;
      ${painted ? 'wCol = mix(wCol, vec3(0.2, 0.09, 0.04), wStreak * 0.45 * uWorn * (1.0 - wBare));' : ''}
      wCol = mix(wCol, vec3(0.04, 0.035, 0.03), clamp(wSoot * 0.6 + wScorch * 0.9, 0.0, 0.92) * uWorn);
      ${shade ? HERO_STAINS : ''}
      // light and dirt across the whole hull: the upper surfaces sun-bleached and clean, the underside sooty, broad patches darker or warmer
      ${shade ? "wCol *= mix(0.62, 1.2, smoothstep(-0.55, 0.55, wp.y)) * (0.74 + 0.52 * wLow);" : ''}
      ${shade && painted ? 'wCol = mix(wCol, wCol * vec3(1.14, 0.88, 0.66), smoothstep(0.5, 0.72, wFbm(wp * 0.9 + 8.0)) * 0.7);' : ''}
      ${!shade && painted ? `// over a whole ship (uVary): the paint faded in broad patches, a fine mottle in the coat, the upper surfaces
      // bleached a little and the underside dirtier
      wCol *= 1.0 + uVary * ((wLow - 0.5) * 1.2 + (wN - 0.5) * 0.3);
      wCol = mix(wCol, vec3(dot(wCol, vec3(0.3, 0.59, 0.11))) * 1.1, smoothstep(0.5, 0.68, wLow) * 0.4 * uVary);
      wCol *= mix(1.0, mix(0.8, 1.1, smoothstep(-0.6, 0.6, normalize(vKitN).y)), uVary);` : ''}
      diffuseColor.rgb = wCol;
      float wDirt = (wGrime + wSoot + wScorch) * uWorn;`)
    .replace('// kit:roughness', `
      roughnessFactor = clamp(mix(roughnessFactor, 0.46, wBare) + wDirt * 0.3 + uVary * (fract(wTone * 7.9) - 0.5) * 0.3, 0.25, 1.0);`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor, 0.7, wBare * ${painted ? '1.0' : '0.5'});`)
    .replace('// kit:bump', 'kitBump -= (wDent.x * 0.03 + wScr * 0.0008) * uWorn * wCalm;');
}

// ── building ──────────────────────────────────────────────────────────────

export type V3 = [number, number, number];
type Axis = 'x' | 'y' | 'z';

/** Scorch slots in the wear shader: four old hits, two for plates lost, four that a run burns in. */
const HITS_MAX = 10;
const M = new Matrix4(), Q = new Quaternion(), E = new Euler(), P = new Vector3(), S = new Vector3();

/** A part's own tone, 0 to 1, from its place in the build: stable from run to run. */
function toneOf(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * A box with its twelve edges cut back at 45 degrees by `c` and its corners trimmed: the thin faces catch the light along every
 * edge, as a real machined or folded part does, where a plain box's razor edge reads as made by a computer. The cut faces
 * are marked as edges (`wear` x), so paint chips from them first. 44 triangles, flat-shaded.
 */
export function chamferBox(sx: number, sy: number, sz: number, c: number): BufferGeometry {
  const h = [sx / 2, sy / 2, sz / 2];
  // the point near corner (signs sg) that lies on the face square to axis k
  const at = (sg: number[], k: number): V3 => [0, 1, 2].map((j) => sg[j]! * (h[j]! - (j === k ? 0 : c))) as V3;
  const pos: number[] = [], wear: number[] = [], nrm: number[] = [];
  const A = new Vector3(), B = new Vector3(), C = new Vector3(), N = new Vector3();
  const tri = (a: V3, b: V3, d: V3, edge: number): void => {
    A.set(...a); B.set(...b); C.set(...d);
    N.subVectors(B, A).cross(C.clone().sub(A));
    // face out from the middle (the solid is convex and centred on the origin)
    const out = N.dot(A.clone().add(B).add(C)) >= 0;
    const [p, q] = out ? [B, C] : [C, B];
    if (!out) N.negate();
    N.normalize();
    pos.push(A.x, A.y, A.z, p.x, p.y, p.z, q.x, q.y, q.z);
    for (let i = 0; i < 3; i++) { nrm.push(N.x, N.y, N.z); wear.push(edge, 0); }
  };
  const quad = (a: V3, b: V3, d: V3, e: V3, edge: number): void => { tri(a, b, d, edge); tri(a, d, e, edge); };
  for (let k = 0; k < 3; k++) {
    const u = (k + 1) % 3, v = (k + 2) % 3;
    for (const s of [-1, 1]) {
      const sg = (su: number, sv: number): number[] => { const g = [0, 0, 0]; g[k] = s; g[u] = su; g[v] = sv; return g; };
      // the face itself
      quad(at(sg(-1, -1), k), at(sg(1, -1), k), at(sg(1, 1), k), at(sg(-1, 1), k), 0);
      // the cut along its edge with the next axis round (each edge once)
      for (const su of [-1, 1]) quad(at(sg(su, -1), k), at(sg(su, -1), u), at(sg(su, 1), u), at(sg(su, 1), k), 1);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2), 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('wear', new BufferAttribute(new Float32Array(wear), 2));
  return g;
}

/** Turn a geometry built along +Y to lie along an axis (+X or +Z). */
function along(g: BufferGeometry, axis: Axis): BufferGeometry {
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  else if (axis === 'z') g.rotateX(Math.PI / 2);
  return g;
}

/** Split triangles whose longest edge passes `maxEdge` (always across the longest edge), keeping flat normals, uv and wear. */
function splitLong(g: BufferGeometry, maxEdge: number): BufferGeometry {
  // flat: a vertex is one run of `stride` numbers, every attribute in turn (position first); the start-up builds hundreds
  // of hulls with this, so no arrays per vertex (docs/PERF.md: it was a second of a phone's start)
  const names = ['position', 'normal', 'uv', 'wear', 'kitSpin'].filter((a) => g.attributes[a]);
  const size = names.map((a) => g.attributes[a]!.itemSize);
  const src = names.map((a) => g.attributes[a]!.array);
  const stride = size.reduce((s, x) => s + x, 0);
  // the output, interleaved as the vertices are, grown by doubling; split into attributes at the end
  let out = new Float64Array(stride * g.attributes.position!.count * 2), used = 0;
  const put = (v: number[]): void => {
    if (used + stride > out.length) { const more = new Float64Array(out.length * 2); more.set(out); out = more; }
    for (let j = 0; j < stride; j++) out[used + j] = v[j]!;
    used += stride;
  };
  // a vertex is a plain array: V8 makes those far faster than many small typed arrays
  const read = (i: number): number[] => {
    const v: number[] = new Array<number>(stride);
    let o = 0;
    for (let k = 0; k < names.length; k++) { const n = size[k]!, a = src[k]!; for (let c = 0; c < n; c++) v[o++] = a[i * n + c]!; }
    return v;
  };
  const dist = (a: number[], b: number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const emit = (t0: number[], t1: number[], t2: number[], depth: number): void => {
    const e0 = dist(t0, t1), e1 = dist(t1, t2), e2 = dist(t2, t0);
    const m = Math.max(e0, e1, e2);
    if (m <= maxEdge || depth > 6) { put(t0); put(t1); put(t2); return; }
    const i = m === e0 ? 0 : m === e1 ? 1 : 2;
    const a = i === 0 ? t0 : i === 1 ? t1 : t2, b = i === 0 ? t1 : i === 1 ? t2 : t0, c = i === 0 ? t2 : i === 1 ? t0 : t1;
    const mid: number[] = new Array<number>(stride);
    for (let j = 0; j < stride; j++) mid[j] = (a[j]! + b[j]!) / 2;
    emit(a, mid, c, depth + 1);
    emit(mid, b, c, depth + 1);
  };
  const n = g.attributes.position!.count;
  for (let i = 0; i < n; i += 3) emit(read(i), read(i + 1), read(i + 2), 0);
  const r = new BufferGeometry(), verts = used / stride;
  let at = 0;
  names.forEach((a, k) => {
    const n = size[k]!, arr = new Float32Array(verts * n);
    for (let v = 0; v < verts; v++) for (let c = 0; c < n; c++) arr[v * n + c] = out[v * stride + at + c]!;
    at += n;
    r.setAttribute(a, new BufferAttribute(arr, n));
  });
  return r;
}

/**
 * Collects parts, by material key, and merges each key's parts into one
 * geometry. Model space: nose +X, up +Y, starboard +Z.
 */
export class Kit {
  private readonly parts = new Map<string, BufferGeometry[]>();

  private count = 0;

  /** The turn rate given to parts as they are added (rad/s about +X), set inside `spin`. */
  private turning = 0;

  /** A hulk's kit: nothing in it turns. */
  still = false;

  /**
   * Parts added inside `fn` turn about the model's +X axis at `rate` rad/s (the shader does it: see SPIN_TIME). The axis
   * runs through y = z = 0, so only parts centred on it should turn. Rates round to whole turns per SPIN_LOOP.
   */
  spin(rate: number, fn: () => void): void {
    const step = (Math.PI * 2) / SPIN_LOOP;
    const before = this.turning;
    this.turning = this.still ? 0 : Math.round(rate / step) * step;
    fn();
    this.turning = before;
  }

  add(key: string, geo: BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): void {
    this.addMatrix(key, geo, M.compose(P.set(...pos), Q.setFromEuler(E.set(...rot)), S.set(...scale)));
  }

  /**
   * A part placed by a whole matrix (for parts that need a basis, not angles).
   * Every part carries a `wear` attribute: x is how much of an edge the
   * surface is (a part's own geometry may set it: bevels are edges), y a tone
   * of its own, so the plates of one material are not all one shade.
   */
  addMatrix(key: string, geo: BufferGeometry, m: Matrix4): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'wear', 'kitOcc', 'kitSpin'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position!.count, tone = toneOf(this.count++);
    if (this.turning !== 0) g.setAttribute('kitSpin', new BufferAttribute(new Float32Array(n).fill(this.turning), 1));
    const wear = new Float32Array(n * 2), edge = g.attributes.wear;
    for (let i = 0; i < n; i++) { wear[i * 2] = edge ? edge.getX(i) : 0; wear[i * 2 + 1] = tone; }
    g.setAttribute('wear', new BufferAttribute(wear, 2));
    g.applyMatrix4(m);
    const list = this.parts.get(key) ?? [];
    list.push(g);
    this.parts.set(key, list);
  }

  /** How much the built meshes are scaled about the model origin (`scaleBy`). */
  private grown = 1;

  /**
   * Grow the whole design about the model origin when it is built (a design brought to its size on screen). Applied
   * after the occlusion bake, so the bake and its triangle splits stay those of the design as drawn.
   */
  scaleBy(f: number): void { this.grown *= f; }

  /** A solid of revolution round +Y from a profile of [radius, height] points (bottom to top), centred on pos. */
  lathe(key: string, profile: Array<[number, number]>, pos: V3, seg = 48): void {
    this.add(key, new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg), pos);
  }

  /**
   * A flat quad showing one cell of a texture atlas, laid on a surface: `normal`
   * is the way the surface faces, `up` the way the top of the cell points.
   * `uv` is the cell as [u0, v0, u1, v1].
   */
  decal(key: string, uv: [number, number, number, number], w: number, h: number, pos: V3, normal: V3, up: V3): void {
    const g = new PlaneGeometry(w, h);
    const a = g.attributes.uv!;
    for (let i = 0; i < a.count; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
    const n = new Vector3(...normal).normalize(), u = new Vector3(...up).normalize();
    const r = new Vector3().crossVectors(u, n).normalize();
    u.crossVectors(n, r).normalize();
    this.addMatrix(key, g, new Matrix4().makeBasis(r, u, n).setPosition(...pos));
  }

  /**
   * How far `box` cuts back its edges (model units; 0, the default, keeps a plain box). A ship's kit sets it, so its blocks
   * catch the light along their edges (`chamferBox`); a part too thin for the cut stays a plain box.
   */
  bevel = 0;

  box(key: string, size: V3, pos: V3, rot: V3 = [0, 0, 0]): void {
    const c = Math.min(this.bevel, Math.min(...size) * 0.2);
    this.add(key, c >= 0.006 ? chamferBox(size[0], size[1], size[2], c) : new BoxGeometry(...size), pos, rot);
  }

  /** A drum along an axis; rTop is the +axis end. */
  cyl(key: string, rTop: number, rBot: number, len: number, pos: V3, axis: Axis = 'y', seg = 12, open = false): void {
    this.add(key, along(new CylinderGeometry(rTop, rBot, len, seg, 1, open), axis), pos);
  }

  /** A round pipe (or a taper, `rTop` at `b`) from point a to point b, at any angle. */
  pipeTo(key: string, a: V3, b: V3, r: number, seg = 7, rTop = r): void {
    const dir = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = dir.length();
    if (len < 1e-4) return;
    dir.divideScalar(len);
    M.compose(P.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Q.setFromUnitVectors(new Vector3(0, 1, 0), dir), S.set(1, 1, 1));
    this.addMatrix(key, new CylinderGeometry(rTop, r, len, seg), M.clone());
  }

  /** A ring around an axis, all of it or an `arc` of it (a floating carapace segment), turned by `rot` afterwards. */
  ring(key: string, r: number, tube: number, pos: V3, axis: Axis = 'x', seg = 24, arc = Math.PI * 2, rot: V3 = [0, 0, 0]): void {
    const g = new TorusGeometry(r, tube, 6, seg, arc);
    if (axis === 'x') g.rotateY(Math.PI / 2);
    else if (axis === 'y') g.rotateX(Math.PI / 2);
    this.add(key, g, pos, rot);
  }

  /** A prism from a top-view outline (x forward, z to starboard), `height` thick, centred on pos.y. */
  wedge(key: string, outline: Array<[number, number]>, height: number, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): void {
    const g = new ExtrudeGeometry(new Shape(outline.map(([x, z]) => new Vector2(x, -z))),
      { depth: height, bevelEnabled: true, bevelSize: Math.min(0.03, height * 0.2), bevelThickness: Math.min(0.03, height * 0.2), bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -height / 2, 0);
    this.add(key, g, pos, rot);
  }

  /**
   * A fuselage lofted through cross-sections, tail to nose. Each station is
   * [x, half-width, top, bottom, chamfer]: an eight-sided section with a flat
   * deck (chamfer 0 is a box, 1 a diamond). Faces are flat, so the hull
   * reads as plated, with real slopes at the nose and under the belly.
   */
  loft(key: string, stations: Array<[number, number, number, number, number?]>, pos: V3 = [0, 0, 0]): void {
    const ring = (st: [number, number, number, number, number?]): V3[] => {
      const [x, w, top, bot, ch = 0.5] = st;
      const dz = w * (0.35 + 0.6 * (1 - ch)), dy = (top + bot) * 0.3 * (0.4 + ch);
      return [[x, top, dz], [x, top - dy, w], [x, -bot + dy * 0.8, w], [x, -bot, dz], [x, -bot, -dz], [x, -bot + dy * 0.8, -w], [x, top - dy, -w], [x, top, -dz]];
    };
    const v: number[] = [];
    const tri = (a: V3, b: V3, c: V3): void => { v.push(...a, ...b, ...c); };
    const rings = stations.map(ring);
    for (let i = 0; i + 1 < rings.length; i++) {
      const a = rings[i]!, b = rings[i + 1]!;
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        tri(a[j]!, b[j]!, a[k]!); tri(a[k]!, b[j]!, b[k]!);
      }
    }
    const cap = (r: V3[], flip: boolean): void => {
      for (let j = 1; j < 7; j++) flip ? tri(r[0]!, r[j]!, r[j + 1]!) : tri(r[0]!, r[j + 1]!, r[j]!);
    };
    cap(rings[0]!, false);
    cap(rings[rings.length - 1]!, true);
    // face every triangle away from the middle of the body (a loft is convex enough for that)
    const mid = new Vector3();
    for (let i = 0; i < v.length; i += 3) mid.add(P.set(v[i]!, v[i + 1]!, v[i + 2]!));
    mid.divideScalar(v.length / 3);
    const A = new Vector3(), B = new Vector3(), C = new Vector3();
    for (let i = 0; i < v.length; i += 9) {
      A.fromArray(v, i); B.fromArray(v, i + 3); C.fromArray(v, i + 6);
      const n = B.clone().sub(A).cross(C.clone().sub(A));
      const out = A.clone().add(B).add(C).divideScalar(3).sub(mid);
      if (n.dot(out) < 0) { B.toArray(v, i + 6); C.toArray(v, i + 3); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
    g.computeVertexNormals();
    g.setAttribute('uv', new BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
    this.add(key, g, pos);
  }

  /** A faceted solid of revolution round +Y (six sides, flat-shaded): grown crystal. Profile is [radius, height] bottom to top. */
  shard(key: string, profile: Array<[number, number]>, pos: V3, rot: V3 = [0, 0, 0]): void {
    const g = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 6).toNonIndexed();
    g.computeVertexNormals();
    this.add(key, g, pos, rot);
  }

  crystal(key: string, r: number, pos: V3, scale: V3): void {
    this.add(key, new OctahedronGeometry(r, 0), pos, [0, 0, 0], scale);
  }

  /** Small boxes scattered on a top surface: pipes, vents, housings. */
  greebles(key: string, rnd: () => number, x0: number, x1: number, z0: number, z1: number, y: number, n: number, size: number): void {
    for (let i = 0; i < n; i++) {
      const w = size * (0.3 + rnd() * 0.9), d = size * (0.3 + rnd() * 0.9), h = size * (0.25 + rnd() * 0.75);
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (rnd() < 0.2) this.cyl(key, h * 0.4, h * 0.4, w * 1.6, [x, y + h * 0.4, z], rnd() < 0.5 ? 'x' : 'z', 6);
      else this.box(key, [w, h, d], [x, y + h / 2, z]);
    }
  }

  /**
   * Bake ambient occlusion into the parts: every surface is split to a fine
   * grid, a coarse voxel map of all the parts is made, and each vertex looks
   * out along its normal for anything close (the foot of a plate, the gap
   * between pipe and deck). Stored as `kitOcc`, 0 open to 1 shut; the metal
   * shader darkens by it. `cell` is the voxel size in model units. Costs
   * nothing per frame; the price is a few more triangles on big faces.
   */
  bakeOcclusion(cell: number): void {
    if (this.baked) return;
    this.baked = true;
    const maxEdge = cell * 9;
    // 1. split long triangles so occlusion has somewhere to vary across a big plate
    for (const [key, list] of this.parts) this.parts.set(key, list.map((g) => splitLong(g, maxEdge)));
    // 2. the voxel map
    const box = new Box3();
    for (const list of this.parts.values()) for (const g of list) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    box.expandByScalar(cell * 4);
    const size = box.getSize(new Vector3());
    const nx = Math.ceil(size.x / cell), ny = Math.ceil(size.y / cell), nz = Math.ceil(size.z / cell);
    if (nx * ny * nz > 24e6) return;
    const grid = new Uint8Array(nx * ny * nz);
    // plain numbers, not Vector3 calls: the same sums in the same order (so the same bake), at a fraction of a phone's start-up
    const mx = box.min.x, my = box.min.y, mz = box.min.z;
    const put = (x: number, y: number, z: number): void => {
      const i = Math.floor((x - mx) / cell), j = Math.floor((y - my) / cell), l = Math.floor((z - mz) / cell);
      if (i >= 0 && j >= 0 && l >= 0 && i < nx && j < ny && l < nz) grid[(l * ny + j) * nx + i] = 1;
    };
    for (const list of this.parts.values()) for (const g of list) {
      const p = g.attributes.position!.array;
      for (let t = 0; t < p.length; t += 9) {
        const ax = p[t]!, ay = p[t + 1]!, az = p[t + 2]!, bx = p[t + 3]!, by = p[t + 4]!, bz = p[t + 5]!, cx = p[t + 6]!, cy = p[t + 7]!, cz = p[t + 8]!;
        const ab = Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by) + (az - bz) * (az - bz));
        const bc = Math.sqrt((bx - cx) * (bx - cx) + (by - cy) * (by - cy) + (bz - cz) * (bz - cz));
        const ca = Math.sqrt((cx - ax) * (cx - ax) + (cy - ay) * (cy - ay) + (cz - az) * (cz - az));
        const steps = Math.max(1, Math.ceil(Math.max(ab, bc, ca) / (cell * 0.7)));
        for (let a = 0; a <= steps; a++) for (let b = 0; b <= steps - a; b++) {
          const u = a / steps, v = b / steps, w = 1 - u - v;
          put(ax * w + bx * u + cx * v, ay * w + by * u + cy * v, az * w + bz * u + cz * v);
        }
      }
    }
    // 3. look out from every vertex: the normal, and a ring of eight leaning 50 degrees off it
    const dist = [cell * 1.8, cell * 3.4, cell * 5.6];
    const ring = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 0.77, Math.sin((i / 8) * Math.PI * 2) * 0.77]);
    const hit = (x: number, y: number, z: number): number => {
      const i = Math.floor((x - mx) / cell), j = Math.floor((y - my) / cell), l = Math.floor((z - mz) / cell);
      return i >= 0 && j >= 0 && l >= 0 && i < nx && j < ny && l < nz ? grid[(l * ny + j) * nx + i]! : 0;
    };
    for (const list of this.parts.values()) for (const g of list) {
      const p = g.attributes.position!.array, nm = g.attributes.normal!.array, count = g.attributes.position!.count, occ = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        // the normal, normalised as Vector3.normalize does it (times one over the length)
        let nx0 = nm[i * 3]!, ny0 = nm[i * 3 + 1]!, nz0 = nm[i * 3 + 2]!;
        let s = 1 / (Math.sqrt(nx0 * nx0 + ny0 * ny0 + nz0 * nz0) || 1);
        nx0 *= s; ny0 *= s; nz0 *= s;
        // t1: (0,1,0) or (1,0,0) crossed with the normal, normalised; t2: the normal crossed with t1
        const ux = Math.abs(ny0) < 0.9 ? 0 : 1, uy = Math.abs(ny0) < 0.9 ? 1 : 0;
        let t1x = uy * nz0 - 0 * ny0, t1y = 0 * nx0 - ux * nz0, t1z = ux * ny0 - uy * nx0;
        s = 1 / (Math.sqrt(t1x * t1x + t1y * t1y + t1z * t1z) || 1);
        t1x *= s; t1y *= s; t1z *= s;
        const t2x = ny0 * t1z - nz0 * t1y, t2y = nz0 * t1x - nx0 * t1z, t2z = nx0 * t1y - ny0 * t1x;
        const qx = p[i * 3]!, qy = p[i * 3 + 1]!, qz = p[i * 3 + 2]!;
        let shut = 0;
        for (let r = -1; r < 8; r++) {
          let dx = nx0, dy = ny0, dz = nz0;
          if (r >= 0) {
            const r0 = ring[r]![0]!, r1 = ring[r]![1]!;
            dx = dx * 0.64 + t1x * r0 + t2x * r1; dy = dy * 0.64 + t1y * r0 + t2y * r1; dz = dz * 0.64 + t1z * r0 + t2z * r1;
          }
          for (let k = 0; k < dist.length; k++) {
            if (hit(qx + dx * dist[k]!, qy + dy * dist[k]!, qz + dz * dist[k]!)) { shut += r < 0 ? 2.2 - k * 0.5 : 1.3 - k * 0.3; break; }
          }
        }
        occ[i] = Math.min(1, shut / 9);
      }
      g.setAttribute('kitOcc', new BufferAttribute(occ, 1));
    }
  }

  private baked = false;

  /** Merge each key's parts into one mesh, with the material given for that key. */
  build(mats: Record<string, Material>, occlusion = 0): Group {
    if (occlusion > 0) this.bakeOcclusion(occlusion);
    const g = new Group();
    for (const [key, list] of this.parts) {
      const mat = mats[key];
      if (!mat) continue;
      // parts that turn carry a rate; the rest of the key then carries a zero one, since a merge needs every part alike
      if (list.some((p) => p.attributes.kitSpin)) for (const p of list) if (!p.attributes.kitSpin) p.setAttribute('kitSpin', new BufferAttribute(new Float32Array(p.attributes.position!.count), 1));
      const merged = mergeGeometries(list);
      if (!merged) continue;
      if (this.grown !== 1) merged.scale(this.grown, this.grown, this.grown);
      merged.computeBoundingSphere();
      // every kit mesh carries the occlusion attribute (zero where none was baked), so the metal shader can read it
      if (!merged.attributes.kitOcc) merged.setAttribute('kitOcc', new BufferAttribute(new Float32Array(merged.attributes.position!.count), 1));
      // each flat plate's projection axis, so the plating takes one read there (PLATE_READ)
      merged.setAttribute('kitAx', new BufferAttribute(plateAxes(merged), 1));
      if ((mat as MeshStandardMaterial).isMeshStandardMaterial) (mat as MeshStandardMaterial).defines = { ...(mat as MeshStandardMaterial).defines, USE_KITOCC: '', USE_KITAX: '' };
      // a material that turns parts (spinShader) is shared by hulls that have none: those read a zero rate
      if (mat.userData.kitSpin) {
        if (!merged.attributes.kitSpin) merged.setAttribute('kitSpin', new BufferAttribute(new Float32Array(merged.attributes.position!.count), 1));
        mat.defines = { ...mat.defines, USE_KITSPIN: '' };
      }
      const mesh = new Mesh(merged, mat);
      mesh.name = key;
      g.add(mesh);
    }
    return g;
  }
}

export function seeded(seed: number): () => number {
  return rand(seed);
}

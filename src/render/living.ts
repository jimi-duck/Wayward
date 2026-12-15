import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, MeshPhysicalMaterial, Vector3 } from 'three';
import { GROWTH_TIME } from './growth';
import type { V3 } from './kit';

// ── living hulls ──────────────────────────────────────────────────────────
// The Thren's ships are grown, not built. A body is a shell of overlapping
// ribs, like a lobster's tail or a beetle's back: each rib rises from a
// seam, crests pale as bone and drops sharp to the next seam. The seams
// glow from inside, brighter on the belly, and a slow beat runs along them
// nose to tail. Fins are membranes stretched on bone spokes; prongs and
// mandibles are ribbed tendrils. Cyrite crystal still grows out of them
// (hulls.ts), because the Thren follow the Cyrite.
//
// Every builder returns plain geometry with position, normal, uv and the
// kit's `wear` attribute, whose x the flesh shader reads as how deep in a
// seam a point lies (0 on a crest, 1 at the bottom of a seam).

const UP = new Vector3(0, 1, 0), SIDE = new Vector3(0, 0, 1);

export interface RibOptions {
  /** How many ribs along the length. */
  ribs: number;
  /** Sides round the tube. */
  radial?: number;
  /** Height over width of the section (a body is flatter than it is wide). */
  squash?: number;
  /** A dorsal keel: extra height along the top, in model units at full radius. */
  ridge?: number;
  /** How far a seam cuts in, as a share of the radius. */
  depth?: number;
  /** Rings per rib: more is smoother. */
  steps?: number;
  /** How much the seams glow, 0 to 1 (a bone spur glows less than a body). */
  glow?: number;
}

/**
 * A ribbed tube along a path, `rad(t)` its radius from tail (t 0) to tip (t 1). The section's height runs along the
 * model's up wherever it can, so a body squashed flat stays flat however its path bends.
 */
export function ribTube(path: V3[], rad: (t: number) => number, o: RibOptions): BufferGeometry {
  const radial = o.radial ?? 12, squash = o.squash ?? 1, ridge = o.ridge ?? 0, depth = o.depth ?? 0.18, steps = o.steps ?? 6, glow = o.glow ?? 1;
  const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)), false, 'centripetal');
  const rings = o.ribs * steps + 1;
  const pos: number[] = [], wear: number[] = [], uv: number[] = [];
  const P = new Vector3(), T = new Vector3(), S = new Vector3(), U = new Vector3();
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T).normalize();
    S.crossVectors(T, Math.abs(T.dot(UP)) > 0.95 ? SIDE : UP).normalize();
    U.crossVectors(S, T).normalize();
    // the rib: a seam at p 0, a slow rise to a crest near p 0.85, a sharp fall back into the next seam
    const p = (t * o.ribs) % 1, ends = i === 0 || i === rings - 1;
    const rise = p < 0.85 ? Math.sin((p / 0.85) * Math.PI * 0.5) : 1 - (p - 0.85) / 0.15 * 0.85;
    const seam = Math.max(0, 1 - p / 0.16) + Math.max(0, (p - 0.93) / 0.07);
    const r = ends ? 0 : rad(t) * (1 - depth + depth * rise);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const top = Math.max(0, s), keel = ridge * top * top * top * top * top * top * (r / Math.max(1e-3, rad(t) || 1));
      const y = s * r * squash + keel, z = c * r;
      pos.push(P.x + S.x * z + U.x * y, P.y + S.y * z + U.y * y, P.z + S.z * z + U.z * y);
      wear.push(Math.min(1, seam) * glow, 0);
      uv.push(j / radial, t);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i + 1 < rings; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return finish(pos, uv, wear, idx);
}

/**
 * A membrane on bone spokes: a fan from `root` to each tip in turn, the skin between two spokes scalloped in toward
 * the root (a bat's wing, a ray's fin). The spokes stand proud as ridges; the skin between is thin and lit faintly.
 */
export function membrane(root: V3, tips: V3[], o: { scallop?: number; ridge?: number; glow?: number } = {}): BufferGeometry {
  const scallop = o.scallop ?? 0.22, ridge = o.ridge ?? 0.025, glow = o.glow ?? 0.45;
  const R = new Vector3(...root), A = new Vector3(), B = new Vector3(), N = new Vector3(), Q = new Vector3();
  const pos: number[] = [], wear: number[] = [], uv: number[] = [], idx: number[] = [];
  const across = 5, out = 7;
  for (let s = 0; s + 1 < tips.length; s++) {
    A.set(...tips[s]!).sub(R); B.set(...tips[s + 1]!).sub(R);
    N.crossVectors(A, B).normalize();
    if (N.y < 0) N.negate();
    const base = pos.length / 3;
    for (let i = 0; i <= across; i++) {
      const u = i / across, web = Math.sin(Math.PI * u);
      for (let j = 0; j <= out; j++) {
        const v = j / out;
        Q.copy(A).lerp(B, u).multiplyScalar(v * (1 - scallop * web * v * v)).add(R);
        // a spoke is a ridge: it stands up out of the skin and is bone, not seam
        const spoke = 1 - Math.min(1, Math.min(u, 1 - u) * across * 0.9);
        Q.addScaledVector(N, ridge * spoke * (1 - v * 0.7) - 0.01 * web * v);
        pos.push(Q.x, Q.y, Q.z);
        wear.push((1 - spoke) * glow * (0.4 + 0.6 * v), 0);
        uv.push(u, v);
      }
    }
    for (let i = 0; i < across; i++) for (let j = 0; j < out; j++) {
      const a = base + i * (out + 1) + j, b = a + out + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return finish(pos, uv, wear, idx);
}

/**
 * A wing case (elytron) or a shield (pronotum): a patch of an ellipsoid round `c` with semi-axes `ax` (length, height,
 * width), one side of the midline (`sd` ±1). `s0..s1` is how much of its length it covers (-1 tail to 1 nose), `phi`
 * how far it wraps down from the top. Fine ridges run along it (striae), the rim is a lit seam, and the whole case can
 * be raised off the body about the midline hinge by `open` radians, as a beetle lifts its cases to fly.
 */
export function shell(c: V3, ax: V3, sd: number, o: { s0?: number; s1?: number; phi?: number; gap?: number; striae?: number; open?: number; tip?: number } = {}): BufferGeometry {
  const s0 = o.s0 ?? -1, s1 = o.s1 ?? 0.75, phiMax = o.phi ?? 1.75, gap = o.gap ?? 0.04, striae = o.striae ?? 9, open = o.open ?? 0, tip = o.tip ?? 0.7;
  const along = 22, round = Math.max(14, striae * 3);
  const pos: number[] = [], wear: number[] = [], uv: number[] = [], idx: number[] = [];
  const ca = Math.cos(open), sa = Math.sin(open);
  for (let i = 0; i <= along; i++) {
    const s = s0 + (s1 - s0) * (i / along);
    // a case narrows to a rounded point at the tail; a shield stays full
    const rho = Math.sqrt(Math.max(0, 1 - s * s)) ** (s < 0 ? tip : 0.5);
    for (let j = 0; j <= round; j++) {
      const f = j / round, phi = gap + (phiMax - gap) * f;
      // the striae are real grooves, so the light catches them: each ridge stands a hair proud of the case
      const ridge = Math.abs(Math.sin(f * Math.PI * striae)), groove = striae > 0 ? (1 - ridge) * (1 - ridge) : 0, rr = rho * (1 - 0.022 * groove);
      let y = ax[1] * rr * Math.cos(phi), z = sd * ax[2] * rr * Math.sin(phi);
      // the hinge: raise the case about the midline at the top of the body
      const yy = y - ax[1] * rho, az = Math.abs(z);
      y = yy * ca + az * sa + ax[1] * rho; z = sd * (az * ca - yy * sa);
      pos.push(c[0] + ax[0] * s, c[1] + y, c[2] + z);
      const rim = Math.max(0, (f - 0.9) / 0.1), suture = Math.max(0, 1 - f / 0.06);
      wear.push(Math.min(1, groove * 0.3 + rim * 0.9 + suture * 0.5), 0);
      uv.push(f, i / along);
    }
  }
  for (let i = 0; i < along; i++) for (let j = 0; j < round; j++) {
    const a = i * (round + 1) + j, b = a + round + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return finish(pos, uv, wear, idx);
}

/**
 * A jointed limb through `pts` (hip, knee, ankle, foot...), each segment a little swollen in its middle and pinched at
 * the joints, the joints lit faintly where the plates part.
 */
export function limb(pts: V3[], r0: number, r1: number): BufferGeometry {
  const n = pts.length - 1;
  const rad = (t: number): number => {
    const seg = Math.min(n - 1, Math.floor(t * n)), f = t * n - seg, r = r0 + (r1 - r0) * (seg / n);
    return r * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, f))));
  };
  // a straight run between joints: the path repeats each joint so the curve does not round the knee off
  const path: V3[] = [];
  pts.forEach((p, i) => {
    if (i > 0 && i < pts.length - 1) {
      const a = pts[i - 1]!, b = pts[i + 1]!;
      path.push([p[0] + (a[0] - p[0]) * 0.04, p[1] + (a[1] - p[1]) * 0.04, p[2] + (a[2] - p[2]) * 0.04], p, [p[0] + (b[0] - p[0]) * 0.04, p[1] + (b[1] - p[1]) * 0.04, p[2] + (b[2] - p[2]) * 0.04]);
    } else path.push(p);
  });
  return ribTube(path, (t) => Math.max(0.004, rad(t)), { ribs: n, radial: 6, steps: 6, depth: 0.3, glow: 0.35 });
}

function finish(pos: number[], uv: number[], wear: number[], idx: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('wear', new BufferAttribute(new Float32Array(wear), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The colours of a living hull: crest bone, seam dark, and the light in the seams. */
const CREST = new Color(0x3a3644), SEAM = new Color(0x060507), VEIN = new Color(2.6, 0.45, 2.5);

/**
 * Flesh: a wet dark shell. Crests are pale and glossy, seams dark and rough and lit from inside, a slow beat running
 * along them nose to tail. A class, so a cloaking hull's `clone()` keeps the shader.
 */
export class FleshMaterial extends MeshPhysicalMaterial {
  constructor() {
    // a beetle's shell: its colour is mostly the thin film on it, green to violet to bronze as it turns to the light
    super({
      color: 0xffffff, roughness: 0.34, metalness: 0.05, envMapIntensity: 1.8, side: DoubleSide,
      iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [220, 780], clearcoat: 0.6, clearcoatRoughness: 0.2,
    });
    this.onBeforeCompile = (sh) => {
      sh.uniforms.uCrest = { value: CREST };
      sh.uniforms.uSeam = { value: SEAM };
      sh.uniforms.uVein = { value: VEIN };
      sh.uniforms.uTime = GROWTH_TIME;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 wear; uniform float uTime; varying float vSeam; varying float vUnder; varying float vBeat; varying vec3 vFleshP;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vSeam = clamp(wear.x, 0.0, 1.0); vFleshP = position;
          vUnder = clamp(0.5 - normal.y * 0.5, 0.0, 1.0);
          vBeat = 0.55 + 0.45 * sin(uTime * 1.7 - position.x * 4.0);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uCrest; uniform vec3 uSeam; uniform vec3 uVein; varying float vSeam; varying float vUnder; varying float vBeat; varying vec3 vFleshP;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float sk = smoothstep(0.05, 0.7, vSeam);
          // mottling: the shell is not one colour, it is blotched like a beetle's back
          float mot = sin(vFleshP.x * 23.0 + sin(vFleshP.z * 17.0) * 2.0) * sin(vFleshP.z * 19.0 + vFleshP.y * 13.0);
          diffuseColor.rgb = mix(uCrest * (0.8 + 0.25 * mot), uSeam, sk);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.22, 0.6, sk);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float s2 = vSeam * vSeam, lit = s2 * s2 * s2;
          totalEmissiveRadiance += uVein * lit * (0.35 + 0.65 * vUnder) * vBeat * 0.3;`);
    };
    this.customProgramCacheKey = () => 'thren-flesh';
  }
}

import { AdditiveBlending, Color, FrontSide, Group, ShaderMaterial, type Material, type Scene } from 'three';
import { designFor } from './hulls';
import { ALIEN_TYPES, type AlienKind, type Faction } from '../sim/enemies';
import type { EchoPose } from '../sim/echo';
import { ECHO_SCALE } from '../content/echoes';

// ── an echo: the night the gates closed, played back in the world (sim/echo.ts) ──
// The recorded hulls are drawn in one ghost light: their own lines, but only
// as a rim of pale teal where the surface turns away, a faint fill, and a slow
// scan running down them. No lamps, no drives, no shadow: a memory, not a ship.
// Additive and never written to depth, so it never hides what is real.

const GHOST = new Color(0.42, 0.86, 1.0);

function ghostMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'echo-ghost',
    uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 }, uColor: { value: GHOST } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        vY = wp.x * 0.35 + wp.z * 0.35;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha; uniform float uTime; uniform vec3 uColor;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        // a slow scan band, and a faint fine line pattern under it: an old recording
        float band = smoothstep(0.0, 0.08, 0.08 - abs(fract(vY * 0.05 - uTime * 0.18) - 0.5));
        float lines = 0.75 + 0.25 * step(0.5, fract(gl_FragCoord.y * 0.25));
        float a = (0.08 + 0.8 * rim + 0.4 * band) * lines * uAlpha;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: FrontSide,
  });
}

export class EchoView {
  private root = new Group();
  private mat = ghostMaterial();
  private hulls = new Map<string, Group>();
  private live: Group[] = [];
  private time = 0;

  constructor(scene: Scene) {
    this.root.name = 'echo';
    this.root.visible = false;
    scene.add(this.root);
  }

  /** A recorded hull of one kind, built once and cloned (every key of its kit in the ghost light; no lamps). */
  private model(kind: AlienKind, faction: Faction): Group {
    const id = `${kind}:${faction}`;
    let g = this.hulls.get(id);
    if (!g) {
      const design = designFor(kind, faction);
      const mats = new Proxy({} as Record<string, Material>, { get: (_, k) => (k === 'lamp' || k === 'glow' ? undefined : this.mat) });
      g = design ? design.k.build(mats) : new Group();
      this.hulls.set(id, g);
    }
    return g.clone();
  }

  update(poses: EchoPose[] | null, dt: number): void {
    this.time += dt;
    if (!poses) {
      if (this.live.length) { for (const g of this.live) this.root.remove(g); this.live = []; }
      this.root.visible = false;
      return;
    }
    if (this.live.length !== poses.length) {
      for (const g of this.live) this.root.remove(g);
      this.live = poses.map((p) => { const g = this.model(p.kind, p.faction); g.scale.setScalar(ALIEN_TYPES[p.kind].r * ECHO_SCALE); this.root.add(g); return g; });
    }
    poses.forEach((p, i) => {
      const g = this.live[i]!;
      g.position.set(p.x, 0, p.z);
      g.rotation.set(0, p.face, 0);
    });
    this.mat.uniforms.uAlpha!.value = poses[0]?.alpha ?? 0;
    this.mat.uniforms.uTime!.value = this.time;
    this.root.visible = true;
  }
}

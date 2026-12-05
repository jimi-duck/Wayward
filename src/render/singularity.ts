import { Color, CustomBlending, DoubleSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, type Texture } from 'three';

// ── the singularity ────────────────────────────────────────────────────────
// A black hole as the telescopes and the films picture it, drawn as one camera-facing quad and one shader.
//
// Every pixel traces its ray past the hole (a few dozen bent steps in units of the horizon, Schwarzschild's
// bending, not a picture of it), so the disc shows as it does in the renders: the near half in front, the far
// half lifted over the top of the shadow and folded under the bottom, a thin second image hugging the rim,
// the approaching side brighter (Doppler beaming). Where a ray gets away, it reads the sky's own bake at the
// place the bent ray would have come from, so the nebula itself is smeared into an Einstein ring round the hole.
// The bake is the equirectangular sky the dome draws (SKY_MAP, set by environment.ts), so lensing costs one
// texture read, not a scene grab. The horizon is premultiplied black and eats the stars behind it.
//
// Cost: the march runs only on the quad (a rare sky landmark), 48 steps (28 on Phone and Low).

/** The sky's bake, for the lensed background (environment.ts sets it with each sky). */
export const SKY_MAP: { value: Texture | null } = { value: null };
/** The dome's brightness (a nebula closing in dims it): the dome's own uniform, so the lensed sky matches it. */
export const SKY_LEVEL = { value: 1 };
/** Steps of the march: 48, or 28 on Phone and Low (environment.ts setDetail). */
export const HOLE_STEPS = { value: 48 };

const VERT = /* glsl */ `
  uniform float uSize;
  varying vec2 vUv;
  varying vec3 vC;
  void main() {
    vUv = position.xy;
    vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vC = c.xyz;
    gl_Position = projectionMatrix * (c + vec4(position.xy * uSize, 0.0, 0.0));
  }
`;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uTint;
  uniform float uTilt;
  uniform float uSpin;
  uniform float uSize;
  uniform float uLevel;
  uniform sampler2D uSky;
  varying vec2 vUv;
  varying vec3 vC;
  // the shadow's radius on the quad (quad units, 1 = its half-width), and the same in units of the horizon (Rs = 1):
  // the shadow of a Schwarzschild hole is 3*sqrt(3)/2 = 2.6 horizons across
  const float RH = 0.2;
  const float K = 2.598 / RH;
  const float DIN = 3.0, DOUT = 11.5;
  uniform int uSteps;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  vec2 eq(vec3 d) { return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }

  /** The disc where a ray crosses it: x the light (premultiplied), w how much it hides behind it. */
  vec4 disc(vec3 p, vec3 dir, vec3 N, vec3 T1, vec3 T2) {
    float r = length(p);
    if (r < DIN * 0.92 || r > DOUT) return vec4(0.0);
    float t = clamp((r - DIN) / (DOUT - DIN), 0.0, 1.0);
    // a sharp inner edge (the last stable orbit), thinning out to a ragged outer rim
    float body = smoothstep(0.0, 0.035, t) * pow(max(1.0 - t, 0.0), 1.25);
    float a = atan(dot(p, T2), dot(p, T1));
    // the flow: inner rings turn faster, so the streaks shear into fine spirals
    float sw = a + uTime * uSpin * 3.0 / pow(r / DIN, 1.5);
    vec2 cs = vec2(cos(sw), sin(sw));
    float lanes = vnoise(vec2(r * 7.0, 0.0) + cs * 1.5);
    float n = vnoise(cs * 6.0 + r * 2.4) * 0.5 + vnoise(cs * 17.0 + r * 6.5) * 0.3 + vnoise(cs * 41.0 + r * 15.0) * 0.2;
    float streak = (0.45 + 0.85 * n) * (0.55 + 0.75 * lanes);
    // Doppler beaming: the side swinging toward the eye is brighter and whiter, the side going away dimmer and warmer
    vec3 vel = normalize(cross(N, p)) * sqrt(0.5 / r);
    float g = 1.0 / max(0.25, 1.0 + dot(vel, dir) * 1.4);
    float beam = g * g * g;
    vec3 white = vec3(1.7, 1.55, 1.35), gold = vec3(1.45, 0.92, 0.42), outer = mix(vec3(0.8, 0.42, 0.16), uTint, 0.45);
    vec3 col = mix(white, gold, smoothstep(0.0, 0.3, t));
    col = mix(col, outer, smoothstep(0.25, 0.9, t));
    col = mix(col * vec3(1.05, 0.85, 0.7), col * vec3(0.92, 1.0, 1.12), clamp(g - 0.5, 0.0, 1.0));
    // clumps: the gas is not an even sheet, it gathers in arcs and thins between them
    float clump = smoothstep(0.25, 0.75, vnoise(vec2(sw * 2.0, r * 0.9) + 3.7));
    float k = body * streak * (0.55 + 0.6 * clump);
    return vec4(col * k * min(beam, 2.4) * 0.62, clamp(k * 1.4, 0.0, 0.94));
  }

  void main() {
    vec2 p = vUv;
    float rq = length(p);
    float edge = 1.0 - smoothstep(0.78, 1.0, rq);
    if (edge <= 0.0) discard;

    // the disc's frame: tilted toward the eye by uTilt (the sine of how far above its plane we look)
    float se = clamp(uTilt, 0.05, 0.95), ce = sqrt(1.0 - se * se);
    vec3 N = vec3(0.0, ce, -se);
    vec3 T1 = vec3(1.0, 0.0, 0.0), T2 = cross(N, T1);

    // the ray, in horizon units: from far in front of the hole, straight in along +z
    vec3 pos = vec3(p * K, -16.0);
    vec3 dir = vec3(0.0, 0.0, 1.0);
    vec3 hv = cross(pos, dir);
    float h2 = dot(hv, hv);
    vec3 light = vec3(0.0);
    float cover = 0.0;
    // a ray that passes closer than the critical impact parameter (3*sqrt(3)/2 horizons) falls in: the shadow
    float caught = step(h2, 6.75);
    float side = dot(pos, N);
    for (int i = 0; i < 48; i++) {
      if (i >= uSteps) break;
      float r = length(pos);
      if (r < 1.0) break;
      if (r > 18.0 && dot(pos, dir) > 0.0) break;
      // smaller steps close in, where the bending is sharp
      float dt = clamp(0.25 * r - 0.2, 0.1, 3.0);
      vec3 acc = -1.5 * h2 * pos / pow(r, 5.0);
      vec3 np = pos + dir * dt + 0.5 * acc * dt * dt;
      dir = normalize(dir + acc * dt);
      float ns = dot(np, N);
      if (ns * side < 0.0 && cover < 0.98) {
        // crossed the disc's plane: the point where it crossed, by the share of the step on each side
        vec3 hit = mix(pos, np, side / (side - ns));
        vec4 d = disc(hit, dir, N, T1, T2);
        light += d.rgb * (1.0 - cover);
        cover += d.a * (1.0 - cover);
      }
      side = ns;
      pos = np;
    }
    // a thin photon ring, the light that went round once before it got away
    float rb = rq / RH;
    float rr = (rb - 1.02) / 0.025;
    light += vec3(1.6, 1.42, 1.2) * exp(-rr * rr) * 0.5 * (1.0 - cover) * (1.0 - caught);

    // the sky behind, bent: a thin lens of Einstein radius rE on the quad, fading to no bend at its edge, read from the bake
    // at the bent place, so the nebula's own light is pulled round into a ring
    float rE = 1.35 * RH;
    float bend = rE * rE / max(rq, 1e-3) * (1.0 - smoothstep(0.45, 0.95, rq));
    vec2 src = p - normalize(p + 1e-5) * bend;
    vec3 wdir = normalize((vC + vec3(src * uSize, 0.0)) * mat3(viewMatrix));
    vec3 sky = texture2D(uSky, eq(wdir)).rgb * uLevel;
    // the lensed sky brightens toward the ring (more of the sky's light is focused there)
    sky *= 1.0 + 0.5 * exp(-(rq - rE) * (rq - rE) / 0.0049) * step(rE, rq);
    // stars behind it, bent: a procedural field read at the bent place, stretched along the ring and brightest near it
    if (rq > rE && rq < 0.82) {
      vec2 nn = p / rq, tt = vec2(-nn.y, nn.x);
      vec2 ps = nn * (rq - rE * rE / rq);
      float cell = 0.03;
      vec2 ci = floor(ps / cell), cf = fract(ps / cell);
      float h = hash(ci), hb = hash(ci + 7.3), hc = hash(ci + 19.1);
      if (h > 0.9) {
        vec2 sp = vec2(0.25 + 0.5 * hb, 0.25 + 0.5 * hc);
        vec2 dd = (cf - sp) * cell;
        float stretch = 1.0 + 2.2 * pow(rE / rq, 3.0);
        float dt = dot(dd, tt) / stretch, dn = dot(dd, nn);
        float star = exp(-(dt * dt + dn * dn) / (0.0028 * 0.0028));
        float mag = clamp(rE / (rq - rE * 0.7), 1.0, 3.2);
        sky += mix(vec3(0.8, 0.9, 1.3), vec3(1.3, 1.1, 0.9), hc) * star * mag * 0.3 * smoothstep(0.82, 0.42, rq) * (0.5 + hb);
      }
    }
    // the lensed sky replaces the dome's only where it is bent; at the quad's edge it is the dome's own
    float lensA = 1.0 - smoothstep(0.5, 0.9, rq);
    vec3 back = caught > 0.5 ? vec3(0.0) : sky * lensA;
    float backA = caught > 0.5 ? 1.0 : lensA;
    // a faint warm glow round it all, so its edge is never a cut
    light += mix(vec3(0.9, 0.55, 0.25), uTint, 0.5) * 0.035 * exp(-rb * rb / 9.0) * (1.0 - cover) * (1.0 - caught);
    vec3 col = light + back * (1.0 - cover);
    float alpha = cover + backA * (1.0 - cover);
    gl_FragColor = vec4(col * edge, alpha * edge);
  }
`;

/**
 * One camera-facing singularity: `horizon` is the shadow's radius in world units. `tint` is the outer disc's colour
 * (HDR, kept low; the inner disc is always white-gold, as hot gas is). `tilt` is the sine of the view above the disc.
 */
export function singularity(horizon: number, tint: Color = new Color(0.9, 0.45, 1.5), tilt = 0.3): Mesh {
  const material = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uSize: { value: horizon / 0.2 }, uTime: { value: 0 }, uTint: { value: tint }, uTilt: { value: tilt }, uSpin: { value: 0.35 },
      uSky: SKY_MAP, uLevel: SKY_LEVEL, uSteps: HOLE_STEPS,
    },
    transparent: true, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.onBeforeRender = () => { material.uniforms.uTime!.value = performance.now() / 1000; };
  return mesh;
}

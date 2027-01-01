import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, FogExp2,
  Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh,
  Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, type Camera, type Object3D, type Texture, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { setGasLight } from './gas';
import { MidGas } from './midgas';
import { Belt } from './belt';
import { loadPlate, plateNow, plateUrl } from './plates';
import { bakeSky, detailTile, repaintDetailTile, dirOf, FarBodies, Parallax, skyFor, SUN_AZ, SUN_EL, type Sky } from './sky';
import { Starfield } from './starfield';
import { Phenomena } from './phenomena';
import { HOLE_STEPS, SKY_LEVEL, SKY_MAP } from './singularity';
import { Depth } from './depth';
import { WORLD_RIM } from './kit';
import { ROCK_BIO, ROCK_REGION, ROCK_SHAPE_SET } from './rocks';
import { signatureFor } from './signature';
import { SkyReflections } from './reflect';

// ── deep space ────────────────────────────────────────────────────────────
// No grid and no floor: just the dark. Back to front: the sky (render/sky.ts:
// a painted backdrop of galactic band and nebulae, a planet and a bright
// star, all picked per system), three layers of resolved stars at infinity,
// wisps and debris that slide past at their own depth, and space dust that
// streaks with the ship's speed. Fog is a cool
// steel haze: a hull 150 units out is still a silhouette with engines lit,
// and rock fades into the haze with distance instead of staying a cut-out.
//
// Lights: a hard warm key from high on the left (the reference's sun), a
// faint cold fill, and a dim rim from behind. Metal reflects the system's
// own sky, with the sun as a hot spot where the key light is (reflect.ts).

/** The distance haze: a dark, cool steel grey, so far rock fades up out of the dark instead of staying a cut-out. */
const HAZE = new Color('#25323f');
const FOG_BASE = 0.0072;
const INK = new Color('#cfd6e0');
const WHITE_LIGHT = new Color(1, 1, 1);
/** How much the cloud falls away in the middle of the picture, round the ship (0 none, 1 the full calm). */
const CENTRE_CALM = 1;
const NEBULA = new Color('#1b0e28');
const DUST_BOX = 130;
/** Speed (units/s) where the dust starts to streak; the hauler's top speed is about 39. */
const DUST_FAST = 20;
const KEY_TINT = new Color();
const GAS_SKY = new Color();
const RIM_COLOUR = new Color(0x7f9cc8), FIGHT_TINT = new Color();
/** The sun's warmth on the key light, and the sky's cool second colour on the rim behind. */
const SUN_WARM = new Color(1, 0.84, 0.66), COOL = new Color(0.45, 0.85, 0.95);
const RIM_BASE = 1.5, RIM_FIGHT = 2.6;
const HEMI_SKY = new Color(0x56607a);
/** The bounce's strength: low, so the night side of a rock or a hull stays deep. */
const HEMI = 0.24;
/** The star's key light: hard and bright, so lit faces and edges glint against the dark. */
const KEY = 6.2;
/** Each layer's slide against the ship's travel is a sine of the distance: this many units to the cycle (starfield.ts). */
const SLIDE = 4000;
/** The cloud's slide (radians of sky) and the far worlds' (units at their own distance), at the sine's top. */
const CLOUD_SLIDE = 0.07, WORLD_SLIDE = 0.06;

export class Environment {
  private readonly skyRim = new Color();
  private readonly focusV = new Vector3();
  /** The key light's colour (the sun's) and the rim's (the sky's second colour, cooled), for this sky. */
  private readonly sunCol = new Color(0.94, 0.92, 0.89);
  private readonly rimCol = RIM_COLOUR.clone();
  /** The system's colour mood for the grade (render/post.ts): its main colour lifts the shadows, its sun warms the lights. */
  readonly mood = { shadow: new Color(), light: new Color(1, 1, 1) };
  /** A faint wash of the sky's own colour in the distance haze. */
  private readonly haze = new Color();
  readonly group = new Group();
  private readonly stars = new Group();
  private readonly dustBase: Float32Array;
  private readonly dustPos: BufferAttribute;
  private readonly dustCol: BufferAttribute;
  /** Each mote's own glint beat and base brightness. */
  private readonly dustBeat: Float32Array;
  private readonly sunV = dirOf(SUN_AZ, SUN_EL);
  /** The dust's colour: the sun's, so the motes read as sunlit; brighter at speed. */
  private readonly dustMat: LineBasicMaterial;
  private readonly rim: DirectionalLight;
  private fightK = 0;
  /** The haze's thickness for this system's setting (content/skies.ts). */
  private fogK = 1;
  /** A pulsar's beam passing (0 most of the time): added to the rim light. */
  private pulse = 0;
  private readonly key: DirectionalLight;
  private readonly field = new Starfield();
  /** The sky's rare and passing things: a hole, a rift, a storm cell, shooting stars, far flashes, far traffic. */
  readonly phenomena = new Phenomena();
  /** Near stars at a real distance, and the odd rock past the lens (render/depth.ts). */
  private readonly depth = new Depth();
  private readonly hemi: HemisphereLight;
  /** Reduced motion holds the stars' twinkle and the gas still. */
  motion = true;
  private t = 0;
  private readonly fwd = new Vector3();
  private readonly scene: Scene;
  private readonly fog: FogExp2;
  private readonly parallax = new Parallax();
  private far: FarBodies | null = null;
  /** Race (thinFar): the far sky in fewer draws, kept through a change of sky. */
  private lean = false;
  private sky: Sky | null = null;
  private heroAim = typeof location !== 'undefined' && new URLSearchParams(location.search).has('hero');
  private baked: WebGLRenderTarget | null = null;
  /** What metal reflects: this sky, rebuilt with each bake. */
  private readonly reflect: SkyReflections;
  private readonly dome: ShaderMaterial;
  /** The phone readout's switches (ui/perf.ts): the nebula dome; the stars, far worlds, sun, deep and dust. */
  readonly probe: { sky: Object3D[]; far: Object3D[] };

  /** Banks of gas and dust in the middle distance (midgas.ts). */
  private readonly mid = new MidGas();
  /** Rubble streams, their dust and ice glitter in a rock field (belt.ts; the sector drives it, it knows the rock). */
  readonly belt = new Belt();

  constructor(scene: Scene, private readonly renderer: WebGLRenderer) {
    this.scene = scene;
    scene.add(this.mid.group, this.belt.group);
    // The sky is drawn on a dome with one material for the page's life. As scene.background three
    // would turn each new sky into a cube map through a throwaway program, linked again every system.
    this.dome = new ShaderMaterial({
      uniforms: { uMap: { value: null as Texture | null }, uDetail: { value: null as Texture | null }, uLevel: SKY_LEVEL, uTime: { value: 0 }, uShift: { value: new Vector3() }, uFocus: { value: new Vector3(0.5, 0.4, 1) }, uRes: { value: new Vector2(1, 1) }, uSunD: { value: dirOf(SUN_AZ, SUN_EL) }, uSunC: { value: new Color(1, 0.9, 0.8) } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position.z = gl_Position.w * 0.99999;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap, uDetail; uniform float uLevel, uTime; uniform vec3 uShift, uFocus, uSunD, uSunC; uniform vec2 uRes; varying vec3 vDir;
        vec2 eq(vec3 d) { return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
        void main() {
          // the cloud sits far off: the ship's travel slides it a hair (uShift), so it is never quite pinned to the glass
          vec2 uv = eq(normalize(normalize(vDir) + uShift));
          vec3 col = texture2D(uMap, uv).rgb;
          #ifdef DETAIL
          // fine wisps laid over the cloud at two scales and slid slowly, each blending between two fields: the gas thins, folds and brightens without ever repeating
          float lum = dot(col, vec3(0.3, 0.5, 0.2));
          float on = smoothstep(0.012, 0.1, lum);
          vec3 a = texture2D(uDetail, uv * vec2(5.0, 2.5) + uTime * vec2(0.0042, 0.0016)).rgb;
          vec3 b = texture2D(uDetail, uv * vec2(11.0, 5.5) - uTime * vec2(0.0031, 0.0021) + 0.37).rgb;
          float f = mix(a.r, a.g, 0.5 + 0.5 * sin(uTime * 0.06));
          float g = mix(b.g, b.b, 0.5 + 0.5 * sin(uTime * 0.045 + 2.0));
          // the finer field leads and the swing is gentle: broad soft blotches over the cloud read as blur (owner 2026-12-15)
          float wisps = f * 0.35 + g * 0.75;
          col *= mix(1.0, 0.72 + wisps * 0.5, on);
          col += col * pow(wisps, 4.0) * 0.5 * on;
          #endif
          // the sun warms the gas round it: the cloud near it lit warmer, and a wide soft wash of its colour
          float sd = max(dot(normalize(vDir), uSunD), 0.0);
          col = mix(col, col * (0.5 + uSunC), pow(sd, 6.0) * 0.6);
          col += uSunC * (pow(sd, 18.0) * 0.1 + pow(sd, 4.0) * 0.02);
          // the middle of the picture is the ship's: the cloud falls away round her (uFocus: where she is on screen, and how
          // much to calm it) and keeps its colour toward the edges, so the hull, the hulls round her and the HUD read first
          vec2 p = gl_FragCoord.xy / uRes - uFocus.xy;
          p.x *= uRes.x / uRes.y;
          float calm = mix(1.0, smoothstep(0.08, 0.72, length(p * vec2(0.8, 1.15))), uFocus.z);
          col *= 0.14 + 0.86 * calm;
          gl_FragColor = vec4(col * uLevel, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: BackSide, depthWrite: false, fog: false,
    });
    const dome = new Mesh(new SphereGeometry(50, 32, 16), this.dome);
    // last of the solid things, so a pixel already covered by a rock or a hull fails the depth test and the sky's
    // shader never runs there (it sits at the far plane); the see-through things still draw over it after
    dome.renderOrder = 1000;
    dome.frustumCulled = false;
    this.group.add(dome);
    this.fog = new FogExp2(HAZE.getHex(), FOG_BASE);
    scene.fog = this.fog;
    this.reflect = new SkyReflections(renderer);

    this.stars.add(this.field.group, this.phenomena.group);
    this.group.add(this.stars, this.depth.group);

    const N = 300;
    this.dustBase = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      this.dustBase[i * 3] = Math.random() * DUST_BOX;
      this.dustBase[i * 3 + 1] = -12 + Math.random() * 22;
      this.dustBase[i * 3 + 2] = Math.random() * DUST_BOX;
    }
    const g = new BufferGeometry();
    this.dustPos = new BufferAttribute(new Float32Array(N * 6), 3);
    g.setAttribute('position', this.dustPos);
    const col = new Float32Array(N * 6);
    this.dustBeat = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const b = 0.1 + Math.random() * 0.25;
      this.dustBeat[i * 2] = b;
      this.dustBeat[i * 2 + 1] = Math.random() * 6.28;
      // the head of each mote catches the light, the tail fades: a faint streak at speed
      col.set([b, b, b, 0, 0, 0], i * 6);
    }
    this.dustCol = new BufferAttribute(col, 3);
    g.setAttribute('color', this.dustCol);
    this.dustMat = new LineBasicMaterial({ color: INK, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false });
    const dust = new LineSegments(g, this.dustMat);
    dust.frustumCulled = false;
    this.group.add(dust);
    this.probe = { sky: [dome], far: [this.stars, this.depth.group, this.parallax.group, dust] };

    this.key = new DirectionalLight(0xf0ebe4, KEY);
    // the sun's shadow covers only the ship's neighbourhood: rocks darken the hull and each other close in
    const cam = this.key.shadow.camera;
    cam.left = cam.bottom = -SHADOW_REACH;
    cam.right = cam.top = SHADOW_REACH;
    cam.near = 20;
    cam.far = 130;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.06;
    this.key.shadow.radius = 2;
    this.rim = new DirectionalLight(RIM_COLOUR, RIM_BASE);
    this.hemi = new HemisphereLight(HEMI_SKY.getHex(), 0x060504, HEMI);
    this.group.add(this.key, this.key.target, this.hemi, this.rim);
    this.group.add(this.parallax.group);
    scene.add(this.group);
    this.setSky(skyFor(1, 0));
    this.anchorPrograms();
  }

  /**
   * A disposed material takes its program with it once nothing else uses it,
   * so each new sky's planet, halo and ring would compile again, in play. A
   * hidden planet with every extra, kept for the page's life, holds them.
   */
  private anchorPrograms(): void {
    const sky = skyFor(1, 0), [colA, colB, atmo] = sky.neb;
    sky.planet = { kind: 0, colA, colB, atmo, size: 6, az: 0, el: -10, ring: true, moon: true };
    const proof = new FarBodies(sky, new Vector3(-44, 22, -10));
    proof.group.visible = false;
    this.stars.add(proof.group);
  }

  /**
   * A fight lifts the rim: stronger, and cooled toward the faction you are fighting (`tint`, HDR, any scale; null keeps the sky's).
   * `k` 0 to 1 is how far into the fight the view is. One directional light and a uniform: no second light.
   */
  fight(tint: Color | null, k: number): void {
    this.fightK = k;
    this.rim.intensity = RIM_BASE + (RIM_FIGHT - RIM_BASE) * k + this.pulse;
    this.rim.color.copy(this.rimCol);
    if (tint) {
      const m = Math.max(tint.r, tint.g, tint.b, 1e-3);
      this.rim.color.lerp(FIGHT_TINT.setRGB(tint.r / m, tint.g / m, tint.b / m), 0.3 * k);
    }
  }

  /** Paint the current sky's backdrop again (and the reflections taken from it), into a fresh target. `lost`: the old one went with the GPU context, so it is dropped, not freed. */
  private rebakeSky(lost = false): void {
    if (!this.sky) return;
    const old = this.baked;
    this.baked = bakeSky(this.renderer, this.sky, 4096, this.plateOf(this.sky));
    this.dome.uniforms.uMap!.value = this.baked.texture;
    SKY_MAP.value = this.baked.texture;
    this.scene.environment = this.reflect.update(this.baked.texture, this.sunCol);
    this.field.setSkyMap(this.baked.texture);
    if (!lost) old?.dispose();
  }

  /** The region's painted nebula, where the system's setting shows it (content/skies.ts). */
  private plateOf(sky: Sky): Texture | null {
    return sky.look?.plate === false ? null : plateNow(sky.palette);
  }

  /** The GPU context was lost and came back: whatever was baked once into a render target is empty, so bake it again. */
  restoreContext(): void {
    this.rebakeSky(true);
    if (this.dome.defines.DETAIL !== undefined) repaintDetailTile(this.renderer);
  }

  /** A new sky: repaint the backdrop and put up its far bodies. */
  setSky(sky: Sky): void {
    this.sky = sky;
    const old = this.baked;
    this.baked = bakeSky(this.renderer, sky, 4096, this.plateOf(sky));
    // the region's painted nebula (render/plates.ts): on its first visit it is fetched, and the sky baked again once it is in
    if (sky.look?.plate !== false && plateUrl(sky.palette) && !plateNow(sky.palette)) {
      void loadPlate(sky.palette).then((t) => { if (t && this.sky === sky) this.rebakeSky(); });
    }
    this.dome.uniforms.uMap!.value = this.baked.texture;
    SKY_MAP.value = this.baked.texture;
    old?.dispose();
    if (this.far) { this.far.group.removeFromParent(); this.far.dispose(); }
    // the planet takes its light from the key's quarter of the sky
    this.far = new FarBodies(sky, new Vector3(-44, 22, -10));
    this.stars.add(this.far.group);
    if (this.lean) this.far.mergeWorks();
    this.parallax.setSky(sky);
    this.field.setSky(sky);
    this.phenomena.setSky(sky);
    // the ambient bounce is the nebula's own colour, kept low, so the shadow sides stay dark but never a dead grey
    this.hemi.color.copy(HEMI_SKY).lerp(sky.neb[0], 0.3).lerp(sky.accent, 0.05);
    // distant rock fades into the sky's own colour, not into black
    this.haze.copy(sky.neb[0]).lerp(sky.neb[1], 0.3).multiplyScalar(0.16);
    // warm sun on one side, the sky's cool second colour on the rim behind
    // a system with its own sun (content/skies.ts) takes more of that sun's colour: an orange star warms everything, a blue one cools it
    this.sunCol.copy(SUN_WARM).lerp(sky.star, sky.look ? 0.75 : 0.4);
    this.fogK = sky.look?.near.fog ?? 1;
    this.scene.environment = this.reflect.update(this.baked.texture, this.sunCol);
    this.field.setSkyMap(this.baked.texture);
    this.dome.uniforms.uSunC!.value.copy(sky.star);
    const c2 = sky.neb[1], m = Math.max(c2.r, c2.g, c2.b, 1e-3);
    this.rimCol.setRGB(c2.r / m, c2.g / m, c2.b / m).lerp(COOL, 0.5);
    // twin suns: the second one is the rim's light, so hulls and rock carry two colours of sun
    const tw = sky.look?.twin;
    if (tw) { const tm = Math.max(tw.colour.r, tw.colour.g, tw.colour.b, 1e-3); this.rimCol.lerp(new Color(tw.colour.r / tm, tw.colour.g / tm, tw.colour.b / tm), 0.7); }
    this.rim.color.copy(this.rimCol);
    this.skyRim.copy(sky.neb[0]).lerp(sky.neb[2], 0.35).multiplyScalar(0.5);
    this.mood.shadow.copy(sky.neb[0]).lerp(sky.neb[1], 0.25).multiplyScalar(0.022);
    const s = this.sunCol, top = Math.max(s.r, s.g, s.b, 1e-3);
    this.mood.light.setRGB(s.r / top, s.g / top, s.b / top).lerp(WHITE_LIGHT, 0.82);
    WORLD_RIM.value.copy(this.skyRim);
    // gas banks: the sun's side warm, the far side in the sky's second colour
    GAS_SKY.copy(this.rimCol).lerp(sky.neb[0], 0.5).multiplyScalar(0.6);
    setGasLight(this.sunCol, GAS_SKY);
    this.mid.setSky(sky);
    this.belt.setSky(sky);
    // life on the rock: the region's one accent glow and how much of the field is grown over
    const sig = signatureFor(sky);
    ROCK_BIO.colour.value.setRGB(...sig.bio);
    ROCK_BIO.life.value = sig.life;
    ROCK_BIO.coral = sig.coral;
    // the region's stone; its stretch is held to 1.15 on the long axis, so a rock never reaches far past what it collides as
    const st = sig.stone;
    ROCK_REGION.dark.value.setRGB(...st.dark);
    ROCK_REGION.light.value.setRGB(...st.light);
    ROCK_REGION.strata.value = st.strata;
    // a giant's rings or a comet's wake rime the rock whatever the region's stone (content/skies.ts)
    ROCK_REGION.frost.value = Math.max(st.frost, sky.look?.near.frost ?? 0);
    ROCK_REGION.sheen.value = st.sheen;
    ROCK_REGION.stretch.set(...st.stretch).divideScalar(Math.max(1, Math.max(...st.stretch) / 1.15));
    ROCK_SHAPE_SET.splice(0, ROCK_SHAPE_SET.length, ...sig.shapes);
  }

  /**
   * The sector's weather: `nebula` (0 to 1) thickens the fog to a violet murk
   * and dims the sky; `flash` (0 to 1) is a lightning flash in an ion storm.
   */
  weather(nebula: number, flash: number, mood?: { fog: number; dim: number; tint: readonly [number, number, number] }): void {
    // the place the ship is in (sim/space.ts): its murk, its dimming of the sky, and its light on everything
    const fog = mood?.fog ?? 0, dim = mood?.dim ?? 0, t = mood?.tint;
    this.fog.density = FOG_BASE * this.fogK + nebula * 0.016 + fog * 0.012;
    this.fog.color.copy(HAZE).lerp(this.haze, 0.6).lerp(NEBULA, nebula);
    if (t) this.fog.color.r += t[0] * 0.3, this.fog.color.g += t[1] * 0.3, this.fog.color.b += t[2] * 0.3;
    this.dome.uniforms.uLevel!.value = (1 - nebula * 0.55) * (1 - dim * 0.5) + flash * 0.6;
    this.far?.dim(1 - nebula * 0.7);
    this.phenomena.group.visible = nebula < 0.6;
    this.parallax.dim(1 - nebula * 0.6);
    WORLD_RIM.value.copy(this.skyRim).multiplyScalar((1 + flash * 4) * (1 + this.fightK * 0.8));
    if (t) WORLD_RIM.value.r += t[0] * 0.25, WORLD_RIM.value.g += t[1] * 0.25, WORLD_RIM.value.b += t[2] * 0.25;
    this.key.intensity = KEY + flash * 9;
    this.key.color.copy(this.sunCol).lerp(FIGHT_TINT.setRGB(1, 1, 1), flash);
    if (t) this.key.color.lerp(KEY_TINT.setRGB(0.55 + t[0] * 1.6, 0.6 + t[1] * 1.6, 0.7 + t[2] * 1.6), Math.min(0.6, (t[0] + t[1] + t[2]) * 1.1));
  }

  /** Shadow map size for the tier; 0 turns the sun's shadow off. */
  setShadow(size: number): void {
    const sh = this.key.shadow;
    this.key.castShadow = size > 0;
    if (sh.mapSize.x !== size && size > 0) {
      sh.mapSize.set(size, size);
      // High's edge is the same small softness in the world at any map size (3.5 texels of a 4096 map, 1.75 of a 2048 one); a
      // smaller map keeps its own 2 texels. High drew 4096 until pass 49: three.js's filter (five turned samples, each a
      // hardware 2x2 compare) at 2048 gives the same edge, and a quarter of the map is drawn every frame.
      sh.radius = size >= 2048 ? 3.5 * size / 4096 : 2;
      sh.map?.dispose();
      sh.map = null;
    }
  }

  setPixelRatio(dpr: number): void {
    this.field.setPixelRatio(dpr);
  }

  /** Race (render/race.ts): half the far rock clusters, which ride past slowly behind a lane full of its own (every nebula wisp kept). */
  thinFar(): void {
    this.lean = true;
    this.parallax.thinRocks();
    this.far?.mergeWorks();
  }

  /** Low tier: half the stars and no wisp layer over the cloud (the detail tile is baked the first time a better tier asks). */
  setDetail(low: boolean, detail = !low): void {
    this.field.setThin(low);
    this.parallax.setThin(low);
    this.depth.setThin(low);
    this.mid.setLean(low || !detail);
    this.belt.setLean(low || !detail);
    HOLE_STEPS.value = low || !detail ? 28 : 48;
    const mat = this.dome;
    if (mat.defines.DETAIL === (detail ? '' : undefined)) return;
    if (!detail) delete mat.defines.DETAIL; else { mat.defines.DETAIL = ''; mat.uniforms.uDetail!.value = detailTile(this.renderer); }
    mat.needsUpdate = true;
  }

  /** `cy`: how high the ship flies (a race lane that climbs): the sun's shadow window and the near dust go up with it. */
  update(camera: Camera, cx: number, cz: number, vx: number, vz: number, dt: number, cy = 0): void {
    this.stars.position.copy(camera.position);
    this.parallax.update(cx, cz, dt);
    if (dt > 0) this.t = (this.t + (this.motion ? dt : 0)) % 4000;
    this.field.update(cx, cz, dt, this.motion);
    this.depth.update(camera, cx, cz, dt, this.motion);
    this.mid.update(camera, cx, cz, dt, this.motion);
    // the cloud and the far worlds slide against the ship's travel, each a sine of the distance so they never run off
    this.dome.uniforms.uTime!.value = this.t;
    // where the ship is on screen, for the calm in the middle of the cloud
    const f = this.focusV.set(cx, 0, cz).project(camera);
    this.dome.uniforms.uFocus!.value.set(f.x * 0.5 + 0.5, f.y * 0.5 + 0.5, CENTRE_CALM);
    this.renderer.getDrawingBufferSize(this.dome.uniforms.uRes!.value);
    this.dome.uniforms.uShift!.value.set(CLOUD_SLIDE * Math.sin(cx / SLIDE), 0, CLOUD_SLIDE * Math.sin(cz / SLIDE));
    this.far?.tick(this.t);
    this.far?.group.position.set(-WORLD_SLIDE * 2000 * Math.sin(cx / SLIDE), 0, -WORLD_SLIDE * 2000 * Math.sin(cz / SLIDE));
    this.far?.paint(this.renderer, camera);
    this.phenomena.group.position.set(-WORLD_SLIDE * 1500 * Math.sin(cx / SLIDE), 0, -WORLD_SLIDE * 1500 * Math.sin(cz / SLIDE));
    if (dt > 0) this.phenomena.look(camera.getWorldDirection(this.fwd));
    // ?hero=…: the great nebula is painted where the camera first looks (a screenshot rig, like ?phenom)
    if (dt > 0 && this.heroAim && this.sky?.hero) {
      this.heroAim = false;
      const f = camera.getWorldDirection(this.fwd), h = this.sky.hero;
      h.az = (Math.atan2(f.z, f.x) * 180) / Math.PI + 30;
      h.el = Math.min(-2, (Math.asin(f.y) * 180) / Math.PI + 4);
      this.rebakeSky();
    }
    this.far?.face(camera.getWorldDirection(this.fwd));
    // a pulsar's beam sweeping past the eye (sky.ts PULSAR_F, the same beat) lights the rims of everything for an instant
    this.pulse = this.sky?.look?.pulsar ? Math.pow(Math.max(Math.cos(this.t * 1.3), 0), 40) * 1.6 : 0;
    this.rim.intensity = RIM_BASE + (RIM_FIGHT - RIM_BASE) * this.fightK + this.pulse;
    this.phenomena.update(dt, this.motion);
    // the key light keeps its angle, wherever the ship goes
    // (the target snaps to a grid so the shadow edges do not crawl as the ship moves)
    const kx = Math.round(cx * 4) / 4, kz = Math.round(cz * 4) / 4;
    this.key.position.set(kx - 44, 22 + cy, kz - 10);
    this.key.target.position.set(kx, cy, kz);
    this.rim.position.set(camera.position.x - cx, camera.position.y * 0.4, camera.position.z - cz).multiplyScalar(-1);

    const P = this.dustPos.array as Float32Array, B = this.dustBase;
    // past about half of top speed the motes stretch into faint speed streaks and brighten a little
    const fast = Math.min(1, Math.max(0, (Math.hypot(vx, vz) - DUST_FAST) / DUST_FAST));
    const len = 0.035 + 0.045 * fast;
    const sx = -vx * len, sz = -vz * len, h = DUST_BOX / 2;
    this.dustMat.color.copy(this.sunCol).multiplyScalar(0.85 + 0.6 * fast);
    for (let i = 0; i < B.length / 3; i++) {
      const x = cx + wrap(B[i * 3]! - cx, DUST_BOX) - h;
      const z = cz + wrap(B[i * 3 + 2]! - cz, DUST_BOX) - h;
      const y = B[i * 3 + 1]! + cy;
      P[i * 6] = x; P[i * 6 + 1] = y; P[i * 6 + 2] = z;
      P[i * 6 + 3] = x + sx + 0.05; P[i * 6 + 4] = y; P[i * 6 + 5] = z + sz;
    }
    this.dustPos.needsUpdate = true;
    // facing the star, single motes catch a glint (a short flash on each one's own beat); away from it they stay dull
    const face = Math.max(0, this.fwd.dot(this.sunV) - 0.2) / 0.8, C = this.dustCol.array as Float32Array, D = this.dustBeat;
    for (let i = 0; i < D.length / 2; i++) {
      const s = Math.sin(this.t * 1.7 + D[i * 2 + 1]!), g = this.motion && s > 0.93 ? (s - 0.93) * 14 * face : 0;
      const b = D[i * 2]! * (1 + g * 5);
      C[i * 6] = b; C[i * 6 + 1] = b; C[i * 6 + 2] = b;
    }
    this.dustCol.needsUpdate = true;
  }
}

/** Half-width of the sun's shadow window, in world units. */
const SHADOW_REACH = 38;

function wrap(v: number, m: number): number {
  return ((v % m) + m) % m;
}

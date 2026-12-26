import {
  Effect, EffectAttribute, BlendFunction, BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass, FXAAEffect, HueSaturationEffect, NoiseEffect, RenderPass, ShaderPass, SMAAEffect, SMAAPreset,
  ToneMappingEffect, VignetteEffect,
} from 'postprocessing';
import { Color, HalfFloatType, LinearFilter, ShaderMaterial, Uniform, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';
import { hdrType } from './hdrformat';
import { dirOf, SUN_AZ, SUN_EL } from './sky';
import type { QualityTier } from './quality';
import { postTone } from './tone';
import { touchFirst } from '../input/device';

// Bloom is what turns HDR colour into light: engines, lava, lances,
// explosions. Only colours well above white bloom (a high threshold), so
// hulls and rock faces never do. Then the system's colour mood (a split tone),
// a soft vignette and a little film grain, for the grit. Tone mapping runs last, so everything before it can
// stay in HDR. All in one pass.
//
// Anti-aliasing is SMAA on Medium (light) and High (full), not multisampling; a phone on Medium takes FXAA instead,
// folded into the glow pass where SMAA takes three over the whole picture (docs/PERF.md pass 13): a multisampled
// half-float chain drew nothing but black on some GPUs and canvas sizes.
// (A chromatic split on hits was tried and dropped for the same reason:
// postprocessing's effect blacks out the frame while its offset is zero.)
//
// The low tier skips the composer entirely: the renderer tone-maps directly
// and nothing blooms, which costs a lot of glow and saves a lot of fill.

/**
 * Each system's own colour mood: a split tone in the HDR picture, before the tone map. The shadows take a breath
 * of the sky's main colour, the lights a touch of its sun. Small amounts: the scene's own light does the rest.
 */
class MoodEffect extends Effect {
  constructor() {
    super('Mood', /* glsl */ `
      uniform vec3 uShadow, uLight;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c += uShadow * (1.0 - smoothstep(0.0, 0.18, l));
        c *= mix(vec3(1.0), uLight, smoothstep(0.15, 0.9, l));
        outputColor = vec4(c, inputColor.a);
      }`, { uniforms: new Map<string, Uniform>([['uShadow', new Uniform(new Vector3())], ['uLight', new Uniform(new Vector3(1, 1, 1))]]) });
  }
}

/**
 * The photographic curve, after the tone map: a filmic toe that sinks the shadows toward true black and a gentle shoulder,
 * worked in a perceptual (gamma 2.2) space so the mid tones hold. The neutral tone map keeps colour but is flat on its
 * own; this is the contrast of a long exposure on a dark sky (JWST, Cassini), where a lit face is lit and the night side
 * is black. `FILM` is how much of the S-curve is mixed in.
 */
const FILM = 0.34;
class FilmEffect extends Effect {
  constructor() {
    super('Film', /* glsl */ `
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 g = pow(max(inputColor.rgb, 0.0), vec3(1.0 / 2.2));
        vec3 s = g * g * (3.0 - 2.0 * g);
        g = mix(g, clamp(s, 0.0, 1.0), ${FILM.toFixed(2)} * (1.0 - smoothstep(0.85, 1.0, g)));
        outputColor = vec4(pow(g, vec3(2.2)), inputColor.a);
      }`);
  }
}

/**
 * Light that travels (space plan step 3): shafts from the sun across the picture. A march from each point toward the sun's
 * place on screen gathers what is bright on the way (the star, its glare, gas lit behind it); whatever dark stands in
 * between (rock, a hull) breaks the march, so a rock against the sun throws a shadow shaft through the haze. Added light,
 * held small and well under the bloom line, and only on what is far off (past a few hundred metres, by depth): a near rock
 * is never washed over. It fades out as the sun leaves the view.
 *
 * Shafts have no sharp edges, so they are worked out at a quarter of the picture's width and height (docs/PERF.md pass 49):
 * the bright parts are gathered into a small picture (16 reads a small pixel, one per pixel of the frame), the march runs
 * over that with 40 steps (it was 22 over the whole frame), and the last pass reads the result once, smoothed, and adds it
 * where the depth says the scene is far. About a sixteenth of the work, with no stepping in the rays. Every tier with the
 * post chain (Phone too, since it is now cheap).
 */
const RAY_STEPS = 40;
/** Each step's weight falls by this: the 22-step march's 0.94, spread over the longer march's finer steps. */
const RAY_DECAY = Math.pow(0.94, 22 / RAY_STEPS);
/** The small pictures are this many times smaller than the frame each way. */
const RAY_DOWN = 4;

const FULLSCREEN_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

class ShaftsEffect extends Effect {
  private readonly bright = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter });
  // the rays are faint, so they keep half float: eight bits would band them once the last pass stretches them four times over
  private readonly rays = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly gather: ShaderPass;
  private readonly march: ShaderPass;
  private readonly marchMat: ShaderMaterial;
  /** Off while the sun is out of view: the small passes are skipped and the last pass adds nothing. */
  active = false;

  constructor() {
    super('Shafts', /* glsl */ `
      uniform sampler2D uRays; uniform vec2 uSun; uniform float uOn; uniform vec3 uTint;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        // the shafts hang in the distance: nothing within a few hundred metres (a near rock, the ship) is hazed over
        float far = smoothstep(0.9995, 0.99995, depth);
        float fall = 1.0 - smoothstep(0.05, 0.95, length((uv - uSun) * vec2(aspect, 1.0)));
        outputColor = vec4(inputColor.rgb + uTint * texture2D(uRays, uv).r * fall * uOn * far, inputColor.a);
      }`, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([['uRays', new Uniform(null)], ['uSun', new Uniform(new Vector2(0.5, 0.5))], ['uOn', new Uniform(0)], ['uTint', new Uniform(new Vector3(0.4, 0.36, 0.3))]]),
    });
    this.uniforms.get('uRays')!.value = this.rays.texture;
    // the bright parts of the frame, one read for each of its pixels, into a picture a quarter the size each way
    this.gather = new ShaderPass(new ShaderMaterial({
      uniforms: { inputBuffer: { value: null }, uTexel: { value: new Vector2() } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D inputBuffer; uniform vec2 uTexel; varying vec2 vUv;
        void main() {
          float b = 0.0;
          for (int y = 0; y < ${RAY_DOWN}; y++) for (int x = 0; x < ${RAY_DOWN}; x++) {
            vec3 c = texture2D(inputBuffer, vUv + (vec2(float(x), float(y)) - ${((RAY_DOWN - 1) / 2).toFixed(1)}) * uTexel).rgb;
            b += smoothstep(0.7, 2.2, dot(c, vec3(0.2126, 0.7152, 0.0722)));
          }
          gl_FragColor = vec4(b / ${(RAY_DOWN * RAY_DOWN).toFixed(1)}, 0.0, 0.0, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    }));
    // the march toward the sun, over the small picture; a still, per-pixel offset of the start hides the steps
    this.marchMat = new ShaderMaterial({
      uniforms: { inputBuffer: { value: null }, uSun: this.uniforms.get('uSun')!, uAspect: { value: 1 } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D inputBuffer; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
        void main() {
          float fall = 1.0 - smoothstep(0.05, 0.95, length((vUv - uSun) * vec2(uAspect, 1.0)));
          if (fall <= 0.0) { gl_FragColor = vec4(0.0); return; }
          vec2 step = (vUv - uSun) * (0.8 / ${RAY_STEPS.toFixed(1)});
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec2 p = vUv - step * (j - 0.5);
          float acc = 0.0, w = 1.0;
          for (int i = 0; i < ${RAY_STEPS}; i++) {
            p -= step;
            acc += texture2D(inputBuffer, clamp(p, vec2(0.001), vec2(0.999))).r * w;
            w *= ${RAY_DECAY.toFixed(5)};
          }
          gl_FragColor = vec4(acc / ${RAY_STEPS.toFixed(1)}, 0.0, 0.0, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.march = new ShaderPass(this.marchMat);
  }

  override update(renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget): void {
    if (!this.active) return;
    const m = this.gather.fullscreenMaterial as ShaderMaterial;
    (m.uniforms.uTexel!.value as Vector2).set(1 / inputBuffer.width, 1 / inputBuffer.height);
    this.gather.render(renderer, inputBuffer, this.bright);
    this.march.render(renderer, this.bright, this.rays);
  }

  override setSize(width: number, height: number): void {
    const w = Math.max(1, Math.ceil(width / RAY_DOWN)), h = Math.max(1, Math.ceil(height / RAY_DOWN));
    this.bright.setSize(w, h);
    this.rays.setSize(w, h);
    this.marchMat.uniforms.uAspect!.value = width / Math.max(1, height);
  }

  override dispose(): void {
    this.bright.dispose(); this.rays.dispose();
    this.gather.dispose(); this.march.dispose();
    super.dispose();
  }
}

/** Where the sun is, a long way off in the world (sky.ts places it). */
const SUN_DIR = dirOf(SUN_AZ, SUN_EL);
/** How strong the shafts are at most (added light, linear). */
const SHAFTS = 0.42;

/**
 * One bad pixel in the HDR picture (a NaN, or a light past what half float holds) is a square in every level of the bloom's
 * blur, so it flashes as a white box (owner's reports, Chrome on an M1, 19 December 2026). The bloom's first read keeps every
 * texel finite and under a ceiling, before anything spreads it. The picture itself is not touched.
 */
export const BLOOM_CEILING = 64;
function saneBloom(bloom: BloomEffect): void {
  const m = bloom.luminanceMaterial;
  const read = 'vec4 texel=texture2D(inputBuffer,vUv);';
  if (!m.fragmentShader.includes(read)) return;
  m.fragmentShader = m.fragmentShader.replace(read, `${read}texel=(any(isnan(texel))||any(isinf(texel)))?vec4(0.0):clamp(texel,0.0,${BLOOM_CEILING.toFixed(1)});`);
  m.needsUpdate = true;
}

/**
 * The last pass writes eight bits a channel, and a dark sky's long smooth gradients (a nebula's edge, the vignette, the sun's
 * glare) fall into visible steps there. A dither of one step either way, shaped like a triangle (two noises summed), breaks
 * the steps up for good without a visible pattern or any grain of its own: it is under the smallest change the screen can
 * show. It is added after the colour is encoded for the screen, as the last thing the frame does, and it is still (the
 * same at a pixel every frame), so nothing shimmers. Interleaved gradient noise (Jimenez 2014) from the pixel's place.
 */
const DITHER = /* glsl */ `{
  float dA = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float dB = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(5.588238, 2.1416), vec2(0.06711056, 0.00583715))));
  gl_FragColor.rgb += (dA + dB - 1.0) / 255.0;
}`;
function dither(pass: EffectPass): void {
  const m = pass.fullscreenMaterial as unknown as { onBeforeCompile: (s: { fragmentShader: string }) => void; customProgramCacheKey: () => string };
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', DITHER); };
  m.customProgramCacheKey = () => 'wayward-dither';
}

/** The mood for a sky: its main colour in the shadows, its sun in the lights. */
export interface Mood { shadow: Color; light: Color }

export class Post {
  readonly composer: EffectComposer | null;
  private readonly mood = new MoodEffect();
  private shafts: ShaftsEffect | null = null;
  private readonly camera: Camera;
  private readonly sunAt = new Vector3();
  private readonly fwd = new Vector3();

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, tier: QualityTier) {
    this.camera = camera;
    if (tier.name === 'low') {
      this.composer = null;
      return;
    }
    // the HDR pictures in four bytes a pixel where the browser can, eight (half float) where not (render/hdrformat.ts)
    this.composer = new EffectComposer(renderer, { frameBufferType: hdrType(renderer), multisampling: 0 });
    this.composer.addPass(new RenderPass(scene, camera));
    // five blur levels, not the default eight: the last three are a few pixels across at half size and add little but passes
    const bloom = new BloomEffect({ mipmapBlur: true, levels: 5, luminanceThreshold: 0.82, luminanceSmoothing: 0.14, intensity: 1.25, radius: 0.7 });
    // half resolution on every tier: mipmap blur hides it, and it is cheaper
    bloom.resolution.scale = 0.5;
    saneBloom(bloom);
    const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.62 });
    const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
    grain.blendMode.opacity.value = 0.035;
    // a light grade: the sky carries colour now (each system its own two), so nothing is drained; the HUD guards its own text
    const grade = new HueSaturationEffect({ saturation: 0.04 });
    const contrast = new BrightnessContrastEffect({ contrast: 0.06 });
    const tone = new ToneMappingEffect({ mode: postTone() });
    const fxaa = tier.smaa === 'low' && touchFirst();
    // the sun's shafts, worked out small and added in the last pass, after the bloom has gathered its light
    this.shafts = new ShaftsEffect();
    // The edge smoothing rides first in the last pass, on the picture as the scene (and the shafts) drew it, so that pass
    // draws straight to the screen. A touch screen's is FXAA (one full-screen pass fewer, the costliest kind on a phone's or
    // tablet's tile GPU: docs/PERF.md pass 32); a computer's SMAA joins it the same way since pass 41, where it had a
    // half-float pass of its own. The bloom now gathers from the picture before smoothing, which its blur hides.
    const smaa = tier.smaa && !fxaa ? new SMAAEffect({ preset: tier.smaa === 'high' ? SMAAPreset.HIGH : SMAAPreset.LOW }) : null;
    const fx = fxaa ? new FXAAEffect() : null;
    // on the HDR picture a small bright light (a spark, a lamp) is one hot pixel: less sub-pixel blending keeps it whole
    if (fx) fx.subpixelQuality = 0.5;
    const aa = smaa ?? fx;
    const last = new EffectPass(camera, ...(aa ? [aa] : []), bloom, this.shafts, this.mood, vignette, grain, grade, contrast, tone, new FilmEffect());
    dither(last);
    this.composer.addPass(last);
  }

  setMood(m: Mood): void {
    (this.mood.uniforms.get('uShadow')!.value as Vector3).set(m.shadow.r, m.shadow.g, m.shadow.b);
    (this.mood.uniforms.get('uLight')!.value as Vector3).set(m.light.r, m.light.g, m.light.b);
    // the shafts take the sun's colour
    if (this.shafts) (this.shafts.uniforms.get('uTint')!.value as Vector3).set(m.light.r, m.light.g, m.light.b).multiplyScalar(SHAFTS);
  }

  /** Put the sun on screen for the shafts, and fade them as it leaves the view. */
  private aimShafts(): void {
    if (!this.shafts) return;
    const cam = this.camera;
    const facing = cam.getWorldDirection(this.fwd).dot(SUN_DIR);
    this.sunAt.copy(cam.position).addScaledVector(SUN_DIR, 1000).project(cam);
    const off = Math.max(Math.abs(this.sunAt.x), Math.abs(this.sunAt.y));
    const on = facing <= 0 ? 0 : Math.min(1, facing * 4) * (1 - Math.min(1, Math.max(0, (off - 1.1) / 0.6)));
    (this.shafts.uniforms.get('uSun')!.value as Vector2).set(this.sunAt.x * 0.5 + 0.5, this.sunAt.y * 0.5 + 0.5);
    this.shafts.uniforms.get('uOn')!.value = on;
    // with the sun out of view nothing is added (uOn 0): the small passes are skipped (docs/PERF.md, pass 17)
    this.shafts.active = on > 0;
  }

  setSize(width: number, height: number): void {
    this.composer?.setSize(width, height, false);
  }

  /** `warm`: the warm-up's frame, which runs the shafts' small passes whatever the sun does, so their programs link behind the title. */
  render(dt: number, warm = false): boolean {
    if (!this.composer) return false;
    this.aimShafts();
    if (warm && this.shafts) this.shafts.active = true;
    this.composer.render(dt);
    return true;
  }
}

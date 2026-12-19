import './lightskip';
import './singlepass';
import { NoToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three';
import type { QualityTier } from './quality';
import { installAerial } from './aerial';
import { installOrphan } from './orphan';
import { EXPOSURE, rendererTone } from './tone';

// Medium and high tiers render through the post chain, which anti-aliases
// and tone-maps itself; only the low tier asks the renderer to do either.
export function createRenderer(canvas: HTMLCanvasElement, tier: QualityTier): WebGLRenderer {
  installAerial();
  const direct = tier.name === 'low';
  const renderer = new WebGLRenderer({
    canvas,
    antialias: direct && tier.msaa,
    powerPreference: 'high-performance',
    stencil: false,
    depth: true,
  });
  // a buffer rewritten whole each frame gets fresh storage, so the driver never waits for the GPU to finish with it
  installOrphan(renderer.getContext() as WebGL2RenderingContext);
  // The link check asks the driver for each program's log the first time it is used, which
  // makes the browser finish compiling right there, in the frame. Shipped shaders do not
  // need it; ?debug=1 and the dev server keep it for anyone writing one.
  renderer.debug.checkShaderErrors = import.meta.env.DEV || new URLSearchParams(location.search).get('debug') === '1';
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = direct ? rendererTone() : NoToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.shadowMap.enabled = tier.shadow > 0;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

/** Keep the renderer's own tone mapping in step with whether the post chain runs. */
export function matchTier(renderer: WebGLRenderer, tier: QualityTier): void {
  renderer.toneMapping = tier.name === 'low' ? rendererTone() : NoToneMapping;
  renderer.shadowMap.enabled = tier.shadow > 0;
}

/**
 * Size the drawing buffer to the canvas's CSS box at the tier's pixel-ratio
 * cap. Returns the ratio used. Fill cost goes with the square of the ratio,
 * so on a 3x phone the cap is the single cheapest protection there is.
 * `scale` below 1 is the phone readout's half-size test (ui/perf.ts); `ratio`, the governor's drawing ratio, replaces the cap.
 */
export function fitRenderer(renderer: WebGLRenderer, tier: QualityTier, scale = 1, ratio?: number): number {
  const canvas = renderer.domElement;
  // `ratio`: the governor's own (a tablet's pixel budget, a size stepped down); otherwise the tier's cap
  const dpr = (ratio ?? Math.min(window.devicePixelRatio || 1, tier.dprCap)) * scale;
  renderer.setPixelRatio(dpr);
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  return dpr;
}

import { HalfFloatType, RGBFormat, UnsignedInt101111Type, type TextureDataType, type WebGLRenderer, type WebGLRenderTarget } from 'three';

// ── a slimmer HDR picture ─────────────────────────────────────────────────
// The post chain draws the scene into an HDR picture and blurs its bright parts through five smaller ones. Half float
// takes eight bytes a pixel (four channels of two); the packed float format R11F_G11F_B10F holds the same range of light
// in four, with no alpha, which the chain never reads. Every pass that reads or writes those pictures moves half the
// bytes, and on a phone's or tablet's tile GPU moving the picture to and from memory is a large part of a full-screen pass's cost
// (docs/PERF.md pass 47). It is coarser (about 1.5% steps in red and green, 3% in blue, where half float is 0.1%), which
// the last pass's dither hides (render/post.ts).
//
// WebGL 2 draws into it where EXT_color_buffer_float is offered (most browsers, Safari included); a browser that can't
// keeps half float, as does `?hdr=half` (for a side-by-side).

let verdict: boolean | null = null;

/** Whether this browser can draw into a packed float picture (blending into one comes with it in WebGL 2). Asked once. */
export function packedHdrWorks(renderer: WebGLRenderer): boolean {
  if (verdict !== null) return verdict;
  verdict = false;
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('hdr') === 'half') return verdict;
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext) || !gl.getExtension('EXT_color_buffer_float')) return verdict;
  const tex = gl.createTexture(), fb = gl.createFramebuffer();
  const was = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, tex0 = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
  try {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, 4, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    verdict = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR;
  } catch {
    verdict = false;
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, was);
    gl.bindTexture(gl.TEXTURE_2D, tex0);
    gl.deleteFramebuffer(fb);
    gl.deleteTexture(tex);
    // the state this touched behind three.js's back is put back as it was; its own cache never saw the change
  }
  return verdict;
}

/**
 * The type the post chain's pictures take on this browser: packed float where it works, half float otherwise. With packed
 * float the renderer is taught to give every such picture the three-channel format the type needs (the effect library
 * makes its targets four-channel and sets only the type): once, before a picture is first set up.
 */
export function hdrType(renderer: WebGLRenderer): TextureDataType {
  if (!packedHdrWorks(renderer)) return HalfFloatType;
  const r = renderer as WebGLRenderer & { __packed?: boolean };
  if (!r.__packed) {
    r.__packed = true;
    const set = renderer.setRenderTarget.bind(renderer);
    renderer.setRenderTarget = (target, face?, level?) => {
      if (target) fit(target as WebGLRenderTarget);
      set(target, face, level);
    };
  }
  return UnsignedInt101111Type;
}

function fit(t: WebGLRenderTarget): void {
  for (const tex of t.textures) if (tex.type === UnsignedInt101111Type && tex.format !== RGBFormat) { tex.format = RGBFormat; tex.needsUpdate = true; }
}

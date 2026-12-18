import {
  Color, HalfFloatType, LinearFilter, Matrix4, Vector2, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector3, WebGLRenderTarget,
  type Camera, type Group, type WebGLRenderer,
} from 'three';

// ── a far world painted once, then sampled ─────────────────────────────────
// The big world in the sky was the dearest single draw in the game (docs/PERF.md pass 41): every pixel of it, often half
// the screen, ran thirty to fifty noise reads every frame, for a picture that hardly changes. It rides with the camera, so
// its picture depends only on where the camera looks and on its slow clock (clouds drift, a giant's bands slide).
//
// So it is painted with its own shader into a picture of its disc, seen from the middle of the far worlds, at about the
// size it takes on screen; the world on screen then reads that picture. The picture is refreshed a strip at a time, all
// of it every BANDS frames, so the clouds still move and the eye's small slide (environment.ts WORLD_SLIDE) still shows.
// Too close and big to paint at screen size (a world that fills the sky), it is shaded live as before.

/** Frames for one whole refresh of the picture: a strip of 1/BANDS of it each frame. */
const BANDS = 12;
/** The largest picture: a world bigger than this on screen is shaded live. */
const MAX = 2048;
/** The bake's sphere a touch larger than the world, so the edge of the world never reads past the paint. */
const GROW = 1.006;

const IMP_V = /* glsl */ `
  uniform mat4 uMap;
  varying vec4 vC; varying vec3 vW;
  void main() {
    vC = uMap * vec4(position, 1.0);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

export class PlanetImpostor {
  private readonly impMat: ShaderMaterial;
  private readonly bakeMat: ShaderMaterial;
  private readonly bakeMesh: Mesh;
  private readonly scene: Scene;
  private readonly cam: PerspectiveCamera;
  private target: WebGLRenderTarget | null = null;
  private size = 0;
  private band = 0;
  /** Frames since the picture was last refreshed (it is not, while the world is out of view). */
  private idle = 0;
  private readonly eye = new Vector3();
  private readonly toWorld = new Vector3();
  private readonly fwd = new Vector3();
  private readonly buf = new Vector2();
  private readonly clearC = new Color();

  /**
   * `sphere` the world's mesh (child of `body`, which sits in the far group), `live` its own material, `rad` its radius
   * and `dist` its distance from the middle of the far worlds; `farDepth` the far worlds' depth line (sky.ts FAR_DEPTH).
   */
  constructor(private readonly sphere: Mesh, private readonly live: ShaderMaterial, private readonly body: Group,
    private readonly rad: number, private readonly dist: number, farDepth: string) {
    this.scene = new Scene();
    this.cam = new PerspectiveCamera(10, 1, 1, 10);
    this.impMat = new ShaderMaterial({
      vertexShader: IMP_V,
      fragmentShader: /* glsl */ `
        uniform sampler2D uImp; uniform float uDim;
        varying vec4 vC; varying vec3 vW;
        void main() {
          gl_FragColor = vec4(texture2D(uImp, vC.xy / vC.w * 0.5 + 0.5).rgb * uDim, 1.0);
          ${farDepth}
        }`,
      uniforms: { uImp: { value: null }, uMap: { value: new Matrix4() }, uDim: live.uniforms.uDim! },
    });
    // the world's own shader, its uniforms shared (the clock, the light), seen from the eye but drawn into the picture
    this.bakeMat = new ShaderMaterial({
      vertexShader: live.vertexShader, fragmentShader: live.fragmentShader, defines: { PLANET_BAKE: '' },
      uniforms: { ...live.uniforms, uEye: { value: this.eye }, uDim: { value: 1 } },
    });
    this.bakeMesh = new Mesh(sphere.geometry, this.bakeMat);
    this.bakeMesh.matrixAutoUpdate = false;
    this.bakeMesh.matrixWorldAutoUpdate = false;
    this.bakeMesh.frustumCulled = false;
    this.scene.add(this.bakeMesh);
    this.scene.matrixWorldAutoUpdate = false;
  }

  /**
   * Before the frame: choose the picture's size for `camera` (pixels per radian of view), and refresh a strip of it.
   * `group` is the far worlds' group (its offset is the eye's slide).
   */
  update(renderer: WebGLRenderer, camera: Camera, group: Group): void {
    const pc = camera as PerspectiveCamera;
    if (!pc.isPerspectiveCamera || this.dist <= this.rad * 1.3) { this.useLive(); return; }
    const h = renderer.getDrawingBufferSize(this.buf).y;
    const f = (h / 2) / Math.tan((pc.fov * Math.PI) / 360) * pc.zoom;
    const alpha = Math.asin(Math.min(0.99, (this.rad * GROW) / this.dist));
    // a margin of a few texels round the disc
    const half = alpha + 3 / Math.max(f, 1);
    const want = Math.max(32, Math.ceil((2 * f * Math.tan(half)) / 32) * 32);
    if (want > MAX) { this.useLive(); return; }
    if (!this.target || Math.abs(want - this.size) / this.size > 0.2) this.build(renderer, want, half);
    this.sphere.material = this.impMat;

    // out of view: no refresh (and a whole one when it comes back after a while)
    const vis = this.visible();
    this.toWorld.setFromMatrixPosition(this.body.matrixWorld).sub(pc.position).normalize();
    const diag = Math.atan(Math.tan((pc.fov * Math.PI) / 360) * Math.hypot(1, pc.aspect));
    const inView = vis && pc.getWorldDirection(this.fwd).dot(this.toWorld) > Math.cos(Math.min(Math.PI, diag + alpha + 0.05));
    if (!inView) { this.idle++; return; }
    this.eye.copy(group.position).negate();
    if (this.idle > BANDS) { this.paint(renderer, -1); this.idle = 0; return; }
    this.idle = 0;
    this.paint(renderer, this.band);
    this.band = (this.band + 1) % BANDS;
  }

  private visible(): boolean {
    for (let o: import('three').Object3D | null = this.sphere; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  private useLive(): void {
    this.sphere.material = this.live;
    if (this.target) { this.target.dispose(); this.target = null; this.size = 0; }
  }

  private build(renderer: WebGLRenderer, size: number, half: number): void {
    this.target?.dispose();
    this.target = new WebGLRenderTarget(size, size, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.size = size;
    // the picture is seen from the middle of the far worlds, looking at this one
    const centre = new Vector3().setFromMatrixPosition(this.body.matrix);
    this.cam.fov = (half * 360) / Math.PI;
    this.cam.near = Math.max(0.1, this.dist - this.rad * 1.5);
    this.cam.far = this.dist + this.rad * 1.5;
    this.cam.position.set(0, 0, 0);
    this.cam.lookAt(centre);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld(true);
    this.bakeMesh.matrix.copy(this.body.matrix).multiply(new Matrix4().makeScale(GROW, GROW, GROW));
    this.bakeMesh.matrixWorld.copy(this.bakeMesh.matrix);
    (this.impMat.uniforms.uMap!.value as Matrix4).copy(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse).multiply(this.body.matrix);
    this.impMat.uniforms.uImp!.value = this.target.texture;
    // clear once to nothing, then paint the whole of it
    const prev = renderer.getRenderTarget();
    renderer.getClearColor(this.clearC);
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.setClearColor(this.clearC, alpha);
    renderer.setRenderTarget(prev);
    this.paint(renderer, -1);
    this.band = 0;
  }

  /** Paint strip `band` of the picture (-1: all of it). */
  private paint(renderer: WebGLRenderer, band: number): void {
    const t = this.target!;
    if (band >= 0) {
      const y0 = Math.floor((band * this.size) / BANDS), y1 = Math.floor(((band + 1) * this.size) / BANDS);
      t.scissor.set(0, y0, this.size, y1 - y0);
      t.scissorTest = true;
    } else t.scissorTest = false;
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(t);
    renderer.render(this.scene, this.cam);
    renderer.setRenderTarget(prev);
    renderer.autoClear = auto;
    t.scissorTest = false;
  }

  dispose(): void {
    this.target?.dispose();
    this.impMat.dispose();
    this.bakeMat.dispose();
    if (this.sphere.material !== this.live) this.live.dispose();
  }
}

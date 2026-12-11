import { Vector3, AmbientLight, DirectionalLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { ROCK_SHAPES, rockGeometry } from '../src/render/rocks';

// Every field rock character side by side, in plain stone: two rows of four, the shape's index under it.
const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true });
renderer.setSize(innerWidth, innerHeight, false);
const scene = new Scene();
const camera = new PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 3, 17);
camera.lookAt(0, 0, 0);
const sun = new DirectionalLight(0xffffff, 3.2);
sun.position.set(-6, 5, 4);
scene.add(sun, new AmbientLight(0x404858, 0.5));
const mat = new MeshStandardMaterial({ color: 0x8a8580, roughness: 0.9 });
const turn = Number(params.get('turn') ?? '0.6'), tilt = Number(params.get('tilt') ?? '0.4');
const one = params.get('one');
ROCK_SHAPES.forEach((c0, k0) => {
  const k = k0, c = one !== null ? ROCK_SHAPES[Number(one)]! : c0, seed = one !== null ? Number(one) : k;
  const g = rockGeometry(seed * 3.7 + 1, 11, c.craters, c.rough, c.cuts, c.stretch, 0, c.build);
  const m = new Mesh(g, mat);
  m.position.set(((k % 4) - 1.5) * 3.1, k < 4 ? 1.7 : -1.7, 0);
  m.rotation.set(tilt + (one !== null ? (k >> 2) * 1.3 : 0), turn + k * (one !== null ? 1.57 : 1), 0);
  // ?face=1: turn a rock's great basin to the camera
  if (params.get('face') && g.userData.hero) m.quaternion.setFromUnitVectors(g.userData.hero, new Vector3(0.3, 0.2, 1).normalize());
  scene.add(m);
});
renderer.render(scene, camera);

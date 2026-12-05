// The sky bench: a baked sky round the camera, with its stars, aimed at the sky's great nebula, straight through the
// post chain, for judging the bake (sky.ts BAKE) without flying anywhere.
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { bakeSky, dirOf, FarBodies, skyIn } from '../src/render/sky';
import { Starfield } from '../src/render/starfield';
import { Post } from '../src/render/post';
import { TIERS } from '../src/render/quality';
import { createRenderer, fitRenderer } from '../src/render/renderer';
import { singularity, SKY_MAP } from '../src/render/singularity';
import { loadPlate } from '../src/render/plates';

const params = new URLSearchParams(location.search);
const tier = TIERS[TIERS.length - 1]!;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = createRenderer(canvas, tier);
const scene = new Scene();
const camera = new PerspectiveCamera(Number(params.get('fov') ?? '70'), 1, 1, 6000);
const post = new Post(renderer, scene, camera, tier);
const sky = skyIn(Number(params.get('sky') ?? '31337'), Number(params.get('palette') ?? '0'));
// the region's painted plate, if it has one (?noplate=1 shows the drawn great nebula instead)
const plate = params.has('noplate') ? null : await loadPlate(sky.palette);
const baked = bakeSky(renderer, sky, 4096, plate);
scene.background = baked.texture;
const stars = new Starfield();
stars.setSky(sky);
scene.add(stars.group);
const h = sky.hero!;
camera.lookAt(dirOf(h.az + Number(params.get('off') ?? '0'), h.el));
// ?hole=1: a black hole where the camera looks (&tilt=0.3, the sine of the view over its disc), lensing this bake
if (params.has('hole')) {
  SKY_MAP.value = baked.texture;
  const hole = singularity(Number(params.get('size') ?? '80'), sky.accent.clone().lerp(sky.neb[2], 0.3).multiplyScalar(1.2), Number(params.get('tilt') ?? '0.28'));
  hole.position.copy(dirOf(h.az + Number(params.get('off') ?? '0'), h.el).multiplyScalar(1500));
  scene.add(hole);
}
// ?planet=1: the sky's planet and its moon (&ring=1|0 forces the ring, &kind=0|1|2 giant, rock, ice; &fov to frame it)
if (params.has('planet') && sky.planet) {
  if (params.has('ring')) sky.planet.ring = params.get('ring') === '1';
  if (params.has('kind')) sky.planet.kind = Number(params.get('kind')) as 0 | 1 | 2;
  sky.extra = [];
  const far = new FarBodies(sky, new Vector3(-44, 22, -10));
  scene.add(far.group);
  camera.lookAt(dirOf(sky.planet.az + Number(params.get('off') ?? '0'), sky.planet.el));
}
document.title = `sky bench: palette ${sky.palette} hero ${h.kind}`;

function frame(): void {
  const dpr = fitRenderer(renderer, tier);
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
  stars.setPixelRatio(dpr);
  stars.update(0, 0, 1 / 60, true);
  post.setSize(canvas.clientWidth * dpr, canvas.clientHeight * dpr);
  post.render(1 / 60);
  requestAnimationFrame(frame);
}
frame();

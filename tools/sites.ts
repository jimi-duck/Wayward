// The sites bench: tools/sites.html on the dev server. One situation prop (wreck, yard, settlement ...) lit as in a
// sector and drawn through the post chain, for judging it at the range the ship meets it.
import { PerspectiveCamera, Scene } from 'three';
import { Environment } from '../src/render/environment';
import { skyFor } from '../src/render/sky';
import { BUILD } from '../src/render/site';
import { hulkModel } from '../src/render/space';
import { animateStation } from '../src/render/stations';
import { buildPort, buildBarge, buildGantry, buildMarket, buildRelayPost, buildDen, buildSeed } from '../src/render/breakout';
import { MeshBasicMaterial, Color as C3 } from 'three';
import { sentinelAt, type SentinelState } from '../src/render/sentinel';
import type { PortStyle } from '../src/sim/site';
import { singularity } from '../src/render/singularity';
import { wreck as derelict } from '../src/render/enemies';
import { buoyModel, haulerModel, relicModel, slipwayModel } from '../src/render/monuments';
import { Group } from 'three';
import { Post } from '../src/render/post';
import { TIERS, tierIndex } from '../src/render/quality';
import { createRenderer, fitRenderer } from '../src/render/renderer';
import type { Prop } from '../src/content/situations';

const params = new URLSearchParams(location.search);
const tier = TIERS[Math.max(0, tierIndex(params.get('quality') ?? 'high'))]!;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = createRenderer(canvas, tier);
const scene = new Scene();
const env = new Environment(scene, renderer);
env.setShadow(tier.shadow);
const camera = new PerspectiveCamera(52, 1, 0.1, 4000);
const post = new Post(renderer, scene, camera, tier);
env.setSky(skyFor(Number(params.get('sky') ?? '31337'), params.has('palette') ? Number(params.get('palette')) : null));
env.setPixelRatio(1);

const t0 = performance.now();
// ?prop=mast: the Gate Sentinel, ?state=locked|overriding|open|lockdown&progress=0..1&speak=1&refuse=1 (amber: it refuses her)
const sentinel = params.get('prop') === 'mast' ? sentinelAt((params.get('state') ?? 'locked') as SentinelState, Number(params.get('progress') ?? '0')) : null;
if (sentinel && params.has('speak')) sentinel.speak(1e6);
if (sentinel && params.has('refuse')) sentinel.setRefusing(true);
// &lod=0|1|2 shows one of its detail levels (otherwise the full one)
if (sentinel && params.has('lod')) sentinel.setLevel(Number(params.get('lod')));
const prop = (params.get('prop') ?? 'wreck') as Prop;
// ?hulk=0..4 shows one of the space layer's dead hulls at the size it is drawn (26 to 56 long)
const hulk = params.get('hulk');
const body = hulk !== null ? hulkModel(Number(hulk)) : (params.get('prop') === 'port' ? buildPort((params.get('style') ?? 'frontier') as PortStyle, undefined, params.get('name') ?? 'Frontier Supply') : params.get('prop') === 'den' ? buildDen(new MeshBasicMaterial({ color: new C3(1.9, 0.28, 0.2).multiplyScalar(0.5), toneMapped: false })) : params.get('prop') === 'seed' ? buildSeed(new MeshBasicMaterial({ color: new C3(1.1, 0.7, 2.6).multiplyScalar(0.6), toneMapped: false })) : params.get('prop') === 'market' ? buildMarket(new MeshBasicMaterial({ color: new C3(3.2, 2.4, 1.5), toneMapped: false })) : params.get('prop') === 'gantry' ? buildGantry(new MeshBasicMaterial({ color: new C3(0.4, 2.4, 3.2), toneMapped: false })) : params.get('prop') === 'barge' ? buildBarge(new MeshBasicMaterial({ color: new C3(3.2, 2.4, 1.5), toneMapped: false })) : params.get('prop') === 'relay' ? buildRelayPost(new MeshBasicMaterial({ color: new C3(3.6, 2, 0.45), toneMapped: false })) : params.get('prop') === 'mast' ? sentinel!.root : params.get('prop') === 'relic' ? relicModel() : params.get('prop') === 'slipway' ? slipwayModel() : params.get('prop') === 'buoy' ? buoyModel() : params.get('prop') === 'derelict' ? derelict() : params.get('prop') === 'convoy' ? (() => { const g = new Group(); for (let i = 0; i < 5; i++) { const h = haulerModel(); h.scale.setScalar(26); h.position.set((i - 2) * 60, 0, (i % 2) * 14); g.add(h); } return g; })() : params.get('prop') === 'singularity' ? (() => { const g = new Group(); g.add(singularity(Number(params.get('size') ?? '4'))); return g; })() : BUILD[prop]());
if (hulk !== null) body.scale.setScalar(Number(params.get('size') ?? '18'));
let tris = 0;
body.traverseVisible((o) => { const g = (o as { geometry?: { attributes: { position: { count: number } } } }).geometry; if (g) tris += g.attributes.position.count / 3; });
console.log(JSON.stringify({ prop, buildMs: +(performance.now() - t0).toFixed(0), triangles: tris }));
body.rotation.y = Number(params.get('yaw') ?? '0.6');
scene.add(body);

const dist = Number(params.get('dist') ?? '34'), pitch = Number(params.get('pitch') ?? '0.45');
// ?at=x,y,z looks at a point of the scene instead of the prop's middle (close-ups of a part)
const at = (params.get('at') ?? '').split(',').map(Number);
const [ax, ay, az] = at.length === 3 && at.every(Number.isFinite) ? at : [0, prop === ('mast' as Prop) ? 26 : 1, 0];
camera.position.set(ax!, ay! + Math.sin(pitch) * dist, az! + Math.cos(pitch) * dist);
camera.lookAt(ax!, ay!, az!);

const fit = () => {
  fitRenderer(renderer, tier);
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
  post.setSize(canvas.clientWidth, canvas.clientHeight);
};
new ResizeObserver(fit).observe(canvas);
fit();

let last = performance.now();
let benchT = 0;
const frame = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  benchT += dt;
  animateStation(body, benchT + Number(params.get('t') ?? '0'), dt);
  sentinel?.update(dt);
  last = now;
  env.update(camera, 0, 0, 0, 0, dt);
  if (!post.render(dt)) renderer.render(scene, camera);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);

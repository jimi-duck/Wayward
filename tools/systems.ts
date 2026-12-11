// The systems bench: tools/systems.html on the dev server. One system's space, as the chase camera sees it over a rock
// field, so a run of systems can be shot one after another and set side by side (does each jump look like a new place?).
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { Environment } from '../src/render/environment';
import { hashSeed, systemSky } from '../src/render/sky';
import { settingOf, type Setting } from '../src/content/skies';
import { RockView } from '../src/render/rocks';
import { Post } from '../src/render/post';
import { TIERS } from '../src/render/quality';
import { createRenderer, fitRenderer } from '../src/render/renderer';
import { Rng } from '../src/sim/rng';
import type { Bulwark, Rock, RockKind } from '../src/sim/field';

const params = new URLSearchParams(location.search);
const tier = TIERS[Number(params.get('tier') ?? TIERS.length - 1)]!;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = createRenderer(canvas, tier);
const scene = new Scene();
const env = new Environment(scene, renderer);
env.setShadow(tier.shadow);
env.setDetail(false, true);
const camera = new PerspectiveCamera(52, 1, 0.1, 6000);
const post = new Post(renderer, scene, camera, tier);

const name = params.get('sys') ?? '';
const palette = Number(params.get('palette') ?? '0');
const seed = params.has('seed') ? Number(params.get('seed')) : hashSeed(name || 's1');
// ?set=<setting> forces one; ?set=none is the region's plain sky (as before every system had its own)
const force = params.get('set');
const setting = force === 'none' ? null : (force as Setting | null) ?? settingOf({ name, system: name });
const sky = systemSky(seed, palette, setting, name, Number(params.get('h') ?? '0'));
env.setSky(sky);
post.setMood?.(env.mood);
env.setPixelRatio(1);
const tag = document.getElementById('tag')!;
tag.textContent = params.get('tag') === '0' ? '' : `${name || seed} · palette ${palette} · ${setting ?? 'plain'}`;

// a field ahead and round the ship, as a mining system has it
const rng = new Rng(seed % 1000 + 3);
const kinds: RockKind[] = ['basalt', 'basalt', 'basalt', 'iron', 'rich', 'volatile'];
const rocks: Rock[] = [];
for (let i = 0; i < 34; i++) {
  const a = rng.next() * Math.PI * 2, d = 18 + rng.next() * 140;
  const size = rng.next() < 0.2 ? 0 : rng.next() < 0.5 ? 1 : 2;
  rocks.push({ id: 100 + i, kind: kinds[Math.floor(rng.next() * kinds.length)]!, x: Math.cos(a) * d, z: Math.sin(a) * d, vx: 0, vz: 0, size, r: [5, 2.8, 1.5][size]!, hp: 9, maxHp: 9, variant: i % 3, ax: rng.next(), ay: 1, az: rng.next(), spin: 0.05, age: 9, hitT: 0, ox: 0, oz: 0, rot: rng.next() * 6 });
}
const bulwarks: Bulwark[] = [{ id: 5, x: 60, z: -40, vx: 0, vz: 0, r: 12, variant: 1, ax: 0.2, ay: 1, az: 0.1, spin: 0.02, age: 9, hp: 99, maxHp: 99 }];
const view = new RockView(scene);

const fit = () => {
  fitRenderer(renderer, tier);
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
  post.setSize(canvas.clientWidth, canvas.clientHeight);
};
new ResizeObserver(fit).observe(canvas);
fit();

const h = (Number(params.get('h') ?? '0') * Math.PI) / 180, wide = params.get('wide') === '1';
const fwd = new Vector3(Math.cos(h), 0, Math.sin(h));
const back = wide ? 70 : 34, up = wide ? 34 : 13;
camera.position.copy(fwd).multiplyScalar(-back).setY(up);
camera.lookAt(fwd.clone().multiplyScalar(wide ? 60 : 40));

let last = performance.now();
const frame = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  view.update(rocks, bulwarks, 1, dt, 0, 0);
  env.belt.update(camera, 0, 0, dt, true, rocks.length);
  env.update(camera, 0, 0, 0, 0, dt);
  if (!post.render(dt)) renderer.render(scene, camera);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
(window as unknown as { __ready: boolean }).__ready = true;

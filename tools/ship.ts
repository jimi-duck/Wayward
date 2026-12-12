// The ship bench: tools/ship.html on the dev server. The Wayward on her own,
// in the sector's lights and post chain, from a fixed set of views, for
// working on the model without flying her.
import { PerspectiveCamera, Scene } from 'three';
import { NEON } from '../src/render/enemies';
import type { Faction } from '../src/sim/enemies';
import { Environment } from '../src/render/environment';
import { Post } from '../src/render/post';
import { TIERS, tierIndex } from '../src/render/quality';
import { createRenderer, fitRenderer } from '../src/render/renderer';
import { ShipView } from '../src/render/ships';
import { Effects } from '../src/render/fx';
import { CameraRig, type CameraView } from '../src/render/camera';
import { glowTexture } from '../src/render/textures';
import { setLightLevel, setLivery, setLiverySweep, setMark } from '../src/render/wayward';
import { FITTED } from '../src/render/fitted';
import { newShip } from '../src/sim/ship';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'three';
const heat = Number(params.get('heat') ?? '0.6');
const spin = params.get('spin') === '1';
// ?livery=1: the yellow repaint after the rename
const livery = params.get('livery') === '1';
// ?sweep=<model x>: freeze the rename's livery pass there (+3.4 the bow, -3.4 the stern)
const sweep = params.get('sweep');
// ?hit=<bearing degrees>&age=<seconds into the flare>: freeze a shield flare from that bearing (0 ahead, 90 to starboard); &abs=1 a hit the shield absorbed
const hitBearing = params.get('hit');
const hitAge = Number(params.get('age') ?? '0.15');
// ?plates=<left>&maxplates=<of>: show the wounds for the plates lost (default: none lost)
const plates = Number(params.get('plates') ?? '3'), maxPlates = Number(params.get('maxplates') ?? '3');
const tier = TIERS[Math.max(0, tierIndex(params.get('quality') ?? 'high'))]!;

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = createRenderer(canvas, tier);
const scene = new Scene();
const env = new Environment(scene, renderer);
env.setShadow(tier.shadow);
const camera = new PerspectiveCamera(32, 1, 0.05, 4000);
const post = new Post(renderer, scene, camera, tier);
const ship = new ShipView();
scene.add(ship.root);
const fx = new Effects(scene, glowTexture(), renderer);
// ?rcs=jink|flip|turn: hold the attitude jets firing (a jink to port, so the starboard flank fires, the flip of a break, a turn swinging to and fro)
const rcs = params.get('rcs');
(window as unknown as { ship: ShipView }).ship = ship;
setLivery(livery);
// ?mark=0..1: the registry struck out and the name written (Ned's yard); ?lights=<level>: her lights as the scan arch leaves them
setMark(Number(params.get('mark') ?? '0'), params.get('covenant') === '1');
setLightLevel(Number(params.get('lights') ?? '1'));
ship.setDamage(plates, maxPlates);
// ?fit=all (every upgrade at its top level), or ?fit=tp_bay,ph_emitters:3 (ids, optional level): the fittings on the hull
const fitParam = params.get('fit');
const fitLevels: Record<string, number> = {};
if (fitParam === 'all') for (const [id, parts] of Object.entries(FITTED)) fitLevels[id] = parts.length;
else if (fitParam) for (const e of fitParam.split(',')) { const [id, n] = e.split(':'); fitLevels[id!] = Number(n ?? '9'); }
// ?use=0..1: the run's wear (chips, grime, soot, scorch marks)
ship.setFit(fitLevels, Number(params.get('use') ?? '0'));
// ?inspect=<id>[:level]: fit that upgrade a moment after the start, to see the teal inspection trace on the new part
const inspectFit = params.get('inspect');
let inspectDone = false;
// ?cargo=0..1: the hold's fill
ship.setCargo(Number(params.get('cargo') ?? '1'));
if (sweep !== null) setLiverySweep(Number(sweep));
const s = newShip();
s.heading = 0;
s.thrust = heat;
s.invuln = 0;
ship.speedFrac = Number(params.get('speed') ?? '0.5'); // ?speed=0..1 and ?yaw=<rad/s>: the lean
s.yawRate = Number(params.get('yaw') ?? '0');

// where the camera sits, in the model's frame (nose +X, starboard +Z), and what it looks at
const VIEWS: Record<string, [number, number, number, number, number, number]> = {
  chase: [-5.2, 2.6, 0, 0.6, 0, 0],
  three: [2.6, 1.9, 3.4, -0.2, 0, 0],
  rear: [-3.6, 1.5, 2.2, 0, 0, 0],
  side: [0, 0.3, 5.2, 0, 0, 0],
  top: [0.01, 6, 0, 0, 0, 0],
  front: [4.6, 0.8, 0.6, 0, 0, 0],
  drive: [-3.3, 0.5, 1.4, -1.6, 0, 0.9],
  close: [-0.6, 1.5, 2.2, -0.3, 0.2, 0.2],
  hull: [0.5, 2.2, 1.7, 0.5, 0.3, 0],
  sidep: [0.4, 0.5, -3.2, 0.4, 0.1, 0],
  sidew: [0.9, 0.6, 2.4, 0.9, 0.1, 0],
  // the stern face up close
  stern: [-4.3, 0.7, 0.9, -1.2, 0, 0],
};
// ?view=game: the flight camera itself (render/camera.ts), at ?zoom=0..2 and ?cam=chase|cinematic|cockpit: the ship as played
const rig = view === 'game' ? new CameraRig() : null;
if (rig) { rig.zoom = Number(params.get('zoom') ?? '1'); rig.view = (params.get('cam') ?? 'chase') as CameraView; }
const subject = { x: 0, z: 0, heading: 0, yawRate: 0, speedFrac: 0 };
const fit = () => {
  fitRenderer(renderer, tier);
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
  rig?.resize(canvas.clientWidth, canvas.clientHeight, 0);
  if (rig) { subject.speedFrac = ship.speedFrac; rig.snap(subject); }
  post.setSize(canvas.clientWidth, canvas.clientHeight);
};
new ResizeObserver(fit).observe(canvas);
fit();

// ?shield=1: a standing charge; ?ready=<0..1>: freeze the charge-complete shimmer at that point (1 just started)
const shield = params.get('shield') === '1', ready = params.get('ready');
let last = performance.now(), t = 0, hitDone = false;
const frame = (now: number) => {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  t += dt;
  const [x, y, z, lx, ly, lz] = VIEWS[view] ?? VIEWS.three!;
  const a = spin ? t * 0.4 : 0, c = Math.cos(a), sn = Math.sin(a);
  // three.js yaw: heading 0 keeps the model's +X; the bench swings the camera, not the ship
  camera.position.set(x * c - z * sn, y, x * sn + z * c);
  camera.lookAt(lx, ly, lz);
  if (rig) {
    subject.yawRate = s.yawRate;
    subject.speedFrac = ship.speedFrac;
    rig.update(subject, dt, true);
    camera.position.copy(rig.camera.position);
    camera.quaternion.copy(rig.camera.quaternion);
    ship.root.visible = !rig.inCockpit;
    if (camera.fov !== rig.camera.fov) { camera.fov = rig.camera.fov; camera.updateProjectionMatrix(); }
  }
  // ?view=hulk&n=<0..3>: look at one of the sky's dead hulks from 160 units off, for judging them
  if (view === 'hulk') {
    const hs = (env as unknown as { parallax: { hulks: Array<{ g: { position: { x: number; y: number; z: number } } }> } }).parallax.hulks, h = hs[Number(params.get('n') ?? '0') % hs.length]!.g.position;
    camera.position.set(h.x - 120, h.y + 70, h.z + 90);
    camera.lookAt(h.x, h.y, h.z);
  }
  if (hitBearing !== null && !hitDone) {
    const b = Number(hitBearing) * Math.PI / 180;
    ship.flareShield(params.get('abs') === '1', Math.cos(b) * 5, Math.sin(b) * 5);
    ship.update(s, hitAge, true);
    hitDone = true;
  }
  if (inspectFit && !inspectDone && t > 0.3) {
    inspectDone = true;
    const [id, n] = inspectFit.split(':');
    ship.setFit({ ...fitLevels, [id!]: Number(n ?? '1') }, Number(params.get('use') ?? '0'));
  }
  if (shield) ship.status.charged = 1;
  if (ready !== null) { ship.status.charged = 0; ship.update(s, 0, true); ship.status.charged = 1; ship.update(s, (1 - Number(ready)) * 0.7, true); }
  else {
    if (rcs === 'jink') { s.rollT = 0.02; s.rollDir = -1; }
    if (rcs === 'flip') s.breakT = 0.02;
    if (rcs === 'turn') s.yawRate = Math.sin(t * 7) * 1.4;
    ship.update(s, hitBearing !== null ? 0 : dt, true);
  }
  if (rcs) { fx.setViewportHeight(canvas.clientHeight); ship.rcs(fx, 0, 0, dt); fx.update(dt); }
  env.update(camera, 0, 0, 0, 0, dt);
  // ?fight=gutter|custody|office|voice|thren: the rim as in a fight with that faction
  const fight = params.get('fight');
  env.fight(fight ? NEON[fight as Faction] ?? null : null, fight ? 1 : 0);
  if (!post.render(dt)) renderer.render(scene, camera);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);

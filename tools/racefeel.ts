// The race feel bench: see tools/racefeel.html. It drives the real sim (src/sim/race) and changes the real numbers
// (src/content/race.ts) in place, so what it measures is what a race does.

import type { DuelShipId } from '../src/content/duel';
import { DRIFT, HELM, RACE_SHIPS, RAIL, TO_NINETY, TRACKS, type TrackId } from '../src/content/race';
import { readRacePad } from '../src/race/pad';
import { assist } from '../src/sim/race/assist';
import { stage, type RaceControls } from '../src/sim/race/drive';
import { RACE_STEP, RaceWorld } from '../src/sim/race/world';

type Num = Record<string, number | number[] | object>;
const W = <T>(o: T): Num => o as unknown as Num;

const canvas = document.getElementById('c') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;
const side = document.getElementById('side')!;
const read = document.getElementById('read')!;

let trackId: TrackId = 'kellern', ship: DuelShipId = 'c_patrol', help = false, hold = false, zoom = 4;
const trail: Array<{ x: number; z: number; k: number }> = [];
const keys = new Set<string>();
// measures: 0 to 90% from the go, each stage's time in the drift now, the last drift's let-go
let ninety = -1, goAt = -1, driftAt = -1, stageAt: number[] = [], lastDrift = '', rails = 0, lapStart = 0, lastLap = 0;
let w = newWorld();

function newWorld(): RaceWorld {
  const world = new RaceWorld(trackId, [{ ship, bot: false }], 1);
  trail.length = 0; ninety = -1; goAt = -1; rails = 0; lapStart = 0; lastLap = 0;
  return world;
}

window.addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyR') w = newWorld(); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('wheel', (e) => { zoom = Math.max(1, Math.min(12, zoom * (e.deltaY > 0 ? 0.9 : 1.1))); e.preventDefault(); }, { passive: false });

function controls(): RaceControls {
  const pad = readRacePad();
  const k = (c: string): boolean => keys.has(c);
  const turn = Math.max(-1, Math.min(1, (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + pad.stick));
  const go = k('KeyW') || k('ArrowUp') || pad.accel > 0.3, brake = k('KeyS') || k('ArrowDown') || pad.brake;
  const count = w.state.phase === 'count';
  const c: RaceControls = {
    turn, thrust: count ? (go ? 1 : 0) : brake ? 0 : hold ? (go ? 1 : 0) : 1,
    drift: k('ShiftLeft') || k('ShiftRight') || pad.drift, boost: k('KeyE') || pad.boost, item: false,
  };
  const r = w.state.racers[0]!;
  return help && !count ? assist(w.track, r, c) : c;
}

function step(): void {
  const r = w.state.racers[0]!, was = { drift: r.drift, charge: r.charge, lap: r.lap };
  w.step([controls()]);
  const st = w.state;
  for (const e of w.events) if (e.type === 'rail') rails++;
  w.events.length = 0;
  if (st.phase === 'race' && goAt < 0) goAt = st.clock;
  const v = Math.hypot(r.s.vx, r.s.vz);
  if (ninety < 0 && goAt >= 0 && v >= RACE_SHIPS[ship].top * 0.9) ninety = st.clock - goAt;
  if (r.drift !== 0 && was.drift === 0) { driftAt = st.clock; stageAt = []; }
  if (r.drift !== 0 && stage(r.charge) > stageAt.length) stageAt.push(st.clock - driftAt);
  if (r.drift === 0 && was.drift !== 0) lastDrift = `stage ${stage(was.charge)} after ${(st.clock - driftAt).toFixed(2)} s (${stageAt.map((x) => x.toFixed(2)).join(' / ') || 'none'})`;
  if (r.lap > was.lap) { if (was.lap > 0) lastLap = st.clock - lapStart; lapStart = st.clock; }
  trail.push({ x: r.s.x, z: r.s.z, k: r.drift !== 0 ? 1 + stage(r.charge) : r.push > 0 ? 5 : 0 });
  if (trail.length > 900) trail.shift();
}

const TRAIL = ['#4b5a66', '#d8c79a', '#3fd3d6', '#6f9de0', '#f2f6fa', '#47c9e8'];

function draw(): void {
  const dpr = devicePixelRatio || 1, cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (canvas.width !== cw * dpr) { canvas.width = cw * dpr; canvas.height = ch * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#070b10'; g.fillRect(0, 0, cw, ch);
  const r = w.state.racers[0]!, t = w.track;
  const ox = 290 + (cw - 290) / 2, oy = ch / 2;
  const X = (x: number): number => ox + (x - r.s.x) * zoom, Y = (z: number): number => oy + (z - r.s.z) * zoom;
  // the lane: its two rails, the centre line, the racing line
  const edge = (sign: number): void => {
    g.beginPath();
    for (let i = 0; i <= t.n; i++) {
      const j = i % t.n, ex = -t.tz[j]! * t.half[j]! * sign, ez = t.tx[j]! * t.half[j]! * sign;
      if (i === 0) g.moveTo(X(t.x[j]! + ex), Y(t.z[j]! + ez)); else g.lineTo(X(t.x[j]! + ex), Y(t.z[j]! + ez));
    }
    g.stroke();
  };
  g.lineWidth = 2; g.strokeStyle = '#7d8c96'; edge(1); edge(-1);
  g.lineWidth = 1; g.setLineDash([4, 6]); g.strokeStyle = '#25343e'; edge(0);
  g.strokeStyle = '#1f4d55';
  g.beginPath();
  for (let i = 0; i <= t.n; i++) { const j = i % t.n, l = t.line[j]!; const px = t.x[j]! - t.tz[j]! * l, pz = t.z[j]! + t.tx[j]! * l; if (i === 0) g.moveTo(X(px), Y(pz)); else g.lineTo(X(px), Y(pz)); }
  g.stroke(); g.setLineDash([]);
  // the start line
  const s0 = t.rings[0] ?? 0, lx = -t.tz[s0]! * t.half[s0]!, lz = t.tx[s0]! * t.half[s0]!;
  g.strokeStyle = '#d8c79a'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(t.x[s0]! - lx), Y(t.z[s0]! - lz)); g.lineTo(X(t.x[s0]! + lx), Y(t.z[s0]! + lz)); g.stroke();
  // the trail, coloured by what the ship was doing: grey flying, gold drift, stage colours, teal boost
  g.lineWidth = 3;
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1]!, b = trail[i]!;
    g.strokeStyle = TRAIL[b.k]!; g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke();
  }
  // the ship: a dart along its nose, its velocity as a line
  const h = r.s.heading, fx = Math.cos(h), fz = -Math.sin(h), sx = -fz, sz = fx, L = 2.2 * zoom;
  g.fillStyle = r.safe > 0 ? '#3fd3d6' : '#9db8d8';
  g.beginPath(); g.moveTo(ox + fx * L, oy + fz * L); g.lineTo(ox - fx * L * 0.7 + sx * L * 0.6, oy - fz * L * 0.7 + sz * L * 0.6); g.lineTo(ox - fx * L * 0.7 - sx * L * 0.6, oy - fz * L * 0.7 - sz * L * 0.6); g.closePath(); g.fill();
  g.strokeStyle = '#f2f6fa'; g.lineWidth = 1; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + r.s.vx * zoom * 0.25, oy + r.s.vz * zoom * 0.25); g.stroke();
  const st = RACE_SHIPS[ship], v = Math.hypot(r.s.vx, r.s.vz);
  read.textContent = [
    `speed     ${v.toFixed(1)}  (${Math.round((v / st.top) * 100)}% of ${st.top})`,
    `helm      ${r.s.helm.toFixed(2)}`,
    `drift     ${r.drift === 0 ? '-' : r.drift > 0 ? 'right' : 'left'}  stage ${stage(r.charge)}  charge ${r.charge.toFixed(2)}`,
    `stages at ${stageAt.map((x) => x.toFixed(2)).join(' / ') || '-'}`,
    `last      ${lastDrift || '-'}`,
    `boost     ${r.push > 0 ? `${r.push.toFixed(2)} s x${r.pushK.toFixed(2)}` : '-'}  tank ${Math.round(r.tank * 100)}%`,
    `0 to 90%  ${ninety >= 0 ? `${ninety.toFixed(2)} s` : '-'}  (want ${TO_NINETY[st.build]})`,
    `rails     ${rails}   lap ${r.lap}  last ${lastLap ? lastLap.toFixed(2) : '-'}`,
    `spin      ${r.spin > 0 ? r.spin.toFixed(2) : '-'}  safe ${r.safe > 0 ? r.safe.toFixed(2) : '-'}`,
  ].join('\n');
}

// ── the panel ──
function slider(parent: HTMLElement, name: string, get: () => number, set: (v: number) => void, min: number, max: number, stepBy: number): void {
  const l = document.createElement('label'), out = document.createElement('output'), inp = document.createElement('input');
  inp.type = 'range'; inp.min = String(min); inp.max = String(max); inp.step = String(stepBy); inp.value = String(get());
  out.textContent = String(get());
  inp.addEventListener('input', () => { set(Number(inp.value)); out.textContent = inp.value; });
  l.append(name, out, inp);
  parent.append(l);
}
function heading(text: string): void { const h = document.createElement('h2'); h.textContent = text; side.append(h); }
function panel(): void {
  side.replaceChildren();
  const h1 = document.createElement('h1'); h1.textContent = 'Race feel bench';
  const p = document.createElement('p'); p.textContent = 'A/D steer, Shift drift, S brake, E boost, W on the lights, R restart, wheel zooms. A pad works too.';
  side.append(h1, p);
  const pick = <T extends string>(opts: readonly T[], at: T, on: (v: T) => void): void => {
    const s = document.createElement('select');
    for (const o of opts) { const e = document.createElement('option'); e.value = o; e.textContent = o; s.append(e); }
    s.value = at; s.addEventListener('change', () => on(s.value as T)); side.append(s, ' ');
  };
  pick(TRACKS.map((x) => x.id), trackId, (v) => { trackId = v; w = newWorld(); });
  pick(Object.keys(RACE_SHIPS) as DuelShipId[], ship, (v) => { ship = v; w = newWorld(); panel(); });
  const box = (name: string, get: () => boolean, set: (v: boolean) => void): void => {
    const l = document.createElement('label'), c = document.createElement('input');
    l.className = 'chk'; c.type = 'checkbox'; c.checked = get(); c.addEventListener('change', () => set(c.checked));
    l.append(c, name); side.append(l);
  };
  heading('Settings');
  box('Steering help', () => help, (v) => { help = v; });
  box('Hold to accelerate', () => hold, (v) => { hold = v; });
  const helm = W(HELM), drift = W(DRIFT), rail = W(RAIL), stages = DRIFT.stages as unknown as number[], loss = RAIL.loss as unknown as number[];
  const sh = W(RACE_SHIPS[ship]);
  heading(`Ship: ${ship}`);
  slider(side, 'top speed', () => sh.top as number, (v) => { sh.top = v; }, 30, 60, 0.1);
  slider(side, 'pickup (accel)', () => sh.accel as number, (v) => { sh.accel = v; }, 15, 50, 0.1);
  slider(side, 'turn', () => sh.turn as number, (v) => { sh.turn = v; }, 1, 4, 0.05);
  slider(side, 'grip', () => sh.grip as number, (v) => { sh.grip = v; }, 1, 12, 0.1);
  heading('Helm');
  slider(side, 'rise (s)', () => helm.rise as number, (v) => { helm.rise = v; }, 0.02, 0.4, 0.01);
  slider(side, 'fall (s)', () => helm.fall as number, (v) => { helm.fall = v; }, 0.02, 0.4, 0.01);
  heading('Drift');
  slider(side, 'grip share', () => drift.grip as number, (v) => { drift.grip = v; }, 0.05, 1, 0.01);
  slider(side, 'turn share', () => drift.turn as number, (v) => { drift.turn = v; }, 0.8, 2.5, 0.05);
  slider(side, 'least helm', () => drift.least as number, (v) => { drift.least = v; }, 0, 1, 0.05);
  slider(side, 'hop (s)', () => drift.hop as number, (v) => { drift.hop = v; }, 0, 0.6, 0.02);
  slider(side, 'stage 1 (s)', () => stages[0]!, (v) => { stages[0] = v; }, 0.2, 2, 0.05);
  slider(side, 'stage 2 (s)', () => stages[1]!, (v) => { stages[1] = v; }, 0.5, 3, 0.05);
  slider(side, 'stage 3 (s)', () => stages[2]!, (v) => { stages[2] = v; }, 1, 4, 0.05);
  heading('Rails');
  slider(side, 'graze loss', () => loss[0]!, (v) => { loss[0] = v; }, 0, 0.5, 0.01);
  slider(side, 'hard loss', () => loss[1]!, (v) => { loss[1] = v; }, 0, 0.6, 0.01);
  slider(side, 'nose turn', () => rail.turn as number, (v) => { rail.turn = v; }, 0, 1, 0.05);
  const copy = document.createElement('button');
  copy.textContent = 'Copy as code';
  copy.addEventListener('click', () => {
    const text = [
      `export const HELM = ${JSON.stringify(HELM).replace(/"/g, '')} as const;`,
      `export const RAIL = ${JSON.stringify(RAIL).replace(/"/g, '')} as const;`,
      `// DRIFT: grip ${DRIFT.grip}, turn ${DRIFT.turn}, least ${DRIFT.least}, hop ${DRIFT.hop}, stages [${DRIFT.stages.join(', ')}]`,
      `// ${ship}: top ${sh.top}, accel ${sh.accel}, turn ${sh.turn}, grip ${sh.grip}`,
    ].join('\n');
    void navigator.clipboard?.writeText(text);
    copy.textContent = 'Copied';
    setTimeout(() => { copy.textContent = 'Copy as code'; }, 1200);
  });
  const restart = document.createElement('button');
  restart.textContent = 'Restart (R)';
  restart.addEventListener('click', () => { w = newWorld(); });
  side.append(copy, restart);
}
panel();

let last = performance.now(), acc = 0;
function frame(now: number): void {
  acc = Math.min(0.25, acc + (now - last) / 1000);
  last = now;
  while (acc >= RACE_STEP) { step(); acc -= RACE_STEP; }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

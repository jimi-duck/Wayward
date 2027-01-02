// The race track bench: see tools/racetrack.html. It builds tracks from their rows in src/content/race.ts and races
// the real sim on them (src/sim/race), so what it shows and measures is what a race does.

import { BENCH_TRACKS, BLAST, CLASS_IDS, CUPS, FREIGHT, KIT_IDS, kitOf, TRACKS, type ClassId, type KitId, type TrackDef } from '../src/content/race';
import { blastIn, buildTrack, freighterAt, liftOf, place, type Track } from '../src/sim/race/track';
import { surveyField, surveyTrack, type TrackSurvey } from '../src/sim/race/survey';
import { RACE_STEP, RaceWorld } from '../src/sim/race/world';

/** The lap a track is built for at Pilot (docs/RACE.md "Tracks"): 40 to 50 seconds. */
const LAP = [40, 50] as const;
const ALL: readonly TrackDef[] = [...TRACKS, ...BENCH_TRACKS];
const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;
const side = document.getElementById('side')!;

let def: TrackDef = ALL.find((d) => d.id === params.get('track')) ?? ALL[0]!;
let kit: KitId | 'auto' = KIT_IDS.find((k) => k === params.get('kit')) ?? 'auto';
let cls: ClassId = CLASS_IDS.find((c) => c === params.get('cls')) ?? 'pilot';
let seeds = 6;
let track: Track = buildTrack(def);
let survey: TrackSurvey | null = null;
let live = newLive();

function newLive(): RaceWorld {
  return new RaceWorld(def.id, surveyField(cls, 7), 7, undefined, track, { cls });
}

function pick(d: TrackDef): void {
  def = d; track = buildTrack(d); survey = null; live = newLive();
  const u = new URL(location.href);
  u.searchParams.set('track', d.id);
  history.replaceState(null, '', u);
  panel();
}

// ── the plan ──
const cupOf = (d: TrackDef): string => CUPS.find((c) => c.tracks.includes(d.id))?.name ?? (BENCH_TRACKS.includes(d) ? 'bench' : 'no cup');

function draw(): void {
  const dpr = devicePixelRatio || 1, cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (canvas.width !== cw * dpr) { canvas.width = cw * dpr; canvas.height = ch * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#070b10'; g.fillRect(0, 0, cw, ch);
  const t = track, left = 300, chartH = Math.round(Math.min(120, ch * 0.2));
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
  const fit = (x: number, z: number): void => { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); };
  for (let i = 0; i < t.n; i++) fit(t.x[i]!, t.z[i]!);
  for (const r of t.rocks) fit(r.x, r.z);
  for (const d of def.dress ?? []) { const p = place(t, Math.round(d.at * t.n) % t.n, d.off); fit(p.x, p.z); }
  const pad = 30, w = cw - left - 40, h = ch - chartH - 60;
  const k = Math.min(w / (maxx - minx + pad * 2), h / (maxz - minz + pad * 2));
  const ox = left + 20 + (w - (maxx - minx) * k) / 2, oy = 20 + (h - (maxz - minz) * k) / 2;
  const X = (x: number): number => ox + (x - minx) * k, Y = (z: number): number => oy + (z - minz) * k;
  let ymin = 0, ymax = 0;
  for (let i = 0; i < t.n; i++) { ymin = Math.min(ymin, t.y[i]!); ymax = Math.max(ymax, t.y[i]!); }
  // the lane, lighter the higher it climbs
  for (let i = 0; i < t.n; i++) {
    const j = (i + 1) % t.n;
    if (t.warp[i] || t.warp[j]) continue;
    const a = place(t, i, -t.half[i]!), b = place(t, i, t.half[i]!), c = place(t, j, t.half[j]!), d = place(t, j, -t.half[j]!);
    const up = ymax > ymin ? (t.y[i]! - ymin) / (ymax - ymin) : 0;
    g.fillStyle = `rgba(${40 + 60 * up}, ${70 + 80 * up}, ${92 + 90 * up}, 0.55)`;
    g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.lineTo(X(c.x), Y(c.z)); g.lineTo(X(d.x), Y(d.z)); g.closePath(); g.fill();
  }
  const line = (off: (i: number) => number, style: string, width: number, dash: number[] = []): void => {
    g.strokeStyle = style; g.lineWidth = width; g.setLineDash(dash); g.beginPath();
    let pen = false;
    for (let i = 0; i <= t.n; i++) {
      const j = i % t.n;
      if (t.warp[j]) { pen = false; continue; }
      const p = place(t, j, off(j));
      if (!pen) g.moveTo(X(p.x), Y(p.z)); else g.lineTo(X(p.x), Y(p.z));
      pen = true;
    }
    g.stroke(); g.setLineDash([]);
  };
  line((i) => t.half[i]!, '#3fd3d6', 1.5);
  line((i) => -t.half[i]!, '#3fd3d6', 1.5);
  // shortcuts: the open edge in gold, and the straight line across the dust, dashed
  for (const c of t.cuts) {
    g.strokeStyle = '#d8c79a'; g.lineWidth = 2.5; g.beginPath();
    for (let i = c.i0, first = true; i !== c.i1; i = (i + 1) % t.n, first = false) { const p = place(t, i, c.side * t.half[i]!); if (first) g.moveTo(X(p.x), Y(p.z)); else g.lineTo(X(p.x), Y(p.z)); }
    g.stroke();
    const a = place(t, c.i0, c.side * t.half[c.i0]!), b = place(t, c.i1, c.side * t.half[c.i1]!);
    g.setLineDash([3, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke(); g.setLineDash([]);
  }
  line((i) => t.line[i]!, '#6f9de0', 1, [5, 5]);
  // warps: a dashed jump between the gates
  g.strokeStyle = '#3fd3d6'; g.setLineDash([2, 6]);
  for (const wp of t.warps) { g.beginPath(); g.moveTo(X(t.x[wp.i0]!), Y(t.z[wp.i0]!)); g.lineTo(X(t.x[wp.i1]!), Y(t.z[wp.i1]!)); g.stroke(); }
  g.setLineDash([]);
  // the bank: a tick on the low edge, longer the harder it leans; a twist's middle gets a ring
  for (let i = 0; i < t.n; i += 4) {
    const s = Math.sin(t.roll[i]!), c = Math.cos(t.roll[i]!);
    if (Math.abs(s) < 0.08 || c < 0.2) continue;
    const low = Math.sign(s) * t.half[i]!, a = place(t, i, low), b = place(t, i, low + Math.sign(s) * 14 * Math.abs(s));
    g.strokeStyle = '#8fb3c4'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke();
  }
  for (let i = 0; i < t.n; i += 2) if (Math.cos(t.roll[i]!) < -0.98) { g.strokeStyle = '#f2f6fa'; g.beginPath(); g.arc(X(t.x[i]!), Y(t.z[i]!), 7, 0, Math.PI * 2); g.stroke(); }
  // rings, the line, strips, pods, rocks, fences, dressing, the grid
  for (const [n, ri] of t.rings.entries()) {
    const a = place(t, ri, -t.half[ri]! - 3), b = place(t, ri, t.half[ri]! + 3);
    g.strokeStyle = n === 0 ? '#f2f6fa' : '#8fb3c4'; g.lineWidth = n === 0 ? 4 : 1.5;
    g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke();
  }
  g.fillStyle = 'rgba(63, 211, 214, 0.5)';
  for (const sp of t.strips) for (let i = sp.i0; i !== sp.i1; i = (i + 1) % t.n) { const p = place(t, i, sp.off); g.fillRect(X(p.x) - (sp.w * k) / 2, Y(p.z) - (sp.w * k) / 2, sp.w * k, sp.w * k); }
  g.fillStyle = '#f2f6fa';
  for (const c of t.crates) { g.beginPath(); g.arc(X(c.x), Y(c.z), 2, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#4b5a66';
  for (const r of t.rocks) { g.beginPath(); g.arc(X(r.x), Y(r.z), r.r * k, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = '#d8c79a'; g.lineWidth = 3;
  for (const f of t.fences) { const a = place(t, f.i, -t.half[f.i]!), b = place(t, f.i, t.half[f.i]!); g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke(); }
  g.fillStyle = '#2a3a46'; g.font = '10px system-ui'; g.textAlign = 'center';
  for (const d of def.dress ?? []) { const i = Math.round(d.at * t.n) % t.n, p = place(t, i, d.off); g.fillRect(X(p.x) - 4, Y(p.z) - 4, 8, 8); g.fillStyle = '#6d7d88'; g.fillText(d.kind, X(p.x), Y(p.z) - 7); g.fillStyle = '#2a3a46'; }
  for (const p of def.props ?? []) { g.strokeStyle = '#6d7d88'; g.lineWidth = 1; g.strokeRect(X(p.x) - 10, Y(p.z) - 10, 20, 20); }
  g.fillStyle = '#8fb3c4';
  for (const s of t.grid) g.fillRect(X(s.x) - 1.5, Y(s.z) - 1.5, 3, 3);
  // every tenth of the lap, outside the lane: where a row's shares land
  g.fillStyle = '#4f6470'; g.font = '10px system-ui'; g.textAlign = 'center';
  for (let k = 1; k < 10; k++) {
    const i = Math.round((k / 10) * t.n) % t.n, side = t.bend[i]! > 0 ? -1 : 1, p = place(t, i, side * (t.half[i]! + 14));
    g.fillText(`${k * 10}%`, X(p.x), Y(p.z) + 3);
  }
  // where the bots scrape most: gold rings, worst first
  if (survey) survey.hot.forEach((hs, n) => {
    const i = (hs.i + Math.round(10 / (t.len / t.n))) % t.n;
    g.strokeStyle = '#d8c79a'; g.lineWidth = 2; g.beginPath(); g.arc(X(t.x[i]!), Y(t.z[i]!), 14, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d8c79a'; g.font = '11px system-ui'; g.fillText(String(n + 1), X(t.x[i]!), Y(t.z[i]!) + 4);
  });
  // the freighter crossings: the lane they run along, dashed past the edges, and each freighter where it is now
  for (const c of t.crossers) {
    const h = t.half[c.i]!, a = place(t, c.i, -h - FREIGHT.reach), b = place(t, c.i, h + FREIGHT.reach);
    g.strokeStyle = '#d8c79a'; g.lineWidth = 1; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke(); g.setLineDash([]);
    const f = freighterAt(c, h, live.state.clock);
    if (!f.moving) continue;
    const p = place(t, c.i, f.lat - (f.dir * FREIGHT.len) / 2), q = place(t, c.i, f.lat + (f.dir * FREIGHT.len) / 2);
    g.lineWidth = Math.max(3, FREIGHT.beam * 2 * k); g.beginPath(); g.moveTo(X(p.x), Y(p.z)); g.lineTo(X(q.x), Y(q.z)); g.stroke();
  }
  // inside a wreck: the lane boxed in grey
  g.fillStyle = 'rgba(120, 128, 136, 0.45)';
  for (let i = 0; i < t.n; i++) if (t.hall[i] || t.gas[i]) { const p = place(t, i, 0), w = (t.half[i]! + 3) * 2 * k; g.fillRect(X(p.x) - w / 2, Y(p.z) - w / 2, w, w); }
  // ice, a pale frost over the lane; each blast charge its reach, the ring filling gold as it arms
  g.fillStyle = 'rgba(220, 236, 250, 0.35)';
  for (let i = 0; i < t.n; i++) if (t.icy[i]) { const p = place(t, i, 0), w = t.half[i]! * 2 * k; g.fillRect(X(p.x) - w / 2, Y(p.z) - w / 2, w, w); }
  for (const b of t.blasts) {
    const p = place(t, b.i, b.lat), armed = blastIn(b, live.state.clock) < BLAST.warn;
    g.strokeStyle = '#d8c79a'; g.lineWidth = armed ? 3 : 1;
    g.beginPath(); g.arc(X(p.x), Y(p.z), BLAST.r * k, 0, Math.PI * 2); g.stroke();
  }
  // the field, flying it now: you steel blue, the rest pale
  live.state.racers.forEach((r, n) => {
    if (!r) return;
    g.fillStyle = n === 0 ? '#6f9de0' : '#cfd8de';
    g.beginPath(); g.arc(X(r.s.x), Y(r.s.z), n === 0 ? 4 : 3, 0, Math.PI * 2); g.fill();
  });
  // the lift along the lap: height (steel blue) and roll (teal, a whole turn top to bottom)
  const cx0 = left + 20, cy0 = ch - chartH - 20, cwid = cw - left - 40;
  g.strokeStyle = '#1d2a33'; g.lineWidth = 1; g.strokeRect(cx0, cy0, cwid, chartH);
  g.fillStyle = '#8fb3c4'; g.textAlign = 'left'; g.font = '11px system-ui';
  g.fillText(`height ${ymin.toFixed(0)} to ${ymax.toFixed(0)} units`, cx0 + 6, cy0 + 14);
  g.fillStyle = '#3fd3d6'; g.fillText('roll', cx0 + 6, cy0 + 28);
  const plot = (v: (i: number) => number, lo: number, hi: number, style: string): void => {
    g.strokeStyle = style; g.lineWidth = 1.5; g.beginPath();
    let was = NaN;
    for (let i = 0; i < t.n; i++) {
      const at = v(i), x = cx0 + (i / t.n) * cwid, y = cy0 + chartH - 8 - ((at - lo) / Math.max(1e-6, hi - lo)) * (chartH - 16);
      // a twist wraps from a half turn one way to a half turn the other: lift the pen there
      if (i === 0 || Math.abs(at - was) > (hi - lo) / 2) g.moveTo(x, y); else g.lineTo(x, y);
      was = at;
    }
    g.stroke();
  };
  plot((i) => t.y[i]!, Math.min(ymin, -1), Math.max(ymax, 1), '#6f9de0');
  plot((i) => Math.atan2(Math.sin(t.roll[i]!), Math.cos(t.roll[i]!)), -Math.PI, Math.PI, '#3fd3d6');
  const me = live.state.racers[0];
  if (me) { g.strokeStyle = '#f2f6fa'; const x = cx0 + (me.i / t.n) * cwid; g.beginPath(); g.moveTo(x, cy0); g.lineTo(x, cy0 + chartH); g.stroke(); }
}

// ── the panel ──
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
function select<T extends string>(label: string, opts: ReadonlyArray<[T, string]>, at: T, on: (v: T) => void): void {
  const row = el('div', '', 'row'), s = el('select');
  for (const [v, name] of opts) { const o = el('option', name); o.value = v; s.append(o); }
  s.value = at; s.addEventListener('change', () => on(s.value as T));
  row.append(el('span', label), s);
  side.append(row);
}

/** How much of the lap is ice, in units. */
const icy = (t: Track): number => Math.round((t.icy.reduce((a, v) => a + v, 0) * t.len) / t.n);

function facts(): string {
  const t = track, step = t.len / t.n;
  let bends = 0, steep = 0;
  for (let i = 0; i < t.n; i++) {
    if (Math.abs(t.bend[i]!) > 1 / 60) bends++;
    steep = Math.max(steep, Math.abs(t.y[(i + 1) % t.n]! - t.y[i]!) / step);
  }
  // the banks and twists as written in the rows
  let bank = 0, twists = 0;
  for (const seg of def.path) { const l = liftOf(seg); if (!l) continue; bank = Math.max(bank, Math.abs(l.bank ?? 0)); if (l.twist) twists++; }
  const h = t.half.reduce((a, b) => Math.min(a, b), Infinity) * 2, H = t.half.reduce((a, b) => Math.max(a, b), 0) * 2;
  return [
    `${def.name} (${def.id}), ${cupOf(def)}`,
    `length    ${t.len.toFixed(0)} units, ${t.n} samples`,
    `width     ${h.toFixed(0)} to ${H.toFixed(0)}`,
    `bends     ${((bends / t.n) * 100).toFixed(0)}% under radius 60`,
    `pods      ${def.crates.length} rows, strips ${t.strips.length}, rocks ${t.rocks.length}`,
    `warps     ${t.warps.length}, fences ${t.fences.length}, shortcuts ${t.cuts.length}, freighters ${t.crossers.length}`,
    `hazards   blast charges ${t.blasts.length}, ice ${icy(t)} units, doors ${t.fences.filter((f) => f.door).length}`,
    `inside    ${units(t, t.hall.map((v) => (v === 1 ? 1 : 0)))} in a wreck, ${units(t, t.hall.map((v) => (v >= 2 ? 1 : 0)))} in a moon (hollow ${units(t, t.hall.map((v) => (v === 3 ? 1 : 0)))})`,
    `deep      pillars ${t.pillars.length}, gas ${units(t, t.gas)} units`,
    `lift      ${t.flat ? 'flat' : `climbs ${(Math.atan(steep) * 180 / Math.PI).toFixed(0)}°, banks ${bank}°, ${twists} twist${twists === 1 ? '' : 's'}`}`,
    `kit       ${kit === 'auto' ? `${kitOf(def)} (its cup's)` : kit}`,
  ].join('\n');
}

/** How many units of the lap a mask (1 per sample) covers. */
function units(t: Track, mask: ArrayLike<number>): number {
  let n = 0;
  for (let i = 0; i < mask.length; i++) n += mask[i]!;
  return Math.round((n * t.len) / t.n);
}

function report(): HTMLElement {
  const box = el('div');
  if (!survey) { box.append(el('p', 'Not surveyed yet.')); return box; }
  const s = survey, pct = (v: number): string => `${(v * 100).toFixed(1)}%`;
  const lapOk = cls !== 'pilot' || (s.lap >= LAP[0] && s.lap <= LAP[1]);
  const lines = [
    `races     ${s.finished}/${s.races} with everyone home`,
    `race      ${s.race.mean.toFixed(1)} s (${s.race.min.toFixed(1)} to ${s.race.max.toFixed(1)})`,
    `lap       ${s.lap.toFixed(1)} s, best ${s.best.toFixed(1)} s`,
    `off lane  ${pct(s.offLane)}, dust ${pct(s.dusty)}`,
    `shortcut  ${pct(s.cutting)} of the time out on one`,
    `rails     ${s.rails.toFixed(2)} a racer a lap`,
    `pods      ${s.pods.toFixed(2)} a racer a lap`,
    `tows      ${s.tows.toFixed(2)} a race`,
  ];
  box.append(el('pre', lines.join('\n')));
  box.append(el('p', cls === 'pilot' ? `Lap ${lapOk ? 'in' : 'outside'} the ${LAP[0]} to ${LAP[1]} s a Pilot lap is built for.` : 'Lap targets are for Pilot class.', lapOk ? 'ok' : 'warn'));
  if (s.hot.length) {
    box.append(el('h2', 'Where the bots scrape'));
    box.append(el('pre', s.hot.map((hs, n) => `${n + 1}. ${(hs.at * 100).toFixed(0).padStart(3)}% round  rails ${hs.rails.toFixed(2)}  off ${hs.off.toFixed(2)} s`).join('\n')));
  }
  return box;
}

function panel(): void {
  side.replaceChildren();
  side.append(el('h1', 'Race track bench'), el('p', 'A track from its rows: everything on it, its lift along the lap, eight bots flying it now. Survey races whole races at a class.'));
  select('Track', ALL.map((d): [string, string] => [d.id, `${d.name} (${cupOf(d)})`]), def.id, (id) => pick(ALL.find((d) => d.id === id)!));
  select('Kit', [['auto', 'Its cup’s'], ...KIT_IDS.map((k): [KitId, string] => [k, k])] as Array<[KitId | 'auto', string]>, kit, (v) => { kit = v; panel(); });
  select('Class', CLASS_IDS.map((c): [ClassId, string] => [c, c]), cls, (v) => { cls = v; survey = null; live = newLive(); panel(); });
  const row = el('div', '', 'row'), n = el('input');
  n.type = 'number'; n.min = '1'; n.max = '40'; n.value = String(seeds);
  n.addEventListener('change', () => { seeds = Math.max(1, Math.min(40, Number(n.value) || 6)); });
  row.append(el('span', 'Races'), n);
  side.append(row);
  const go = el('button', 'Survey');
  go.addEventListener('click', () => {
    go.textContent = 'Racing…'; go.disabled = true;
    setTimeout(() => { survey = surveyTrack(track, { cls, seeds }); panel(); }, 30);
  });
  const fly = el('button', 'Fly it');
  fly.addEventListener('click', () => { window.open(`/?race&go&bots&track=${def.id}${kit === 'auto' ? '' : `&kit=${kit}`}`, '_blank'); });
  const again = el('button', 'Restart');
  again.addEventListener('click', () => { live = newLive(); });
  side.append(go, fly, again);
  side.append(el('h2', 'The track'), el('pre', facts()));
  side.append(el('h2', 'Survey'), report());
}

// ── the loop: the live race in real time ──
let last = performance.now(), acc = 0;
function frame(now: number): void {
  acc = Math.min(0.25, acc + (now - last) / 1000); last = now;
  while (acc >= RACE_STEP) { live.step([]); live.events.length = 0; acc -= RACE_STEP; if (live.state.phase === 'done') live = newLive(); }
  draw();
  requestAnimationFrame(frame);
}
panel();
requestAnimationFrame(frame);

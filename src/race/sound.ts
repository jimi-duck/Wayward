import { CHORDS, CUES, ENGINE, LEVEL, THEME, type CueId, type CuePart, type ThemePart } from '../content/racesound';
import { RACE, RACE_SHIPS, type ItemId } from '../content/race';
import { duelShip, type DuelShipId } from '../content/duel';
import { stage } from '../sim/race/drive';
import type { RaceEvent, RaceState } from '../sim/race/world';

// ── Wayward Race's sound (docs/RACE.md "Sound") ──
// All of it is made here with Web Audio from the rows in content/racesound.ts: the engine, the cues the race's events
// call for, and the theme. Nothing is made until the first press or tap (browsers won't start sound before one). The rest
// of Wayward stays silent. Only your own ship's events are heard at full strength; a knock or a blast elsewhere is heard
// by how far off it is, and the nearest rival is heard going by.

export type SoundLevel = 'on' | 'quiet' | 'off';

/** The cue an event calls for, if it's one you'd hear: yours, or (for knocks and blasts) anyone's near enough. */
export function cueFor(e: RaceEvent, me: number, place = 0): CueId | null {
  switch (e.type) {
    case 'go': return 'go';
    case 'startBoost': return e.p === me ? 'startBoost' : null;
    case 'stall': return e.p === me ? 'stall' : null;
    case 'lap': return e.p !== me || e.lap <= 1 ? null : e.lap === RACE.laps ? 'final' : e.best ? 'lapBest' : 'lap';
    case 'finish': return e.p !== me ? null : place === 1 ? 'win' : place <= 3 ? 'podium' : 'home';
    case 'pass': return e.p === me ? 'pass' : null;
    case 'tow': return e.p === me ? 'tow' : null;
    case 'bump': return 'bump';
    case 'rock': return 'rock';
    case 'rail': return 'rail';
    case 'strip': return e.p === me ? 'strip' : null;
    case 'mini': return e.p !== me ? null : e.stage >= 3 ? 'mini3' : e.stage === 2 ? 'mini2' : 'mini1';
    case 'crate': return e.p === me ? 'crate' : null;
    case 'item': return e.p === me ? 'ready' : null;
    case 'use': return e.p === me ? USE_CUE[e.item] : null;
    case 'hit': return e.p === me ? (e.item === 'web' ? 'webbed' : 'hit') : e.by === me ? 'gotThem' : 'bump';
    case 'blocked': case 'guard': return e.p === me ? 'blocked' : null;
    case 'lock': return e.p === me ? 'lock' : null;
    case 'blast': return 'blast';
    case 'warp': return e.p === me ? 'warp' : null;
    default: return null;
  }
}
const USE_CUE: Record<ItemId, CueId> = {
  cell: 'cell', mine: 'mine', shield: 'shield', seeker: 'seeker', web: 'web', smoke: 'smoke', tether: 'tether', skip: 'warp', bolt: 'bolt', overdrive: 'overdrive',
};
/** Cues heard from anywhere on the track, by distance; the rest are yours alone. */
const FAR_CUES: ReadonlySet<CueId> = new Set(['bump', 'rock', 'rail', 'blast']);
/** Within this many units a far cue is heard whole, fading to nothing at `HEAR_FAR`. */
const HEAR_NEAR = 12, HEAR_FAR = 60;
/** A knock waits this long after the last of its kind (a pack grinding at the start is a few knocks, not a clatter). */
const KNOCK_GAP = 0.12;
/** A knock softer than this (in the event's units) is felt, not heard; places traded back and forth chime once. */
const KNOCK_SOFT = 6, PASS_GAP = 0.8;
/** At most this many cues sound at once (a pile-up stays a sound, not a wall). */
const VOICES = 24;

const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

type Ctx = AudioContext;
const newCtx = (): Ctx | null => {
  const C = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  try { return C ? new C({ latencyHint: 'interactive' }) : null; } catch { return null; }
};

/** The engine's running parts: built once, then only their levels and pitches move. */
interface Engine {
  bus: GainNode;
  core: OscillatorNode[]; coreF: BiquadFilterNode; coreG: GainNode;
  whine: OscillatorNode; whineG: GainNode;
  roarF: BiquadFilterNode; roarG: GainNode;
  boostG: GainNode; scrubG: GainNode; dustG: GainNode; slipG: GainNode;
  charge: OscillatorNode; chargeG: GainNode; trem: OscillatorNode;
  rival: OscillatorNode; rivalF: BiquadFilterNode; rivalG: GainNode; rivalPan: StereoPannerNode | null;
}

export class RaceSound {
  private ctx: Ctx | null = null;
  private master!: GainNode;
  private fxBus!: GainNode;
  private musicBus!: GainNode;
  private musicTone!: BiquadFilterNode;
  private pump!: GainNode;
  private echo!: GainNode;
  private noiseBuf!: AudioBuffer;
  private eng: Engine | null = null;
  private fx: SoundLevel = 'on';
  private music: SoundLevel = 'on';
  private live = 0;
  private racing = false;
  private paused = false;
  /** The theme: where the next sixteenth falls (-1: not playing), which one it is, and the last lap's lift. */
  private next = -1;
  private step16 = 0;
  private lift = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** The lights lit last frame, the reel's next tick, the seeker pip's next one. */
  private lit = 0;
  private tickT = 0;
  private pipT = 0;
  private humR = ENGINE.hum;
  /** When each knock last sounded. */
  private lastKnock = new Map<CueId, number>();
  /** Your race is over: the theme stays stopped until the next one. */
  private heldBack = false;

  /** After a press or tap: make the sound (once) or wake it. Cheap to call on every press. */
  wake(): void {
    if (!this.ctx) this.build();
    const c = this.ctx;
    if (c && c.state !== 'running' && !document.hidden) void c.resume().catch(() => undefined);
  }

  /** Levels from the settings. */
  set(fx: SoundLevel, music: SoundLevel): void {
    this.fx = fx; this.music = music;
    this.levels();
  }

  /** On the race screen or not: the engine and the theme only run in a race. */
  enter(on: boolean): void {
    if (this.racing === on) return;
    this.racing = on;
    if (!on) { this.stopTheme(0.8); this.lit = 0; this.lift = false; }
    this.levels();
  }

  /** A new race from the lights: the theme waits for the go. */
  restart(): void {
    this.stopTheme(0.2);
    this.lit = 0; this.lift = false; this.tickT = 0; this.pipT = 0; this.heldBack = false;
  }

  pause(on: boolean): void {
    if (this.paused === on) return;
    this.paused = on;
    this.levels();
  }

  /** The page went out of sight: hold the sound; back: carry on. */
  hide(hidden: boolean): void {
    const c = this.ctx;
    if (!c) return;
    if (hidden) void c.suspend().catch(() => undefined);
    else void c.resume().catch(() => undefined);
  }

  ui(kind: 'tick' | 'go' | 'back'): void {
    this.cue(kind === 'go' ? 'uiGo' : kind === 'back' ? 'uiBack' : 'uiTick');
  }

  /** Each frame of a race: the engine follows your ship, the lights bleep, the reel ticks, a seeker on you pips. */
  frame(st: RaceState, me: number, dt: number): void {
    const c = this.ctx, e = this.eng, r = st.racers[me];
    if (!c || !e || !r || c.state !== 'running') return;
    const now = c.currentTime, k = 0.06;
    // the theme starts on the go; if the sound only woke after it (no press before the race), it starts now
    if (st.phase === 'race' && this.next < 0 && r.finish < 0 && !this.heldBack) this.startTheme();
    // the lights
    if (st.phase === 'count') {
      const lit = Math.min(3, Math.floor((RACE.count - st.t) / (RACE.count / 3.2)));
      if (lit > this.lit) this.cue('light');
      this.lit = lit;
    }
    // the engine: the hum climbs with speed, the roar with the throttle, a boost rushes, a drift scrubs and sings its stage
    const top = RACE_SHIPS[r.ship].top * st.speed;
    const v = Math.hypot(r.s.vx, r.s.vz), sp = clamp01(v / Math.max(1, top * 1.25));
    const gone = r.finish >= 0 && st.phase === 'done';
    const thr = r.spin > 0 || r.tow > 0 ? 0 : r.s.thrust;
    const boosting = r.boosting || r.push > 0 || r.over > 0;
    const f0 = this.humR * (1 + ENGINE.climb * sp) * (boosting ? 1.08 : 1);
    e.core.forEach((o, j) => o.frequency.setTargetAtTime(f0 * (j === 2 ? 0.5 : 1), now, k));
    e.coreF.frequency.setTargetAtTime(260 + 2200 * sp * (0.55 + 0.45 * thr) + (boosting ? 900 : 0), now, k);
    e.coreG.gain.setTargetAtTime(gone ? ENGINE.core * 0.4 : ENGINE.core * (0.55 + 0.45 * thr), now, k);
    e.whine.frequency.setTargetAtTime(f0 * 8, now, k);
    e.whineG.gain.setTargetAtTime(ENGINE.whine * (0.3 + sp), now, k);
    e.roarF.frequency.setTargetAtTime(240 + 900 * sp, now, k);
    e.roarG.gain.setTargetAtTime(ENGINE.roar * thr * (0.35 + 0.65 * sp), now, k);
    e.boostG.gain.setTargetAtTime(boosting ? ENGINE.boost : 0, now, boosting ? 0.03 : 0.2);
    const drifting = r.drift !== 0 && r.spin <= 0, s = drifting ? stage(r.charge) : 0;
    e.scrubG.gain.setTargetAtTime(drifting ? ENGINE.scrub * (0.5 + sp) : 0, now, 0.05);
    e.chargeG.gain.setTargetAtTime(s > 0 ? ENGINE.chargeGain : 0, now, 0.04);
    if (s > 0) { e.charge.frequency.setTargetAtTime(ENGINE.charge[s]!, now, 0.015); e.trem.frequency.setTargetAtTime(4 + 4 * s, now, 0.05); }
    e.dustG.gain.setTargetAtTime(r.dusty && !r.cutting ? ENGINE.dust * sp : 0, now, 0.08);
    e.slipG.gain.setTargetAtTime(r.slip ? ENGINE.slip * sp : 0, now, 0.15);
    this.rivalBy(st, me, now);
    // the reel and a seeker's pips
    if (r.roll > 0) { this.tickT -= dt; if (this.tickT <= 0) { this.cue('roll'); this.tickT = 0.08; } } else this.tickT = 0;
    let near = Infinity;
    for (const q of st.items.seekers) if (q.to === me) near = Math.min(near, Math.hypot(q.x - r.s.x, q.z - r.s.z));
    if (near < Infinity) { this.pipT -= dt; if (this.pipT <= 0) { this.cue('homing'); this.pipT = 0.1 + 0.4 * clamp01(near / 70); } } else this.pipT = 0;
  }

  /** A step's events: the cues they call for, far ones quieter by distance and panned to their side. */
  hear(events: readonly { type: string }[], st: RaceState, me: number): void {
    const mine = st.racers[me];
    if (!this.ctx || !mine) return;
    for (const raw of events) {
      const e = raw as RaceEvent;
      const cue = cueFor(e, me, e.type === 'finish' ? e.place : 0);
      if (!cue) continue;
      if (e.type === 'go') { this.startTheme(); this.cue(cue); continue; }
      if (e.type === 'lap' && cue === 'final') this.lift = true;
      if (e.type === 'finish') { this.stopTheme(1.6); this.heldBack = true; }
      const hard = 'hard' in e ? clamp01(e.hard / 24) * 0.7 + 0.3 : 1;
      const yours = 'p' in e && (e.p === me || (e.type === 'bump' && e.q === me));
      let k = hard, pan = 0;
      if (FAR_CUES.has(cue) && !yours && 'x' in e) {
        const dx = e.x - mine.s.x, dz = e.z - mine.s.z, d = Math.hypot(dx, dz);
        const far = 1 - clamp01((d - HEAR_NEAR) / (HEAR_FAR - HEAR_NEAR));
        if (far <= 0.02) continue;
        k = hard * far * far * 0.6; pan = this.side(mine.s.heading, dx, dz, d);
      }
      if ('hard' in e && e.hard < KNOCK_SOFT) continue;
      if ((FAR_CUES.has(cue) && cue !== 'blast') || cue === 'pass') {
        const now = this.ctx.currentTime;
        if (now - (this.lastKnock.get(cue) ?? -1) < (cue === 'pass' ? PASS_GAP : KNOCK_GAP)) continue;
        this.lastKnock.set(cue, now);
      }
      this.cue(cue, k, pan);
    }
  }

  // ── the parts ──

  private build(): void {
    const c = newCtx();
    if (!c) return;
    this.ctx = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(c.destination);
    this.master = c.createGain(); this.master.connect(comp);
    this.fxBus = c.createGain(); this.fxBus.connect(this.master);
    this.musicTone = c.createBiquadFilter(); this.musicTone.type = 'lowpass'; this.musicTone.frequency.value = 18000;
    this.musicBus = c.createGain(); this.musicBus.connect(this.musicTone); this.musicTone.connect(this.master);
    // the theme's pad and bass breathe with the kick; the arpeggio and lead go through an echo a dotted eighth long
    this.pump = c.createGain(); this.pump.connect(this.musicBus);
    const delay = c.createDelay(1); delay.delayTime.value = (60 / THEME.bpm) * 0.75;
    const fb = c.createGain(); fb.gain.value = 0.32;
    const damp = c.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 2400;
    this.echo = c.createGain(); this.echo.gain.value = 0.28;
    this.echo.connect(delay); delay.connect(damp); damp.connect(fb); fb.connect(delay); damp.connect(this.musicBus);
    // two seconds of noise, shared by every rush, scrape and hat
    const n = Math.floor(c.sampleRate * 2), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
    let seed = 0x2f6b;
    for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) >>> 0; ch[i] = (seed / 0xffffffff) * 2 - 1; }
    this.noiseBuf = buf;
    this.eng = this.buildEngine(c);
    this.levels();
    document.addEventListener('visibilitychange', () => this.hide(document.hidden));
  }

  private loopNoise(c: Ctx, at: number): AudioBufferSourceNode {
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf; s.loop = true;
    s.start(c.currentTime, at);
    return s;
  }

  private buildEngine(c: Ctx): Engine {
    const bus = c.createGain(); bus.gain.value = 0; bus.connect(this.fxBus);
    const gain = (to: AudioNode, v = 0): GainNode => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const osc = (type: OscillatorType, f: number, to: AudioNode, detune = 0): OscillatorNode => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(); return o; };
    const coreG = gain(bus), coreF = filter('lowpass', 400, 1.2); coreF.connect(coreG);
    const core = [osc('sawtooth', 60, coreF), osc('sawtooth', 60, coreF, 9), osc('square', 30, coreF)];
    const whineG = gain(bus), whine = osc('sine', 480, whineG);
    const roarG = gain(bus), roarF = filter('bandpass', 400, 1.1); roarF.connect(roarG); this.loopNoise(c, 0).connect(roarF);
    const boostG = gain(bus), boostF = filter('highpass', 1800); boostF.connect(boostG); this.loopNoise(c, 0.5).connect(boostF);
    const scrubG = gain(bus), scrubF = filter('bandpass', 3000, 2); scrubF.connect(scrubG); this.loopNoise(c, 0.9).connect(scrubF);
    const dustG = gain(bus), dustF = filter('lowpass', 260); dustF.connect(dustG); this.loopNoise(c, 1.3).connect(dustF);
    const slipG = gain(bus), slipF = filter('highpass', 4200); slipF.connect(slipG); this.loopNoise(c, 1.7).connect(slipF);
    // the charge's note trembles faster at each stage
    const chargeG = gain(bus), chargeAmp = gain(chargeG, 0.6), charge = osc('triangle', 440, chargeAmp);
    const tremDepth = c.createGain(); tremDepth.gain.value = 0.4; tremDepth.connect(chargeAmp.gain);
    const trem = osc('sine', 6, tremDepth);
    const rivalPan = typeof c.createStereoPanner === 'function' ? c.createStereoPanner() : null;
    const rivalG = gain(rivalPan ?? bus);
    rivalPan?.connect(bus);
    const rivalF = filter('lowpass', 900, 1); rivalF.connect(rivalG);
    const rival = osc('sawtooth', 70, rivalF);
    return { bus, core, coreF, coreG, whine, whineG, roarF, roarG, boostG, scrubG, dustG, slipG, charge, chargeG, trem, rival, rivalF, rivalG, rivalPan };
  }

  /** The buses' levels from the settings, the screen and the pause card. */
  private levels(): void {
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime;
    const fx = this.fx === 'off' ? 0 : LEVEL.fx[this.fx], mu = this.music === 'off' ? 0 : LEVEL.music[this.music];
    this.fxBus.gain.setTargetAtTime(fx, now, 0.05);
    this.musicBus.gain.setTargetAtTime(this.paused ? mu * 0.45 : mu, now, 0.15);
    this.musicTone.frequency.setTargetAtTime(this.paused ? 700 : 18000, now, 0.15);
    this.eng?.bus.gain.setTargetAtTime(this.racing && !this.paused ? 1 : 0, now, this.paused ? 0.05 : 0.2);
  }

  /** Which way a sound at (dx, dz) lies from a ship heading `h`: -1 left to 1 right. */
  private side(h: number, dx: number, dz: number, d: number): number {
    if (d < 1e-3) return 0;
    // the ship's right is (sin h, cos h) when its nose is (cos h, -sin h)
    return Math.max(-1, Math.min(1, (dx * Math.sin(h) + dz * Math.cos(h)) / d));
  }

  /** The nearest rival within reach hums past you, pitched by how fast it closes. */
  private rivalBy(st: RaceState, me: number, now: number): void {
    const e = this.eng!, r = st.racers[me]!;
    let best = -1, bd = ENGINE.near;
    st.racers.forEach((q, i) => {
      if (!q || i === me || q.tow > 0) return;
      const d = Math.hypot(q.s.x - r.s.x, q.s.z - r.s.z);
      if (d < bd) { bd = d; best = i; }
    });
    if (best < 0 || st.phase === 'count') { e.rivalG.gain.setTargetAtTime(0, now, 0.2); return; }
    const q = st.racers[best]!, dx = q.s.x - r.s.x, dz = q.s.z - r.s.z, d = Math.max(1, bd);
    const closing = -((dx * (q.s.vx - r.s.vx) + dz * (q.s.vz - r.s.vz)) / d);
    const bend = Math.max(0.75, Math.min(1.35, ENGINE.sound / Math.max(40, ENGINE.sound - closing)));
    const top = RACE_SHIPS[q.ship].top * st.speed, sp = clamp01(Math.hypot(q.s.vx, q.s.vz) / Math.max(1, top * 1.25));
    const f = this.hum(q.ship) * (1 + ENGINE.climb * sp) * bend;
    const near = 1 - bd / ENGINE.near;
    e.rival.frequency.setTargetAtTime(f, now, 0.05);
    e.rivalF.frequency.setTargetAtTime(500 + 1600 * near, now, 0.05);
    e.rivalG.gain.setTargetAtTime(ENGINE.rival * near * near, now, 0.08);
    e.rivalPan?.pan.setTargetAtTime(this.side(r.s.heading, dx, dz, d) * 0.8, now, 0.08);
  }

  /** A hull's hum at rest: a bigger hull hums lower. */
  private hum(id: DuelShipId): number {
    return Math.max(34, ENGINE.hum - ENGINE.perR * (duelShip(id).r - ENGINE.r0));
  }

  /** Your ship's hum (the race view calls this when the race is built). */
  ship(id: DuelShipId): void { this.humR = this.hum(id); }

  /** A cue: each part a tone or a burst of noise, `k` of its loudness, panned `pan`. */
  private cue(id: CueId, k = 1, pan = 0): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.fx === 'off' || this.live >= VOICES || k <= 0) return;
    const t0 = c.currentTime + 0.005;
    let out: AudioNode = this.fxBus, p: StereoPannerNode | null = null;
    if (pan !== 0 && typeof c.createStereoPanner === 'function') { p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.fxBus); out = p; }
    let end = 0;
    for (const part of CUES[id]) end = Math.max(end, this.part(c, part, t0, k, out));
    this.live++;
    setTimeout(() => { this.live--; p?.disconnect(); }, (end - c.currentTime) * 1000 + 100);
  }

  /** One part of a cue, played from `t0`: returns when it ends. */
  private part(c: Ctx, p: CuePart, t0: number, k: number, out: AudioNode): number {
    const at = t0 + (p.at ?? 0), end = at + p.d, a = Math.min(p.a ?? 0.006, p.d * 0.5);
    const g = c.createGain();
    // up to the peak, held a third of the way (a long note sings rather than plucks), then away
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(p.g * k, at + a);
    g.gain.setValueAtTime(p.g * k, Math.max(at + a, at + p.d * 0.33));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(out);
    let src: AudioScheduledSourceNode;
    if ('w' in p) {
      const o = c.createOscillator(); o.type = p.w;
      o.frequency.setValueAtTime(p.f, at);
      if (p.to) o.frequency.exponentialRampToValueAtTime(p.to, end);
      o.connect(g); src = o;
    } else {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = p.nf; f.Q.value = p.q ?? 0.7;
      f.frequency.setValueAtTime(p.f, at);
      if (p.to) f.frequency.exponentialRampToValueAtTime(p.to, end);
      s.connect(f); f.connect(g); src = s;
      s.start(at, Math.random() * 1.5); s.stop(end + 0.02);
      src.onended = () => g.disconnect();
      return end;
    }
    src.start(at); src.stop(end + 0.02);
    src.onended = () => g.disconnect();
    return end;
  }

  // ── the theme ──

  private startTheme(): void {
    const c = this.ctx;
    if (!c || this.next >= 0) return;
    this.step16 = 0;
    this.next = c.currentTime + 0.02;
    this.musicBus.gain.cancelScheduledValues(c.currentTime);
    this.levels();
    this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  private stopTheme(fade: number): void {
    const c = this.ctx;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (!c || this.next < 0) return;
    this.next = -1;
    // let what's scheduled ring out under a fade, then bring the bus back for the next race
    const now = c.currentTime, lvl = this.musicBus.gain.value;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setValueAtTime(lvl, now);
    this.musicBus.gain.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => { if (this.next < 0) this.levels(); }, fade * 1000 + 400);
  }

  /** Whatever of the theme falls in the next tenth of a second. */
  private schedule(): void {
    const c = this.ctx;
    if (!c || this.next < 0) return;
    const sixteenth = 60 / THEME.bpm / 4;
    // after a long stall (a hidden tab) start from now rather than catch up
    if (this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.02;
    while (this.next < c.currentTime + 0.12) {
      this.play16(this.step16, this.next, sixteenth);
      this.next += sixteenth;
      this.step16++;
    }
  }

  private play16(n: number, at: number, len: number): void {
    const c = this.ctx!, G = THEME.gain;
    const barsPerPart = 4 * THEME.repeat, bar = Math.floor(n / 16), s = n % 16;
    const part: ThemePart = THEME.parts[Math.floor(bar / barsPerPart) % THEME.parts.length]!;
    const chord = CHORDS[part.chords[bar % 4]!];
    const lead = part.lead || this.lift, hats = this.lift ? 16 : part.hats;
    // drums: four on the floor, a clap on two and four, hats on the offbeats (every sixteenth in busy parts)
    if (s % 4 === 0) {
      this.kick(c, at, G.kick);
      // the pad and bass duck under the kick and swell back
      this.pump.gain.setValueAtTime(0.45, at);
      this.pump.gain.setTargetAtTime(1, at + 0.02, 0.09);
    }
    if (s === 4 || s === 12) this.noiseHit(c, at, 0.16, 'bandpass', 1500, 0.8, G.clap);
    if (hats === 16 ? true : s % 4 === 2) this.noiseHit(c, at, this.lift && s === 14 ? 0.18 : 0.04, 'highpass', 7500, 0.7, G.hat * (s % 4 === 2 ? 1 : 0.55));
    // bass: eighths, the root and its octave
    if (s % 2 === 0) this.note(c, 'sawtooth', midi(chord.bass + (s % 4 === 2 ? 12 : 0)), at, len * 1.7, G.bass, this.pump, 900);
    // pad: the chord, a bar long
    if (s === 0) for (const p of chord.pad) { this.note(c, 'sawtooth', midi(p), at, len * 16, G.pad, this.pump, 1400, 0.25, -6); this.note(c, 'sawtooth', midi(p), at, len * 16, G.pad, this.pump, 1400, 0.25, 6); }
    // arpeggio: the pad's notes an octave up, sixteenths, through the echo
    if (part.arp) {
      const i = THEME.arp[s]!, p = i === 3 ? chord.pad[0] + 24 : chord.pad[i]! + 12;
      this.note(c, 'square', midi(p), at, len * 0.8, G.arp, this.echo, 2600);
      this.note(c, 'square', midi(p), at, len * 0.8, G.arp * 0.7, this.musicBus, 2600);
    }
    // lead: its bar's line, each note held to the next
    if (lead && chord.lead) {
      const m = chord.lead[s]!;
      if (m > 0) {
        let hold = 1;
        while (s + hold < 16 && chord.lead[s + hold]! < 0) hold++;
        this.note(c, 'triangle', midi(m), at, len * hold * 0.95, G.lead * 1.4, this.musicBus, 4000);
        this.note(c, 'square', midi(m), at, len * hold * 0.95, G.lead * 0.5, this.echo, 2400);
      }
    }
  }

  private kick(c: Ctx, at: number, g: number): void {
    const o = c.createOscillator(), v = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    v.gain.setValueAtTime(g, at); v.gain.exponentialRampToValueAtTime(0.001, at + 0.32);
    o.connect(v); v.connect(this.musicBus);
    o.start(at); o.stop(at + 0.34);
    o.onended = () => v.disconnect();
  }

  private noiseHit(c: Ctx, at: number, d: number, type: BiquadFilterType, f: number, q: number, g: number): void {
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), v = c.createGain();
    s.buffer = this.noiseBuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    v.gain.setValueAtTime(g, at); v.gain.exponentialRampToValueAtTime(0.001, at + d);
    s.connect(fl); fl.connect(v); v.connect(this.musicBus);
    s.start(at, (at * 7.3) % 1.5); s.stop(at + d + 0.02);
    s.onended = () => v.disconnect();
  }

  private note(c: Ctx, w: OscillatorType, f: number, at: number, d: number, g: number, out: AudioNode, cut: number, attack = 0.005, detune = 0): void {
    const o = c.createOscillator(), fl = c.createBiquadFilter(), v = c.createGain();
    o.type = w; o.frequency.value = f; o.detune.value = detune;
    fl.type = 'lowpass'; fl.frequency.value = cut;
    const a = Math.min(attack, d * 0.4);
    v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(g, at + a);
    v.gain.setValueAtTime(g, Math.max(at + a, at + d - 0.06)); v.gain.exponentialRampToValueAtTime(0.0008, at + d + 0.08);
    o.connect(fl); fl.connect(v); v.connect(out);
    o.start(at); o.stop(at + d + 0.1);
    o.onended = () => v.disconnect();
  }
}

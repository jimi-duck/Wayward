// ── Wayward Race's sound, as data (docs/RACE.md "Sound") ──
// Race is the only part of Wayward with sound, and all of it is made in the browser (race/sound.ts): no files, nothing to
// license. A cue is a handful of parts played together, each a tone or a burst of filtered noise that slides from `f` to
// `to` over `d` seconds, starting `at` seconds in. The theme is one loop in A minor: bass, pad, arpeggio, drums, and a
// lead that comes in for the last lap.

export type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth';
export type NoiseFilter = 'lowpass' | 'highpass' | 'bandpass';

/** One part of a cue: a tone (`w` its wave) or noise through a filter (`nf`, its `q`). Gain `g` at the peak, reached in `a`. */
export type CuePart =
  | { w: Wave; f: number; to?: number; at?: number; d: number; g: number; a?: number }
  | { nf: NoiseFilter; f: number; to?: number; q?: number; at?: number; d: number; g: number; a?: number };

export type CueId =
  | 'light' | 'go' | 'startBoost' | 'stall' | 'lap' | 'lapBest' | 'final' | 'win' | 'podium' | 'home' | 'pass' | 'tow'
  | 'bump' | 'rock' | 'rail' | 'strip' | 'mini1' | 'mini2' | 'mini3' | 'crate' | 'roll' | 'ready'
  | 'cell' | 'mine' | 'shield' | 'seeker' | 'web' | 'smoke' | 'tether' | 'bolt' | 'overdrive' | 'warp'
  | 'hit' | 'webbed' | 'gotThem' | 'blocked' | 'lock' | 'homing' | 'blast' | 'uiTick' | 'uiGo' | 'uiBack';

// notes in A minor, as heard: A4 440, C5 523, D5 587, E5 659, G5 784, A5 880, B5 988, C6 1047, E6 1319, G6 1568, A6 1760
export const CUES: Record<CueId, readonly CuePart[]> = {
  // the lights and the go: a plain bleep each, then a bright two-note go with a rush
  light: [{ w: 'triangle', f: 440, d: 0.2, g: 0.2 }, { w: 'sine', f: 880, d: 0.12, g: 0.05 }],
  go: [{ w: 'triangle', f: 880, d: 0.5, g: 0.2 }, { w: 'triangle', f: 1319, d: 0.5, g: 0.08 }, { nf: 'bandpass', f: 500, to: 3000, q: 0.8, d: 0.5, g: 0.12 }],
  startBoost: [{ nf: 'bandpass', f: 600, to: 3200, q: 0.9, d: 0.55, g: 0.22 }, { w: 'sawtooth', f: 220, to: 660, d: 0.4, g: 0.05 }, { w: 'triangle', f: 1319, at: 0.06, d: 0.3, g: 0.1 }],
  stall: [{ w: 'square', f: 70, to: 42, d: 0.5, g: 0.09 }, { nf: 'lowpass', f: 400, to: 120, d: 0.45, g: 0.14 }],
  // laps: a rising pair; a best lap adds a third note; the last lap climbs to the octave
  lap: [{ w: 'triangle', f: 659, d: 0.22, g: 0.15 }, { w: 'triangle', f: 880, at: 0.12, d: 0.36, g: 0.15 }],
  lapBest: [{ w: 'triangle', f: 659, d: 0.22, g: 0.15 }, { w: 'triangle', f: 880, at: 0.12, d: 0.3, g: 0.15 }, { w: 'triangle', f: 1319, at: 0.24, d: 0.45, g: 0.12 }],
  final: [{ w: 'triangle', f: 659, d: 0.18, g: 0.14 }, { w: 'triangle', f: 880, at: 0.12, d: 0.18, g: 0.14 }, { w: 'triangle', f: 1047, at: 0.24, d: 0.18, g: 0.14 }, { w: 'triangle', f: 1319, at: 0.36, d: 0.7, g: 0.14 }],
  // home: a fanfare for a win, a shorter one for the podium, a soft fall for the rest
  win: [
    { w: 'triangle', f: 523, d: 0.2, g: 0.15 }, { w: 'triangle', f: 659, at: 0.13, d: 0.2, g: 0.15 }, { w: 'triangle', f: 784, at: 0.26, d: 0.2, g: 0.15 },
    { w: 'triangle', f: 1047, at: 0.39, d: 1.1, g: 0.16 }, { w: 'sawtooth', f: 262, at: 0.39, d: 1.1, g: 0.04 }, { w: 'sawtooth', f: 392, at: 0.39, d: 1.1, g: 0.035 },
    { nf: 'highpass', f: 6000, at: 0.39, d: 0.9, g: 0.05 },
  ],
  podium: [{ w: 'triangle', f: 440, d: 0.2, g: 0.15 }, { w: 'triangle', f: 523, at: 0.13, d: 0.2, g: 0.15 }, { w: 'triangle', f: 659, at: 0.26, d: 0.8, g: 0.15 }, { w: 'triangle', f: 880, at: 0.4, d: 0.7, g: 0.1 }],
  home: [{ w: 'triangle', f: 523, d: 0.3, g: 0.13 }, { w: 'triangle', f: 440, at: 0.2, d: 0.7, g: 0.13 }],
  pass: [{ w: 'triangle', f: 784, to: 1047, d: 0.12, g: 0.1 }, { w: 'triangle', f: 1319, at: 0.06, d: 0.14, g: 0.06 }],
  tow: [{ w: 'sine', f: 330, to: 165, d: 0.8, g: 0.12 }, { nf: 'lowpass', f: 500, d: 0.9, g: 0.07, a: 0.2 }],
  // knocks: `g` is for a hard one; the engine scales them by how hard and how far
  bump: [{ w: 'sine', f: 120, to: 45, d: 0.25, g: 0.34 }, { nf: 'lowpass', f: 900, d: 0.12, g: 0.2 }],
  rock: [{ w: 'sine', f: 85, to: 34, d: 0.42, g: 0.45 }, { nf: 'lowpass', f: 1300, to: 300, d: 0.28, g: 0.3 }, { nf: 'bandpass', f: 320, q: 1.4, d: 0.32, g: 0.16 }],
  rail: [{ nf: 'bandpass', f: 2400, to: 1800, q: 3, d: 0.24, g: 0.22 }, { w: 'triangle', f: 1480, to: 1320, d: 0.32, g: 0.045 }, { nf: 'lowpass', f: 700, d: 0.1, g: 0.12 }],
  // boosts: a rush that rises, bigger at each drift stage
  strip: [{ nf: 'bandpass', f: 500, to: 4000, q: 1, d: 0.45, g: 0.2 }, { w: 'sawtooth', f: 180, to: 540, d: 0.35, g: 0.045 }],
  mini1: [{ nf: 'bandpass', f: 400, to: 2400, q: 1, d: 0.35, g: 0.15 }, { w: 'triangle', f: 440, to: 880, d: 0.2, g: 0.05 }],
  mini2: [{ nf: 'bandpass', f: 400, to: 3200, q: 1, d: 0.45, g: 0.19 }, { w: 'triangle', f: 523, to: 1047, d: 0.25, g: 0.06 }],
  mini3: [{ nf: 'bandpass', f: 300, to: 4500, q: 1, d: 0.6, g: 0.24 }, { w: 'triangle', f: 659, to: 1319, d: 0.3, g: 0.07 }, { w: 'triangle', f: 1760, at: 0.08, d: 0.3, g: 0.05 }],
  // items: the crate, the reel ticking, the item landing, then each item's own sound as it's used
  crate: [{ w: 'triangle', f: 1047, d: 0.08, g: 0.1 }, { w: 'triangle', f: 1319, at: 0.05, d: 0.08, g: 0.1 }, { w: 'triangle', f: 1568, at: 0.1, d: 0.2, g: 0.1 }, { nf: 'highpass', f: 6000, d: 0.2, g: 0.04 }],
  roll: [{ w: 'triangle', f: 1200, d: 0.035, g: 0.035 }],
  ready: [{ w: 'triangle', f: 880, d: 0.12, g: 0.13 }, { w: 'triangle', f: 1319, at: 0.07, d: 0.26, g: 0.12 }],
  cell: [{ nf: 'bandpass', f: 500, to: 3600, q: 1, d: 0.5, g: 0.2 }, { w: 'sawtooth', f: 200, to: 600, d: 0.4, g: 0.045 }],
  mine: [{ w: 'square', f: 180, to: 60, d: 0.2, g: 0.1 }, { nf: 'lowpass', f: 700, d: 0.15, g: 0.14 }, { w: 'triangle', f: 880, at: 0.18, d: 0.07, g: 0.05 }],
  shield: [{ w: 'sine', f: 330, to: 990, d: 0.5, g: 0.12 }, { w: 'triangle', f: 660, to: 1320, d: 0.5, g: 0.045 }],
  seeker: [{ nf: 'bandpass', f: 800, to: 2200, q: 1.2, d: 0.5, g: 0.15 }, { w: 'square', f: 660, at: 0.1, d: 0.05, g: 0.045 }, { w: 'square', f: 990, at: 0.2, d: 0.05, g: 0.045 }],
  web: [{ nf: 'bandpass', f: 3000, to: 500, q: 2, d: 0.3, g: 0.16 }, { w: 'triangle', f: 1200, to: 300, d: 0.2, g: 0.06 }],
  smoke: [{ nf: 'lowpass', f: 1500, to: 400, d: 0.9, g: 0.15, a: 0.05 }],
  tether: [{ w: 'sawtooth', f: 220, to: 880, d: 0.25, g: 0.06 }, { w: 'triangle', f: 1760, d: 0.15, g: 0.04 }],
  bolt: [{ w: 'square', f: 1400, to: 200, d: 0.3, g: 0.08 }, { nf: 'highpass', f: 3000, d: 0.15, g: 0.1 }],
  overdrive: [
    { w: 'sawtooth', f: 220, to: 440, d: 0.8, g: 0.045 }, { w: 'sawtooth', f: 330, to: 660, d: 0.8, g: 0.04 }, { w: 'sawtooth', f: 440, to: 880, d: 0.8, g: 0.035 },
    { nf: 'bandpass', f: 1000, to: 5000, q: 1, d: 0.8, g: 0.12 },
  ],
  warp: [{ nf: 'bandpass', f: 300, to: 5000, q: 1.5, d: 0.9, g: 0.18 }, { w: 'sine', f: 220, to: 1760, d: 0.8, g: 0.06 }, { w: 'triangle', f: 1760, at: 0.6, d: 0.6, g: 0.04 }],
  // caught, and catching: a thump and a falling spin; a bright pair when yours lands
  hit: [{ nf: 'lowpass', f: 2000, to: 200, d: 0.6, g: 0.32 }, { w: 'sine', f: 160, to: 40, d: 0.5, g: 0.38 }, { w: 'triangle', f: 600, to: 150, d: 0.8, g: 0.07 }],
  webbed: [{ nf: 'bandpass', f: 2000, to: 400, q: 1.5, d: 0.5, g: 0.2 }, { w: 'square', f: 90, d: 0.6, g: 0.05 }],
  gotThem: [{ w: 'triangle', f: 988, d: 0.1, g: 0.12 }, { w: 'triangle', f: 1319, at: 0.08, d: 0.26, g: 0.12 }],
  blocked: [{ w: 'triangle', f: 1760, to: 1500, d: 0.4, g: 0.09 }, { w: 'sine', f: 880, d: 0.3, g: 0.1 }, { nf: 'highpass', f: 5000, d: 0.1, g: 0.08 }],
  // a seeker coming: three quick pips on the lock, then a pip that quickens as it closes
  lock: [{ w: 'square', f: 1320, d: 0.07, g: 0.055 }, { w: 'square', f: 1320, at: 0.12, d: 0.07, g: 0.055 }, { w: 'square', f: 1320, at: 0.24, d: 0.07, g: 0.055 }],
  homing: [{ w: 'square', f: 1568, d: 0.05, g: 0.04 }],
  blast: [{ w: 'sine', f: 70, to: 30, d: 0.9, g: 0.5 }, { nf: 'lowpass', f: 1500, to: 150, d: 1.1, g: 0.4 }],
  // the menus: a soft tick, a brighter pair to go, a fall to go back
  uiTick: [{ w: 'triangle', f: 1320, d: 0.04, g: 0.045 }],
  uiGo: [{ w: 'triangle', f: 880, d: 0.1, g: 0.06 }, { w: 'triangle', f: 1320, at: 0.05, d: 0.12, g: 0.055 }],
  uiBack: [{ w: 'triangle', f: 880, to: 660, d: 0.08, g: 0.045 }],
};

/** The engine: a hum that climbs with speed, a whine, a roar on the throttle, and a rush on a boost. A bigger hull hums
 *  lower (`hum` at rest for a hull of radius `r0`, down `perR` Hz a unit bigger). A drift's charge sings a note a stage. */
export const ENGINE = {
  hum: 52, perR: 14, r0: 2, climb: 1.6,
  core: 0.11, whine: 0.018, roar: 0.05, boost: 0.08, scrub: 0.035, dust: 0.08, slip: 0.03,
  charge: [0, 440, 659, 880] as readonly number[],
  chargeGain: 0.035,
  /** The nearest rival within `near` units is heard going by: its own hum, bent by how fast it closes (`sound` u/s). */
  near: 30, rival: 0.1, sound: 140,
};

/** Levels: what the settings' On and Quiet mean for sound and music. */
export const LEVEL = { fx: { on: 0.85, quiet: 0.4 }, music: { on: 0.32, quiet: 0.14 } } as const;

// ── the theme ──
// MIDI notes. A chord is its pad voicing (three notes) and its bass root. A section is four chords, a bar each.
export interface Chord { pad: readonly [number, number, number]; bass: number; lead?: readonly number[] }
const R = -1;
export const CHORDS: Record<'Am' | 'F' | 'C' | 'G' | 'Dm' | 'E', Chord> = {
  Am: { pad: [57, 60, 64], bass: 45, lead: [76, R, R, 72, R, R, 74, R, 76, R, 79, R, 76, R, R, R] },
  F: { pad: [57, 60, 65], bass: 41, lead: [77, R, R, 76, R, R, 72, R, 69, R, R, R, 72, R, R, R] },
  C: { pad: [55, 60, 64], bass: 48, lead: [79, R, R, 76, R, R, 72, R, 74, R, 76, R, 79, R, R, R] },
  G: { pad: [55, 59, 62], bass: 43, lead: [81, R, R, 79, R, R, 74, R, 71, R, R, R, R, R, R, R] },
  Dm: { pad: [57, 62, 65], bass: 38 },
  E: { pad: [56, 59, 64], bass: 40 },
};
export type ChordId = keyof typeof CHORDS;

/** The loop, eight bars a part: what plays in each (the last lap adds the lead and busier hats to every part). */
export interface ThemePart { chords: readonly ChordId[]; arp: boolean; lead: boolean; hats: 8 | 16 }
export const THEME = {
  bpm: 126,
  parts: [
    { chords: ['Am', 'F', 'C', 'G'], arp: false, lead: false, hats: 8 },
    { chords: ['Am', 'F', 'C', 'G'], arp: true, lead: false, hats: 8 },
    { chords: ['Dm', 'Am', 'F', 'E'], arp: true, lead: false, hats: 16 },
    { chords: ['Am', 'F', 'C', 'G'], arp: true, lead: true, hats: 16 },
  ] as readonly ThemePart[],
  /** Each part's four chords play twice. */
  repeat: 2,
  /** The arpeggio walks the pad's notes an octave up, the fourth step being the root an octave higher still. */
  arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3] as readonly number[],
  gain: { kick: 0.9, clap: 0.35, hat: 0.14, bass: 0.22, pad: 0.05, arp: 0.055, lead: 0.05 },
};

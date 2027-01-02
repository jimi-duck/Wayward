// ── Race: its own save ─────────────────────────────────────────────────────
// Separate from the story and Arcade (meta/save.ts), in one localStorage key, versioned the same way: a save from an older
// build is brought up to this one by `migrateRaceSave`, one version at a time, and a save it can't read starts fresh.
// Before the save there were loose keys (wayward.race.ship, .track, .best, .assist, .hold, .class): the first load reads
// them in. The quality governor keeps its own verdict (race/quality.ts RACE_TIER_KEY): that is the device's, not yours.
// docs/RACE.md "Front door".

import { cleanKeys, freshKeys, type KeyMap } from './keys';

export const RACE_SAVE_KEY = 'wayward.race';
/** 1: settings, keys, records (the front door). 2: cup trophies (Grand Prix). 3: time trials and their ghosts. 4: what
 *  is opened (sim/race/unlocks.ts) and each ship's paint. 5: the Dock Cup's tracks reshaped (RESHAPED). 6: Sentinel Run
 *  reshaped for the Frontier Cup. */
export const RACE_SAVE_VERSION = 6;

/** The tracks whose layout changed at each version: their best laps, races and time trial ghosts from before can't be
 *  compared (or replayed), so a save from before that version loses them. What they opened stays opened. */
export const RESHAPED: Readonly<Record<number, readonly string[]>> = { 5: ['kellern', 'belt', 'gates'], 6: ['sentinel'] };

export type QualityChoice = 'auto' | 'high' | 'medium' | 'phone' | 'low';
export const QUALITY_CHOICES: readonly QualityChoice[] = ['auto', 'high', 'medium', 'phone', 'low'];
export type CamChoice = 'near' | 'normal' | 'far';
export const CAM_CHOICES: readonly CamChoice[] = ['near', 'normal', 'far'];
/** How far the race camera stands, as a share of its own distance. */
export const CAM_REACH: Record<CamChoice, number> = { near: 0.86, normal: 1, far: 1.18 };
export type MotionChoice = 'system' | 'on' | 'off';
export const MOTION_CHOICES: readonly MotionChoice[] = ['system', 'on', 'off'];
export type HudChoice = 'normal' | 'large';
export const HUD_CHOICES: readonly HudChoice[] = ['normal', 'large'];
/** Sound and music (race/sound.ts): on, quiet or off. */
export type SoundChoice = 'on' | 'quiet' | 'off';
export const SOUND_CHOICES: readonly SoundChoice[] = ['on', 'quiet', 'off'];

export interface RaceSettings {
  /** Auto lets Race's governor pick (race/quality.ts); the rest pin a tier. */
  quality: QualityChoice;
  /** Steering help: null until the pilot sets it (then it is on at Cadet). */
  help: boolean | null;
  /** The throttle held rather than always open. */
  hold: boolean;
  cam: CamChoice;
  /** Reduced motion: as the device asks, or on, or off. */
  motion: MotionChoice;
  hud: HudChoice;
  /** The sound (engines, items, the lights) and the theme. */
  sound: SoundChoice;
  music: SoundChoice;
}

/** Best times on a track at a class, in seconds. */
export interface RaceRecord { lap?: number; race?: number }
/** The best trophy won in a cup at a class, and whether you beat your cup rival in a cup that won one. */
export type Trophy = 'gold' | 'silver' | 'bronze';
export interface CupResult { trophy: Trophy; star: boolean }
const TROPHY_RANK: Record<Trophy, number> = { gold: 3, silver: 2, bronze: 1 };
/** Your best time trial on a track: the time, the laps, the ship and the ghost (sim/race/ghost.ts `encodeGhost`). */
export interface TrialResult { time: number; laps: number[]; ship: string; ghost: string }

export interface RaceSave {
  v: number;
  ship: string;
  track: string;
  cls: string;
  settings: RaceSettings;
  keys: KeyMap;
  /** By `recordKey(track, class)`. */
  records: Record<string, RaceRecord>;
  /** By `recordKey(cup, class)`. */
  cups: Record<string, CupResult>;
  /** By track. */
  trials: Record<string, TrialResult>;
  /** What is opened, for good (sim/race/unlocks.ts `UnlockId`s). */
  opened: string[];
  /** Each ship's paint by ship (a PaintId; none: its own colours). */
  paints: Record<string, string>;
}

export const recordKey = (track: string, cls: string): string => `${track}.${cls}`;

export function freshSettings(): RaceSettings {
  return { quality: 'auto', help: null, hold: false, cam: 'normal', motion: 'system', hud: 'normal', sound: 'on', music: 'on' };
}

export function freshRaceSave(): RaceSave {
  return { v: RACE_SAVE_VERSION, ship: '', track: '', cls: 'pilot', settings: freshSettings(), keys: freshKeys(), records: {}, cups: {}, trials: {}, opened: [], paints: {} };
}

const pick = <T extends string>(v: unknown, from: readonly T[], or: T): T => (typeof v === 'string' && (from as readonly string[]).includes(v) ? v as T : or);
const time = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);

function cleanSettings(raw: unknown): RaceSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, d = freshSettings();
  return {
    quality: pick(s.quality, QUALITY_CHOICES, d.quality),
    help: typeof s.help === 'boolean' ? s.help : null,
    hold: s.hold === true,
    cam: pick(s.cam, CAM_CHOICES, d.cam),
    motion: pick(s.motion, MOTION_CHOICES, d.motion),
    hud: pick(s.hud, HUD_CHOICES, d.hud),
    sound: pick(s.sound, SOUND_CHOICES, d.sound),
    music: pick(s.music, SOUND_CHOICES, d.music),
  };
}

function cleanRecords(raw: unknown): Record<string, RaceRecord> {
  const out: Record<string, RaceRecord> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const lap = time((v as RaceRecord).lap), race = time((v as RaceRecord).race);
    if (lap || race) out[k] = { ...(lap ? { lap } : {}), ...(race ? { race } : {}) };
  }
  return out;
}

function cleanCups(raw: unknown): Record<string, CupResult> {
  const out: Record<string, CupResult> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const trophy = (v as CupResult | null)?.trophy;
    if (trophy && trophy in TROPHY_RANK) out[k] = { trophy, star: (v as CupResult).star === true };
  }
  return out;
}

function cleanTrials(raw: unknown): Record<string, TrialResult> {
  const out: Record<string, TrialResult> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const r = (v && typeof v === 'object' ? v : {}) as Partial<TrialResult>, t = time(r.time);
    if (!t || typeof r.ship !== 'string' || typeof r.ghost !== 'string' || !Array.isArray(r.laps)) continue;
    out[k] = { time: t, laps: r.laps.filter((x) => time(x) !== undefined), ship: r.ship, ghost: r.ghost };
  }
  return out;
}

const strings = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === 'string'))] : []);
function cleanPaints(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'string' && v) out[k] = v;
  return out;
}

/** Any kept save, of any version this build knows, brought up to this one and tidied. Version 1 had no cups, 2 no trials,
 *  3 nothing opened (the race opens what its trophies and medals already earn the first time it loads). */
export function migrateRaceSave(raw: unknown): RaceSave {
  if (!raw || typeof raw !== 'object') return freshRaceSave();
  const s = raw as Record<string, unknown>;
  const v = typeof s.v === 'number' ? s.v : 0;
  if (v < 1) return freshRaceSave();
  // version 1 (and a save from a newer build: keep what this build understands)
  const out: RaceSave = {
    v: RACE_SAVE_VERSION,
    ship: typeof s.ship === 'string' ? s.ship : '',
    track: typeof s.track === 'string' ? s.track : '',
    cls: typeof s.cls === 'string' ? s.cls : 'pilot',
    settings: cleanSettings(s.settings),
    keys: cleanKeys(s.keys),
    records: cleanRecords(s.records),
    cups: v >= 2 ? cleanCups(s.cups) : {},
    trials: v >= 3 ? cleanTrials(s.trials) : {},
    opened: v >= 4 ? strings(s.opened) : [],
    paints: v >= 4 ? cleanPaints(s.paints) : {},
  };
  for (const [at, tracks] of Object.entries(RESHAPED)) {
    if (v >= Number(at)) continue;
    for (const id of tracks) {
      for (const k of Object.keys(out.records)) if (k.startsWith(`${id}.`)) delete out.records[k];
      delete out.trials[id];
    }
  }
  return out;
}

/** The loose keys from before the save, read into a fresh one (best laps: a Pilot lap kept the track's bare id). */
export function fromLegacy(get: (k: string) => string | null): RaceSave {
  const s = freshRaceSave();
  s.ship = get('wayward.race.ship') ?? '';
  s.track = get('wayward.race.track') ?? '';
  s.cls = get('wayward.race.class') ?? 'pilot';
  const help = get('wayward.race.assist');
  s.settings.help = help === null ? null : help === '1';
  s.settings.hold = get('wayward.race.hold') === '1';
  try {
    const best = JSON.parse(get('wayward.race.best') ?? '{}') as Record<string, unknown>;
    const gone = new Set(Object.values(RESHAPED).flat());
    for (const [k, lap] of Object.entries(best)) {
      if (gone.has(k.split('.')[0]!)) continue;
      const t = time(lap);
      if (t) s.records[k.includes('.') ? k : recordKey(k, 'pilot')] = { lap: t };
    }
  } catch { /* a broken best-lap list starts empty */ }
  return s;
}

export function loadRaceSave(store: Pick<Storage, 'getItem'>): RaceSave {
  const raw = store.getItem(RACE_SAVE_KEY);
  if (raw === null) return fromLegacy((k) => store.getItem(k));
  try { return migrateRaceSave(JSON.parse(raw)); } catch { return freshRaceSave(); }
}

export function storeRaceSave(store: Pick<Storage, 'setItem'>, s: RaceSave): void {
  try { store.setItem(RACE_SAVE_KEY, JSON.stringify(s)); } catch { /* a full or private store: the race goes on */ }
}

/** A race just flown: keeps a better lap or race time. Says which were new. */
export function noteRecord(s: RaceSave, track: string, cls: string, lap: number | null, race: number | null): { lap: boolean; race: boolean; was: RaceRecord } {
  const key = recordKey(track, cls), was = { ...(s.records[key] ?? {}) }, now = { ...was };
  const newLap = !!lap && lap > 0 && (!was.lap || lap < was.lap);
  const newRace = !!race && race > 0 && (!was.race || race < was.race);
  if (newLap) now.lap = lap!;
  if (newRace) now.race = race!;
  if (newLap || newRace) s.records[key] = now;
  return { lap: newLap, race: newRace, was };
}

/** A cup finished: keeps a better trophy, and a star once earned. Says whether anything changed. */
export function noteCup(s: RaceSave, cup: string, cls: string, trophy: Trophy | null, star: boolean): boolean {
  if (!trophy) return false;
  const key = recordKey(cup, cls), was = s.cups[key];
  const better = !was || TROPHY_RANK[trophy] > TROPHY_RANK[was.trophy];
  const starNow = star || !!was?.star;
  if (!better && starNow === !!was?.star) return false;
  s.cups[key] = { trophy: better ? trophy : was!.trophy, star: starNow };
  return true;
}

/** A time trial run home: kept (with its ghost) if it is the best on the track. True if it was. */
export function noteTrial(s: RaceSave, track: string, run: TrialResult): boolean {
  const was = s.trials[track];
  if (run.time <= 0 || (was && was.time <= run.time)) return false;
  s.trials[track] = { time: run.time, laps: run.laps.slice(), ship: run.ship, ghost: run.ghost };
  return true;
}

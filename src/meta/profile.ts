import { UNLOCKS, type Lifetime, type UnlockDef } from '../content/unlocks';
import type { RunStats } from '../sim/run';
import type { JourneyRecord } from '../sim/endings';
import { CUT_ENDINGS, type EndingId } from '../content/endings';
import { DEFAULT_SURVIVAL, survivalOf, type SurvivalId } from '../content/survival';

// ── the pilot's record, between runs ──────────────────────────────────────
// Bests, lifetime totals, the last few runs, what long-term progression
// has opened and the Archive, kept in localStorage. The simulation never sees this file: the
// app reads the unlocked ids out of it and hands them to the world.
// Storage can be missing or refuse (private windows, blocked site data), so
// every read and write is guarded and the game plays the same without it.

// The storage key keeps the game's old name, so saved profiles carry over.
const KEY = 'asteroid-blaster.profile.v1';
const HISTORY = 20;
/** Journeys the Archive keeps in full. */
const JOURNEYS = 30;

export interface Best {
  score: number;
  time: number;
  chain: number;
  krail: number;
  capitals: number;
  kills: number;
  refit: number;
}

interface RunRecord {
  at: number;
  score: number;
  time: number;
  refit: number;
  identity: string;
  cause: string;
}

/**
 * The Archive: what is carried between journeys. Every journey's record,
 * the endings reached, the files recovered and the people met. Options, not
 * power: nothing here makes the ship stronger.
 */
export interface Archive {
  journeys: Array<JourneyRecord & { at: number }>;
  endings: EndingId[];
  files: string[];
  people: string[];
  /** The pieces of the Severance's history found on any journey (content/story.ts), by flag. */
  records: string[];
  /** What was seen of the unknown (content/situations.ts OBSERVATIONS), by flag. */
  sightings: string[];
}

export interface Profile {
  version: 1;
  /** The Arcade's bests on Prospector (the one difficulty it had before 14 November 2026, so older bests are these), and that run's score curve. */
  best: Best;
  bestCurve: Array<{ t: number; score: number }>;
  /** The Arcade's bests on the other two difficulties, kept apart: a score is only compared with its own difficulty. */
  bestBy: Partial<Record<SurvivalId, { best: Best; curve: Array<{ t: number; score: number }> }>>;
  /** The Arcade's difficulty, last chosen (the Story's is `survival`). */
  arcadeSurvival: SurvivalId;
  life: Lifetime;
  history: RunRecord[];
  /** Unlock ids earned. */
  earned: string[];
  /** The survival mode for the next new run or journey (content/survival.ts), and the engine colour. A journey in progress keeps its own. */
  survival: SurvivalId;
  cosmetic: string;
  /** The camera distance last chosen (an index into the zoom steps). */
  zoom: number;
  /** The way in last chosen: the Breakout or the arcade. */
  mode: 'breakout' | 'arcade';
  /** The arcade's briefing has been read through once (it opens in full the first time). */
  briefed: boolean;
  /** The first minutes' training has been played through or skipped. */
  trained: boolean;
  /** The Story's Heat note has been read (it shows once, the first time the Story is flown free of training). */
  heatTold: boolean;
  archive: Archive;
}

const noBest = (): Best => ({ score: 0, time: 0, chain: 0, krail: 0, capitals: 0, kills: 0, refit: 0 });

const fresh = (): Profile => ({
  version: 1,
  best: noBest(),
  bestCurve: [],
  bestBy: {},
  arcadeSurvival: DEFAULT_SURVIVAL,
  life: { runs: 0, kills: 0, capitals: 0, krail: 0, capitalsBy: {}, bestTime: 0, bestScore: 0 },
  history: [],
  earned: [],
  survival: DEFAULT_SURVIVAL,
  cosmetic: 'engine-stock',
  zoom: 1,
  mode: 'breakout',
  briefed: false,
  trained: false,
  heatTold: false,
  archive: { journeys: [], endings: [], files: [], people: [], records: [], sightings: [] },
});

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const p = migrate(JSON.parse(raw) as Record<string, any>) as Partial<Profile>;
    // a profile moved to the close cinematic step for a day (2026-11-18) goes back to the usual middle zoom; the view is a Setting now
    const q = p as Partial<Profile> & { cine?: boolean };
    if (q.cine) { q.zoom = 1; delete q.cine; }
    // Seal and Sell were cut (docs/CANON.md, 18 December 2026): the archive forgets them, and a journey that took one reads as through
    if (p.archive) {
      p.archive.endings = (p.archive.endings ?? []).filter((e) => !CUT_ENDINGS.includes(e));
      for (const r of p.archive.journeys ?? []) if (r.ending && CUT_ENDINGS.includes(r.ending)) r.ending = null;
    }
    const f = fresh();
    return { ...f, ...p, best: { ...f.best, ...p.best }, life: { ...f.life, ...p.life }, archive: { ...f.archive, ...p.archive } } as Profile;
  } catch {
    return fresh();
  }
}

/** Faction ids before the WAYWARD rename, and what they became. */
const OLD_FACTIONS: Record<string, string> = { klingon: 'gutter', cardassian: 'custody', romulan: 'office', borg: 'voice', tholian: 'thren' };

/**
 * Profiles saved before the WAYWARD rename carry the old names: dilithium
 * for Krail, and the old faction ids in the capital-ship tally. Move them across,
 * so bests and unlocks survive. A profile already renamed passes through.
 */
export function migrate(p: Record<string, any>): Record<string, any> {
  delete p.autoFit; // Auto-refit is gone; a saved value is dropped
  // the challenge toggles became one difficulty, and the difficulty became the survival mode: Easy is Drifter, Hard (and the old Hostile skies) is Raider
  if ('modifiers' in p) {
    const m: unknown[] = Array.isArray(p.modifiers) ? p.modifiers : [];
    if (!('survival' in p)) p.survival = m.includes('hard') || m.includes('hostile') ? 'raider' : m.includes('easy') ? 'drifter' : DEFAULT_SURVIVAL;
    delete p.modifiers;
  }
  if (p.survival !== undefined) p.survival = survivalOf(p.survival).id;
  if (p.arcadeSurvival !== undefined) p.arcadeSurvival = survivalOf(p.arcadeSurvival).id;
  for (const k of ['best', 'life']) {
    const o = p[k];
    if (o && 'dilithium' in o) {
      o.krail = Math.max(o.krail ?? 0, o.dilithium);
      delete o.dilithium;
    }
  }
  const by = p.life?.capitalsBy;
  if (by) {
    for (const [old, now] of Object.entries(OLD_FACTIONS)) {
      if (old in by) {
        by[now] = (by[now] ?? 0) + by[old];
        delete by[old];
      }
    }
  }
  return p;
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // storage refused: the run still counts for this session
  }
}

/** Every id the profile's unlocks open (upgrades, events, modifiers, cosmetics). */
export function grants(p: Profile): string[] {
  return UNLOCKS.filter((u) => p.earned.includes(u.id)).flatMap((u) => u.grants);
}

export interface Recorded {
  /** The bests before this run, to compare against. */
  previous: Best;
  previousCurve: Array<{ t: number; score: number }>;
  newBest: boolean;
  unlocked: UnlockDef[];
}

/** The Arcade's bests on a difficulty: Prospector's are the profile's own (so a profile from before the choice keeps them), the others kept beside. */
export function bestsOf(p: Profile, id: string): { best: Best; curve: Array<{ t: number; score: number }> } {
  const sid = survivalOf(id).id;
  if (sid === DEFAULT_SURVIVAL) return { best: p.best, curve: p.bestCurve };
  return (p.bestBy[sid] ??= { best: noBest(), curve: [] });
}

/** Fold a finished run into the profile. Returns what the report needs. */
export function recordRun(p: Profile, r: RunStats): Recorded {
  const mine = bestsOf(p, r.survival);
  const previous = { ...mine.best }, previousCurve = mine.curve;
  const newBest = r.score > mine.best.score;
  const b = mine.best;
  b.score = Math.max(b.score, r.score);
  b.time = Math.max(b.time, r.time);
  b.chain = Math.max(b.chain, r.bestChain);
  b.krail = Math.max(b.krail, r.krail);
  b.capitals = Math.max(b.capitals, r.capitals);
  b.kills = Math.max(b.kills, r.kills);
  b.refit = Math.max(b.refit, r.refit);
  if (newBest) {
    const curve = r.timeline.map(({ t, score }) => ({ t, score }));
    const sid = survivalOf(r.survival).id;
    if (sid === DEFAULT_SURVIVAL) p.bestCurve = curve;
    else p.bestBy[sid]!.curve = curve;
  }
  const l = p.life;
  l.runs++;
  l.kills += r.kills;
  l.capitals += r.capitals;
  l.krail += r.krail;
  for (const f of r.capitalFactions) l.capitalsBy[f] = (l.capitalsBy[f] ?? 0) + 1;
  l.bestTime = Math.max(l.bestTime, b.time);
  l.bestScore = Math.max(l.bestScore, b.score);
  p.history.unshift({ at: Date.now(), score: r.score, time: r.time, refit: r.refit, identity: r.identity, cause: r.cause });
  p.history.length = Math.min(p.history.length, HISTORY);
  const unlocked = UNLOCKS.filter((u) => !p.earned.includes(u.id) && u.earned(r, l));
  for (const u of unlocked) p.earned.push(u.id);
  saveProfile(p);
  return { previous, previousCurve, newBest, unlocked };
}

/** Fold a finished journey into the Archive, and save. */
export function recordJourney(p: Profile, r: JourneyRecord): void {
  const a = p.archive;
  a.journeys.unshift({ ...r, people: [...r.people], at: Date.now() });
  a.journeys.length = Math.min(a.journeys.length, JOURNEYS);
  if (r.ending && !a.endings.includes(r.ending)) a.endings.push(r.ending);
  if (r.file && !a.files.includes(r.file)) a.files.push(r.file);
  for (const who of r.people) if (!a.people.includes(who)) a.people.push(who);
  for (const id of r.records ?? []) if (!a.records.includes(id)) a.records.push(id);
  for (const id of r.sightings ?? []) if (!(a.sightings ??= []).includes(id)) a.sightings.push(id);
  saveProfile(p);
}

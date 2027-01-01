// ── Race: a Grand Prix cup ─────────────────────────────────────────────────
// Four races against the same field. Points by place after each (content/race.ts CUP.points), the standings sorted by
// points with ties settled by the last race, and a trophy for the top three at the end. Plain data, no Three.js, so the
// tests and the pilot run whole cups headless. docs/RACE.md "Grand Prix".

import { CUP, cupDef, type ClassId, type CupId, type TrackId, type TrophyId } from '../../content/race';
import type { Entry, RaceState } from './world';

export interface CupState {
  cup: CupId;
  cls: ClassId;
  /** The field, the same every race: seat 0 is you. */
  entries: Entry[];
  /** The cup rival's seat. */
  rival: number;
  /** The first race's seed; each race adds its number. */
  seed: number;
  /** Races done (0 to 4). */
  done: number;
  /** Points by seat. */
  points: number[];
  /** Each race's finishing place by seat (1 = first). */
  places: number[][];
}

export function newCup(cup: CupId, cls: ClassId, entries: Entry[], rival: number, seed: number): CupState {
  return { cup, cls, entries, rival, seed, done: 0, points: entries.map(() => 0), places: [] };
}

export const cupTracks = (c: CupState): readonly TrackId[] => cupDef(c.cup)?.tracks ?? [];
/** The track the next race is on, or null once the cup is over. */
export const nextTrack = (c: CupState): TrackId | null => cupTracks(c)[c.done] ?? null;
export const cupOver = (c: CupState): boolean => c.done >= cupTracks(c).length;
export const pointsFor = (place: number): number => CUP.points[place - 1] ?? 0;

/** A race over: its places by seat (from the race's own, finished racers by time and the rest by how far round). */
export function placesOf(st: RaceState): number[] {
  return st.racers.map((r) => r?.place ?? st.racers.length);
}

/** Adds a finished race: points by place. Returns each seat's points from it. */
export function addRace(c: CupState, places: readonly number[]): number[] {
  const got = places.map(pointsFor);
  c.points = c.points.map((p, i) => p + (got[i] ?? 0));
  c.places.push([...places]);
  c.done++;
  return got;
}

/** The standings: seats by points, ties settled by the last race (the better place there goes first). */
export function standings(c: CupState): number[] {
  const last = c.places[c.places.length - 1] ?? [];
  return c.points.map((_, i) => i).sort((a, b) => c.points[b]! - c.points[a]! || (last[a] ?? 99) - (last[b] ?? 99) || a - b);
}

/** Where a seat stands in the cup (1 = top). */
export const standing = (c: CupState, seat: number): number => standings(c).indexOf(seat) + 1;

/** The trophy for a final standing: gold, silver or bronze for the top three, none below. */
export function trophyFor(place: number): TrophyId | null {
  return place === 1 ? 'gold' : place === 2 ? 'silver' : place === 3 ? 'bronze' : null;
}

/** You beat your cup rival across the cup: more points (or level, and ahead in the last race). */
export function beatRival(c: CupState, me = 0): boolean {
  return c.rival >= 0 && standing(c, me) < standing(c, c.rival);
}

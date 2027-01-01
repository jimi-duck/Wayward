import { angleDelta } from '../core/math';
import { ENCOUNTERS } from './encounters';
import { ALIEN_TYPES, cloaked, FIRE_RANGE } from './enemies';
import { topSpeed } from './ship';
import { lockLifted, paintAt } from './postjump';
import type { World } from './world';
import { courseGuide } from './nav';
import { lessonOf } from './tutor';
import { datan2, dhypot } from '../core/dmath';

// ── the guide ─────────────────────────────────────────────────────────────
// What the navigation strip reads: where to go, and who is where, as a bearing
// off the nose and a distance. Plain numbers, so a test can fly the scenarios
// (objective ahead, turned away, behind, a crowd, a circling hull, top speed).
// Bearings are radians off the nose, in (-PI, PI]; positive is to the left, the
// way the screen and the scope turn.

/** Hulls further than this (units, 1.1 km) are not worth a mark. */
const GUIDE_RANGE = 110;
/** A hull further than this (units, 1.2 km: hulls are culled at 2.1 km) shows only as an unknown contact: no faction, no worth, no type. */
export const IDENT_RANGE = 120;
/** Within this off the nose a thing counts as dead ahead. */
export const AHEAD = (8 * Math.PI) / 180;
/** Further round than this it counts as behind. */
export const BEHIND = (135 * Math.PI) / 180;
/** An armed hull this close (units) puts the strip on the fight. */
export const FIGHT_RANGE = FIRE_RANGE * 1.25;
/** At a hub place whose job waits, she has arrived inside this of its centre (units). */
const AREA_ARRIVED = 40;

export interface Guide {
  kind: 'lane' | 'port' | 'audit' | 'event' | 'yard' | 'relay' | 'story';
  /** English; the strip runs it through t(). */
  name: string;
  x: number;
  z: number;
  /** Arrived inside this. */
  r: number;
  /** Its symbol (sim/nav.ts), where it is not plain from the kind. */
  sym?: 'story' | 'dock' | 'hostile' | 'signal';
}

export interface Place {
  kind: 'lane' | 'port' | 'audit' | 'yard' | 'relay' | 'story' | 'poi';
  name: string;
  x: number;
  z: number;
}

export interface Threat {
  id: number;
  rel: number;
  dist: number;
  armed: boolean;
  elite: boolean;
  /** A convoy hull: ours to keep alive, not to shoot. */
  friendly: boolean;
  /** Bigger is more pressing: armed and near first, what you cannot see a little ahead of what you can. */
  score: number;
}

export interface Fix {
  rel: number;
  dist: number;
}

/** Where a point lies from the ship: its bearing off the nose and how far. */
export function fix(sx: number, sz: number, heading: number, x: number, z: number): Fix {
  return { rel: angleDelta(heading, datan2(-(z - sz), x - sx)), dist: dhypot(x - sx, z - sz) };
}

/** The one thing to go to now: the course she set on the Navigation screen (sim/nav.ts), else the story's objective (storyTarget). */
export function guideTarget(world: World): Guide | null {
  if (!world.alive || world.phase === 'over') return null;
  const bk = world.bk;
  // the clamps closing, or the drive spooling, keep the lead where it is
  if (bk && !(bk.spool > 0 || bk.dockT > 0 || bk.jumpT >= 0)) { const c = courseGuide(world); if (c) return c; }
  return storyTarget(world);
}

/**
 * The lead the HUD's compass tape and radar show: in a lesson, what the lesson points at (the rock, the Work Bay, the raider), else
 * guideTarget. (Cerro's lessons said "Laser the Cyrite rock" with the tape and radar on the Jump Gate; owner, 11 December 2026.)
 * The sim's own uses (spawns, the autopilot) keep guideTarget.
 */
export function hudLead(world: World): Guide | null {
  const les = world.alive && world.phase !== 'over' ? lessonOf(world) : null;
  if (les) return les.mark ? { kind: 'story', name: les.mark.name, x: les.mark.x, z: les.mark.z, r: les.mark.r } : null;
  return guideTarget(world);
}

/** The story's objective: an event's marker, else the audit dock until the owner lock is lifted, then the Jump Gate (the port while the clamps close). Null in the arcade between events. */
export function storyTarget(world: World): Guide | null {
  if (!world.alive || world.phase === 'over') return null;
  const e = world.encounter, bk = world.bk;
  const places = world.seenPlaces();
  const lane = places.find((p) => p.kind === 'lane'), port = places.find((p) => p.kind === 'port'), audit = places.find((p) => p.kind === 'audit'), yard = places.find((p) => p.kind === 'yard');
  const busy = !!bk && (bk.spool > 0 || bk.dockT > 0 || bk.jumpT >= 0);
  // in the Story only a job's situation leads; an event is off the course
  // ...but a favour that gathers what lies on her way (Yard Nine's orders, content/favours.ts) leads to the next of them, not its far end
  const st = world.stage, gather = !!st?.taken && !st.result && st.def.goal.kind === 'gather' && !!world.storyPlace;
  if (e && !e.done && !e.dormant && e.r > 0 && !busy && (!bk || e.id === 'scene') && !gather) return { kind: 'event', name: e.label ?? e.place ?? ENCOUNTERS[e.id].name, x: e.x, z: e.z, r: e.r };
  if (bk) {
    if (bk.dockT > 0 && port) return { kind: 'port', name: port.name, x: port.x, z: port.z, r: port.r };
    if (audit && !lockLifted(world.flags)) return { kind: 'audit', name: audit.name, x: audit.x, z: audit.z, r: audit.r };
    // Ned's yard: the autopilot is overridden, the hull is still the company's, the yard is the course
    if (yard && paintAt(world)) return { kind: 'yard', name: yard.name, x: yard.x, z: yard.z, r: yard.r };
    // ...and after the work, until her letter is read, she stands by there: the marker stays on the yard, not the gate that waits for it
    if (world.letterDue) return yard ? { kind: 'yard', name: yard.name, x: yard.x, z: yard.z, r: yard.r } : null;
    // inside a hub's point of interest, the story place waiting there is the course: she flew there for it, and the hub's own
    // next step (the dock, the gate) would point her away from it the moment she arrived (owner, 8 December 2026)
    // ...and with a job dealt there instead, its call not yet answered, the place itself (once taken, the job's own marker leads, above)
    const story = places.find((p) => p.kind === 'story');
    const here = world.here;
    if (here && !bk.chase) {
      // (the place's own story, not the hub's waiting further out: that one leads again once she has done what she came here for)
      if (story && world.storyPlace?.def.stop !== bk.def.script) return { kind: 'story', name: story.name, x: story.x, z: story.z, r: story.r };
      const poi = world.areaJobWaits ? places.find((p) => p.kind === 'poi' && p.x === here.x && p.z === here.z) : undefined;
      if (poi) return { kind: 'story', name: poi.name, x: poi.x, z: poi.z, r: AREA_ARRIVED, sym: here.sym };
      // a dock that is the place itself (Kellern's fuel dock): the title names it, so the marker stays on it, not on the gate behind (owner, 11 December 2026)
      if (world.areaJobWaits && port && dhypot(port.x - here.x, port.z - here.z) < here.r) return { kind: 'port', name: port.name, x: port.x, z: port.z, r: port.r };
    }
    // a hub whose next step is at its dock (Halden's Reach opens at Kellern's fuel dock): the dock is the course until it is done
    const need = world.hubNeed;
    // (...and whoever waits there, once they have come out to her instead: sim/world.ts stepBoat)
    if (need?.at === 'port' && story && world.storyPlace?.def.host) return { kind: 'story', name: story.name, x: story.x, z: story.z, r: story.r };
    if (need?.at === 'port' && port) return { kind: 'port', name: port.name, x: port.x, z: port.z, r: port.r };
    // ...and one whose story place is done, its card still to come: the marker stays at the place, not on the gate it keeps shut
    if (need?.at === 'story' && !story && !bk.chase && world.placeLast) return { kind: 'story', name: world.placeLast.name, x: world.placeLast.x, z: world.placeLast.z, r: AREA_ARRIVED };
    // a gate that waits on its relay mast: the mast is the course until it answers
    const relay = places.find((p) => p.kind === 'relay');
    if (relay && world.gateRelay) return { kind: 'relay', name: relay.name, x: relay.x, z: relay.z, r: relay.r };
    // the stop's story place: the beat is there, so it is the course until it is done (sim/places.ts)
    if (story && !bk.chase) return { kind: 'story', name: story.name, x: story.x, z: story.z, r: story.r };
    // ...or in one of its areas (Mirren's Pier, Palecairn): the area's heart is the course, and stays it once she is inside, until the
    // need is met there (its own story place leads instead, above, when it has one). A story place still out here (Yard Nine's
    // spilt orders) comes first. (It once gave way to the gate at the area's edge, and the autopilot turned her round there, back
    // and forth, never long enough inside for Palecairn's voices: the interaction pilot's Hollowforge stall.)
    // ...or its favour, when that is not under way yet (the Kestrel's wreck, until she is in sight of it), or done with its card on the way
    if (need?.at === 'favour' && !bk.chase && world.favourAt) return { kind: 'story', ...world.favourAt, r: AREA_ARRIVED };
    if (need?.at === 'area' && !bk.chase) { const a = bk.areas?.find((x) => x.script === need.area); if (a) return { kind: 'story', name: a.name, x: a.x, z: a.z, r: AREA_ARRIVED }; }
    if (lane) return { kind: 'lane', name: lane.name, x: lane.x, z: lane.z, r: lane.r };
  }
  return null;
}

/** The other places the strip keeps in sight: the lane and the port, bar the one it leads with. */
export function sidePlaces(world: World, lead: Guide | null): Place[] {
  return world.seenPlaces()
    .filter((p) => !(lead && lead.kind === p.kind && lead.x === p.x && lead.z === p.z))
    .map((p) => ({ kind: p.kind, name: p.name, x: p.x, z: p.z }));
}

/** Hulls worth a mark, most pressing first. Cloaked hulls are not there. */
export function threats(world: World, max = 8): Threat[] {
  const s = world.ship, out: Threat[] = [];
  for (const a of world.aliens) {
    if (cloaked(a)) continue;
    const f = fix(s.x, s.z, s.heading, a.x, a.z);
    if (f.dist > GUIDE_RANGE) continue;
    const T = ALIEN_TYPES[a.kind];
    const friendly = a.kind === 'freighter' || !!a.ward;
    const armed = !friendly && T.fire !== 'none' && !a.fleeing;
    const near = 1 - f.dist / GUIDE_RANGE;
    const blind = Math.abs(f.rel) > BEHIND ? 0.25 : Math.abs(f.rel) > Math.PI / 3 ? 0.12 : 0;
    const score = friendly ? near * 0.2 : (armed ? 1 : 0.3) * near + (a.elite ? 0.15 : 0) + (armed ? blind : 0);
    out.push({ id: a.id, rel: f.rel, dist: f.dist, armed, elite: !!a.elite, friendly, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}

/** The fight takes the strip when a hostile gun can reach you, or the capital ship is on you; else it is travel. */
export function inFight(world: World): boolean {
  if (!world.alive) return false;
  if (world.alert() === 'red') return true;
  const s = world.ship, b = world.command.boss;
  if (b && !b.arriving && !b.leaving && b.cloak < 0.5 && dhypot(b.x - s.x, b.z - s.z) < FIGHT_RANGE * 2) return true;
  for (const a of world.aliens) {
    if (cloaked(a) || a.fleeing || a.ward || ALIEN_TYPES[a.kind].fire === 'none') continue;
    if (dhypot(a.x - s.x, a.z - s.z) < FIGHT_RANGE) return true;
  }
  return false;
}

/** The ship's speed along its own track (units/s) and the bearing it is actually moving on, off the nose; null when nearly still. */
export function track(world: World): { speed: number; rel: number; frac: number } | null {
  const s = world.ship, v = dhypot(s.vx, s.vz), top = topSpeed(world.hull);
  if (v < top * 0.08) return null;
  return { speed: v, rel: angleDelta(s.heading, datan2(-s.vz, s.vx)), frac: Math.min(1, v / top) };
}

/** A bearing in words: "ahead", "30° left", "behind". Degrees in fives, so the number does not flicker. */
export function sayBearing(rel: number): { word: 'ahead' | 'left' | 'right' | 'behind'; deg: number } {
  const deg = Math.round(((Math.abs(rel) * 180) / Math.PI) / 5) * 5;
  if (Math.abs(rel) <= AHEAD) return { word: 'ahead', deg: 0 };
  if (Math.abs(rel) >= BEHIND) return { word: 'behind', deg };
  return { word: rel > 0 ? 'left' : 'right', deg };
}


import type { World } from './world';
import { poiFlag } from '../content/hubs';
import { HUB_RELAY_POI, HUB_REGION, HUB_STORY_POI, type SlotId } from '../content/art';
import { SITUATION_BY_ID } from '../content/situations';
import { lockLifted, paintAt } from './postjump';
import { storyTarget, type Guide } from './guide';
import { dhypot } from '../core/dmath';
import { featBearing, featDone } from '../content/feats';
import { CACHE_R, POST_R, ringAt, spotAt } from './feats';
import { POST_COURSE } from './postings';

// ── navigation: where she can go in this system, and where she is going ───
// The owner's HUD & Navigation brief (4 December 2026; /mnt/project-files/hud-nav-brief/): the
// HUD shows how to get to one place, and the Navigation screen is where she picks it. A system
// has a handful of places, each with one of four symbols (used the same on the screen, the
// compass, the scope, the edge arrows and the objective line):
//
//   story    amber filled diamond: the story's objective (the gate, the relay, a story place)
//   dock     cyan outlined diamond: a port, services
//   hostile  red outlined triangle: armed hulls (a soft red zone on the map)
//   signal   white outlined circle: a signal, a beacon, a call
//
// The course is the place she picked (World.navCourse); with none, or once she is there, it is the
// story's objective (sim/guide.ts storyTarget). Plain data; ui/nav.ts draws the screen.

export type NavSym = 'story' | 'dock' | 'hostile' | 'signal';

export interface NavPlace {
  id: string;
  sym: NavSym;
  /** English, for t(). */
  name: string;
  /** One line on what it is (English, for t()), and a reason after it (English, for t(), with {who}: the gate's hold). */
  line: string;
  why?: string;
  x: number;
  z: number;
  /** Arrived inside this (units). */
  r: number;
  /** The story's objective now; a story place still to come (dim on the screen) once something else is. */
  objective: boolean;
  /** Been there (a hub's place). */
  seen?: boolean;
  /** A hostile place's zone on the map (units). */
  zone?: number;
  /** Its picture (content/art.ts): shown on the Navigation card once it is known. */
  pic?: { slot: SlotId; id: string };
}

/** The places in the system she can set a course for, the story's objective first. */
export function navPlaces(w: World): NavPlace[] {
  const b = w.bk;
  if (!b || w.mode !== 'breakout') return [];
  const lead = storyTarget(w);
  const isLead = (x: number, z: number) => !!lead && Math.abs(lead.x - x) < 0.5 && Math.abs(lead.z - z) < 0.5;
  const out: NavPlace[] = [];
  const hub = b.def.hub;
  const stop = hub?.stop ?? '';
  const poiPic = (id: string | undefined): { pic?: { slot: SlotId; id: string } } => (id ? { pic: { slot: 'poi', id } } : {});
  const gateOpen = hub ? !w.hubNeed : !w.gateWhy;
  for (const p of w.seenPlaces()) {
    if (p.kind === 'poi') continue;
    if (p.kind === 'audit' && lockLifted(w.flags)) continue;
    if (p.kind === 'yard' && !paintAt(w)) continue;
    const base = { x: p.x, z: p.z, r: Math.max(p.r, 30), objective: isLead(p.x, p.z) };
    if (p.kind === 'lane') out.push({ ...base, ...(hub && !gateOpen && HUB_REGION[stop] ? { pic: { slot: 'gate' as const, id: `${HUB_REGION[stop]}-dark` } } : {}), id: 'lane', sym: 'story', name: 'Jump Gate', line: gateOpen ? 'Open · fly through to the next system' : hub ? 'Dark' : w.gateWhy ? 'Shut' : 'The way on', ...(!gateOpen ? { why: hub ? hubWhy(w) : w.gateWhy } : {}) });
    else if (p.kind === 'relay') out.push({ ...base, ...poiPic(HUB_RELAY_POI[stop]), id: 'relay', sym: 'story', name: p.name, line: 'Wake it to open the gate' });
    else if (p.kind === 'story') out.push({ ...base, ...(w.storyPlace?.def.host ? {} : poiPic(HUB_STORY_POI[stop])), id: 'story', sym: 'story', name: p.name, line: w.storyPlace?.def.verb ?? p.name });
    else if (p.kind === 'audit' || p.kind === 'yard') out.push({ ...base, id: p.kind, sym: 'story', name: p.name, line: p.kind === 'audit' ? 'Where the company wants her' : 'Ned’s yard · new paint, new name' });
    else if (p.kind === 'port') {
      const area = b.areas?.find((a) => a.x === p.x && a.z === p.z);
      out.push({ ...base, ...poiPic(area?.script), id: 'port', sym: 'dock', name: p.name, line: area ? area.line : 'Dock · trade, stores, refit' });
    }
  }
  // a hub system's places off the line (content/hubs.ts): the scan's word and line until she has been there
  for (const a of b.areas ?? []) {
    if (b.port && a.x === b.port.x && a.z === b.port.z) continue;
    const seen = w.flags.has(poiFlag(a.script));
    out.push({ ...(seen ? poiPic(a.script) : {}), id: `poi:${a.script}`, sym: a.sym, name: seen ? a.name : a.word, line: seen ? a.lineSeen : a.line, x: a.x, z: a.z, r: a.r, objective: false, seen, ...(a.sym === 'hostile' ? { zone: a.r * 1.6 } : {}) });
  }
  // a hub's feats (sim/feats.ts): a triangulation's posts, then where they cross; a dead gate's ring
  for (const f of w.feats.list()) {
    const done = w.flags.has(featDone(f.id));
    if (f.kind === 'triangulate') {
      // the posts until all three bearings are in; then only where they cross
      const all = f.posts.every((_, i) => w.flags.has(featBearing(f.id, i)));
      if (!all) f.posts.forEach((p, i) => {
        const got = w.flags.has(featBearing(f.id, i)), at = spotAt(w, p);
        out.push({ id: `feat:${f.id}:${i}`, sym: 'signal', name: f.post.name, line: got ? f.post.lineDone : f.post.line, x: at.x, z: at.z, r: POST_R, objective: false, seen: got });
      });
      if (!all) continue;
      const at = spotAt(w, f.at);
      out.push({ id: `feat:${f.id}`, sym: 'signal', name: f.name, line: done ? f.lineDone : f.line, x: at.x, z: at.z, r: CACHE_R, objective: false, seen: done });
    } else {
      const at = ringAt(w);
      if (!at) continue;
      const seen = w.flags.has(`${f.id}_near`);
      out.push({ id: `feat:${f.id}`, sym: 'signal', name: seen || done ? f.name : f.word, line: done ? f.lineDone : f.line, x: at.x, z: at.z, r: f.r + f.depth, objective: false, seen: done });
    }
  }
  // a job or a call on the scope, where it is not one of the places already (a hub's place plays its old job there)
  const st = w.stage;
  if (st && (st.offered || st.onScope) && !st.result && !out.some((p) => dhypot(p.x - st.x, p.z - st.z) < p.r)) {
    const d = st.post ? st.def : SITUATION_BY_ID[st.def.id] ?? st.def;
    const armed = (d.actors ?? []).some((a) => a.foe) || !!d.threat || !!d.waves?.length || !!d.trap;
    out.push({ id: 'job', sym: armed ? 'hostile' : 'signal', name: d.name, line: d.blurb, x: st.x, z: st.z, r: 40, objective: isLead(st.x, st.z), ...(armed ? { zone: 160 } : {}) });
  }
  // the job she took off the board at the dock, until it starts (sim/postings.ts)
  const post = w.jobBoard.waiting(w);
  if (post) {
    const d = post.def.scene, armed = d.goal.kind !== 'recover' && (d.actors ?? []).some((a) => a.foe);
    out.push({ id: POST_COURSE, sym: armed ? 'hostile' : 'signal', name: d.name, line: d.goal.line, x: post.x, z: post.z, r: post.def.from, objective: false, ...(armed ? { zone: 160 } : {}) });
  }
  // the favour, until she is in sight of it (the Kestrel's wreck): the story leads there, and nothing else marks the spot
  const need = w.hubNeed, fav = need?.at === 'favour' ? w.favourAt : null;
  if (fav && !out.some((p) => dhypot(p.x - fav.x, p.z - fav.z) < p.r)) out.push({ id: 'job', sym: 'signal', name: fav.name, line: need!.step, x: fav.x, z: fav.z, r: 40, objective: isLead(fav.x, fav.z) });
  // the objective first, then by range
  const s = w.ship;
  return out.sort((p, q) => Number(q.objective) - Number(p.objective) || dhypot(p.x - s.x, p.z - s.z) - dhypot(q.x - s.x, q.z - s.z));
}

/** What the dark gate still waits on, as a line (English, for t()). */
function hubWhy(w: World): string {
  return w.hubNeed?.why ?? 'waking';
}

/** The place she has set a course for, if it is still there and she is not at it yet. */
export function coursePlace(w: World): NavPlace | null {
  if (!w.navCourse) return null;
  const p = navPlaces(w).find((x) => x.id === w.navCourse);
  return p ?? null;
}

/** Set the course (null: back to the story's objective). */
export function setCourse(w: World, id: string | null): void {
  w.navCourse = id;
  w.jobBoard.led = id === POST_COURSE;
}

/** The course as the guide reads it, or null when there is none to follow (she is at it, or it is gone). Clears an arrived course. */
export function courseGuide(w: World): Guide | null {
  const p = coursePlace(w);
  if (!p) { if (w.navCourse) w.navCourse = null; return null; }
  // (a job off the board starts when she gets there, and takes the marker with it: until it does, the way to it stands)
  if (p.id !== POST_COURSE && dhypot(p.x - w.ship.x, p.z - w.ship.z) <= p.r) { w.navCourse = null; return null; }
  return { kind: p.id === 'lane' ? 'lane' : p.id === 'port' ? 'port' : p.id === 'relay' ? 'relay' : 'story', name: p.name, x: p.x, z: p.z, r: p.r, sym: p.sym };
}

/** The symbol of what the guide leads to. */
export function symOf(g: Guide | null): NavSym {
  if (!g) return 'story';
  if (g.sym) return g.sym;
  return g.kind === 'port' ? 'dock' : 'story';
}

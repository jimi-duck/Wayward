import { hubBoard } from './hubboard';
import { coursePlace } from './nav';
import { guideTarget } from './guide';
import { lockLifted, paintAt } from './postjump';
import { recovering } from './recovery';
import { lessonOf } from './tutor';
import type { World } from './world';

// ── the objective's title (ui/hud.ts) ──────────────────────────────────────
// The one line top left, in English for the HUD to run through t(). Kept here, out of the HUD, so a test and the pilots can
// read what the player reads and hold it against where the marker points (owner, 11 December 2026: "what the objectives
// are vs what I see").

export interface Title { text: string; vars?: Record<string, string | number> }

/** The title while she flies the Story (not a lesson, a job's situation or the Expanse's raids): null outside it. */
export function courseTitle(w: World): Title | null {
  const bk = w.bk;
  if (!bk) return null;
  if (bk.jumpT >= 0) return { text: 'Jump' };
  if (bk.spool > 0) return { text: 'Jump drive' };
  if (bk.dockT > 0) return { text: bk.port?.name ?? '' };
  if (bk.def.expanse && w.raids) return null;
  // a patrol has told her to stop (sim/standoff.ts): what she can do about it, until she has
  if (w.standoff?.live) return { text: w.standoff.title };
  // the first system past Cerro: the audit dock is the course until Sam's code has lifted the owner lock
  if (!lockLifted(w.flags) && w.seenPlaces().some((p) => p.kind === 'audit')) return { text: recovering(w.flags) ? 'Autopilot · Kellern’s taking your ship' : 'Dock at the company port' };
  if (paintAt(w)) return { text: w.yardPhase >= 2 ? 'Ship systems failing' : w.yardPhase > 0 ? 'Autopilot · Ned is working' : 'Reach Ned’s yard' };
  if (w.letterDue) return { text: w.yardPhase > 0 ? 'Autopilot · Ned is working' : 'Stand by for Ned' };
  if (w.courseStory && !bk.chase) return { text: w.courseStory.def.verb };
  if (w.here && w.areaJobWaits && !bk.chase) return { text: w.here.name };
  const goal = w.storyGoal();
  // a hub system: the gate's first need not met is the line (sim/hubboard.ts)
  const board = bk.def.hub ? hubBoard(w) : null;
  const named = bk.chase ? undefined : board ? board.now?.text : goal.main;
  const mast = w.gateRelay;
  // a Sentinel she wakes herself (sim/uplink.ts): the link is the objective, ahead of the stop's own line
  if (mast && w.wakeRelay && w.uplinkShown >= 0) {
    const ph = w.sentinelPhase;
    // (`ask`: its question opens wherever she is, so there is nothing to tell her to do)
    return { text: w.uplinkBlock || (w.uplinking || ph === 'ask' || ph === 'force' || ph === 'trust' ? w.uplinkLine : ph === 'connect' ? 'Connect to the Sentinel' : 'Reactivate the Sentinel') };
  }
  // a gate that waits on its Sentinel: the Sentinel is where the marker points, so a line about leaving ("Jump to …") gives
  // way to it until it answers; a stop's own line about the Sentinel ("Reach Ada’s Sentinel") stays
  if (mast) return { text: named && (board || !goal.out) ? named : 'Reach the Sentinel' };
  return { text: named ?? (bk.chase ? 'Escape to the Jump Gate' : 'Head for the Jump Gate') };
}

/** What the title reads now, lesson and set course included: the line a test or a pilot holds against the marker. */
export function shownTitle(w: World): string {
  const les = lessonOf(w);
  if (les) return les.line;
  // a job's situation, taken on: its own line (the HUD's scene panel)
  const e = w.encounter, bk = w.bk;
  if (e && !e.done && !e.dormant && e.id === 'scene' && w.stage && !(bk && (bk.spool > 0 || bk.dockT > 0))) return w.stage.line;
  const c = coursePlace(w), g = guideTarget(w);
  if (c && g && Math.abs(g.x - c.x) < 0.5 && Math.abs(g.z - c.z) < 0.5) return c.name;
  const ti = courseTitle(w);
  if (!ti) return '';
  return ti.vars ? ti.text.replace(/\{(\w+)\}/g, (_, k: string) => String(ti.vars![k] ?? '')) : ti.text;
}

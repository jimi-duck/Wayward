import { ENCOUNTERS } from './encounters';
import { hubBoard } from './hubboard';
import { lessonOf } from './tutor';
import { lockLifted, paintAt } from './postjump';
import type { World } from './world';

// ── the one line the pause card shows ─────────────────────────────────────
// What to do now, in a few words, and the jobs taken on. English, for the
// card to run through t().

export interface Goal { goal: string; jobs: string[]; /** A job in the sky, not yet taken on: its name. */ scope?: string }

export function goalOf(w: World): Goal {
  const jobs = w.jobs.map((j) => j.text);
  const les = lessonOf(w);
  if (les) return { goal: les.line, jobs };
  if (w.standoff?.live) return { goal: w.standoff.title, jobs };
  const e = w.encounter;
  if (e && !e.done && e.id === 'scene' && w.stage?.taken) return { goal: w.stage.line, jobs };
  const scope = w.stage?.onScope ? w.stage.def.name : undefined;
  // the paint bay comes before everything (owner, 5 November 2026): Sam's code leaves the hull grey and Ned does it free at the depot
  if (paintAt(w)) return { goal: 'Fly to Ned’s yard: free reprogram, repaint and rename', jobs, scope };
  // the first system past Cerro: the audit dock, until Sam's code has lifted the owner lock (the HUD's title says the same)
  if (w.bk && !lockLifted(w.flags) && w.seenPlaces().some((p) => p.kind === 'audit')) return { goal: 'Dock at the company port', jobs, scope };
  // after Ned's work, until the old letter is read: Ned has the word
  if (w.letterDue) return { goal: 'Stand by for Ned', jobs };
  // a story place waits for her: what to do there (sim/places.ts)
  const sp = w.courseStory;
  if (sp && !w.bk?.chase) return { goal: sp.def.verb, jobs, scope };
  // a hub system: the gate's first need not met, as the HUD's title has it (sim/hubboard.ts), not the region's question
  const board = w.bk?.def.hub && !w.bk.chase ? hubBoard(w) : null;
  if (board?.now) return { goal: board.now.text, jobs, scope };
  const sg = w.storyGoal(), story = sg.main;
  // a gate waiting on its Sentinel: the Sentinel first, not the way out it holds shut (sim/objective.ts says the same)
  // (the Rift's "Cross the Rift" and the Scrapgate's name are what the place is; the marker is on the Sentinel, so the card names it)
  if (w.gateRelay && w.gateWhy === 'reactivate the Sentinel' && !w.bk?.def.hub) return { goal: 'Reactivate the Sentinel', jobs, scope };
  if (story) return { goal: story, jobs, scope };
  // the first system's gate waits on its Warden relay (the archive points at it)
  if (w.bk?.def.first && w.gateWhy === 'reactivate the Sentinel') return { goal: 'Reactivate the Sentinel', jobs, scope };
  if (w.bk?.def.expanse) return { goal: 'Fly free: mine, refit at the hubs, break the raids, jump on when you like', jobs, scope };
  if (w.bk) return { goal: 'Head for the Jump Gate and jump', jobs, scope };
  if (e && !e.done && !e.dormant) return { goal: ENCOUNTERS[e.id].name, jobs };
  return { goal: 'Collect Cyrite to upgrade while fighting off hostile ships', jobs };
}

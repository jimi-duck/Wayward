import { gateOf, regionCount, regionDef, sysById } from './chart';
import { openChapter } from './chapters';
import { newJourney, options, plot, type Journey } from './journey';
import type { SurvivalId } from '../content/survival';

// ── skipping to a chapter ─────────────────────────────────────────────────
// For the review world (docs/REVIEW.md): a Story journey on the road that starts
// at the gate a chapter is entered by, as if the player had flown there. Nothing
// of the chapters skipped is played, so none of their flags are set: the story
// takes the branch where those things did not happen. Plain data, no Three.js.

/** Flags the opening sets and later chapters take for granted: the owner lock lifted, the codes passed. */
const OPENING_FLAGS = ['ship_stolen', 'codes_passed'];

/** How many chapters the road has. */
export const CHAPTERS = 8;

/** A Story journey on the road standing at the start of a chapter (0 is the Reach: the plain new journey). */
export function journeyAtChapter(seed: number, chapter: number, survival?: SurvivalId, hubs = false): Journey {
  const j = newJourney(seed, false, 'road', survival, hubs);
  const n = Math.max(0, Math.min(chapter, regionCount(j.chart) - 1));
  if (n === 0) return j;
  for (const f of OPENING_FLAGS) if (!j.carry.flags.includes(f)) j.carry.flags.push(f);
  // a chapter begins at the gate that closes the one before; arriving there writes the chapter's record
  const gate = gateOf(j.chart, n - 1);
  j.at = gate.id;
  j.dest = null;
  j.trail = [j.chart.home, gate.id];
  j.day = n * 6;
  openChapter(j, n);
  j.status = 'chart';
  return j;
}

/** The name of a chapter's region, for the review menu (English; the menu is a builder's tool). */
export function chapterName(j: Journey, chapter: number): string {
  const R = regionDef(j.chart, chapter);
  return R ? R.name : `Chapter ${chapter + 1}`;
}

export { sysById };

/** The hubs the review world can start in. */
export type HubPick = 'halden' | 'kessel' | 'belt' | 'deep' | 'yards' | 'hollows' | 'last';
export const HUB_PICKS: readonly HubPick[] = ['halden', 'kessel', 'belt', 'deep', 'yards', 'hollows', 'last'];

/**
 * A hub journey (content/hubs.ts) standing in a hub system, as if flown there: `?hubs=halden` (the opening behind it, from Ringhold)
 * `?hubs=kessel` (Kessel Hold, flown into from the Narrows) `?hubs=belt` (Kessler's Wreck, from the Rift) `?hubs=deep` (Lantern Mile, from the Scrapgate) `?hubs=yards` (Yard Nine, from the Slow Door) `?hubs=hollows` (Hollowforge, from the Tollgate) or `?hubs=last` (the Last Toll, from the Seam); nothing of the regions before is played, as journeyAtChapter. The next jump is plotted.
 */
export function journeyAtHub(seed: number, survival?: SurvivalId, which: HubPick = 'halden'): Journey {
  if (which !== 'halden') {
    const [chapter, name, gate] = which === 'kessel' ? [1, 'Kessel Hold', 'the Narrows'] : which === 'belt' ? [2, 'Kessler’s Wreck', 'the Rift'] : which === 'deep' ? [3, 'Lantern Mile', 'the Scrapgate'] : which === 'yards' ? [4, 'Yard Nine', 'the Slow Door'] : which === 'hollows' ? [6, 'Hollowforge', 'the Tollgate'] : [7, 'The Last Toll', 'the Seam'];
    const j = journeyAtChapter(seed, chapter, survival, true);
    if (!j.carry.flags.includes('archive_woke')) j.carry.flags.push('archive_woke');
    const k = j.chart.systems.find((s) => s.name === name)!;
    if (!plot(j, k.id)) throw new Error(`no lane from ${gate} to ${name}`);
    j.at = k.id;
    j.trail.push(k.id);
    j.dest = null;
    j.status = 'chart';
    plot(j, options(j)[0]!.to.id);
    return j;
  }
  const j = newJourney(seed, false, 'road', survival, true);
  for (const f of [...OPENING_FLAGS, 'archive_woke']) if (!j.carry.flags.includes(f)) j.carry.flags.push(f);
  const at = (name: string) => j.chart.systems.find((s) => s.name === name)!;
  j.trail = [j.chart.home, at('Ringhold').id, at('Halden’s Reach').id];
  j.at = at('Halden’s Reach').id;
  j.dest = null;
  j.day = 2;
  j.status = 'chart';
  plot(j, options(j)[0]!.to.id);
  return j;
}

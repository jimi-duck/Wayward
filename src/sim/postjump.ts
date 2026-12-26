import type { Exp } from '../content/profiles';
import { BASE_PRICES } from '../content/systems';
import type { SortieDef } from './breakout';
import { WEATHER } from './encounters';

// ── the first system past Cerro ───────────────────────────────────────────
// The level the first jump lands in (docs/POSTJUMP.md). A mined-out industrial
// system that still runs: the company's audit dock stands off the course, a
// small supply depot sits on the way to the Jump Gate, the rock is worked
// over, and ships still go about their trade (sim/traffic.ts).
//
// The objective follows the story and nothing else. Until Sam's code has
// lifted the owner lock (`ship_stolen`, set by the `story_sam` card) the course
// is set for the audit dock; the moment it is, for the Jump Gate. One flag, one
// objective: nothing here keeps a second state, so a saved and reloaded journey
// picks the right one up from its flags.

/** What the dock and the depot are called on the HUD and the scope. */
export const AUDIT_DOCK = 'Kellern Audit Dock';
export const SUPPLY_DEPOT = 'Frontier Supply Depot';

/** The flag that lifts the owner lock (content/story.ts `story_sam`): from here on the course is the Jump Gate. */
const LOCK_LIFTED = 'ship_stolen';
export const lockLifted = (flags: ReadonlySet<string> | readonly string[]): boolean => (flags instanceof Set ? flags.has(LOCK_LIFTED) : (flags as readonly string[]).includes(LOCK_LIFTED));

/**
 * The repaint (owner, 5 November 2026). Sam's code lifts the lock and sets the call sign; the paint is another matter. A friend of
 * Sam's runs the paint bay at the Frontier Supply Depot and does the hull for nothing, so the course is the depot until she has been
 * there. `paint_due` is banked with the code, `hull_repainted` at the depot. A save that has the lock lifted and no `paint_due` (made
 * before this) is repainted already, so no old save is sent back to the depot and the flag set needs no new save version.
 */
export const PAINT_DUE = 'paint_due';
export const PAINTED = 'hull_repainted';
/** Set when Ned's yard has renamed and reprogrammed her: the call sign is OB-7731-A until then, WAYWARD after. */
export const RENAMED = 'ship_renamed';
const has = (flags: ReadonlySet<string> | readonly string[], f: string): boolean => (flags instanceof Set ? flags.has(f) : (flags as readonly string[]).includes(f));
/** The hull wears the WAYWARD's paint: the depot did it, or the save is older than the paint bay. */
export const painted = (flags: ReadonlySet<string> | readonly string[]): boolean => has(flags, PAINTED) || (has(flags, LOCK_LIFTED) && !has(flags, PAINT_DUE));
/** The lock is lifted and the hull is still the company's grey: the objective is the paint bay. */
export const paintDue = (flags: ReadonlySet<string> | readonly string[]): boolean => lockLifted(flags) && !painted(flags);
/** Whose bay it is: Sam's friend, who does the work himself. */
export const PAINTER = 'Ned Varga';
/** Ned on the radio when the ship comes up on his yard: hold her in the ring and he does the rest. */
export const PAINT_LINE = '“Juno? Ned. Sam said you’d be along. Ease her into the ring and leave the rest to me. No charge.”';
/**
 * Ned's yard is done on autopilot (owner 2026-11-06), as a short cut scene (owner 2026-11-27: "the computers are first disabled with the
 * sparks, then it goes black, when it gets light the ship is already painted, and there's a message from Ned about the archive"). Once she
 * is in the ring the helm is taken and she is flown to the pad. Sparks hit the hull and the HUD fails (`YARD_ZAP` seconds); the screen goes
 * black while she reboots (`YARD_REBOOT`), and the paint is done in the dark. The light comes back on her new colours with the camera on her
 * flank (render/reveal.ts), the HUD stays dark until `YARD_DARK` and flickers back until `YARD_BOOT`, the new name comes up at
 * `YARD_TITLE_AT`, and the autopilot flies her out of the front from `YARD_OUT_AT`, handing the helm back at `YARD_AUTO_END`. Seconds after
 * the light comes back unless named otherwise.
 */
export const YARD_ZAP = 5;
export const YARD_REBOOT = 5.5;
export const YARD_DARK = 2;
export const YARD_BOOT = 3.4;
export const YARD_TITLE_AT = 2.6;
export const YARD_OUT_AT = 3;
export const YARD_AUTO_END = 8;
/**
 * Once she is out in the light, Ned says what he found: a sealed core under her decking, woken by the reboot. The archive's message is in
 * it and opens as soon as he has said so (owner, 27 November 2026: "Ned should say he found something and it opens almost straight
 * away"). After the camera has settled (render/reveal.ts HOLD_END), so he never talks over the cut scene.
 */
export const NED_AT = 7.6;
export const NED_FOUND = '“There you go. New paint, new name. Funny thing, though: there’s an old computer sealed under your deck. The reboot’s woken it up.”';
/**
 * Seconds from Ned's line to the stored message: it opens over the end of his line, not after its full reading time and the card gap
 * (owner, 11 December 2026: after Ned's yard "it doesn't say anything while you're waiting for his message"; it took 9 s more).
 */
export const WAKE_AFTER_NED = 3.5;
/** Set when Ned has found the partition: the stores list it until the archive is open. */
export const PARTITION = 'partition_found';

/** The straight run from the arrival to the Jump Gate, in units: 10 km, about 25 s flat out. */
const POSTJUMP_LANE = 1000;

/**
 * The sky: a worked-over scrap expanse. A gantry works, a breaker field and a graveyard of hulls are the spent
 * mine's leavings, a Cyrite seam is what is left in it, and a passage is the far traffic that still crosses.
 */
const POSTJUMP_SKY: Exp = { x: 'scrap', f: ['works', 'breakers', 'graveyard', 'seam', 'passage'] };

/** The first level's own numbers: a worked-out field (thin, with a few veined rocks left), a slow pursuit, no blockade. */
const WORKED = { density: 0.6, rich: 0.1, pace: { first: 150, calm: 30 }, heatRate: 0.7 } as const;

/**
 * What the first system past Cerro is, laid over what the chart dealt it. The chart keeps its row (its name, holder,
 * lane to the next system, and whatever it deals of a place, a situation, a blockade or a hunt); this is the level's
 * shape: the company's dock and the depot are always here, whatever the chart said of a port, the Jump Gate stands
 * a straight run off, the rock is worked over, and the pursuit starts late and slow.
 */
export function postJump(def: SortieDef): SortieDef {
  return {
    ...def,
    first: true,
    audit: AUDIT_DOCK,
    lane: POSTJUMP_LANE,
    port: { name: SUPPLY_DEPOT, prices: def.port?.prices ?? { ...BASE_PRICES } },
    density: Math.min(def.density, WORKED.density),
    rich: Math.min(def.rich, WORKED.rich),
    pace: { ...WORKED.pace },
    heatRate: Math.min(def.heatRate, WORKED.heatRate),
    exp: POSTJUMP_SKY,
    // no anomalies here (owner, 23 October 2026): no storm, nebula or gravity well, as an event or as the system's place
    calm: true,
    place: def.place && WEATHER.has(def.place.plays) ? null : def.place,
  };
}

/**
 * After the paint, in seconds of play: the company reports the hull stolen, a few
 * seconds on the Wanted note explains it (once a profile, main.ts), and the first Custody hull comes. Nothing hunts her before the
 * paint (owner, 5 November 2026; sim/world.ts `stolen`).
 */
export const STOLEN = { sam: 20, notice: 38, explain: 4, pursuit: 70 } as const;
/** The depot's word on the approach, on the radio (no card): what it sells, and how to dock. */
export const DEPOT_LINE = '“Depot control. Plating and supplies, fair prices. Nice and slow into the ring, please.”';
/** Sam, once the relay in the first system has opened her gate on the Warden key (sim/uplink.ts). */
export const SAM_RELAY = '“The gate’s open. Twenty-five years, and it’s open! Go on, Juno. Go.”';
/** The amber notice that tells her the pursuit has started, and why. */
export const STOLEN_NOTICE = ['Ship reported stolen', 'Kellern has called Custody, the police'] as const;

/** The objective is the paint bay: the first system past Cerro, the lock lifted, the hull not yet repainted. */
export function paintAt(w: { bk: { yard: unknown } | null; flags: ReadonlySet<string> }): boolean {
  return !!w.bk?.yard && paintDue(w.flags);
}


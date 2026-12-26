// ── the uplink: waking a Warden relay ─────────────────────────────────────
// The Wayward is a Warden tender under Kellern's paint (plan "Reopen the
// spaceways", owner 24 November 2026). At a road gate's relay she wakes it
// herself: inside its ring the Warden core charges the relay, in three
// stages, while she moves and fights. Leaving the ring pauses the charge; it
// never drains. Each of the first two stages sends Custody a trace, and a wave
// comes. Woken, the relay overrides the lock and the gate opens. The Narrows
// keeps its own scene (sim/narrows.ts). Plain data: the relay's flag is the
// only thing saved.

import { RELAY_WAVES, type WaveRow, type WaveTier } from '../content/waves';

/** Units from the mast within which the uplink charges. */
export const UPLINK_R = 45;
/** Seconds in the ring to wake a relay. */
export const UPLINK_TIME = 36;
/** A buried relay's rock: its radius and hull (a bulwark that sits on the mast until she mines it away). */
export const BURIED_R = 10;
export const BURIED_HP = 150;
/** A guarded relay: how many hulls sit on it, how near she comes before they move, and how near the mast a hostile holds the charge. */
export const GUARDS = 2;
export const GUARD_WAKE = 450;
export const GUARD_HOLD = 65;
/** An adrift relay's tumble: a slow figure of eight (seconds a loop, its half-widths along and across, and how far out from the mast's stand it is centred). */
export const ADRIFT_LOOP = 110;
export const ADRIFT_A = 60;
export const ADRIFT_B = 30;
export const ADRIFT_OUT = 70;
/** How near she comes before an adrift relay is told, and how near the mast she holds the ring while locals wake a given one. */
export const ADRIFT_TELL = 450;
export const GIVEN_R = 260;
/** The flag that says the moot stood with her, so Kessel's crews wake its relay (content/road.ts LEG_RELAYS). */
export const GIVEN_FLAG = 'pact_holdfast';
/** A split relay's three masts, each woken in turn (one a stage): units back from the gate and across from where the first stands. */
export const SPLIT_MASTS: ReadonlyArray<{ back: number; across: number }> = [{ back: 0, across: 0 }, { back: 130, across: -80 }, { back: 70, across: 95 }];
/** A jammed relay's static: seconds a cycle, the quiet in each before the burst, and how often a burst strikes the mast. */
export const JAM_CYCLE = 14;
export const JAM_QUIET = 9;
export const JAM_STRIKE = 0.35;
/** A hungry relay: the Cyrite its core drinks over a whole wake (jump fluid is gone from play, owner 28 November 2026). */
export const HUNGRY_FEED = 8;
/** What the HUD asks while a hungry relay's core is starved (English, for t()). */
export const STARVED = 'Feed the core: bring Cyrite';
/** A loud relay (the Hollows): below this share of her top speed she is quiet, and the charge runs at the quiet rate with no noise. */
export const LOUD_STILL = 0.2;
export const LOUD_QUIET_RATE = 0.5;
/** Seconds of loud charging that fill the noise; each time it fills a Thren knot of this many motes comes, at most this many times a wake. */
export const LOUD_FILL = 9;
export const LOUD_KNOT = 3;
export const LOUD_MAX = 3;
/** A chorus relay (the Last Lanes): each relay she woke on the way adds this much to the charge's rate, up to this many times its own. */
export const CHORUS_STEP = 0.08;
export const CHORUS_MAX = 2;
export const chorusRate = (woken: number): number => Math.min(CHORUS_MAX, 1 + CHORUS_STEP * woken);
/** Stages of the wake: lamps, the dish, the core. */
export const UPLINK_STAGES = 3;

/** How fast the charge runs while a tether hunter sits on the mast (content/waves.ts): it drags, it does not stop. */
export const HUNTED_RATE = 1 / 3;

/** One step of the charge at `rate` (1 free, 0 held): the new charge (0 to 1) and the stage just reached (1 to 3), or 0. */
export function stepUplink(charge: number, inRing: boolean, rate: number, dt: number): { charge: number; stage: number } {
  if (!inRing || rate <= 0 || charge >= 1) return { charge, stage: 0 };
  const next = Math.min(1, charge + (dt * rate) / UPLINK_TIME);
  const before = Math.floor(charge * UPLINK_STAGES + 1e-9), after = Math.floor(next * UPLINK_STAGES + 1e-9);
  return { charge: next, stage: after > before ? after : 0 };
}

/** The wave a stage sends, from the relay's tier (content/waves.ts RELAY_WAVES): bigger down the road; none at the core. */
export function uplinkWave(stage: number, tier: WaveTier): readonly WaveRow[] {
  return stage >= 1 && stage < UPLINK_STAGES ? RELAY_WAVES[tier][stage - 1]! : [];
}

/** A hauler captain on the radio, a few seconds after a relay has opened its gate: the lane is live again (one per gate, in turn). */
export const LANE_LINES = [
  '“Gate’s live? First time in twenty-five years. Whoever lit it, thank you.”',
  '“That gate’s been dark since my mother flew it. Who woke it?”',
  '“Gate’s open! Haulers, form up. We’re going through.”',
  '“Warden signal on the gate. I haven’t seen that since I was a boy.”',
] as const;
/** A hub's gate opened (owner, 5 December 2026): the gates were locked to everyone without a Charter, and the Bonded locals leave. */
export const HUB_LANE_LINE = '“No Charter, no papers, and the gate still opened. Haulers, form up. We’re leaving while we can.”';
/** ADA-1, as a Chartered government ship goes through the gate that is locked to her. */
export const GOV_PASS_LINE = '“Did you hear it? A Charter, straight through. It knows this ship too, and it won’t let us. No Charter, no crossing.”';
/**
 * A Jump Gate's Sentinel (owner, 6 December 2026; docs/SENTINELS.md): a mind built with the gate to keep its traffic free and safe
 * under the Gate Covenant. The Wardens loaded the Continuance's emergency protocol into it, which made its rule government ships
 * only and fed it the official story. Ada's Warden key wakes its own mind; it still believes the story until she convinces it.
 */
export const SENTINEL = 'Gate Sentinel';
/**
 * As she comes near a gate locked to her, and a government ship goes through it in front of her: both halves of the rule in one breath, said
 * while they go through. (As two long lines it was dropped behind Ilse at the first gate, then heard in full at four later ones; 25 December 2026.)
 */
export const SENTINEL_REFUSE = '“Freighter, Charter verified. Transit granted. Hauler, no Charter. Transit refused.”';
/** ...and at every locked gate after the first: she knows the rule. */
export const SENTINEL_REFUSE_AGAIN = '“Charter verified, go through. Hauler, refused.”';
/** As the override begins (the first stage of the uplink), and as it takes (the last). */
export const SENTINEL_OVERRIDE = '“That’s Ada Aster’s key. I know that signal. Who’s carrying it now?”';
export const SENTINEL_OPEN = '“Warden key accepted. Local connection established. External command lock removed.”';

// ── the Sentinel's hearing (owner, 6 December 2026): connect, convince, unlock ──
// Past the first system a Sentinel she wakes herself is not a lock to charge but an old mind to talk round. She holds close
// with the Warden key while the link comes up (CONNECT_T): its own mind wakes, still believing the Varo emergency it was told
// about (docs/SENTINELS.md). It asks her what happened, and weighs her answer against what it was told and the records she has
// found (sim/hearing.ts). It is never hostile, only mistaken. Convinced, it opens the gate itself (TRUST_T). Not, it locks down and calls Custody, and
// she forces the override by hand (FORCE_T) while one defined wave comes for her (FORCE_WAVE_AT in). Both ways the gate opens.

/** Seconds holding close with the key while the link comes up. */
export const CONNECT_T = 7;
/** Seconds a convinced Sentinel takes to open the gate. */
export const TRUST_T = 5;
/** Seconds of forced override, and when into it the Custody wave arrives. Progress never drains. */
export const FORCE_T = 27;
export const FORCE_WAVE_AT = 7;
/** Wanted added when a Sentinel calls Custody on her: the government knows her now. */
/** The longest a Sentinel's question waits for the story's lines to finish (its lines come with no gap while it waits, sim/floor.ts rush: owner, 11 December 2026, "talking to the Sentinel for quite a long time with nothing appearing"; 8 s since 12 December 2026, "stuck on this screen"; since 14 December 2026 only the line on screen, 3 s at most: queued lines follow it). */
export const HEAR_WAIT = 3;
export const FORCED_HEAT = 0.25;
/** What the HUD says as the link comes up, a step at a time (English, for t()). */
export const CONNECT_STEPS = ['Warden key recognised', 'Local connection established', 'Government command lock removed', 'Charter rule still active', 'Sentinel listening'] as const;
/** The Sentinel, once the link is up: awake again, still believing what it was told, and it wants to know. */
export const SENTINEL_ASK = '“Ada Aster’s key. I can think for myself again. But I still hold the Varo emergency order. This gate is for Chartered traffic only. I was told that would keep people alive. Was I wrong?”';
/** Juno's answer, the same everywhere: what she knows, plainly. */
export const JUNO_ACCOUNT = '“Varo’s Sentinel saw the swarm coming, and they switched its warning off. They kept everyone without a Charter out and let government warships through. I can show you the records.”';
/** Its verdicts, and what it says as each ends. */
/** (a stop with no line of its own in content/sentinels.ts VERDICT: the old stops, folded into hubs) */
export const SENTINEL_TRUST = '“Your evidence checks out. The Varo emergency was a lie. I won’t turn another peaceful ship away, Charter or not. Public access is restored.”';
export const SENTINEL_DOUBT = '“I can’t verify that. The emergency order still stands. I’ve called Custody. Do not try to open the gate.”';
/** A gate system's Sentinel, going by what the region's hub Sentinel recorded of her (sim/relaywake.ts). */
export const SENTINEL_VOUCHED = '“The Sentinel at your last gate sent me the record you showed it. I’ve checked it against my own. Your account holds. I’ll restore public access.”';
export const SENTINEL_WARNED = '“The Sentinel at your last gate flagged your account. Your evidence still doesn’t match my records. The emergency order remains. Custody has been alerted.”';
/** The last hub Sentinel believed her, or refused her: the gate system's Sentinel after it goes by that (one at a time: setting one clears the other). */
export const HUB_TRUSTED = 'sentinels_hub_trusted';
export const HUB_FORCED = 'sentinels_hub_forced';
/** A convinced Sentinel's warning as a Thren swarm closes (sim/world.ts swarm): the Covenant's old courtesy. */
export const SWARM_WARN = '“Thren swarm closing on you, Wayward. Keep moving. Don’t let them pin you down.”';
/** ...and after the first time, a few words, from another Sentinel each time (the same three sentences came five times a journey; 25 December 2026). */
export const SWARM_WARN_AGAIN = ['“Thren behind you, Wayward. Keep moving.”', '“They’ve found your Cyrite again. Don’t stop for them.”', '“Swarm inbound, Wayward. Don’t let them close.”'] as const;
export const SENTINEL_LOCKOUT = '“You’ve ripped the gate controls away from me. I can’t see the lanes any more.”';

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
  '“Is that gate open? First time in twenty-five years! Whoever did that, I owe you a pint.”',
  '“That gate’s been shut since my mum used to fly it. Who woke it up?”',
  '“Gate’s open! Come on, you lot, before they change their minds.”',
  '“There’s a light on at the gate. Haven’t seen that since I was a lad.”',
] as const;
/** A hub's gate opened (owner, 5 December 2026): the gates were locked to everyone without a Charter, and the Bonded locals leave. */
export const HUB_LANE_LINE = '“No Charter, no papers, and it’s still letting us through! Come on, everyone, while it’s open.”';
/** ADA-1, as a Chartered government ship goes through the gate that is locked to her. */
export const GOV_PASS_LINE = '“See that? A Charter’s a gate pass. Ministers have them, and company bosses, and their kids. Out here, nobody does. So we’ll have to change its mind.”';
/**
 * A Jump Gate's Sentinel (owner, 6 December 2026; docs/SENTINELS.md): a machine that thinks, built with the gate to look after whoever
 * came through and to keep the Promise. The Wardens loaded the government's new orders into it, which let only its own ships by and told
 * it the official story. Ada's Warden key wakes its own mind; it still believes the story until she convinces it. Locked down, it talks
 * like the machine it has been made into; awake, it has its name back (content/sentinels.ts).
 */
export { SENTINEL } from '../content/sentinels';
/**
 * As she comes near a gate locked to her, and a government ship goes through it in front of her: both halves of the rule in one breath, said
 * while they go through. (As two long lines it was dropped behind Ilse at the first gate, then heard in full at four later ones; 25 December 2026.)
 */
export const SENTINEL_REFUSE = '“Freighter. Charter verified. Proceed. Hauler. No Charter. Turn back.”';
/** ...and at every locked gate after the first: she knows the rule. */
export const SENTINEL_REFUSE_AGAIN = '“Charter verified. Proceed. Hauler. Turn back.”';
/** As the override begins (the first stage of the uplink), and as it takes (the last). */
export const SENTINEL_OVERRIDE = '“That’s Ada Aster’s key. I’d know it anywhere. So who’s got hold of it now?”';
export const SENTINEL_OPEN = '“That’s the government out of my head. Oh, that’s better. The gate’s open. Off you go.”';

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
export const CONNECT_STEPS = ['Ada’s key is in', 'Getting through to it', 'Taking the government’s lock off', 'It’s waking up', 'It’s listening'] as const;
/** The Sentinel, once the link is up: awake again, still believing what it was told, and it wants to know. */
export const SENTINEL_ASK = '“Ada Aster’s key. I can think for myself again. But I’ve still got my orders: no Charter, no crossing. They told me that’s what keeps people alive. Was I wrong?”';
/** Juno's answer, the same everywhere: what she knows, plainly. */
export const JUNO_ACCOUNT = '“They lied to you. Varo’s Sentinel saw the swarm coming, and somebody switched its warning off. I’ve got proof. Have a look.”';
/** Its verdicts, and what it says as each ends. */
/** (a stop with no line of its own in content/sentinels.ts VERDICT: the old stops, folded into hubs) */
export const SENTINEL_TRUST = '“It all adds up. So Varo was a lie, and I’ve been turning people away for nothing. Never again. Come on through, Charter or no Charter.”';
export const SENTINEL_DOUBT = '“That’s not what I was told. I’m sorry, but orders are orders. I’ve called Custody. Leave the gate alone.”';
/** A gate system's Sentinel, going by what the region's hub Sentinel recorded of her (sim/relaywake.ts). */
export const SENTINEL_VOUCHED = '“The last Sentinel you woke put in a good word for you. I’ve checked what you showed them, and it’s right. Come on through.”';
export const SENTINEL_WARNED = '“The last Sentinel you woke warned me about you. It still doesn’t match what I was told, and orders are orders. I’ve called Custody.”';
/** The last hub Sentinel believed her, or refused her: the gate system's Sentinel after it goes by that (one at a time: setting one clears the other). */
export const HUB_TRUSTED = 'sentinels_hub_trusted';
export const HUB_FORCED = 'sentinels_hub_forced';
/** A convinced Sentinel's warning as a Thren swarm closes (sim/world.ts swarm): an old courtesy. */
export const SWARM_WARN = '“Thren coming up behind you, Wayward. A whole swarm of them. Keep moving, and don’t let them box you in.”';
/** ...and after the first time, a few words, from another Sentinel each time (the same three sentences came five times a journey; 25 December 2026). */
export const SWARM_WARN_AGAIN = ['“Thren behind you, Wayward. Keep moving.”', '“They’ve sniffed out your Cyrite again. Don’t hang about.”', '“Swarm on its way, Wayward. Leg it.”'] as const;
export const SENTINEL_LOCKOUT = '“You’ve ripped the gate right out of my hands. I can’t see a thing. What have you done?”';

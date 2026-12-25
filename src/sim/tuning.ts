// Flight constants, in the original game's units, converted at the boundary.
//
// The original measured distance in pixels and time in 60Hz frames. Our
// simulation step is exactly one of those frames, so a per-frame number ports
// as a per-step number unchanged. Only distance converts: one world unit is
// ten of the original's pixels.

/** World units per original pixel. */
export const PX = 0.1;
/** The original's frame rate; one simulation step is one original frame. */
export const HZ = 60;

/** Base turn rate, radians per step (3.6 rad/s). */
export const ROT_SPEED = 0.06;
/** Base thrust, px/frame added per frame at full throttle. */
export const THRUST = 0.155;
/** Of the slide grip removes, the share that comes back as forward speed. */
export const GRIP_CARVE = 0.6;
/**
 * Drag kept per step off the throttle. Lighter than the hull's own (which
 * sets the top speed under thrust), so letting go carries the ship on for a
 * second and a half instead of stopping it dead: it flies like a ship.
 */
export const COAST_DRAG = 0.974;

/** The helm eases in at this rate per second, so a tap nudges and a hold turns. */
export const HELM_EASE = 8;
/** A stick steers once pushed this far. */
export const AIM_DEAD = 0.18;
/** A stick throttles from this far out... */
export const THROTTLE_FROM = 0.3;
/** ...reaching full throttle this much further out. */
export const THROTTLE_SPAN = 0.55;

// ── the barrel roll ───────────────────────────────────────────────────────
// New in the 3D game: the one move that uses the third dimension. A full roll
// with a sideways kick, so it is a dodge, and a short window in which nothing
// can hit you. The kick scales with the hull's top speed, and the hull's own
// drag decides how far the slide carries: grip lets go for the roll, so it
// is a real sidestep of a few ship lengths.
export const ROLL_TIME = 0.45;
export const ROLL_COOLDOWN = 1.0;
export const ROLL_IFRAMES = 0.35;
/** Sideways kick as a fraction of the hull's top speed. */
export const ROLL_KICK = 0.5;

// ── the break ─────────────────────────────────────────────────────────────
// Break and reverse: a half-second loop over the top that swings the nose 180 degrees
// while the ship keeps most of its speed, so it slides on away backwards with
// the guns facing the chaser. Helm and throttle are locked until it ends and
// there is no invulnerability: it is a committed turn, not a dodge.
export const BREAK_TIME = 0.5;
/** Seconds from the start of one break to the next. */
export const BREAK_COOLDOWN = 2.2;
/** Share of the speed still carried at the end of a break. */
export const BREAK_KEEP = 0.62;

// ── the ship ──────────────────────────────────────────────────────────────
/** Collision radius: the original's 9px. */
export const SHIP_R = 9 * PX;
/** Grace after a hit, and after a hull breach. The original's INVULN and RESPAWN_INVULN. */
export const HIT_GRACE = 1.1;
export const BREACH_GRACE = 2.2;

// ── lasers (button 1) ────────────────────────────────────────────────────
// The original fired by itself. Here the player pulls the trigger, so the
// limit is a bank of energy that refills all the time: a full bank fires
// four lances a second, and a held trigger drains it over about five
// seconds down to the two a second the refill keeps up. The bank never
// stops the guns, so holding fire always fires.
/** Seconds between shots. */
export const SHOT_COOLDOWN = 0.25;
/** Lance speed and life: 95 units/s for 1.1s, about 100 units of reach. */
export const BOLT_SPEED = 95;
export const BOLT_LIFE = 1.1;
export const BOLT_DAMAGE = 1.4;
/**
 * The gunnery computer: steering stays on the plane, so a lance fired with a
 * hull inside this cone (radians either side of the nose, widened by the
 * target's size) is lifted or dropped onto the target's altitude.
 */
export const BOLT_ELEVATE_CONE = 0.14;
/**
 * Aim assist: a lance fired with a hull within this many radians of the nose
 * (widened by its size) is bent toward it, by ASSIST_PULL of the gap.
 */
export const BOLT_ASSIST_CONE = 0.12;
export const BOLT_ASSIST_PULL = 0.7;
/** Laser bank: energy per shot, and refill per second. */
export const BANK_MAX = 100;
export const BANK_SHOT = 9;
export const BANK_REFILL = 18;

// ── torpedoes (button 2) ───────────────────────────────────────────
// Heavy ordnance: launched slow, they light their motor and accelerate onto
// the target, then go off in a big blast. Three in the rack, each reloading
// in the original's 3.4s. The seeker reaches far enough to lock a hull that
// is still on its approach.
export const TORP_SPEED = 16;
export const TORP_ACCEL = 75;
export const TORP_MAX = 64;
export const TORP_TURN = 3.4;
export const TORP_SEEK = 95;
export const TORP_FUSE = 1.5;
export const TORP_BLAST = 9;
export const TORP_DAMAGE = 6;
export const TORP_RELOAD = 3.4;
/** Seconds between two torpedoes from a full rack. */
export const TORP_SPACING = 0.45;
/** Half-angle of the cone a torpedo looks for a target in, radians. */
export const TORP_CONE = 1.1;

// ── the field ─────────────────────────────────────────────────────────────
/** Rock radii by size: large, medium, small. */
export const ROCK_R = [3.2, 1.9, 1.05] as const;
export const ROCK_HP = [4, 2, 1] as const;
/** The Story's rock is tougher by this much: mining it with the lasers takes a few seconds, as the old cutting beam did. */
export const MINE_HP = 1.5;
/** And the Krail a mined rock gives, over what a rock gave when the cutting beam took it (a broken rock used to split, and every piece rolled for Krail). */
export const MINE_KRAIL = 1.4;
/** Share of its hull a hull loses driving into rock at its full dash: the light ones break, the heavy ones are slowed more than hurt. */
/** The push a blow gives a rock (drift change is this over the rock's radius squared, so large rock barely moves). */
export const ROCK_PUSH = { laser: 1.3, blast: 8 } as const;

export const ROCK_BUMP = { light: 0.3, cruiser: 0.14 } as const;
/** Points per rock, the classic arcade ladder: the smaller, the more. */
export const ROCK_POINTS = [20, 50, 100] as const;
/** How many large rocks' worth of field to keep around the ship. */
export const FIELD_TARGET = 34;
/** The field tiles in a square this wide around the ship. */
export const FIELD_BAND = 240;

// ── bulwarks ──────────────────────────────────────────────────────────────
// Massive asteroids. They stop fire from both sides, they hurt to fly into,
// and the heavier enemy hulls hide behind them. They can be broken, but it
// takes a long time on guns: the smallest holds as much as 25 large rocks.
// A broken one bursts into a ring of debris, and the sky grows a new one
// out in the fog a while after.
export const BULWARK_COUNT = 5;
export const BULWARK_R = [7, 12] as const;
/** Hit points at the smallest and the largest radius. */
export const BULWARK_HP = [100, 170] as const;
/** Debris at the smallest and the largest radius: large, medium and small rock. */
export const BULWARK_DEBRIS = { min: [1, 4, 5], max: [2, 5, 7] } as const;
export const BULWARK_POINTS = 400;
/** Seconds after one breaks before a new one drifts in. */
export const BULWARK_RESTOCK = 25;

// ── the run ───────────────────────────────────────────────────────────────
/** Seconds the wreck drifts before the run report: long enough to see her go, short enough not to feel like loading (was 1.8; 2026-11-27). */
export const DYING = 1.2;

// The kill chain: score only. Each hull kill inside the window adds one;
// breaking rock keeps it alive without adding. Every five is another 25%.
export const CHAIN_WINDOW = 3.2;
export const chainMult = (n: number) => 1 + Math.min(3, Math.floor(n / 5) * 0.25);

export const SCORE_PER_SECOND = 8;
export const SCORE_PER_CRYSTAL = 3;

// Hull repairs are meant to be rare: a small chance from a kill, never more
// than one every REPAIR_GAP seconds, never on a full hull, and one from each
// capital ship killed.
export const REPAIR_CHANCE = 0.06;
export const REPAIR_CHANCE_ELITE = 0.1;
export const REPAIR_GAP = 35;
// ── the shield ───────────────────────────────────────────────────────────
// Every ship flies with one. It is a meter, not a count: a hit takes a whole
// charge, and once the ship has gone SHIELD_DELAY seconds without damage the
// meter fills again, a charge every SHIELD_RECHARGE seconds. So pulling out
// of a fight builds it back up, and pressing on with it down costs plate.
export const SHIELD_MAX = 1;
export const SHIELD_RECHARGE = 10;
export const SHIELD_DELAY = 5;
/** Grace after a shield absorbs a hit: shorter than a plate's, so one charge never eats a volley. */
export const SHIELD_GRACE = 0.7;

/** Boosters (sim/pickups.ts): the first an ordinary hull may carry, the chance of one per kill, the gap between two. */
export const BOOST_FIRST = 40;
export const BOOST_CHANCE = 0.05;
export const BOOST_GAP = 30;

/**
 * The Arcade pays for fighting, not mining: a dead hull (and a capital ship) leaves this many times the Krail,
 * and rock a little less, so a refit comes out of the wrecks (sim/world.ts `salvage`, `income`).
 */
export const ARCADE_BOUNTY = 2.5;
export const ARCADE_ROCK = 0.85;

/** Surge core: the window a kill keeps the surge alive, and the damage each stacked kill adds. */
export const SURGE = { window: 6, damage: 0.08 } as const;
/** Deflectors: how far round the ship rock drifts away, how hard it is eased, and the most outward speed it is given (units a second). */
export const DEFLECT = { reach: 8, push: 10, drift: 5 } as const;
/** Singularity warhead: how long its well lasts, how far it reaches past the blast and how hard it drags. */
export const WELL = { life: 2.4, reach: 2.2, pull: 26 } as const;
/** Chain lances: how far a lance looks for the next hull, and how much of its damage it keeps. */
export const CHAIN = { reach: 24, keep: 0.75 } as const;
/** Blowout panels: how far the blast reaches, its damage, the shove (units a second) and how long the hulls it hits lose their aim. */
export const BLOWOUT = { reach: 16, damage: 8, push: 22, blind: 3 } as const;
/** Salvage frame: kills to mend one plate. */
export const KILL_MEND = 6;
/** Scrambler: its reach, and how far a jammed shot is thrown off its line (radians either way). */
export const JAM = { reach: 32, spread: 0.4 } as const;
/** Decoy drone: how long a roll's decoy lasts, and how far from it a hull will take it for the ship. */
export const DECOY = { life: 3, reach: 45 } as const;
/** Last ditch: on the last plate, every weapon's damage and the laser's rate of fire. */
export const LAST_DITCH = { damage: 1.4, rate: 1.33 } as const;

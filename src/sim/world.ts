import { FIRST_USE } from '../content/parts';
import { UPGRADE, UPGRADES } from '../content/upgrades';
import { DEFAULT_SURVIVAL, SURVIVAL, type Survival, type SurvivalId } from '../content/survival';
import type { Hull } from '../content/hulls';
import type { InputFrame } from '../input/types';
import {
  arcTargets, burnAt, chainMines, CHAIN_CLOUD, GRAVITY_PULL, laySystems, newSystems, plasmaRing, stepBurns, stepMines,
  type Mine, type Reachable, type Systems,
} from './arsenal';
import { Command, JUMP_KRAIL, JUMP_SCORE, bossBounty, type Boss, type Strike, type Telegraph } from './bosses';
import { CAPTAIN_BY_ID, captainCard, captainShips, form, turnsAway, type Report } from './captains';
import { LAST_CALL, OFFER_AT, PARLEY_AT } from '../content/calloway';
import { CHATTER, type Moment } from '../content/chatter';
import { Desk, DESK, HUSH, type Busy } from './desk';
import { Floor, FLOOR } from './floor';
import { HUNGRY_FEED, chorusRate, LOUD_FILL, LOUD_KNOT, LOUD_MAX, LOUD_QUIET_RATE, LOUD_STILL, STARVED, JAM_CYCLE, JAM_QUIET, JAM_STRIKE, HUNTED_RATE, SPLIT_MASTS, ADRIFT_A, ADRIFT_B, ADRIFT_LOOP, ADRIFT_OUT, BURIED_HP, BURIED_R, GIVEN_FLAG, GIVEN_R, GUARD_HOLD, GUARD_WAKE, GUARDS, SENTINEL, SENTINEL_REFUSE, SWARM_WARN, SWARM_WARN_AGAIN, THREN_FIRST, stepUplink, uplinkWave, UPLINK_R } from './uplink';
import { Script, type Output } from './script';
import { derive, SIG_CLUES, relaysLit, relayFlag, wardenRelays } from './evidence';
import { GATES, ON_ROAD, REACH_RELAYS } from '../content/road';
import { ASK_CLOCK_HEAT, HUBS_FLAG, CUTTER_SECS, HUB_PORT_REACH, MEET_NEAR, meetAt, PORT_OPENS, poiFlag, spotAt, type HubDef, type HubNeed } from '../content/hubs';
import { favourOf, type Favour } from '../content/favours';
import { debtLeft } from './threads';
import { GHOST_AFTER, GHOST_STOP, spawnGhost, stepGhost, type Ghost } from './ghost';
import { DAY_SECONDS, halfDays } from './hunt';
import { SCRIPT } from '../content/script';

const SCRIPT_BY_ID = new Map(SCRIPT.map((r) => [r.id, r]));
/** Units at which a Thren hull counts as met (World.meetThren): close enough to see on screen. */
const THREN_SIGHT = 420;
const THREN_MET = 'thren_met', THREN_SIGHTED = 'thren_sighted';
/** Past the Tollgate the Promise bars the convoys' armed escorts (content/script/arrivals.ts tg_cost): the gap between Thren swarms shrinks to this share. */
export const ESCORTS_BARRED = 0.85;
/** Seconds after a "Ada’s key works" notice in which the gate's own "Jump Gate open" is not said again. */
const KEY_TOLD = 20;
/** Seconds the ring waits after a card is answered in it, so a beat that follows that answer opens here and not a system later. */
const RING_BEAT = 0.25;
/** Seconds into a line before it counts as heard (World.rowHeard). */
const HEARD = 2;
/** Seconds a story place waits for its line to go out at the most (World.rowHeard): then it goes ahead without it. */
const CUE_GRACE = 3;
import { TRAVEL, TRAVEL_GAP, TRAVEL_SPEED, travelFlag } from '../content/travel';
import { ADA, CERRO_BEATS, CORE_MET, OPENING_AT, SAM_BEAT, STORY_AT, WAKE_BEAT } from '../content/story';
import { RESTING } from '../content/script/core';
import { askLine } from './ask';
import { BERTHS, berthFlag, berthLines, boatPlace, hostName, type BerthDef } from '../content/berths';
import { ECHOES, echoFlag } from '../content/echoes';
import { HELD_FLAG } from '../content/capture';
import { echoPoses, type EchoPlay, type EchoPose } from './echo';
import { CHAPTERS, chapterFlag, chapterView, type ChapterView, type PageView } from '../content/chapters';
import { memoryAt, memoryFlag, memoryView } from '../content/memories';
import { GATE_SHIPS } from '../content/legs';
import { wallView } from './wall';
import type { RegionSet } from '../content/regions';
import { ledgerFor, type LedgerRow } from './contract';
import { APPROACH, JUMP_T, BLOCKADE_AT, BLOCKADE_HP, CAPITAL_CYRITE, CAPITAL_KRAIL, CAPITAL_SUPPLIES, ROCK_KRAIL, WRECK_KRAIL, DOCK_COOL, DOCK_TIME, HEAT_CLOCK, HEAT_MINE, MINE_WORK, rockTake, TORP_YIELD, HEAT_KILL, HEAT_KILL_CUSTODY, HEAT_RATE, QUIET_COOL, JUMP_COST, PATCH_COST, PATCH_QUIET, PATCH_TIME, SPOOL, SPOOL_RUN, SPOOL_KNOCK, JAM_SPOOL, SWARM_WEAVER, SWARM_DRAWN, THREN_JAM, swarmGap, swarmSize, type Waypoint, TANK_MAX, newBreakout, pickPursuer, pursuitCap, CHASE_LANE, CHASE_FIRST, chaseCap, chaseGap, chaseHull, chaseLabel, pursuitElite, pursuitInterval, rockYield, DOCK_SPEED, YARD_CLEAR, relayOf, relayKey, laneBack, RELAY_MARK_R, SAFE_R, SAFE_HOLD, HOLD_MAX, holdMax, ROLL_SECRET, SUPPLIES_MAX, LOW_SUPPLIES, EMPTY_STORES, HOME, places, type Breakout, type Carry, type Paid, type Mode, type SortieDef, type SortieResult } from './breakout';
import {
  CARD_BY_ID, COMMS_FIRST, PORT_CALL, RADIO_GAP, SLOW, amount, condOk, openCard, pickCard, refresh, resolve, said, theirStrength, weightOf, yourStrength, type CardDef, type Ctx, type JobDef, type Open,
  type Outcome, type Standing,
} from './comms';
import { computeStats, identity, type Levels } from './build';
import { flightControls, type FlightControls } from './controls';
import { ARCADE_EDGE, STORY_EDGE, EVENT_FIRST, eventGap, NO_MODS, pressure, threatened, type Mods, type Pressure } from './director';
import { SITUATION_BY_ID } from '../content/situations';
import { Stage, makeStage, type StageResult } from './stage';
import { JobBoard, jobGround, type Post } from './postings';
import { ROAD_POSTINGS } from '../content/postings';
import { sentinelFrom } from '../content/sentinels';
import { awakeSentinels } from './sofar';
import { lockLifted, painted, paintDue, YARD_ZAP, YARD_REBOOT, YARD_OUT_AT, YARD_AUTO_END, YARD_DARK, YARD_BOOT, YARD_TITLE_AT, PAINTED, RENAMED, PAINTER, STOLEN, STOLEN_NOTICE, SAM_RELAY, NED_AT, NED_FOUND, PARTITION, WAKE_AFTER_NED } from './postjump';
import { HOLD_R, RECOVERY_CONTROLS, RECOVERY_T, SAM_CALL_R, recovering, recoveryStep } from './recovery';
import { Traffic, trafficPlan } from './traffic';
import { RelayWake } from './relaywake';
import { Residents } from './residents';
import { Feats } from './feats';
import { HUB_SIGHT, Raids, layExpanse } from './expanse';
import { Cordon } from './cordon';
import { Standoff } from './standoff';
import { Gathering, TALK_R } from './gathering';
import { CALLOWAY_DONE, ROLL_CALLED } from '../content/friends';
import { BUSY_R, CRANE_KEEP, CRANE_PULL, CRANE_R, FLAK_DAMAGE, FLAK_EVERY, FLAK_EVERY_ALERT, FLAK_R, SiteBrain, type Mood } from './site';
import { LOOSE } from './pickups';
import { Barge, bargeBerth } from './barge';
import { Gantry, gantryBerth } from './gantry';
import { ThrenSeed, seedBerth, seedLine, SEED_CYRITE, SEED_PARTS } from './thrseed';
import { livingOf } from './living';
import { FIELD_DOWN, GATE_OPEN, PATIENCE, PATIENCE_AT, PATIENCE_NEAR, REBOOTING, type NarrowsState } from './narrows';
import { PATIENCE_STOPS, sendPatience, spawnPatience, standAside, stepPatience, type Watcher } from './patience';
import { BUMP_QUIET, BUMP_SPEED, solidsOf, type Solid } from './solids';
/** The share of a rock's radius the ship collides with (see `collide`). */
const ROCK_SOLID = 1;
import { Den, denBerth, DEN_ALONG, DEN_BOUNTY, DEN_CLEAR, DEN_CYRITE, DEN_HP, DEN_ID, DEN_OFF, DEN_PARTS, DEN_R } from './den';
import { Market, marketBerth } from './market';
import { CALLS_AWAY, calmWeights, live, pickEncounter, standDown, startEncounter, stepEncounter, wakeEncounter, wellPull, type Encounter, type EncounterHost, type EncounterId } from './encounters';
import { FEATURES, metFlag } from '../content/features';
import {
  ALIEN_FIRST, ARCADE_OPENING, ALIEN_TYPES, BEAM_LEN, BEAM_W, BORG_ADAPT, CULL, ELITE_BLAST_DAMAGE, ELITES, FACTION_TRAITS, SPAWN_FAR, SPAWN_NEAR, SQUADS, VARIANTS,
  WEB_R, alienBonus, alienFire, alienLabel, beamLive, cloaked, leave, moveAlien, moveShots, pickElite, pickVariant, provoke, rayDist,
  spawnAlien, stepBeam, stepWebs, type Alien, type Arena, type EliteId, type Faction, type Shot, type Web,
} from './enemies';
import type { BlastKind, GameEvent, PowerKind } from './events';
import { CHITS_PER_CYRITE, cy, fluidPrice, refine, tankFor } from './purse';
import { CHARTER_TAG } from './charter';
import { beginFirstDock, PATCH_SEEN, TAUGHT, type FirstDock } from './firstdock';
import { newTutor, settleAtBay, skipTutor, stepOf, stepTutor, LESSON_NODE, type Tutor } from './tutor';
import { Field, ROCK_KINDS, VOLATILE_BLAST, VOLATILE_DAMAGE, type Bulwark, type Rock } from './field';
import { Ids, newId, useIds } from './ids';
import { CELL, dropCrystals, dropItem, POWERS, POWER_STOCK, POWER_STOCK_MAX, POWER_TIME, STOCKED, stepPickups, YIELD_BLAST, YIELD_DAMAGE, type CellSource, type Pickup, type PickupKind } from './pickups';
import { Rng } from './rng';
import { laySortie, type Laid } from './sites';
import { claimPatience, coverRate, easeSky, stealthOf } from './rules';
import { t as tr } from '../i18n';
import { CALM, reports, weightAt, Space, type Influence, type Report as Condition } from './space';
import { newRun, TIMELINE, type RunStats, type ScoreSource, type Weapon } from './run';
import { drifting, newShip, stepShip, topSpeed, type ShipState } from './ship';
import { BASE, flightHull, type Stats } from './stats';
import {
  BREACH_GRACE, CHAIN_WINDOW, DYING, PX, BOOST_FIRST, BOOST_CHANCE, ARCADE_BOUNTY, ARCADE_ROCK, BOOST_GAP, REPAIR_CHANCE,
  REPAIR_CHANCE_ELITE, REPAIR_GAP, BULWARK_POINTS, MINE_HP, MINE_KRAIL, ROCK_BUMP, ROCK_POINTS, ROCK_PUSH, SCORE_PER_CRYSTAL, SCORE_PER_SECOND, SHIELD_GRACE, SHIP_R, TORP_FUSE, chainMult, CHAIN, DEFLECT, SURGE, WELL,
  BULWARK_COUNT, BLOWOUT, DECOY, JAM, LAST_DITCH,
} from './tuning';
import { SCRAP_PRICE, type Prices } from '../content/systems';
import { ARCADE_PRICE } from '../content/web';
import { blockOf, install as bayInstall, quickPicks, stockLevels, type BayCtx, type Block } from './bay';
import { feelBudgets, overloaded, weightFuel } from './budgets';
import { PressureWatch } from './pressure';
import { guideTarget } from './guide';
import { arrived, autoControls, handsOn, newAutoMemo, type AutoGoal } from './autopilot';
import type { Obstacle } from './recovery';
import { arrival, between, newPace, PACING, patrolStart, pickApproach, waveSize, type Approach, type Pace } from './pacing';
import { planStop, type Stop } from './stop';
import { reasonOf, type Advice } from './advice';
import { voiceId, voiceText } from './voice';
import { hurtMend, newMend, SELF_REPAIR, stepMend, type Mend } from './repair';
import { discounted, effects, type Effects } from './modules';
import { Pack } from './tactics';
import { scarsOf, type Scars } from './scars';
import { ALONGSIDE, alongside, besideMeet, BOAT_FROM, DOCK_MISSED, fixedPlace, GONE_BY, handed, STATION, livePlace, meets, placeAt, placeDone, PLACE_CLEAR, stepHanded, stepMeet, stepPlace, stopPlaces, trailAt, ESCORT_STAY, stepLeave, type Mover, type PlaceLook, type SpentPlace, type StoryPlaceDef } from './places';
import { STORY_PLACES } from '../content/script/places';
import {
  acquire, fireWeapons, launchTorpedo, moveBolts, moveTorpedoes, newArms, type Arms, type Bolt, type FireMods, type Target, type Targets, type Torpedo,
} from './weapons';
import { datan2, dcos, dexp, dhypot, dsin } from '../core/dmath';

// The simulation's root. It never touches Three.js, so it can run headless.
// Conventions: the ship flies on the XZ plane (y = 0), heading 0 faces +X and
// PI/2 faces -Z ("up" on screen), headings are never wrapped. Enemies, their
// fire and the player's fire move in 3D; rock and bulwarks sit on the plane.
//
// A run is a loop: fly, fight, collect krail, refit in the bay, face harder
// sky, meet capital ships, and in the end lose the hull. The world pauses
// itself at the decisions a run asks for, a hail ('hail': engage or evade), a comms card
// in the Breakout ('comms': the card in `comms`; an ambush slows the world
// instead of stopping it), a dock ('dock'), a talk alongside with whoever was to
// meet her at a dock she flew past ('meet'), the refit bay ('bay': the Story
// mode's player opens it, the arcade's opens by itself once a price of Krail
// is aboard; sim/bay.ts says what can be fitted), and at the end ('over': the
// record in `run`). The app answers with answerHail(), answer(), the port's calls, berthSeen(), install() and closeBay(), and
// restart(); the scripted pilot calls the same.

export type Phase = 'play' | 'hail' | 'comms' | 'dock' | 'meet' | 'bay' | 'over';
/** What the port sells. */
export type PortItem = 'plate' | 'supplies' | 'fuel';

export interface WorldOptions {
  /** Upgrade, event and modifier ids opened by long-term progression. */
  unlocked?: Iterable<string>;
  /** The survival mode (content/survival.ts); a sortie's own (SortieDef.survival) when not given, else the baseline. */
  survival?: SurvivalId;
  /** The Breakout (a destination, a pursuit, the cutter and the hold) or the endless arcade run. Arcade unless asked. */
  mode?: Mode;
  /** The system to fly, in the Breakout mode (Cerro unless given), and what the ship brings into it from the last. */
  sortie?: SortieDef;
  carry?: Carry | null;
  /** The shared world's expanses and features (sim/space.ts): off until stage 3 of docs/ENVIRONMENT.md turns it on. */
  space?: boolean;
  /** The review world (docs/REVIEW.md): a ship that cannot be hurt, in a gallery that holds still. src/review/ lays the exhibits. */
  review?: boolean;
}

/** What the review world adds to a World: capital ships on show (the command only ever holds the one in the fight), and the places' gate and depot. */
export interface ReviewState {
  bosses: Boss[];
  bk: Breakout | null;
}

/** Ten rolls pay out; a roll counts if the last was no more than this many seconds ago (a roll takes 0.45 s, its cooldown is 1). */
export const ROLL_CHAIN = 10;
export const ROLL_CHAIN_GAP = 2.5;
export const ROLL_CHAIN_PAY = 999999;
const IDLE: FlightControls = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false };
const BOSS_PLATES = 1;
/** Seconds the sky of a road system stays quiet after a chance event that would have called her off the story (sim/encounters.ts CALLS_AWAY). */
const AWAY_QUIET = 60;
/** How far (units) jamming throws the Jump Gate's mark at full noise. */
export const NAV_NOISE = 60;
/** Within this of the gate (units, 400 m) its mark holds still, and it wanders fully only past NAV_SETTLE + NAV_SETTLE_SPAN (1.6 km). */
export const NAV_SETTLE = 40;
const NAV_SETTLE_SPAN = 120;
/** The first dead gate is named once she comes within this range (units), and the flag that says she has. */
const DEAD_GATE_SEEN_R = 260;
const DEAD_GATE_SEEN = 'dead_gate_seen';
/** Seconds the HUD says a hit knocked the drive back. */
const SPOOL_KNOCK_SHOW = 2.5;

/** The ship's alert (World.alert): clear, yellow (observed) or red (targeted). */
export type Alert = 'clear' | 'yellow' | 'red';
/** A hostile hull this close (units) puts the ship on yellow alert: a little outside its guns' reach (FIRE_RANGE 70), well inside where hulls arrive. */
const WATCH_RANGE = 85;
/** Seconds between two "docking denied" calls while the ship waits at a port in a fight. */
const DENIED_EVERY = 6;
/** The depot shield: a fight this close to the depot (units) raises it, it holds this long after the fight (s), and the card shows while the ship is this far outside it (units). */
const SHIELD_FIGHT_R = 150;
const SHIELD_HOLD = 2.5;
const SHIELD_NEAR = 25;

/** The arcade's bay opens by itself after this long with the alert clear and a price of Krail aboard. */
export const BAY_QUIET = 2;

/** Seconds into a sortie before the system's place shows itself. */
export const PLACE_AT = 30;

/** Seconds a road gate holds a stop's main beats once the player is near it (the Narrows rule, #384, for every stop): the HUD counts it down, so the wait always has an end (owner, 14 November 2026). */
const GATE_HOLD = 90;
/** How long a gate whose relay is awake waits for a beat still owed (Ada's note on the wake), at most, before it opens. */
const LIT_HOLD = 10;
/** Seconds at most a hub system's job calls wait for her to meet its story. */
const HUB_CALL_WAIT = 120;
/** Seconds after she has met a hub's story before its job calls may ring. */
const HUB_CALL_AFTER = 30;
/** Seconds from her coming near a gate that waits on a call only waiting its turn, before it says it is holding (the HUD gate line says so all along). */
const CALL_QUIET = 20;
/** Units from the gate at which a hold is told and its clock starts: she is waiting at the gate, not only in the ring. */
const HOLD_NEAR = 900; // or 0.6 of a short lane, so the hold's clock never runs from the arrival
/** A hub's gate locked to her: within this of it (units), a government ship goes through it, from this far short of the ring; ADA-1 says what it means once a journey. */
const GOV_PASS_NEAR = 460;
const GOV_PASS_BACK = 230;
export const GOV_PASS_FLAG = 'gov_pass_seen';
/** She has had a Sentinel's first warning of a swarm. */
export const SWARM_TOLD = 'swarm_told';
/** The HUD timer's total for a gate that is opening. (The Slow Door's own three minutes are gone: owner, 28 November 2026.) */
const SLOW_DOOR = 180;

/** The intro's autopilot: her speed (units a second, about a third of full) and the circle she flies (units). */
const CRUISE_V = 13, CRUISE_R = 130;

/** Seconds into a hub system before a folded stop's job may take over from a sight with no call of its own (stepLaterJobs). */
const LATER_AFTER = 120;
/**
 * Room round a job's call in a hub (25 December 2026: at Yard Nine eight jobs rang, seven cards in three minutes): seconds after the last job
 * was over or turned down, seconds after any card, and a place's own job, which she has flown to, sooner than one that finds her. And none in
 * the mouth of an open gate: she is on her way out.
 */
const LATER_GAP = 45;
const LATER_CARD = 25;
const PLACE_GAP = 15;
/** ...and seconds a job's end has to itself before a card of the story's own opens, unless she has just earned it (Noor asked about the file on the tick her readings were in). */
const JOB_AIR = 8;
/** Units short of a story place, or of the next place her story needs, inside which no job rings: she is about to be told something else. */
const DOORSTEP = 120;
const NEXT_STEP = 300;
/** Units a dock's own job stands off the dock (sim/stage.ts), clear of its berth and its guns-cold ring. */
const DOCK_OFF = 170;

export class World implements EncounterHost {
  readonly rng: Rng;
  readonly ids = new Ids();
  readonly seed: number;
  ship: ShipState = newShip();
  /** The ship one step ago, for interpolation. */
  prev: ShipState = newShip();
  /** What the player has made of the ship, and the numbers that follow from it. */
  levels: Levels = {};
  stats: Stats;
  hull: Hull;
  plates: number;
  /** The shield meter, in charges (fractional while it fills), and seconds until it starts filling. */
  shields = 0;
  shieldT = 0;
  arms: Arms;
  field: Field;
  bolts: Bolt[] = [];
  torps: Torpedo[] = [];
  aliens: Alien[] = [];
  shots: Shot[] = [];
  webs: Web[] = [];
  /** The pack's plays: light hulls that attack together (sim/tactics.ts). */
  pack = new Pack();
  pickups: Pickup[] = [];
  sys: Systems = newSystems();
  tele: Telegraph[] = [];
  strikes: Strike[] = [];
  readonly command = new Command();
  encounter: Encounter | null = null;
  /** A place asleep in the sky while a chance event runs in front of it. */
  private parked: Encounter | null = null;
  /** The system's situation, played on the sector (sim/stage.ts). */
  stage: Stage | null = null;
  /** The place she set a course for on the Navigation screen (sim/nav.ts), or null: the story's objective. */
  navCourse: string | null = null;
  /** The job postings of the system's docks, and the one she has taken (sim/postings.ts). */
  jobBoard = new JobBoard();
  /** The autopilot (sim/autopilot.ts): a tap on the objective flies her toward it until she takes the helm or arrives. */
  autopilot = false;
  /** What the autopilot keeps between steps (sim/autopilot.ts): the course it chose. */
  private autoMemo = newAutoMemo();
  /**
   * A camera cut scene is playing (main.ts sets it from render/sector.ts: a jump's arrival, a gate or Sentinel waking). The owner,
   * 19 December 2026: under one the autopilot flies her toward the objective, so she is never left sitting still in a fight while
   * the camera looks away; the helm is hers again when the shot ends. The guns stay hers throughout. Headless pilots never set it.
   */
  cinematic = false;
  /** The cut scene switched the autopilot on (so it switches it off again at the end). */
  private sceneAuto = false;
  /** A hub system's places' jobs already met this sortie (the one on now is `stage`), and the places whose job has been dealt. */
  private stagesMet: StageResult[] = [];
  private areaJobsDealt = new Set<string>();
  /** A cordon across the lane, for a silent run (sim/cordon.ts). */
  cordon: Cordon | null = null;
  /** The patrol that tells her to stop, at the Scrapgate (sim/standoff.ts). */
  standoff: Standoff | null = null;
  /** Everyone she helped, come to the Threshold (sim/gathering.ts). */
  gathering: Gathering | null = null;
  /** The first system past Cerro's working traffic and the guards its dock sends (sim/traffic.ts). */
  traffic: Traffic | null = null;
  /** The mining system's refinery barge (sim/barge.ts), if it has one. */
  barge: Barge | null = null;
  /** A transit system's repair gantry (sim/gantry.ts), if it has one. */
  gantry: Gantry | null = null;
  /** A mining system's raider den (sim/den.ts), if it has one. */
  den: Den | null = null;
  /** A Thren sky's seed (sim/thrseed.ts), if it has one. */
  thrSeed: ThrenSeed | null = null;
  /** A Dust Traders system's market raft (sim/market.ts), if it has one. */
  market: Market | null = null;
  /** The target a torpedo launched now would lock, for the HUD. */
  lock: number | null = null;
  score = 0;
  best = 0;
  /** Seconds of simulated time, and seconds into the current run. */
  time = 0;
  runTime = 0;
  /** The expanses and features around the ship (null: off). */
  space: Space | null = null;
  private spaceOn = false;
  /** The named place the ship is inside (content/features.ts NAMED), if any; its flag `site:<id>` is set on entering. */
  siteHere: string | null = null;
  /** Where the system's place or job sits, and the feature it sits in (sim/sites.ts); null with no sky. */
  siteAt: Laid | null = null;
  private stormT = 2;
  private coreT = 1;
  /** What the place does to the ship now (sim/space.ts), and what to tell the player of it. */
  /** Seconds before the next "guns cold" cue inside a damping field. */
  private coldT = 0;
  /** Inside the port's ring, slow, and the port refusing the clamps because a fight is on. */
  dockHeld = false;
  /** The depot's shield is up: a fight is on, so nobody outside gets in and no enemy fire crosses it. Never up while the ship is inside the ring. */
  shield = false;
  /** How the port stands: calm, busy, alert or shut (sim/site.ts). The renderer and the scope read it. */
  readonly portSite = new SiteBrain();
  private shieldHold = 0;
  private deniedT = 0;
  air: Influence = { ...CALM, tint: [0, 0, 0], from: [] };
  conditions: Condition[] = [];
  private readonly there: Influence = { ...CALM, tint: [0, 0, 0], from: [] };
  /** Rocks and hulls broken this run. */
  kills = 0;
  /** The arcade's encounters: a wave on its way or being fought, or the quiet between (sim/pacing.ts). */
  pace: Pace = newPace(ARCADE_OPENING.first);
  /** The arcade's self-repair (sim/repair.ts). */
  mend: Mend = newMend();
  /** The arcade's bay: how long the alert has been clear in a quiet spell with a price aboard, and the quiet spell (`pace.n`) it last offered itself in. */
  private bayQuiet = 0;
  /** The Cyrite the arcade's bay waits for before it opens by itself again: a price past what was left unspent. */
  private bayFloor = 0;
  /** Times the bay has shut this run: each opening deals the Arcade picks a little differently (sim/bay.ts). */
  private bayDeal = 0;
  private bayShown: { ids: string[]; at: Record<string, number> } | null = null;
  private bayPassed: string[] = [];

  // the decisions, and the bay
  phase: Phase = 'play';
  /** Installs made in the bay (the journey's, in the Story mode). */
  refit = 0;
  /** The factions whose capital ship has been destroyed: their tech can be fitted. */
  techs = new Set<string>();

  // the chain, power-ups
  /** Seconds of the roll cloak (Office tech) left. */
  cloakT = 0;
  /** The decoy drone, left where a roll began: guns near it fire at it until `t` runs out. */
  decoy: { x: number; z: number; t: number } | null = null;
  /** Kills toward the Salvage frame's next plate. */
  private mendKills = 0;
  chain = 0;
  chainT = 0;
  powers: Record<PowerKind, number> = { shield: 0, rapid: 0, yield: 0, overdrive: 0 };

  alive = true;
  /** Hostiles that pressed close lately, fading (see step). */
  closePressed = 0;
  run: RunStats;
  readonly unlocked: Set<string>;
  /** Set in the review world only: nothing in it moves, hunts or hurts. */
  review: ReviewState | null = null;
  /** The survival mode this run plays in: every rule that differs between modes reads its row (content/survival.ts). */
  survival: Survival = SURVIVAL[DEFAULT_SURVIVAL];
  private mods: Mods = NO_MODS;
  private dying = 0;
  private dcUsed = false;
  private sinceHit = 0;
  private repairCd = 0;
  /** Seconds before an ordinary hull may carry a booster again. */
  private boostCd = BOOST_FIRST;
  private theatre: Faction = 'gutter';
  private theatreT = 70;
  private nextEvent = EVENT_FIRST;
  private eventN = 0;
  private lastEvent: EncounterId | null = null;
  private timeScore = 0;
  private nextSample = 0;
  private wasRolling = false;
  /** Surge core: kills stacked, and seconds left before they fade. */
  surgeN = 0;
  private surgeT = 0;
  /** Singularity wells left by torpedo blasts. */
  private wells: Array<{ x: number; z: number; life: number; r: number }> = [];
  /** Seconds to the point-defence turret's next shot. */
  private pdT = 0;
  /** The secret: barrel rolls in a row in the Story, each within ROLL_CHAIN_GAP seconds of the last. */
  private rollChain = 0;
  private rollChainAt = -Infinity;
  private wasBreaking = false;
  readonly events: GameEvent[] = [];

  // the Breakout: the course and the pursuit (null in the arcade), the tank, the hold, the cutter
  mode: Mode;
  bk: Breakout | null = null;
  /** Cyrite is the purse, in both modes: the bay builds with it, the ports sell for it. `krail` and `chits` are the old names for the same stock (the Arcade's tuning, records and the content rows still use them). The Story's jump is paid in `fuel`, not from here. */
  get krail(): number { return this.cyrite; }
  set krail(v: number) { this.cyrite = v; }
  get chits(): number { return this.cyrite; }
  set chits(v: number) { this.cyrite = v; }
  /** What the bay spends. */
  get purse(): number { return this.cyrite; }
  /** Cyrite aboard: money and build material. Rock, scrap and wrecks give it as it is picked up, once the tank is full. */
  cyrite = 0;
  /** Jump fluid: gone from play (owner, 28 November 2026). Always 0: what is picked up is all Cyrite, and nothing gives or takes it. */
  get fuel(): number { return 0; }
  set fuel(_v: number) { /* nothing holds jump fluid any more */ }
  /** What the tank holds: nothing (see `fuel`). */
  get tankCap(): number { return 0; }
  /** A port's price for one unit of jump fluid, in Cyrite. */
  get fluidPrice(): number { return fluidPrice(this.prices.cyrite); }
  /** Supplies aboard: the galley and the spares in one. A lane's days, the drive's wear and a plate patch draw on it. */
  supplies = 0;
  /** Seconds into patching a plate from supplies. */
  patchT = 0;
  /** Seconds left of "the lasers are working a rock" after the last hit on one (the comms desk waits it out). */
  mineT = 0;
  /** A multiplier on `TORP_YIELD`: the high-yield torpedo booster lifts it to the whole rock while it runs. */
  get torpYieldMult(): number {
    return this.powers.yield > 0 ? 1 / TORP_YIELD : 1;
  }
  /** Docked at the port: `phase` is 'dock', or 'bay' while the bay is open there. */
  docked = false;
  /** The first dock's guided visit (sim/firstdock.ts), while she is docked there. */
  firstDock: FirstDock | null = null;
  /** What the fitted modules do (sim/modules.ts), worked out with the stats. */
  fx: Effects = effects({});

  // the comms: the card on the table, what the run has set in motion, and who thinks what of you
  comms: Open | null = null;
  /** The call that rides along while the ship flies (a lighter card), and the run time it lapses at. */
  call: Open | null = null;
  callUntil = 0;
  /** The comms desk: what may be heard, and when (sim/desk.ts). */
  desk!: Desk;
  private deskRng = new Rng(1);
  private heardChatter = new Set<string>();
  private wasBusy: Busy = 'free';
  private arrivalSaid = false;
  private fightT = 0;
  flags = new Set<string>();
  standing: Partial<Record<Standing, number>> = {};
  /** Jobs taken and not yet paid. */
  jobs: JobDef[] = [];
  /** Run time of the next chance card (Infinity: none), and whether the port's approach has called. */
  cardNext = COMMS_FIRST;
  /** The first minutes' training (sim/tutor.ts), while a new pilot is being taught. */
  tutor: Tutor | null = null;
  /** The opening ended in the raiders' hands: the app starts it again from the top (set by a card, read by main.ts). */
  redo = false;
  /** The outlying mine of Contract 08-441 is being flown (set with the training): the Cyrite it gives is kept for the settlement. */
  opening = false;
  portCalled = false;
  auditCalled = false;
  /** Seconds of play since Lane Control took the ship (sim/recovery.ts); counts only while it has her. */
  recoverT = 0;
  /** How far the stop's Warden relay is woken (sim/uplink.ts), 0 to 1. */
  uplink = 0;
  /** Seconds held at the live story place (sim/places.ts); and which place they count for. */
  placeHold = 0;
  private placeHoldOf = '';
  /** A story place that moves (sim/places.ts): a hull coming alongside, or a canister handed across. Not saved: it starts again. */
  private mover: (Mover & { id: string }) | null = null;
  /** The hull that came alongside, once the meeting is made: it keeps pace while it hands anything across, then peels away. Seen, not saved. */
  escort: (Mover & { look: PlaceLook; t: number; leaving: boolean }) | null = null;
  /** Where a fixed place stands this visit: on her line to the gate, ahead of her when it comes up. */
  private anchor: { id: string; x: number; z: number } | null = null;
  /** Radio lines waiting their turn, by run time: a voice's beats one after another (`radioLines`). */
  private radioQ: Array<{ at: number; id: string; from: string; caller: string; text: string; lead?: string }> = [];
  /** One voice at a time (sim/floor.ts): the radio lines and notices wait here for their turn. */
  floor = new Floor();
  /** Story lines that went unsaid (overtaken by what she did, or left queued at a jump): the app puts them in the log, whole, and marks it (ui/heard.ts). */
  readonly unheard: Array<{ from: string; caller: string; text: string }> = [];
  /** Quiet entries for the line log only, never said (a dead gate she flew past): the app drains it (ui/radio.ts logged). */
  readonly logged: Array<{ from: string; caller: string; text: string }> = [];
  /** This visit's dead gate has gone in the log. */
  private deadLogged = false;
  private cardsSeen = new Set<string>();
  /** The stop's story script (sim/script.ts), if it has one, and the objective it has set. */
  private script: Script | null = null;
  /** The contact at Northfold (sim/ghost.ts), once it has come. */
  ghost: Ghost | null = null;
  private ghostMade = false;
  /** Seconds of quiet sky before it came, and seconds since. */
  private ghostWait = 0;
  private ghostAge = 0;
  storyObjective: { main?: string; quiet?: string; from?: string } | null = null;
  /** Cards heard earlier in the journey: the ones that come once do not come again. */
  private heard = new Set<string>();
  private follows: Array<{ card: string; at: number; quick?: boolean; /** Said before the card's own words (sim/comms.ts `said`). */ said?: string }> = [];
  /** When the last card was answered (World.answer). */
  private lastAnswered = -Infinity;
  /** Seconds of a sold survey's veined rock left. */
  private seamT = 0;

  // the journey: the system being flown, what came aboard with the ship, and what this sortie did to the hunt
  sortie: SortieDef = HOME;
  private carryIn: Carry | null = null;
  /** Wear brought from earlier systems (Carry.scars). */
  private scarsIn = 0;
  /** Calloway: seconds into the sortie she arrives; whether she has, and whether her ship is the one fighting. */
  callowayAt = Infinity;
  /** Seconds the HUD still says the drive was knocked back by a hit. */
  spoolKnockT = 0;
  callowayMet = false;
  /** A hub's gate, locked to her: a government ship has been seen going through it this sortie (stepGovPass). */
  govPassed = false;
  /** Seconds of quiet flying in a hub since the radio last carried the system (stepTravel), and how many lines it has said. */
  travelT = 0;
  private travelN = 0;
  callowayBeaten = false;
  private callowayShip = false;
  /** She has asked for terms in this system's battle (once). */
  private parleyed = false;
  /** Her offer (sim/calloway.ts): made this sortie. */
  offerMade = false;
  /** The story beat (sim/story.ts): played this sortie. */
  storyMade = false;
  /** Jumps she is behind, for the cards (Infinity: not on the trail yet). */
  behind = Infinity;
  /** Wanted and Calloway, as warnings (sim/pressure.ts). */
  private watch = new PressureWatch();
  huntDelay = 0;
  stall = 0;
  /** A named captain (sim/captains.ts): seconds into the sortie they find you; whether they have, their ship is the one fighting, and how it went. */
  captainAt = Infinity;
  captainMet = false;
  private captainFighting = false;
  private captainEnd: Report | null = null;
  /** Notice the sortie's cards moved, by faction. */
  noticeDelta: Partial<Record<Faction, number>> = {};
  /** The system's place (SortieDef.place): still to come, and how it went once it has. */
  private placeDue = false;
  placeWon: boolean | null = null;

  constructor(seed = 47, opts: WorldOptions = {}) {
    useIds(this.ids);
    this.seed = seed;
    this.rng = new Rng(seed);
    this.unlocked = new Set(opts.unlocked ?? []);
    this.survival = SURVIVAL[opts.survival ?? opts.sortie?.survival ?? DEFAULT_SURVIVAL];
    this.mods = threatened(this.survival.sky, opts.sortie?.threat);
    this.stats = this.buildStats();
    this.hull = flightHull(this.stats);
    this.plates = this.stats.maxPlates;
    this.shields = this.stats.shieldMax;
    this.arms = newArms(this.stats);
    this.field = new Field(this.rng);
    this.field.seed(0, 0);
    this.mode = opts.mode ?? 'arcade';
    this.spaceOn = !!opts.space;
    if (this.spaceOn && this.mode === 'arcade') this.space = new Space(seed, { hazard: this.mods.hazard });
    if (opts.review) {
      this.review = { bosses: [], bk: null };
      this.space = new Space(seed, { compose: false });
    }
    this.sortie = opts.sortie ?? HOME;
    this.carryIn = opts.carry ?? null;
    this.run = newRun(seed, this.survival.id);
    this.begin();
    this.layStory();
    this.jobBoard.lay(this);
  }

  /** What the mode needs at the start of a run: the Breakout's course, tank and veined rock, and no capital ships of its own accord. */
  private begin(): void {
    this.run.mode = this.mode;
    this.command.auto = this.mode === 'arcade';
    this.command.reset();
    this.mineT = 0;
    this.docked = false;
    this.patchT = 0;
    this.comms = null;
    this.call = null;
    this.deskRng = new Rng(this.seed * 7919 + 13);
    this.desk = new Desk(this.deskRng, 0, this.sortie.calls ?? 1, this.carryIn?.hush ?? HUSH);
    this.heardChatter = new Set();
    this.wasBusy = 'free'; this.arrivalSaid = false; this.fightT = 0;
    this.flags = new Set();
    this.standing = {};
    this.jobs = [];
    this.cardNext = COMMS_FIRST;
    this.cardsSeen = new Set();
    this.follows = []; this.lastAnswered = -Infinity; this.deadLogged = false;
    // times and counts of the system behind her: the clock starts again at nought here, so an old time would read as one still to come
    this.heldAt = -Infinity; this.gateWhy = ''; this.gateWho = ''; this.chaseTold = false; this.hubMetAt = Infinity; this.hubMetGap = HUB_CALL_AFTER; this.govPassed = false; this.travelT = 0; this.travelN = 0;
    this.rollChain = 0; this.rollChainAt = -Infinity; this.coldT = 0; this.shieldHold = 0; this.lock = null; this.portSite.reset();
    this.portCalled = false;
    this.auditCalled = false;
    this.yardT = 0; this.yardAt = Infinity; this.yardBeat = 0; this.yardPhase = 0; this.wakeHerald = false; this.nedSaid = false;
    this.recoverT = 0;
    this.placeHold = 0; this.placeHoldOf = ''; this.mover = null; this.escort = null; this.boat = null; this.anchor = null; this.placeLast = null; this.spent = []; this.spentInit = false; this.uplink = 0; this.relay = new RelayWake(this); this.residents = new Residents(this); this.feats = new Feats(this);
    this.radioQ = [];
    // lines still queued as she leaves go to the log, unsaid (World.unheard)
    this.floor.leave(); this.unheard.push(...this.floor.unheard.splice(0));
    this.floor = new Floor();
    this.ghost = null; this.ghostMade = false; this.ghostWait = 0; this.ghostAge = 0; this.patience = null; this.patienceAt = Infinity; this.patienceOver = false; this.callowayRun = false;
    this.seamT = 0;
    this.echo = null; this.clocksHit = 0; this.portShut = false;
    this.callowayMet = false; this.callowayBeaten = false; this.callowayShip = false; this.parleyed = false; this.offerMade = false; this.storyMade = false; this.huntDelay = 0; this.stall = 0;
    this.captainMet = false; this.captainFighting = false; this.captainEnd = null; this.noticeDelta = {}; this.captainAt = Infinity;
    this.placeDue = this.mode === 'breakout' && !!this.sortie.place; this.placeWon = null;
    this.stage = null;
    this.stagesMet = [];
    this.navCourse = null;
    this.jobBoard = new JobBoard();
    this.autopilot = false;
    this.sceneAuto = false;
    this.areaJobsDealt.clear();
    this.laterQueue = [];
    this.areaJobDue = null; this.storyJobDue = null; this.dealt = null; this.jobAt = -Infinity;
    this.paid = { cyrite: 0, supplies: 0, fuel: 0 };
    this.folded = null;
    this.cordon = null;
    this.standoff = null;
    this.gathering = null;
    this.traffic = null;
    this.barge = null; this.den = null; this.market = null; this.thrSeed = null; this.gantry = null;
    if (this.mode !== 'breakout') {
      this.bk = null; this.cyrite = 0; this.fuel = 0; this.supplies = 0; this.callowayAt = Infinity;
      this.bayQuiet = 0; this.bayFloor = 0;
      this.stock();
      return;
    }
    const def = this.sortie;
    this.bk = newBreakout(this.ship.heading + (def.off ?? 0), def);
    this.callowayAt = def.calloway;
    this.captainAt = def.quiet ? Infinity : def.notice.captain?.at ?? Infinity;
    this.behind = def.behind;
    this.watch = new PressureWatch();
    this.heard = new Set();
    // (the course is laid out from nought, and that is where she is: restart)
    const b = this.bk;
    this.field.density = def.density;
    this.field.bulwarkCap = def.hub?.field.bulwarks ?? BULWARK_COUNT;
    if (this.field.bulwarks.length > this.field.bulwarkCap) this.field.bulwarks.length = this.field.bulwarkCap;
    this.raids = def.expanse ? new Raids(def.expanse.seed, def.expanse.sector, def.expanse.found) : null;
    this.cyrite = 0;
    this.fuel = this.survival.voyage.start.cyrite;
    this.supplies = this.survival.voyage.start.supplies;
    // a few violet-veined rocks in the opening field: the first Cyrite is there to be cut
    let n = 0;
    const most = Math.round(this.richShare * 44);
    for (const r of this.field.rocks) {
      if (r.size === 0 && this.rng.next() < 0.12 && n < most) { r.kind = 'rich'; r.hp = r.maxHp = Math.round(r.maxHp * 1.6); n++; }
    }
    if (def.situation && !def.home) {
      this.stage = makeStage(def.system, def.situation, this);
      // (a hub's own job is not tied to a place either: one she flies past before it rings waits its turn, stepLaterJobs)
      if (def.hub && this.stage?.def.card) this.folded = { at: def.system, sit: def.situation };
    } else if (def.arrivalJob && !def.home) { this.stage = makeStage(def.arrivalJob.at, def.arrivalJob.sit, this); this.folded = this.stage ? def.arrivalJob : null; }
    this.laterQueue = [...(def.laterJobs ?? [])];
    if (def.cordon && this.bk) this.cordon = new Cordon(def.cordon, this);
    if (def.standoff && this.bk) this.standoff = new Standoff(this);
    { const plan = trafficPlan(this); if (plan) this.traffic = new Traffic(this, plan); }
    {
      const d = this.bk?.def;
      const live = d ? livingOf(d) : null;
      // a mining system has a refinery barge on its field and, on the other side of the course, a raider den hidden in a ring of rock
      if (d && live) {
        const side = this.seed & 1 ? -1 : 1;
        if (live.barge) {
          const at = bargeBerth(this.ship.x, this.ship.z, this.ship.heading, d.lane, side);
          this.barge = new Barge(at.x, at.z, at.dir);
        }
        if (live.den) {
          const dn = this.denSpot(d.lane, live.barge ? -side : side);
          this.den = new Den(dn.x, dn.z, dn.second);
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2 + 0.3;
            this.field.spawn(i % 3 === 0 ? 0 : 1, dn.x + dcos(a) * 30, dn.z + dsin(a) * 30, 0, 0, 'iron', 1, 0);
          }
        }
        if (live.market) {
          const at = marketBerth(this.ship.x, this.ship.z, this.ship.heading, d.lane, this.seed & 4 ? -1 : 1);
          this.market = new Market(at.x, at.z);
        }
        if (live.seed) {
          const at = seedBerth(this.ship.x, this.ship.z, this.ship.heading, d.lane, this.seed & 8 ? -1 : 1);
          this.thrSeed = new ThrenSeed(at.x, at.z);
        }
        if (live.gantry) {
          const at = gantryBerth(this.ship.x, this.ship.z, this.ship.heading, d.lane, this.seed & 2 ? -1 : 1);
          this.gantry = new Gantry(at.x, at.z);
        }
      }
    }
    if (this.carryIn) this.bringAboard(this.carryIn);
    this.scriptTimes = new Map();
    this.area = null;
    this.areaAt = -1;
    this.script = def.script ? new Script(SCRIPT, def.script, this.heard, this.carryIn?.pending ?? [], this.scriptTimes) : null;
    if (def.script === 'l_wane' && this.bk) {
      this.gathering = new Gathering();
      const done = this.flags.has(CALLOWAY_DONE);
      for (const f of [...(done ? [] : [LAST_CALL]), ROLL_CALLED, 'last_gate_open']) this.flags.delete(f);
      // (the game was closed after she was out of it: she does not come twice)
      if (done) { this.bk.blockade = 'done'; this.patienceOver = true; }
      // (Calloway, and whoever came: no raiders, no swarm. Every ship here comes for her if she runs for it, and only then)
      this.bk.nextPursuit = this.bk.nextSwarm = Infinity;
    }
    this.holdAt = Infinity;
    this.gateLet = false;
    this.holdNoted = '';
    this.arrivalLine = null;
    this.nowCard = null;
    // back from the Patience (content/capture.ts): Calloway's questions come first
    if (this.flags.has(HELD_FLAG)) this.nowCard = CARD_BY_ID.calloway_held ?? null;
    this.storyObjective = null;
    this.stock();
    this.fitAboard();
  }

  /** Whether a story row has played here (or earlier on the journey). */
  rowPlayed(id: string): boolean { return this.script?.played(id) ?? false; }

  /** A new ship leaves with the basics fitted: lasers, a shield charge, the torpedo bay. */
  private stock(): void {
    if (!Object.keys(this.levels).length) { this.levels = stockLevels(); this.refreshStats(); }
  }

  /** What the fitted modules set up at the start of a sortie, or when one is fitted: the supply racks, the flags they open in the comms. */
  private fitAboard(): void {
    for (const f of this.fx.flags) this.flags.add(f);
  }

  /** What the ship brings from the last system: the stores, the tank, the build, the plates, and what the comms set in motion. */
  private bringAboard(c: Carry): void {
    this.cyrite = Math.min(holdMax(c.flags), c.cyrite);
    this.supplies = Math.min(this.supplyMax, c.supplies);
    this.levels = { ...c.levels };
    this.refreshStats();
    this.fuel = c.fuel;
    this.plates = Math.max(1, Math.min(this.stats.maxPlates, c.plates));
    this.powers.shield = c.stock?.shield ?? 0;
    this.powers.yield = c.stock?.yield ?? 0;
    this.refit = c.refit;
    this.techs = new Set(c.techs);
    this.flags = new Set(c.flags);
    this.standing = { ...c.standing };
    this.jobs = c.jobs.map((j) => ({ ...j }));
    this.heard = new Set(c.seen);
    // a story place whose beat she has heard is done, whatever the save says: until 25 December 2026 a closed game kept the beat and not the place,
    // and a journey saved like that waits at a gate that can't open
    for (const r of SCRIPT) if (r.on.on === 'place' && this.heard.has(r.id)) { const id = r.on.place, p = STORY_PLACES.find((x) => x.id === id); if (p) this.flags.add(p.done); }
    this.scarsIn = c.scars ?? 0;
  }

  /** The cards that cannot come now: heard this sortie, or heard on the journey and not the kind that comes again. */
  private blocked(): Set<string> {
    const out = new Set(this.cardsSeen);
    for (const id of this.heard) if (!CARD_BY_ID[id]?.repeat) out.add(id);
    return out;
  }

  /** Hits taken (a lost plate counts one, a shield charge a quarter) and time flown (900 s a point), over the journey. */
  get scars(): number {
    return this.scarsIn + this.run.platesLost + this.run.shieldsAbsorbed * 0.25 + this.runTime / 900;
  }

  /** How worn the hull shows, 0 to 1: about half after a dozen systems of flying and fighting. */
  get use(): number {
    return 1 - dexp(-this.scars / 12);
  }

  /** What the ship carries now, into the next system. */
  carry(): Carry {
    const answered = (id: string) => this.cardsSeen.has(id) && !this.comms && !this.call;
    return {
      cyrite: this.cyrite, fuel: this.fuel, supplies: this.supplies, plates: this.plates, stock: { shield: this.powers.shield, yield: this.powers.yield }, levels: { ...this.levels },
      refit: this.refit, techs: [...this.techs], flags: [...this.flags], standing: { ...this.standing }, jobs: this.jobs.map((j) => ({ ...j })),
      seen: [...new Set([...this.heard, ...this.cardsSeen, ...(this.script?.justAnswered(answered) ?? [])])].filter(this.settled),
      pending: this.script?.pending(answered) ?? [],
      scars: Math.round(this.scars * 100) / 100,
      hush: Math.min(HUSH, Math.round(this.runTime - this.desk.lastClose)),
    };
  }

  /**
   * Whether a card or row heard counts as heard in the save. A story card whose own scene is still under way (Brook's chase, the Drift's walk)
   * does not yet: a game closed in the middle of it brings the card back, and the scene with it, not a story with the scene missing.
   */
  private get settled(): (id: string) => boolean {
    const st = this.stage, def = this.storyJobDue ? SITUATION_BY_ID[this.storyJobDue.sit] : st?.taken && !st.result && st.def.hail < 0 ? st.def : null;
    const cards = new Set(def ? [def.card, ...(def.also ?? [])] : []);
    if (!cards.size) return () => true;
    const rows = new Set(SCRIPT.filter((r) => 'card' in r.do && cards.has(r.do.card)).map((r) => r.id));
    return (id) => !cards.has(id) && !rows.has(id);
  }

  /** What answers and jobs have paid or cost since it was last asked (sim/journey.ts bankAnswer; a port's save takes the whole hold instead). */
  takePaid(): Paid {
    const p = this.paid;
    this.paid = { cyrite: 0, supplies: 0, fuel: 0 };
    return p;
  }

  /** The sortie, once it is over: what the journey needs to carry on. */
  result(): SortieResult {
    const situation = this.stage?.conclude(this) ?? null;
    return {
      situation,
      situations: [...this.stagesMet],
      ended: this.run.escaped ? 'jumped' : 'destroyed', time: this.runTime, carry: this.carry(), run: this.run,
      calloway: this.callowayMet, callowayBeaten: this.callowayBeaten, huntDelay: this.huntDelay, stall: this.stall,
      captain: this.captainResult(), notice: { ...this.noticeDelta }, place: this.placeWon,
      ...(this.raids ? { expanse: { raids: this.raids.broken, hubs: [...this.raids.found] } } : {}),
    };
  }

  /** What came of the named captain, if they found you: a fight still on when the sortie ends is theirs if the Wayward did not get out, and slipped if it jumped. */
  private captainResult(): { id: string; report: Report } | null {
    const c = this.sortie.notice.captain;
    if (!c || !this.captainMet) return null;
    // a captain who found a ship that then broke up, their call still unanswered, counts it theirs: they rest like any meeting,
    // and do not wait at the very stop the tow brings her back to
    const report = this.captainEnd ?? (this.captainFighting ? (this.run.escaped ? 'evaded' : 'won') : this.alive ? null : 'won');
    return report ? { id: c.id, report } : null;
  }

  /** What the jobs here pay against their rows (sim/journey.ts `bountyAt`). */
  get pay(): number {
    return this.sortie.pay ?? 1;
  }

  /** Cyrite the plotted jump takes (the Breakout's lane in Cerro). */
  get jumpCost(): number {
    return (this.bk?.jumpCost ?? 0) + this.weightFuel;
  }

  /** Cyrite a jump takes on top of the lane's, for a ship carried heavy. */
  weightFuel = 0;
  /** The stores are gone: the ship flies slower and worse until a crate is aboard (EMPTY_STORES). */
  thin = false;

  /** What is wrong with the ship, in the order it matters: for the HUD's quiet line. */
  get warnings(): Array<'empty' | 'low' | 'overloaded'> {
    const out: Array<'empty' | 'low' | 'overloaded'> = [];
    if (this.bk) {
      if (this.supplies <= 0) out.push('empty');
      else if (this.supplies <= LOW_SUPPLIES) out.push('low');
    }
    if (overloaded(this.levels)) out.push('overloaded');
    return out;
  }

  /** The clock the difficulty curve reads: run time in the arcade, heat in the Breakout. */
  private get clock(): number {
    return this.bk ? this.bk.heat * HEAT_CLOCK : this.runTime;
  }

  /** Everything that happened since the last call. */
  drain(): GameEvent[] {
    // a line made outside a step (an answer's radio) waits its turn like any other
    this.floor.take(this.events, this.runTime);
    return this.events.splice(0);
  }

  /** What the seeker can see this step. A capital ship still dropping in is not yet in reach; a cloaked hull never is. */
  targets(): Targets {
    const boss = this.command.targetable();
    // a friendly hull (traffic, visitors, a job's fleet) is nobody's target: homing and aim help leave it alone. A strike job's cargo ship, or one she is firing on, is not friendly
    const ships: Target[] = this.aliens.filter((a) => !cloaked(a) && !this.friendly(a));
    // the raider den is a hull too: the seeker locks it and the lances lift onto it
    const dn = this.den;
    if (dn && dn.seen && dn.state !== 'moving') ships.push({ id: DEN_ID, x: dn.x, y: 0, z: dn.z, vx: 0, vz: 0, r: DEN_R });
    return { ships, boss: boss && !boss.arriving ? boss : null, rocks: this.field.rocks };
  }

  /** A hull that is nobody's enemy and that her weapons leave alone: a ward or a runner from traffic, until a strike job names it or she fires on it. */
  friendly(a: Alien): boolean {
    return (!!a.ward || !!a.bystander) && !a.prey && !a.hunted;
  }

  /** Seconds the Arcade's hulls are ahead in how they close: they commit from the start instead of looking the ship over first (sim/pacing.ts APPROACHES). */
  private get approachAhead(): number {
    return this.mode === 'arcade' && !this.review ? 75 : 0;
  }

  /** The mode's sky, and in the Arcade its sharper aim and opening (ARCADE_EDGE). */
  private get flightMods(): Mods {
    if (this.review) return this.mods;
    return this.mode === 'arcade' ? { ...this.mods, ...ARCADE_EDGE } : this.mode === 'breakout' ? { ...this.mods, aim: STORY_EDGE.aim, fire: this.mods.fire * STORY_EDGE.fire } : this.mods;
  }

  /** The current difficulty. */
  get pressure(): Pressure {
    return pressure(this.clock, this.flightMods);
  }

  /** The arcade's Krail income: the mode's sky says how much; the Story's income is in its rock and salvage rows. */
  private get income(): number {
    return this.bk ? 1 : this.mods.income * ARCADE_ROCK;
  }

  /** The share of veined rock in this system: the system's own, and the mode's. */
  private get richShare(): number {
    return (this.bk?.def.rich ?? 0) * this.survival.rock.veins;
  }

  /** `n` scaled by a mode's multiplier; the fraction is kept as a chance, so a small yield thins out rather than rounds to nothing. A multiplier of 1 changes nothing and draws nothing. */
  private share(n: number, k: number): number {
    return k === 1 || n <= 0 ? n : this.roll(n * k);
  }

  /** A whole number near `x`: the fraction is the chance of one more. */
  private roll(x: number): number {
    if (x <= 0) return 0;
    const f = Math.floor(x);
    return f + (this.rng.next() < x - f ? 1 : 0);
  }

  get chainMult(): number {
    return chainMult(this.chain);
  }

  /** Every weapon's damage: the build's fire control. */
  get dmgMult(): number {
    return this.stats.dmgAll * (this.lastDitching ? LAST_DITCH.damage : 1);
  }

  /** Last ditch: the mod is fitted and she is down to her last plate. */
  get lastDitching(): boolean {
    return this.stats.lastDitch && this.alive && this.plates <= 1;
  }

  /** Sensors are down (the nebula, or the Thren close by): shorter radar and locks. */
  get sensorsDown(): boolean {
    return (this.encounter?.id === 'nebula' && live(this.encounter) && !this.encounter.anchored) || this.navNoise > 0.3 || this.air.sight < 0.7;
  }

  /** How scrambled navigation is, 0 to 1: Thren hulls close by make the Jump Gate swim on the scope and the drive spool slow. */
  navNoise = 0;

  /** Teach the first minutes: a few marked steps, then the run goes on as it was. */
  train(): void { this.tutor = newTutor(!!this.bk); this.opening = true; stepTutor(this, 0); }

  /** End the training now. */
  skipTraining(): void { skipTutor(this); }

  /** The places as the scope shows them: the Jump Gate wanders while the Thren scramble navigation. */
  seenPlaces(): Waypoint[] {
    const b = this.bk;
    if (!b) return [];
    // Ned's yard shows only while the hull is waiting for it
    const all = places(b).filter((w) => w.kind !== 'yard' || paintDue(this.flags));
    // the Expanse's far hubs show on the scope once found, or when the ship is within sight of them
    if (b.hubs && this.raids) { const s = this.ship, found = this.raids.found; return all.filter((w) => w.kind !== 'port' || found.has(w.name) || dhypot(w.x - s.x, w.z - s.z) < HUB_SIGHT); }
    // a Warden relay not yet answered (and the Narrows' mast): a place on the scope and the HUD, so it is clear where to go
    const rl = relayOf(b);
    // (the first system's relay shows once the hull is hers: it is the archive's to point at)
    if (rl && !this.flags.has(relayKey(b.def)) && (!b.def.first || painted(this.flags))) all.push({ kind: 'relay', name: 'Gate Sentinel', x: rl.x, z: rl.z, r: RELAY_MARK_R });
    // the stop's story place, while it waits for her (sim/places.ts)
    const sp = this.storyPlace;
    if (sp) all.push({ kind: 'story', name: sp.def.name, x: sp.x, z: sp.z, r: sp.def.r });
    // a hub system's points of interest (content/hubs.ts): ADA-1's scan word until she has been there, then the name; the port has its own mark
    // (the one she is in gives way to the story place waiting there; with a job waiting there instead, it stays, as where to go)
    const inner = this.area && (this.storyPlace?.def.stop === this.area || !this.areaJobWaits) ? this.area : null;
    for (const a of b.areas ?? []) if (!(a.x === b.port?.x && a.z === b.port?.z) && inner !== a.script) all.push({ kind: 'poi', name: this.flags.has(poiFlag(a.script)) ? a.name : a.word, x: a.x, z: a.z, r: a.r });
    if (this.navNoise <= 0) return all;
    // ...but it settles as she closes on it: within sight of the ring the mark sits on it, so the HUD never reads "13 m · Inside"
    // a few hundred metres from the real gate (owner, 26 December 2026: a jammed cloud at Ringhold's gate and "jump gate isn't working")
    const s = this.ship, t = this.runTime;
    return all.map((w) => {
      if (w.kind !== 'lane') return w;
      const n = this.navNoise * NAV_NOISE * Math.min(1, Math.max(0, (dhypot(w.x - s.x, w.z - s.z) - NAV_SETTLE) / NAV_SETTLE_SPAN));
      return n > 0 ? { ...w, x: w.x + dsin(t * 1.3) * n, z: w.z + dcos(t * 0.9) * n } : w;
    });
  }

  // ── the step ──────────────────────────────────────────────────────────

  step(dt: number, input: InputFrame): void {
    useIds(this.ids);
    if (this.review) return this.stepReview(dt, input);
    if (this.tutor) stepTutor(this, dt);
    // an ambush on the table slows the world rather than stopping it, and does not wait for ever
    const slowed = this.phase === 'comms' && !!this.comms && this.comms.slow > 0;
    if (this.phase !== 'play' && !slowed) return;
    // a demand on the radio holds the world: pop-ups always pause, and the answer is the player's to give
    if (this.call?.def.demand) return;
    if (slowed) {
      dt *= SLOW;
      const o = this.comms!;
      if ((o.slow = Math.max(0, o.slow - dt)) <= 0) { this.answer(o.def.slow!.default, true); return; }
    }
    // the stores run out or come back: the stat block follows
    if (this.bk && (this.supplies <= 0) !== this.thin) this.refreshStats();
    Object.assign(this.prev, this.ship);
    const s = this.ship, t = this.runTime, st = this.stats;
    const p = pressure(this.clock, this.flightMods);
    // Lane Control's recovery has the helm until Sam's code lifts the owner lock
    const held = !!this.bk && recovering(this.flags);
    // ...and Ned's yard has it from the ring to the way out (sim/postjump.ts YARD_ZAP)
    const yardAuto = !!this.bk && this.yardPhase > 0;
    let c = !this.alive || slowed || (this.bk && this.bk.jumpT >= 0) ? IDLE : held || yardAuto ? RECOVERY_CONTROLS : flightControls(input);
    // a cut scene: the autopilot takes her while it plays, and hands back when it ends (unless she had it on already)
    if (this.cinematic && !this.autopilot && !this.sceneAuto && c !== IDLE && !held && !yardAuto) this.sceneAuto = this.setAutopilot(true);
    else if (!this.cinematic && this.sceneAuto) { this.sceneAuto = false; if (this.autopilot) this.setAutopilot(false); }
    // the autopilot: hers until she touches the helm, arrives, or another hand takes the ship (under a cut scene the helm waits)
    if (this.autopilot) {
      const g = c === IDLE || held || yardAuto || (handsOn(input) && !(this.sceneAuto && this.cinematic)) ? null : this.autoGoal();
      if (!g || arrived(s, g)) this.setAutopilot(false);
      else c = autoControls(s, g, this.hull, this.autoObstacles(), c.fire, c.torpedo, this.autoMemo);
    }
    if ((held || yardAuto) && this.alive && !slowed) {
      // Lane Control flies her on rails; everyone else keeps clear of a ship under recovery
      // she steers round the bulwarks only; loose rock in her lane drifts aside ahead of her
      const yd = this.bk!.yard, front = this.yardFront();
      const yardTo = !yardAuto || !yd ? null : this.yardPhase === 1 ? yd : this.yardPhase === 4 && this.runTime - this.yardAt >= YARD_OUT_AT ? { x: yd.x + front.x * 70, z: yd.z + front.z * 70 } : null;
      if (yardAuto) s.invuln = Math.max(s.invuln, 0.5);
      recoveryStep(s, yardAuto ? yardTo : this.bk!.audit, this.hull, yardAuto ? [] : this.field.bulwarks, dt, yardAuto ? (this.yardPhase === 1 ? 1.5 : 6) : HOLD_R);
      const fx = dcos(s.heading), fz = -dsin(s.heading);
      for (const r of this.field.rocks) {
        const rx = r.x - s.x, rz = r.z - s.z, ahead = rx * fx + rz * fz, side = rx * -fz + rz * fx, clear = r.r + SHIP_R + 4;
        if (ahead < -clear || ahead > 60 || Math.abs(side) > clear) continue;
        const away = side >= 0 ? 1 : -1;
        r.vx += -fz * away * 12 * dt; r.vz += fx * away * 12 * dt;
      }
      for (const al of this.aliens) if (!al.fleeing) leave(al);
      this.shots.length = 0;
    } else stepShip(s, c, this.hull, dt);
    if (held) this.recoverT += dt;
    if (this.bk?.def.first && this.alive) this.stepFirst();
    if (this.bk && this.alive) { this.stepStoryPlace(dt); this.stepScars(); this.relay.step(dt); this.raids?.step(this, dt); }
    // a card earned at a story place opens as soon as the line on screen is read: queued story lines follow it, and one it has overtaken
    // goes unsaid (owner, 12 December 2026: at Kessel's rigs, "what am I waiting for")
    if (this.nowCard && !this.comms && !this.call && this.phase === 'play' && this.busy() !== 'fight' && !this.floor.blocksCard(this.runTime) && this.floor.mayMoment(this.runTime, 0)) {
      const d = this.nowCard; this.nowCard = null;
      this.floor.drop((e) => e.type === 'ping' && !!this.script?.outdated(e.id, this.flags));
      this.openComms(d);
    }
    this.flushRadio();
    if (this.space) this.stepSpace(dt, s);
    const rolling = s.rollT >= 0;
    // the gate's and the depot's damping field holds every gun cold, ours as well as theirs
    const cold = !!this.safe;
    if (rolling && !this.wasRolling && st.rollBurst && !cold) plasmaRing(this.sys, s, st);
    if (rolling && !this.wasRolling && st.rollFlush > 0 && this.alive) this.flush();
    if (rolling && !this.wasRolling && st.rollCloak > 0) { this.cloakT = st.rollCloak; this.events.push({ type: 'cloak', x: s.x, z: s.z }); }
    if (rolling && !this.wasRolling && st.rollDecoy > 0 && this.alive) { this.decoy = { x: s.x, z: s.z, t: st.rollDecoy }; this.events.push({ type: 'decoy', x: s.x, z: s.z }); this.firstUse('rg_decoy'); }
    if (rolling && !this.wasRolling && this.bk) this.chainRoll();
    this.wasRolling = rolling;
    const breaking = s.breakT >= 0;
    if (breaking && !this.wasBreaking) this.events.push({ type: 'break', x: s.x, z: s.z });
    this.wasBreaking = breaking;
    this.tick(dt);

    // our weapons and systems
    const targets = this.targets();
    const fm: FireMods = { rapid: this.powers.rapid > 0, damage: this.dmgMult * (this.powers.overdrive > 0 ? 1.5 : 1) * (1 + SURGE.damage * this.surgeN), drifting: drifting(s, this.hull), speed: Math.min(1, dhypot(s.vx, s.vz) / topSpeed(this.hull)) };
    let fireStats = this.sensorsDown || this.air.lock < 1 ? { ...st, torpSeek: st.torpSeek * (this.sensorsDown ? 0.6 : 1) * this.air.lock } : st;
    if (this.powers.yield > 0) fireStats = { ...fireStats, torpDamage: fireStats.torpDamage * YIELD_DAMAGE, torpBlast: fireStats.torpBlast * YIELD_BLAST };
    if (this.lastDitching) { fireStats = { ...fireStats, laserCooldown: fireStats.laserCooldown / LAST_DITCH.rate }; this.firstUse('gn_ditch'); }
    if (this.alive) {
      if (cold) {
        this.coldT = Math.max(0, this.coldT - dt);
        if ((c.fire || c.torpedo) && this.coldT === 0) { this.coldT = 2.5; this.events.push({ type: 'gunsCold', at: this.safe }); }
      }
      const seen = this.events.length;
      fireWeapons(this.arms, s, cold ? { ...c, fire: false, torpedo: false } : c, targets, fireStats, fm, this.bolts, this.torps, this.events, dt);
      // each press that launched under high-yield warheads uses one up
      if (this.powers.yield > 0) for (let i = seen; i < this.events.length; i++) if (this.events[i]!.type === 'torpedo') this.powers.yield = Math.max(0, this.powers.yield - 1);
      if (this.bk && this.events.slice(seen).some((e) => e.type === 'bolt' || e.type === 'torpedo')) this.gunfireDraws(t);
      const laid = cold ? null : laySystems(this.sys, s, st, dt, fm.rapid, this.alert() === 'red');
      if (laid) this.events.push({ type: 'mineLaid', x: laid.x, z: laid.z });
    }

    // the sector
    this.field.step(dt, s.x, s.z, this.bk ? { ...p, rockHp: p.rockHp * MINE_HP, rich: this.richShare } : p);
    // under recovery nothing comes for her at all (the arcade's waves are not the Story's)
    // ...and from the code to the paint bay nothing comes either (owner, 5 November 2026): no pursuit, no swarm, no jam
    if (this.bk) { if (!held) { this.pursue(t); if (!(this.bk.def.first && paintDue(this.flags))) { this.swarm(t); this.jam(dt); } } this.meetThren(); }
    // the Arcade's first-run lesson flies alone: the first wave waits until it is over
    else if (!this.tutor || this.tutor.done) this.spawn(t, p);
    this.stepAliens(dt, t, p);
    const before = this.command.state, sighted = this.command.boss;
    this.command.step(t, dt, s, this.aliens, this.shots, this.webs, this.tele, this.strikes, this.rng, this.events);
    if (before === 'sighted' && this.command.state === 'idle' && sighted) {
      // it jumped out without ever knowing you: staying clear pays a little
      this.run.capitalsEvaded++;
      this.addScore(Math.round(bossBounty(sighted.n, sighted.faction) * JUMP_SCORE / 10) * 10, 'events');
      this.krail += JUMP_KRAIL;
      this.run.krailEarned += JUMP_KRAIL;
    }
    if (before !== 'fight' && this.command.state === 'fight') {
      // engaged: the regular traffic clears out for the capital ship and her wing
      for (const al of this.aliens) if (!al.escort && !al.extra) leave(al);
    }
    // a captain whose ship is gone without being beaten left the fight on their own terms
    if (this.captainFighting && this.command.state === 'idle' && !this.command.boss) { this.captainFighting = false; this.captainEnd = 'escaped'; }
    this.stepEncounter(dt, t);
    moveShots(this.shots, s, dt);
    stepWebs(this.webs, dt);
    moveBolts(this.bolts, dt, targets);
    for (const tp of moveTorpedoes(this.torps, targets, dt)) this.torpBlast(tp);
    this.stepFieldWall();
    this.stepSystems(dt, fm.rapid);
    this.stepDeflect(dt);
    this.stepWells(dt);
    this.stepFlak(dt);
    this.stepStrikes(dt);
    for (let i = this.tele.length - 1; i >= 0; i--) if ((this.tele[i]!.t -= dt) <= 0) this.tele.splice(i, 1);
    this.stepPickups(dt);
    this.collide();
    if (this.bk) this.stepBreakout(dt);
    if (this.bk && !slowed) this.stepComms();
    const lock = acquire(this.targets(), s.x, s.z, s.heading, fireStats.torpCone, fireStats.torpSeek);
    this.lock = lock ? lock.id : null;

    this.time += dt;
    if (this.alive) {
      this.runTime += dt;
      this.timeScore += SCORE_PER_SECOND * dt;
      if (this.timeScore >= 1) { const n = Math.floor(this.timeScore); this.timeScore -= n; this.addScore(n, 'time'); }
      if (this.runTime >= this.nextSample) {
        this.run.timeline.push({ t: Math.round(this.runTime), score: this.score, plates: this.plates, refit: this.refit });
        this.nextSample += TIMELINE;
      }
    } else if ((this.dying -= dt) <= 0) this.finish();
    if (this.bk && this.bk.jumpT >= 0 && (this.bk.jumpT -= dt) <= 0) this.finish();

    this.speak();

    // the decisions: a hail
    if (this.phase !== 'play') return;
    if (this.alive && this.command.hailing) this.phase = 'hail';
  }

  /**
   * The review world's step (docs/REVIEW.md): the ship flies and fires, the
   * place it is in works on it, and nothing else moves. No hull hunts, no rock
   * drifts, no pickup fades, no clock runs down, and nothing collides, so
   * there is nothing to die of.
   */
  private stepReview(dt: number, input: InputFrame): void {
    Object.assign(this.prev, this.ship);
    const s = this.ship;
    const c = { ...flightControls(input), torpedo: false };
    stepShip(s, c, this.hull, dt);
    if (this.space) {
      // the place's pull and drag, without its lightning
      const space = this.space;
      space.step(dt, this.runTime, s);
      const a = space.sample(s.x, s.z, this.air);
      if (a.drag > 1) { const k = dexp(-(a.drag - 1) * 1.5 * dt); s.vx *= k; s.vz *= k; }
      s.vx += a.ax * dt; s.vz += a.az * dt;
      this.conditions = reports(a);
    }
    // free fire, at nothing: the lances only show what they look like
    fireWeapons(this.arms, s, c, { ships: [], boss: null, rocks: [] }, this.stats, { rapid: true, damage: 1, drifting: drifting(s, this.hull) }, this.bolts, this.torps, this.events, dt);
    moveBolts(this.bolts, dt);
    this.time += dt;
    this.runTime += dt;
  }

  // ── the Breakout ──────────────────────────────────────────────────────

  /** Heat, patching, the port and the Jump Gate. */
  private stepBreakout(dt: number): void {
    const b = this.bk!, s = this.ship;
    // the hunt's clock runs slower in cover, and faster in the open where the region is watched (sim/rules.ts); only where there is a sky to read
    const rate = this.space && this.siteAt !== undefined && !b.def.quiet ? coverRate(this.air.conceal, b.def.rules?.watch) : 1;
    if (rate !== 1) { b.nextPursuit += (1 - rate) * dt; b.nextSwarm += (1 - rate) * dt; }
    b.heat = b.def.quiet ? Math.max(0, b.heat - QUIET_COOL * dt) : Math.min(1, b.heat + HEAT_RATE * b.def.heatRate * this.fx.heat * this.survival.heat.rate * rate * dt);
    this.stepClaim(dt);
    if (b.nagT > 0) b.nagT -= dt;
    if (this.seamT > 0 && (this.seamT -= dt) <= 0) { this.field.richBoost = 0; this.field.density = b.def.density; }
    if (!this.alive || b.jumpT >= 0) return;
    // a situation (a patrol's sweep, a toll, a distress call) never plays in the first system once the story has it: from the breach to the jump
    // (owner, 6 November 2026: no distress signal or raider there)
    if (!(b.def.first && (recovering(this.flags) || lockLifted(this.flags)))) this.stage?.step(this, dt);
    this.jobBoard.step(this);
    this.stepLaterJobs();
    this.stepFavour();
    if (this.phase === 'play') { this.gathering?.step(this); this.cordon?.step(this, dt); this.standoff?.step(this, dt); this.traffic?.step(this, dt); this.barge?.step(this, dt); this.gantry?.step(this, dt); this.market?.step(this, dt); this.den?.step(this, dt); this.thrSeed?.step(this, dt); }
    // the Archive keeps a photograph of a den once it has been seen, and of a seed once she has come near it
    if (this.den && this.den.state !== 'dark') this.flags.add('raider_den');
    if (this.thrSeed && dhypot(this.ship.x - this.thrSeed.x, this.ship.z - this.thrSeed.z) < 220) this.flags.add('thren_seed');
    // Calloway's route lines ("change your route") are for the free chart: the road is one fixed line, so only Wanted speaks there
    if (!b.def.quiet) this.events.push(...this.watch.step({
      t: this.runTime, heat: b.heat, cap: Math.max(1, Math.round(pursuitCap(b.heat) * this.survival.pursuit.cap)),
      elite: this.aliens.some((a) => !!a.elite), inbound: this.aliens.some((a) => !a.ward && !a.fleeing && a.kind !== 'freighter' && dhypot(a.x - s.x, a.z - s.z) < 260),
      hunch: this.sortie.nemesis.hunch, was: this.sortie.nemesis.was, behind: this.behind,
    }).filter((e) => !(this.flags.has(ON_ROAD) && e.type.startsWith('calloway'))));

    if (this.mineT > 0) this.mineT -= dt;

    // patching: supplies into a plate, once the ship has been left alone for a while
    if (this.plates < this.stats.maxPlates && this.supplies >= this.patchCost && this.sinceHit >= PATCH_QUIET) {
      if ((this.patchT += dt) >= PATCH_TIME) {
        this.patchT = 0;
        const used = this.patchCost;
        this.supplies -= used;
        this.repair(1);
        // the first patch of the Story says where the plate came from: the supplies (sim/firstdock.ts)
        const first = !!this.bk && lockLifted(this.flags) && !this.flags.has(PATCH_SEEN);
        if (first) this.flags.add(PATCH_SEEN);
        this.events.push({ type: 'patched', plates: this.plates, used, first });
      }
    } else this.patchT = 0;

    // keep the places clear: rock and bulwarks drift off them
    const st = this.stage;
    for (const w of st ? [...places(b), { kind: 'site' as const, x: st.x, z: st.z }] : places(b)) {
      const clear = w.kind === 'port' || w.kind === 'site' ? 30 : w.kind === 'audit' ? 40 : 24;
      for (const o of [...this.field.rocks, ...this.field.bulwarks]) {
        const dx = o.x - w.x, dz = o.z - w.z, d = dhypot(dx, dz) || 1, min = clear + o.r;
        if (d < min) { o.x = w.x + (dx / d) * min; o.z = w.z + (dz / d) * min; }
      }
    }

    // the paint shed's room: no rock or bulwark in or before it while the work is due
    if (b.yard && paintDue(this.flags)) {
      const c = { x: b.yard.x, z: b.yard.z };
      for (const o of [...this.field.rocks, ...this.field.bulwarks]) {
        const dx = o.x - c.x, dz = o.z - c.z, d = dhypot(dx, dz) || 1, min = YARD_CLEAR + o.r;
        if (d < min) { o.x = c.x + (dx / d) * min; o.z = c.z + (dz / d) * min; }
      }
    }

    const speed = dhypot(s.vx, s.vz) / topSpeed(this.hull);
    // the Expanse's hubs: the port is whichever hub is nearest (never swapped while she is close to the one she has)
    if (b.hubs && b.port && dhypot(s.x - b.port.x, s.z - b.port.z) > SAFE_R * 4) {
      let best = b.port, bd = dhypot(s.x - b.port.x, s.z - b.port.z);
      for (const h of b.hubs) { const d = dhypot(s.x - h.x, s.z - h.z); if (d < bd) { bd = d; best = h; } }
      b.port = best;
    }
    // the port: slow inside its ring, and the clamps take you
    const dp = b.port ? dhypot(s.x - b.port.x, s.z - b.port.z) : Infinity;
    if (b.port && dp > b.port.r) b.castOff = false;
    // the clamps stay open while a fight is on: slow at the ring and under attack, the port says no
    const ready = !!b.port && !b.castOff && dp < b.port.r && speed < DOCK_SPEED && this.phase === 'play';
    this.stepShield(dt, dp);
    this.stepSite(dt);
    this.stepYard(dt, speed);
    const nearDepot = !!b.port && dp < SAFE_R + SHIELD_NEAR;
    const held = (ready && (this.inDanger() || this.portShut)) || (this.shield && nearDepot);
    if (this.dockHeld && !held && (ready || nearDepot)) this.events.push({ type: 'dockCleared' });
    this.dockHeld = held;
    this.deniedT = Math.max(0, this.deniedT - dt);
    if (this.dockHeld && this.deniedT === 0) { this.deniedT = DENIED_EVERY; this.events.push(this.portShut ? { type: 'dockDenied', reason: 'Port shut to you · lie low to open it' } : { type: 'dockDenied' }); }
    if (ready && !this.dockHeld) {
      if ((b.dockT += dt) >= DOCK_TIME) this.dock();
    } else b.dockT = Math.max(0, b.dockT - dt * 2);

    this.stepClocks(b);
    this.stepGovPass(b);
    this.stepTravel(b, dt, speed);

    // Calloway: once she reaches the system, she opens a channel, and the rest is up to you
    if (!this.callowayMet && this.runTime >= this.callowayAt && this.command.state === 'idle' && this.phase === 'play' && b.blockade !== 'checkpoint') {
      this.callowayMet = true;
      const def = CARD_BY_ID.calloway_here;
      if (def) this.desk.offer(def, weightOf(def), this.runTime);
    }

    // the story beat: once, a little after arrival, if the journey has one due here
    const beat = b.def.story;
    const opening = !!beat && (CERRO_BEATS as readonly string[]).includes(beat);
    // on the road, entering a system: nothing is said, and no card or call opens, until the camera's arrival sweep and the system's title are done
    // and she has had a look round (FLOOR.arrival). After that every message takes turns, whatever kind it is (sim/floor.ts)
    const story = !!this.script && !opening && !this.tutor;
    this.floor.hush = story && !recovering(this.flags) && this.runTime < FLOOR.arrival;
    // (the last gate has its own pace: everyone who came is on the lane at once, and its Sentinel has questions)
    this.floor.spaced = story && this.bk?.def.script !== 'l_wane';
    // a hub's own job calls wait until she has met its story (at most HUB_CALL_WAIT s): she flies in, looks round, meets the story, then the work
    // (and HUB_CALL_AFTER s past it, so the story's own card and lines go first)
    // ...nor does one ring as she comes up on a story place, or in the PLACE_GAP s after it, however long she has been here (Pike's job rang a
    // second before Ma Saffi's card, 25 December 2026)
    const hub = this.bk?.def.hub, sp = hub ? this.storyPlace : null, hubWaits = !!sp && !this.area;
    const atStory = !!sp && (this.mover?.id === sp.def.id || dhypot(sp.x - this.ship.x, sp.z - this.ship.z) < sp.def.r + DOORSTEP);
    if (hubWaits || atStory) { this.hubMetAt = Infinity; this.hubMetGap = this.runTime - this.desk.arrived < HUB_CALL_WAIT && !this.area ? HUB_CALL_AFTER : PLACE_GAP; } else if (this.hubMetAt === Infinity) this.hubMetAt = this.runTime;
    // (...nor as she comes up on the gate's next need. And once the gate is open nobody rings at all: the system's story is done and the goal is
    // the way out; two calls in three used to come then. Somebody at a place she has flown into still says what is wrong there. Owner, 1 January 2027)
    const inPerson = !!this.area && this.dealt === this.area && this.hereArea?.sym !== 'dock';
    this.desk.waitGate = !!hub && ((this.hubOpen && !inPerson) || this.nextStepNear);
    this.desk.waitStory = !!hub && (atStory || (hubWaits && this.runTime - this.desk.arrived < HUB_CALL_WAIT) || (this.hubMetAt < Infinity && this.runTime - this.hubMetAt < this.hubMetGap));

    // in the first system past Cerro the archive opens once Ned has said the reboot woke it (stepFirst)
    const placed = b.def.first && beat === WAKE_BEAT;
    if (beat && !this.storyMade && !placed && !(beat === WAKE_BEAT && paintDue(this.flags)) && this.runTime >= (opening ? OPENING_AT : STORY_AT) && this.command.state === 'idle' && this.phase === 'play' && b.blockade !== 'checkpoint' && b.jumpT < 0) {
      this.storyMade = true;
      const def = CARD_BY_ID[beat];
      // Sam's card is the recovery's to deal, at 2 km from the dock, even after a load mid-recovery
      if (def && !this.heard.has(def.id) && !this.cardsSeen.has(def.id) && !(def.id === SAM_BEAT && recovering(this.flags))) {
        // the opening's chain begins at once and runs on its own: a pop-up a moment after the last
        if (opening) this.openComms(def);
        else this.desk.offer(def, weightOf(def), this.runTime);
      }
    }

    // her offer: once a sortie at most, when she has one to make (and is not here in person)
    const offer = b.def.nemesis.offer;
    if (offer && !this.offerMade && !this.callowayMet && this.runTime >= OFFER_AT && this.command.state === 'idle' && this.phase === 'play' && b.blockade !== 'checkpoint' && b.jumpT < 0) {
      this.offerMade = true;
      const def = CARD_BY_ID[offer];
      if (def) this.desk.offer(def, weightOf(def), this.runTime);
    }

    // a named captain: they find you once, and come their own way
    const cap = b.def.notice.captain, cdef = cap && CAPTAIN_BY_ID[cap.id];
    // (in a big system, never in the middle of its scene: along Oren's lights, or with somebody's favour under way)
    // (nor at the last gate: nobody but Calloway is in the way there)
    // (nor in the middle of a job off the board)
    const scene = this.hubNeed?.at === 'story' || this.hubNeed?.at === 'favour' || !!this.gathering || this.jobBoard.on(this);
    if (cap && cdef && !scene && !this.captainMet && this.runTime >= this.captainAt && this.command.state === 'idle' && this.phase === 'play' && b.blockade !== 'checkpoint' && b.jumpT < 0) {
      this.captainMet = true;
      const you = yourStrength(this.levels, this.plates), them = theirStrength({ ships: captainShips(cdef, form(cdef, cap.memory)) });
      if (turnsAway(cdef, cap.memory, you, them, this.rng)) {
        this.captainEnd = 'left';
        this.events.push({ type: 'captainLeft', id: cdef.id, name: cdef.name, text: cdef.lines.leave });
      } else { const cc = captainCard(cdef, cap.memory, you, them); this.desk.offer(cc, weightOf(cc), this.runTime); }
    }

    // the Jump Gate: a blockade's checkpoint is a comms card; an open lane may still have someone waiting
    const dl = dhypot(s.x - b.lane.x, s.z - b.lane.z);
    // (on the road it is not the first thing that happens: the system's own line is said before it. Close to the ring it waits for nothing)
    // (and at the last gate everyone who came has their say before Calloway has hers, unless Juno goes straight for the ring)
    const first = this.flags.has(ON_ROAD) && ((dl > b.lane.r * 2 && this.floor.leadsIn(this.runTime)) || (dl > TALK_R && !!this.gathering?.talking(this)));
    if (b.blockade === 'none' && dl < BLOCKADE_AT && !first && this.command.state === 'idle' && this.phase === 'play') {
      if (b.def.nemesis.finale) {
        // the last meeting: Calloway holds the lane to the Threshold herself
        b.blockade = 'checkpoint';
        this.callowayMet = true;
        this.flags.add(LAST_CALL);
        this.floor.drop((e) => e.type === 'ping' && !!this.script?.outdated(e.id, this.flags));
        this.openComms(b.def.nemesis.finale);
      } else if (b.def.blockade) {
        b.blockade = 'checkpoint';
        // Cerro's own: the registry reads the pilot first (content/story.ts); every later checkpoint is the generic one
        this.openComms((b.def.home && CARD_BY_ID.story_registry) || (b.def.checkpoint && CARD_BY_ID[b.def.checkpoint]) || CARD_BY_ID.checkpoint!);
      } else {
        b.blockade = 'done';
        // an open lane's toll is not every jump's: a roll, and not on the heels of another call; none in the first system past Cerro, whose story is enough, nor at a road gate, whose arrival is authored
        const def = !b.def.quiet && !b.def.safe && !b.def.first && !b.def.relay && !this.flags.has(ON_ROAD) && this.deskRng.next() < DESK.toll && this.desk.may('major', 'free', this.runTime) ? pickCard(this.commsCtx(), this.blocked(), this.rng, 'toll') : null;
        if (def) this.openComms(def);
      }
    }
    if (b.blockade === 'called' && this.command.state === 'idle' && !this.command.boss) b.blockade = 'done';

    // the Jump Gate: the drive charges on the way in (with the fluid in the tank) and the ship goes through the ring as soon as it is ready
    // the Narrows gate holds her while its scene plays: no spooling, so the script's lines are not held back as a jump's
    const inReach = dl < Math.max(APPROACH, b.spoolNeed * 46);
    // near the gate, the hold is told and its clock runs (she may wait short of the ring); in reach, it stops the drive
    const atGate = dl < Math.max(Math.min(HOLD_NEAR, dhypot(b.lane.x, b.lane.z) * 0.6), APPROACH, b.spoolNeed * 46);
    const gateHeld = atGate && this.gateHeld();
    if (gateHeld) this.heldAt = this.runTime;
    // from afar the gate is just as shut: the HUD and the ring show it (quietly; the notice waits until she is near the gate)
    if (!gateHeld) this.gateWhy = atGate ? '' : (this.holdOf()?.why ?? '');
    // with a chase on (Brook's transport), "fly through" is not what the open gate is for: a notice still waiting to say so goes
    const run = !!this.stage?.taken && !this.stage.result && !!this.stage.def.goal.run;
    if (run) this.floor.drop((e) => e.type === 'storyNotice' && e.headline === 'Jump Gate open' && e.reason === 'fly through');
    // a gate that held her and now lets her go says so
    if (atGate && !gateHeld && this.holdNoted && this.holdNoted !== 'open') {
      this.holdNoted = 'open';
      // (a stop's own "Ada’s key works" a moment ago already said the gate is open: one notice, not two)
      if (run) this.chaseTold = true;
      if (!this.floor.log.some((l) => l.kind === 'signal' && (l.id === 'Ada’s key works' || l.id === 'Gate controls bypassed') && this.runTime - l.t < KEY_TOLD)) this.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Jump Gate open', reason: run ? 'stop the transport first' : 'fly through', main: true });
    }
    // an open gate takes her as she flies through the ring: no fluid, no charge, no wait for the radio (owner, 28 November 2026)
    if (inReach && !gateHeld && this.phase === 'play' && dl < b.lane.r) {
      // a card answered in the ring may set off the next beat of its scene: the script has its turn before she jumps (the Seam: Ada's plan, then Sam)
      // (and so may the gate's own opening, with her already waiting in the ring)
      if (this.runTime - Math.max(this.lastAnswered, this.heldAt) < RING_BEAT) return;
      // a ship she has gone after is running for this very ring: a pass through it is part of the chase, not her leaving (Brook's card opened as
      // she reached the gate, she said yes, and the way back to his transport took her out of the system; 25 December 2026)
      if (run) {
        if (!this.chaseTold) { this.chaseTold = true; this.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Jump Gate open', reason: 'stop the transport first', main: true }); }
        return;
      }
      // a card of this stop already due opens here, before the jump: it is heard where it happens, not a system later (17 December 2026)
      // (the first system has no script: what Maud has to say, on its way as she reaches the ring, is its own)
      const id = this.comms || this.call ? null : this.nowCard?.id ?? this.script?.dueAtGate(this.runTime) ?? (b.def.first ? this.follows.find((f) => f.card === 'sentinel_covenant')?.card : undefined) ?? null;
      const due = id && !this.cardsSeen.has(id) ? CARD_BY_ID[id] : undefined;
      if (due) { this.nowCard = null; this.desk.queue = this.desk.queue.filter((a) => a.def.id !== due.id); this.openComms(due); return; }
      // or one a second or two away, the line before it told: the same
      const next = this.comms || this.call ? null : this.script?.nextAtGate(this.runTime, this.flags, this.tankCap ? this.fuel / this.tankCap : 0) ?? null;
      const card = next && 'card' in next.do && !this.cardsSeen.has(next.do.card) ? CARD_BY_ID[next.do.card] : undefined;
      if (next?.wall) this.flags.add(next.wall);
      if (card) { this.openComms(card); return; }
      this.jump();
    }
  }

  /** She crossed the open gate's ring in a chase and was told why it let her pass (once a system). */
  private chaseTold = false;
  /** When the gate last held her, near it. */
  private heldAt = -Infinity;

  /**
   * Claimed ground (content/profiles.ts Rules.claim): time spent in a feature with something to take in it
   * (rubble, wrecks, a seam) is noticed, slower the better the ship passes for something else. One warning, then a crew.
   */
  private claimT = 0;
  private claimed = 0;
  private claimNoted = false;
  private stepClaim(dt: number): void {
    const rule = this.bk?.def.rules?.claim, space = this.space;
    if (!rule || !space || this.claimed >= 2 || this.bk!.def.quiet || this.bk!.def.safe || this.bk!.def.netted) return;
    const s = this.ship;
    let rich = false;
    for (const f of this.air.from) if (FEATURES[f.def].purpose.includes('resource') && weightAt(f, s.x, s.z) * f.level > 0.5) rich = true;
    // those who stand well with the claimant are let linger; their enemies are not
    const who = rule.card === 'claim_guild' ? 'guild' : 'frontier';
    // a paid claim stands for the rest of the region; a crew that was fought comes sooner next time
    if (this.flags.has(`claim_paid_${who}`)) {
      if (rich && !this.claimNoted) { this.claimNoted = true; this.events.push({ type: 'ping', id: `claim_${this.sortie.system}_ok`, from: tr('Scope'), caller: 'unknown', text: tr('Already paid · help yourself'), moment: 'calm', system: this.sortie.name }); }
      return;
    }
    const grudge = this.flags.has(`claim_fought_${who}`) ? 0.6 : 1;
    this.claimT = rich ? this.claimT + dt * stealthOf(this.levels) / claimPatience(this.standing[who] ?? 0) / grudge : Math.max(0, this.claimT - dt * 0.6);
    if (this.claimed === 0 && this.claimT >= rule.after * 0.55) {
      this.claimed = 1;
      this.events.push({ type: 'ping', id: `claim_${this.sortie.system}_w`, from: tr('Scope'), caller: 'unknown', text: tr(rule.warn), moment: 'calm', system: this.sortie.name });
    }
    if (this.claimT >= rule.after && this.claimed === 1 && this.command.state === 'idle') {
      this.claimed = 2;
      // the crew hails first: pay, bluff, bill, or fight (a decision, so the world pauses)
      const def = CARD_BY_ID[rule.card];
      if (def && this.phase === 'play') this.openComms(def);
    }
  }

  /** The pursuit holds off for this system's calm (SortieDef.pace): after an answered card, or when the last pursuer is beaten. */
  private rest(): void {
    const b = this.bk;
    if (b?.chase) return;
    if (b?.def.pace) b.nextPursuit = Math.max(b.nextPursuit, this.runTime + b.def.pace.calm);
  }

  /**
   * The opening chase (sim/breakout.ts): the lane is set a fixed run ahead, and the pirates' reinforcements come
   * from behind in waves that grow. Called once, when the training ends; Story's first system only.
   */
  startChase(): void {
    const b = this.bk;
    if (!b || b.chase || b.def.quiet) return;
    const s = this.ship, dx = b.lane.x - s.x, dz = b.lane.z - s.z, d = dhypot(dx, dz) || 1;
    b.lane.x = s.x + (dx / d) * CHASE_LANE;
    b.lane.z = s.z + (dz / d) * CHASE_LANE;
    b.def = { ...b.def, lane: CHASE_LANE };
    b.heat = Math.max(b.heat, 0.25);
    b.chase = { t0: this.runTime, wave: 0 };
    b.nextPursuit = this.runTime + CHASE_FIRST;
    this.events.push({ type: 'chase' });
  }

  /** The pursuit: Custody hulls from behind (from home), now and then a Gutter crew from ahead, as often as the heat says. */
  private pursue(t: number): void {
    const b = this.bk!, s = this.ship;
    if (b.def.first && !this.stolen(t)) return;
    const cs = this.command.state;
    // ...and nobody follows her into a place to see that something else holds (the Hollows' swarm gate): a pursuer near it breaks off,
    // and none is sent while she is in it (a picket's fire there drew the Thren onto her on every visit, 24 December 2026)
    if (b.def.hub) {
      const held = b.def.hub.areas.find((a) => a.sight && a.script === this.area);
      const at = held && b.areas?.find((a) => a.script === held.script);
      if (at) {
        for (const al of this.aliens) if (!al.ward && !al.civil && !al.escort && al.faction !== 'thren' && al.mode !== 'leave' && dhypot(al.x - at.x, al.z - at.z) < at.r * 1.6) leave(al);
        b.nextPursuit = Math.max(b.nextPursuit, t + 12);
        return;
      }
    }
    if (b.def.quiet || cs === 'fight' || cs === 'inbound' || cs === 'hailing' || t < b.nextPursuit) return;
    // a hub system's port is respite: nothing comes for her inside its reach (content/hubs.ts)
    if (b.def.hub && b.port && !this.portShut && dhypot(b.port.x - s.x, b.port.z - s.z) < HUB_PORT_REACH) { b.nextPursuit = t + 12; return; }
    if (b.chase) return this.chaseWave(t);
    const regular = this.aliens.filter((a) => !a.escort && !a.extra).length;
    const cap = Math.max(1, Math.round(pursuitCap(b.heat) * this.survival.pursuit.cap));
    if (regular < cap) {
      const pick = pickPursuer(b.heat, this.rng, b.def.gutter, b.def.ahead);
      const v = VARIANTS[pick.variant]!;
      // behind: the bearing from the Jump Gate back past the ship, spread a little
      const home = datan2(-(s.z - b.lane.z), s.x - b.lane.x);
      const a = (pick.ahead ? home + Math.PI : home) + this.rng.range(-0.7, 0.7);
      const d = this.rng.range(115, 145);
      const at = { x: s.x + dcos(a) * d, y: 0, z: s.z - dsin(a) * d };
      const elite = this.rng.next() < pursuitElite(b.heat) * this.survival.pursuit.elite + b.def.notice.elite ? pickElite(v.kind, v.faction, this.rng) : null;
      const lead = this.spawnHostile(v.id, at, elite);
      // a pair, once the heat is up
      if (b.heat > 0.35 && regular + 1 < cap && ALIEN_TYPES[v.kind].role === 'interceptor' && this.rng.next() < 0.5) {
        const wing = this.spawnHostile(v.id, { x: at.x + dsin(a) * 5, y: at.y + 1.5, z: at.z + dcos(a) * 5 });
        wing.modeT = lead.modeT + 0.6;
        wing.lead = lead.id; wing.slot = 1;
      }
    }
    // hunters: a faction that has marked you sends its pursuit oftener
    b.nextPursuit = t + pursuitInterval(b.heat) * b.def.notice.pursuit * this.survival.pursuit.gap * this.rng.range(0.8, 1.2);
  }

  /** When the paint was done in the first system past Cerro (Infinity: not yet): the pursuit counts from it. */
  private stolenAt = Infinity;
  private stolenSaid = 0;
  /** Ned has said what he found under her decking. */
  private nedSaid = false;

  /** The first system past Cerro, after the work: Ned says what he found, and the archive in the core the reboot woke opens straight after. */
  private stepFirst(): void {
    const t = this.runTime;
    // Ned, once the cut scene is over: the core under her decking. He says what the herald would, so the message follows his line at once
    if (this.yardAt !== Infinity && this.phase === 'play' && !this.nedSaid && t - this.yardAt >= NED_AT) {
      this.nedSaid = true;
      this.flags.add(PARTITION);
      this.radioLines('cue_ned_core', tr(PAINTER), 'frontier', [tr(NED_FOUND)]);
      if (!this.flags.has('archive_woke') && !this.cardsSeen.has(WAKE_BEAT)) { this.wakeHerald = true; }
      return;
    }
    // (the message opens off his line going out, speak(); should the line never go out, it opens all the same)
    if (this.nedSaid && this.letterDue && this.phase === 'play' && t - this.yardAt >= NED_AT + 20 && !this.follows.some((f) => f.card === WAKE_BEAT)) this.follows.push({ card: WAKE_BEAT, at: t, quick: true });
    // a save made between the paint and the archive: at a free moment, the stored message comes with its herald
    if (this.yardAt === Infinity && painted(this.flags) && !this.flags.has('archive_woke') && !this.cardsSeen.has(WAKE_BEAT) && !this.wakeHerald && !this.follows.some((f) => f.card === WAKE_BEAT)
      && !this.docked && this.phase === 'play' && this.scriptFree(this.busy(), t)) {
      this.follows.push({ card: WAKE_BEAT, at: t });
    }
  }
  /**
   * Ned's yard to the old letter (owner, 27 November 2026: the objective showed before the message): from the work until the letter is read
   * the objective is Ned's, and the gate and the relay wait for the letter that names them.
   */
  get letterDue(): boolean {
    return !!this.bk?.def.first && this.yardAt !== Infinity && !this.flags.has('archive_woke') && !this.cardsSeen.has(WAKE_BEAT);
  }
  /** The archive's herald has been shown (it comes before the paint card; the archive's message follows that card's answer). */
  private wakeHerald = false;
  /** Ned's yard: how long she has held in its ring (the ring fills as it goes), and when the work was done (runTime; Infinity: not yet). */
  yardT = 0;
  yardAt = Infinity;
  /** The autopilot's part in Ned's yard: 0 none, 1 flying to the pad, 2 held while the zaps run (yardT counts), 3 shut down with the rebooting loader (yardT counts), 4 rebooted and flying out. */
  yardPhase = 0;
  /** The shut-down screen with its rebooting loader: 0 to 1 through the reboot, -1 when it is not up. */
  get yardReboot(): number { return this.yardPhase === 3 ? Math.min(1, this.yardT / YARD_REBOOT) : -1; }
  /** How glitched the HUD is, 0 to 1 (1: dark): rising through the zaps, dark at the reboot, flickering back after. */
  get yardGlitch(): number {
    if (this.yardPhase === 2) return Math.min(1, this.yardT / YARD_ZAP) * 0.85;
    if (this.yardPhase === 3) return 1;
    if (this.yardAt === Infinity) return 0;
    const e = this.runTime - this.yardAt;
    if (e < YARD_DARK) return 1;
    return e < YARD_BOOT ? 0.55 * (1 - (e - YARD_DARK) / (YARD_BOOT - YARD_DARK)) : 0;
  }
  private yardBeat = 0;
  /** Ned's yard is a cut scene with a skip (owner, 14 December 2026: a scene the player watches is fine, a timer is not). */
  get yardSkippable(): boolean { return this.phase === 'play' && !this.nedSaid && (this.yardPhase >= 1 || (this.yardAt !== Infinity && this.letterDue)); }
  /** Skip to the end of Ned's work: the paint and the name are done, Ned says what he found now, and the letter follows him. */
  skipYard(): void {
    if (!this.yardSkippable) return;
    if (this.yardPhase >= 1 && this.yardPhase <= 3) { this.yardPhase = 3; this.yardT = YARD_REBOOT; this.stepYard(0, 0); }
    // (the rename's title and the glitch's tail have played by now: Ned's line is next)
    this.yardAt = Math.min(this.yardAt, this.runTime - NED_AT);
    this.yardBeat = Math.max(this.yardBeat, 1);
    this.floor.cut(this.runTime);
  }
  /** The first system past Cerro: the hull is not reported stolen yet, so nothing there explains Wanted yet (main.ts holds the note). */
  get beforeReport(): boolean { return !!this.bk?.def.first && this.runTime < this.stolenAt + STOLEN.notice + STOLEN.explain; }

  /**
   * The first system past Cerro (sim/postjump.ts): nobody hunts the Wayward while she is still the company's. Once
   * Sam's code has lifted the lock, Sam tells her where the fluid is, the company reports the hull stolen, and only
   * then does the first Custody hull come (STOLEN). Returns whether the pursuit may run.
   */
  private stolen(t: number): boolean {
    // the clock starts once the old letter is read: nothing comes over Ned's work or the letter
    if (!painted(this.flags) || this.letterDue) return false;
    const b = this.bk!;
    if (this.stolenAt === Infinity) { this.stolenAt = t; b.nextPursuit = Math.max(b.nextPursuit, t + STOLEN.pursuit); }
    const since = t - this.stolenAt, name = b.def.name;
    if (this.stolenSaid === 0 && since >= STOLEN.sam) {
      this.stolenSaid = 1;
    }
    if (this.stolenSaid === 1 && since >= STOLEN.notice) {
      this.stolenSaid = 2;
      this.events.push({ type: 'storyNotice', tone: 'amber', headline: STOLEN_NOTICE[0], reason: STOLEN_NOTICE[1] });
    }
    return t >= this.stolenAt + STOLEN.pursuit;
  }

  /**
   * Ned's yard (owner, 5 November 2026): a place to dock, like the depot. Ease into its ring and hold still (slow, no fight on) and the
   * work is done at once: the hull is repainted and renamed (the reveal plays), the call sign is WAYWARD, a card says what happened,
   * and the archive follows later.
   */
  private stepYard(dt: number, speed: number): void {
    const b = this.bk!, y = b.yard;
    // the light is back on her new colours: the new name comes up, like a film's title
    if (this.yardAt !== Infinity && this.yardBeat < 2) {
      const e = this.runTime - this.yardAt;
      if (e >= YARD_TITLE_AT) { this.yardBeat = 2; this.events.push({ type: 'yardDone', n: 2 }); }
    }
    if (this.yardPhase === 4) { if (this.runTime - this.yardAt >= YARD_AUTO_END) this.yardPhase = 0; return; }
    if (!y || !paintDue(this.flags) || this.docked || this.phase !== 'play') { this.yardPhase = 0; this.yardT = 0; return; }
    const d = dhypot(this.ship.x - y.x, this.ship.z - y.z);
    if (this.yardPhase === 0) {
      // in the ring: the autopilot takes her to the pad (no fight on)
      if (d < y.r && !this.inDanger()) { this.yardPhase = 1; this.yardT = 0; }
      return;
    }
    this.yardT += dt;
    if (this.yardPhase === 1) {
      if ((d < 4 && speed < 0.4) || this.yardT > 12) { this.yardPhase = 2; this.yardT = 0; }
      return;
    }
    // held on the pad while the zaps run, then the ship shuts down and reboots (the loader), and then the work shows
    if (this.yardPhase === 2) { if (this.yardT >= YARD_ZAP) { this.yardPhase = 3; this.yardT = 0; } return; }
    if (this.yardT < YARD_REBOOT) return;
    this.yardPhase = 4;
    this.yardT = 0;
    this.yardAt = this.runTime;
    this.yardBeat = 0;
    this.flags.add(PAINTED);
    this.flags.add(RENAMED);
    this.events.push({ type: 'yardDone', n: 0 });
    // Ned says what he did and what he found (stepFirst); the archive in the partition follows
  }

  /** The way out of Ned's yard: the unit vector from the yard toward the company's dock, which its open front faces. */
  yardFront(): { x: number; z: number } {
    const y = this.bk?.yard, a = this.bk?.audit;
    if (!y || !a) return { x: 0, z: 1 };
    const dx = a.x - y.x, dz = a.z - y.z, n = dhypot(dx, dz) || 1;
    return { x: dx / n, z: dz / n };
  }

  /** One wave of the opening chase: heavier and more of them each time, always from behind. */
  private chaseWave(t: number): void {
    const b = this.bk!, c = b.chase!, s = this.ship;
    const regular = this.aliens.filter((a) => !a.escort && !a.extra).length;
    if (regular < chaseCap(c.wave)) {
      const v = VARIANTS[chaseHull(c.wave)]!;
      const home = datan2(-(s.z - b.lane.z), s.x - b.lane.x);
      const n = c.wave >= 3 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = home + this.rng.range(-0.6, 0.6), d = this.rng.range(85, 115);
        this.spawnHostile(v.id, { x: s.x + dcos(a) * d, y: this.rng.range(-3, 10), z: s.z - dsin(a) * d });
      }
      this.events.push({ type: 'squad', label: chaseLabel(c.wave) });
      c.wave++;
    }
    b.nextPursuit = t + chaseGap(c.wave) * this.rng.range(0.9, 1.1);
  }

  /**
   * The Thren, where the chart has them: a knot of motes (and a web layer
   * leading, where they are thick), from any side, oftener where they are
   * thicker. The Cyrite aboard draws them on the chart (sim/scatter.ts), so a
   * rich ship lands among more of them. They hold off while a capital ship is engaged,
   * and at the Slow Door for as long as she lets the ones on the gate pass (sim/residents.ts).
   */
  private swarm(t: number): void {
    const b = this.bk!, s = this.ship, thren = b.def.thren ?? 0;
    if (b.def.quiet || t < b.nextSwarm || this.residents.truce) return;
    const cs = this.command.state;
    if (cs === 'fight' || cs === 'inbound' || cs === 'hailing') { b.nextSwarm = t + 10; return; }
    const a = this.rng.range(0, Math.PI * 2), d = this.rng.range(120, 150);
    const at = { x: s.x + dcos(a) * d, y: this.rng.range(-2, 10), z: s.z - dsin(a) * d };
    const lead = thren >= SWARM_WEAVER ? this.spawnHostile('weaver', at) : null;
    const n = swarmSize(thren);
    for (let i = 0; i < n; i++) {
      const k = (i / n) * Math.PI * 2;
      const m = this.spawnHostile('mote', { x: at.x + dcos(k) * 7, y: at.y + this.rng.range(-2, 3), z: at.z + dsin(k) * 7 }, null, true);
      m.modeT = (lead?.modeT ?? 0) + i * 0.25;
    }
    this.events.push({ type: 'squad', label: 'Thren swarm' });
    // a Sentinel she convinced warns her down the lanes, as the Sentinels used to warn everyone (docs/SENTINELS.md)
    // (the first of all is ADA-1's to speak of: meetThren)
    const told = [...this.flags].filter((f) => f.startsWith('relay_') && f.endsWith('_trusted')).length;
    if (told && (this.flags.has(THREN_MET) || this.flags.has(THREN_SIGHTED)) && t - (b.swarmWarned ?? -Infinity) >= 90) {
      b.swarmWarned = t;
      this.radioLines(`swarm_warn_${Math.round(t)}`, tr(sentinelFrom(awakeSentinels(this.flags).at(-1))), 'sentinel', [tr(this.flags.has(SWARM_TOLD) ? SWARM_WARN_AGAIN[told % SWARM_WARN_AGAIN.length]! : SWARM_WARN)], 0);
      this.flags.add(SWARM_TOLD);
    }
    b.nextSwarm = t + swarmGap(thren) * (this.flags.has('escorts_barred') ? ESCORTS_BARRED : 1) * this.rng.range(0.8, 1.2);
  }

  /**
   * Gunfire inside a swarm draws more (docs/archive/STORY_DIRECTION.md, plan priority 3):
   * a shot with Thren hulls close by brings the next knot within SWARM_DRAWN,
   * once, until every Thren hull is gone (no endless chain for a pilot who fights them).
   * The flags let the script notice, here and at a stop (`thren_drawn_<stop>`).
   */
  private gunfireDraws(t: number): void {
    const b = this.bk!, s = this.ship;
    if (b.def.quiet || (b.def.thren ?? 0) <= 0.05) return;
    // (a hub's resident is scenery: it neither draws a knot nor holds the next one back; sim/residents.ts)
    const thren = this.aliens.filter((a) => a.faction === 'thren' && !this.residents.owns(a));
    // one drawn knot at a time: a fight with them must be one a pilot can finish
    if (!thren.length) { b.drawn = false; return; }
    if (b.drawn || !thren.some((a) => dhypot(a.x - s.x, a.z - s.z) < THREN_JAM)) return;
    b.drawn = true;
    b.nextSwarm = Math.min(b.nextSwarm, t + SWARM_DRAWN);
    this.flags.add('thren_drawn');
    if (b.def.script) this.flags.add(`thren_drawn_${b.def.script}`);
  }

  /**
   * The first Thren hull she meets in the Story, wherever it is: ADA-1 says who they are and what to do about it, at once, over whatever is
   * on the radio (the first sight of them is when it matters). Once a journey; a save that has met them already has `thren_met`.
   */
  private meetThren(): void {
    if (this.flags.has(THREN_MET) || this.flags.has(THREN_SIGHTED) || !this.flags.has(ON_ROAD) || this.tutor || !this.alive) return;
    const s = this.ship;
    if (!this.aliens.some((a) => a.faction === 'thren' && dhypot(a.x - s.x, a.z - s.z) < THREN_SIGHT)) return;
    this.flags.add(THREN_SIGHTED);
    this.flags.add(THREN_MET);
    this.bk!.swarmWarned = this.runTime;
    this.radioLines('now_thren', tr(ADA), 'core', [tr(THREN_FIRST)], 0);
  }

  /** Navigation scrambles near Thren hulls, and settles once they are gone. */
  private jam(dt: number): void {
    const s = this.ship;
    const near = this.aliens.some((a) => a.faction === 'thren' && dhypot(a.x - s.x, a.z - s.z) < THREN_JAM);
    this.navNoise = near ? Math.min(1, this.navNoise + dt * 0.8) : Math.max(0, this.navNoise - dt * 0.5);
  }

  /** A rock mined with the lasers: everything in it falls out for the tractor, and nothing is left to split. */
  private mineRock(r: Rock): void {
    const y = rockYield(r.kind, r.size);
    const i = this.field.rocks.indexOf(r);
    if (i >= 0) this.field.rocks.splice(i, 1);
    this.run.mined++;
    this.run.rocks++;
    this.kills++;
    if (!this.bk!.def.quiet) this.bk!.heat = Math.min(1, this.bk!.heat + HEAT_MINE * MINE_WORK[r.size] * this.survival.heat.mine);
    const points = Math.round(ROCK_POINTS[r.size] * ROCK_KINDS[r.kind].points * 1.5);
    this.addScore(points, 'rocks');
    const R = this.survival.rock, ore = this.share(y.ore, R.ore), cyrite = this.share(y.cyrite, R.cyrite);
    if (ore) this.loot('rock', 'ore', ore, r.x, r.z, 3, r.vx, r.vz);
    if (cyrite) this.loot('rock', 'cyrite', cyrite, r.x, r.z, 3, r.vx, r.vz);
    // Krail: what a break would give by chance, sure when mined
    const K = ROCK_KINDS[r.kind];
    this.loot('rock', 'crystal', this.share(K.crystals[r.size]! * ROCK_KRAIL * MINE_KRAIL, R.krail * this.income), r.x, r.z, 3, r.vx, r.vz);
    if (r.kind === 'volatile') this.blast(r.x, 0, r.z, VOLATILE_BLAST, VOLATILE_DAMAGE, 'laser', 'volatile', 1, true);
    this.events.push({ type: 'rockMined', id: r.id, x: r.x, z: r.z, r: r.r, vx: r.vx, vz: r.vz, size: r.size, kind: r.kind, ore, cyrite, points });
  }

  private dock(): void {
    const b = this.bk!;
    this.lapse();
    b.dockT = 0;
    b.docks++;
    this.run.docked++;
    this.docked = true;
    this.phase = 'dock';
    if (this.boat) { this.boat = null; this.mover = null; } // she has come to them after all
    this.run.ports.push(b.port!.name);
    const s = this.ship;
    s.vx = s.vz = 0;
    if (!b.portCooled) { b.portCooled = true; b.heat = Math.max(0, b.heat - DOCK_COOL - this.fx.dockCool); }
    // the pickups in the tractor's reach come aboard with you
    for (const pk of [...this.pickups]) if (dhypot(pk.x - s.x, pk.z - s.z) < this.stats.tractor) { this.pickups.splice(this.pickups.indexOf(pk), 1); this.collect(pk); }
    this.events.push({ type: 'docked', name: b.port!.name });
    this.firstDock = beginFirstDock(this);
    this.settleJobs('port');
    // the training's work bay is a settlement, one panel, and then straight back to flight (sim/tutor.ts)
    settleAtBay(this);
  }

  /** What the port here charges (Cerro's prices outside a sortie), less what the ship's contacts knock off, and the survival mode's rate for ore. */
  get prices(): Prices {
    // the rows are written in chits; the port charges in Cyrite
    const p = discounted(this.bk?.prices ?? HOME.port!.prices, this.levels);
    return { ...p, supplies: cy(p.supplies), plate: cy(p.plate) };
  }

  /** The most supplies the ship holds: the racks add to it. */
  get supplyMax(): number {
    return SUPPLIES_MAX + this.fx.hold;
  }

  /** What a lump of scrap is worth, in chits (a fifth of a Cyrite): the port's price for it, at the survival mode's rate. */
  get scrapValue(): number {
    return Math.max(1, Math.round(SCRAP_PRICE * this.survival.voyage.ore));
  }

  /** Supplies a patch takes: the machine shop saves some. */
  get patchCost(): number {
    return Math.max(1, PATCH_COST - this.fx.patch);
  }

  /** Whether a thing can be had at the port now. */
  canBuy(item: PortItem): boolean {
    if (this.phase !== 'dock') return false;
    if (item === 'fuel') return !!this.bk && this.fuel < this.tankCap && this.cyrite >= this.fluidPrice;
    if (this.cyrite < this.prices[item]) return false;
    if (item === 'plate') return this.plates < this.stats.maxPlates;
    return this.supplies < this.supplyMax;
  }

  /** At the port: buy one of something, with Cyrite. */
  buy(item: PortItem): boolean {
    useIds(this.ids);
    if (!this.canBuy(item)) return false;
    if (item === 'fuel') { this.cyrite -= this.fluidPrice; this.fuel++; return true; }
    this.cyrite -= this.prices[item];
    if (item === 'supplies') { this.supplies++; if (this.firstDock) this.firstDock.bought++; }
    else this.repair(1);
    return true;
  }

  /** The yard mends the hull for nothing while the ship is docked: no plates to buy. Returns how many came back. */
  mendAtDock(): number {
    if (this.phase !== 'dock') return 0;
    const before = this.plates;
    this.repair(this.stats.maxPlates - before);
    return this.plates - before;
  }

  /** What the port would do for a sensible stop now (sim/stop.ts): the tank up to the jump first. */
  planStop(): Stop {
    return planStop({ supplyMax: this.supplyMax, cyrite: this.cyrite, prices: this.prices, jumpCost: this.jumpCost, fuel: this.fuel, fluidPrice: this.fluidPrice, supplies: this.supplies, plates: this.plates, maxPlates: this.stats.maxPlates });
  }

  /** At the port: the sensible stop. Returns what it did. */
  sensibleStop(): Stop {
    const plan = this.planStop();
    if (this.phase !== 'dock') return { fuel: 0, supplies: 0, plate: 0, cyrite: 0 };
    for (const item of ['fuel', 'supplies', 'plate'] as const) for (let i = 0; i < plan[item]; i++) this.buy(item);
    return plan;
  }

  /** Docked: the journey plotted another lane out of here (sim/journey.ts replot). The Jump Gate stays where it is. */
  replot(dest: string, jumpCost: number): boolean {
    const b = this.bk;
    if (!b || this.phase !== 'dock') return false;
    b.def = this.sortie = { ...b.def, dest, jumpCost };
    b.jumpCost = jumpCost;
    return true;
  }

  /** Cast off. A moment of grace to get clear. */
  undock(): void {
    if (this.phase !== 'dock') return;
    this.docked = false;
    this.phase = 'play';
    if (this.bk) this.bk.castOff = true;
    // the guided first visit is over, whatever she did; a hub's dock step ("Restock") is met by leaving it (content/hubs.ts)
    if (this.firstDock) this.flags.add(TAUGHT);
    this.firstDock = null;
    if (this.bk?.def.hub) this.flags.add(`restocked_${this.bk.def.hub.stop}`);
    this.ship.invuln = Math.max(this.ship.invuln, 2);
  }

  /** Into the lane: the ship is gone (the drive burns no fluid since 28 November 2026). */
  private jump(): void {
    const b = this.bk!, s = this.ship;
    // the beats this stop still owed are carried on, as a gate that let her go always did
    this.script?.release(this.flags, this.tankCap ? this.fuel / this.tankCap : 0);
    // what was still to be said about here goes to the log, not on screen in the next system (owner, 17 December 2026)
    for (const r of this.script?.dropLocal() ?? []) if ('radio' in r.do) this.unheard.push({ from: tr(r.do.radio.from), caller: r.do.radio.caller, text: tr(r.do.radio.text) });
    this.settleJobs('lane');
    this.run.escaped = true;
    this.run.cyriteLeft = this.cyrite;
    this.run.cause = 'escaped';
    this.addScore(5000 + (this.cyrite + this.fuel) * 50 + this.plates * 500, 'events');
    b.jumpT = JUMP_T;
    s.invuln = 99;
    this.dropLessonLines();
    this.events.push({ type: 'jumped', x: s.x, z: s.z });
  }

  /** Clocks: boosters, the chain, shields, regeneration. */
  private tick(dt: number): void {
    const st = this.stats;
    for (const k of POWERS) if (this.powers[k] > 0 && !STOCKED.has(k)) this.powers[k] = Math.max(0, this.powers[k] - dt);
    if (this.cloakT > 0) this.cloakT = Math.max(0, this.cloakT - dt);
    if (this.decoy && (this.decoy.t -= dt) <= 0) this.decoy = null;
    if (this.repairCd > 0) this.repairCd -= dt;
    if (this.boostCd > 0) this.boostCd -= dt;
    if (this.chain > 0 && (this.chainT -= dt) <= 0) this.chain = 0;
    if (this.surgeN > 0 && (this.surgeT -= dt) <= 0) this.surgeN = 0;
    this.sinceHit += dt;
    this.spoolKnockT = Math.max(0, this.spoolKnockT - dt);
    if (this.shieldT > 0) this.shieldT = Math.max(0, this.shieldT - dt);
    else if (this.shields < st.shieldMax && this.alive) {
      const was = Math.floor(this.shields);
      this.shields = Math.min(st.shieldMax, this.shields + dt / st.shieldRecharge);
      if (Math.floor(this.shields) > was) this.events.push({ type: 'shieldUp', charges: Math.floor(this.shields) });
    }
    // the arcade mends itself (below); the Story mode's regenerative hull grows a plate back
    if (st.regen > 0 && this.bk && this.alive && this.plates < st.maxPlates && this.sinceHit >= st.regen) {
      this.plates++;
      this.sinceHit = 0;
      this.run.platesGained++;
      this.events.push({ type: 'regen', plates: this.plates });
    }
    // how hard the fights have pressed lately: the most hostiles inside 60 m, fading over about forty seconds (the bay's advice, sim/advice.ts)
    {
      const sh = this.ship;
      let close = 0;
      for (const a of this.aliens) if (!a.fleeing && !a.ward && dhypot(a.x - sh.x, a.z - sh.z) < 60) close++;
      this.closePressed = Math.max(close, this.closePressed * (1 - dt / 40));
    }
    this.bayDue(dt);
    if (!this.bk && this.alive) {
      const news = stepMend(this.mend, { sinceHit: this.sinceHit, plates: this.plates, maxPlates: st.maxPlates, danger: this.inDanger(), stats: st }, dt);
      if (news === 'start') this.events.push({ type: 'mendStart' });
      else if (news === 'plate' && this.repair(1)) {
        this.run.platesMended++;
        this.events.push({ type: 'mended', plates: this.plates });
      }
    }
  }

  /** Is anything dangerous near: a hostile that has committed to a fight inside SELF_REPAIR.danger, fire close by, or a capital ship? */
  inDanger(): boolean {
    const s = this.ship, cs = this.command.state;
    if (cs === 'fight' || cs === 'inbound') return true;
    for (const a of this.aliens) if (this.committed(a) && dhypot(a.x - s.x, a.z - s.z) < SELF_REPAIR.danger) return true;
    for (const sh of this.shots) if (dhypot(sh.x - s.x, sh.z - s.z) < SELF_REPAIR.fireDanger) return true;
    return false;
  }

  /**
   * The depot shield (every depot, every system). While a fight is on near the
   * depot it raises the field: the ship cannot cross the edge, and enemy fire
   * that reaches the edge is absorbed. It never comes up while the ship is
   * already inside, and it drops a moment after the fight is over.
   */
  /** The port's mood from what is going on round its ring. */
  private stepSite(dt: number): void {
    const port = this.bk?.port;
    if (!port) { this.portSite.reset(); return; }
    let fight = 0, ships = 0;
    for (const a of this.aliens) {
      if (dhypot(a.x - port.x, a.z - port.z) > BUSY_R) continue;
      if (a.ward) ships++; else if (this.committed(a)) fight++;
    }
    this.portSite.step(dt, { shield: this.shield, fight, heat: this.bk!.heat, ships });
    this.stepWorks(dt, port);
  }

  private flakT = 0;
  /** Pickups the yard crane has taken hold of (ids), so each is claimed once. */
  private craned = new Set<number>();

  /**
   * What the holder's port does about what it senses. A Holdfast's flak shoots the rock drifting in and any
   * hostile hull near the ring, twice as often once the port is alert. The Gutter yard's crane hauls loose
   * salvage that would soon be lost to the ring's edge and keeps it a while, so a fight does not cost the loot.
   */
  private stepWorks(dt: number, port: { x: number; z: number }): void {
    const holder = this.bk?.def.holder;
    if (holder === 'holdfast') {
      if ((this.flakT -= dt) > 0) return;
      this.flakT = this.portSite.mood === 'alert' || this.portSite.mood === 'shut' ? FLAK_EVERY_ALERT : FLAK_EVERY;
      const aim: Array<{ x: number; z: number; hit: () => void; d: number }> = [];
      for (const r of this.field.rocks) {
        const d = dhypot(r.x - port.x, r.z - port.z);
        if (d > FLAK_R || d < SAFE_R * 0.5) continue;
        // only what is drifting in
        if ((port.x - r.x) * r.vx + (port.z - r.z) * r.vz <= 0) continue;
        aim.push({ x: r.x, z: r.z, d, hit: () => { this.damageRock(r, FLAK_DAMAGE, 'hazard', r.x, 0, r.z); } });
      }
      for (const a of this.aliens) {
        const d = dhypot(a.x - port.x, a.z - port.z);
        if (d > FLAK_R || !this.committed(a)) continue;
        aim.push({ x: a.x, z: a.z, d, hit: () => { this.hurtAlien(a, FLAK_DAMAGE, 'hazard', a.x, 0, a.z); } });
      }
      aim.sort((p, q) => p.d - q.d);
      for (const t of aim.slice(0, 2)) {
        this.events.push({ type: 'blast', x: t.x, y: 0, z: t.z, radius: 1.6, kind: 'bomblet' });
        t.hit();
      }
    } else if (holder === 'gutter') {
      for (const p of this.pickups) {
        if (!LOOSE.has(p.kind)) continue;
        const dx = port.x - p.x, dz = port.z - p.z, d = dhypot(dx, dz) || 1;
        if (d > CRANE_R || d < SAFE_R * 0.8) continue;
        if (!this.craned.has(p.id)) {
          if (p.life > 3) continue;
          this.craned.add(p.id);
          p.life = CRANE_KEEP;
        }
        p.vx += (dx / d) * CRANE_PULL * dt;
        p.vz += (dz / d) * CRANE_PULL * dt;
      }
      if (this.craned.size > 64) { const ids = new Set(this.pickups.map((p) => p.id)); for (const id of this.craned) if (!ids.has(id)) this.craned.delete(id); }
    }
  }

  /** The port's mood now (calm when there is none). */
  get portMood(): Mood { return this.portSite.mood; }

  private stepShield(dt: number, dp: number): void {
    const port = this.bk?.port;
    if (!port) { this.shield = false; return; }
    const was = dhypot(this.prev.x - port.x, this.prev.z - port.z);
    if (was < SAFE_R) { this.shield = false; this.shieldHold = 0; return; }
    const fight = this.inDanger() || this.aliens.some((a) => this.committed(a) && dhypot(a.x - port.x, a.z - port.z) < SHIELD_FIGHT_R);
    if (fight) { this.shield = true; this.shieldHold = SHIELD_HOLD; }
    else if (this.shield && (this.shieldHold -= dt) <= 0) this.shield = false;
    if (!this.shield) return;
    // the edge holds the ship: pushed back out, the inward drift gone
    const s = this.ship;
    if (dp < SAFE_R + 0.5) {
      const nx = (s.x - port.x) / (dp || 1), nz = (s.z - port.z) / (dp || 1);
      s.x = port.x + nx * (SAFE_R + 0.5); s.z = port.z + nz * (SAFE_R + 0.5);
      const vin = s.vx * nx + s.vz * nz;
      if (vin < 0) { s.vx -= vin * nx; s.vz -= vin * nz; }
    }
    // enemy fire that meets the edge is absorbed
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i]!;
      if (dhypot(sh.x - port.x, sh.z - port.z) < SAFE_R) this.shots.splice(i, 1);
    }
  }

  /**
   * The damping field is a wall as well as a dead zone: fire from outside stops at the ring (lasers, torpedoes, hostile
   * shots and webs), and rock is held out of it, turned at the edge like a hull. Nothing crosses it either way.
   */
  private stepFieldWall(): void {
    const b = this.bk;
    if (!b) return;
    // (the Jump Gate has no damping field since 28 November 2026, owner: "I dislike that safe zone"; the depot keeps its own)
    const rings = [...(b.hubs ?? (b.port ? [b.port] : []))];
    const inside = (x: number, z: number) => rings.some((k) => dhypot(x - k.x, z - k.z) < SAFE_R);
    for (const list of [this.bolts, this.torps, this.shots, this.webs] as Array<Array<{ x: number; z: number }>>) {
      for (let i = list.length - 1; i >= 0; i--) if (inside(list[i]!.x, list[i]!.z)) list.splice(i, 1);
    }
    for (const r of this.field.rocks) {
      for (const k of rings) {
        const dx = r.x - k.x, dz = r.z - k.z, d = dhypot(dx, dz) || 0.01, edge = SAFE_R + r.r;
        if (d >= edge) continue;
        const nx = dx / d, nz = dz / d;
        r.x = k.x + nx * edge; r.z = k.z + nz * edge;
        const vin = r.vx * nx + r.vz * nz;
        if (vin < 0) { r.vx -= 2 * vin * nx; r.vz -= 2 * vin * nz; }
      }
    }
  }

  /** A hostile that has committed to a fight with the ship. */
  committed(a: Alien): boolean {
    return !(a.fleeing || a.ward || ALIEN_TYPES[a.kind].fire === 'none' || a.mode === 'patrol' || a.mode === 'watch' || a.mode === 'brawl');
  }

  /** How many committed hostiles are inside the danger range: the live count the port quotes when it refuses the clamps. */
  engaged(): number {
    const s = this.ship;
    return this.aliens.filter((a) => this.committed(a) && dhypot(a.x - s.x, a.z - s.z) < SELF_REPAIR.danger).length;
  }

  /** Inside the depot's safe ring (or a meeting's): nothing hurts the ship here and hostile hulls keep out. The Jump Gate has none. */
  get safe(): 'lane' | 'port' | 'place' | null {
    const b = this.bk;
    if (!b || !this.alive) return null;
    const s = this.ship;
    if (b.port && dhypot(s.x - b.port.x, s.z - b.port.z) < SAFE_R) return 'port';
    // a meeting: the civilian hull's beacon holds every gun cold inside its ring, so she can hold alongside while hunted
    const sp = this.storyPlace;
    if (sp && 'hold' in sp.def.act && dhypot(s.x - sp.x, s.z - sp.z) < sp.def.r) return 'place';
    return null;
  }

  /**
   * The ship's alert, three steps, what the HUD shows and what the refit bay
   * opens on:
   *   clear  · nothing hostile about: the HUD stays quiet, the bay opens
   *   yellow · you are being observed: a hull close by or looking you over, a
   *            capital ship on its way; nobody has committed yet, the bay stays shut
   *   red    · you are being directly targeted: a committed hostile close, fire
   *            near, a capital ship engaged (inDanger)
   */
  alert(): Alert {
    if (this.review || this.safe) return 'clear';
    if (!this.alive || this.inDanger()) return 'red';
    const s = this.ship, cs = this.command.state;
    if (cs === 'sighted') {
      // a capital ship that has not noticed you is only on the map; yellow once it starts to
      if ((this.command.boss?.aware ?? 0) > 0.05) return 'yellow';
    } else if (cs !== 'idle') return 'yellow';
    for (const a of this.aliens) {
      if (a.fleeing || a.ward || ALIEN_TYPES[a.kind].fire === 'none') continue;
      if (a.mode === 'watch' || dhypot(a.x - s.x, a.z - s.z) < WATCH_RANGE) return 'yellow';
    }
    return 'clear';
  }

  // ── decisions ─────────────────────────────────────────────────────────

  /** Go in at a sighted capital ship now (what flying up to it does; the scripted pilot calls it). */
  provoke(): void {
    useIds(this.ids);
    this.command.provoke(this.runTime, this.ship, this.aliens, this.rng, this.events);
  }

  /** The hail: engage (true) or evade (false). Evade is refused when it is not on offer. */
  answerHail(engage: boolean): void {
    useIds(this.ids);
    if (this.phase !== 'hail') return;
    if (engage) this.command.engage(this.runTime);
    else if (this.command.evade(this.runTime, this.events)) this.run.capitalsEvaded++;
    else this.command.engage(this.runTime);
    this.phase = 'play';
  }

  // ── the refit bay ─────────────────────────────────────────────────────

  /** What the bay's rules see of the ship. */
  /** Why a module is worth fitting now, in a few words (sim/advice.ts), or null. */
  advise(id: string): Advice | null {
    return reasonOf(id, { levels: this.levels, plates: this.plates, maxPlates: this.stats.maxPlates, pressure: this.closePressed });
  }

  /** What the ship says about itself now (sim/voice.ts), in English. */
  voice(): string {
    return voiceText(voiceId({ bay: this.bayCtx(), plates: this.plates, maxPlates: this.stats.maxPlates }));
  }

  bayCtx(): BayCtx {
    return { levels: this.levels, unlocked: this.unlocked, techs: this.techs, arcade: !this.bk, docked: this.docked || stepOf(this) === 'bay', only: this.bk && stepOf(this) === 'bay' ? LESSON_NODE : undefined, krail: this.chits, deal: this.bayDeal, passed: this.bayPassed };
  }

  /**
   * Why the bay will not open now, or null if it will: while flying with
   * the alert clear, or docked at a port. The HUD shows the alert, so it
   * always says whether the bay will open: yellow and red keep it shut.
   */
  bayClosed(): 'busy' | 'yellow' | 'red' | 'away' | null {
    if (!this.alive) return 'busy';
    if (this.phase === 'dock') return null;
    if (this.phase !== 'play') return 'busy';
    if (stepOf(this) === 'bay' && !this.bk) return null; // the Arcade lesson's one upgrade, in flight
    if (this.bk) return 'away'; // the Story fits only at a work bay
    const a = this.alert();
    return a === 'clear' ? null : a;
  }

  /** Open the bay: the world waits while you fit. False if it cannot open now (see bayClosed). */
  openBay(): boolean {
    if (this.bayClosed()) return false;
    this.phase = 'bay';
    if (this.firstDock) this.firstDock.bay = true;
    if (!this.bk) { this.bayShown = { ids: quickPicks(this.bayCtx()).map((w) => w.id), at: this.levels }; this.run.bayOpens++; }
    return true;
  }

  /** Fit one more level of `id`, paid in Krail (and the yard's chits). Null when fitted, else why not (sim/bay.ts). */
  install(id: string): Block | 'closed' | null {
    useIds(this.ids);
    if (this.phase !== 'bay') return 'closed';
    return this.fit(id);
  }

  /**
   * The arcade's bay opens by itself whenever a refit is paid for and it is safe: between encounters
   * (sim/pacing.ts quiet), the alert clear a moment, no capital ship about, and something to fit.
   * Never between the arrivals of one encounter. After a pick, Fit another is the player's choice
   * (`redeal`). Left with Cyrite unspent, it waits until another price is aboard; B and the badge
   * open it whenever the alert is clear.
   */
  private bayDue(dt: number): void {
    const capital = this.command.state !== 'idle';
    if (this.bk || !this.alive || this.phase !== 'play' || this.krail < Math.max(ARCADE_PRICE, this.bayFloor) || this.pace.state !== 'quiet' || capital) { this.bayQuiet = 0; return; }
    this.bayQuiet = this.alert() !== 'clear' ? 0 : this.bayQuiet + dt;
    if (this.bayQuiet < BAY_QUIET) return;
    this.bayQuiet = 0;
    const ctx = this.bayCtx();
    if (quickPicks(ctx).some((w) => blockOf(w.id, ctx) === null)) { this.openBay(); this.run.bayOffers++; }
    else this.bayFloor = this.krail + ARCADE_PRICE;
  }

  /** The Arcade: the Cyrite aboard at which the bay next opens by itself (a refit's price, or one more after a pass). */
  get nextRefit(): number { return Math.max(ARCADE_PRICE, this.bayFloor); }

  /** The Arcade's Fit another: there is Cyrite for another refit, and something to fit with it. */
  canFitAnother(): boolean {
    if (this.bk || this.phase !== 'bay' || this.krail < ARCADE_PRICE) return false;
    const ctx = { ...this.bayCtx(), deal: this.bayDeal + 1 };
    return quickPicks(ctx).some((w) => blockOf(w.id, ctx) === null);
  }

  /** How many more refits the Cyrite aboard pays for (the Arcade: every refit costs the same). */
  get refitsAffordable(): number {
    return this.bk ? 0 : Math.floor(this.krail / ARCADE_PRICE);
  }

  /** The Arcade's Fit another: deal three fresh cards in the same visit. The ones passed over come round less readily. */
  redeal(): boolean {
    if (!this.canFitAnother()) return false;
    this.passOn();
    this.bayShown = { ids: quickPicks(this.bayCtx()).map((w) => w.id), at: this.levels };
    return true;
  }

  /** The cards dealt and not taken, kept so the next deal is slower to offer them again; the next deal is a new one. */
  private passOn(): void {
    this.bayDeal++;
    if (this.bayShown) this.bayPassed = this.bayShown.ids.filter((id) => (this.levels[id] ?? 0) === (this.bayShown!.at[id] ?? 0));
    this.bayShown = null;
  }

  private fit(id: string): Block | null {
    const r = bayInstall(id, this.bayCtx());
    if (typeof r === 'string') return r;
    if (this.bk) this.chits -= r.cost;
    else this.krail -= r.cost;
    this.levels = r.levels;
    this.refreshStats();
    this.fitAboard();
    this.refit++;
    this.run.refit++;
    if (this.firstDock) this.firstDock.fitted++;
    this.run.krailSpent += r.cost;
    this.events.push({ type: 'fitted', id });
    return null;
  }

  closeBay(): void {
    if (this.phase !== 'bay') return;
    this.phase = this.docked ? 'dock' : 'play';
    this.bayQuiet = 0;
    // Cyrite left unspent: the bay opens by itself again one price further on
    this.bayFloor = this.krail >= ARCADE_PRICE ? this.krail + ARCADE_PRICE : 0;
    this.passOn();
  }

  // ── comms ─────────────────────────────────────────────────────────────

  /** What a card can see of the ship and the run. */
  commsCtx(): Ctx {
    const b = this.bk, s = this.ship;
    const place = !b ? 'open' : dhypot(s.x - b.lane.x, s.z - b.lane.z) < BLOCKADE_AT ? 'lane' : b.port && dhypot(s.x - b.port.x, s.z - b.port.z) < PORT_CALL ? 'port' : 'open';
    return {
      t: this.runTime, heat: b?.heat ?? 0, cyrite: this.cyrite, fuel: 0, need: 0, tank: TANK_MAX, chits: this.cyrite,
      plates: this.plates, maxPlates: this.stats.maxPlates, levels: this.levels, flags: this.flags, standing: this.standing, place,
      hostiles: this.aliens.filter((a) => !a.fleeing && !a.ward && dhypot(a.x - s.x, a.z - s.z) < 60).length,
      supplies: this.supplies, kind: this.sortie.kind, netted: this.sortie.netted, behind: this.behind,
      notice: this.sortie.notice.tiers, toll: this.sortie.notice.toll, region: this.sortie.region, captain: this.sortie.notice.captain,
      wise: this.sortie.nemesis.wise, hunch: this.sortie.nemesis.hunch, here: this.sortie.here,
    };
  }

  /** Slow enough to look at something (a scene's watch). */
  stageSlow(): boolean { return dhypot(this.ship.vx, this.ship.vz) < topSpeed(this.hull) * 0.35; }

  /** What the player is doing: only a free sky hears a card (sim/desk.ts). */
  private busy(): Busy {
    const b = this.bk!, s = this.ship;
    if (b.jumpT >= 0 || b.spool > 0 || b.dockT > 0.2 || b.blockade === 'checkpoint') return 'transit';
    if (this.command.state !== 'idle' || this.aliens.some((a) => !a.fleeing && !a.ward && dhypot(a.x - s.x, a.z - s.z) < DESK.threat)) return 'fight';
    if (this.mineT > 0) return 'mining';
    const fast = dhypot(s.vx, s.vz) > topSpeed(this.hull) * 0.5;
    if (fast && this.field.rocks.some((r) => dhypot(r.x - s.x, r.z - s.z) < r.r + DESK.tight)) return 'tight';
    return 'free';
  }

  /**
   * A road stop's Jump Gate holds while its main beats are owed (sim/script.ts `owed`): the card at a stop, the scene at a relay
   * mast. A handshake not yet made holds it for as long as it takes: the mast is a short flight off. Anything else is given
   * GATE_HOLD seconds from the moment she is at the gate; then the gate lets her go, and what was owed is carried to the next
   * stop. Called only with the gate in reach.
   */
  private gateHeld(): boolean {
    const sc = this.script;
    const h = this.holdOf();
    if (!h) return false;
    // (the Narrows' reboot has its own notice, as the gate goes down)
    // (a call's changing blocker, a hostile then calm, is the HUD line's to follow, not a new notice each time)
    // (the relay's ring and its mast are one hold: told once, not again as she reaches the mast)
    const kind = /^(wait for the call|clear the hostiles|hold still)/.test(h.why) ? 'a call is due' : h.why === 'reach the Sentinel' ? 'reactivate the Sentinel' : h.why;
    // a gate that waits on a story place says so once she makes for it, not while she is at the place itself (the HUD shows it from afar)
    const b = this.bk!, dl = dhypot(b.lane.x - this.ship.x, b.lane.z - this.ship.z);
    const early = (h.why === '{who} first' && dl > APPROACH * 1.5)
      // a hub's story place just done, its card on the way: no "locked" notice over the beat she has just played
      || (!!b.def.hub && !!this.placeLast && b.def.hub.needs.some((n) => (n.at === 'story' || n.at === 'favour') && n.why === h.why) && dl > APPROACH * 1.5);
    // a call that is only waiting its turn is told on the HUD's gate line; the notice comes only if it keeps her waiting, so a card due at
    // the gate opens on its own and not after "holding", then "open" (23 November 2026: every place-less stop said both round its card)
    if (this.holdAt === Infinity && !h.paint && !h.handshake) this.holdAt = this.runTime;
    const due = kind === 'a call is due' && /^wait for the call/.test(h.why) && this.runTime - this.holdAt < CALL_QUIET;
    if (this.holdNoted !== kind && h.why !== 'the gate is rebooting' && !early && !due) {
      // (kept, not told: the goal and the gate's own label say it is shut, so a notice was the same thing twice, 18 times a trip. What it
      // is for is the opening: a gate that held her says so when it lets her go. Owner, 1 January 2027)
      this.holdNoted = kind;
    }
    this.gateWhy = h.why;
    if (h.paint || h.handshake) return true;
    if (this.holdAt === Infinity) this.holdAt = this.runTime;
    // a woken relay opens its gate almost at once (owner, 25 November 2026): a beat due on the wake gets LIT_HOLD to play, the rest is carried
    if (!h.slow && this.runTime - this.holdAt >= (h.resetting ? LIT_HOLD : GATE_HOLD)) { sc!.release(this.flags, this.tankCap ? this.fuel / this.tankCap : 0); this.gateLet = true; return false; }
    return true;
  }

  /**
   * What holds the Jump Gate now, at any distance and with no side effects ('' reasons are never returned): the paint bay, a relay not yet
   * answered, the Slow Door, a beat owed. The gate's look and the HUD read it from afar, so a shut gate never looks open.
   */
  private holdOf(): { why: string; paint: boolean; handshake: boolean; slow: boolean; resetting: boolean } | null {
    const sc = this.script, b = this.bk;
    // the hull is still the company's grey (owner, 5 November 2026): the gate waits for the paint bay
    if (b?.def.first && b.yard && paintDue(this.flags)) return { why: 'Ned’s yard first', paint: true, handshake: false, slow: false, resetting: false };
    // the first system past Cerro: her gate is locked to Kellern's ID; the Warden relay by it opens it on her own key (the archive says so)
    // ...but only once the old letter has said so: until it is read, the gate waits on Ned's yard
    if (b?.def.first && this.letterDue) return { why: 'Ned’s yard first', paint: false, handshake: true, slow: false, resetting: false };
    if (b?.def.first && painted(this.flags) && !this.flags.has(relayKey(b.def))) return { why: 'reactivate the Sentinel', paint: false, handshake: true, slow: false, resetting: false };
    // a hub system's gate is dark until she has what it needs (content/hubs.ts): no clock lets it go
    if (b?.def.hub) {
      const need = this.hubNeed;
      return need ? { why: need.why, paint: false, handshake: true, slow: false, resetting: false } : null;
    }
    if (!sc || !b || this.gateLet) return null;
    // the Narrows: locked by Custody until Ada's key is in, and then open (owner, 28 November 2026: "once done with the relay they should be
    // open"; sim/narrows.ts)
    if (b.def.script === 'narrows') return this.flags.has(relayFlag('narrows')) ? null : { why: 'locked by Custody', paint: false, handshake: true, slow: false, resetting: false };
    // the last gate: Calloway first; then the First Sentinel calls the roll, and it opens on the last name (sim/gathering.ts)
    if (this.gathering && !this.lastGateClear) return { why: 'Calloway’s in the way', paint: false, handshake: true, slow: false, resetting: false };
    if (this.gathering && this.gathering.rollLeft(this) > 0) return { why: 'the gate is opening', paint: false, handshake: true, slow: false, resetting: false };
    const o = sc.owed(this.flags, this.tankCap ? this.fuel / this.tankCap : 0);
    // (the Slow Door's three minutes are gone: its gate opens with its relay, like every other, owner 28 November 2026)
    const slow = false;
    if (!o.any && !slow) return null;
    // a gate is open unless a relay or a place still waits on her (owner, 28 November 2026: "they should just be always open"); a call
    // owed or a woken relay's reset no longer holds it, the beats left are carried on as she jumps (World.jump)
    if (!o.handshake && !slow) return null;
    this.gateWho = '';
    // a beat that waits on a story place: the gate names the place (sim/places.ts)
    const at = o.handshake ? sc.owedPlace(this.flags, this.tankCap ? this.fuel / this.tankCap : 0) : null;
    const place = at ? STORY_PLACES.find((p) => p.id === at) : undefined;
    if (place) { this.gateWho = tr(place.name); return { why: '{who} first', paint: false, handshake: true, slow: false, resetting: false }; }
    return { why: o.handshake ? (this.wakeRelay ? 'reactivate the Sentinel' : 'reach the Sentinel') : 'the gate is opening', paint: false, handshake: o.handshake, slow, resetting: false };
  }

  /**
   * What the gate waits on when a card is owed, and what the player must do about it: the caller's name, and whether the call is
   * held back by a hostile near her, by mining or tight flying (she must clear it or hold still), or only by the queue ahead of it.
   */
  private callHold(): { why: string; who: string } {
    const row = this.script?.owedRow(this.flags, this.tankCap ? this.fuel / this.tankCap : 0);
    const def = row && 'card' in row.do ? CARD_BY_ID[row.do.card] : undefined;
    const who = (def?.from ?? '').split(' · ')[0]!;
    const busy = this.busy();
    const kind = busy === 'fight' || this.aliens.some((a) => !a.fleeing && !a.ward && dhypot(a.x - this.ship.x, a.z - this.ship.z) < DESK.threat * 2) ? 'clear' : busy === 'mining' || busy === 'tight' ? 'still' : 'wait';
    const why = who
      ? kind === 'clear' ? 'clear the hostiles · {who} will call' : kind === 'still' ? 'hold still · {who} will call' : 'wait for the call from {who}'
      : kind === 'clear' ? 'clear the hostiles · a call will come' : kind === 'still' ? 'hold still · a call will come' : 'wait for the call';
    return { why, who };
  }

  /** Who the call is from, while the gate waits on one (the HUD names it). */
  gateWho = '';

  /** Seconds a held gate still needs (0 once it is open). */
  get gateEta(): number {
    if (this.gateWhy === 'the gate is opening' && this.gathering) return Math.ceil(this.gathering.rollLeft(this));
    // a call or a beat owed: the gate lets her go when the hold runs out, whatever the call is waiting on
    if (this.holdAt < Infinity && !this.gateLet && /^(wait for the call|clear the hostiles|hold still)/.test(this.gateWhy)) return Math.max(0, Math.ceil(GATE_HOLD - (this.runTime - this.holdAt)));
    return 0;
  }

  /** The gate's countdown while it reboots or opens, for the HUD (null otherwise): seconds left, of how many. */
  get gateTimer(): { left: number; total: number } | null {
    if (this.gateWhy !== 'the gate is rebooting' && this.gateWhy !== 'the gate is opening') return null;
    return { left: this.gateEta, total: this.gathering?.rollFor(this) || SLOW_DOOR };
  }

  /** The stop's story place waiting for her now, where it stands, and how far through its hold she is (0 to 1). Null where none waits. */
  /** The story place she last finished this sortie: a hub's need still waiting on its card points here, not at the locked gate. */
  placeLast: { name: string; x: number; z: number } | null = null;

  private spent: SpentPlace[] = [];
  private spentInit = false;
  /**
   * The set pieces of this stop she has already reached: they stay in the sky, spent, for the rest of the visit (owner, 17 December 2026:
   * "objects should not simply disappear because the player gets close to them"). One reached on an earlier visit, or before a reload,
   * stands where it stood: its flag is all that is saved.
   */
  get spentPlaces(): readonly SpentPlace[] {
    const b = this.bk;
    if (!b) return this.spent;
    if (!this.spentInit) {
      this.spentInit = true;
      const keys = new Set([b.def.script, ...(b.areas ?? []).map((a) => a.script)]);
      for (const p of STORY_PLACES) {
        if (!keys.has(p.stop) || !fixedPlace(p) || !this.flags.has(p.done) || this.spent.some((x) => x.id === p.id)) continue;
        const at = this.fixedSpot(p, b);
        if (this.spent.some((x) => x.look === p.look && dhypot(x.x - at.x, x.z - at.z) < 4)) continue;
        this.spent.push({ id: p.id, look: p.look, ...at });
      }
    }
    return this.spent;
  }

  /**
   * A card she has earned at a place, still to open, and what holds it (English, for t()): the HUD says so, so a wait is never a mystery
   * (owner, 17 December 2026: "the game should tell them why rather than leaving them in silence"). Null when none waits.
   */
  get callDue(): { why: string; who: string } | null {
    const d = this.nowCard;
    if (!d || this.comms || this.call || !this.bk) return null;
    const who = (d.from ?? '').split(' · ')[0] ?? '';
    return { why: this.busy() === 'fight' ? 'Clear the hostiles · {who} will call' : '{who} is calling', who };
  }

  /** A hub's own place whose beat has played (seen on the journey): asked from inside a point of interest, whose script does not hold the row. */
  private hubPlaceSpent(id: string): boolean {
    return SCRIPT.some((r) => r.on.on === 'place' && r.on.place === id && this.heard.has(r.id));
  }

  /** Where a fixed place stands, wherever she is: in its point of interest, at a hub's meeting point, or on her line to the gate. */
  private fixedSpot(def: StoryPlaceDef, b: Breakout): { x: number; z: number } {
    const sight = def.sight ? b.sights?.find((g) => g.id === def.sight) : undefined;
    if (sight) return { x: sight.x, z: sight.z };
    const ar = b.areas?.find((a) => a.script === def.stop);
    if (ar) return { x: ar.x + def.off, z: ar.z + def.along * 0.5 };
    const hub = b.def.hub;
    if (hub) return def.trail ? trailAt(def, this.trailStart(hub, b), this.trailEnd(hub, b)) : besideMeet(def, meetAt(hub, b));
    return placeAt(def, b);
  }

  /** Where a hub's trail starts: the dock, where she met whoever sent her down it (Ben Anand at Yard Nine's claim office), else its meeting point. */
  private trailStart(hub: HubDef, b: Breakout): { x: number; z: number } {
    return hub.needs[0]?.at === 'port' && b.port ? b.port : meetAt(hub, b);
  }

  /** Where a hub's trail leads: the place its story goes to next, else the gate. */
  private trailEnd(hub: HubDef, b: Breakout): { x: number; z: number } {
    const key = hub.needs.find((n) => n.at === 'area')?.area;
    return b.areas?.find((a) => a.script === key) ?? b.lane;
  }

  get storyPlace(): { def: StoryPlaceDef; x: number; z: number; held: number; heading?: number } | null {
    const b = this.bk;
    if (!b || !this.script) return null;
    const sc = this.script;
    // inside a hub's point of interest with no place of its own, the hub's own story place still waits (and is drawn): the fuel dock's ring
    // hid Ilse's skiff and sent the marker to the locked gate (17 December 2026)
    const own = livePlace(STORY_PLACES, this.stopKey, this.flags, (row) => this.rowHeard(row), (id) => sc.placeSpent(id));
    // (whoever has come out from the dock to meet her goes before the hub's own places, never before those of a place she has flown into)
    const def = (this.boat && (!own || own.stop === b.def.script) ? this.boat : own)
      ?? (this.area && b.def.script ? livePlace(STORY_PLACES, b.def.script, this.flags, (row) => this.rowHeard(row), (id) => sc.placeSpent(id) || this.hubPlaceSpent(id)) : null);
    if (!def) return null;
    const held = 'hold' in def.act && this.placeHoldOf === def.id ? Math.min(1, this.placeHold / def.act.hold) : 0;
    const m = this.mover;
    if (m && m.id === def.id) return { def, x: m.x, z: m.z, held, heading: datan2(-m.vz, m.vx) };
    const a = this.anchor;
    if (a && a.id === def.id) return { def, x: a.x, z: a.z, held };
    return { def, ...this.placeStart(def, b), held };
  }

  /**
   * The story place she is sent to now. None while a hub's next step is at its dock: Ada's wreck can be seen from where she comes in, but Dov comes
   * first, and the objective said "Fly by Ada's old wreck" with its marker on the Scrap Exchange (1 January 2027). Whoever comes out from
   * the dock to meet her is that step.
   */
  get courseStory(): { def: StoryPlaceDef; x: number; z: number; held: number; heading?: number } | null {
    const sp = this.storyPlace;
    return sp && this.hubNeed?.at === 'port' && !sp.def.host && sp.def.stop === this.bk?.def.script ? null : sp;
  }

  /** Whoever was to meet her at this hub's dock, on their way out to her (content/berths.ts `boat`). */
  private boat: StoryPlaceDef | null = null;
  /**
   * The first step of a big system is at its dock, where she comes in. If she flies on past it, or it is shut to her, whoever waits there comes out
   * to her and the same talk is had alongside (the owner's plan, 1 January 2027: "if you fly past it they come out to you"). Not while she has a
   * job on: the Voice's drone came up in the middle of Noor's readings (the pacing pilot's long way round, 2 January 2027).
   */
  private stepBoat(): void {
    const b = this.bk, hub = b?.def.hub, p = b?.port;
    if (!b || !hub || !p) return;
    if (this.boat) { if (this.berthAt(hub.stop)?.id !== this.boat.host) this.boat = null; return; }
    if (this.hubNeed?.at !== 'port' || this.floor.hush || this.inDanger() || this.jobOn) return;
    const s = this.ship, dx = s.x - p.x, dz = s.z - p.z, d = dhypot(b.lane.x, b.lane.z) || 1;
    const missed = (dx * b.lane.x + dz * b.lane.z) / d > DOCK_MISSED && dx * s.vx + dz * s.vz > 0;
    const due = missed || this.portShut ? this.berthAt(hub.stop) : null;
    if (due?.boat) this.boat = boatPlace(due);
  }

  /** The talk alongside is over: their boat peels off and she flies on, the dock's business done. */
  private partWays(): void {
    const hub = this.bk?.def.hub;
    this.phase = 'play';
    if (hub) this.flags.add(`restocked_${hub.stop}`);
    if (this.mover && this.boat) this.escort = { ...this.mover, look: this.boat.look, t: ESCORT_STAY, leaving: true };
    this.mover = null; this.boat = null;
    this.ship.invuln = Math.max(this.ship.invuln, 2);
  }

  /** Where a place starts: a hull coming to her ahead of her, toward the gate; a canister at the hull that hands it across; a fixed one on her line to the gate, ahead of her if she is already past its spot. */
  private placeStart(def: StoryPlaceDef, b: Breakout): { x: number; z: number } {
    const s = this.ship, e = this.escort;
    // whoever waits at the dock sets out from it, or from nearer her when she is a long way off
    if (def.host && b.port) { const dx = b.port.x - s.x, dz = b.port.z - s.z, k = Math.min(1, BOAT_FROM / (dhypot(dx, dz) || 1)); return { x: s.x + dx * k, z: s.z + dz * k }; }
    // handed across: from the hull alongside, else from the set piece it came out of (the Aster's recorder, from the wreck)
    const from = e ?? this.spent.find((p) => STORY_PLACES.find((x) => x.id === p.id)?.stop === def.stop);
    if (handed(def)) return from ? { x: from.x, z: from.z } : { x: s.x - dsin(s.heading) * ALONGSIDE, z: s.z - dcos(s.heading) * ALONGSIDE };
    // in a hub system's point of interest, its people come out from the place itself, and what stands there stands by it
    const ar = this.hereArea;
    if (ar && this.area === def.stop) return meets(def) ? { x: ar.x, z: ar.z } : { x: ar.x + def.off, z: ar.z + def.along * 0.5 };
    // in a hub system its own story waits at the meeting point, well out from where she arrives: a hull holds there, a fixed place stands there
    const hub = b.def.hub;
    if (hub) return meets(def) ? meetAt(hub, b) : this.fixedSpot(def, b);
    const at = placeAt(def, b);
    const d = dhypot(b.lane.x, b.lane.z) || 1, fx = b.lane.x / d, fz = b.lane.z / d;
    const her = s.x * fx + s.z * fz, its = at.x * fx + at.z * fz;
    if (meets(def)) {
      if (dhypot(s.x, s.z) < 60) return at;
      // she has flown on: it comes out from ahead of her, between her and the gate
      const dx = b.lane.x - s.x, dz = b.lane.z - s.z, dd = dhypot(dx, dz) || 1, a = Math.min(160, dd * 0.6);
      return { x: s.x + (dx / dd) * a + (dz / dd) * 30, z: s.z + (dz / dd) * a - (dx / dd) * 30 };
    }
    if (def.trail || her < its - 30) return at;
    // she is past its spot: it stands ahead of her instead, never behind
    const side = at.x * -fz + at.z * fx, on = her + Math.min(150, Math.max(40, (d - her) * 0.5));
    return { x: fx * on - fz * side, z: fz * on + fx * side };
  }

  /** The Severance where she can see it (sim/scars.ts): the dead gate, the work lane, the billboard. */
  get severance(): Scars {
    const b = this.bk;
    return b ? scarsOf(b, this.flags) : { dead: null, queue: null, board: null };
  }

  /** The first dead gate she passes is named, once in the journey; after that she knows one when she sees it. */
  private stepScars(): void {
    if ((this.flags.has(DEAD_GATE_SEEN) && this.deadLogged) || this.phase !== 'play') return;
    const dead = this.severance.dead;
    if (!dead || dhypot(this.ship.x - dead.x, this.ship.z - dead.z) > DEAD_GATE_SEEN_R) return;
    // each one she passes leaves a line in the log: where, and when it was shut (the lore, docs/LORE.md), nothing said aloud
    if (!this.deadLogged) { this.deadLogged = true; this.logged.push({ from: tr('Scope'), caller: 'unknown', text: tr('Dead Jump Gate · {system} · shut since the lockdown, twenty-five years ago', { system: this.bk?.def.name ?? '' }) }); }
    // (named on the scope only: the notice channel is kept for what she has to do, owner 5 December 2026)
    this.flags.add(DEAD_GATE_SEEN);
  }

  /** The live story place: hold at it or take it aboard; done, its flag is set and the stop's script goes on (sim/places.ts). */
  private stepStoryPlace(dt: number): void {
    if (this.phase !== 'play') return;
    this.stepEscort(dt);
    this.stepBoat();
    const sp = this.storyPlace;
    if (!sp) return;
    if (this.placeHoldOf !== sp.def.id) { this.placeHoldOf = sp.def.id; this.placeHold = 0; }
    const moving = meets(sp.def) || handed(sp.def);
    if (moving) {
      // the story comes to her: the hull flies out and keeps pace off her port side; what it hands across flies to her
      if (this.mover?.id !== sp.def.id) {
        // in a hub system a hull waits at the meeting point until she comes near it
        const hub = this.bk?.def.hub;
        if (hub && meets(sp.def) && !sp.def.host && dhypot(sp.x - this.ship.x, sp.z - this.ship.z) > MEET_NEAR) return;
        this.mover = { id: sp.def.id, x: sp.x, z: sp.z, vx: 0, vz: 0 };
      }
      // a hull keeps station ahead of her, in sight, until its hail is heard; then it comes alongside
      if (meets(sp.def)) stepMeet(this.mover, this.ship, topSpeed(this.hull), dt, alongside(sp.def), this.hailed(sp.def) ? 0 : STATION);
      else stepHanded(this.mover, this.ship, dt);
      sp.x = this.mover.x; sp.z = this.mover.z;
    } else {
      if (this.anchor?.id !== sp.def.id) this.anchor = { id: sp.def.id, x: sp.x, z: sp.z };
      // room at a fixed place: no rock or bulwark in the ring
      const clear = sp.def.r + PLACE_CLEAR;
      for (const o of [...this.field.rocks, ...this.field.bulwarks]) {
        const dx = o.x - sp.x, dz = o.z - sp.z, d = dhypot(dx, dz) || 1, min = clear + o.r;
        if (d < min) { o.x = sp.x + (dx / d) * min; o.z = sp.z + (dz / d) * min; }
      }
    }
    // a fixed place counts once the arrival is over (a hull alongside counts at once: it has come to talk); a fight does not stop either.
    // Whoever has come out from the dock keeps the dock's own rule: no talk until the fight is over, nor in the middle of a job
    const free = meets(sp.def) ? this.hailed(sp.def) && !(sp.def.host && (this.inDanger() || this.jobOn)) : !this.floor.hush;
    const r = stepPlace(sp.def, sp, this.ship, this.placeHold, dt, free);
    this.placeHold = r.hold;
    // (a light that shows the way: past it toward the gate, however wide she went, and the next one is hers)
    const lane = this.bk?.lane, ld = lane ? dhypot(lane.x, lane.z) || 1 : 1;
    const goneBy = !!sp.def.sight && !!lane && free && ((this.ship.x - sp.x) * lane.x + (this.ship.z - sp.z) * lane.z) / ld > GONE_BY;
    if (!r.done && !goneBy) return;
    // whoever came out from the dock is alongside: the world waits while they talk, and berthSeen() sends her on
    if (sp.def.host) { this.placeHold = 0; this.placeHoldOf = ''; this.phase = 'meet'; return; }
    this.flags.add(sp.def.done);
    this.placeHold = 0; this.placeHoldOf = '';
    // the hull stays alongside while it hands anything across, then peels away
    if (meets(sp.def) && this.mover) this.escort = { ...this.mover, look: sp.def.look, t: 0, leaving: false };
    this.mover = null;
    const pickup = 'pickup' in sp.def.act;
    this.placeLast = { name: sp.def.name, x: sp.x, z: sp.z };
    // a set piece stays where it is, spent: never taken out of the sky for being reached
    if (fixedPlace(sp.def) && !this.spentPlaces.some((x) => x.id === sp.def.id || (x.look === sp.def.look && dhypot(x.x - sp.x, x.z - sp.z) < 4))) this.spent.push({ id: sp.def.id, look: sp.def.look, x: sp.x, z: sp.z });
    // (no notice of its own: she saw it come aboard, and what it is comes up next. A trail's pickups are counted by their own rows)
    this.events.push({ type: 'placeDone', x: sp.x, z: sp.z, look: sp.def.look, pickup });
  }

  /** The hull that came alongside: it keeps pace while it has anything to hand across, a few seconds more, then peels off to port and away. */
  private stepEscort(dt: number): void {
    const e = this.escort;
    if (!e) return;
    const sp = this.storyPlace, handing = !!sp && handed(sp.def);
    e.t = handing ? 0 : e.t + dt;
    if (!e.leaving && e.t > ESCORT_STAY) e.leaving = true;
    if (!e.leaving) stepMeet(e, this.ship, topSpeed(this.hull), dt, e.look === 'ferry' ? 9.5 : ALONGSIDE);
    else if (stepLeave(e, this.ship, topSpeed(this.hull), dt)) this.escort = null;
  }

  /**
   * A script row has been heard: a radio line once the floor has let it out (not just queued), anything else once it has played. The
   * story waits on what she has heard, so a hull never pulls alongside before its hail, nor a canister flies across before the line
   * that says it is coming (owner, 24 November 2026: "Ilse's line is shown after she meets").
   */
  rowHeard(row: string): boolean {
    const sc = this.script;
    if (!sc || !sc.played(row)) return false;
    const r = SCRIPT_BY_ID.get(row);
    if (!r || !('radio' in r.do)) return true;
    // heard, not just begun: a moment into the line, so what it says is coming comes after it
    if (this.floor.log.some((l) => (l.id === `story_${row}` || l.id === `scene_${row}` || l.id === `say_${row}` || l.id === `cue_${row}` || l.id === `now_${row}`) && this.runTime - l.t >= HEARD)) return true;
    // ...but the story never waits on the radio: a line not out within CUE_GRACE s of playing (a queue ahead of it, the radio off) is
    // taken as said, and the hull comes alongside, the canister crosses (owner, 14 December 2026: radio must never be a blocker)
    // (counted from the end of the arrival's hush: nothing is said while the camera sweeps, and nothing is missed for it)
    const at = this.script?.playedTime(row);
    return at === undefined || this.runTime - Math.max(at, this.desk.arrived + FLOOR.arrival) >= CUE_GRACE;
  }

  /** When she met a hub system's own story, or was last at a story place (Infinity while one waits for her). */
  private hubMetAt = Infinity;
  /** Seconds after that before a job may ring. */
  private hubMetGap = HUB_CALL_AFTER;

  /** A hull's hail has been heard, or is not coming (its row never triggered once the arrival was over and a little more). */
  private hailed(def: StoryPlaceDef): boolean {
    if (!def.hail) return true;
    if (this.rowHeard(def.hail)) return true;
    return !this.script?.triggered(def.hail) && this.runTime - this.desk.arrived > FLOOR.arrival + 4;
  }


  /** The stop's Warden relay, woken by her (sim/relaywake.ts): its state lives there, and these say what it is now. */
  private relay = new RelayWake(this);
  /** Who lives in a hub besides the people: the Thren and the Voice, seen, not fought (sim/residents.ts). */
  private residents = new Residents(this);
  /** A hub's optional set pieces: three bearings to cross, a dead gate's ring to fly through (sim/feats.ts). */
  feats = new Feats(this);
  /** The Expanse's raids and hubs (sim/expanse.ts); null elsewhere. */
  raids: Raids | null = null;
  /** A road gate's relay that she wakes herself (sim/relaywake.ts). */
  get wakeRelay(): { x: number; z: number } | null { return this.relay.wakeRelay; }
  /** She is in the relay's ring and the charge is running. */
  get uplinking(): boolean { return this.relay.uplinking; }
  /** A given relay whose locals stand with her. */
  get given(): boolean { return this.relay.given; }
  /** She is at a loud relay, drifting slow enough that the charge runs quiet. */
  get quiet(): boolean { return this.relay.quiet; }
  /** A chorus relay's rate (1 anywhere else). */
  get chorus(): number { return this.relay.chorus; }
  /** What the HUD says while the charge runs (English, for t()). */
  get uplinkLine(): string { return this.relay.uplinkLine; }
  /** Where a Sentinel's hearing stands (sim/relaywake.ts): '' when this relay has none. */
  get sentinelPhase(): '' | 'connect' | 'ask' | 'trust' | 'force' { return this.relay.phase; }
  /** What the wake's bar shows: the link as it comes up, then the opening or the override (0 to 1). */
  get uplinkShown(): number { return this.relay.shown; }
  /** Whether a Sentinel was forced (it called Custody and lost the gate) rather than convinced. */
  get sentinelForced(): boolean { return this.relay.hearing && this.relay.forced; }
  /** ...or she talked it round, and it opened the gate itself. */
  get sentinelTrusted(): boolean { return this.relay.hearing && this.relay.trusted; }
  /** A jammed relay's static is bursting now. */
  get jammed(): boolean { return this.relay.jammed; }
  /** Why the uplink cannot run now ('' when it can), for the HUD (English, for t()). */
  get uplinkBlock(): string { return this.relay.uplinkBlock; }
  /** The lane is open on this sortie (sim/relaywake.ts openLane). */
  get laneOpened(): boolean { return this.relay.laneOpened; }

  /** Where the relay mast stands that the gate waits on, while it waits on it (the HUD names its range). */
  get gateRelay(): { x: number; z: number } | null {
    const b = this.bk;
    return b && (this.gateWhy === 'reach the Sentinel' || this.gateWhy === 'reactivate the Sentinel' || this.gateWhy === 'locked by Custody') ? relayOf(b) : null;
  }

  /** Why the Jump Gate is holding her now, in English for t() ('' when it is not): the HUD's sub-line. */
  gateWhy = '';

  /**
   * What the stop asks of her now, for the HUD and the pause card (translated). A stop's arrival line holds while its main beat is
   * still to come; once that has played, the goal is the way out (`Jump to …`) and the line goes, or stays as a quiet line where
   * the stop has no beat of its own (it says what the place is). The Slow Door counts down.
   */
  storyGoal(): { main?: string; quiet: string[]; out?: boolean } {
    const hub = this.bk?.def.hub;
    if (hub) return this.hubGoal(hub);
    // the last gate, until Calloway is out of it (content/script/threshold.ts `th_go` says the same as she flies in the first time)
    if (this.gathering && !this.lastGateClear) return this.command.boss ? { main: tr('Beat the Patience'), quiet: [] } : { main: tr('Fly to the last gate'), quiet: [tr('Calloway’s in the way')] };
    const sc = this.script;
    // before the stop's line has played (a delayed one), it is shown already; a stop with none has the way out
    const first = sc && !this.storyObjective ? sc.arrivalLine() : undefined;
    const way = sc && !this.storyObjective && !first ? sc.leaveLine(this.flags) : undefined;
    const o = this.storyObjective ?? (first ? { main: first.main && tr(first.main), quiet: first.quiet && tr(first.quiet), from: 'arrive' } : way ? { main: tr(way) } : null);
    if (!o) return { quiet: [] };
    let main = o.main;
    let quiet = o.quiet ? [o.quiet] : [];
    // whether the line is the way out (the Jump Gate), so the HUD may put the gate's range beside it
    let out = this.storyObjective ? this.storyObjective.from === 'leave' : !first && !!way;
    if (o.from === 'arrive' && sc && main && main !== tr('Rest here, or keep moving') && !sc.mainsLeft(this.flags, this.tankCap ? this.fuel / this.tankCap : 0)) {
      const leave = sc.leaveLine(this.flags);
      // a stop with no beat keeps what it is, without its "Next:"
      if (!sc.hasMains()) quiet = [main.replace(/^[^·:]+:\s*/, ''), ...quiet];
      main = leave ? tr(leave) : undefined;
      out = true;
    }
    // her relay woken and the gate open, the stop's arrival line ("The Scrapgate", "Reactivate the Sentinel") is done with: the marker is on
    // the gate, so the line names the way out, not a beat still to come over the radio (owner, 11 December 2026: objective vs what she sees)
    const b = this.bk;
    if (!out && o.from === 'arrive' && sc && b && relayOf(b) && this.flags.has(relayKey(b.def)) && !this.holdOf()) {
      const leave = sc.leaveLine(this.flags);
      if (main && !sc.hasMains()) quiet = [main.replace(/^[^·:]+:\s*/, ''), ...quiet];
      main = leave ? tr(leave) : this.sortie.dest ? tr('Jump to {name}', { name: tr(this.sortie.dest).replace(/^The /, 'the ') }) : main;
      out = true;
    }
    return { main: main && this.jumpName(main), quiet, out };
  }

  /**
   * A stop's "Jump to …" names the system its script was written for; with the hubs (every journey since 5 December 2026) some of
   * those are part of a hub now, and the gate goes on to another. The line names where the jump really goes (owner, 11 December 2026:
   * "Jump to Northfold", a system she never reached).
   */
  private jumpName(main: string): string {
    const m = /^Jump to (.+)$/.exec(main), dest = this.sortie.dest;
    if (!m || !dest || !this.flags.has(HUBS_FLAG)) return main;
    const norm = (x: string) => x.toLowerCase().replace(/^the /, '');
    return norm(m[1]!) === norm(tr(dest)) ? main : tr('Jump to {name}', { name: tr(dest).replace(/^The /, 'the ') });
  }

  // ── a hub system (content/hubs.ts, `?hubs`) ──────────────────────────────
  /** The point of interest she is in (its old stop's script key), or null: out in the system, where the hub's own script plays. */
  private area: string | null = null;
  /** When she came into it (-1: not since the sortie began). */
  private areaAt = -1;
  /** When each script row played this sortie, shared by the scripts she passes between. */
  private scriptTimes = new Map<string, number>();

  /** The script key whose rows and places play now: the point of interest she is in, else the stop's own. */
  private get stopKey(): string | undefined { return this.area ?? this.bk?.def.script; }
  /** The hub point of interest she is inside (its old stop's script plays), or null. */
  get here(): { x: number; z: number; r: number; name: string; sym: 'dock' | 'signal' | 'hostile' } | null { return this.hereArea; }
  /** A job dealt at the point of interest she is in, its call not yet answered: the place itself is where to go. */
  get areaJobWaits(): boolean {
    const a = this.hereArea, st = this.stage;
    // (only a job that is on: Brook's transport at Copperline waits for its story card, so it was never coming while she sat at Kellern's
    // dock under a marker that said to; owner, 13 December 2026: "trapped in a waiting room")
    return !!a && !!st && st.begun && !st.taken && !st.result && dhypot(st.x - a.x, st.z - a.z) < a.r;
  }
  /** The point of interest she is in, where it stands. */
  private get hereArea(): { x: number; z: number; r: number; name: string; sym: 'dock' | 'signal' | 'hostile' } | null {
    return (this.area && this.bk?.areas?.find((a) => a.script === this.area)) || null;
  }

  /**
   * In a hub system: flying into a point of interest hands the story to its old stop's script (its arrival rows play as if she had
   * jumped in), and leaving hands it back to the hub's. Rows still waiting are carried across, as at a jump. Never with a card out.
   */
  private stepArea(t: number): void {
    const b = this.bk;
    if (!b?.areas || !b.def.script || this.phase !== 'play' || this.script?.holdingCard) return;
    const s = this.ship;
    const cur = this.hereArea;
    const into = b.areas.find((a) => a.script !== this.area && dhypot(a.x - s.x, a.z - s.z) < a.r);
    // a little give on the way out, so she does not flicker between two scripts on the edge (another place's own ground takes over at once)
    if (cur && dhypot(cur.x - s.x, cur.z - s.z) < cur.r * (into ? 1 : 1.25)) {
      if (this.areaJobDue && !this.call) { const due = this.areaJobDue; this.areaJobDue = null; if (due === this.area) this.dealAreaJob(due, cur); }
      return;
    }
    const key = into?.script ?? null;
    if (key === this.area) return;
    this.area = key;
    this.areaAt = t;
    if (key) this.flags.add(poiFlag(key));
    if (key && into) this.dealAreaJob(key, into);
    this.script = new Script(SCRIPT, key ?? b.def.script, this.heard, this.script?.handOver() ?? [], this.scriptTimes, key ? b.def.script : undefined);
    this.storyObjective = null;
  }

  /**
   * A place's old job, met in person: the first time she flies into the place, its stop's job is set there and its call rings,
   * unless a job she has taken is still on (then it waits for her next visit). A job not taken gives way: it counts as passed by.
   */
  /** The hub's folded stops' jobs still to come (`laterJobs`, and an arrival job a place's job pushed aside before it rang). */
  private laterQueue: Array<{ at: string; sit: string }> = [];
  /** A place's job that waits for the call on the line to end (dealAreaJob). */
  private areaJobDue: string | null = null;
  /** The folded stop's job the stage is, while it is one. */
  private folded: { at: string; sit: string } | null = null;
  /** The place whose job the stage is, while it is one (its script). */
  private dealt: string | null = null;

  /** When a job last had the channel or the sky: on the line, or under way. */
  private jobAt = -Infinity;
  /** A job is on the line now, or under way. */
  get jobOn(): boolean {
    const st = this.stage;
    return !!st && !st.result && (st.taken || (!!st.def.card && (this.call?.def.id === st.def.card || this.comms?.def.id === st.def.card)));
  }
  /** Nothing has the sky or her ear: a job off the board can be set up, or start (sim/postings.ts). A place she is in goes first, with a job of its own to offer. */
  get skyFree(): boolean {
    const st = this.stage, here = !!this.area && this.dealt === this.area && !!st && !st.result;
    return !this.jobOn && !this.storyJobDue && !this.areaJobDue && !this.call && !this.comms && !this.gathering && !here;
  }
  /** A job off the board, set up at its place before she gets there, or put away again (null). Nothing of it starts here. */
  setPosting(p: Post | null): void {
    const next = p && this.bk ? new Stage(p.def.scene, this.bk.def.system, this, undefined, p) : null;
    this.standAside();
    this.stage = next;
    this.folded = null;
    this.dealt = null;
  }
  /** What a hub's gate needs next (content/hubs.ts). Null once it has all it asked for, and in any other system. */
  get hubNeed(): HubNeed | null { return this.bk?.def.hub?.needs.find((n) => !n.flags.some((f) => this.flags.has(f))) ?? null; }
  /** A hub's gate has all it asked for: she can go. */
  private get hubOpen(): boolean { return !!this.bk?.def.hub && !this.hubNeed; }

  /** She is coming up on what the gate waits for next: Oren's light, the Sentinel by the gate. It comes first, then the work. */
  private get nextStepNear(): boolean {
    const b = this.bk, need = this.hubNeed;
    if (!b || !need) return false;
    const a = need.at === 'area' ? b.areas?.find((x) => x.script === need.area) : undefined;
    const at = a ?? (need.at === 'relay' ? this.gateRelay : null);
    return !!at && dhypot(at.x - this.ship.x, at.z - this.ship.z) < (a?.r ?? 0) + NEXT_STEP;
  }

  /** The place she is in has nothing more to ask of her: its own job is over. It does not hold up the next one while she lingers there. */
  private get placeOver(): boolean {
    return !!this.area && this.areaJobsDealt.has(this.area) && (this.dealt !== this.area || !!this.stage?.result);
  }

  /**
   * A hub's folded stop with no place of its own and no room on arrival: its job comes once the job before has ended, and not at a place
   * whose own is still to come. None comes once the gate is open (owner, 1 January 2027).
   */
  private stepLaterJobs(): void {
    const t = this.runTime, st = this.stage;
    if (this.jobOn) this.jobAt = t;
    else if (this.storyJobDue && this.phase === 'play') { const { go } = this.storyJobDue; this.storyJobDue = null; go(); return; }
    if (this.hubOpen) this.laterQueue = [];
    const next = this.laterQueue[0];
    // a job waits for the one before to end; a sight with no call of its own (a swarm passing) gives way after two minutes
    // (nor does a story's own scene keep the rest waiting, its card may never come; nor a job she can't have, Sable's crossing with Echo aboard)
    const off = !!st?.def.needs && !st.begun && !this.flags.has(st.def.needs);
    const busy = st && !st.result && !off && (!!st.post || (st.def.card ? st.def.hail >= 0 : t < LATER_AFTER));
    if (!next || this.phase !== 'play' || (this.area && !this.placeOver) || busy || this.call || this.comms) return;
    if (t - this.jobAt < LATER_GAP || t - this.lastAnswered < LATER_CARD || this.nextStepNear) return;
    const stage = makeStage(next.at, next.sit, this);
    this.laterQueue.shift();
    // (a job whose call she has already had, as a scene on the way: it would never ring again, and its place would hold the marker for ever)
    if (!stage || (stage.def.card && this.cardsSeen.has(stage.def.card))) return;
    this.standAside();
    this.stage = stage;
    this.folded = next;
    this.dealt = null;
  }

  /**
   * The system's favour (content/favours.ts): it is on as soon as it is the next thing the gate needs, or she is in sight of it. Its scene is set
   * up at its place and starts at once, with no call and no card. Until it is over it is set up again after a wreck or a closed game; a job she
   * has on goes first, and so does the card that starts it (the Drift's walk), and the one off the dock's board she is on her way to.
   */
  private stepFavour(): void {
    const b = this.bk, hub = b?.def.hub, f = hub ? favourOf(hub.stop) : undefined;
    if (!b || !hub || !f || this.phase !== 'play' || this.flags.has(f.over) || this.stage?.def.id === f.sit || this.jobOn || this.storyJobDue) return;
    if (f.sight ? !this.flags.has(f.sight) : this.hubNeed?.at !== 'favour') return;
    const at = this.favourSpot(f, hub, b), def = SITUATION_BY_ID[f.sit];
    if (!at || !def || this.jobBoard.first(this, at)) return;
    const to = f.to ? spotAt(f.to, b) : null;
    const next = new Stage(to ? { ...def, goal: { ...def.goal, to: { x: to.x - at.x, z: to.z - at.z } } } : def, b.def.system, this, at);
    this.standAside();
    this.stage = next;
    this.folded = null;
    this.dealt = null;
    next.enter(this);
  }

  /**
   * Where a mining system's den hides. In a hub it keeps clear of the places, the meeting point and the favour, on either side of the lane
   * (1 January 2027: Lantern Mile's woke beside Ossie's warm thing, Hollowforge's beside the Kestrel, and both sat by the meeting point).
   */
  private denSpot(lane: number, side: number): ReturnType<typeof denBerth> {
    const at = (along?: number, off?: number, s = side) => denBerth(this.ship.x, this.ship.z, this.ship.heading, lane, s, along, off);
    const b = this.bk, hub = b?.def.hub;
    if (!b || !hub) return at();
    const f = favourOf(hub.stop);
    const spots = [meetAt(hub, b), ...(ROAD_POSTINGS[hub.stop] ?? []).map((p) => spotAt(p.at!, b)), ...(hub.sights ?? []).map((s) => spotAt(s, b)), ...(b.areas ?? []), ...(b.port ? [b.port] : []), b.lane, ...(relayOf(b) ? [relayOf(b)!] : [])];
    if (f) { const p = this.favourSpot(f, hub, b); if (p) spots.push(p); if (f.to) spots.push(spotAt(f.to, b)); }
    const room = (p: { x: number; z: number }) => Math.min(...spots.map((q) => dhypot(q.x - p.x, q.z - p.z)));
    let best = at(), most = room(best);
    if (most >= DEN_CLEAR) return best;
    for (const off of DEN_OFF) for (const along of DEN_ALONG) for (const s of [side, -side]) {
      const c = at(along, off, s), r = room(c);
      if (r > most) { best = c; most = r; }
      if (most >= DEN_CLEAR) return best;
    }
    return best;
  }

  /** Where the system's favour is: its scene as it goes, else where it will be, or where it was once it is over and its card on the way. */
  get favourAt(): { name: string; x: number; z: number } | null {
    const b = this.bk, hub = b?.def.hub, f = hub ? favourOf(hub.stop) : undefined, e = this.encounter;
    if (!b || !hub || !f) return null;
    if (this.flags.has(f.over) && this.placeLast) return this.placeLast;
    const on = this.stage?.def.id === f.sit && !this.stage.result && e?.id === 'scene';
    const at = on ? e : this.favourSpot(f, hub, b);
    return at && { name: (hub.sights ?? []).find((s) => f.sight === `sight_${s.id}`)?.tag?.name ?? SITUATION_BY_ID[f.sit]!.name, x: at.x, z: at.z };
  }

  /** Where a favour's scene stands: the story place the hub keeps at its meeting point, one of its places, or a spot of its own. */
  private favourSpot(f: Favour, hub: HubDef, b: Breakout): { x: number; z: number } | null {
    if (f.at === 'meet') { const sp = STORY_PLACES.find((p) => p.stop === hub.stop && fixedPlace(p)); return sp ? besideMeet(sp, meetAt(hub, b)) : meetAt(hub, b); }
    if ('area' in f.at) { const key = f.at.area; return b.areas?.find((a) => a.script === key) ?? null; }
    return spotAt(f.at, b);
  }

  /** A story card's scene, answered while another job had the sky: it starts when that one is over (storyJob). */
  private storyJobDue: { sit: string; go: () => void } | null = null;
  private paid: Paid = { cyrite: 0, supplies: 0, fuel: 0 };
  /**
   * The answer to a story card that starts a scene of its own (Brook's transport, the Drift's walk: the script plays the card, the row's `hail`
   * is -1). The scene is set at its place, but she may have come by another way, or with a job on: then it is set here, now or as that job ends.
   * It used to be left out, and her yes did nothing (25 December 2026).
   */
  private storyJob(card: string, choice: string, answered: (st: Stage) => void): boolean {
    const jobs = this.bk?.def.areaJobs ?? {};
    const key = Object.keys(jobs).find((k) => { const d = SITUATION_BY_ID[jobs[k]!.sit]; return d?.hail === -1 && d.card === card && !!d.accept?.includes(choice); });
    if (!key || this.stage?.def.id === jobs[key]!.sit) return false;
    const start = () => {
      const a = this.bk?.areas?.find((x) => x.script === key);
      const next = makeStage(jobs[key]!.at, jobs[key]!.sit, this, a && { x: a.x, z: a.z });
      if (!next) return;
      this.areaJobsDealt.add(key);
      this.standAside();
      this.stage = next;
      this.folded = null;
      this.dealt = key;
      next.step(this, 0);
      answered(next);
    };
    if (this.jobOn) this.storyJobDue = { sit: jobs[key]!.sit, go: start }; else start();
    return true;
  }

  /** The job that has the stage gives it up to another: one not yet rung goes back in the queue, or to its place for her next visit; any other is over. */
  private standAside(): void {
    const cur = this.stage;
    // (one off the board that has not started is set up again when she comes near: sim/postings.ts)
    if (cur?.post && !cur.taken && !cur.result) { cur.giveWay(this); return; }
    // Its call comes off the desk with it: left there it rang with no job behind it, and a yes did nothing (Nothing to Declare, The Warm Object,
    // Run the Needle; 25 December 2026)
    if (cur?.def.card && !cur.result) this.desk.withdraw(cur.def.card);
    if (cur && (this.folded || this.dealt) && cur.rangAt === null && !cur.taken && !cur.result) {
      cur.giveWay(this);
      if (this.folded) this.laterQueue.unshift(this.folded); else this.areaJobsDealt.delete(this.dealt!);
      return;
    }
    const met = cur?.conclude(this);
    if (met) this.stagesMet.push(met);
    cur?.disperse(this);
  }

  private dealAreaJob(key: string, at: { x: number; z: number }): void {
    const job = this.bk?.def.areaJobs?.[key];
    if (!job || this.areaJobsDealt.has(key)) return;
    // a story card's scene with nothing of it in the sky beforehand is not set here: the card sets it as she says yes (storyJob). Brook's sat on
    // the fuel dock's stage from her first visit and kept every other job in the system from ringing (25 December 2026)
    const def = SITUATION_BY_ID[job.sit];
    if (def?.hail === -1 && !(def.actors ?? []).some((a) => (a.from ?? 'site') === 'site')) return;
    // the job before it is on the line or under way: this one is set once that is over, if she is still here (stepArea). Not on its heels
    // either: she has flown to this one, so it comes sooner than one that finds her, but not at once
    const cur = this.stage;
    if (this.jobOn || this.runTime - this.jobAt < PLACE_GAP) { this.areaJobDue = key; return; }
    // a job at the dock stands off it, on the way to the gate: a tanker can't start inside the berth, nor a cradle be held at in the middle of it
    const b = this.bk!, port = b.port, dx = b.lane.x - at.x, dz = b.lane.z - at.z, d = dhypot(dx, dz) || 1;
    const off = port && dhypot(port.x - at.x, port.z - at.z) < SAFE_R ? DOCK_OFF : 0;
    const next = makeStage(job.at, job.sit, this, { x: at.x + (dx / d) * off, z: at.z + (dz / d) * off });
    if (!next) return;
    this.areaJobsDealt.add(key);
    // a folded stop's job that has not rung yet (she flew straight to a place) waits its turn again, not given way
    this.standAside();
    this.stage = next;
    this.folded = null;
    this.dealt = key;
  }

  /**
   * A hub system's line: the region's question on top (under a story place's own line while one waits for her); under it, how many
   * places on the scan are still unvisited. What the dark gate needs is the HUD's gate line (gateWhy).
   */
  private hubGoal(hub: HubDef): { main?: string; quiet: string[]; out?: boolean } {
    const b = this.bk!;
    const open = this.hubOpen;
    const left = (b.areas ?? []).filter((a) => !this.flags.has(poiFlag(a.script))).length;
    const quiet = left ? [tr(left === 1 ? '1 place on the scan not visited' : '{n} places on the scan not visited', { n: left })] : [];
    if (this.storyPlace && !b.chase) quiet.unshift(tr(hub.question));
    // a berth waiting at the port (content/berths.ts): who is there, as a quiet line; it never holds the gate
    const berth = this.berthAt(hub.stop);
    if (berth && b.port && !this.boat) quiet.unshift(this.waitsLine(berth));
    return { main: open ? tr('Jump Gate open · fly through') : tr(hub.question), quiet, out: open };
  }

  /** Who is at the dock for her, as far as she knows (content/berths.ts). */
  private waitsLine(b: BerthDef): string {
    return tr(b.waits ?? '{who} waits at {port}', { who: tr(b.cast[0] ?? ''), port: tr(this.bk?.port?.name ?? '') });
  }

  /** When the gate first held her (Infinity: not yet), whether it has let go, and whether she was told. */
  private holdAt = Infinity;
  /** A card earned at a place, waiting only for the scene's queued voices (sim/script.ts `now`). */
  private nowCard: CardDef | null = null;
  /** The stop's own arrival line (its zone notice's reason), told by the jump's title card, not as a second notice under it. */
  arrivalLine: { tone: 'teal' | 'amber' | 'red' | 'white'; reason: string } | null = null;
  private gateLet = false;
  /** The hold's reason last told to her ('' when none): a new reason is told again, and the gate opening is told once. */
  holdNoted = '';

  /** The Narrows' scene (sim/narrows.ts): where it stands, when the key went in, and the blockade's hulls (Ashgrove's: he remembers one shot down, at the Rift). */
  private narrows: NarrowsState | null = null;
  private narrowsAt = 0;
  private blockadeHulls: number[] = [];
  /** Calloway's ship, in sight where she and Juno meet before the last gate (sim/patience.ts): at the Narrows from her call, watching. */
  patience: Watcher | null = null;
  /** When it comes, once what brings it is so (Infinity: not yet). */
  private patienceAt = Infinity;
  /** It has gone, or it is the warship she is fighting now: it does not come again. */
  private patienceOver = false;
  /** The last gate: Juno would sooner jump under her guns than beat her (sim/calloway.ts finaleCard, `run`). */
  private callowayRun = false;
  /** ...Calloway has said her last and her ship is out of it, stood aside, beaten or gone. */
  get callowaySettled(): boolean {
    if (!this.bk?.def.nemesis.finale) return true;
    const boss = this.command.boss;
    return this.flags.has(LAST_CALL) && !this.comms && (boss ? boss.leaving : this.command.state === 'idle' && (!this.callowayShip || this.command.count > 0));
  }
  /** ...and the First Sentinel can be woken: she is out of the way, or Juno has run for it (sim/gathering.ts). */
  get lastGateClear(): boolean { return this.callowaySettled || (this.callowayRun && !this.comms); }

  /** ...by the Tollgate while her field holds it shut, and at the Last Toll's gate once it is open, with Sam aboard. Her business done, it goes. */
  private stepPatience(b: Breakout): void {
    const f = this.flags, at = PATIENCE_STOPS[b.def.script ?? ''];
    if (this.patience && this.callowayShip && this.command.boss) { this.patience = null; this.patienceOver = true; }
    if (at && !this.patience && !this.patienceOver && !f.has(at.gone) && at.needs.every((x) => f.has(x))) {
      if (this.patienceAt === Infinity) this.patienceAt = this.runTime + at.wait;
      if (this.runTime >= this.patienceAt) {
        this.patience = { ...spawnPatience(b.lane, this.ship, at.stand), label: at.label };
        // (out of the gate with the flash any ship makes in one)
        if (at.stand.from === 'gate') this.events.push({ type: 'hullJumped', x: b.lane.x, z: b.lane.z });
      }
    }
    const p = this.patience;
    if (!p) return;
    if (at && !p.out && f.has(at.gone)) sendPatience(p, b.lane, at.out);
    if (!stepPatience(p, this.ship, 1 / 60)) return;
    this.events.push({ type: 'hullJumped', x: p.x, z: p.z });
    this.patience = null;
    this.patienceOver = true;
  }

  /** The Narrows gate is restarting and its damping field is down: no safe ring, and hostile hulls come in. */
  get fieldDown(): boolean { return this.narrows === 'reboot'; }

  /**
   * The Narrows (sim/narrows.ts): Calloway calls as Juno comes in, her ship in sight off the gate's flank, and watches from then on. The key
   * opens the gate, and the blockade comes whatever Juno told her. A journey that reaches the Narrows with the key already in finds it open.
   */
  private stepNarrows(t: number): void {
    const f = this.flags, keyed = f.has(relayFlag('narrows')), b = this.bk!;
    this.narrows ??= keyed ? 'done' : 'idle';
    if (this.narrows === 'done' || this.comms || this.call || this.phase !== 'play') return;
    if (this.narrows === 'reboot') { if (t - this.narrowsAt >= FIELD_DOWN) this.narrows = 'done'; return; }
    const mast = relayOf(b), card = CARD_BY_ID[PATIENCE];
    if (card && !this.cardsSeen.has(PATIENCE) && (t >= PATIENCE_AT || (!!mast && dhypot(mast.x - this.ship.x, mast.z - this.ship.z) < PATIENCE_NEAR))) {
      this.patience = spawnPatience(b.lane, this.ship);
      this.openComms(card);
      return;
    }
    if (!keyed) return;
    this.narrows = 'reboot';
    this.narrowsAt = t;
    // the key opens the gate at once (owner, 28 November 2026). Winnie says so herself, so no notice does
    for (const x of [REBOOTING, GATE_OPEN]) f.add(x);
    this.holdNoted = 'open';
    // the blockade: the Kind Regard and her pickets, from the gate's side
    this.blockadeHulls = this.applyOutcome({ text: '', spawn: [{ variant: 'lancer', n: 1, from: 'ahead' }, { variant: 'picket', n: 2, from: 'ahead' }] }, 0, []);
  }

  /** A hub beat of the stop's script is still due: a job's call waits for it. */
  scriptHoldsJob(): boolean { return !!this.script?.holdsJob(this.flags, this.tankCap ? this.fuel / this.tankCap : 0); }

  /** A free moment for the story: nothing hostile near or firing, no card or call open or a job's call waiting to ring (it goes first), no job fight, not in a ring or a jump (a road gate's ring is fine). */
  private scriptFree(busy: Busy, t: number, lull = false): boolean {
    // (a hub's story goes on in its dock's safe ring once she is out of the dock: Ilse's call came 25 s after Kellern; owner, 11 December 2026)
    // waiting at a shut gate, she is waiting for this: a job she has taken, mining or flying among rocks no longer hold the story back (owner,
    // 14 November 2026: a taken job kept the stop's call from ever coming while the HUD said to wait for it); only a fight does
    // (a gate held for a handshake, a story place's beat, has no clock: being at it, in its ring, is waiting too, or a card she flew
    // away from before it opened would never come there, and the gate would hold her for good: found 23 November 2026)
    const waiting = this.holdAt < Infinity || (this.safe === 'lane' && !!this.gateWhy);
    return (busy === 'free' || (waiting && (busy === 'mining' || busy === 'tight'))) && !this.call && !this.comms && !this.desk.eagerWaiting() && !(lull ? this.floor.busy(t) : this.floor.blocksCard(t)) && (!this.safe || (!!this.bk?.def.hub && !this.docked) || this.bk?.def.script === 'narrows' || !!this.bk?.def.relay || waiting) && (!this.stage?.taken || waiting) && t - this.desk.lastThreat >= DESK.settle.major && (waiting || (t - this.desk.lastMine >= DESK.mineSettle && t - this.jobAt >= JOB_AIR));
  }

  private scriptCtx(busy: Busy, t: number) {
    const b = this.bk!, s = this.ship;
    // a relay she wakes herself is reached when it is awake (sim/uplink.ts); the Narrows' when she comes near
    // (a woken relay is told wherever she is: a given one wakes while she holds further off, an adrift one tumbles away)
    const sites: Record<string, { x: number; z: number } | null> = { gate: b.lane, port: b.port, audit: b.audit, mast: relayOf(b), relay: b.def.script === 'narrows' ? relayOf(b) : this.uplink >= 1 && !this.area ? { x: this.ship.x, z: this.ship.z } : null };
    const ar = this.hereArea;
    for (const p of stopPlaces(STORY_PLACES, this.stopKey, this.flags)) sites[p.id] = ar ? { x: ar.x, z: ar.z } : b.def.hub ? meetAt(b.def.hub, b) : placeAt(p, b);
    return {
      t, arrived: this.areaAt >= 0 ? this.areaAt : this.desk.arrived, busy, free: this.scriptFree(busy, t), lull: this.scriptFree(busy, t, true), slow: this.stageSlow(), tank: this.tankCap ? this.fuel / this.tankCap : 0, flags: this.flags,
      // the first system past Cerro has its own word on the pursuit (stolen): the days count from the next stop
      pursuit: b.def.first ? Infinity : Math.max(0, halfDays((this.sortie.calloway ?? Infinity) / DAY_SECONDS - t / DAY_SECONDS)),
      dist: (site: string) => { const p = sites[site]; return p ? dhypot(p.x - s.x, p.z - s.z) : Infinity; },
      lane: dhypot(b.lane.x, b.lane.z),
      cardDone: (id: string) => this.cardsSeen.has(id) && !this.comms && !this.call,
      placeDone: (id: string) => { const p = STORY_PLACES.find((x) => x.id === id); return !!p && placeDone(p, this.flags); },
    };
  }

  /** What a script row does when it plays. */
  private playOutput(o: Output): void {
    const name = this.bk?.def.name ?? '';
    // a line may carry what the flags add up to: the debt left, the relays lit
    const vars = { debt: debtLeft(this.flags), relays: relaysLit(this.flags) };
    if ('radio' in o) this.events.push({ type: 'ping', id: `${o.radio.live ? 'say' : o.radio.cue === 'now' ? 'now' : o.radio.cue ? 'cue' : o.radio.scene ? 'scene' : 'story'}_${o.radio.row ?? this.runTime.toFixed(1)}`, from: tr(o.radio.from), caller: o.radio.caller, text: tr(o.radio.text, vars), moment: 'calm', system: name, ...(o.radio.gist ? { gist: tr(o.radio.gist, vars) } : {}), ...(o.radio.answer ? { answer: true } : {}), ...(o.radio.lead ? { lead: o.radio.lead } : {}), ...(o.radio.big ? { big: true } : {}) });
    // a stop's arrival notice names the system: the jump's title card names it already, so its reason becomes the card's kicker (23 November 2026)
    else if ('notice' in o && this.bk && o.notice.headline === this.bk.def.name && o.notice.reason && this.runTime - this.desk.arrived < 3) this.arrivalLine = { tone: o.notice.tone, reason: o.notice.reason };
    // (a Sentinel she forced did not let her through: she bypassed it, and the stop's key notice says so; owner 7 December 2026)
    else if ('notice' in o && o.notice.headline === 'Ada’s key works' && this.sentinelForced) this.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Gate controls bypassed', reason: 'public access restored', main: true });
    // (one she convinced says so itself, "Sentinel convinced", and the gate says it is open: the key's notice was a third for the same news)
    else if ('notice' in o && o.notice.headline === 'Ada’s key works' && this.sentinelTrusted) return;
    else if ('notice' in o) this.events.push({ type: 'storyNotice', tone: o.notice.tone, headline: o.notice.headline, reason: o.notice.reason && (o.notice.reason.includes('{') ? tr(o.notice.reason, vars) : o.notice.reason), ...(o.notice.near ? {} : { main: true }) });
    else if ('objective' in o) this.storyObjective = { main: o.objective.main && tr(o.objective.main), quiet: o.objective.quiet && tr(o.objective.quiet), from: o.objective.from };
    else if ('card' in o) {
      const def = CARD_BY_ID[o.card];
      // an urgent card opens now in a fight, where the desk would hold it (the Narrows' note: the gate's reboot waits on it); otherwise the desk
      if (def && o.urgent && this.busy() === 'fight' && !this.comms && !this.call && this.phase === 'play') this.openComms(def);
      // a card earned at a story place opens as she finishes there (sim/script.ts `now`)
      // (a voice of the scene still queued goes first: the card waits for it here, not on the desk, so it still opens at the place)
      else if (def && o.now) this.nowCard = def;
      else if (def) this.desk.offer(def, 'major', this.runTime, false, true);
    }
    else if ('wall' in o) this.flags.add(o.wall);
    else if ('chase' in o) { const b = this.bk; if (b) { b.heat = Math.max(b.heat, 0.4); b.nextPursuit = Math.min(b.nextPursuit, this.runTime + 3); } }
    else this.flags.add(`pursuit_${o.pursuit}`);
  }

  /** Who calls, and when. Everything that wants to talk is offered to the desk, which says when it is heard. */
  private stepComms(): void {
    const b = this.bk!, t = this.runTime, s = this.ship, d = this.desk;
    if (!this.alive || this.phase !== 'play') return;
    const busy = this.busy();
    const was = this.wasBusy;
    this.wasBusy = busy;
    d.watch(busy, t);
    d.sweep(t, this.docked);
    // the recovery: nobody else calls while Lane Control flies her in, and Sam's channel opens once, 2 km out from the dock
    if (recovering(this.flags)) {
      const dock = b.audit, near = !!dock && dhypot(dock.x - s.x, dock.z - s.z) <= SAM_CALL_R;
      if (((near && !this.floor.busy(this.runTime)) || this.recoverT >= RECOVERY_T - 1e-6) && !this.cardsSeen.has(SAM_BEAT)) {
        const sam = CARD_BY_ID[SAM_BEAT];
        // his lines on the way in are said by now (his channel waits for them): any still waiting would land after his code
        this.radioQ.length = 0;
        this.floor.drop((e) => e.type === 'ping');
        if (sam) this.openComms(sam);
      }
      return;
    }
    // a call nobody picked up: the channel closes
    if (this.call && t >= this.callUntil) this.lapse();

    // the moments worth a word: the arrival, a fight won, a hold nearly full
    if (!this.arrivalSaid && t >= 5) { this.arrivalSaid = true; d.moment('arrive', t, this.deskRng); }
    if (busy === 'fight') this.fightT += 1 / 60;
    else if (was === 'fight' && busy !== 'transit') {
      if (this.fightT > 6) d.moment('won', t, this.deskRng);
      this.fightT = 0;
    }

    // follow-ups, once due
    // (a card she has just earned at a place goes first: nothing else opens over the scene she is in)
    const due = this.nowCard ? -1 : this.follows.findIndex((f) => f.at <= t && (!f.quick || this.phase === 'play'));
    if (due >= 0) {
      const [f] = this.follows.splice(due, 1);
      const def = CARD_BY_ID[f!.card];
      if (def && !this.cardsSeen.has(def.id)) {
        if (f!.quick) this.openComms(f!.said ? said(def, f!.said) : def);
        else {
          // the herald goes to the floor at once, so the card (offered below) waits for it, whatever else is quiet; the archive's
          // message follows its herald closely (the partition opening, then what is in it)
          if (def.herald && !this.wakeHerald) { this.wakeHerald = true; this.events.push({ type: 'storyNotice', tone: 'teal', headline: def.herald.headline, reason: def.herald.reason }); this.floor.take(this.events, t); }
          if (def.id === WAKE_BEAT) d.chain.add(def.id);
          d.offer(def, weightOf(def), t, false, def.trigger === 'story');
        }
      }
    }
    // the stop's story script: its lines wait for a safe moment and never drop (sim/script.ts)
    // the ghost: it comes after a while of quiet sky, and never in a fight
    if (this.ghost) stepGhost(this.ghost, s, (this.ghostAge += 1 / 60), 1 / 60);
    else if (!this.ghostMade && b.def.script === GHOST_STOP && this.scriptFree(busy, t) && (this.ghostWait += 1 / 60) >= GHOST_AFTER) {
      this.ghostMade = true;
      this.ghost = spawnGhost({ x: s.x, z: s.z, heading: s.heading });
      this.flags.add('ghost_here');
    }
    if (this.ghost?.near) this.flags.add('ghost_close');
    // what the flags add up to (relays lit, thread steps, the proofs), kept as flags for the script and the cards (sim/evidence.ts)
    if (this.flags.has(ON_ROAD)) derive(this.flags);
    else for (const [clue, sig] of SIG_CLUES) if (this.flags.has(clue)) this.flags.add(sig);
    this.stepArea(t);
    this.residents.step();
    this.feats.step();
    this.stepEcho();
    if (this.script) for (const o of this.script.step(this.scriptCtx(busy, t))) this.playOutput(o);
    if (b.def.script === 'narrows' && this.flags.has(ON_ROAD)) this.stepNarrows(t);
    if (this.phase === 'play' && this.flags.has(ON_ROAD)) this.stepPatience(b);
    // the first system's audit dock calls when you come up on it, while its lock holds
    if (b.def.first && !this.docked) {
      const near = (p: { x: number; z: number } | null) => !!p && dhypot(s.x - p.x, s.z - p.z) < PORT_CALL;
      // (the depot used to say so on the radio: its name is over it, and flying into its ring docks; owner, 1 January 2027)
      if (!this.auditCalled && !lockLifted(this.flags) && near(b.audit)) {
        this.auditCalled = true;
        d.offer(CARD_BY_ID.audit_hail!, 'major', t, true);
      }
    }
    // on the road a stop has one card at most, its own (living-world plan, 22 November 2026): no port approach card and no chance card
    const road = this.flags.has(ON_ROAD);
    // the port's approach calls once (not in the first system past Cerro, whose story is enough)
    if (!road && !b.def.first && !this.portCalled && !this.docked && b.port && dhypot(s.x - b.port.x, s.z - b.port.z) < PORT_CALL) {
      this.portCalled = true;
      const def = pickCard(this.commsCtx(), this.blocked(), this.rng, 'port');
      if (def && (weightOf(def) === 'major' || this.deskRng.next() < DESK.portNews)) d.offer(def, weightOf(def), t, true);
    }
    // a new card by chance: only on an opportunity, never on a timer alone, and few a sortie; none in the first system past Cerro, whose story is enough
    if (!road && !b.def.quiet && !b.def.first && t >= this.cardNext && d.wants(t, busy)) {
      const def = pickCard(this.commsCtx(), this.blocked(), this.rng);
      if (def) { d.offer(def, weightOf(def), t); d.used(); }
    }

    // deliver the one that is next, if the moment is right: a story line still waiting goes first, and a card is FLOOR.moments after the last
    // ...but the archive's message follows the paint card closely, once the herald has said it was found, and a job follows the story card by DESK.eager
    const chained = this.wakeHerald && !this.cardsSeen.has(WAKE_BEAT);
    const jobWaits = d.eagerWaiting(), heldForLines = jobWaits && this.floor.busy(t) && !this.floor.busy(t, true);
    // (the archive's message waits for its herald to be out: the partition opens, then what is in it)
    // (and nothing opens over the night a Sentinel plays back: at the open gate the script's own card still does)
    if (!this.call && !this.nowCard && !this.echo && !this.floor.busy(t, jobWaits) && !(chained && this.floor.waiting) && this.floor.mayMoment(t, chained ? 4 : jobWaits ? DESK.eager : undefined)) {
      const a = d.next(busy, t, heldForLines);
      if (a) {
        const pre = a.def.trigger === 'chance' || a.def.trigger === 'follow' || a.def.trigger === 'port' || a.def.trigger === undefined;
        if (!pre || condOk(a.def.when, this.commsCtx())) {
          if (a.tier === 'major') return this.openComms(a.def);
          this.openCall(a.def);
        }
      }
    }
    // the radio: a line, no answer. A card on the table has the screen. Filler (chatter, the weather desk, traffic advisories) is the
    // open chart's: on the road the quiet is meant (owner, 1 January 2027: a name on the screen and no words, 23 times a trip)
    const filler = !b.def.home && !b.def.first && !this.flags.has(ON_ROAD);
    if (filler && !this.call && !this.script?.waiting()) {
      const m = d.pingFor(busy, t, this.deskRng);
      if (m) this.say(m);
    }
  }

  /**
   * A voice's lines on the radio one after another, as subtitle beats: the first after `delay` seconds of play, then one
   * every `gap`. They wait out a pause, and a new sortie drops any still waiting.
   */
  /**
   * The gates were locked after the Severance to all but ships with a Charter (the government and the people who work for it, sim/charter.ts), to keep jumps to a
   * minimum after Varo, the Continuance said (owner, 5 December 2026; Varo canon 18 December 2026). So a hub's gate is locked to her, not dead: the
   * first time she comes near it while it is, a government freighter and its Custody escort go through it in front of her.
   */
  private stepGovPass(b: Breakout): void {
    if (!this.hubNeed || this.govPassed || this.phase !== 'play' || b.jumpT >= 0) return;
    if (dhypot(b.lane.x - this.ship.x, b.lane.z - this.ship.z) > GOV_PASS_NEAR) return;
    this.govPassed = true;
    this.govConvoy(GOV_PASS_BACK);
    // the gate's Sentinel waves them through and turns her away, as it happens: once a journey. At every big gate after it they just go through
    // (the same line seven times a trip; owner, 1 January 2027)
    if (this.flags.has(GOV_PASS_FLAG)) return;
    this.flags.add(GOV_PASS_FLAG);
    this.radioLines('cue_gate_pass', tr(SENTINEL), 'sentinel', [tr(SENTINEL_REFUSE)], 0);
  }

  /**
   * The long flights across a hub (content/travel.ts): after a minute or so of quiet flying, the next line nobody has said yet. The
   * clock only runs while she is crossing (not at a place, a fight, a card, a call or a line on the radio), so a line never talks
   * over the story.
   */
  private stepTravel(b: Breakout, dt: number, speed: number): void {
    const beats = b.def.hub ? TRAVEL[b.def.hub.stop] : undefined;
    if (!beats || this.phase !== 'play' || b.jumpT >= 0) return;
    const quiet = speed >= TRAVEL_SPEED && !this.area && !this.call && !this.comms && !this.nowCard && !this.radioQ.length
      && !this.floor.busy(this.runTime) && !this.inDanger() && !this.script?.waiting();
    if (!quiet) return;
    if ((this.travelT += dt) < TRAVEL_GAP[this.travelN % 2]!) return;
    const next = beats.find((x) => !this.flags.has(travelFlag(x.id)));
    if (!next) return;
    this.flags.add(travelFlag(next.id));
    this.travelT = 0;
    this.travelN++;
    this.radioLines(`travel_${next.id}`, tr(next.from), next.caller, next.lines.map((l) => tr(l)), 0);
  }

  /**
   * A government freighter and its Custody escort, going through the gate from `back` units short of it, on the side away from her:
   * at a hub whose gate is locked to her (stepGovPass), and in Cerro's opening as she hauls the last rock (sim/tutor.ts).
   */
  govConvoy(back: number, pace = 1, escort = 1): void {
    const b = this.bk;
    if (!b) return;
    if (!this.traffic) this.traffic = new Traffic(this, { n: 0, patrols: false, routes: [], busy: false });
    const dx = this.ship.x - b.lane.x, dz = this.ship.z - b.lane.z, d = dhypot(b.lane.x, b.lane.z) || 1;
    const side = (dx * (-b.lane.z / d) + dz * (b.lane.x / d)) > 0 ? -1 : 1;
    this.traffic.passGate(this, 'freighter', CHARTER_TAG.freighter, back, side * 140, 3 * pace);
    this.traffic.passGate(this, 'enforcer', CHARTER_TAG.escort, back + 60, side * 190, 0.8 * pace * escort);
  }

  radioLines(id: string, from: string, caller: string, texts: readonly string[], delay = 0, gap = RADIO_GAP, lead?: string): void {
    const at = this.runTime + delay;
    texts.forEach((text, i) => this.radioQ.push({ at: at + i * gap, id: i ? `${id}_${i}` : id, from, caller, text, ...(lead ? { lead } : {}) }));
    this.radioQ.sort((a, b) => a.at - b.at);
    this.flushRadio();
  }

  /**
   * Drop the opening lesson's lines still to be said (`train_`): they speak of the moment they were made for, so once the raiders call or
   * she jumps they are out of date (owner, 27 November 2026: Sam's raider line came after the jump).
   */
  dropLessonLines(): void {
    this.radioQ = this.radioQ.filter((r) => !r.id.startsWith('train_'));
    this.floor.drop((e) => e.type === 'ping' && e.id.startsWith('train_'));
  }


  /** Drop radio lines still to be said, by id: they speak of a moment that has passed. */
  dropRadio(test: (id: string) => boolean): void {
    this.radioQ = this.radioQ.filter((r) => !test(r.id));
    this.floor.drop((e) => e.type === 'ping' && test(e.id));
  }

  private flushRadio(): void {
    if (!this.radioQ.length || this.phase !== 'play') return;
    const name = this.bk?.def.name ?? '';
    while (this.radioQ.length && this.radioQ[0]!.at <= this.runTime) {
      const r = this.radioQ.shift()!;
      this.events.push({ type: 'ping', id: r.id, from: r.from, caller: r.caller, text: r.text, moment: 'calm', system: name, ...(r.lead ? { lead: r.lead } : {}) });
    }
  }

  /** Nobody is on the radio, and nobody is waiting to be. */
  get radioIdle(): boolean { return !this.floor.waiting && !this.floor.speaking(this.runTime); }

  /** The floor (sim/floor.ts): this step's radio lines and notices join the queue, and one may go out. */
  private speak(): void {
    this.floor.fight = !!this.bk && this.phase === 'play' && this.busy() === 'fight';
    // the stored message follows Ned's line: no radio chatter slips in between them
    this.floor.cardDue = this.wakeHerald && !this.cardsSeen.has(WAKE_BEAT);
    // a Sentinel listening holds its question for the story's lines: they come one after another, not a hub's twenty seconds apart
    // (and while she waits at the gate for the story to finish talking: the drive holds for it, so the hub's spacing would only keep her there)
    // (and while the link comes up: she sits in the ring with nothing to do, and a line held back for its gap came as the question opened)
    this.floor.rush = this.phase === 'play' && (this.relay.phase === 'ask' || (this.relay.phase === 'connect' && this.relay.uplinking));
    this.floor.take(this.events, this.runTime);
    // a line the story has moved past (a hail once she is beside the hull, a lead-up once its beat is done) goes unsaid
    if (this.script && this.floor.waiting) this.floor.drop((q) => q.type === 'ping' && this.script!.outdated(q.id, this.flags));
    if (this.floor.unheard.length) this.unheard.push(...this.floor.unheard.splice(0));
    const e = this.floor.step(this.runTime, this.phase === 'play' && !this.call && this.alive);
    if (e) {
      this.events.push(e);
      // the stored message opens over the end of Ned's line, once it is out (WAKE_AFTER_NED)
      if (e.type === 'ping' && e.id === 'cue_ned_core' && !this.cardsSeen.has(WAKE_BEAT) && !this.flags.has('archive_woke')) this.follows.push({ card: WAKE_BEAT, at: this.runTime + WAKE_AFTER_NED, quick: true });
      // the first stroke of paint waits for her voice to have gone out
    }
  }

  /** One line on the radio for this moment, if one fits and has not been heard. */
  private say(m: Moment): void {
    const b = this.bk!, x = this.commsCtx();
    const pool = CHATTER.filter((c) => c.on.includes(m) && !this.heardChatter.has(c.id) && (!c.kind || c.kind.includes(x.kind)) && (c.netted === undefined || c.netted === x.netted));
    if (!pool.length) return;
    const c = pool[this.deskRng.int(pool.length)]!;
    this.heardChatter.add(c.id);
    this.desk.spoke(this.runTime);
    this.events.push({ type: 'ping', id: c.id, from: c.from, caller: c.caller, text: c.text, moment: m, system: b.def.name });
  }

  /** A card as a call: the world does not wait. It lapses if nobody answers. */
  private openCall(def: CardDef): void {
    useIds(this.ids);
    const o = openCard(def, this.commsCtx(), this.rng);
    this.cardsSeen.add(def.id);
    this.call = o;
    this.callUntil = this.runTime + (o.tier === 'important' ? DESK.window.important : DESK.window.routine);
    this.desk.closed(this.runTime);
    this.floor.opened(this.runTime, def.id);
    if (this.stage && this.stage.rangAt === null && def.id === this.stage.def.card) this.stage.rangAt = this.runTime;
    this.events.push({ type: 'call', id: def.id, tier: o.tier as 'important' | 'routine', kind: def.kind, from: o.def.from, title: o.def.title, seconds: this.callUntil - this.runTime });
  }

  /**
   * A job's call still ringing when the story's own moment is due (a Sentinel's question): it is put back, not lost. The channel closes
   * without counting as ignored, and the job rings again once the moment is over (sim/stage.ts re-offers a call the desk let go), so
   * neither waits on the other (owner, 13 December 2026: no waiting room for a timer to run out).
   */
  holdCall(): void {
    const o = this.call;
    if (!o) return;
    this.call = null;
    this.desk.closed(this.runTime);
    this.floor.closed(this.runTime);
    this.events.push({ type: 'callEnd', id: o.def.id, lapsed: false });
  }

  /** Nobody answered: the channel closes and nothing happens. */
  private lapse(): void {
    const o = this.call;
    if (!o) return;
    this.call = null;
    this.desk.closed(this.runTime);
    this.floor.closed(this.runTime);
    this.run.cards.push({ id: o.def.id, choice: 'lapsed', won: false, t: Math.round(this.runTime) });
    this.events.push({ type: 'callEnd', id: o.def.id, lapsed: true });
    this.stage?.lapsed(this, o.def.id);
  }

  /** A card to offer once `delay` seconds have passed and the floor is free (the follow-up queue). */
  follow(card: string, delay: number): void {
    if (!this.cardsSeen.has(card) && !this.follows.some((f) => f.card === card)) this.follows.push({ card, at: this.runTime + delay });
  }

  /** Put a card on the table: the world waits (or slows), and anyone it brings arrives. */
  openComms(def: CardDef): void {
    useIds(this.ids);
    this.lapse();
    const x = this.commsCtx();
    const o = openCard(def, x, this.rng);
    this.cardsSeen.add(def.id);
    this.desk.closed(this.runTime);
    this.floor.opened(this.runTime, def.id, !!def.big);
    if (def.herald) { const h = def.herald; this.floor.drop((e) => e.type === 'storyNotice' && e.headline === h.headline && e.reason === h.reason); }
    if (def.ledger) o.ledger = ledgerFor(def.ledger);
    if (def.doc) o.doc = ledgerFor(def.doc.kind);
    this.comms = o;
    this.phase = 'comms';
    if (def.arrive) o.brought.push(...this.applyOutcome(def.arrive, o.fee, []));
    refresh(o, this.commsCtx());
    // (the same talk going on is no new channel)
    if (!def.talk) this.events.push({ type: 'comms', id: def.id, tier: 'major', kind: def.kind, from: o.def.from, title: o.def.title, slow: o.slow > 0 });
  }

  /** A berth scene due now (content/berths.ts): docked at a hub's port, or its host alongside, its flags met, not played yet. */
  berthDue(): BerthDef | null {
    const stop = this.bk?.def.hub?.stop;
    return stop && (this.phase === 'dock' || this.phase === 'meet') ? this.berthAt(stop) : null;
  }
  /** The boat its host has come out to her in, while they talk alongside ('' at a dock). */
  get berthBoat(): string { return this.phase === 'meet' ? this.boat?.name ?? '' : ''; }

  /** The berth waiting at a hub's port, if its flags are met and it has not played. */
  private berthAt(stop: string): BerthDef | null {
    const f = this.flags;
    const b = BERTHS.find((x) => x.stop === stop && !f.has(berthFlag(x.id)) && (x.if.has ?? []).every((y) => f.has(y)) && !(x.if.not ?? []).some((y) => f.has(y)));
    return b ? { ...b, lines: berthLines(b, f) } : null;
  }

  // ── a hub's named clocks (content/hubs.ts HubClock) ──
  /** How many of the hub's clocks Wanted has run through this sortie. */
  clocksHit = 0;
  /** The hub's port is shut to her (its last clock): no docking, no respite, until Wanted falls under PORT_OPENS. */
  portShut = false;

  /** Wanted crossing a named clock: one of Custody's captains sets out, or the port shuts, which is told. */
  private stepClocks(b: Breakout): void {
    const hub = b.def.hub;
    if (!hub || this.phase !== 'play') return;
    if (this.portShut && b.heat < PORT_OPENS) {
      this.portShut = false;
      this.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Port open again', reason: b.port?.name ?? '' });
    }
    const c = hub.clocks[this.clocksHit];
    if (!c || b.heat < c.at) return;
    this.clocksHit++;
    if (c.does === 'captain' && b.def.notice.captain && !this.captainMet) this.captainAt = Math.min(this.captainAt, this.runTime + CUTTER_SECS);
    if (c.does === 'port') this.portShut = true;
    // told only when something shuts on her: the rest is on the Wanted bar and in ADA-1's answer when asked (owner, 1 January 2027)
    if (c.does === 'port') this.events.push({ type: 'storyNotice', tone: 'amber', headline: c.name, reason: 'lie low to open it again', main: true });
  }

  /** The hub's next named clock, for ADA-1 when asked (English, for t()), or null. */
  get nextClock(): string | null {
    return this.bk?.def.hub?.clocks[this.clocksHit]?.name ?? null;
  }

  // ── an echo (content/echoes.ts): the hub's relay plays back the night the gates closed ──
  /** The echo playing now, if any. */
  echo: EchoPlay | null = null;

  /** As a hub's relay wakes, its echo begins (once): the recorded hulls between the relay and the gate, and at the first, ADA-1's one line. */
  private stepEcho(): void {
    const b = this.bk, hub = b?.def.hub;
    if (this.echo && !echoPoses(this.echo, this.runTime)) this.echo = null;
    if (!b || !hub || this.echo || this.phase !== 'play' || !this.flags.has(relayKey(b.def))) return;
    const def = ECHOES.find((e) => e.stop === hub.stop);
    const relay = relayOf(b);
    if (!def || !relay || this.flags.has(echoFlag(def.stop))) return;
    this.flags.add(echoFlag(def.stop));
    const dx = b.lane.x - relay.x, dz = b.lane.z - relay.z, d = dhypot(dx, dz) || 1;
    this.echo = { def, at: this.runTime, ox: relay.x, oz: relay.z, ux: dx / d, uz: dz / d };
    // (a cue: said next, while the echo is still in the sky; it came one to two and a half minutes after it, 25 December 2026)
    if (def.aloud) this.radioLines(`cue_echo_${def.stop}`, tr(ADA), 'core', [tr(def.line)], 1);
  }

  /** The echo's hulls where they are now (render/echo.ts), or null. */
  echoNow(): EchoPose[] | null {
    return this.echo ? echoPoses(this.echo, this.runTime) : null;
  }

  /**
   * A hub's chapter close (content/chapters.ts), once its gate is awake: what she told the Sentinel, who stood with her, and what comes next.
   * Read between the systems, as she leaves (it held the world in flight until 25 December 2026, and at Yard Nine it came up in the middle of a job).
   */
  chapterPending(): ChapterView | null {
    const hub = this.bk?.def.hub;
    const def = hub && CHAPTERS.find((c) => c.stop === hub.stop);
    if (!hub || !def || this.flags.has(chapterFlag(def.stop)) || !this.hubOpen) return null;
    return chapterView(def, this.flags);
  }

  /** The chapter close has been read: it never shows again. */
  chapterSeen(stop: string): void { this.flags.add(chapterFlag(stop)); }

  /**
   * The page she reads as she leaves, if there is one: a big system's close, or the piece of Ada's story a small one's Sentinel kept
   * (content/memories.ts). Ada's letters opened in flight until 1 January 2027, in the fight her Sentinel's waking brings.
   */
  pagePending(): PageView | null {
    const m = memoryAt(this.bk?.def.script);
    return this.chapterPending() ?? (m && this.flags.has(relayFlag(m.stop)) && !this.flags.has(memoryFlag(m.n)) ? memoryView(m) : null);
  }

  /** The page is hers: it never shows again, and Ada's whole note is in the evidence file. */
  pageSeen(v: PageView): void {
    if (v.kind === 'chapter') return this.chapterSeen(v.stop);
    for (const f of [memoryFlag(v.n), memoryAt(v.stop)!.wall]) this.flags.add(f);
  }

  /**
   * The berth has been played: it leaves its flags, never plays again, and is the way out (of the dock, or from alongside). `picks` are her
   * answers to what its host asked, in order, by place in the list; the first, where there is none.
   */
  berthSeen(id: string, picks: readonly number[] = []): void {
    const b = BERTHS.find((x) => x.id === id);
    if (!b) return;
    const asked = berthLines(b, this.flags).flatMap((l) => (l.ask ? [l.ask] : []));
    for (const f of [berthFlag(id), ...(b.sets ?? []), ...asked.flatMap((a, i) => (a[picks[i] ?? 0] ?? a[0]!).sets)]) this.flags.add(f);
    if (b.gain) this.applyOutcome({ text: '', ...b.gain }, 0, []);
    // a gift from the host: one Mark step, fitted free, said on a Signal and traced on the hull
    if (b.gift) {
      const lv = (this.levels[b.gift] ?? 0) + 1;
      this.setLevels({ ...this.levels, [b.gift]: lv });
      this.events.push({ type: 'fitted', id: b.gift });
      this.events.push({ type: 'storyNotice', tone: 'teal', headline: `${UPGRADE[b.gift]?.name ?? b.gift} · level ${lv}`, reason: `A gift from ${hostName(b)}` });
    }
    if (this.phase === 'dock') this.undock();
    else if (this.phase === 'meet') this.partWays();
  }

  /**
   * The player asks ADA-1 where things stand (Q in flight, a tap on the objective): she answers at once with the objective and what the
   * Wall still lacks (sim/ask.ts). Only once she is awake, in flight, with no card up. `at` and `set` place the journey on the Wall.
   */
  /**
   * The intro's autopilot (owner, 11 December 2026: "the ship is flying on auto pilot while this stuff is going on"): the world
   * is held under the intro (main.ts) and she alone flies herself, a slow wide circle round where she started. `cruiseClear`
   * first moves loose rock off the circle; the opening's lesson is begun only once the intro is done, ahead of wherever she is.
   */
  cruise(dt: number): void {
    const s = this.ship, w = CRUISE_V / CRUISE_R;
    Object.assign(this.prev, s);
    s.heading += w * dt;
    s.yawRate = w; s.helm = 0.3; s.thrust = 0.45;
    s.vx = dcos(s.heading) * CRUISE_V; s.vz = -dsin(s.heading) * CRUISE_V;
    s.x += s.vx * dt; s.z += s.vz * dt;
    s.invuln = Math.max(s.invuln, 1);
  }

  /** Clear the intro's circle: rock on it is moved just off it, inside or out. */
  cruiseClear(): void {
    const s = this.ship, cx = s.x - dsin(s.heading) * CRUISE_R, cz = s.z - dcos(s.heading) * CRUISE_R;
    for (const r of this.field.rocks) {
      const dx = r.x - cx, dz = r.z - cz, d = dhypot(dx, dz) || 1, gap = r.r + SHIP_R + 10;
      if (Math.abs(d - CRUISE_R) >= gap) continue;
      const to = d > CRUISE_R ? CRUISE_R + gap : CRUISE_R - gap;
      r.x = cx + (dx / d) * to; r.z = cz + (dz / d) * to;
    }
  }

  /** Where the autopilot flies: the guide's target (the course she set, else the objective); a gate she flies on through. */
  autoGoal(): AutoGoal | null {
    const g = guideTarget(this);
    if (!g) return null;
    return { x: g.x, z: g.z, r: g.r, through: g.kind === 'lane' };
  }

  /**
   * What the autopilot steers round: rock and bulwarks near her, every built thing (sim/solids.ts), and other hulls. Traffic
   * is read where it is going; a hostile hull only where it is, so one on her tail never blocks the way ahead.
   */
  private autoObstacles(): Obstacle[] {
    const s = this.ship, out: Obstacle[] = [], near = (x: number, z: number) => Math.abs(x - s.x) < 200 && Math.abs(z - s.z) < 200;
    for (const r of this.field.rocks) if (near(r.x, r.z)) out.push(r);
    for (const b of this.field.bulwarks) out.push(b);
    const wards = this.aliens.filter((a) => a.ward);
    for (const k of solidsOf(this)) if (near(k.x, k.z) && !wards.some((a) => a.x === k.x && a.z === k.z)) out.push(k);
    for (const a of this.aliens) {
      if (!near(a.x, a.z) || cloaked(a)) continue;
      out.push(a.ward ? { x: a.x, z: a.z, r: a.r * 0.9, vx: a.vx, vz: a.vz } : { x: a.x, z: a.z, r: a.r });
    }
    return out;
  }

  /** Switch the autopilot on (only with somewhere to go, and her hands free) or off. Returns whether it is on. */
  setAutopilot(on: boolean): boolean {
    const free = this.alive && this.phase === 'play' && !(this.bk && (this.bk.jumpT >= 0 || recovering(this.flags) || this.yardPhase > 0));
    const next = on && free && !!this.autoGoal() && !arrived(this.ship, this.autoGoal()!);
    if (next !== this.autopilot) { this.events.push({ type: 'autopilot', on: next }); this.autoMemo = newAutoMemo(); }
    this.autopilot = next;
    return next;
  }

  /** Who calls out what the scope shows: ADA-1, once she is awake (owner, 26 December 2026: no voice nobody has introduced), or the scope itself. */
  get lookout(): string { return this.flags.has(CORE_MET) && !this.flags.has(RESTING) ? tr(ADA) : tr('Scope'); }

  askAda(at: number, set: RegionSet): boolean {
    if (!this.bk || this.phase !== 'play' || this.call || !this.flags.has(CORE_MET)) return false;
    const v = wallView(this.flags, at, set);
    // in a hub the objective is the question itself: she names the next thing the gate needs instead, and who waits at the port
    const hub = this.bk.def.hub, need = this.hubNeed;
    const waits = hub && this.bk.port ? this.berthAt(hub.stop) : null;
    const goal = hub ? [need ? tr(need.step) : tr('Jump Gate open · fly through'), ...(waits ? [this.waitsLine(waits)] : [])].join('. ') : this.storyGoal().main;
    const text = askLine({ goal, question: hub?.question, open: v.open, latest: v.latest, clock: hub && this.bk.heat >= ASK_CLOCK_HEAT ? this.nextClock : null });
    this.events.push({ type: 'ping', id: `ask_${this.runTime.toFixed(2)}`, from: tr(ADA), caller: 'core', text, moment: 'calm', system: this.bk.def.name });
    return true;
  }

  /** Answer the card on the table with choice `id` (or its index). False if it cannot be taken. `timedOut`: the slowed card ran out of time. */
  answer(id: string | number, timedOut = false): boolean {
    useIds(this.ids);
    const o = this.phase === 'comms' ? this.comms : this.call;
    if (!o) return false;
    const key = typeof id === 'number' ? o.choices[id]?.id : id;
    if (!key) return false;
    const x = this.commsCtx();
    let res = resolve(o, key, x, this.rng);
    // a timed-out default the ship cannot afford falls to the first choice it can
    if (!res && timedOut) { const ok = o.choices.find((c) => c.ok); if (ok) res = resolve(o, ok.id, x, this.rng); }
    if (!res) return false;
    const was = { cyrite: this.cyrite, supplies: this.supplies, fuel: this.fuel };
    this.cyrite -= res.cost.cyrite; this.supplies -= res.cost.supplies; this.fuel = Math.max(0, this.fuel - res.cost.fuel);
    this.tally(was);
    if (o === this.call) this.call = null;
    else { this.comms = null; this.phase = 'play'; }
    this.lastAnswered = this.runTime;
    // (a job turned down, or over with her answer: the world is paused while its card is up, so the next one's wait is counted from here)
    if (this.stage && this.stage.def.card === o.def.id) this.jobAt = this.runTime;
    this.desk.closed(this.runTime);
    this.floor.closed(this.runTime);
    this.applyOutcome(res.outcome, o.fee, o.brought);
    if (o.def.id === 'market_stall' && key !== 'on') this.market?.sold();
    this.rest();
    this.run.cards.push({ id: o.def.id, choice: res.choice.id, won: res.won, t: Math.round(this.runTime) });
    this.events.push({ type: 'commsAnswer', id: o.def.id, choice: res.choice.id, text: res.outcome.text, won: res.won });
    const tell = (st: Stage | null) => st?.answered(this, o.def.id, res!.choice.id, res!.choice.tone, res!.won, res!.outcome);
    if (!this.storyJob(o.def.id, res.choice.id, tell)) tell(this.stage);
    // the same talk goes on: the next question opens on the panel she has just answered, with her words and the reply over it
    const on = res.outcome.follow, next = on?.turn ? CARD_BY_ID[on.card] : undefined;
    if (next) this.openComms({ ...(on!.said ? said(next, on!.said) : next), talk: [...(o.def.talk ?? []), res.choice.label] });
    return true;
  }

  /** What the stock has moved by since `was`, added to what is to be banked. */
  private tally(was: Paid): void { for (const k of ['cyrite', 'supplies', 'fuel'] as const) this.paid[k] += this[k] - was[k]; }

  /** Do what an outcome says, at the card's fee. `brought`: the hulls the card brought in, for a dismissal. Returns the ids of any hulls it brings. */
  applyOutcome(out: Outcome, fee: number, brought: number[]): number[] {
    const b = this.bk, was = { cyrite: this.cyrite, supplies: this.supplies, fuel: this.fuel };
    // Cyrite found or paid: in the Story the refinery takes it into the tank first, the rest is the purse; a loss comes out of the purse
    const dCy = amount(out.cyrite, this.cyrite, fee) + amount(out.chits, this.cyrite, fee, true);
    if (b && dCy > 0) { const r = refine(this.fuel, this.cyrite, this.tankCap, dCy); this.fuel = r.fuel; this.cyrite = Math.min(holdMax(this.flags), r.purse); }
    else this.cyrite = Math.min(holdMax(this.flags), Math.max(0, this.cyrite + dCy));
    this.supplies = Math.min(this.supplyMax, Math.max(0, this.supplies + amount(out.supplies, this.supplies, fee)));
    if (out.krail) {
      const k = b ? cy(out.krail) : out.krail;
      if (b && k > 0) { const r = refine(this.fuel, this.cyrite, this.tankCap, k); this.fuel = r.fuel; this.cyrite = Math.min(holdMax(this.flags), r.purse); }
      else this.cyrite = Math.max(0, this.cyrite + k);
    }
    if (out.fuel && b) {
      // fluid handed over: into the tank, and what it cannot hold is worth the same in Cyrite
      if (out.fuel > 0) { const r = refine(this.fuel, this.cyrite, this.tankCap, out.fuel); this.fuel = r.fuel; this.cyrite = Math.min(holdMax(this.flags), r.purse); }
      else this.fuel = Math.max(0, this.fuel + out.fuel);
    }
    this.tally(was);
    if (out.hunt) this.huntDelay += out.hunt;
    if (out.stall) this.stall += out.stall;
    if (b && out.calm) b.nextSwarm = Math.max(b.nextSwarm, this.runTime + out.calm);
    if (out.plates && out.plates > 0) this.repair(out.plates);
    if (out.stock) for (const k of ['shield', 'yield'] as const) { const n = out.stock[k]; if (n) this.powers[k] = Math.min(POWER_STOCK_MAX[k]!, this.powers[k] + n); }
    if (out.score) this.addScore(out.score, 'events');
    if (b && out.heat) b.heat = Math.min(1, Math.max(0, b.heat + out.heat));
    if (out.hostile) for (const al of this.aliens) if (al.ward && !this.residents.owns(al)) provoke(al, this.events);
    if (out.redo) { this.redo = true; this.events.push({ type: 'redo' }); }
    if (out.fit && !this.levels[out.fit]) { this.setLevels({ ...this.levels, [out.fit]: 1 }); this.events.push({ type: 'fitted', id: out.fit }); }
    for (const f of [out.flag ?? []].flat()) this.flags.add(f);
    for (const f of [out.unflag ?? []].flat()) this.flags.delete(f);
    for (const [k, v] of Object.entries(out.standing ?? {}) as Array<[Standing, number]>) this.standing[k] = (this.standing[k] ?? 0) + v;
    for (const [k, v] of Object.entries(out.notice ?? {}) as Array<[Faction, number]>) this.noticeDelta[k] = (this.noticeDelta[k] ?? 0) + v;
    if (out.follow && !out.follow.turn) this.follows.push({ card: out.follow.card, at: this.runTime + out.follow.after, quick: out.follow.quick, said: out.follow.said });
    if (out.signal) this.events.push({ type: 'storyNotice', tone: out.signal.tone, headline: out.signal.headline, reason: out.signal.reason });
    for (const rd of [out.radio ?? []].flat()) {
      const lines = [rd.text].flat();
      this.radioLines(`radio_${lines[0]!.slice(1, 12)}`, tr(rd.from), rd.caller ?? 'unknown', lines.map((l) => tr(l)), rd.delay ?? 0, rd.gap ?? RADIO_GAP);
    }
    if (out.job && !this.jobs.some((j) => j.id === out.job!.id)) this.jobs.push(out.job);
    if (out.drop) this.jobs = this.jobs.filter((j) => j.id !== out.drop);
    if (out.seam) { this.seamT = out.seam; this.field.richBoost = 0.35; this.field.density = 1.2; }
    if (out.dismiss) for (const al of this.aliens) if (brought.includes(al.id)) leave(al);
    const ids = this.bring(out.spawn ?? []);
    if (b && out.calloway === 'yield') {
      // beaten at the Threshold, she stands down: the Patience turns for home and her wing goes with her
      const her = this.command.boss;
      if (this.gathering) this.flags.add(CALLOWAY_DONE);
      this.command.standDown(this.events);
      this.callowayShip = false;
      if (her) for (const al of this.aliens) if (al.escort) { al.fleeing = true; al.mode = 'leave'; al.vx = (al.x - her.x) * 2; al.vz = (al.z - her.z) * 2; }
    } else if (b && out.calloway) {
      // her ship comes in; running means the whole system with her, and her field on the drive
      // (from where it has been parked all along: stepPatience hands it over)
      this.callowayShip = true;
      this.command.summon(this.runTime, 'custody', this.sortie.nemesis.hp, false, 'Calloway · the Patience', this.sortie.nemesis.wing, this.patience);
      if (out.calloway === 'run') { this.callowayRun = true; b.spoolNeed = Math.max(b.spoolNeed, SPOOL * SPOOL_RUN); b.heat = 1; b.nextPursuit = this.runTime; this.run.capitalsEvaded++; }
    } else if (b && this.patience && this.gathering && out.blockade === 'pass') { standAside(this.patience, b.lane, this.ship, relayOf(b)); this.flags.add(CALLOWAY_DONE); }
    const cap = this.sortie.notice.captain, cdef = cap && CAPTAIN_BY_ID[cap.id];
    if (b && cap && cdef && out.captain) {
      // their ship comes in under their name; or you slipped them, paid them, or they thought better of it
      if (out.captain === 'fight') {
        const f = form(cdef, cap.memory);
        this.captainFighting = true;
        this.command.summon(this.runTime, cap.faction, f.hp, false, cap.ship, f.wing);
      } else {
        this.captainEnd = out.captain === 'run' ? 'evaded' : out.captain === 'pay' ? 'bargained' : 'left';
        if (out.captain === 'run') this.run.capitalsEvaded++;
      }
    }
    if (b && out.blockade) {
      if (out.blockade === 'fight') { b.blockade = 'called'; this.holdGate(); }
      else if (out.blockade === 'pass') b.blockade = 'done';
      else {
        // running it: she and her wing come after you while her interdiction field drags on the drive,
        // and the whole system is on alert. Survive the spool and you are gone; nothing obliges you to kill her.
        b.blockade = 'done';
        b.spoolNeed = Math.max(b.spoolNeed, SPOOL * SPOOL_RUN);
        b.heat = 1;
        b.nextPursuit = this.runTime;
        this.run.capitalsEvaded++;
        this.holdGate();
      }
    }
    return ids;
  }

  /** Hulls an outcome brings in: ahead of her on her way, from home, or all round. Returns their ids. */
  private bring(spawn: NonNullable<Outcome['spawn']>): number[] {
    const b = this.bk;
    const ids: number[] = [];
    const s = this.ship;
    for (const sp of spawn) {
      for (let i = 0; i < sp.n; i++) {
        let at: { x: number; y: number; z: number } | undefined;
        if (sp.from === 'around') {
          const a = this.rng.range(0, Math.PI * 2), d = this.rng.range(26, 34);
          at = { x: s.x + dcos(a) * d, y: this.rng.range(2, 9), z: s.z + dsin(a) * d };
        } else if (b) {
          // ahead: between her and where she is going (the course, else the lane), spread across the line; behind: from home
          const goal = sp.from === 'behind' ? null : guideTarget(this) ?? b.lane;
          const mid = goal ? between(s, goal, this.rng, this.rng.range(110, 170)) : null;
          if (mid) at = { x: mid.x, y: this.rng.range(-2, 10), z: mid.z };
          else {
            const toward = datan2(-(b.lane.z - s.z), b.lane.x - s.x) + (sp.from === 'behind' ? Math.PI : 0) + this.rng.range(-0.5, 0.5);
            const d = this.rng.range(80, 100);
            at = { x: s.x + dcos(toward) * d, y: this.rng.range(-2, 10), z: s.z - dsin(toward) * d };
          }
        }
        ids.push(this.spawnHostile(sp.variant, at, null, true).id);
      }
    }
    return ids;
  }

  /** A gate's checkpoint has turned bad: the ship its card names comes in under her own name (content/legs.ts GATE_SHIPS). */
  private holdGate(): void {
    this.command.summon(this.runTime, 'custody', BLOCKADE_HP, false, GATE_SHIPS[this.bk?.def.checkpoint ?? ''] ?? null);
  }

  /** What an outcome pays in Cyrite and supplies, as the player is told it (the purse and the tank are one figure to them). */
  worth(out: Outcome): { cyrite: number; supplies: number } {
    const cyrite = amount(out.cyrite, this.cyrite, 1) + amount(out.chits, this.cyrite, 1, true) + (out.krail ? cy(out.krail) : 0);
    return { cyrite: Math.max(0, Math.round(cyrite)), supplies: Math.max(0, amount(out.supplies, this.supplies, 1)) };
  }

  /** Jobs paid where the ship is now: the port on docking, the lane on the jump. */
  private settleJobs(at: 'port' | 'lane'): void {
    for (const j of [...this.jobs]) {
      if (j.at !== at) continue;
      const g = j.give ?? {};
      if ((g.supplies ?? 0) > this.supplies) { this.events.push({ type: 'jobShort', id: j.id, text: j.text }); continue; }
      this.supplies -= g.supplies ?? 0;
      this.jobs.splice(this.jobs.indexOf(j), 1);
      this.run.jobsDone++;
      const cyrite = amount(j.pay.cyrite, this.cyrite, 0) + amount(j.pay.chits, this.cyrite, 0, true) + (j.pay.krail ? cy(j.pay.krail) : 0);
      const supplies = amount(j.pay.supplies, this.supplies, 0);
      this.applyOutcome(j.pay, 0, []);
      this.events.push({ type: 'jobDone', id: j.id, text: j.pay.text, job: j.text, at, cyrite: Math.max(0, cyrite), supplies: Math.max(0, supplies) });
    }
  }

  /** Fit a build outright (tests, the scripted pilot, debugging). */
  setLevels(levels: Levels): void {
    this.levels = { ...levels };
    this.refreshStats();
  }

  private buildStats(): Stats {
    this.fx = effects(this.levels);
    const s = computeStats(this.levels);
    // the arcade feels its budgets: heavy is slow, hot is slow to reload (the Story mode's turn comes with its bay)
    feelBudgets(s, this.levels);
    // the Story's stores: out of them the crew tires and the drive goes unserviced
    this.thin = !!this.bk && this.supplies <= 0;
    if (this.thin) {
      s.drive *= EMPTY_STORES;
      s.topSpeed *= EMPTY_STORES;
      s.turn *= EMPTY_STORES;
      s.bankRefill *= EMPTY_STORES;
      s.torpReload /= EMPTY_STORES;
      s.mineInterval /= EMPTY_STORES;
      s.arcInterval /= EMPTY_STORES;
    }
    this.weightFuel = this.bk ? weightFuel(this.levels) : 0;
    // the survival mode's hull: plates, how fast a shield comes back, grace after a hit, how far the tractor reaches
    const K = this.survival;
    s.maxPlates = Math.max(1, s.maxPlates + K.ship.plates);
    s.shieldRecharge *= K.ship.recharge;
    s.grace *= K.ship.grace;
    s.tractor *= K.salvage.reach;
    return s;
  }

  private refreshStats(): void {
    const old = this.stats;
    this.stats = this.buildStats();
    this.hull = flightHull(this.stats);
    // a new plate or shield comes fitted whole; a new torpedo bay comes loaded
    if (this.stats.maxPlates > old.maxPlates) this.plates += this.stats.maxPlates - old.maxPlates;
    this.plates = Math.min(this.plates, this.stats.maxPlates);
    if (this.stats.shieldMax > old.shieldMax) this.shields += this.stats.shieldMax - old.shieldMax;
    this.shields = Math.min(this.shields, this.stats.shieldMax);
    if (this.stats.torpedoes && !old.torpedoes) this.arms.rack = this.stats.torpRack;
    if (this.stats.torpRack > old.torpRack && old.torpedoes) this.arms.rack += this.stats.torpRack - old.torpRack;
    if (this.stats.bankMax > old.bankMax) this.arms.bank += this.stats.bankMax - old.bankMax;
  }

  // ── the sector: spawning, hulls, events ───────────────────────────────

  /**
   * The arcade's encounters (sim/pacing.ts): a quiet spell, then a group
   * arriving a hull (or a pair, or a squad) at a time, from clear of the
   * nose; once the group is beaten or shaken off, quiet again. A capital
   * ship's fight holds everything, and is followed by a quiet spell.
   */
  private spawn(t: number, p: Pressure): void {
    if ((this.theatreT -= 1 / 60) <= 0) this.rotateTheatre(t);
    const pc = this.pace, lull = p.lull * this.stats.lull;
    const cs = this.command.state;
    if (cs === 'fight' || cs === 'inbound' || cs === 'hailing') {
      pc.state = 'quiet';
      pc.left = 0;
      pc.until = Math.max(pc.until, t + lull);
      return;
    }
    if (pc.state === 'quiet') {
      if (t < pc.until) return;
      pc.state = 'wave';
      pc.left = waveSize(p, this.refit);
      if (pc.n === 0) pc.left = Math.max(pc.left, ARCADE_OPENING.size);
      pc.next = t;
      pc.last = t;
      pc.ids.clear();
      pc.n++;
      this.run.waves++;
      this.events.push({ type: 'contacts', n: pc.left });
    }
    const regular = this.aliens.filter((a) => !a.escort && !a.extra).length;
    if (pc.left > 0 && t >= pc.next && regular < p.enemyCap) this.arrive(t, p, regular);
    // gone means destroyed, leaving, or left behind past the cull ring
    const live = this.aliens.filter((a) => pc.ids.has(a.id) && !a.fleeing);
    if (pc.left <= 0 && !live.length) {
      pc.state = 'quiet';
      pc.until = t + lull;
      this.events.push({ type: 'quiet' });
    } else if (t - pc.last > PACING.maxLength) {
      // dragged on: the survivors break off, and the next group waits its turn
      for (const a of live) leave(a);
      pc.left = 0;
    }
  }

  /** The wave's next arrival: a squad, a pair of interceptors, or one hull, each with its way of closing in. */
  private arrive(t: number, p: Pressure, regular: number): void {
    const pc = this.pace;
    pc.next = t + p.enemyInterval * this.rng.range(0.8, 1.2);
    const squads = SQUADS.filter((q) => q.at <= t && q.members.length <= pc.left && regular + q.members.length <= p.enemyCap);
    if (squads.length && this.rng.next() < p.squadChance) {
      const q = squads[this.rng.int(squads.length)]!;
      // the squad closes as its leader would
      const ap = pickApproach(ALIEN_TYPES[VARIANTS[q.members[0]!]!.kind].role, t + this.approachAhead, this.rng);
      for (const al of this.spawnSquad(q, p, ap)) pc.ids.add(al.id);
      pc.left -= q.members.length;
      pc.last = t;
      return;
    }
    const v = pickVariant(t, this.aliens, this.rng, this.theatre, p.theatre);
    if (!v) { pc.next = t + 1; return; }
    const T = ALIEN_TYPES[v.kind];
    const first = pc.n === 1;
    const lead = this.sendHostile(v.id, first ? 'direct' : pickApproach(T.role, t + this.approachAhead, this.rng), first ? null : this.rollElite(v.kind, v.faction, p), first);
    pc.ids.add(lead.id);
    pc.left--;
    pc.last = t;
    // interceptors past the opening often come in pairs: a wingman in echelon
    if (T.role === 'interceptor' && t > 90 && pc.left > 0 && regular + 1 < p.enemyCap && this.rng.next() < 0.6) {
      const wing = this.spawnHostile(v.id, { x: lead.x + dsin(lead.face) * 5, y: lead.y + 1.5, z: lead.z + dcos(lead.face) * 5 });
      Object.assign(wing, { approach: lead.approach, mode: lead.mode, ax: lead.ax, az: lead.az, slide: lead.slide, modeT: lead.modeT + 0.6, lead: lead.id, slot: 1 });
      pc.ids.add(wing.id);
      pc.left--;
    }
  }

  /** A hostile from far out, clear of the nose, closing its own way (sim/pacing.ts). */
  private sendHostile(variant: string, approach: Approach, elite: EliteId | null = null, opening = false): Alien {
    const v = VARIANTS[variant] ?? VARIANTS.scout!, s = this.ship;
    const d = opening ? this.rng.range(ARCADE_OPENING.near, ARCADE_OPENING.far) : this.rng.range(SPAWN_NEAR, SPAWN_FAR);
    // often between her and where she is going, not only off her nose
    const goal = approach === 'patrol' ? null : guideTarget(this);
    const mid = goal && this.rng.next() < 0.65 ? between(s, goal, this.rng, d) : null;
    const at = mid ?? arrival(s, approach, this.rng, d);
    const al = this.spawnHostile(v.id, { x: at.x, y: 0, z: at.z }, elite);
    al.approach = approach;
    // it flanks on the side it came in, and patrols cross from that side to the other
    al.slide = at.off > 0 ? -1 : 1;
    if (approach === 'patrol') {
      const w = patrolStart(s, at.off);
      al.mode = 'patrol';
      al.ax = w.x; al.az = w.z;
      al.modeT = PACING.patrolTime;
    }
    return al;
  }

  private rollElite(kind: Alien['kind'], faction: Faction, p: Pressure): EliteId | null {
    return this.rng.next() < p.eliteChance ? pickElite(kind, faction, this.rng) : null;
  }

  private rotateTheatre(t: number): void {
    const open = [...new Set(Object.values(VARIANTS).filter((v) => v.at <= t && v.weight > 0).map((v) => v.faction))];
    const pool = open.filter((f) => f !== this.theatre);
    if (pool.length) this.theatre = pool[this.rng.int(pool.length)]!;
    this.theatreT = 70;
  }

  private spawnSquad(q: (typeof SQUADS)[number], p: Pressure, approach: Approach): Alien[] {
    const first = this.sendHostile(q.members[0]!, approach, this.rollElite(VARIANTS[q.members[0]!]!.kind, VARIANTS[q.members[0]!]!.faction, p));
    const out = [first];
    for (let i = 1; i < q.members.length; i++) {
      const a = (i / q.members.length) * Math.PI * 2;
      const m = this.spawnHostile(q.members[i]!, { x: first.x + dcos(a) * 8, y: first.y + this.rng.range(-2, 3), z: first.z + dsin(a) * 8 });
      // the squad closes as one: the leader's way, its waypoint, its side
      Object.assign(m, { approach: first.approach, mode: first.mode, ax: first.ax, az: first.az, slide: first.slide, modeT: first.modeT + i * 0.4, lead: first.id, slot: i });
      out.push(m);
    }
    this.events.push({ type: 'squad', label: q.label });
    return out;
  }

  /** A hostile of a variant, from the spawn ring or at a given point, as regular traffic. */
  spawnHostile(variant: string, at?: { x: number; y: number; z: number }, elite: EliteId | null = null, extra = false): Alien {
    const v = VARIANTS[variant] ?? VARIANTS.scout!;
    const al = spawnAlien(v.kind, this.ship, this.runTime, this.rng, at, { variant: v.id, elite, hp: pressure(this.clock, this.flightMods).enemyHp });
    al.escort = false;
    al.extra = extra;
    if (al.canCloak && at) al.cloak = 1;
    this.aliens.push(al);
    return al;
  }

  /**
   * The two features that hurt, each with a drawn circle first (strikes, the same warning as a
   * storm event's lightning): a storm cell throws lightning near the ship, and a well's core
   * crushes what sits in it. Neither touches the alert: they are weather, not a hunter.
   */
  private spaceThreats(dt: number, s: ShipState, a: Influence): void {
    if (!this.alive) return;
    let storm = 0, core: { x: number; z: number; r: number } | null = null;
    for (const f of a.from) {
      if (f.def === 'storm') storm = Math.max(storm, weightAt(f, s.x, s.z) * f.level);
      else if (f.def === 'well') {
        const r = Math.max(24, f.r * 0.09);
        if (dhypot(s.x - f.x, s.z - f.z) < r * 1.8) core = { x: f.x, z: f.z, r };
      }
    }
    if (storm > 0.3) {
      this.stormT -= dt;
      if (this.stormT <= 0) {
        this.stormT = this.rng.range(1.6, 2.8) / (storm * this.mods.hazard);
        const lead = this.rng.range(0.3, 1.1);
        this.strikes.push({ id: newId(), kind: 'lightning', x: s.x + s.vx * lead + this.rng.range(-8, 8), z: s.z + s.vz * lead + this.rng.range(-8, 8), r: 3.6, t: 1.1, total: 1.1, faction: null });
      }
    } else this.stormT = Math.max(this.stormT, 1.5);
    if (core) {
      this.coreT -= dt;
      if (this.coreT <= 0) {
        this.coreT = 2.2;
        this.strikes.push({ id: newId(), kind: 'blast', x: core.x + this.rng.range(-4, 4), z: core.z + this.rng.range(-4, 4), r: core.r * 0.5, t: 1.2, total: 1.2, faction: null });
      }
    } else this.coreT = Math.max(this.coreT, 1);
  }

  /** Story's space: laid by hand along the course, not composed (sim/sites.ts). */
  private layStory(): void {
    this.siteHere = null;
    this.siteAt = null;
    if (!this.spaceOn || this.mode !== 'breakout' || !this.bk) return;
    this.space = new Space(this.seed + this.sortie.lane, { hazard: this.mods.hazard, compose: false });
    // a situation's stage and its sky's site are one spot (sim/sites.ts); a place has its own
    const anchor = this.stage ? { x: this.stage.x, z: this.stage.z } : undefined;
    if (this.sortie.expanse) { layExpanse(this.space, this.sortie, this.ship, this.bk.lane, this.bk.hubs ?? [], this.sortie.expanse.seed); return; }
    const hub = this.bk.def.hub, keep = [...(this.bk.audit ? [this.bk.audit] : []), ...(hub ? jobGround(hub.stop, this.bk.lane) : [])];
    this.siteAt = laySortie(this.space, this.sortie, this.ship, this.bk.lane, this.bk.port, anchor, keep);
  }

  /** The shared world: deal it, ask what it does here, and apply it (docs/ENVIRONMENT.md). */
  private stepSpace(dt: number, s: ShipState): void {
    const space = this.space!;
    space.step(dt, this.runTime, s);
    const a = space.sample(s.x, s.z, this.air);
    // a calm system has no anomalies: the sky's features keep their rock and their look, and nothing else
    if (this.sortie.calm) {
      Object.assign(a, { sight: CALM.sight, lock: CALM.lock, jam: CALM.jam, drag: CALM.drag, ax: 0, az: 0, conceal: CALM.conceal, steady: CALM.steady, shield: CALM.shield });
      a.from = a.from.filter((f) => f.def !== 'storm' && f.def !== 'well');
    }
    easeSky(this.levels, a);
    this.field.zone = a.rock;
    this.navNoise = Math.max(Math.max(0, a.jam - a.steady), this.navNoise > 0 ? this.navNoise - dt * 0.5 : 0);
    // heavy going slows the ship; a pull leans it
    if (a.drag > 1) { const k = dexp(-(a.drag - 1) * 1.5 * dt); s.vx *= k; s.vz *= k; }
    s.vx += a.ax * dt; s.vz += a.az * dt;
    if (space.features.some((f) => f.def === 'well')) {
      for (const al of this.aliens) {
        const h = space.sample(al.x, al.z, this.there);
        al.vx += h.ax * dt; al.vz += h.az * dt;
      }
    }
    const was = this.conditions.length > 0;
    this.conditions = reports(a);
    if (!was && this.conditions.length) this.events.push({ type: 'anomalyIn', kinds: this.conditions.map((c) => c.kind) });
    this.spaceThreats(dt, s, a);
    // inside a named place: say so once, and let the story read the flag
    const f = space.features.find((q) => q.named && dhypot(s.x - q.x, s.z - q.z) < q.r);
    this.siteHere = f?.named ?? null;
    if (f?.named) this.flags.add(`site:${f.named}`);
    // the Archive keeps each kind of phenomenon she has flown into
    for (const q of space.features) if (dhypot(s.x - q.x, s.z - q.z) < q.r) this.flags.add(metFlag(q.def));
  }

  private stepAliens(dt: number, t: number, p: Pressure): void {
    const s = this.ship;
    const arena: Arena = { bulwarks: this.field.bulwarks, rocks: this.field.rocks, aliens: this.aliens, bolts: this.bolts, notice: this.stats.notice };
    const well = this.encounter?.id === 'anomaly' && live(this.encounter) && !this.encounter.anchored ? this.encounter : null;
    const meet = this.storyPlace, held = meet && 'hold' in meet.def.act ? [{ x: meet.x, z: meet.z, r: meet.def.r }] : [];
    const safe = !!this.safe, keep = this.bk ? [...(this.bk.hubs ?? (this.bk.port ? [this.bk.port] : [])), ...(this.bk.audit ? [this.bk.audit] : []), ...held] : [];
    // the pack calls its plays before anyone moves (sim/tactics.ts)
    if (this.alive && !safe) this.pack.step(dt, this.aliens, s, this.rng);
    // what stands in the system (the hulls themselves are kept apart below, after they move)
    const built = this.bk ? solidsOf(this, false) : [];
    const st = this.stats;
    let decoyShip: ShipState | null = null;
    for (let i = this.aliens.length - 1; i >= 0; i--) {
      const al = this.aliens[i];
      // a hull moving can clear another from the list (a ram, a break); skip the hole
      if (!al) continue;
      moveAlien(al, s, dt, arena, this.webs, this.rng, this.events);
      // the gate and the depot are not entered by a hostile hull: it holds at the ring and circles there
      if (!al.ward && al.kind !== 'freighter') for (const k of keep) this.holdOut(al, k.x, k.z);
      if (al.snare > 0) {
        // snared (Thren tech): the hull wades as if through a web
        al.snare = Math.max(0, al.snare - dt);
        const k = dexp(-4 * dt);
        al.vx *= k; al.vy *= k; al.vz *= k;
      }
      // the roll cloak: hulls lose the ship and hold their fire
      if (this.alive && this.cloakT <= 0 && !safe) {
        // the decoy drone: a hull near it takes it for the ship
        const dc = this.decoy, aimAt = dc && dhypot(al.x - dc.x, al.z - dc.z) < DECOY.reach ? (decoyShip ??= { ...s, x: dc.x, z: dc.z, vx: 0, vz: 0 }) : s;
        const fired = this.shots.length;
        alienFire(al, aimAt, t, this.shots, this.field.bulwarks, this.rng, this.events, p);
        if (st.jam > 0 && this.shots.length > fired && dhypot(al.x - s.x, al.z - s.z) < st.jam) { this.jamShots(fired); this.firstUse('rg_scrambler'); }
      }
      stepBeam(al, s, dt);
      this.hullVsRock(al);
      if (!this.aliens.includes(al)) continue;
      this.hullVsSolids(al, built);
      if (well) {
        const [ax, az] = wellPull(well, al.x, al.z, 10);
        al.vx += ax * dt; al.vz += az * dt;
        if (dhypot(al.x - well.x, al.z - well.z) < well.r + al.r) this.hurtAlien(al, 20 * dt, 'hazard', al.x, al.y, al.z, true);
      }
      if (al.burn > 0 && this.aliens.includes(al)) {
        al.burn = Math.max(0, al.burn - dt);
        this.hurtAlien(al, al.burnDps * dt, 'plasma', al.x, al.y, al.z, true);
      }
      if (!this.aliens.includes(al)) continue;
      // gone: off the far side of the sky, or away after leaving
      const d = dhypot(al.x - s.x, al.z - s.z);
      if (!al.ward && !al.job && (d > CULL || (al.fleeing && al.age > 3 && d > 160))) {
        this.aliens.splice(this.aliens.indexOf(al), 1);
        // a scout that ran from a losing fight is out of sight: its friends come, once, from its side
        if (al.help && this.alive && !safe && !this.sortie.quiet && this.aliens.filter((a) => !a.escort && !a.extra).length < p.enemyCap + 1) {
          const help = this.sendHostile(this.runTime >= VARIANTS.raptor!.at && this.rng.next() < 0.4 ? 'raptor' : 'scout', 'flank');
          help.slide = al.slide;
        }
      }
    }
    this.hullsApart();
  }

  /**
   * Hulls are solid to each other and to what is built (owner's reports, 19 December 2026: "ships able to pass through one
   * another"): two that overlap on the flight plane are eased apart, half each, and a hull is held out of a station, a mast or
   * a set piece as the ship is. Positions only: nobody is hurt, and a hull's way is kept but for what ran into the other.
   * A flyover high above the plane, a cloaked hull and a capital ship (its own rules) are left out.
   */
  private hullsApart(): void {
    const list = this.aliens.filter((a) => a.mode !== 'cross' && Math.abs(a.y) < 2 && !cloaked(a));
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!, min = (a.r + b.r) * 0.85, dx = a.x - b.x, dz = a.z - b.z;
        if (Math.abs(dx) >= min || Math.abs(dz) >= min) continue;
        const d = dhypot(dx, dz);
        if (d >= min) continue;
        const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0, push = (min - d) / 2;
        a.x += nx * push; a.z += nz * push; b.x -= nx * push; b.z -= nz * push;
        // the closing speed along the contact is lost, shared
        const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (vn < 0) { a.vx -= 0.5 * vn * nx; a.vz -= 0.5 * vn * nz; b.vx += 0.5 * vn * nx; b.vz += 0.5 * vn * nz; }
      }
    }
  }

  /** A hull is held out of what is built (sim/solids.ts), as the ship is. */
  private hullVsSolids(al: Alien, built: readonly Solid[]): void {
    if (al.mode === 'cross' || Math.abs(al.y) >= 2) return;
    for (const k of built) {
      const min = k.r + al.r * 0.85, dx = al.x - k.x, dz = al.z - k.z;
      if (Math.abs(dx) >= min || Math.abs(dz) >= min) continue;
      const d = dhypot(dx, dz) || 0.01;
      if (d >= min) continue;
      const nx = dx / d, nz = dz / d;
      al.x = k.x + nx * min; al.z = k.z + nz * min;
      const vn = al.vx * nx + al.vz * nz;
      if (vn < 0) { al.vx -= vn * nx; al.vz -= vn * nz; }
    }
  }

  /** Keep a hostile hull outside a safe ring: at the edge it turns along it, the way round it was already going. */
  private holdOut(al: Alien, x: number, z: number): void {
    const dx = al.x - x, dz = al.z - z, d = dhypot(dx, dz) || 0.01, edge = SAFE_R + SAFE_HOLD;
    if (d >= edge) return;
    const nx = dx / d, nz = dz / d, dir = al.id % 2 ? 1 : -1, sp = Math.max(6, dhypot(al.vx, al.vz) * 0.8);
    al.x = x + nx * edge; al.z = z + nz * edge;
    al.vx = -nz * dir * sp; al.vz = nx * dir * sp;
  }

  /**
   * Rock is solid to a hull as it is to the ship, but a hull is bigger: it
   * is held out of every rock, and what it hits at speed breaks on it (a
   * hull) and cracks it (the rock). Fliers who chase through a field lose
   * hulls to it; the Wayward, smaller, slips between.
   */
  private hullVsRock(al: Alien): void {
    if (al.mode === 'cross') return;
    for (const r of this.field.rocks) {
      const dx = al.x - r.x, dz = al.z - r.z;
      const min = r.r * 0.9 + al.r;
      if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
      const d = dhypot(dx, dz) || 0.01;
      if (d >= min) continue;
      const nx = dx / d, nz = dz / d;
      al.x = r.x + nx * min; al.z = r.z + nz * min;
      // closing speed along the contact normal: what is lost in the bounce
      const vn = (al.vx - r.vx) * nx + (al.vz - r.vz) * nz;
      if (vn >= 0) continue;
      al.vx -= 1.3 * vn * nx; al.vz -= 1.3 * vn * nz;
      if (al.bumpT > 0 || al.fleeing) continue;
      al.bumpT = 0.7;
      const T = ALIEN_TYPES[al.kind], hit = Math.min(1, -vn / T.dash);
      const calm = al.calm;
      this.hurtAlien(al, al.maxHp * ROCK_BUMP[T.role === 'cruiser' ? 'cruiser' : 'light'] * hit, 'hazard', al.x, al.y, al.z, true);
      if (this.aliens.includes(al)) al.calm = calm;
      this.damageRock(r, 0.4 + (-vn) * 0.08, 'hazard', r.x, 0, r.z, true);
    }
  }

  /**
   * She has taken a job, so the sector's one marker is the job's. A chance event that had it is over, and a place pinned to the sky waits. With a
   * nebula or a distress call running the HUD went on naming that and the job had no marker at all: 22 of the 98 jobs she took so were
   * lost, twice the usual (25 December 2026).
   */
  yieldMarker(): void {
    const e = this.encounter;
    if (!e || e.id === 'scene') return;
    if (e.dormant || e.place) this.parked = e;
    else { standDown(e, this); this.nextEvent = Math.max(this.nextEvent, this.time + eventGap(this.eventN) * this.survival.events.gap); }
    this.encounter = null;
  }
  /** The job's marker comes down; a place that waited behind it is back. */
  freeMarker(): void { this.encounter = this.parked; this.parked = null; }

  private stepEncounter(dt: number, t: number): void {
    const e = this.encounter;
    // a place pinned to the sky wakes when the ship comes near it; until then the sector's own events may still come (and park it)
    if (e?.dormant) {
      if (this.command.state === 'idle' && dhypot(this.ship.x - e.x, this.ship.z - e.z) < (e.act ?? 0)) { wakeEncounter(e, this); return; }
    } else if (e) {
      if (stepEncounter(e, this, dt)) {
        this.run.events++;
        if (e.success) this.run.eventsWon++;
        if (e.place) this.placeWon = e.success;
        this.encounter = this.parked;
        this.parked = null;
        this.nextEvent = t + eventGap(this.eventN) * this.survival.events.gap;
      }
      return;
    }
    // the first system past Cerro stays quiet from the breach to the jump (owner, 6 November 2026): no distress signal, no skirmish, no place
    if (this.bk?.def.first && (recovering(this.flags) || lockLifted(this.flags))) return;
    // the system's own place comes first, a little after arrival, when the sky is clear; the sector's chance events wait for it
    const place = this.sortie.place;
    if (this.placeDue && place) {
      // pinned to the feature it sits in: marked from the start, asleep until the ship comes near (sim/sites.ts)
      const at = this.siteAt;
      if (at) {
        this.placeDue = false;
        const far = FEATURES[at.feature].layer === 'far';
        this.encounter = startEncounter(place.plays, this, place, { x: at.x, z: at.z, r: far ? 320 : at.r, act: far ? 480 : at.r * 0.8 });
        this.lastEvent = place.plays;
        return;
      }
      if (this.runTime < PLACE_AT || this.command.state !== 'idle') return;
      this.placeDue = false;
      this.encounter = startEncounter(place.plays, this, place);
      this.lastEvent = place.plays;
      return;
    }
    // only in open sky: no capital ship about, and not just before one; a quiet system has no chance events
    // (and none inside a hub's place, where its own story and job play: a distress call beside the Hollows' swarm gate drew the Thren
    // in on every visit, 19 December 2026)
    if (this.area || this.sortie.quiet || this.sortie.safe || t < this.nextEvent || this.command.state !== 'idle' || this.command.next - t < 20) return;
    const weights = this.sortie.calm ? calmWeights(this.survival.events.weights) : this.survival.events.weights;
    const id = pickEncounter(t, this.lastEvent, this.unlocked, this.rng, weights);
    // (on the road nothing by chance calls her off the story: a roll that lands on a distress call, a convoy or somebody's fight passes, and the
    // sky stays quiet until the next one; owner, 1 January 2027)
    if (id && CALLS_AWAY.has(id) && this.flags.has(ON_ROAD)) { this.lastEvent = id; this.nextEvent = t + AWAY_QUIET; return; }
    if (!id) { this.nextEvent = t + 20; return; }
    if (e?.dormant) this.parked = e;
    this.encounter = startEncounter(id, this);
    this.lastEvent = id;
    this.eventN++;
  }

  // ── our systems ───────────────────────────────────────────────────────

  private reachableHulls(): Array<Reachable & { al: Alien | null }> {
    const out: Array<Reachable & { al: Alien | null }> = this.aliens.filter((a) => !cloaked(a) && !this.friendly(a)).map((a) => ({ id: a.id, x: a.x, y: a.y, z: a.z, r: a.r, al: a }));
    const b = this.command.targetable();
    if (b && !b.arriving) out.push({ id: b.id, x: b.x, y: b.y, z: b.z, r: b.r * 0.85, al: null });
    return out;
  }

  private reachableRocks(): Array<Reachable & { rock: Rock }> {
    return this.field.rocks.map((r) => ({ id: r.id, x: r.x, y: 0, z: r.z, r: r.r, rock: r }));
  }

  private stepSystems(dt: number, rapid: boolean): void {
    const st = this.stats, sys = this.sys;
    // mines
    if (sys.mines.length) {
      const hulls = this.reachableHulls(), rocks = this.reachableRocks();
      for (const m of sys.mines) {
        if (m.fuse > 0 && st.mineGravity) this.gravity(m, dt);
      }
      for (const m of stepMines(sys, st, hulls, rocks, dt)) this.mineBlast(m);
    }
    // plasma and clouds
    stepBurns(sys, dt);
    if (sys.burns.length) {
      for (const al of [...this.aliens]) {
        if (Math.abs(al.y) > 4.5 || !this.aliens.includes(al)) continue;
        const dps = burnAt(sys, al.x, al.z, al.r);
        if (dps <= 0) continue;
        this.hurtAlien(al, dps * this.dmgMult * dt, 'plasma', al.x, al.y, al.z, true);
        if (st.plasmaBurn > 0) { al.burn = 3; al.burnDps = st.plasmaBurn * this.dmgMult; }
      }
      for (const r of [...this.field.rocks]) {
        const dps = burnAt(sys, r.x, r.z, r.r);
        if (dps > 0) this.damageRock(r, dps * this.dmgMult * dt, 'plasma', r.x, 0, r.z, true);
      }
      for (const w of [...this.field.bulwarks]) {
        const dps = burnAt(sys, w.x, w.z, w.r * 0.9);
        if (dps > 0) this.damageBulwark(w, dps * this.dmgMult * dt, w.x, 0, w.z, true);
      }
      const b = this.command.targetable();
      if (b && !b.arriving && Math.abs(b.y) < 4) {
        const dps = burnAt(sys, b.x, b.z, b.r * 0.85);
        if (dps > 0) this.hurtBoss(dps * this.dmgMult * dt, 'plasma', b.x, b.y, b.z, true);
      }
    }
    // the hull arc
    if (st.arc && this.alive) {
      sys.arcT -= dt * (rapid ? 2 : 1);
      if (sys.arcT <= 0) {
        // the arc is a defence: it only fires while a hull that has committed to a fight is in reach, and only at such hulls
        const foes = this.reachableHulls().filter((h) => (h.al ? this.committed(h.al) : true));
        const hits = foes.length ? arcTargets(this.ship, st, foes, [], rapid) : [];
        if (hits.length) {
          const pts: number[] = [];
          for (const h of hits) {
            pts.push(h.from[0], h.from[1], h.from[2], h.target.x, h.target.y, h.target.z);
            this.hurtReachable(h.target, h.dmg * this.dmgMult, 'arc');
          }
          this.events.push({ type: 'arc', points: pts });
          sys.arcT = st.arcInterval;
        } else sys.arcT = 0.1;
      }
    }
  }

  /** Damage whatever a Reachable stands for: a hull, the boss or a rock. */
  private hurtReachable(t: Reachable & { al?: Alien | null; rock?: Rock }, dmg: number, src: Weapon): void {
    if (t.rock) { if (this.field.rocks.includes(t.rock)) this.damageRock(t.rock, dmg, src, t.x, t.y, t.z); }
    else if (t.al) { if (this.aliens.includes(t.al)) this.hurtAlien(t.al, dmg, src, t.x, t.y, t.z); }
    else this.hurtBoss(dmg, src, t.x, t.y, t.z);
  }

  /** A graviton mine about to go: drag hulls and rock in. */
  private gravity(m: Mine, dt: number): void {
    const r = this.stats.mineBlast * 2.5;
    const pull = (o: { x: number; z: number; vx: number; vz: number }) => {
      const dx = m.x - o.x, dz = m.z - o.z, d = dhypot(dx, dz) || 1;
      if (d < r) { o.vx += (dx / d) * GRAVITY_PULL * 3 * dt; o.vz += (dz / d) * GRAVITY_PULL * 3 * dt; }
    };
    for (const al of this.aliens) pull(al);
    for (const rk of this.field.rocks) pull(rk);
  }

  private mineBlast(m: Mine): void {
    const st = this.stats;
    this.blast(m.x, 0.3, m.z, st.mineBlast, st.mineDamage * m.boost * this.dmgMult, 'mine', 'mine');
    if (st.mineChain) {
      chainMines(this.sys, m.x, m.z, st.mineBlast * 1.6);
      this.sys.burns.push({ x: m.x, z: m.z, r: st.mineBlast * 0.6, life: CHAIN_CLOUD, max: CHAIN_CLOUD, dps: 4 * (st.mineDamage / 7), trail: false });
    }
  }

  private torpBlast(tp: Torpedo): void {
    const st = this.stats;
    this.blast(tp.x, tp.y, tp.z, tp.blast, tp.dmg, 'torpedo', tp.small ? 'bomblet' : 'torpedo', st.torpVsShips);
    if (tp.small) return;
    for (let i = 0; i < st.torpCluster; i++) {
      const a = (i / st.torpCluster) * Math.PI * 2 + this.rng.range(-0.3, 0.3);
      const b = launchTorpedo(this.torps, st, tp.x, tp.z, a, 14, null, tp.dmg * 0.35, true);
      b.y = tp.y; b.life = 0.45; b.max = 20; b.blast = tp.blast * 0.45; b.cone = 0;
    }
    if (st.torpWell) { this.wells.push({ x: tp.x, z: tp.z, life: WELL.life, r: tp.blast + WELL.reach }); this.events.push({ type: 'well', x: tp.x, z: tp.z, r: tp.blast + WELL.reach }); this.firstUse('tp_well'); }
    if (st.torpPlasma) this.sys.burns.push({ x: tp.x, z: tp.z, r: tp.blast * 0.6, life: 2.5, max: 2.5, dps: st.plasmaDps, trail: false });
    if (st.torpArc > 0) {
      const near = this.reachableHulls()
        .filter((h) => dhypot(h.x - tp.x, h.y - tp.y, h.z - tp.z) < 16)
        .sort((a, b) => dhypot(a.x - tp.x, a.z - tp.z) - dhypot(b.x - tp.x, b.z - tp.z))
        .slice(0, st.torpArc);
      if (near.length) {
        const pts: number[] = [];
        for (const h of near) { pts.push(tp.x, tp.y, tp.z, h.x, h.y, h.z); this.hurtReachable(h, st.arcDamage * 1.2 * this.dmgMult, 'arc'); }
        this.events.push({ type: 'arc', points: pts });
      }
    }
  }

  /** Coolant flush: a barrel roll vents the loops, half the bank back and a torpedo racked. */
  private flush(): void {
    const st = this.stats, a = this.arms, s = this.ship;
    a.bank = Math.min(st.bankMax, a.bank + st.bankMax * st.rollFlush);
    if (st.torpedoes && a.rack < st.torpRack) { a.rack++; a.reload = a.rack < st.torpRack ? st.torpReload : 0; a.spacing = 0; }
    this.events.push({ type: 'flush', x: s.x, z: s.z });
    this.firstUse('rx_flush');
  }

  /** Surge core: a kill stacks the surge and keeps it alive a little longer. */
  private surge(): void {
    const n = this.stats.surge;
    if (n <= 0) return;
    this.surgeN = Math.min(n, this.surgeN + 1);
    this.surgeT = SURGE.window;
    this.events.push({ type: 'surge', n: this.surgeN, max: n, x: this.ship.x, z: this.ship.z });
    if (this.surgeN >= 2) this.firstUse('rx_surge');
  }

  /** Deflectors: every rock near the ship drifts gently away from it, big or small; the bow wave cracks what drifts off ahead at speed. */
  private stepDeflect(dt: number): void {
    const st = this.stats, s = this.ship;
    if (st.deflect <= 0 || !this.alive) return;
    const frac = Math.min(1, dhypot(s.vx, s.vz) / topSpeed(this.hull));
    const hx = dcos(s.heading), hz = -dsin(s.heading);
    for (const r of [...this.field.rocks]) {
      const dx = r.x - s.x, dz = r.z - s.z, d = dhypot(dx, dz) || 1, lim = DEFLECT.reach + r.r;
      if (d >= lim) continue;
      const nx = dx / d, nz = dz / d, fall = 1 - d / lim;
      // a slow, steady drift outward: never faster than DEFLECT.drift away from the ship, so nothing is flung
      const out = r.vx * nx + r.vz * nz, room = DEFLECT.drift * st.deflect - out;
      if (room > 0) {
        const dv = Math.min(room, (DEFLECT.push * st.deflect * fall * dt) / (0.8 + 0.04 * r.r * r.r));
        r.vx += nx * dv; r.vz += nz * dv;
      }
      if (st.bowWave > 0 && (dx * hx + dz * hz) / d > 0.3 && frac > 0.45) this.damageRock(r, st.bowWave * frac * fall * dt, 'ram', r.x, 0, r.z, true);
    }
  }

  /** Singularity wells: hulls, rock and enemy fire in reach are dragged toward the middle until it closes. */
  private stepWells(dt: number): void {
    for (let i = this.wells.length - 1; i >= 0; i--) {
      const w = this.wells[i]!;
      if ((w.life -= dt) <= 0) { this.wells.splice(i, 1); continue; }
      const pull = (o: { x: number; z: number; vx: number; vz: number }, k: number) => {
        const dx = w.x - o.x, dz = w.z - o.z, d = dhypot(dx, dz) || 1;
        if (d > w.r * 2.2 || d < 0.6) return;
        o.vx += (dx / d) * WELL.pull * k * (1 - d / (w.r * 2.2)) * dt; o.vz += (dz / d) * WELL.pull * k * (1 - d / (w.r * 2.2)) * dt;
      };
      for (const al of this.aliens) if (!al.ward && Math.abs(al.y) < 5) pull(al, 1.4);
      for (const rk of this.field.rocks) pull(rk, 1);
      for (const sh of this.shots) pull(sh, 0.5);
    }
  }

  /** Point defence: the turret shoots down the nearest enemy bolt in reach, one every so often. */
  private stepFlak(dt: number): void {
    const st = this.stats, s = this.ship;
    if (st.flakEvery <= 0 || !this.alive || this.safe) return;
    if ((this.pdT -= dt) > 0) return;
    let best = -1, bd = st.flakRange;
    for (let i = 0; i < this.shots.length; i++) {
      const sh = this.shots[i]!;
      if (sh.from === 'tutor-missile' || sh.from === 'tutor-roll') continue;
      const d = dhypot(sh.x - s.x, sh.y, sh.z - s.z);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) { this.pdT = 0; return; }
    const sh = this.shots.splice(best, 1)[0]!;
    this.pdT = st.flakEvery;
    this.events.push({ type: 'arc', points: [s.x, 0.6, s.z, sh.x, sh.y, sh.z] });
    this.events.push({ type: 'flak', x: sh.x, y: sh.y, z: sh.z });
    this.firstUse('df_flak');
  }

  /** Chain lances: the lance that struck `from` goes on to the nearest other hull in reach. */
  private chainLance(b: Bolt, from: Alien): void {
    let to: Alien | null = null, bd: number = CHAIN.reach;
    for (const al of this.aliens) {
      if (al === from || al.ward || cloaked(al) || b.hit.includes(al.id)) continue;
      const d = dhypot(al.x - from.x, al.y - from.y, al.z - from.z);
      if (d < bd) { bd = d; to = al; }
    }
    if (!to) return;
    const sp = dhypot(b.vx, b.vz) || this.stats.laserSpeed, d3 = Math.max(0.5, dhypot(to.x - from.x, to.y - from.y, to.z - from.z));
    this.events.push({ type: 'arc', points: [from.x, from.y, from.z, to.x, to.y, to.z] });
    this.firstUse('ph_chain');
    const k = sp / d3;
    this.bolts.push({
      x: from.x, y: from.y, z: from.z, vx: (to.x - from.x) * k, vy: (to.y - from.y) * k, vz: (to.z - from.z) * k, life: d3 / sp + 0.25,
      dmg: b.dmg * CHAIN.keep, pierce: 0, hit: [...b.hit, from.id], homing: 0, chain: (b.chain ?? 1) - 1,
    });
  }

  /** Lightning, shells and webs landing where their circles were drawn. */
  private stepStrikes(dt: number): void {
    const s = this.ship;
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const k = this.strikes[i]!;
      if ((k.t -= dt) > 0) continue;
      this.strikes.splice(i, 1);
      this.events.push({ type: 'strike', x: k.x, z: k.z, r: k.r, kind: k.kind });
      if (k.kind === 'web') {
        this.webs.push({ id: k.id, x: k.x, z: k.z, life: 12 * 0.7, r: 0, max: k.r });
        continue;
      }
      const d = dhypot(s.x - k.x, s.z - k.z);
      if (this.alive && d < k.r + SHIP_R) {
        if (s.invuln <= 0) this.hitShip(k.kind === 'lightning' ? 'lightning' : 'artillery', k.x, k.z);
      }
      if (k.kind === 'lightning') {
        for (const al of [...this.aliens]) if (Math.abs(al.y) < 4 && dhypot(al.x - k.x, al.z - k.z) < k.r + al.r) this.hurtAlien(al, 6, 'hazard', al.x, al.y, al.z);
        for (const r of [...this.field.rocks]) if (dhypot(r.x - k.x, r.z - k.z) < k.r + r.r) this.damageRock(r, 3, 'hazard', r.x, 0, r.z);
      }
    }
  }

  private stepPickups(dt: number): void {
    const s = this.ship, well = this.encounter?.id === 'anomaly' && live(this.encounter) && !this.encounter.anchored ? this.encounter : null;
    if (well) {
      for (const pk of this.pickups) { const [ax, az] = wellPull(well, pk.x, pk.z, 6); pk.vx += ax * dt; pk.vz += az * dt; }
      for (const r of this.field.rocks) { const [ax, az] = wellPull(well, r.x, r.z, 4); r.vx += ax * dt; r.vz += az * dt; }
      for (const sh of this.shots) { const [ax, az] = wellPull(well, sh.x, sh.z, 8); sh.vx += ax * dt; sh.vz += az * dt; }
      if (this.alive) {
        const [ax, az] = wellPull(well, s.x, s.z, 7);
        s.vx += ax * dt; s.vz += az * dt;
        if (dhypot(s.x - well.x, s.z - well.z) < well.r + SHIP_R && s.invuln <= 0) this.hitShip('anomaly', well.x, well.z);
      }
      for (const r of [...this.field.rocks]) if (dhypot(r.x - well.x, r.z - well.z) < well.r + r.r * 0.5) this.damageRock(r, 30 * dt, 'hazard', r.x, 0, r.z, true);
    }
    if (!this.alive) return;
    for (const pk of stepPickups(this.pickups, s, this.stats.tractor, dt, this.field.rocks)) this.collect(pk);
  }

  /** The Story's secret (owner, 6 November 2026): ten barrel rolls in a row pay 999,999 Cyrite, once per run of rolls, and lift the hold's cap for the journey. */
  private chainRoll(): void {
    this.rollChain = this.runTime - this.rollChainAt <= ROLL_CHAIN_GAP ? this.rollChain + 1 : 1;
    this.rollChainAt = this.runTime;
    if (this.rollChain < ROLL_CHAIN) return;
    this.rollChain = 0;
    this.flags.add(ROLL_SECRET);
    this.cyrite += ROLL_CHAIN_PAY;
    this.events.push({ type: 'storyNotice', tone: 'teal', headline: 'Secret found', reason: '+999,999 Cyrite' });
  }

  private collect(pk: Pickup): void {
    switch (pk.kind) {
      case 'crystal': {
        this.run.krail += pk.value;
        this.addScore(pk.value * SCORE_PER_CRYSTAL, 'krail');
        this.events.push({ type: 'crystal', x: pk.x, z: pk.z, value: pk.value });
        // what the refit bay builds from: Krail in the Arcade, chits in the Story (one purse)
        this.cyrite += pk.value * this.stats.xpMult;
        this.run.krailEarned += pk.value * this.stats.xpMult;
        break;
      }
      case 'cyrite': {
        // the Story's refinery: the tank first, the rest is Cyrite for the purse
        const r = refine(this.fuel, this.cyrite, this.tankCap, pk.value), toTank = r.fuel - this.fuel;
        this.fuel = r.fuel;
        this.cyrite = Math.min(holdMax(this.flags), r.purse);
        this.run.cyrite += pk.value;
        this.events.push({ type: 'cyrite', x: pk.x, z: pk.z, value: pk.value, fuel: toTank });
        break;
      }
      case 'ore': {
        // scrap pays at once: one purse, no hold
        const got = pk.value * this.scrapValue;
        this.chits += got;
        this.run.ore += pk.value;
        this.run.oreSold += got;
        this.addScore(pk.value * SCORE_PER_CRYSTAL, 'krail');
        this.events.push({ type: 'ore', x: pk.x, z: pk.z, value: got });
        break;
      }
      case 'parts': {
        // a crate of supplies, as far as the racks hold
        const got = Math.min(pk.value, Math.max(0, this.supplyMax - this.supplies));
        this.supplies += got;
        this.run.parts += pk.value;
        this.events.push({ type: 'parts', x: pk.x, z: pk.z, value: pk.value });
        break;
      }
      case 'repair':
        if (this.repair(1)) this.events.push({ type: 'pickup', x: pk.x, z: pk.z, plates: this.plates });
        else this.addScore(500, 'events');
        break;
      default: {
        const kind = pk.kind as PowerKind;
        this.run.powerups++;
        const stock = POWER_STOCK[kind];
        // plating and warheads add to what is aboard; the rest run on a clock
        this.powers[kind] = stock ? Math.min(POWER_STOCK_MAX[kind]!, this.powers[kind] + stock) : POWER_TIME[kind] * this.stats.powerTime;
        this.events.push({ type: 'power', x: pk.x, z: pk.z, kind });
      }
    }
  }

  /** Mend `n` plates, up to the hull's maximum. False if there was nothing to mend. */
  repair(n: number): boolean {
    const before = this.plates;
    this.plates = Math.min(this.stats.maxPlates, this.plates + n);
    this.run.platesGained += this.plates - before;
    return this.plates > before;
  }

  dropCrystals(x: number, z: number, total: number, spread = 6, vx = 0, vz = 0, kind: 'crystal' | 'cyrite' | 'ore' | 'parts' = 'crystal', life = 1): void {
    // a place rich in salvage (docs/ENVIRONMENT.md) pays more Krail where it is dropped
    if (kind === 'crystal' && this.space) total = Math.round(total * this.air.krail);
    if (kind === 'crystal') this.run.dropped += Math.round(total);
    dropCrystals(this.pickups, x, z, total, this.rng, spread, vx, vz, kind, life);
  }

  /** Loot from `src` (rock or a wreck), counted in the run's record as it is dropped. */
  private loot(src: 'rock' | 'wreck', kind: 'crystal' | 'cyrite' | 'ore' | 'parts', total: number, x: number, z: number, spread: number, vx = 0, vz = 0, life = 1): void {
    this.run.loot[src][kind === 'crystal' ? 'krail' : kind] += Math.max(0, Math.round(total));
    // the Story has one thing to find: scrap and crystal are worth so many chits and fall as Cyrite, a fifth each, the odd part by chance
    if (this.bk && (kind === 'crystal' || kind === 'ore')) {
      const q = (kind === 'ore' ? total * this.scrapValue : total * this.stats.xpMult) / CHITS_PER_CYRITE;
      total = Math.floor(q) + (this.rng.next() < q - Math.floor(q) ? 1 : 0);
      kind = 'cyrite';
      if (total <= 0) return;
    }
    // the Story's Cyrite is big and worth finding: it flies well clear of the rock, not in a clump
    if (this.bk && kind !== 'parts') spread *= 2.2;
    this.dropCrystals(x, z, total, spread, vx, vz, kind, life);
  }

  dropItem(kind: PickupKind, x: number, z: number): void {
    dropItem(this.pickups, kind, x, z, this.rng);
  }

  /** The cell a source gives: what the place it came from would do for you (sim/pickups.ts). */
  cell(source: CellSource): PickupKind {
    const kind = CELL[source];
    // warheads are no use without a torpedo bay: the lasers get the charge instead
    return kind === 'yield' && !this.stats.torpedoes ? 'rapid' : kind;
  }

  /** A booster for an ordinary hull to carry: plating, unlimited lasers or, with a torpedo bay, warheads. */
  private boosterKind(): PickupKind {
    const kinds: PowerKind[] = this.stats.torpedoes ? ['shield', 'rapid', 'yield'] : ['shield', 'rapid'];
    return kinds[this.rng.int(kinds.length)]!;
  }

  addScore(points: number, src: ScoreSource = 'events'): void {
    const p = Math.round(points * this.survival.score);
    this.score += p;
    this.run.scoreBy[src] += p;
  }

  // ── collisions ────────────────────────────────────────────────────────

  // The ship meets a rock at its full radius, not 0.88 of it: the drawn rock reaches past r at the flight plane (render/rocks.ts,
  // lumps out to 1.2 r), and at 0.88 she sank into it before anything happened (owner's reports, 19 December 2026).

  private collide(): void {
    const rocks = this.field.rocks, bulwarks = this.field.bulwarks, s = this.ship, st = this.stats;
    const inBulwark = (x: number, y: number, z: number, r: number) =>
      bulwarks.find((b) => (x - b.x) ** 2 + y * y + (z - b.z) ** 2 < (b.r * 0.9 + r) ** 2);

    // laser lances: plasma torpedoes first (they can be shot down), then our own mines (the
    // detonator), hulls, the boss, rock, bulwarks. A piercing lance carries on through.
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]!;
      const hit = (x: number, y: number, z: number, r: number) => (b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2 < (r + 0.3) ** 2;
      let spent = false;
      const land = (id: number) => {
        b.hit.push(id);
        if (b.pierce > 0) b.pierce--;
        else spent = true;
      };
      for (let k = this.shots.length - 1; k >= 0 && !spent; k--) {
        const sh = this.shots[k]!;
        if (sh.hp > 0 && hit(sh.x, sh.y, sh.z, sh.r)) {
          spent = true;
          if (--sh.hp <= 0) { this.shots.splice(k, 1); this.events.push({ type: 'plasmaDown', x: sh.x, y: sh.y, z: sh.z }); }
        }
      }
      if (st.mineDetonate) {
        for (let k = this.sys.mines.length - 1; k >= 0 && !spent; k--) {
          const m = this.sys.mines[k]!;
          if (m.arm <= 0 && hit(m.x, 0.3, m.z, 0.7)) { spent = true; this.sys.mines.splice(k, 1); m.boost = 1.5; this.mineBlast(m); }
        }
      }
      for (const al of [...this.aliens]) {
        if (spent) break;
        if (cloaked(al) || b.hit.includes(al.id) || !hit(al.x, al.y, al.z, al.r)) continue;
        land(al.id);
        if (st.painter) al.mark = 4;
        this.hurtAlien(al, b.dmg, 'laser', b.x, b.y, b.z);
        if ((b.chain ?? 0) > 0) { this.chainLance(b, al); b.chain = 0; }
      }
      const sd = this.thrSeed;
      if (!spent && sd && sd.state !== 'dead' && hit(sd.x, 0, sd.z, sd.r)) { spent = true; this.hurtSeed(sd, b.dmg, b.x, b.y, b.z); }
      const dn = this.den;
      if (!spent && dn && dn.state !== 'dead' && dn.state !== 'moving' && hit(dn.x, 0, dn.z, DEN_R)) { spent = true; this.hurtDen(dn, b.dmg, b.x, b.y, b.z); }
      const boss = this.command.targetable();
      if (!spent && boss && !b.hit.includes(boss.id) && hit(boss.x, boss.y, boss.z, boss.r * 0.85)) { land(boss.id); this.hurtBoss(b.dmg, 'laser', b.x, b.y, b.z); }
      for (const r of [...rocks]) {
        if (spent) break;
        if (b.hit.includes(r.id) || !hit(r.x, 0, r.z, r.r)) continue;
        land(r.id);
        const sp = dhypot(b.vx, b.vz) || 1;
        const broke = this.damageRock(r, b.dmg, 'laser', b.x, b.y, b.z);
        if (!broke) this.field.impulse(r, b.vx / sp, b.vz / sp, ROCK_PUSH.laser, b.x - r.x, b.z - r.z);
      }
      const wall = spent ? undefined : inBulwark(b.x, b.y, b.z, 0.2);
      if (wall) { spent = true; this.damageBulwark(wall, b.dmg, b.x, b.y, b.z); }
      if (spent) this.bolts.splice(i, 1);
    }

    // torpedoes: a proximity fuse on anything in the way
    for (let i = this.torps.length - 1; i >= 0; i--) {
      const tp = this.torps[i]!;
      const near = (x: number, y: number, z: number, r: number) => (tp.x - x) ** 2 + (tp.y - y) ** 2 + (tp.z - z) ** 2 < (r + TORP_FUSE) ** 2;
      const boss = this.command.targetable();
      const sd = this.thrSeed;
      if (sd && sd.state !== 'dead' && near(sd.x, 0, sd.z, sd.r)) { this.torps.splice(i, 1); this.torpBlast(tp); this.hurtSeed(sd, 30, tp.x, tp.y, tp.z); continue; }
      const dn = this.den;
      if (dn && dn.state !== 'dead' && dn.state !== 'moving' && near(dn.x, 0, dn.z, DEN_R)) { this.torps.splice(i, 1); this.torpBlast(tp); this.hurtDen(dn, 30, tp.x, tp.y, tp.z); continue; }
      if (this.aliens.some((a) => !cloaked(a) && !this.friendly(a) && near(a.x, a.y, a.z, a.r)) || (boss && !boss.arriving && near(boss.x, boss.y, boss.z, boss.r))
        || rocks.some((r) => near(r.x, 0, r.z, r.r)) || inBulwark(tp.x, tp.y, tp.z, TORP_FUSE)) {
        this.torps.splice(i, 1);
        this.torpBlast(tp);
      }
    }

    // enemy fire stops on a bulwark, and on any rock in its way: rock is cover
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i]!;
      if (inBulwark(sh.x, sh.y, sh.z, sh.r)) { this.shots.splice(i, 1); this.events.push({ type: 'bulwarkHit', x: sh.x, y: sh.y, z: sh.z }); continue; }
      const rock = rocks.find((r) => (sh.x - r.x) ** 2 + (sh.z - r.z) ** 2 < (r.r * 0.9 + sh.r) ** 2);
      if (rock) { this.shots.splice(i, 1); this.damageRock(rock, 0.15, 'hazard', sh.x, sh.y, sh.z, true); }
    }

    if (!this.alive) return;
    this.stepSolids();
    // the ship against a bulwark: it is solid, whatever the grace
    for (const b of bulwarks) {
      const dx = s.x - b.x, dz = s.z - b.z, d = dhypot(dx, dz) || 1, min = b.r * 0.88 + SHIP_R;
      if (d >= min) continue;
      const nx = dx / d, nz = dz / d;
      s.x = b.x + nx * min; s.z = b.z + nz * min;
      const vn = s.vx * nx + s.vz * nz;
      if (vn < 0) { s.vx -= 1.5 * vn * nx; s.vz -= 1.5 * vn * nz; }
      if (s.invuln <= 0) return this.hitShip('bulwark');
    }

    // loose rock is solid too, in the grace after a hit and in a roll as well: the ship is pushed out and loses its inward way
    // (a hit still needs a vulnerable ship, below). Without this a ship in its grace flew straight through a rock.
    if (s.invuln > 0 && !(st.ramjet && s.rollT >= 0) && !(this.bk && recovering(this.flags))) {
      for (const r of rocks) {
        const dx = s.x - r.x, dz = s.z - r.z, d = dhypot(dx, dz) || 1, min = r.r * ROCK_SOLID + SHIP_R;
        if (d >= min) continue;
        const nx = dx / d, nz = dz / d;
        s.x = r.x + nx * min; s.z = r.z + nz * min;
        const vn = s.vx * nx + s.vz * nz;
        if (vn < 0) { s.vx -= 1.3 * vn * nx; s.vz -= 1.3 * vn * nz; }
      }
    }

    // a hull is solid too while she is in her grace: she is pushed off it rather than flying through it (a ram still needs a
    // vulnerable ship, below, and a ramjet roll still rams through)
    if (s.invuln > 0 && !(st.ramjet && s.rollT >= 0) && !(this.bk && recovering(this.flags))) {
      for (const al of this.aliens) {
        if (al.ward || al.mode === 'cross' || Math.abs(al.y) >= 2 || cloaked(al)) continue;
        const dx = s.x - al.x, dz = s.z - al.z, d = dhypot(dx, dz) || 0.01, min = al.r * 0.85 + SHIP_R;
        if (d >= min) continue;
        const nx = dx / d, nz = dz / d;
        s.x = al.x + nx * min; s.z = al.z + nz * min;
        const vn = (s.vx - al.vx) * nx + (s.vz - al.vz) * nz;
        if (vn < 0) { s.vx -= 1.3 * vn * nx; s.vz -= 1.3 * vn * nz; }
      }
    }

    const speedFrac = Math.min(1, dhypot(s.vx, s.vz) / topSpeed(this.hull));
    // a ram at speed hits twice as hard as a nudge; never less than the stock hull's own weight
    const ramDmg = Math.max(BASE.ramDamage, st.ramDamage * (st.ramjet ? 0.5 + speedFrac : 0.5 + 0.5 * speedFrac)) * this.dmgMult;
    const rolling = s.rollT >= 0;
    const vulnerable = s.invuln <= 0;
    // ramjet: a roll is a ram that cannot hurt you
    if (!vulnerable && !(st.ramjet && rolling)) return;
    if (vulnerable) {
      // enemy fire
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const sh = this.shots[i]!;
        if (sh.from === 'tutor-missile' || sh.from === 'tutor-roll') continue; // the lessons' shots land on the tutor's terms, not here
        if ((sh.x - s.x) ** 2 + sh.y ** 2 + (sh.z - s.z) ** 2 < (sh.r + SHIP_R) ** 2) {
          this.shots.splice(i, 1);
          this.impactAt = [sh.x, sh.z];
          return this.hitShip(sh.hp > 0 ? 'fire:plasma' : sh.from ? `fire:${sh.from}` : 'fire');
        }
      }
      // beams: drones low enough to cut across the plane, and the foundry
      // a beam discharges into the hull it cuts: one hit per beam, however long it would have burned
      for (const al of this.aliens) {
        if (Math.abs(al.y) < 3 && beamLive(al) && rayDist(s.x, s.z, al.x, al.z, al.beamAng, BEAM_LEN) < BEAM_W + SHIP_R) { al.beamT = 0; return this.hitShip(`beam:${al.variant}`); }
      }
      for (const bm of this.command.boss?.beams ?? []) {
        if (beamLive(bm) && rayDist(s.x, s.z, bm.x, bm.z, bm.beamAng, BEAM_LEN) < BEAM_W + SHIP_R) { bm.beamT = 0; return this.hitShip('beam:capital'); }
      }
      // webs
      for (const w of this.webs) if (w.r > 1 && dhypot(s.x - w.x, s.z - w.z) < w.r * 0.92) return this.hitShip('web');
    }
    // ramming: hulls and the boss (not while Lane Control flies her: she passes, nobody is hurt)
    if (this.bk && recovering(this.flags)) {
      for (const r of rocks) {
        const dx = r.x - s.x, dz = r.z - s.z, d = dhypot(dx, dz) || 1;
        if (d < r.r * ROCK_SOLID + SHIP_R) { r.vx = (dx / d) * 8; r.vz = (dz / d) * 8; }
      }
      return;
    }
    for (const al of [...this.aliens]) {
      // neutral traffic is solid (sim/solids.ts) but nobody's enemy: no ram, no damage
      if (al.ward) continue;
      if (dhypot(s.x - al.x, al.y, s.z - al.z) >= al.r + SHIP_R) continue;
      if (al.calm < 0.3 && !vulnerable) continue;
      const killed = this.hurtAlien(al, ramDmg, 'ram', al.x, al.y, al.z);
      if (st.ramArc) this.ramArc(al.x, al.y, al.z, al.id);
      if (!vulnerable) continue;
      if (killed && st.ramSafe) { s.invuln = Math.max(s.invuln, 0.25); continue; }
      return this.hitShip(`ram:${al.variant}`, al.x, al.z);
    }
    const boss = this.command.boss;
    if (vulnerable && boss && !boss.leaving && boss.cloak < 0.5 && dhypot(s.x - boss.x, boss.y, s.z - boss.z) < boss.r * 0.85 + SHIP_R) {
      this.hurtBoss(ramDmg, 'ram', boss.x, boss.y, boss.z);
      // one ram, not a grind: the charge ends and the two rebound apart
      const dx = boss.x - s.x, dz = boss.z - s.z, d = dhypot(dx, dz) || 1;
      boss.chargeT = 0;
      boss.vx = (dx / d) * 14; boss.vz = (dz / d) * 14;
      s.vx -= (dx / d) * 10; s.vz -= (dz / d) * 10;
      return this.hitShip('ram:capital', boss.x, boss.z);
    }
    // rock
    for (const r of [...rocks]) {
      if (dhypot(s.x - r.x, s.z - r.z) >= r.r * ROCK_SOLID + SHIP_R) continue;
      // a prow breaks small and medium rock; a big rock still wins
      if (st.ramSafe && r.size > 0 && (vulnerable || r.hitT <= 0)) {
        const broke = this.damageRock(r, ramDmg, 'ram', r.x, 0, r.z);
        if (broke) { s.invuln = Math.max(s.invuln, 0.2); continue; }
      }
      if (!vulnerable) continue;
      r.vx -= (s.x - r.x) * 0.5; r.vz -= (s.z - r.z) * 0.5;
      if (r.size === 2) return this.graze(r.x, r.z);
      return this.hitShip('rock', r.x, r.z);
    }
  }

  // ── damage ────────────────────────────────────────────────────────────

  /** A mission hazard (the core of a black hole) scorches the hull: one hit, as any other. */
  scorch(): void { if (this.ship.invuln <= 0) this.hitShip('hazard'); }

  /** A small rock only scrapes: the shield flashes and the ship is nudged, but no charge and no plate is lost. */
  private graze(fromX: number, fromZ: number): void {
    const s = this.ship, st = this.stats;
    if (!this.alive || this.safe) return;
    if (this.bk && recovering(this.flags)) return this.hitShip('rock', fromX, fromZ);
    const dx = s.x - fromX, dz = s.z - fromZ, d = dhypot(dx, dz) || 1;
    s.vx += (dx / d) * 6; s.vz += (dz / d) * 6;
    s.invuln = Math.max(s.invuln, 0.35);
    this.shieldT = Math.max(this.shieldT, st.shieldDelay * 0.5);
    if (this.powers.shield > 0 || this.shields >= 1) this.events.push({ type: 'shieldHit', x: s.x, z: s.z, left: Math.floor(this.shields), source: 'rock', fx: fromX, fz: fromZ });
  }

  /** Where the last blow came from (for the shield's ripple only; it changes no rule). */
  private impactAt: [number, number] | null = null;

  /** Something out in a hub hits her, where she can be hit (sim/feats.ts: a dead gate's ring). */
  strike(source: string, fromX: number, fromZ: number): void {
    if (this.ship.invuln <= 0) this.hitShip(source, fromX, fromZ);
  }

  private hitShip(source: string, fromX?: number, fromZ?: number): void {
    const s = this.ship, st = this.stats;
    if (!this.alive || this.safe) return;
    // nothing hurts her while Lane Control flies her in; rock she touches is pushed off the course
    if (this.bk && recovering(this.flags)) {
      if (fromX !== undefined && fromZ !== undefined) for (const r of this.field.rocks) if (r.x === fromX && r.z === fromZ) { const dx = r.x - s.x, dz = r.z - s.z, d = dhypot(dx, dz) || 1; r.vx = (dx / d) * 8; r.vz = (dz / d) * 8; }
      return;
    }
    const at = fromX !== undefined && fromZ !== undefined ? [fromX, fromZ] : this.impactAt;
    this.impactAt = null;
    if (fromX !== undefined && fromZ !== undefined) {
      // knock the two apart, so the hit reads as a collision and not a pass
      const dx = s.x - fromX, dz = s.z - fromZ, d = dhypot(dx, dz) || 1;
      s.vx += (dx / d) * 12; s.vz += (dz / d) * 12;
    }
    this.run.damageBy[source] = (this.run.damageBy[source] ?? 0) + 1;
    this.sinceHit = 0;
    // a hit while the drive spools knocks it back: under fire, the jump is earned
    const bk = this.bk;
    if (bk && bk.spool > 0 && bk.jumpT < 0) { bk.spool = Math.max(0, bk.spool - SPOOL_KNOCK); this.spoolKnockT = SPOOL_KNOCK_SHOW; }
    // and a job's hold slips under fire too
    this.stage?.knocked();
    hurtMend(this.mend);
    // any damage holds the shield's recharge off
    this.shieldT = st.shieldDelay;
    // hardened plating (booster) turns every hit for its few seconds; then a whole shield charge, then the hull
    if (this.powers.shield > 0 || this.shields >= 1) {
      // a plate of hardened plating goes first; then a shield charge
      if (this.powers.shield > 0) this.powers.shield--;
      else this.shields -= 1;
      s.invuln = SHIELD_GRACE;
      this.run.shieldsAbsorbed++;
      this.events.push({ type: 'shieldHit', x: s.x, z: s.z, left: Math.floor(this.shields), source, fx: at?.[0], fz: at?.[1] });
      if (st.reactive) this.reactive();
      if (st.arcShield) this.arcNova();
      return;
    }
    this.plates--;
    this.run.platesLost++;
    s.invuln = st.grace;
    this.events.push({ type: 'shipHit', x: s.x, z: s.z, plates: this.plates, source, fx: at?.[0], fz: at?.[1] });
    if (st.reactive) this.reactive();
    if (st.blowout) this.blowout();
    if (this.plates <= 0) {
      if (st.damageControl > 0 && !this.dcUsed) {
        this.dcUsed = true;
        this.plates = 1;
        s.invuln = 2;
        this.events.push({ type: 'damageControl', x: s.x, z: s.z });
        return;
      }
      this.run.cause = source;
      this.breach();
    }
  }

  /** Blowout panels: a lost plate throws back the hulls close by, hurts them and spoils their aim a while. */
  private blowout(): void {
    const s = this.ship, t = this.runTime;
    for (const al of this.aliens) {
      const dx = al.x - s.x, dz = al.z - s.z, d = dhypot(dx, dz);
      if (d > BLOWOUT.reach || al.kind === 'freighter') continue;
      al.vx += (dx / (d || 1)) * BLOWOUT.push; al.vz += (dz / (d || 1)) * BLOWOUT.push;
      al.nextShot = Math.max(al.nextShot, t + BLOWOUT.blind);
    }
    this.blast(s.x, 0.3, s.z, BLOWOUT.reach, BLOWOUT.damage * this.dmgMult, 'hazard', 'reactive', 1, false);
    this.firstUse('hl_blowout');
  }

  /** The Scrambler: what a hull just fired goes wide of its line and stops seeking. */
  private jamShots(from: number): void {
    for (let i = from; i < this.shots.length; i++) {
      const sh = this.shots[i]!, a = (this.rng.next() - 0.5) * 2 * JAM.spread, c = dcos(a), n = dsin(a);
      const vx = sh.vx * c - sh.vz * n, vz = sh.vx * n + sh.vz * c;
      sh.vx = vx; sh.vz = vz; sh.seek = 0;
    }
  }

  /** The first time a mod works: the corner log names it (content/parts.ts FIRST_USE), once a journey. It was a notice, over the fight it works in (owner, 1 January 2027). */
  private firstUse(id: string): void {
    const flag = `mod_used:${id}`, line = FIRST_USE[id];
    if (!line || this.flags.has(flag)) return;
    this.flags.add(flag);
    this.events.push({ type: 'storyNotice', tone: 'teal', headline: UPGRADE[id]?.name ?? id, reason: line, corner: true });
  }

  /** Reactive armour: clear the fire around the ship and knock back what is close. */
  private reactive(): void {
    this.firstUse('df_reactive');
    const s = this.ship;
    this.shots = this.shots.filter((sh) => dhypot(sh.x - s.x, sh.z - s.z) > 16);
    this.blast(s.x, 0.3, s.z, 12, 6 * this.dmgMult, 'hazard', 'reactive', 1, false);
  }

  /** The capacitor shield: a shield breaking discharges into every hull near. */
  private arcNova(): void {
    const s = this.ship, pts: number[] = [];
    this.firstUse('sy_arc_shield');
    for (const h of this.reachableHulls()) {
      if (dhypot(h.x - s.x, h.y, h.z - s.z) > 14) continue;
      pts.push(s.x, 0.4, s.z, h.x, h.y, h.z);
      this.hurtReachable(h, this.stats.arcDamage * 3 * this.dmgMult, 'arc');
    }
    if (pts.length) this.events.push({ type: 'arc', points: pts });
  }

  /** The shock prow: a ram discharges into the hulls near what it struck. */
  private ramArc(x: number, y: number, z: number, skip: number): void {
    const pts: number[] = [];
    for (const h of this.reachableHulls()) {
      if (h.id === skip || dhypot(h.x - x, h.y - y, h.z - z) > 12) continue;
      pts.push(x, y, z, h.x, h.y, h.z);
      this.hurtReachable(h, this.stats.arcDamage * 2 * this.dmgMult, 'arc');
    }
    if (pts.length) { this.events.push({ type: 'arc', points: pts }); this.firstUse('cl_shock'); }
  }

  /** Returns true if the hull was destroyed. `quiet` skips the hit flash (damage over time). */
  hurtAlien(al: Alien, dmg: number, src: Weapon, x: number, y: number, z: number, quiet = false): boolean {
    if (!this.aliens.includes(al)) return false;
    // whoever came to the last gate for her is not hurt by a stray shot, or a rock (sim/gathering.ts)
    if (this.gathering?.owns(al)) return false;
    // ...nor whoever she is flying with (sim/stage.ts)
    if (this.stage?.company(al)) return false;
    // a cloaked hull is out of reach of everything: shots, blasts, mines, a ram, flak, a well
    if (cloaked(al)) return false;
    // a ship she has crippled to take in tow: what was in flight does no more harm (sim/mission.ts)
    if (al.adrift) dmg = 0;
    const spare = this.stage?.run?.floorOf(al) ?? 0;
    // Voice hulls adapt: past a share of their hull soaked (the original's 6 of 16), half damage
    if (FACTION_TRAITS[al.faction].adapt && al.soaked >= al.maxHp * (BORG_ADAPT / 16)) dmg *= 0.5;
    if (src === 'torpedo' && al.mark > 0) dmg *= this.stats.markBonus;
    // one she has to stop and not blow up: the shot that stops it goes no further
    if (spare) dmg = Math.min(dmg, Math.max(0, al.hp - spare));
    // she is firing on it: a cargo ship in a strike job, or a hull of traffic, is hers to lock from now on (a job's own fleet is not)
    if ((al.ward || al.bystander) && !al.job && (src === 'laser' || src === 'torpedo' || src === 'mine' || src === 'arc' || src === 'ram')) al.hunted = true;
    if (al.ward && src !== 'hazard' && src !== 'plasma') { if (this.residents.owns(al)) this.residents.shot(al); else { if (this.stage?.owns(al)) this.stage.shot(this, al); this.cordon?.shot(this, al); this.standoff?.shot(this, al); } }
    if (this.traffic && src !== 'hazard' && src !== 'plasma') this.traffic.hit(this, al, al.hp - dmg <= 0);
    al.soaked += dmg;
    al.hp -= dmg;
    al.calm = 0;
    if (al.canCloak) al.cloak = Math.min(al.cloak, 0.3);
    if (!quiet || al.hitT <= 0) {
      al.hitT = 0.1;
      this.events.push({ type: 'alienHit', x, y, z, id: al.id });
    }
    if (al.hp > 0) return false;
    this.killAlien(al, src);
    return true;
  }

  private killAlien(al: Alien, src: Weapon): void {
    this.aliens.splice(this.aliens.indexOf(al), 1);
    const mult = this.chainKill();
    const points = Math.round(alienBonus(al) * mult);
    this.addScore(points, 'kills');
    this.kills++;
    this.run.kills++;
    this.run.killsBy[src]++;
    this.surge();
    this.run.killsByKind[al.variant] = (this.run.killsByKind[al.variant] ?? 0) + 1;
    if (al.elite) this.run.elites++;
    this.events.push({
      type: 'alienDestroyed', x: al.x, y: al.y, z: al.z, kind: al.kind, faction: al.faction, points, r: al.r,
      elite: !!al.elite, label: alienLabel(al), id: al.id,
    });
    this.salvage(al);
    // the Salvage frame: every so many kills, a plate from the wreck
    if (this.stats.killMend > 0 && this.alive && ++this.mendKills >= this.stats.killMend) {
      this.mendKills = 0;
      if (this.repair(1)) { this.events.push({ type: 'regen', plates: this.plates }); this.firstUse('hl_salvage'); }
    }
    if (this.bk) {
      // the Story mode: the Custody notices
      this.bk.heat = Math.min(1, this.bk.heat + (al.faction === 'custody' ? HEAT_KILL_CUSTODY : HEAT_KILL) * this.survival.heat.kill);
      // one of Ashgrove's own, at the Narrows: he will remember it (content/script/legs.ts)
      if (this.blockadeHulls.includes(al.id)) this.flags.add('ashgrove_crossed');
      if (!this.aliens.some((a) => !a.escort && !a.extra)) this.rest();
    }
    const chance = (al.elite ? REPAIR_CHANCE_ELITE : REPAIR_CHANCE) * this.stats.repairChance;
    if (!this.bk && this.repairCd <= 0 && this.plates < this.stats.maxPlates && this.rng.next() < chance) {
      this.dropItem('repair', al.x, al.z);
      this.repairCd = REPAIR_GAP;
    }
    const E = al.elite ? ELITES[al.elite] : null;
    // an elite's fire control comes off the wreck whole; an ordinary hull sometimes carries a booster
    if (E) this.dropItem(this.cell('elite'), al.x, al.z);
    else if (this.boostCd <= 0 && this.rng.next() < BOOST_CHANCE * this.stats.boostRate) {
      this.dropItem(this.boosterKind(), al.x, al.z);
      this.boostCd = BOOST_GAP;
    }
    if (E?.blast) this.blast(al.x, al.y, al.z, E.blast, ELITE_BLAST_DAMAGE, 'hazard', 'elite', 1, true);
    if (FACTION_TRAITS[al.faction].web || E?.web) {
      this.webs.push({ id: al.id, x: al.x, z: al.z, life: 6, r: 0, max: WEB_R * (E?.web ? 0.8 : 0.45) });
    }
  }

  /**
   * What a dead hull leaves where it died. The arcade: Krail. The Story: Krail and parts, and what its kind carries (a fighter's tanks are dry, a
   * cruiser has cells, a hauler is a hold), all at the survival mode's rate (content/survival.ts `salvage`), and lying for as long as it says.
   */
  private salvage(al: Alien): void {
    const K = this.survival.salvage, loot = al.elite ? this.stats.eliteLoot : 1, life = K.life;
    const v = { x: al.x, z: al.z, vx: al.vx, vz: al.vz };
    if (!this.bk) {
      this.loot('wreck', 'crystal', this.share(al.xp * loot, K.krail * this.mods.income * ARCADE_BOUNTY), v.x, v.z, 5, v.vx, v.vz, life);
      return;
    }
    const C = K.cargo[ALIEN_TYPES[al.kind].role];
    this.loot('wreck', 'parts', Math.max(1, Math.round(al.xp * C.parts * loot)), v.x, v.z, 5, v.vx, v.vz, life);
    this.loot('wreck', 'crystal', this.share(al.xp * WRECK_KRAIL * loot, K.krail), v.x, v.z, 5, v.vx, v.vz, life);
    const cyrite = this.roll(al.xp * C.cyrite * loot), ore = this.roll(al.xp * C.ore * loot);
    if (cyrite > 0) this.loot('wreck', 'cyrite', cyrite, v.x, v.z, 5, v.vx, v.vz, life);
    if (ore > 0) this.loot('wreck', 'ore', ore, v.x, v.z, 5, v.vx, v.vz, life);
  }

  /** A hull lost in someone else's fight (a skirmish): it goes up, and leaves its wreck, but is nobody's kill, so no score and no notice. */
  wreck(al: Alien): void {
    const i = this.aliens.indexOf(al);
    if (i < 0) return;
    this.aliens.splice(i, 1);
    this.events.push({ type: 'alienDestroyed', x: al.x, y: al.y, z: al.z, kind: al.kind, faction: al.faction, points: 0, r: al.r, elite: !!al.elite, label: alienLabel(al), id: al.id });
    this.salvage(al);
  }

  private chainKill(): number {
    this.chain++;
    this.chainT = CHAIN_WINDOW;
    if (this.chain > this.run.bestChain) this.run.bestChain = this.chain;
    if (this.chain % 10 === 0) this.events.push({ type: 'chain', count: this.chain, mult: chainMult(this.chain) });
    return chainMult(this.chain);
  }

  private hurtBoss(dmg: number, src: Weapon, x: number, y: number, z: number, quiet = false): void {
    const b = this.command.boss;
    if (!b || b.arriving || b.cloak > 0.5) return;
    if (!quiet || b.hitT <= 0) this.events.push({ type: 'bossHit', x, y, z });
    if (!this.command.hurt(dmg, this.aliens, this.ship, this.runTime, this.rng, this.events)) { this.parley(b); return; }
    const bounty = this.command.killed(this.runTime);
    this.addScore(bounty, 'capitals');
    this.kills++;
    this.run.capitals++;
    this.run.capitalFactions.push(b.faction);
    this.run.killsBy[src]++;
    this.chainKill();
    if (this.gathering) this.flags.add(CALLOWAY_DONE);
    this.events.push({ type: 'bossDestroyed', x: b.x, y: b.y, z: b.z, name: b.name, faction: b.faction, points: bounty });
    // the salvage: krail, a hull repair, a power-up, the faction's tech; in the Story mode a top-up of Cyrite and parts
    const cap = this.survival.salvage.capital, life = this.survival.salvage.life;
    this.loot('wreck', 'crystal', this.share(this.bk ? CAPITAL_KRAIL : (26 + 8 * b.n) * ARCADE_BOUNTY, cap), b.x, b.z, 12, 0, 0, life);
    if (this.bk) { this.loot('wreck', 'cyrite', this.share(CAPITAL_CYRITE, cap), b.x, b.z, 10, 0, 0, life); this.loot('wreck', 'parts', this.share(CAPITAL_SUPPLIES, cap), b.x, b.z, 10, 0, 0, life); }
    if (this.callowayShip && b.name.startsWith('Calloway')) { this.callowayShip = false; this.callowayBeaten = true; this.flags.add('calloway_beaten'); if (this.flags.has('sam_taken') && this.bk?.def.script === 'l_wane') this.flags.add('sam_freed'); }
    if (this.captainFighting && b.name === this.sortie.notice.captain?.ship) { this.captainFighting = false; this.captainEnd = 'beaten'; }
    for (let i = 0; i < BOSS_PLATES; i++) this.dropItem('repair', b.x, b.z);
    this.dropItem(this.cell('wreck'), b.x, b.z);
    const fresh = !this.techs.has(b.faction);
    this.techs.add(b.faction);
    // what the wreck gives up goes straight on the ship: salvaged tech is never bought (content/parts.ts)
    const tech = fresh ? UPGRADES.find((u) => u.tech === b.faction && !(this.levels[u.id] ?? 0)) : undefined;
    if (tech) { this.levels = { ...this.levels, [tech.id]: 1 }; this.refreshStats(); this.fitAboard(); }
    this.events.push({ type: 'salvage', faction: b.faction, tech: fresh });
    // the wing breaks off when its flagship goes
    for (const al of this.aliens) if (al.escort) { al.fleeing = true; al.mode = 'leave'; al.vx = (al.x - b.x) * 2; al.vz = (al.z - b.z) * 2; }
  }

  /** The Threshold's battle: once the Patience is burning, Calloway asks for terms (sim/calloway.ts parleyCard), once. */
  private parley(b: Boss): void {
    const def = this.sortie.nemesis.parley;
    if (!def || this.parleyed || !this.callowayShip || !this.callowayMet || !b.name.startsWith('Calloway') || b.leaving) return;
    if (b.hp <= 0 || b.hp > b.maxHp * PARLEY_AT || this.comms || this.call) return;
    this.parleyed = true;
    this.openComms(def);
  }

  /** Returns true if the rock broke. */
  private damageRock(r: Rock, amount: number, src: Weapon, x: number, y: number, z: number, quiet = false): boolean {
    if (!this.field.rocks.includes(r)) return false;
    r.hp -= amount;
    if (this.bk && src === 'laser') this.mineT = 0.6;
    if (!quiet || r.hitT <= 0) {
      r.hitT = 0.12;
      this.events.push({ type: 'rockHit', x, y, z, id: r.id, rx: r.x, rz: r.z, r: r.r, kind: r.kind, size: r.size, hp: Math.max(0, r.hp / r.maxHp), src });
    }
    if (r.hp <= 0) { this.destroyRock(r, src); return true; }
    return false;
  }

  /** A bulwark takes fire: it stops the shot and, a great deal of fire later, bursts into debris. */
  private damageBulwark(b: Bulwark, amount: number, x: number, y: number, z: number, quiet = false): void {
    if (!this.field.bulwarks.includes(b)) return;
    const bucket = Math.ceil(b.hp / (b.maxHp / 12));
    b.hp -= amount;
    if (!quiet || Math.ceil(b.hp / (b.maxHp / 12)) < bucket) this.events.push({ type: 'bulwarkHit', x, y, z });
    if (b.hp > 0) return;
    if (this.chain > 0) this.chainT = CHAIN_WINDOW;
    const points = Math.round(BULWARK_POINTS * chainMult(this.chain));
    this.addScore(points, 'rocks');
    this.kills++;
    this.run.rocks++;
    this.field.shatter(b, pressure(this.clock, this.flightMods).rockHp * (this.bk ? MINE_HP : 1));
    this.events.push({ type: 'bulwarkBroken', x: b.x, z: b.z, r: b.r, points });
  }

  /** The Thren seed takes a hit; broken, it leaves a little Cyrite and parts where it grew. */
  private hurtSeed(d: ThrenSeed, dmg: number, x: number, y: number, z: number): void {
    this.events.push({ type: 'rockHit', x, y, z, id: -2, rx: d.x, rz: d.z, r: d.r, kind: 'volatile', size: 1, hp: Math.max(0, d.hp / 40), src: 'laser' });
    if (!d.hurt(this, dmg)) return;
    this.addScore(150, 'kills');
    this.events.push({ type: 'alienDestroyed', x: d.x, y: 0, z: d.z, kind: 'scout', faction: 'thren', points: 150, r: d.r, elite: false, label: 'Thren seed' });
    this.loot('rock', 'cyrite', SEED_CYRITE, d.x, d.z, 6);
    this.loot('rock', 'parts', SEED_PARTS, d.x, d.z, 6);
  }

  /** A seed studied quietly: a little Cyrite and parts, a radio line, once. */
  studySeed(d: ThrenSeed): void {
    this.loot('rock', 'cyrite', SEED_CYRITE, d.x, d.z, 6);
    this.loot('rock', 'parts', SEED_PARTS, d.x, d.z, 6);
    this.events.push({ type: 'ping', id: 'seed_studied', from: this.lookout, caller: 'unknown', text: seedLine(), moment: 'calm', system: this.sortie.name });
  }

  /** Seconds before the next bump flash. */
  private bumpT = 0;

  /**
   * Built things are solid (sim/solids.ts): the ship is pushed out and loses its inward way. A bump that is
   * more than a touch flashes the shield, and that is all: no charge, no plate, no grace.
   */
  private stepSolids(): void {
    this.bumpT = Math.max(0, this.bumpT - 1 / 60);
    // Lane Control flies her on rails past the depot; the paint bay and the jump have the helm too
    if (!this.bk || recovering(this.flags) || this.bk.jumpT >= 0 || this.phase !== 'play') return;
    const s = this.ship;
    for (const k of solidsOf(this)) {
      const dx = s.x - k.x, dz = s.z - k.z, d = dhypot(dx, dz) || 0.01, min = k.r + SHIP_R;
      if (d >= min) continue;
      const nx = dx / d, nz = dz / d;
      s.x = k.x + nx * min; s.z = k.z + nz * min;
      const vn = s.vx * nx + s.vz * nz;
      if (vn >= 0) continue;
      s.vx -= 1.4 * vn * nx; s.vz -= 1.4 * vn * nz;
      if (-vn > BUMP_SPEED && this.bumpT <= 0) {
        this.bumpT = BUMP_QUIET;
        this.events.push({ type: 'shieldHit', x: s.x, z: s.z, left: Math.floor(this.shields), source: 'solid', fx: k.x, fz: k.z });
      }
    }
  }

  /** The raider den takes a hit; when it breaks it spills its loot where it lay and pays its bounty. */
  private hurtDen(d: Den, dmg: number, x: number, y: number, z: number): void {
    this.events.push({ type: 'rockHit', x, y, z, id: -1, rx: d.x, rz: d.z, r: DEN_R, kind: 'iron', size: 0, hp: Math.max(0, d.hp / DEN_HP), src: 'laser' });
    if (!d.hurt(this, dmg)) return;
    const points = Math.round(DEN_BOUNTY * this.chainKill());
    this.addScore(points, 'kills');
    this.kills++;
    this.events.push({ type: 'alienDestroyed', x: d.x, y: 0, z: d.z, kind: 'freighter', faction: 'gutter', points, r: DEN_R, elite: false, label: 'Raider den' });
    this.loot('wreck', 'cyrite', DEN_CYRITE, d.x, d.z, 12);
    this.loot('wreck', 'parts', DEN_PARTS, d.x, d.z, 12);
    if (this.bk) this.bk.heat = Math.min(1, this.bk.heat + 0.05);
  }

  /** The refinery barge grinds a rock: it breaks as a blast would, its Cyrite spilling where it is. */
  grindRock(r: Rock): void { this.damageRock(r, r.hp + 1, 'hazard', r.x, 0, r.z, true); }

  private destroyRock(r: Rock, src: Weapon): void {
    if (!this.field.rocks.includes(r)) return;
    // the Story: the lasers take a rock apart clean, nothing left to split
    if (this.bk && src === 'laser') { this.mineRock(r); return; }
    const K = ROCK_KINDS[r.kind];
    if (this.chain > 0) this.chainT = CHAIN_WINDOW;
    const points = Math.round(ROCK_POINTS[r.size] * K.points * chainMult(this.chain));
    this.addScore(points, 'rocks');
    this.kills++;
    this.run.rocks++;
    // the Story: a blast destroys part of what was in it, and the rock is gone with it
    if (this.bk) { this.field.rocks.splice(this.field.rocks.indexOf(r), 1); this.run.blasted++; }
    else this.field.split(r, pressure(this.clock, this.flightMods).rockHp);
    let left: number | undefined;
    if (this.bk) {
      // broken, not mined: what the blast left of it
      const take = rockTake(src, TORP_YIELD * this.torpYieldMult), y = rockYield(r.kind, r.size, take);
      if (y.ore || y.cyrite) left = Math.round(take * 100);
      const ore = this.share(y.ore, this.survival.rock.ore), cyrite = this.share(y.cyrite, this.survival.rock.cyrite);
      if (ore) this.loot('rock', 'ore', ore, r.x, r.z, 4, r.vx, r.vz);
      if (cyrite) this.loot('rock', 'cyrite', cyrite, r.x, r.z, 4, r.vx, r.vz);
    }
    this.events.push({ type: 'rockDestroyed', id: r.id, x: r.x, z: r.z, r: r.r, vx: r.vx, vz: r.vz, size: r.size, points, kind: r.kind, src, left });
    // Krail by chance, in both modes (less of it in the Story mode, where mining gives it surely); a blast destroys some of it
    const blasted = src === 'torpedo' || src === 'mine' || src === 'plasma' || src === 'arc';
    if (this.rng.next() < K.crystal[r.size]! * this.stats.crystalChance * (blasted ? Math.min(1, TORP_YIELD * this.torpYieldMult) : 1)) this.loot('rock', 'crystal', this.share(K.crystals[r.size]! * (this.bk ? ROCK_KRAIL : 1), this.survival.rock.krail * this.income), r.x, r.z, 4, r.vx, r.vz);
    if (r.kind === 'volatile') this.blast(r.x, 0, r.z, VOLATILE_BLAST, VOLATILE_DAMAGE, src === 'hazard' ? 'hazard' : src, 'volatile', 1, true);
  }

  /**
   * A blast: damage to every hull, the boss and rock inside it. `vsShips`
   * multiplies the damage to hulls; `hurtsShip` lets it catch the player too.
   */
  private blast(x: number, y: number, z: number, radius: number, dmg: number, src: Weapon, kind: BlastKind, vsShips = 1, hurtsShip = false): void {
    this.events.push({ type: 'blast', x, y, z, radius, kind });
    const inside = (ox: number, oy: number, oz: number, r: number) => (ox - x) ** 2 + (oy - y) ** 2 + (oz - z) ** 2 < (radius + r) ** 2;
    for (const r of [...this.field.rocks]) {
      if (!inside(r.x, 0, r.z, r.r)) continue;
      if (!this.damageRock(r, dmg, src, r.x, 0, r.z)) this.field.impulse(r, r.x - x, r.z - z, ROCK_PUSH.blast * Math.max(0.3, 1 - dhypot(r.x - x, r.z - z) / (radius + r.r)));
    }
    for (const b of [...this.field.bulwarks]) if (inside(b.x, 0, b.z, b.r * 0.9)) this.damageBulwark(b, dmg, x, y, z, true);
    const snare = (src === 'torpedo' || src === 'mine') ? this.stats.snare : 0;
    for (const al of [...this.aliens]) {
      if (!inside(al.x, al.y, al.z, al.r)) continue;
      if (!this.hurtAlien(al, dmg * vsShips, src, al.x, al.y, al.z) && snare > 0) al.snare = snare;
    }
    const boss = this.command.targetable();
    if (boss && !boss.arriving && inside(boss.x, boss.y, boss.z, boss.r)) this.hurtBoss(dmg * vsShips, src, boss.x, boss.y, boss.z);
    const s = this.ship;
    if (hurtsShip && this.alive && s.invuln <= 0 && inside(s.x, 0, s.z, SHIP_R)) this.hitShip(kind === 'volatile' ? 'volatile' : 'blast', x, z);
  }

  // ── the end ───────────────────────────────────────────────────────────

  /** The last plate went: the wreck drifts a moment, then the run report. */
  private breach(): void {
    const s = this.ship;
    this.alive = false;
    this.dying = DYING;
    this.best = Math.max(this.best, this.score);
    this.events.push({ type: 'breach', x: s.x, z: s.z, score: this.score });
  }

  private finish(): void {
    const r = this.run;
    r.time = Math.round(this.runTime * 10) / 10;
    r.score = this.score;
    r.refit = this.refit;
    r.build = { ...this.levels };
    r.identity = identity(this.levels).title;
    r.capitalsEscaped = Math.max(0, this.command.count - this.command.kills - (this.command.boss ? 1 : 0));
    r.timeline.push({ t: Math.round(this.runTime), score: this.score, plates: this.run.escaped ? this.plates : 0, refit: this.refit });
    this.comms = null; this.call = null;
    this.phase = 'over';
  }

  /** A new run: in the arcade where the ship is, same sector, fresh ship; in the Story the next system, or this one again, from its way in. */
  restart(opts: WorldOptions = {}): void {
    useIds(this.ids);
    const s = this.ship;
    if (opts.mode) this.mode = opts.mode;
    if (opts.unlocked) for (const u of opts.unlocked) this.unlocked.add(u);
    // a new run takes the mode it is given: the options', else its sortie's, else the one it had
    if (opts.survival || opts.sortie?.survival) { this.survival = SURVIVAL[opts.survival ?? opts.sortie!.survival!]; this.mods = threatened(this.survival.sky, (opts.sortie ?? this.sortie).threat); }
    // A new system is a map of its own, with her way in at the middle of it: its gate, its dock, its places and what stands at them are all laid
    // out from there. She used to come in where the last system had left her, and only the gate and the dock were moved to match, so everything
    // else was further off with every jump (Ma Saffi was 52 km away at Kessel Hold: owner, 2 January 2027). A loaded game starts a new world,
    // at nought, which is why it was right there, and in every test.
    if (this.mode === 'breakout') s.x = s.z = 0;
    this.field.rocks = this.field.rocks.filter((r) => dhypot(r.x - s.x, r.z - s.z) >= 18);
    this.field.due = [];
    if (opts.sortie) {
      // new rock all round
      this.sortie = opts.sortie;
      this.mods = threatened(this.survival.sky, opts.sortie.threat);
      this.field.rocks = [];
      this.field.bulwarks = [];
      this.field.seed(s.x, s.z);
    }
    if (opts.carry !== undefined) this.carryIn = opts.carry;
    this.field.richBoost = 0;
    this.field.density = 1;
    this.aliens = []; this.shots = []; this.webs = []; this.pickups = []; this.bolts = []; this.torps = [];
    this.tele = []; this.strikes = []; this.sys = newSystems();
    this.closePressed = 0;
    this.command.reset();
    this.encounter = null; this.parked = null;
    this.tutor = null;
    this.redo = false;
    this.opening = false;
    this.pace = newPace(this.mode === 'arcade' ? ARCADE_OPENING.first : ALIEN_FIRST);
    this.mend = newMend();
    this.score = 0; this.kills = 0; this.runTime = 0;
    this.space = this.spaceOn && this.mode === 'arcade' ? new Space(this.rng.int(1e9), { hazard: this.mods.hazard }) : null;
    this.levels = {};
    this.stats = this.buildStats();
    this.hull = flightHull(this.stats);
    this.plates = this.stats.maxPlates;
    this.shields = this.stats.shieldMax; this.shieldT = 0;
    this.arms = newArms(this.stats);
    this.refit = 0; this.techs = new Set();
    this.cloakT = 0; this.decoy = null; this.mendKills = 0; this.chain = 0; this.chainT = 0; this.surgeN = 0; this.surgeT = 0; this.wells = []; this.pdT = 0;
    for (const k of POWERS) this.powers[k] = 0;
    this.dcUsed = false; this.sinceHit = 0; this.repairCd = 0; this.boostCd = BOOST_FIRST;
    this.theatre = 'gutter'; this.theatreT = 70; this.nextEvent = EVENT_FIRST; this.eventN = 0; this.lastEvent = null;
    this.timeScore = 0; this.nextSample = 0;
    this.alive = true; this.dying = 0;
    s.vx = s.vz = 0;
    s.invuln = BREACH_GRACE;
    Object.assign(this.prev, s);
    this.run = newRun(this.seed, this.survival.id);
    this.phase = 'play';
    this.begin();
    this.layStory();
    this.jobBoard.lay(this);
  }
}

/** Distance in metres, for copy. */
export const metres = (u: number) => Math.round(u / PX);

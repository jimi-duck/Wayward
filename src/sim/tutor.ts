import { CARD_BY_ID, RADIO_GAP } from './comms';
import { CREDIT_START, HOLD, HOLD_AT_START, QUOTA, ROCK_LOAD, type Cargo } from './contract';
import { t } from '../i18n';
import { newId } from './ids';
import { dropCrystals } from './pickups';
import { ARCADE_PRICE } from '../content/web';
import type { World } from './world';
import { datan2, dcos, dhypot, dsin } from '../core/dmath';

// ── the first minutes ─────────────────────────────────────────────────────
// An onboarding level, short and plain, and the first act of Contract 08-441
// (docs/ONBOARDING.md). The ship starts in flight with 800 of the 1,000 Cyrite
// in the hold. The pilot lasers a rock set close ahead, flies to the work bay,
// which does not take the load: it shows the account (the company's charges, a
// projection of the payout) and finances the torpedo launcher against it (the
// ship starts without one). Then back out for the last of the contract, a second
// rock, and two raiders close in, shown as UNKNOWN. The world stops for their
// offer: pay and be taken (the opening starts again), or refuse and shoot them
// with the launcher just fitted. Their fire tears the hold open. After that the
// jump is in reach and the run goes on. Each step is a thing the game already
// does; the tutor only sets one up (a rock, a purse, a ship) and watches for it.
// Nothing locks, and Skip ends it. Plain data, so a test flies it. The Arcade
// has its own short version, in the order a run pays: roll through a shot (the
// move a run survives on), shoot two raiders, fly through their wreckage for
// the Cyrite, and spend it on the first upgrade.

export type LessonId = 'mine' | 'bay' | 'haul' | 'shoot' | 'roll';

/** Where a lesson points: a place in the world and how close counts. */
export interface Mark { x: number; z: number; r: number; name: string }

export interface Tutor {
  steps: LessonId[];
  i: number;
  /** The first step has been set up. */
  begun: boolean;
  /** What the step watches: a stock level, a count. */
  base: number;
  rockId: number;
  alienId: number;
  /** The step's own clock (s). */
  t: number;
  /** Set when the last step is done or it was skipped; the app saves that. */
  done: boolean;
  skipped: boolean;
  /** Seconds to keep a finished step on screen before the next. */
  linger: number;
  /** The pirates of the shoot step (two of them), and the radio lines said so far. */
  pirates: number[];
  /** Radio lines said so far: the dispatcher, the demand, the second voice, the way out. */
  said: string[];
  /** Cargo (sim/contract.ts): on board, and counted by the work bay. Both are 0 in the Arcade. */
  onboard: number;
  delivered: number;
  /** The load was torn away. */
  lost: boolean;
  /** The work bay has shown the account. */
  settled: boolean;
  /** Credit in the purse at the bay, kept to settle the purse after the loss. */
  credit: number;
  /** The raiders' offer: 0 not yet, 1 on the table, 2 answered (refused). */
  parley: 0 | 1 | 2;
  /** Seconds until the scripted missile hits (0: none in flight, or already hit). */
  missile: number;
  /** The roll lesson: the shot was rolled through, and when (step time) the next shot goes. */
  rolled: boolean;
  next: number;
}

/** What the HUD reads for the step in hand. */
export interface Lesson {
  id: LessonId;
  /** Which step of how many. */
  n: number;
  of: number;
  /** English, one verb phrase; the HUD runs it through t(). */
  line: string;
  /** Which hint to show (the HUD has the words for each device). */
  hint: 'fire' | 'bay' | 'dock' | 'fit' | 'torpedo' | 'guns' | 'roll' | 'none';
  mark: Mark | null;
  /** 0 to 1 */
  progress: number;
}

/** The lesson rock and ship sit this far ahead (units); rock wraps at 120 from the ship, so stay inside. */
const ROCK_AT = 52;
const SHIP_AT = 85;
/** The second trip's rock sits further out, clear of the depot's damping field. */
const HAUL_AT = 80;
const LINGER = 1.2;
/** The torpedo bay: the one node the bay offers in the lesson. */
export const LESSON_NODE = 'tp_bay';
/** The Story's depot, set this far ahead and aside at the start: a short hop once the rock is mined. */
const DEPOT_AT = 170;
/** The training's Jump Gate, this far ahead (units, 10 km): the real one is far off, and the lesson is not the trip. */
const TRAIN_LANE = 1000;
/** The opening's government convoy starts this far behind her, off to one side, and a notice names it this long after the haul begins. */
const CONVOY_BEHIND = 220, CONVOY_SAY = 20;
/** Quicker than at a hub, so it is through before the raiders come; the escort keeps station with the freighter. */
const CONVOY_PACE = 1.5, CONVOY_ESCORT = 1.3;
/** The notice that names the convoy as it passes (owner's design note, 12 December 2026). */
export const CONVOY_NOTICE = { headline: 'Government convoy', reason: 'their passes open any gate' } as const;
const DEPOT_SIDE = 90;

/** The Story: mine, upgrade, haul, shoot with it (the work bay for the settlement and the upgrade). The Arcade: roll, shoot, collect and fit, in flight. */
export function newTutor(story = true): Tutor {
  return { steps: story ? ['mine', 'bay', 'haul', 'shoot'] : ['roll', 'shoot', 'bay'], i: 0, begun: false, base: 0, rockId: -1, alienId: -1, t: 0, done: false, skipped: false, linger: 0, pirates: [], said: [], onboard: 0, delivered: 0, lost: false, settled: false, credit: 0, parley: 0, missile: 0, rolled: false, next: 0 };
}

// ── the roll lesson (the Arcade) ──────────────────────────────────────────
// One slow, plainly drawn shot comes in; a roll through it is the lesson. It
// is harmless: if it lands, the hull rings and another comes a moment later.
const ROLL_SHOT = 'tutor-roll';
/** Where it starts (units ahead of the nose, and off to one side), and how long it takes to arrive. */
const ROLL_FROM = 55, ROLL_SIDE = 22, ROLL_TIME_IN = 2.6;
/** It counts as rolled through if a roll is on while it is this close. */
const ROLL_NEAR = 7;

function rollShot(w: World, tu: Tutor): void {
  const p = ahead(w, ROLL_FROM, tu.next > 2 ? -ROLL_SIDE : ROLL_SIDE), s = w.ship;
  const d = dhypot(s.x - p.x, s.z - p.z) || 1, sp = d / ROLL_TIME_IN;
  w.shots.push({ id: newId(), x: p.x, y: 0, z: p.z, vx: ((s.x - p.x) / d) * sp, vy: 0, vz: ((s.z - p.z) / d) * sp, life: ROLL_TIME_IN + 2, r: 0.45, faction: 'gutter', hp: 0, seek: 0, split: 0, from: ROLL_SHOT });
}

/** The roll lesson's shot: it steers onto the ship and draws its line on the plane; rolled through, or a harmless ring on the hull. */
function stepRoll(w: World, tu: Tutor, dt: number): void {
  const sh = w.shots.find((x) => x.from === ROLL_SHOT), s = w.ship;
  if (!sh) {
    if (!tu.rolled && tu.t >= tu.next) rollShot(w, tu);
    return;
  }
  const dx = s.x - sh.x, dz = s.z - sh.z, d = dhypot(dx, dz) || 1, sp = Math.max(dhypot(sh.vx, sh.vz), 14);
  sh.vx = (dx / d) * sp; sh.vz = (dz / d) * sp; sh.life = Math.max(sh.life, 1);
  // the line it will fly, drawn on the plane like any telegraph
  w.tele.push({ id: newId(), kind: 'line', x: sh.x, z: sh.z, ang: datan2(-dz, dx), len: d, r: 0, t: dt * 1.5, total: dt * 1.5, faction: 'gutter', thin: true });
  if (s.rollT >= 0 && d < ROLL_NEAR) tu.rolled = true;
  if (d > 1.6 + dt * sp) return;
  w.shots.splice(w.shots.indexOf(sh), 1);
  if (tu.rolled) return;
  // it landed: the hull rings (no damage) and the next comes from the other side
  w.events.push({ type: 'shieldHit', x: s.x, z: s.z, left: Math.floor(w.shields), source: 'lesson' });
  tu.next = tu.t + 1.2;
}

/** The cargo the HUD reads, or null where there is no contract (the Arcade, or the training over). */
export function cargoOf(w: World): Cargo | null {
  const tu = w.tutor;
  if (!tu || !w.bk || !tu.steps.includes('haul')) return null;
  return { onboard: tu.onboard, delivered: tu.delivered, quota: QUOTA, hold: HOLD };
}

/** Training is at its upgrade: the one thing on offer at the bay is the torpedo bay (the shop reads this to lock the rest). */
export const needsTorpedoFit = (w: World): boolean => stepOf(w) === 'bay';

/** The step in hand, or null when the training is over (or none is running). */
export const stepOf = (w: World): LessonId | null => (w.tutor && !w.tutor.done ? w.tutor.steps[w.tutor.i]! : null);

/** A point `d` units from the ship along its nose, `side` to the left. */
function ahead(w: World, d: number, side = 0): { x: number; z: number } {
  const s = w.ship, c = dcos(s.heading), n = -dsin(s.heading);
  return { x: s.x + c * d - n * side, z: s.z + n * d + c * side };
}

/** What the mine step watches: everything refined, tank and purse together. */
const stock = (w: World): number => w.cyrite + w.fuel;
const fitted = (w: World): number => Object.values(w.levels).reduce((a, b) => a + b, 0);

function layRock(w: World, tu: Tutor, at = ROCK_AT): void {
  const p = ahead(w, at, 0);
  const r = w.field.spawn(0, p.x, p.z, 0, 0, 'rich', 0.55, 0);
  r.age = 10;
  tu.rockId = r.id;
}

/** Pirates in the shoot step: two, so a win is a win, and the chase that follows is not a surprise. */
const PIRATES = 2;
/** The raiders call when they are this close (units): the ships are on the scope and in sight. */
const PARLEY_R = 70;

/** Two ships close in, white and unnamed: the Story's raiders are wards until the offer is refused. */
function layShip(w: World, tu: Tutor): void {
  tu.pirates = tu.pirates.filter((id) => w.aliens.some((a) => a.id === id));
  while (tu.pirates.length < PIRATES - (w.kills - tu.base)) {
    const p = ahead(w, SHIP_AT + 18 * tu.pirates.length, 40 - 70 * tu.pirates.length);
    const al = w.spawnHostile('scout', { x: p.x, y: 0, z: p.z });
    if (story(w, tu) && tu.parley === 0) {
      al.ward = { act: 'hold', temper: 'wary', hx: p.x, hz: p.z, ring: 0, warned: 0, tag: 'UNKNOWN' };
      al.mode = 'drift';
    }
    tu.pirates.push(al.id);
  }
  tu.alienId = tu.pirates[0] ?? -1;
}

/** Until the offer is answered the raiders close on the ship without a shot; in range, the world stops for them. */
function parley(w: World, tu: Tutor): void {
  const live = tu.pirates.map((id) => w.aliens.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a);
  for (const al of live) { al.ax = w.ship.x; al.az = w.ship.z; }
  if (live.length < PIRATES || w.phase !== 'play' || live.some((a) => dhypot(a.x - w.ship.x, a.z - w.ship.z) > PARLEY_R)) return;
  const card = CARD_BY_ID.story_raiders;
  if (!card) return;
  tu.parley = 1;
  // what Sam had still to say about the haul is out of date: the raiders are here
  w.dropLessonLines();
  w.openComms(card);
}

/** Seconds from the missile's launch to its hit. */
const MISSILE_T = 2.6;
/** Marks the scripted missile among the shots. */
const MISSILE = 'tutor-missile';

/**
 * Refused: the nearer raider fires a missile at once, and it always hits (scripted: it cannot be shot down or dodged, so the
 * beat plays the same every time). It flies as a harmless shot timed to arrive on the hit, which tears the pod away.
 */
function missile(w: World, tu: Tutor): void {
  const from = tu.pirates.map((id) => w.aliens.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a)
    .sort((a, b) => dhypot(a.x - w.ship.x, a.z - w.ship.z) - dhypot(b.x - w.ship.x, b.z - w.ship.z))[0];
  if (!from) return;
  const s = w.ship, d = dhypot(s.x - from.x, s.z - from.z) || 1, sp = d / MISSILE_T;
  w.shots.push({ id: newId(), x: from.x, y: from.y, z: from.z, vx: ((s.x - from.x) / d) * sp, vy: 0, vz: ((s.z - from.z) / d) * sp, life: MISSILE_T + 1, r: 0.02, faction: from.faction, hp: 0, seek: 0, split: 0, from: MISSILE });
  w.events.push({ type: 'plasma', x: from.x, z: from.z });
  tu.missile = MISSILE_T;
}

/** The torpedo steers onto the ship's present place, so its last second is the same however she flies; the hit is the timer's. */
function missileFly(w: World, tu: Tutor, dt: number): void {
  const sh = w.shots.find((x) => x.from === MISSILE);
  if (!sh) return;
  const s = w.ship, d = dhypot(s.x - sh.x, s.z - sh.z) || 1, sp = d / Math.max(tu.missile, dt);
  sh.vx = ((s.x - sh.x) / d) * sp; sh.vz = ((s.z - sh.z) / d) * sp; sh.life = tu.missile + 1;
}

/** The scripted missile arrives: it is gone, and the pod with it. */
function missileHit(w: World, tu: Tutor): void {
  const sh = w.shots.find((x) => x.from === MISSILE);
  const v = sh ? dhypot(sh.vx, sh.vz) || 1 : 0;
  const at = sh ? { x: sh.x, z: sh.z, fx: sh.vx / v, fz: sh.vz / v } : undefined;
  w.shots = w.shots.filter((x) => x.from !== MISSILE);
  loseCargo(w, tu, at);
}

/** The hold is torn open by the raiders' fire: once, and it is gone. */
function loseCargo(w: World, tu: Tutor, at?: { x: number; z: number; fx: number; fz: number }): void {
  if (tu.lost || !story(w, tu)) return;
  const n = tu.onboard;
  tu.lost = true;
  tu.onboard = 0;
  w.cyrite = Math.min(w.cyrite, tu.credit);
  w.events.push({ type: 'cargoLost', n, x: at?.x ?? w.ship.x, z: at?.z ?? w.ship.z, fx: at?.fx ?? 0, fz: at?.fz ?? 0 });
  sam(w, tu, 'hold', ['“Oh, Juno. The hold’s gone. There’s nothing left to deliver. I’m so sorry, mate.”']);
  // the hit rings on the hull (the shield ripple; the Wayward has no bubble)
  w.events.push({ type: 'shieldHit', x: w.ship.x, z: w.ship.z, left: Math.floor(w.shields), source: 'missile' });
}

/** A radio line, once, or a voice's lines as beats one after another: over live flight, so it never stops the ship. */
function say(w: World, tu: Tutor, id: string, from: string, caller: string, text: string | string[], delay = 0): void {
  if (tu.said.includes(id)) return;
  tu.said.push(id);
  w.radioLines(`train_${id}`, from, caller, [text].flat(), delay);
}

/** Sam Okoro, Juno's friend on the radio (the opening handover, 2026-10-23). */
const sam = (w: World, tu: Tutor, id: string, lines: string[], delay = 0): void => say(w, tu, id, t('Sam Okoro'), 'miners', lines.map((l) => t(l)), delay);

function begin(w: World, tu: Tutor): void {
  const id = tu.steps[tu.i]!;
  tu.t = 0;
  if (id === 'mine') {
    // the ship leaves without its torpedo bay, and the tank is short by what the rock holds
    if (w.bk) { const lv = { ...w.levels }; delete lv[LESSON_NODE]; w.setLevels(lv); w.fuel = Math.max(0, w.jumpCost - 12); w.cyrite = 0; }
    tu.base = stock(w);
    layRock(w, tu);
    if (story(w, tu)) tu.onboard = HOLD_AT_START;
    // the depot sits close by from the start, so the way to the bay is short
    const port = w.bk?.port;
    if (port) { const p = ahead(w, DEPOT_AT, -DEPOT_SIDE); port.x = p.x; port.z = p.z; }
    if (w.bk) { const p = ahead(w, TRAIN_LANE); w.bk.def = { ...w.bk.def, lane: TRAIN_LANE }; w.bk.lane.x = p.x; w.bk.lane.z = p.z; }
    // a conversation, not a lone line (owner, 12 December 2026: "I don't get what I'm collecting or doing"): what the purple rock is
    // first, as a quick player has mined it before the second line, then what the job is
    if (story(w, tu)) sam(w, tu, 'dispatch', [
      '“Morning, Juno. Sam here, down the yard. See the purple rock ahead? That’s Cyrite. Everything runs on it, your wages included.”',
      '“Last run on your contract, mate. Two hundred more of that, and you’re done.”',
    ]);
    else say(w, tu, 'dispatch', t('Contract desk · 08-441'), 'office', t('“08-441, the Work Bay is open for supplies. Take the upgrade you need and get back to the field. A late return comes out of your pay.”'));
  } else if (id === 'roll') {
    tu.rolled = false;
    tu.next = 1.2;
  } else if (id === 'bay') {
    tu.base = fitted(w);
    // the Arcade's upgrade is paid from the raiders' wreckage: what they left, topped up to a refit, lies where they died
    if (!w.bk) {
      const short = ARCADE_PRICE - w.krail - w.pickups.reduce((a, p) => a + (p.kind === 'crystal' ? p.value : 0), 0);
      if (short > 0) { const p = ahead(w, 14); dropCrystals(w.pickups, p.x, p.z, short, w.rng, 5, 0, 0, 'crystal', 3); }
    }
    // the raiders' work, seen before it is said (story in places plan, owner 2026-11-21): a hauler adrift by the bay, hold blown open
    if (story(w, tu)) raided(w);
    // the money, as she heads for the bay that shows it (one line at a time: owner 2026-10-31)
    if (story(w, tu)) sam(w, tu, 'bay', [
      RAIDED_LINE,
    ]);
  } else if (id === 'haul') {
    tu.base = stock(w);
    // out past the depot's damping field: the lasers are cold inside it
    layRock(w, tu, HAUL_AT);
    if (story(w, tu)) {
      sam(w, tu, 'tam', [
        '“Last hundred. Then through the gate to the company port, drop it off, and home for a proper kip.”',
      ]);
      // a government convoy overtakes her and goes through the gate past Cerro's Sentinel: the gates are theirs now (docs/LORE.md).
      // No radio line (owner's copy pass, 12 December 2026): it answers the cold open's question by being seen, and a notice names it
      const g = w.bk!.lane;
      w.govConvoy(dhypot(g.x - w.ship.x, g.z - w.ship.z) + CONVOY_BEHIND, CONVOY_PACE, CONVOY_ESCORT);
    }
    else say(w, tu, 'tam', t('Sam Okoro'), 'miners', t('“Juno, there’s word of raiders past the rocks. Eyes up. And don’t get hurt for Kellern. They wouldn’t for you.”'));
  } else {
    // the hull waits: it comes once the ship is out past the depot's field
    tu.base = w.kills;
    tu.alienId = -1;
  }
}

/** Sam on the hauler she passes: why the launcher, from something she can see. */
export const RAIDED_LINE = '“Nine hundred. See that ship drifting by the bay? Nell Marr’s. Raiders cleaned her out two days ago. You’ve got no torpedoes, so stop at the Work Bay first.”';
/** The raided hauler: this far along her way to the bay (a share), and this far off the line (units), so she passes close by it. */
const RAIDED_ALONG = 0.55, RAIDED_OFF = 24;

/** A hauler adrift on her way to the Work Bay, its hold blown open: the raiders' work, there before the raiders are (a sight, as a hub's). */
function raided(w: World): void {
  const b = w.bk, port = b?.port;
  if (!b || !port || b.sights?.some((g) => g.id === RAIDED_ID)) return;
  const s = w.ship, dx = port.x - s.x, dz = port.z - s.z, d = dhypot(dx, dz) || 1;
  const x = s.x + dx * RAIDED_ALONG + (-dz / d) * RAIDED_OFF, z = s.z + dz * RAIDED_ALONG + (dx / d) * RAIDED_OFF;
  b.sights = [...(b.sights ?? []), { id: RAIDED_ID, look: 'raided', x, z, rot: datan2(-dz, dx) + 0.7, tag: { name: 'Nell Marr’s hauler', line: 'Cleaned out by raiders, two days ago' } }];
}
export const RAIDED_ID = 'cerro_raided';

/** The Story's training holds a contract: the Arcade's does not. */
const story = (w: World, tu: Tutor): boolean => !!w.bk && tu.steps.includes('haul');

/** How far through the rock the step is, 0 to 1: the laser's work, then the drops collected. */
function rockProgress(w: World, tu: Tutor): number {
  const rock = w.field.rocks.find((r) => r.id === tu.rockId);
  const got = stock(w) > tu.base;
  return got ? 1 : rock ? 0.1 + 0.7 * (1 - rock.hp / rock.maxHp) : 0.85;
}

/** Cargo to the nearest ten, so the meter reads as a count and does not flicker. */
const tens = (n: number): number => Math.round(n / 10) * 10;
/** How much of a span the rock has filled: nothing before the laser bites (progress 0.1), all of it when the drops are in. */
const filled = (p: number): number => Math.max(0, p - 0.1) / 0.9;

/** Where step `tu.i` points, and how far along it is. */
export function lessonOf(w: World): Lesson | null {
  const tu = w.tutor;
  if (!tu || tu.done) return null;
  const id = tu.steps[tu.i]!;
  const base = { id, n: tu.i + 1, of: tu.steps.length };
  if (id === 'mine' || id === 'haul') {
    const rock = w.field.rocks.find((r) => r.id === tu.rockId);
    const got = stock(w) > tu.base;
    const mark = rock ? { x: rock.x, z: rock.z, r: rock.r + 6, name: 'Cyrite rock' } : null;
    const line = rock || !got ? (id === 'haul' ? 'Mine the last hundred Cyrite' : 'Laser the Cyrite rock') : 'Fly through the pieces to collect them';
    return { ...base, line, hint: 'fire', mark, progress: rockProgress(w, tu) };
  }
  if (id === 'bay') {
    const port = w.bk?.port;
    if (port) return { ...base, line: w.docked ? 'Fit the torpedo launcher' : 'Dock at the Work Bay', hint: w.docked ? 'fit' : 'dock', mark: { x: port.x, z: port.z, r: port.r, name: port.name }, progress: 0 };
    // the Arcade: wrecks pay for refits; fly through what they left, then fit
    if (!w.bk && w.krail < ARCADE_PRICE) {
      const c = w.pickups.find((p) => p.kind === 'crystal');
      return { ...base, line: 'Fly through the wreckage for Cyrite', hint: 'none', mark: c ? { x: c.x, z: c.z, r: 4, name: 'Cyrite' } : null, progress: Math.min(1, w.krail / ARCADE_PRICE) };
    }
    return { ...base, line: 'Choose an upgrade', hint: 'bay', mark: null, progress: 0 };
  }
  if (id === 'roll') {
    const sh = w.shots.find((x) => x.from === ROLL_SHOT);
    return { ...base, line: 'Dodge the shot with a barrel roll', hint: 'roll', mark: sh ? { x: sh.x, z: sh.z, r: 0, name: 'Incoming' } : null, progress: tu.rolled ? 1 : 0 };
  }
  const a = w.aliens.find((x) => x.id === tu.alienId) ?? w.aliens.find((x) => tu.pirates.includes(x.id));
  return { ...base, line: story(w, tu) ? (tu.parley === 2 ? 'Destroy the raiders' : 'Raiders closing') : 'Shoot the raiders: lasers or torpedoes', hint: story(w, tu) ? 'torpedo' : 'guns', mark: a ? { x: a.x, z: a.z, r: 0, name: story(w, tu) && tu.parley < 2 ? 'Unknown' : 'Raider' } : null, progress: a ? 1 - a.hp / Math.max(1, a.maxHp) : 1 };
}

/** Is the step in hand done? */
function met(w: World, tu: Tutor): boolean {
  const id = tu.steps[tu.i]!;
  if (id === 'mine' || id === 'haul') return !w.field.rocks.some((r) => r.id === tu.rockId) && stock(w) > tu.base;
  if (id === 'bay') return fitted(w) > tu.base && w.phase !== 'bay';
  if (id === 'roll') return tu.rolled && !w.shots.some((x) => x.from === ROLL_SHOT);
  return w.kills >= tu.base + PIRATES;
}

/**
 * The ship has docked at the work bay in the story training. It takes no cargo: the account is the one panel (the
 * company's charges, what the contract leaves), with the torpedo launcher on offer, financed. Returns whether it opened.
 */
export function settleAtBay(w: World): boolean {
  const tu = w.tutor, card = CARD_BY_ID.story_bay;
  if (!tu || tu.done || !w.bk || !card || tu.steps[tu.i] !== 'bay' || tu.settled || !story(w, tu)) return false;
  tu.settled = true;
  // the hold stays full; what mining on the way put in the purse does not count
  w.cyrite = CREDIT_START;
  tu.credit = CREDIT_START;
  w.openComms(card);
  return true;
}

/** One step of the tutor: keep the quiet going, set the next thing up, watch for it done. */
export function stepTutor(w: World, dt: number): void {
  const tu = w.tutor;
  if (!tu || tu.done || !w.alive) return;
  // the first minutes are quiet: no hunters and no cards until the ship has been taught
  if (w.bk) {
    w.bk.nextPursuit = Math.max(w.bk.nextPursuit, w.runTime + 30);
    w.cardNext = Math.max(w.cardNext, w.runTime + 30);
    w.portCalled = true;
  }
  if (!tu.begun) { tu.begun = true; begin(w, tu); }
  // the settlement is answered: the ship casts off by itself, straight back to flight
  if (w.docked && w.phase === 'play' && tu.settled && w.bk) { w.docked = false; w.bk.castOff = true; w.ship.invuln = Math.max(w.ship.invuln, 2); }
  if (tu.linger > 0) {
    tu.linger -= dt;
    // the next step never waits for Sam (owner, 14 December 2026: the radio is never a blocker). What he was still to say about the
    // step she has finished goes unsaid, so he is never left talking about the last one (owner, 12 December 2026); his first word
    // on each thing, and every reply to what she did, stays
    if (tu.linger > 0) return;
    if (story(w, tu)) w.dropRadio((id) => /^train_.*_\d+$/.test(id));
    tu.i++;
    if (tu.i >= tu.steps.length) return finish(w, tu);
    return begin(w, tu);
  }
  tu.t += dt;
  const id = tu.steps[tu.i]!;
  // the hold's meter follows the laser: the first rock tops it up to the load, the second is the rest of the contract
  if (story(w, tu)) {
    if (id === 'mine') tu.onboard = tens(HOLD_AT_START + ROCK_LOAD * filled(rockProgress(w, tu)));
    else if (id === 'haul') tu.onboard = tens(HOLD_AT_START + ROCK_LOAD + ROCK_LOAD * filled(rockProgress(w, tu)));
    else if (id === 'bay') tu.onboard = HOLD_AT_START + ROCK_LOAD;
    if (met(w, tu)) tu.onboard = id === 'mine' ? HOLD_AT_START + ROCK_LOAD : id === 'haul' ? HOLD_AT_START + 2 * ROCK_LOAD : tu.onboard;
  }
  // the convoy goes by: a notice names it once (the cold open asked why government ships still cross)
  if (id === 'haul' && story(w, tu) && tu.t >= CONVOY_SAY && !tu.said.includes('convoy')) {
    tu.said.push('convoy');
    w.events.push({ type: 'storyNotice', tone: 'teal', ...CONVOY_NOTICE });
  }
  // if the rock is gone and nothing fell out, lay another; if the ship slipped away, send another
  if ((id === 'mine' || id === 'haul') && !w.field.rocks.some((r) => r.id === tu.rockId) && stock(w) <= tu.base && !w.pickups.length) layRock(w, tu, id === 'haul' ? HAUL_AT : ROCK_AT);
  if (id === 'shoot' && story(w, tu) && !tu.lost) {
    // the raiders turn hostile when the offer is refused; their first hit on the ship, or the first one down, opens the hold
    if (tu.parley === 1 && w.phase === 'play' && tu.pirates.every((p) => { const a = w.aliens.find((x) => x.id === p); return !a || !a.ward; })) {
      tu.parley = 2;
      // their answer at the moment she refuses, before the missile lands (owner's design note, 12 December 2026): `now_` speaks at once
      w.radioLines('now_raider_hard_way', t('Unknown'), 'unknown', [t('“Have it your way, then.”')]);
      missile(w, tu);
    }
    if (tu.missile > 0) { missileFly(w, tu, dt); if ((tu.missile -= dt) <= 0) { tu.missile = 0; missileHit(w, tu); } }
  }
  if (id === 'shoot' && story(w, tu) && tu.parley === 0 && tu.pirates.length) parley(w, tu);
  if (id === 'shoot' && !w.safe && (tu.alienId < 0 || (tu.t > 2 && tu.pirates.some((p) => !w.aliens.some((a) => a.id === p)))) && w.kills < tu.base + PIRATES) layShip(w, tu);
  if (id === 'roll') stepRoll(w, tu, dt);
  if (met(w, tu)) tu.linger = LINGER;
}

/** Run to the end: the load is torn away, the tank holds the jump, the quiet lifts a little later, and the app is told. */
function finish(w: World, tu: Tutor): void {
  tu.done = true;
  if (!w.bk) return;
  w.fuel = Math.max(w.fuel, w.jumpCost);
  w.cardNext = Math.min(w.cardNext, w.runTime + 40);
  // the quiet is over: more raiders are coming, and the contract desk will not send cover
  w.startChase();
  if (!tu.skipped && story(w, tu)) {
    // the last raider's guns have taken the hold if nothing did before: the shortfall is something the player saw
    const fresh = !tu.lost;
    loseCargo(w, tu);
    w.events.push({ type: 'inbound' });
    // if the hold went only now, Sam's word on it comes first
    sam(w, tu, 'reinforce', ['“Forget the ore. Get to the Jump Gate, Juno! Your permit still gets you through, and they can’t follow.”'], fresh ? RADIO_GAP : 0);
  }
  if (tu.skipped) say(w, tu, 'escort', t('Contract desk · 08-441'), 'office', t('“Escort cover is not included in Contract 08-441. Continue at your own risk.”'));
}

/** The player's skip: the torpedo bay is fitted all the same, so the ship is as the run expects it. */
export function skipTutor(w: World): void {
  const tu = w.tutor;
  if (!tu || tu.done) return;
  tu.skipped = true;
  if (w.bk && !w.levels[LESSON_NODE]) w.setLevels({ ...w.levels, [LESSON_NODE]: 1 });
  if (w.bk && story(w, tu)) { tu.onboard = 0; tu.lost = true; }
  finish(w, tu);
}

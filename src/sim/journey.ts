import { HUSH } from './desk';
import { JUNO_LOG } from '../content/log';
import { t } from '../i18n';
import {
  DANGER_DAYS, PLACE_CHITS, PLACE_COVER, PLACE_CYRITE, PLACE_KRAIL, PLACE_PARTS, PLACES, REWARD_WORD,
} from '../content/phenomena';
import { SYSTEMS } from '../content/systems';
import { DEFAULT_SURVIVAL, survivalOf, type SurvivalId } from '../content/survival';
import type { RegionSet } from '../content/regions';
import { weightFuel } from './budgets';
import { cy } from './purse';
import { SUPPLIES_MAX, HOME, JUMP_COST, SPOOL, SPOOL_HUNTED, holdMax, type Carry, type Paid, type SortieDef, type SortieResult } from './breakout';
import {
  arrive, colsOf, gateOf, jumps, lanesFrom, makeChart, netted, openShortcut, placeAt, pricesAt, pushNet, regionDef, regionOf, regionsOf, routeBetween, SIGHT, sightPlaces, spreadNet, sysById,
  tierOf, viewOf, type Chart, type StarSystem,
} from './chart';
import { fleetAt, presence, raided, stepScatter, threnAt, THREN_ABOUT, THREN_CYRITE } from './scatter';
import { arrival, delay as keysDelay, KEYS_NOTED, shift } from './consequences';
import { ENDING_LINES, ending, hunchOf, nemesis, newDossier, offerFor, study, type Dossier } from './calloway';
import { BEATEN_DELAY, DAY_SECONDS, behind, crossGate, daysUntil, huntOn, newHunt, type Hunt } from './hunt';
import { dealSituations, liveSituation, longIndex, settle, situationLine } from './situations';
import { composeChart, expOf } from './experience';
import { PROFILES } from '../content/profiles';
import { captainDue, cool, newNotice, noticeFromRun, pressure, raise, remember, type Notice } from './notice';
import { openChapter, type Chapter } from './chapters';
import { effects } from './modules';
import { stockLevels } from './bay';
import { Rng } from './rng';
import { sensors } from './comms';
import type { Faction } from './enemies';
import type { EndingId } from '../content/endings';
import { ACTS, CHOICE_REGION } from '../content/story';
import { actLine, dueBeat } from './story';
import { postJump } from './postjump';
import { endExpanse, expanseDef, type ExpanseState } from './expanse';
import { ON_ROAD } from '../content/road';
import { ABSORBED, HUBS, HUBS_FLAG, hubOf } from '../content/hubs';
import { HELD_FLAG } from '../content/capture';
import { FEATS, featBearing, featDone } from '../content/feats';
import type { SitResult } from '../content/situations';
import { legOf, roadRegion, scriptKey, stopAt } from './road';
import { LEG_CHASES, REACH_RELAYS, LEG_RELAYS, type LegChase } from '../content/road';

// ── the journey ───────────────────────────────────────────────────────────
// The layer above the world: everything that lasts longer than one system.
// The ship (build, plates, the rail), the hold, the tank, the galley, the
// purse, who you have helped and what you have heard; the chart and the
// Net; Calloway and the trail she follows; the day.
//
// A journey is a loop of two steps:
//
//   a sortie · one system flown in real time by the world (sim/world.ts).
//              `sortieDef` says what the system is; the world hands back a
//              SortieResult. Every DAY seconds flown is a day gone.
//   the chart · on the far side of the lane, the drive cools and you plot
//              the next jump from the lanes out of where you are. The jump
//              costs the Cyrite on the lane, days in the lane, and food and
//              parts for those days.
//
// Failure costs, but rarely ends it. A wreck leaves you adrift: a Drift tug
// tows the Wayward to another system of the same region, a day later, with
// the hold and the Krail taken as the fee and half the rest. The third wreck
// in one region (the mode's limit) is a total loss: the region is flown
// again from its gate (main.ts, with the chapter save). A wreck with
// Calloway in the system is a capture: on the road she is held and let go (content/capture.ts), on the
// old chart it ends the journey, as any wreck does in hardcore. Reaching the Threshold ends the
// region: out into the Scatter, with one choice left, what the Severance
// file is worth (sim/endings.ts).
//
// Every faction keeps notice of the Wayward (sim/notice.ts): the kills of
// each sortie raise it, the days let it fade, and what it has risen to goes
// into the next sortie's SortieDef: cards that know you, dearer fees, a
// harder pursuit, and at the top a named captain who remembers.
//
// Calloway keeps a file on you (sim/calloway.ts): every trick you use on
// her, your habits on the chart, what your answers say you care about, and
// how far she can trust you. It makes her harder to fool, sends her offers,
// and when you plot the jump to the Threshold she is waiting at the lane
// mouth for a last meeting built from all of it.
//
// Most systems have a place in them (content/phenomena.ts). The sortie
// plays it once; dealt with, it pays here, in whatever it pays: Cyrite,
// salvage, cover from Calloway, a new lane, a favour owed, news, or a find
// that someone else hears about.

/** Seconds of a sortie that make a day. */
export const DAY = DAY_SECONDS;
/** Supplies a day: the Wayward is flown by one person. */
export const RATION = 1;
/** Supplies the drive wears through a jump, on top of the lane's days. */
export const WEAR = 2;
/** Wrecks the Wayward survives. */
export const WRECKS = 3;
/** Days lost adrift after a wreck. */
export const ADRIFT = 1;
/** Seconds into a sortie before Calloway can call, if she was already waiting. */
export const WAITING = 40;
/** Days a ghost echo holds Calloway up, per mark, at every jump; the mark at which she cannot read your route. */
export const ECHO_DELAY = 0.5;
const ECHO_BLIND = 2;
/** The save's version: bump it and add a migration in meta/save.ts when the shape changes. */
export const VERSION = 32;
/** A breather has rock to mine at your own pace: with no wrecks to cut for Cyrite, a thin sky would be a trap. */
const QUIET_RICH = 0.16, QUIET_DENSITY = 1;
/** Who comes from ahead in a system the Voice or the Thren hold (the Gutter's crews everywhere else). */
export const AHEAD: Partial<Record<string, string[]>> = { voice: ['drone', 'probe', 'drone'], thren: ['mote', 'mote', 'weaver'] };
/** A Gutter raid adds this to the share of the pursuit from ahead. */
const RAID_AHEAD = 0.25;

/** How much tougher the hulls are at the Threshold than in Cerro, and how much more the jobs pay: the chart's depth sets both, so a ship that stays as it was falls behind and a ship that keeps growing keeps up. */
export const DEPTH = { threat: 8, pay: 2.5 } as const;

/** How far along the chart a system is, 0 in Cerro to 1 at the Threshold. */
export const depthOf = (c: Chart, id: string): number => Math.min(1, sysById(c, id).col / Math.max(1, colsOf(c) - 1));
/** The hull multiplier at a system (1 to `DEPTH.threat`). */
export const threatAt = (c: Chart, id: string): number => 1 + (DEPTH.threat - 1) * depthOf(c, id);
/** The multiplier on a job's pay at a system (1 to `DEPTH.pay`). */
export const bountyAt = (c: Chart, id: string): number => 1 + (DEPTH.pay - 1) * depthOf(c, id);

type JourneyEnd = 'through' | 'captured' | 'wrecked';

export interface Leg {
  system: string;
  name: string;
  day: number;
  /** Cyrite (the purse) aboard arriving, and leaving (after the jump); and the same for the drive tank's jump fluid (absent in a leg saved before the tank). */
  cyriteIn: number;
  cyriteOut: number;
  fuelIn?: number;
  fuelOut?: number;
  time: number;
  ended: 'jumped' | 'destroyed';
  cards: number;
  kills: number;
  combat?: number;
  calloway: boolean;
  score: number;
}

export interface Journey {
  version: number;
  seed: number;
  hardcore: boolean;
  /** The survival mode it was begun in (content/survival.ts): fixed for the journey, whatever the title shows later. */
  survival: SurvivalId;
  day: number;
  chart: Chart;
  /** Where the Wayward is, and where the plotted lane goes (null while the chart is open). */
  at: string;
  dest: string | null;
  /** Every system flown, in order: what Calloway follows. */
  trail: string[];
  hunt: Hunt;
  /** What Calloway knows of you (sim/calloway.ts). */
  calloway: Dossier;
  /** Every faction's notice of you, and the captains it has sent. */
  notice: Notice;
  /** What the ship carries into the next sortie. */
  carry: Carry;
  /** Wrecks so far, and jumps in a row without enough food. */
  wrecks: number;
  /** Wrecks in the region flown now: the mode's limit makes it a total loss (back to the gate). Starts again at each gate. */
  lost: number;
  hungry: number;
  /** Between sorties, plotting ('chart'); in a sortie ('sortie'); or done. */
  status: 'chart' | 'sortie' | 'over';
  end: JourneyEnd | null;
  /** Through the Threshold: the ending chosen (sim/endings.ts), or not yet. */
  ending?: EndingId | null;
  /** Flown on past the ending into the Expanse (sim/expanse.ts): where it stands. Absent in a journey that ended. */
  expanse?: ExpanseState;
  score: number;
  legs: Leg[];
  log: Array<{ day: number; text: string }>;
  /** A record for each gate crossed (sim/chapters.ts); absent on a journey saved before them. */
  chapters?: Chapter[];
  /** Draws from the journey's own generator, so a loaded journey carries on exactly. */
  rolls: number;
}

const rng = (j: Journey) => new Rng((j.seed * 7919 + ++j.rolls * 104729) >>> 0);

function startCarry(survival: SurvivalId = DEFAULT_SURVIVAL): Carry {
  const K = survivalOf(survival).voyage.start;
  return {
    // no tank since 28 November 2026: the start's Cyrite figure is the Arcade's (World.stock); the opening sets the Story's purse
    cyrite: 0, fuel: 0, supplies: K.supplies, plates: 99, levels: stockLevels(), refit: 0, techs: [], flags: [], standing: {}, jobs: [], seen: [], hush: HUSH,
  };
}

/** A new journey: the region laid out, the Breakout first. The old lane out of Cerro leads to one system of the next column. */
export function newJourney(seed: number, hardcore = false, set: RegionSet = 'three', survival: SurvivalId = DEFAULT_SURVIVAL, hubs = false): Journey {
  const V = survivalOf(survival).voyage;
  const chart = makeChart(seed, set, V.breathers);
  // the mode's fuel economy is written into the lanes once, so everything that reads a lane's Cyrite (the chart, the planner, the save) agrees
  if (V.jump !== 1) {
    chart.fuel = V.jump;
    for (const r of chart.routes) r.cyrite = Math.max(1, Math.round(r.cyrite * V.jump));
  }
  dealSituations(chart, seed);
  composeChart(chart, seed);
  const carry = startCarry(survival);
  if (set === 'road') carry.flags.push(ON_ROAD);
  if (set === 'road' && hubs) { carry.flags.push(HUBS_FLAG); linkHubs(chart); }
  const j: Journey = {
    version: VERSION, seed, hardcore, survival: survivalOf(survival).id, day: 0, chart, at: chart.home, dest: null, trail: [chart.home], hunt: newHunt(), calloway: newDossier(), notice: newNotice(), carry,
    wrecks: 0, lost: 0, hungry: 0, status: 'sortie', end: null, score: 0, legs: [], log: [], rolls: 0,
  };
  const out = lanesFrom(chart, chart.home);
  j.dest = out[rng(j).int(out.length)]!.to.id;
  note(j, t('Breakout · the Kellern yards are locked down'));
  return j;
}

/**
 * A `?hubs` journey (content/hubs.ts): the stops a hub folds in are skipped, so the road needs a lane past them: in each region with
 * a hub, from the stop before the first one skipped (the gate behind, past the Reach) to the next one kept (the same days and
 * Cyrite as the lane it replaces).
 */
function linkHubs(c: Chart, at?: string): void {
  for (const region of foldedRegions(c)) {
    const stops = c.systems.filter((s) => regionOf(s) === region && s.kind !== 'home' && s.kind !== 'gate' && s.kind !== 'edge').sort((a, b) => a.col - b.col);
    const line = [...(region > 0 ? [gateOf(c, region - 1)] : []), ...stops, gateOf(c, region)];
    let from: StarSystem | null = null;
    for (const s of line) {
      // (a stop folded in since she arrived keeps her where she is: the lane on starts from it)
      if (ABSORBED.has(s.name) && s.id !== at) continue;
      if (from && !routeBetween(c, from.id, s.id)) {
        const like = c.routes.find((r) => r.a === from!.id || r.b === from!.id);
        c.routes.push({ a: from.id, b: s.id, cyrite: like?.cyrite ?? JUMP_COST, days: like?.days ?? 1 });
      }
      from = s;
    }
  }
}

/**
 * A road journey from before the hubs were the story (owner, 5 December 2026: one story, no alternative) takes them up from here:
 * the stops a hub folds in are skipped from now on, and the hubs ahead play as hubs. Where she is now stays as it is.
 */
export function joinHubs(j: Journey): void {
  if (j.chart.regionSet !== 'road') return;
  if (!hubsOn(j)) j.carry.flags.push(HUBS_FLAG);
  // every load: a hub built since the save was made folds its stops in too, so its lanes are laid now (idempotent)
  linkHubs(j.chart, j.at);
}

/** The regions of the road that have a hub system (content/hubs.ts). */
export function hubRegions(c: Chart): Set<number> {
  const out = new Set<number>();
  for (const s of c.systems) { const k = scriptKey(c, s); if (k && HUBS[k] && s.kind !== 'gate' && s.kind !== 'edge') out.add(regionOf(s)); }
  return out;
}

/** Regions whose stops a hub folds in: those with a hub, and those folded whole into a neighbour's (the Free Ports into the Yards'). */
function foldedRegions(c: Chart): Set<number> {
  const out = hubRegions(c);
  const regions = new Set(c.systems.filter((s) => s.kind !== 'home' && s.kind !== 'gate' && s.kind !== 'edge').map(regionOf));
  for (const r of regions) {
    const stops = c.systems.filter((s) => regionOf(s) === r && s.kind !== 'home' && s.kind !== 'gate' && s.kind !== 'edge');
    if (stops.length && stops.every((s) => ABSORBED.has(s.name))) out.add(r);
  }
  return out;
}

/** Whether a journey plays the hub systems (`?hubs`). */
export const hubsOn = (j: Pick<Journey, 'carry'>): boolean => j.carry.flags.includes(HUBS_FLAG);

const note = (j: Journey, text: string) => { j.log.push({ day: Math.round(j.day * 10) / 10, text }); };

/** The system the Wayward is in. */
export const here = (j: Journey): StarSystem => sysById(j.chart, j.at);

/** What the world needs to fly the current system. */
/** The road's columns that are safe: the audit dock's system and Northfold. */
const SAFE_COLS = 2;

/** How a road job ended, by the flag it left (sim/stage.ts thread), or null while it is still to be done. */
const ENDINGS = ['won', 'lost', 'declined', 'ignored'] as const;
const jobEnding = (id: string, flags: readonly string[]): SitResult | null => ENDINGS.find((r) => flags.includes(`job_${id}_${r}`)) ?? null;

/** What goes on in a system now. A job she has done, or turned down, is not dealt again when the game was closed before she left (25 December 2026). */
const situationNow = (j: Journey, id: string) => { const q = liveSituation(j.chart, id); return q && jobEnding(q.id, j.carry.flags) ? null : q; };

export function sortieDef(j: Journey): SortieDef {
  if (j.expanse) return expanseDef(j);
  const s = here(j);
  const notice = pressure(j.notice, j.day);
  // no checkpoint at Cerro's gate: the registry meets Juno beyond it (docs/ONBOARDING.md), and the run to the gate is a chase
  if (s.kind === 'home') return { ...HOME, blockade: false, survival: j.survival, jumpCost: Math.max(1, Math.round(HOME.jumpCost * (j.chart.fuel ?? 1))), system: s.id, dest: j.dest ? sysById(j.chart, j.dest).name : HOME.dest, behind: Infinity, notice, story: dueBeat(j) };
  const t = SYSTEMS[s.kind];
  const net = netted(j.chart, s.id);
  const route = j.dest ? routeBetween(j.chart, s.id, j.dest) : null;
  // Calloway: here already (she calls once you are clear of the arrival), or due in so many days of lingering
  const until = daysUntil(j.hunt, j.chart, j.trail);
  // the jump to the Threshold: she is not behind you, she is waiting at the Jump Gate
  const finale = j.dest === j.chart.edge;
  const offer = offerFor(j.calloway, { day: j.day, behind: behind(j.hunt, j.trail), caught: j.hunt.caught, flown: j.trail.length - 1, flags: j.carry.flags, hurt: j.carry.plates <= 2, netted: net });
  const p = placeAt(j.chart, s.id), pd = p && PLACES[p.id];
  // further out the Custody is far from home, and whoever holds the system comes at you from ahead
  const R = regionDef(j.chart, regionOf(s)) ?? regionsOf(j.chart)[0]!, raid = raided(j.chart, s.id);
  // a breather is quiet unless the Net has reached it: a blockade is not a rest
  const quiet = !!s.quiet && !net;
  // what the flags from earlier choices change here (content/consequences.ts)
  const at = { holder: s.holder, here: presence(j.chart, s.id), port: !!s.port };
  const echo = shift(j.carry.flags, at);
  // the long journey: she meets you once a region
  const met = !!R.calloway && !!j.hunt.met?.includes(regionOf(s));
  const ahead = (net ? t.gutter * 0.5 : t.gutter) * R.ahead + (raid ? RAID_AHEAD : 0) + echo.ahead;
  const quoted = s.port ? pricesAt(j.chart, s.id)! : null;
  // a copy: the chart's own prices are not the flags' to change
  const prices = quoted && { ...quoted, plate: Math.round(quoted.plate * echo.plates) };
  const def: SortieDef = {
    survival: j.survival, threat: threatAt(j.chart, s.id), pay: bountyAt(j.chart, s.id), system: s.id, region: tierOf(j.chart, regionOf(s)), sky: R.sky, name: s.name, kind: s.kind, dest: j.dest ? sysById(j.chart, j.dest).name : 'nowhere', jumpCost: route?.cyrite ?? JUMP_COST, lane: s.lane,
    port: prices ? { name: s.port!.name, prices } : null,
    holder: s.holder,
    heat: Math.max(0, Math.min(0.6, t.heat + (net ? 0.25 : 0) + echo.heat)), heatRate: t.heatRate * (net ? 1.3 : R.heatRate),
    rich: quiet ? Math.max(QUIET_RICH, t.rich * (0.6 + s.cyrite * 0.8)) : t.rich * (0.6 + s.cyrite * 0.8), density: quiet ? Math.max(QUIET_DENSITY, t.density) : t.density, gutter: Math.min(0.8, ahead + notice.gutter), calls: t.calls, pace: t.pace, quiet,
    ahead: raid ? undefined : AHEAD[s.holder], thren: threnAt(j.chart, s.id), here: presence(j.chart, s.id),
    blockade: net, netted: net, calloway: finale || quiet || met ? Infinity : until <= 0 ? WAITING : until * DAY, behind: behind(j.hunt, j.trail), home: false, notice,
    place: pd ? { name: pd.name, text: pd.text, plays: pd.plays, id: pd.id } : null,
    exp: expOf(j.chart, s.id, j.seed),
    rules: PROFILES[longIndex(j.chart, regionOf(s))]?.rules,
    nemesis: nemesis(j.calloway, j.hunt, { finale, offer: quiet ? null : offer, flags: j.carry.flags, was: j.hunt.hunch && j.trail.length > 1 ? hunchOf(j.chart, j.trail.slice(0, -1), j.carry.flags) : undefined }),
    story: quiet ? null : dueBeat(j),
    situation: situationNow(j, s.id)?.id ?? null,
    script: scriptKey(j.chart, s),
  };
  // on the road her offers are the stops' own (content/script/): one a leg at most, never dealt by the sortie
  const leg = legOf(j.chart, s);
  if (leg >= 0) def.nemesis = { ...def.nemesis, offer: null };
  // ...and nobody turns up there by chance: Calloway meets her four times, each a scene of its own (sim/patience.ts), and a captain with her name on
  // file comes to a big system when Wanted brings them (below), never to a short one, which is one scene and the way out (1 January 2027)
  if (leg >= 0) { def.calloway = Infinity; def.notice = { ...def.notice, captain: null }; }
  // (a stop whose scene needs the room says how long its lane is)
  def.lane = (leg >= 0 ? stopAt(j.chart, s)?.lane : undefined) ?? def.lane;
  // a road gate: an arrival at a Warden relay, and what holds the gate there (content/script/arrivals.ts)
  if (leg >= 0 && (s.kind === 'gate' || s.kind === 'edge')) {
    def.relay = true;
    const check = gateCheck(def.script, j.carry.flags);
    if (check) { def.blockade = true; def.checkpoint = check; }
    if (patrolWaits(def.script, j.carry.flags)) def.standoff = true;
  }
  // every stop on the road has its own scene at its gate, so the Net's own checkpoint (a card, then a capital ship) is not dealt on top of it.
  // It only ever reached the first three systems past Cerro, where a wreck had cost her the days: a capital at Ringhold's gate against a ship
  // with nothing fitted, between Ilse's order and the Sentinel's questions at Halden's Reach, over Sam's goodbye at the Narrows (docs/ROAD.md,
  // 25 December 2026). The Net still starts a system hotter.
  if (leg >= 0 && !def.checkpoint) def.blockade = false;
  // the Reach: a relay she wakes by each gate, some with a twist (content/road.ts REACH_RELAYS)
  // ...and the legs' past the Narrows (LEG_RELAYS): a stop that gains a relay, or a gate's relay that gains a twist
  const reach = leg >= 0 && def.script ? REACH_RELAYS[def.script] ?? LEG_RELAYS[def.script] : undefined;
  if (reach) { def.relay = true; if (reach.twist) def.twist = reach.twist; }
  // the last gate is the story's alone (sim/gathering.ts): no storm, well or anybody's trouble on the way to it
  if (def.twist === 'threshold') { def.place = null; def.situation = null; }
  // the leg's chase (content/road.ts LEG_CHASES): one pressure stop a leg is hunted, two in the Belt (Val sold her heading)
  // (not in a hub: its own chase grows with time, and a leg's chase on top of it would come at once and never stop; Hollowforge is both)
  const chase = leg >= 0 && !hubOf(def.script, j.carry.flags) ? chaseAt(def.script, j.carry.flags) : null;
  if (chase) {
    def.pace = { first: chase.first, calm: chase.calm };
    def.heat = Math.max(def.heat, chase.heat);
    def.gutter = Math.max(def.gutter, chase.ahead);
    def.ahead = [...chase.who];
    // and the drive takes longer: the gate is reached with them on your tail
    def.spool = SPOOL * SPOOL_HUNTED;
    // a cordon (sim/cordon.ts): the chase waits until it sees her
    if (chase.cordon) { def.cordon = { ...chase.cordon }; def.pace = { first: 1e9, calm: chase.calm }; }
  }
  // a hub system (content/hubs.ts): wide, its old stops as places off the line, a chase that grows the longer she stays
  const hub = leg >= 0 ? hubOf(def.script, j.carry.flags) : undefined;
  if (hub) {
    def.hub = hub;
    def.lane = hub.lane;
    def.pace = { first: hub.chase.first, calm: hub.chase.calm };
    def.ahead = [...hub.chase.who];
    def.heatRate = hub.chase.heatRate;
    // whoever Custody would send, if Wanted runs up that far (content/hubs.ts HubClock `captain`): World.stepClocks sets the time
    const due = captainDue(j.notice, 'custody', j.day);
    def.notice = { ...def.notice, captain: due && { ...due, at: Infinity } };
    def.density = def.density * hub.field.density;
    // the hub's Thren rule, not its stop's: a stop's was set for a short flight, and a hub is flown for many minutes (the Last Lanes'
    // stops are Thren country, 0.44, and its swarms came every two minutes)
    if (hub.thren !== undefined) def.thren = hub.thren;
    // each place's old stop keeps its job, met in person when she flies into the place (owner, 4 December 2026)
    const jobs: Record<string, { at: string; sit: string }> = {};
    for (const a of hub.areas) {
      const old = j.chart.systems.find((x) => scriptKey(j.chart, x) === a.script);
      const sit = old && !a.sight && situationNow(j, old.id);
      if (old && sit) jobs[a.script] = { at: old.id, sit: sit.id };
    }
    // an old stop folded in with no place of its own keeps its job too (fresh review, 18 December 2026: Northfold, Wake and Breakwater's
    // jobs were never met): the first rings on arrival if the hub has none of its own, the rest go to places that have none
    const orphans = hub.absorbed
      .map((name) => j.chart.systems.find((x) => x.name === name))
      .filter((x): x is StarSystem => !!x && !hub.areas.some((a) => a.script === scriptKey(j.chart, x)))
      .map((x) => ({ at: x.id, sit: situationNow(j, x.id)?.id }))
      .filter((o): o is { at: string; sit: string } => !!o.sit);
    if (!def.situation && orphans.length) def.arrivalJob = orphans.shift();
    for (const a of hub.areas) if (!a.at && !a.sight && !jobs[a.script] && orphans.length) jobs[a.script] = orphans.shift()!;
    if (orphans.length) def.laterJobs = orphans;
    def.areaJobs = jobs;
    // a hub whose own stop has no port takes the port of the place it folds in as its dock (the Belt: the Scrap Exchange)
    const dock = hub.areas.find((a) => a.at === 'port');
    const from = !def.port && dock ? j.chart.systems.find((x) => scriptKey(j.chart, x) === dock.script && x.port) : undefined;
    const fp = from && pricesAt(j.chart, from.id);
    if (from && fp) def.port = { name: dock!.name, prices: { ...fp } };
  }
  // her own line for the place, for the title card (content/log.ts)
  def.log = leg >= 0 ? JUNO_LOG[def.script ?? ''] ?? null : null;
  // what she got away from on the last jump, for the title card
  def.escaped = j.carry.flags.includes(ESCAPED_CALLOWAY) ? ESCAPED_LINES.calloway : j.carry.flags.includes(ESCAPED_CHASE) ? ESCAPED_LINES.chase : null;
  // set adrift here a moment ago: the gate is not dead ahead any more
  const last = j.legs[j.legs.length - 1];
  if (j.chart.regionSet === 'road' && last?.ended === 'destroyed' && last.system === s.id) def.off = (j.lost % 2 ? 1 : -1) * (0.25 + 0.1 * (j.lost % 3));
  // the road's first two systems are safe: no raiders, no chance fights; only lingering draws the police (owner, 26 October 2026)
  if (leg === 0 && s.col <= SAFE_COLS) { def.safe = true; def.gutter = 0; def.pace = { first: Math.max(def.pace?.first ?? 0, 150), calm: Math.max(def.pace?.calm ?? 0, 30) }; def.heatRate = Math.min(def.heatRate, 0.7); }
  // the first system past Cerro is its own level (sim/postjump.ts)
  return j.trail.length === 2 ? postJump(def) : def;
}

/** The leg's chase at a stop, if it is hunted and not shaken (docs/ROAD.md, The chases). */
/** Flags that carry, for one jump, what she got away from (sim/journey.ts endSortie sets them, sortieDef reads them). */
export const ESCAPED_CALLOWAY = 'run_escaped_calloway';
export const ESCAPED_CHASE = 'run_escaped_chase';
/** The arrival title card's line after an escape (t() keys). */
export const ESCAPED_LINES = { calloway: 'Lost the Patience · she is a system behind', chase: 'Shook them off · the hunt is a jump behind' } as const;

export function chaseAt(script: string | undefined, flags: readonly string[]): LegChase | null {
  const c = script ? LEG_CHASES[script] : undefined;
  if (!c) return null;
  return (c.shaken ?? []).some((f) => flags.includes(f)) ? null : c;
}
/** The Belt chase is shaken if Val was paid to forget the heading, or her channel was jammed. */
const chaseShaken = (has: (f: string) => boolean) => has('vell_paid') || has('vell_exposed');
/** Whether a Belt stop is chased (Kiln, Tarik's Lamps): kept for the Belt's own tests. */
export const beltChased = (script: string | undefined, flags: readonly string[]): boolean =>
  !!script && (script === 'b_kiln' || script === 'b_tarik') && !!chaseAt(script, flags);

/**
 * The card that holds a road gate, if any (content/story.ts): Ashgrove at the Rift (the Narrows is a scene of its own, sim/narrows.ts), the CCV
 * Vigilance at the Breaker, and Calloway's damping field at the Tollgate. Who comes if one turns bad: content/legs.ts GATE_SHIPS. The Threshold's is
 * her last meeting (sim/calloway.ts), dealt as before. The Scrapgate has no card: patrolWaits, below.
 */
export function gateCheck(script: string | undefined, flags: readonly string[]): string | null {
  const has = (f: string) => flags.includes(f);
  switch (script) {
    case 'rift': return 'rift_checkpoint';
    case 'breaker': return has('strike_held') ? null : 'breaker_lockdown';
    case 'tollgate': return 'story_tollgate';
    default: return null;
  }
}
/** Three patrol ships wait across the way to the Scrapgate, and she answers them with the ship (sim/standoff.ts): unless Val, who sold them her heading on the older chart, was paid or jammed. */
export const patrolWaits = (script: string | undefined, flags: readonly string[]): boolean => script === 'scrapgate' && !chaseShaken((f) => flags.includes(f));

/** The lanes on offer from here, with what each costs and what is known at the other end. */
export function options(j: Journey) {
  // never back to Cerro (the yards are the Continuance's), nor back through a gate
  return lanesFrom(j.chart, j.at).filter(({ to }) => onward(j, to)).map(({ to, route }) => ({
    to, route, fuel: route.cyrite + weightFuel(j.carry.levels), supplies: route.days * RATION + survivalOf(j.survival).voyage.wear, netted: j.chart.seenNet.includes(to.id),
    /** Calloway was last seen there (as far as you know). */
    shadow: j.trail[j.hunt.seenIdx] === to.id,
    /** The place there, as far as you know. */
    place: placeAt(j.chart, to.id),
    /** What is going on there, in a few words, as far as you know. */
    scene: situationLine(j.chart, to.id),
  }));
}

/**
 * The first jump out of Cerro has no choice, so it has no chart: called as the ship lands in the first system beyond (the
 * trail is Cerro and here), it plots the next lane at once. Returns whether it did. Every later jump is the player's to plot.
 */
export function autoCourse(j: Journey): boolean {
  if (j.status !== 'chart' || j.trail.length !== 2) return false;
  const o = options(j)[0];
  return !!o && plot(j, o.to.id);
}

/** A lane you may take from here: not to Cerro, and never back through a gate (from one, only on into the region beyond). */
function onward(j: Journey, to: StarSystem): boolean {
  if (to.kind === 'home') return false;
  const s = here(j);
  // a hub journey skips the stops its hubs fold in, and takes the lane past them (linkHubs)
  if (hubsOn(j)) {
    if (ABSORBED.has(to.name)) return false;
    if (regionOf(to) === regionOf(s) && s.kind !== 'gate' && hubRegions(j.chart).has(regionOf(s))) return to.col > s.col;
  }
  // on the road, never past a stop: a lane that skips one (an old save's shortcut) is not taken
  if (roadRegion(j.chart, regionOf(s)) && regionOf(to) === regionOf(s) && to.col > s.col + 1) return false;
  // and never back along the chart: the way is on
  return to.col >= s.col && (s.kind === 'gate' ? regionOf(to) > regionOf(s) : regionOf(to) >= regionOf(s));
}

/** Plot the next jump. False if there is no lane there from here. */
export function plot(j: Journey, to: string): boolean {
  if (j.status !== 'chart' || !routeBetween(j.chart, j.at, to) || !onward(j, sysById(j.chart, to))) return false;
  j.dest = to;
  j.status = 'sortie';
  return true;
}

/**
 * At a port, plot again: the lane out of here can change while you are
 * docked, with what the dockmaster told you in mind. The world needs the
 * new destination and its Cyrite (World.replot). False if not docked at a
 * port here, or there is no such lane.
 */
export function replot(j: Journey, to: string): { dest: string; jumpCost: number } | false {
  const s = here(j);
  if (j.status !== 'sortie' || !s.port || s.kind === 'home' || !routeBetween(j.chart, s.id, to) || !onward(j, sysById(j.chart, to))) return false;
  const route = routeBetween(j.chart, s.id, to);
  if (!route) return false;
  if (to !== j.dest) note(j, t('New course: {name}', { name: sysById(j.chart, to).name }));
  j.dest = to;
  return { dest: sysById(j.chart, to).name, jumpCost: route.cyrite };
}

/** News bought (the dockmaster, a Drift fleet): the Net's edge as it is now, and where she is. */
export function hearNews(j: Journey): void {
  j.chart.seenNet = j.chart.systems.filter((x) => netted(j.chart, x.id)).map((x) => x.id);
  sight(j, true);
}

/**
 * Time passes: the Net spreads, Calloway moves, the factions go about
 * their business. Returns the systems the Net took; what the factions did
 * within sight goes into `heard`.
 */
function pass(j: Journey, days: number, heard: string[] = []): string[] {
  j.day += days;
  huntOn(j.hunt, j.chart, j.trail, days);
  cool(j.notice, days);
  // the Net moves once you are out of Cerro: it is the Continuance answering the escape
  if (j.trail.length < 2) return [];
  const fell = spreadNet(j.chart, days * survivalOf(j.survival).voyage.net, rng(j));
  // the Thren follow the Cyrite: in a lane, to where it is going (the Wayward is already set down there)
  const at = j.at;
  for (const n of stepScatter(j.chart, days, rng(j), { at, cyrite: j.carry.cyrite, tank: THREN_CYRITE })) {
    if (jumps(j.chart, at, n.id) > SIGHT) continue;
    note(j, n.text);
    heard.push(n.text);
  }
  return fell;
}

/** Where Calloway is believed to be: seen exactly when she is close, the news is fresh, or the sensors catch her. */
function sight(j: Journey, sure: boolean): void {
  if (sure || behind(j.hunt, j.trail) <= 1 || rng(j).next() < sensors(j.carry.levels) * 0.5) {
    j.hunt.seenIdx = j.hunt.idx;
    j.hunt.seenDay = j.day;
  }
}

/** Cyrite found between systems, into the purse: there is no tank to fill first (jump fluid left play on 28 November 2026). */
function bank(c: Carry, n: number): void {
  c.cyrite = Math.min(holdMax(c.flags), c.cyrite + Math.max(0, n));
}

/**
 * The place in `s` was dealt with: mark it and pay it, into the carry `c`.
 * A new lane opens from `from` (where the Wayward goes next, so it can be
 * used). Returns lines for the panel.
 */
function claim(j: Journey, s: StarSystem, c: Carry, from: string): string[] {
  const p = j.chart.places[s.id];
  if (!p || p.done) return [];
  p.done = true;
  const d = PLACES[p.id];
  const head = d.reward === 'unknown' ? `${t(d.name)} · ${t(d.done)}: ${t(REWARD_WORD[p.reward])}` : `${t(d.name)} · ${t(d.done)}`;
  const lines = [head];
  switch (p.reward) {
    case 'cyrite': bank(c, PLACE_CYRITE); lines.push(`+${PLACE_CYRITE} Cyrite`); break;
    case 'parts': c.supplies = Math.min(SUPPLIES_MAX, c.supplies + PLACE_PARTS); bank(c, cy(PLACE_KRAIL)); lines.push(t('+{n} supplies · +{k} Cyrite', { n: PLACE_PARTS, k: cy(PLACE_KRAIL) })); break;
    case 'cover': j.hunt.delay += PLACE_COVER; lines.push(t('Calloway loses your trail for a while')); break;
    case 'shortcut': {
      // the road is one gate out of each stop: a new lane would skip a stop and its job, so it pays as a find
      if (roadRegion(j.chart, regionOf(s))) { bank(c, PLACE_CYRITE); lines.push(`+${PLACE_CYRITE} Cyrite`); break; }
      const to = openShortcut(j.chart, from);
      lines.push(to ? t('New gate: {a} to {b}', { a: sysById(j.chart, from).name, b: to.name }) : t('The gate it showed leads nowhere new'));
      break;
    }
    case 'favour': bank(c, cy(PLACE_CHITS)); lines.push(t('+{n} Cyrite · favours owed', { n: cy(PLACE_CHITS) })); break;
    case 'info': hearNews(j); sightPlaces(j.chart, s.id, 3); lines.push(t('How far Custody’s got, and what’s within three jumps')); break;
    case 'danger':
      c.supplies = Math.min(SUPPLIES_MAX, c.supplies + PLACE_PARTS); bank(c, cy(PLACE_KRAIL * 2));
      huntOn(j.hunt, j.chart, j.trail, DANGER_DAYS);
      lines.push(t('+{n} supplies · +{k} Cyrite', { n: PLACE_PARTS, k: cy(PLACE_KRAIL * 2) }), t('Word gets out · Calloway gains a day'));
      break;
  }
  note(j, head);
  return lines;
}

export interface Outcome {
  /** 'lost' is made by the app from a 'wrecked' that can be flown again: the region from its gate. */
  kind: 'jumped' | 'adrift' | 'lost' | 'held' | JourneyEnd;
  /** What happened, in lines for the panel. */
  lines: string[];
}

/**
 * The tug puts the Wayward down in another system of the region: a new one if any is left, and one the Net
 * does not hold. Not the Cerro yards, a gate or the Threshold. The lane out is plotted for her, as at the start.
 */
function driftTo(j: Journey, from: StarSystem): StarSystem {
  const region = viewOf(j.chart, from.id);
  // on the road there is nowhere else to be towed: she stays in the system, a little off her course (sortieDef)
  if (legOf(j.chart, from) >= 0) return from;
  const pool = j.chart.systems.filter((x) => x.id !== from.id && viewOf(j.chart, x.id) === region && x.kind !== 'home' && x.kind !== 'gate' && x.kind !== 'edge' && !netted(j.chart, x.id));
  const fresh = pool.filter((x) => !j.chart.visited.includes(x.id));
  const pick = fresh.length ? fresh : pool.length ? pool : [from];
  const to = pick[rng(j).int(pick.length)]!;
  j.at = to.id;
  j.trail.push(to.id);
  arrive(j.chart, to.id, j.day);
  const out = lanesFrom(j.chart, to.id);
  j.dest = out[rng(j).int(out.length)]!.to.id;
  return to;
}

/** Days a capture costs: questions aboard the Patience. */
const HELD_DAYS = 1;

/** A wreck with Calloway in the system: a capture, or on the long chart with the region's chance. */
function captureRoll(j: Journey, s: StarSystem): boolean {
  const risk = regionDef(j.chart, regionOf(s))?.calloway?.risk;
  return risk === undefined || rng(j).next() < risk;
}

/** A sortie is over: fold its result into the journey. */
export function endSortie(j: Journey, res: SortieResult): Outcome {
  if (j.expanse) return endExpanse(j, res);
  const lines: string[] = [];
  const s = here(j);
  const cyriteIn = j.carry.cyrite, fuelIn = j.carry.fuel;
  j.score += res.run.score;
  // the sortie's own consequences: a held-up hunter, a system that will hold out
  if (res.huntDelay > 0) j.hunt.delay += res.huntDelay;
  else if (res.huntDelay < 0) huntOn(j.hunt, j.chart, j.trail, -res.huntDelay);
  if (res.stall > 0 && !netted(j.chart, s.id)) j.chart.stall[s.id] = (j.chart.stall[s.id] ?? 0) + res.stall;
  else if (res.stall < 0) pushNet(j.chart, s.id, -res.stall);
  if (res.calloway) { j.hunt.caught++; (j.hunt.met ??= []).push(regionOf(s)); }
  // what she got away from, said on the next arrival's title card (sortieDef reads it back)
  {
    const f = res.carry.flags;
    for (const k of [ESCAPED_CALLOWAY, ESCAPED_CHASE]) { const i = f.indexOf(k); if (i >= 0) f.splice(i, 1); }
    if (res.ended === 'jumped' && !res.callowayBeaten) {
      if (res.calloway) f.push(ESCAPED_CALLOWAY);
      else if (legOf(j.chart, s) >= 0 && chaseAt(scriptKey(j.chart, s), f)) f.push(ESCAPED_CHASE);
    }
  }
  if (res.callowayBeaten) { j.hunt.beaten++; j.hunt.delay += BEATEN_DELAY; lines.push(t('Calloway’s ship is crippled · {n} days of repairs', { n: BEATEN_DELAY })); }
  // the system's place, dealt with: it pays now, and any new lane opens from where you go next
  if (res.place) lines.push(...claim(j, s, res.carry, res.ended === 'jumped' && j.dest ? j.dest : s.id));
  // the system's situation, met: what it did to the chart and the hunt (with any job done here before the game was closed and opened again)
  const before = Object.entries(j.chart.situations ?? {}).flatMap(([id, q]) => { const r = q.done ? null : jobEnding(q.id, res.carry.flags); return r ? [{ id, result: r }] : []; });
  const now = [...(res.situations ?? []), res.situation];
  for (const met of [...now, ...before.filter((x) => !now.some((m) => m?.id === x.id))]) {
    if (!met) continue;
    const flag = (f: string) => { if (!res.carry.flags.includes(f)) res.carry.flags.push(f); };
    const hunt = (d: number) => { if (d > 0) j.hunt.delay += d; else if (d < 0) huntOn(j.hunt, j.chart, j.trail, -d); };
    const known = new Set(Object.keys(j.chart.situations ?? {}));
    lines.push(...settle(j.chart, met.id, met.result, { at: s.id, day: j.day, flag, hunt }));
    // a follow-up situation turned up further on: its system gets the sky that fits it
    for (const id of Object.keys(j.chart.situations ?? {})) if (!known.has(id)) composeChart(j.chart, j.seed, id);
  }
  const flags = new Set(res.carry.flags);
  const news = flags.delete('news');
  flags.delete('calloway_beaten');
  res.carry.flags = [...flags];
  // the factions take note of what you broke and what you said; a captain remembers how it went
  const marked = noticeFromRun(res.run);
  for (const [f, v] of Object.entries(res.notice ?? {}) as Array<[Faction, number]>) marked[f] = (marked[f] ?? 0) + v;
  const heard: string[] = [];
  // Calloway studies what you did: her own people killed after you gave your word, the tricks, the truths, the offers
  const killed = noticeFromRun(res.run);
  heard.push(...study(j.calloway, res.run.cards, (killed.custody ?? 0) > 0 || (killed.office ?? 0) > 0, j.day));
  if (res.captain) heard.push(...remember(j.notice, res.captain.id, res.captain.report, j.day, res.carry.standing, rng(j)));
  for (const [f, v] of Object.entries(marked) as Array<[Faction, number]>) heard.push(...raise(j.notice, f, v, res.carry.standing));
  for (const h of heard) note(j, h);
  lines.push(...heard);
  const fell = pass(j, res.time / DAY, lines);
  const leg: Leg = {
    system: s.id, name: s.name, day: Math.round(j.day * 10) / 10, cyriteIn, cyriteOut: res.carry.cyrite, fuelIn, fuelOut: res.carry.fuel, time: Math.round(res.time), ended: res.ended,
    cards: res.run.cards.length, kills: res.run.kills, calloway: res.calloway, score: res.run.score,
  };
  j.legs.push(leg);

  if (res.ended === 'destroyed') {
    j.wrecks++;
    j.lost = (j.lost ?? 0) + 1;
    // a wreck with her in the system is a capture (on the long chart, with the region's risk)
    const V = survivalOf(j.survival).voyage;
    const road = legOf(j.chart, s) >= 0;
    // at the road's last gate a wreck is a wreck, whoever's guns did it: the Drift have come to watch, and they tow her clear. It used to end
    // the journey and take the save, on the first loss, where the title promises the region again (25 December 2026)
    const last = road && !j.hardcore && j.dest === j.chart.edge;
    const taken = res.calloway && !last && captureRoll(j, s);
    // on the road a capture is a scene, not the end (content/capture.ts): she is let go back into the same system
    if (taken && !j.hardcore && road) {
      j.lost = Math.max(0, j.lost - 1);
      const c = res.carry;
      j.carry = { ...c, plates: 2, stock: { shield: 0, yield: 0 }, flags: [...c.flags.filter((f) => f !== HELD_FLAG), HELD_FLAG] };
      pass(j, HELD_DAYS);
      note(j, t('Held on Calloway’s ship in {name} · let go', { name: s.name }));
      j.status = 'sortie';
      return { kind: 'held', lines: [t('Calloway’s boarders cut through the airlock.'), t('She doesn’t take you in. She wants to see where you go.')] };
    }
    if (j.hardcore || j.lost >= V.wrecks || taken) {
      j.status = 'over';
      j.end = taken ? 'captured' : 'wrecked';
      j.carry = res.carry;
      note(j, t(taken ? 'Taken by Calloway in {name}' : 'The Wayward breaks up in {name}', { name: s.name }));
      return { kind: j.end, lines: [t(taken ? 'Calloway’s boarders cut through the airlock.' : 'The Wayward is beyond saving.')] };
    }
    // adrift: a Drift tug tows her to another system of the region. The fee is some of everything you carry.
    const c = res.carry;
    j.carry = { ...c, supplies: Math.max(3, Math.floor(c.supplies * V.kept)), cyrite: Math.floor(c.cyrite * V.kept), fuel: Math.floor(c.fuel * V.kept), plates: 2, stock: { shield: 0, yield: 0 } };
    pass(j, ADRIFT);
    const to = driftTo(j, s);
    const stay = to.id === s.id;
    note(j, stay ? t('Wrecked in {name} · set going again', { name: s.name }) : t('Wrecked in {name} · towed to {to}', { name: s.name, to: to.name }));
    lines.push(last ? t('The Drift pulled you out from under the Patience’s guns and got you going again.') : stay ? t('A Drift tug found you and got you going again, a little off course.') : t('A Drift tug found you and towed you to {to}.', { to: to.name }), t(V.kept > 0.5 ? 'The fee: a quarter of your Cyrite and supplies.' : 'The fee: half your Cyrite and supplies.'), t('Wrecks left in this region · {n}', { n: V.wrecks - j.lost }));
    j.status = 'sortie';
    return { kind: 'adrift', lines };
  }

  // jumped: the lane takes days, and the drive wears
  const to = j.dest!;
  const route = routeBetween(j.chart, s.id, to);
  const days = route?.days ?? 1;
  const c = { ...res.carry };
  const eat = days * RATION + survivalOf(j.survival).voyage.wear;
  let penalty = 0;
  if (c.supplies >= eat) { c.supplies -= eat; j.hungry = 0; }
  else { c.supplies = 0; j.hungry++; penalty++; lines.push(t('Out of supplies between gates · a plate down')); }
  c.plates = Math.max(1, c.plates - penalty);
  j.carry = c;
  j.at = to;
  j.dest = null;
  j.trail.push(to);
  // out of a gate, into the next region: she starts it close behind, not with the last one's debt
  if (s.kind === 'gate' && regionDef(j.chart, regionOf(s))?.calloway) crossGate(j.hunt, j.trail);
  // she crosses after you: the lane's days count on her trail too
  fell.push(...pass(j, days, lines));
  arrive(j.chart, to, j.day);
  if (news) {
    hearNews(j);
    lines.push(t('Your news: how far Custody’s got, and the Governor’s last port'));
  } else sight(j, false);
  leg.cyriteOut = c.cyrite;
  leg.fuelOut = c.fuel;
  const there = sysById(j.chart, to);
  note(j, t('Jumped to {name}', { name: there.name }));
  for (const id of fell) if (j.chart.seenNet.includes(id)) lines.push(t('Custody has taken {name}', { name: sysById(j.chart, id).name }));
  const place = placeAt(j.chart, to);
  if (place && there.kind !== 'edge') lines.push(`${t('{name} here', { name: t(PLACES[place.id].name) })} · ${t(PLACES[place.id].blurb)}`);
  // through a gate: a new region
  if (there.kind === 'gate') { openChapter(j, viewOf(j.chart, to)); const R = regionDef(j.chart, viewOf(j.chart, to)); if (R) { lines.unshift(`${t(R.name)} · ${t(R.blurb)}`); note(j, t('Through {gate} into {region}', { gate: there.name, region: t(R.name) })); } }
  // a new act: out of Cerro, the Run; into the Hollows, the Choice
  const turn = j.trail.length === 2 ? ACTS[1] : there.kind === 'gate' && tierOf(j.chart, viewOf(j.chart, to)) === CHOICE_REGION && tierOf(j.chart, regionOf(there)) < CHOICE_REGION ? ACTS[2] : null;
  if (turn) { lines.unshift(actLine(turn)); note(j, actLine(turn)); }
  lines.push(...arrival(c.flags, { holder: there.holder, here: presence(j.chart, to), port: !!there.port }).map((l) => t(l)));
  const fleet = fleetAt(j.chart, to);
  if (fleet) lines.push(t('Drift fleet here · {name} trades food and news', { name: fleet.name }));
  if (threnAt(j.chart, to) >= THREN_ABOUT) lines.push(t('Thren here · they come for Cyrite'));
  if (there.kind === 'edge') {
    j.status = 'over';
    j.end = 'through';
    const how = ending(res.run.cards, res.callowayBeaten);
    if (how) { j.calloway.ending = how; note(j, t(ENDING_LINES[how])); lines.unshift(t(ENDING_LINES[how])); }
    note(j, t('Through the Threshold · and out the other side'));
    j.ending = null;
    return { kind: 'through', lines: [t('The last gate opens, and you’re through.'), ...lines] };
  }
  // the keys from the Voice close the lane behind you
  const held = keysDelay(c.flags);
  if (held > 0) {
    j.hunt.delay += held;
    if (!c.flags.includes(KEYS_NOTED)) { c.flags.push(KEYS_NOTED); lines.push(t('A gate closes behind you · Calloway is held up')); }
  }
  // with every system flown she reads your route a little better, unless the echoes left behind make it lie
  const echo = effects(c.levels).echo;
  if (echo > 0) { j.hunt.delay += ECHO_DELAY * echo; lines.push(t('A ghost echo lays a false trail behind you')); }
  j.hunt.hunch = echo >= ECHO_BLIND ? undefined : hunchOf(j.chart, j.trail, c.flags);
  j.status = 'chart';
  return { kind: 'jumped', lines };
}

/** At a port: the journey keeps what the ship has, so a load starts the system again from here. */
export function checkpoint(j: Journey, c: Carry): void {
  j.carry = { ...c, flags: [...c.flags], jobs: c.jobs.map((x) => ({ ...x })), seen: [...c.seen] };
}

/** The flags of what is found lying about (content/feats.ts): its pay is loose Cyrite, so its flag waits for a port or a jump with it. */
const FIND_FLAGS: ReadonlySet<string> = new Set(FEATS.flatMap((f) => [featDone(f.id), ...(f.kind === 'triangulate' ? f.posts.map((_, i) => featBearing(f.id, i)) : [])]));

/**
 * What she has answered and done, banked at once: after each answer, and as a job ends. A closed tab costs flight time, not the
 * choice. The stock moves by what it paid or cost her, so what she mined so far this sortie is not banked with it. The flags go in
 * whole, with the cards and lines heard: a story place whose card was banked without the place's own flag was never there again,
 * and the gate waited on it for good (the Aster's recorder, 25 December 2026).
 */
export function bankAnswer(j: Journey, now: Carry, paid: Paid): void {
  const c = j.carry, had = new Set(c.flags);
  for (const k of ['cyrite', 'supplies', 'fuel'] as const) c[k] = Math.max(0, c[k] + paid[k]);
  c.flags = now.flags.filter((f) => had.has(f) || !FIND_FLAGS.has(f));
  c.seen = [...now.seen];
  c.standing = { ...now.standing };
  c.jobs = now.jobs.map((x) => ({ ...x }));
}

/** The stocks and the day, taken at the start of a sortie, to show what it changed. */
export interface Tally { cyrite: number; fuel: number; plates: number; supplies: number; day: number }
export const tally = (j: Journey): Tally => ({
  cyrite: j.carry.cyrite, fuel: j.carry.fuel, plates: j.carry.plates, supplies: j.carry.supplies, day: j.day,
});

/** One change for the debrief strip: what moved, and by how much (days are tenths). */
export interface Chip { key: keyof Tally; d: number }

/** What a sortie changed, for the chart's strip: each stock that moved, then the days. Nothing that stayed the same. */
export function debrief(was: Tally, j: Journey): Chip[] {
  const now = tally(j), out: Chip[] = [];
  for (const key of ['fuel', 'cyrite', 'plates', 'supplies'] as const) {
    const d = Math.round(now[key] - was[key]);
    if (d) out.push({ key, d });
  }
  const d = Math.round((now.day - was.day) * 10) / 10;
  if (d) out.push({ key: 'day', d });
  return out;
}

/** Jumps from here to the Threshold by the shortest way. */
export const toEdge = (j: Journey) => jumps(j.chart, j.at, j.chart.edge);

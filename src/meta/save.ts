import { CORE_CATCHUP, CORE_MET } from '../content/story';
import { HUSH } from '../sim/desk';
import { CHITS_PER_CYRITE, TANK_MAX, refine } from '../sim/purse';
import { hunchOf, newDossier } from '../sim/calloway';
import { layPlaces, roadLane, sightPlaces, sysById, SIGHT } from '../sim/chart';
import { calmPlaces, dealSituations, layJobs } from '../sim/situations';
import { composeChart } from '../sim/experience';
import { layScatter } from '../sim/scatter';
import { newNotice } from '../sim/notice';
import { VERSION, joinHubs, type Journey } from '../sim/journey';
import { pending } from '../sim/endings';
import { CUT_ENDINGS } from '../content/endings';
import { stockLevels } from '../sim/bay';
import { SUPPLIES_MAX, holdMax } from '../sim/breakout';
import { SCRAP_PRICE } from '../content/systems';
import { survivalOf } from '../content/survival';
import { atChapter } from '../sim/chapters';
import { fromLegacy } from '../content/parts';
import { newJourney } from '../sim/journey';
import { regionOf } from '../sim/chart';
import { roadRegion, stopAt } from '../sim/road';
import { LEGS, ROAD } from '../content/road';

// ── the journey save ──────────────────────────────────────────────────────
// A journey outlives a run, so it is kept in localStorage: written whenever
// the chart is open (between systems), at every dock (the hold as it was
// when the clamps went on), when a phone hides the page, and after every answered
// card and finished job (what she has heard and done, and what that paid; the rest of
// the hold waits for a dock: sim/journey.ts bankAnswer). A load starts the current system's sortie from
// the top with what the save carries. Through the Threshold it is kept until
// the Severance file's fate is chosen, so a reload comes back to the choice. The save carries a version, and
// `migrate` brings an old one up to date, or refuses it if it cannot.
// Each write first keeps the save it replaces (if it still reads) as a safety
// copy, and a save that cannot be read is reported, not silently dropped, so
// the title can offer the copy. There is no export to a file: the save lives
// only in this browser's storage. Storage can be missing or refuse, so every
// read and write is guarded.

const KEY = 'wayward.journey';
/** The save before the latest write, kept while it still reads: the way back if the latest cannot be read. */
const BAK = 'wayward.journey.bak';
/** The journey as it stood at the last gate crossed: "Start this chapter again". */
const CH = 'wayward.journey.chapter';

/** Older saves, brought up to the current shape. Returns null for one that cannot be read. */
export function migrate(raw: unknown): Journey | null {
  if (!raw || typeof raw !== 'object') return null;
  const j = raw as Partial<Journey>;
  if (typeof j.version !== 'number' || j.version > VERSION) return null;
  if (!j.chart || !j.carry || !j.hunt || !Array.isArray(j.trail)) return null;
  // nested containers the steps below read without a look: a save without them is unreadable, not a crash
  if (!Array.isArray(j.carry.flags) || !Array.isArray((j.chart as { systems?: unknown }).systems)) return null;
  // 1 → 2: the factions' notice (M4). A journey saved before it starts with nobody's notice.
  if (j.version < 2) j.notice = newNotice();
  if (!j.notice) return null;
  // 2 → 3: the ship's systems (M5): nothing to bring up now, their resources went with version 7.
  // 3 → 4: places (M7). A journey saved before them gets the ones its seed would have dealt, seen from where it has been.
  if (j.version < 4) {
    j.chart.places = layPlaces(j.chart, j.seed ?? 0);
    for (const id of j.chart.visited) sightPlaces(j.chart, id, SIGHT);
  }
  if (!j.chart.places) return null;
  // 4 → 5: Calloway's file (M4). She starts it now, and reads the route already flown.
  if (j.version < 5) { j.calloway = newDossier(); j.hunt.hunch = hunchOf(j.chart, j.trail); }
  if (!j.calloway) return null;
  // 5 → 6: the factions on the move (M7). A journey saved before keeps its one region, and gets its Drift fleet and its Thren now.
  if (j.version < 6) layScatter(j.chart, j.seed ?? 0);
  if (!j.chart.thren || !j.chart.drifts || !j.chart.raid) return null;
  // 6 → 7: Cyrite is the fuel and the refit bay builds the ship (the refit bay, step 4). What was Krail in the tank, on the lanes,
  // in the rock and at the ports is Cyrite now; Krail is the bay's.
  if (j.version < 7) toCyrite(j as unknown as Old);
  // 7 → 8: survival modes. A journey saved before them was played as the game was designed: Prospector.
  // A newer-looking id the game does not know (a hand-edited file) falls back to the same.
  // 8 → 9: the comms desk paces itself across systems. A journey saved before it starts quiet.
  if (j.version < 9) j.carry.hush = HUSH;
  j.survival = survivalOf(j.survival).id;
  // 9 → 10: the overcharge reactor is gone. What was fitted for it comes out of the ship, and its Krail comes back.
  if (j.version < 10) retireOvercharge(j.carry as unknown as { krail: number; levels: Record<string, number> });
  // 10 → 11: wrecks are counted for each region (the third in one is a total loss). A journey saved before starts the region clean.
  if (j.version < 11) j.lost = 0;
  // 11 → 12: situations. A journey saved before them is dealt some, and the systems it has been through are done with.
  if (j.version < 12) dealSituations(j.chart, j.seed ?? 0);
  // 12 → 13: one purse and one stock. Krail and ore are chits now, and food and parts are supplies.
  if (j.version < 13) oneEconomy(j as unknown as Old);
  // 13 → 14: Cyrite is the one currency. The chits aboard come across at five to the Cyrite.
  if (j.version < 14) oneCurrency(j.carry as unknown as Record<string, number>);
  // 14 → 15: jump fluid. The Cyrite aboard fills the new drive tank first (it was the jump's fuel), and what is over is the purse.
  if (j.version < 15) driveTank(j.carry as unknown as Record<string, number>);
  // 15 → 16: jobs on the timetable. A journey saved before gets them in the columns still ahead.
  if (j.version >= 12 && j.version < 16) addJobs(j as Journey);
  // 16 → 17: every open system gets a sky (sim/experience.ts), dealt from the seed and the chart as it stands
  if (j.version < 17) composeChart(j.chart, j.seed ?? 0);
  // 17 → 18: a journey that has left Cerro has had the archive wake and the reserves figure decrypt on that first jump, so it
  // gets both flags. (This step also gave the Civic Score, which 19 → 20 takes away again.)
  if (j.version < 18) wokenArchive(j as Journey);
  // 18 → 19: the opening is Contract 08-441 (docs/ONBOARDING.md). The first cut of it kept the Cyrite mined in an optional `Carry.contract`;
  // the settlement is fixed figures now, so that field is not read and a save that has it simply carries it unused. A journey that left
  // Cerro has the archive woken already, which ends the chain, and the chain's cards that no longer exist are skipped (sim/story.ts).
  // 19 → 20: the Civic Score is gone from the game (the owner, 2026-10-20): its number is dropped from the carry.
  if (j.version < 20) delete (j.carry as { civic?: number }).civic;
  // 20 → 21: the Warden's Road (`?road`) and the story queue. A journey saved before keeps its own chart; its carry gets an empty queue.
  if (j.version < 21) j.carry.pending = [];
  // 21 → 22: the whole road is authored (docs/overhaul/). A road journey still in the Reach gets the authored legs ahead of it; one
  // already past the Narrows keeps the legs it was dealt (sim/road.ts reads those as generated).
  if (j.version < 22) authorRoad(j as Journey);
  // 22 → 23: the hull's wear (Carry.scars): a hull from before starts clean, its history unknown
  if (j.version < 23) j.carry.scars = 0;
  // 23 → 24: the job rework (thirty road jobs, a thirteen-step spine): the stops not yet reached get their new jobs, and the two
  // retired jobs' flags carry over to the ones that took their places
  if (j.version < 24) reworkJobs(j as Journey);
  // 24 → 25: the Reach is five stops, not seven (Hollis and Vesta cut; Marlow is Tallyhouse, Branford is Miners' Gap). A road journey
  // still in the Reach gets the new Reach, standing where it stood or at the stop before a cut one
  if (j.version < 25) shortReach(j as Journey);
  // 25 → 26: the audit dock's system has a fixed name (Ringhold), so the chart and the story agree; a road chart's dealt name is replaced
  if (j.version < 26) nameAudit(j as Journey);
  // 26 → 27: the Marches are six stops (Low Harrow, the breather, cut). A road journey not yet past them gets the new Marches
  if (j.version < 27) shortMarches(j as Journey);
  // 27 → 28: Saltmarsh, Cradle Gap, Lucky Haven and Mute Hall (the Thren breathers) are cut, each folded into the stop before it
  if (j.version < 28) shortBreathers(j as Journey);
  // 28 → 29: the road's gates are close (5.5 to 6.5 km); a road chart's lanes are folded in as a new one's are
  if (j.version < 29 && (j as Journey).chart.regionSet === 'road') for (const s of (j as Journey).chart.systems) s.lane = roadLane('road', s.lane);
  // 29 → 30: jump fluid left play on 28 November 2026, but the journey still banked found Cyrite into the tank first, where the next
  // system dropped it. What a save still holds there comes back to the purse, and the tank stays empty
  if (j.version < 30) emptyTank(j.carry as unknown as Record<string, unknown>);
  // 30 → 31: the parts rework (25 December 2026): the old 110 parts become six Marks and their mods (content/parts.ts fromLegacy),
  // with nothing refunded and nothing a Mark can stand in for lost
  if (j.version < 31) j.carry.levels = fromLegacy(j.carry.levels ?? {});
  // 31 → 32: the calmer story's jobs (1 January 2027): the strangers' errands leave the road, six jobs become favours, and what the
  // old jobs did carries over to the friends the favours make
  if (j.version < 32) calmJobs(j as Journey);
  // ADA-1 (sentient-ship plan, owner 2026-11-27; no change of shape, so no new version): a journey that read the grandmother's old letter
  // before the ship had a voice gets her one-time card on the road (content/script/core.ts core_catchup)
  const fl = (j as Journey).carry.flags;
  if (fl.includes('archive_woke') && !fl.includes(CORE_MET) && !fl.includes(CORE_CATCHUP)) fl.push(CORE_CATCHUP);
  // Seal and Sell were cut (docs/CANON.md, 18 December 2026; no change of shape): a finished journey that took one chooses again
  if (j.ending && CUT_ENDINGS.includes(j.ending)) j.ending = null;
  // the hubs are the story (owner, 5 December 2026; no change of shape): a road journey from before takes them up from here
  joinHubs(j as Journey);
  j.version = VERSION;
  return j as Journey;
}

/** A journey from before v18 that has left Cerro: the archive has woken (see the 17 → 18 step). */
function wokenArchive(j: Journey): void {
  const c = j.carry;
  if (j.trail.length >= 2) for (const f of ['archive_woke', 'clue_reserves']) if (!c.flags.includes(f)) c.flags.push(f);
}

/**
 * The modules the overcharge took with it, and what each level cost in Krail when it was fitted
 * (fixed here: the web no longer has them, and a later change to prices must not change a refund).
 */
const RETIRED: Readonly<Record<string, readonly number[]>> = {
  oc_coils: [40, 60, 80], oc_nova: [60], oc_overload: [60], oc_phase: [60], sy_core_mines: [40],
};

/** Lay the timetable's jobs into the columns ahead of the ship, in systems that have no alien moment promised. */
function addJobs(j: Journey): void {
  const c = j.chart;
  if (!c.situations) return;
  for (const id of layJobs(c, j.seed ?? 0, c.situations, sysById(c, j.at).col)) delete c.places[id];
}

function retireOvercharge(c: { krail: number; levels: Record<string, number> }): void {
  for (const [id, prices] of Object.entries(RETIRED)) {
    const had = c.levels?.[id] ?? 0;
    for (let lv = 0; lv < had; lv++) c.krail += prices[lv] ?? 0;
    if (c.levels) delete c.levels[id];
  }
}

/** Rewrites a price list in place: no ore, and food is supplies. */
function reprice(p: Record<string, number> | undefined | null): void {
  if (!p) return;
  if ('food' in p) { p.supplies = p.food!; delete p.food; }
  delete p.ore;
}

function oneCurrency(c: Record<string, number>): void {
  c.cyrite = (Number(c.cyrite) || 0) + Math.round((Number(c.chits) || 0) / CHITS_PER_CYRITE);
  delete c.chits;
}

function driveTank(c: Record<string, number>): void {
  const all = Math.max(0, Number(c.cyrite) || 0);
  const r = refine(0, 0, TANK_MAX, all);
  c.fuel = r.fuel;
  c.cyrite = r.purse;
}

function emptyTank(c: Record<string, unknown>): void {
  const fluid = Math.max(0, Number(c.fuel) || 0);
  const flags = Array.isArray(c.flags) ? (c.flags as string[]) : [];
  c.cyrite = Math.min(holdMax(flags), (Number(c.cyrite) || 0) + fluid);
  c.fuel = 0;
}

function oneEconomy(j: Old): void {
  const c = j.carry as Record<string, number>;
  c.chits = (Number(c.chits) || 0) + (Number(c.krail) || 0) + (Number(c.ore) || 0) * SCRAP_PRICE;
  c.supplies = Math.min(SUPPLIES_MAX, (Number(c.food) || 0) + (Number(c.parts) || 0));
  for (const k of ['krail', 'ore', 'parts', 'food']) delete c[k];
  for (const s of j.chart.systems) {
    if ('food' in s) { s.supplies = s.food; delete s.food; }
    reprice((s.port as { prices?: Record<string, number> } | null | undefined)?.prices);
  }
  for (const m of ((j.chart as unknown as { market?: Array<{ mult: Record<string, number> }> }).market ?? [])) reprice(m.mult);
}

/** A journey from before Cyrite, where Krail was the fuel. */
type Old = {
  carry: Record<string, unknown>;
  chart: { systems: Array<Record<string, unknown>>; routes: Array<Record<string, unknown>>; places: Record<string, { reward: string }> };
  legs: Array<Record<string, unknown>>;
};
/** Krail for each unit of a system's old resource: a mark cost three to eight of them, about a tier-one module's worth. */
const KIT_KRAIL = 8;
const move = (o: Record<string, unknown> | null | undefined, from: string, to: string) => {
  if (o && from in o) { o[to] = o[from]; delete o[from]; }
};

function toCyrite(j: Old): void {
  move(j.carry, 'krail', 'cyrite');
  // the refit rail's progress comes back as Krail; the cards' upgrades stay fitted (the bay's modules are the same ids), with the stock fit
  j.carry.krail = Math.round(Number(j.carry.xp) || 0);
  delete j.carry.xp;
  j.carry.levels = { ...stockLevels(), ...(j.carry.levels as Record<string, number>) };
  // the four systems' resources (salvage, rig parts, signal kit, favours) went into the yard's modules: what was left is Krail now
  const kit = (j.carry.kit ?? {}) as Record<string, number>;
  j.carry.krail = Number(j.carry.krail) + Object.values(kit).reduce((a, v) => a + (Number(v) || 0), 0) * KIT_KRAIL;
  delete j.carry.kit;
  for (const s of j.chart.systems) {
    move(s, 'krail', 'cyrite');
    const prices = (s.port as { prices?: Record<string, unknown> } | null)?.prices;
    move(prices, 'krail', 'cyrite');
    if (prices) delete prices.refit;
  }
  for (const r of j.chart.routes) move(r, 'krail', 'cyrite');
  for (const p of Object.values(j.chart.places)) if (p.reward === 'krail') p.reward = 'cyrite';
  for (const l of j.legs ?? []) { move(l, 'krailIn', 'cyriteIn'); move(l, 'krailOut', 'cyriteOut'); }
}

/** The last load found a save it could not read (corrupt, or from a newer game). */
let unreadable = false;
export const saveUnreadable = (): boolean => unreadable;

export function loadJourney(): Journey | null {
  try {
    const raw = localStorage.getItem(KEY);
    unreadable = false;
    if (!raw) return null;
    const j = migrate(JSON.parse(raw));
    unreadable = !j;
    return j;
  } catch {
    unreadable = true;
    return null;
  }
}

/** The safety copy, made the current save (for when the latest could not be read). Null if there is none or it cannot be read either. */
export function restoreJourney(): Journey | null {
  try {
    const raw = localStorage.getItem(BAK);
    const j = raw ? migrate(JSON.parse(raw)) : null;
    if (!j) return null;
    localStorage.setItem(KEY, JSON.stringify(j));
    unreadable = false;
    return j;
  } catch {
    return null;
  }
}

/** Whether a safety copy is there to restore. */
export function hasBackup(): boolean {
  try {
    return !!localStorage.getItem(BAK);
  } catch {
    return false;
  }
}

/** The chapter snapshot, if there is one that reads. */
export function chapterSave(): Journey | null {
  try {
    const raw = localStorage.getItem(CH);
    return raw ? migrate(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** The chapter snapshot made the current save: the chapter played again from its gate. Null if there is none. */
export function restartChapter(): Journey | null {
  const j = chapterSave();
  if (j) saveJourney(j);
  return j;
}

/** Ask the browser not to clear the saves when space runs short (once; it may say no). */
let asked = false;
function keep(): void {
  if (asked) return;
  asked = true;
  try {
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    // not offered here
  }
}

/** Called once when storage refuses a save (full, or blocked), so the game can say so; the journey then lasts as long as the tab. */
let saveFailed: (() => void) | null = null;
export const onSaveFailed = (fn: (() => void) | null): void => { saveFailed = fn; };

export function saveJourney(j: Journey): void {
  try {
    const prev = localStorage.getItem(KEY);
    if (prev) {
      try {
        JSON.parse(prev);
        localStorage.setItem(BAK, prev);
      } catch {
        // the one being replaced is already broken: the copy already there stays
      }
    }
    if (j.status === 'over' && !pending(j)) {
      localStorage.removeItem(KEY);
      localStorage.removeItem(BAK);
      localStorage.removeItem(CH);
    } else {
      const text = JSON.stringify(j);
      localStorage.setItem(KEY, text);
      // standing at a gate just crossed: the chapter's start, kept beside the safety copy
      if (atChapter(j)) {
        try { localStorage.setItem(CH, text); } catch { /* no room for it: the save itself went in */ }
      }
      unreadable = false;
      keep();
    }
  } catch {
    // storage refused: the journey lasts as long as the tab
    saveFailed?.();
  }
}

export function clearJourney(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(BAK);
    localStorage.removeItem(CH);
  } catch {
    // nothing to clear
  }
}

/**
 * A road journey saved before the whole road was authored, still in the Reach: its chart past the Narrows is swapped for the authored
 * one dealt from the same seed. The Reach is laid out the same either way; it is checked system by system, and what the journey
 * knows of the Reach (flown, the Net, places, skies, situations) is kept. Anything that does not match leaves the save as it was.
 */
function authorRoad(j: Journey): void {
  const c = j.chart;
  if (c.regionSet !== 'road' || roadRegion(c, LEGS.length - 1)) return;
  const reach = new Set(c.systems.filter((s) => s.kind === 'home' || regionOf(s) === 0).map((s) => s.id));
  if (![...j.trail, j.at, ...(j.dest ? [j.dest] : [])].every((id) => reach.has(id))) return;
  const fresh = newJourney(j.seed ?? 0, false, 'road', j.survival).chart;
  const same = (id: string) => { const a = c.systems.find((s) => s.id === id), b = fresh.systems.find((s) => s.id === id); return !!a && !!b && a.name === b.name && a.kind === b.kind; };
  if (![...reach].every(same) || fresh.home !== c.home) return;
  const keep = <T>(from: Record<string, T> | undefined, into: Record<string, T> | undefined) => { if (from && into) for (const id of reach) if (id in from) into[id] = from[id]!; };
  fresh.systems = fresh.systems.map((s) => (reach.has(s.id) ? c.systems.find((x) => x.id === s.id)! : s));
  keep(c.net, fresh.net); keep(c.stall, fresh.stall); keep(c.places, fresh.places); keep(c.situations, fresh.situations); keep(c.exp, fresh.exp); keep(c.thren, fresh.thren); keep(c.raid, fresh.raid);
  fresh.visited = [...c.visited];
  fresh.seenNet = [...c.seenNet];
  fresh.seenDay = c.seenDay;
  j.chart = fresh;
}

/** v25: where a stop of the old Reach went: renamed, or cut and folded into the stop before it. */
const REACH_MOVED: Record<string, string> = { Marlow: 'Tallyhouse', Branford: 'Miners’ Gap', Hollis: 'Halden’s Reach', Vesta: 'Tallyhouse' };

/**
 * v25: a road journey in the Reach as it was (seven stops) gets the five-stop Reach dealt from the same seed. Each system it knows is
 * matched by name (the audit dock's system by its column), a cut stop's to the stop before it, and the pursuit's place on the trail
 * is kept as near as it can be. One already past the Narrows keeps its chart: the Reach is behind it.
 */
function shortReach(j: Journey): void {
  if (j.chart.regionSet !== 'road' || roadRegion(j.chart, 0)) return;
  shortLeg(j, 0, REACH_MOVED, true);
}

/** v27: where a stop of the old Marches went (Low Harrow, the breather, folded into the Long Walk before it). */
const MARCHES_MOVED: Record<string, string> = { 'Low Harrow': 'The Long Walk' };

/** v27: a road journey not yet past the Marches gets the six-stop Marches; one past it keeps its chart (the Marches are behind it). */
function shortMarches(j: Journey): void {
  const c = j.chart;
  if (c.regionSet !== 'road' || roadRegion(c, 1) || !c.systems.some((s) => s.name === 'Low Harrow')) return;
  shortLeg(j, 1, MARCHES_MOVED, false);
}

/** v28: the Thren breathers, each folded into the stop before it (living-world plan, 22 November 2026). */
const BREATHERS_MOVED: Record<string, string> = { Saltmarsh: 'Kessler’s Wreck', 'Cradle Gap': 'Keelberth', 'Lucky Haven': 'Mirren’s Pier', 'Mute Hall': 'Palecairn' };

/** v28: a road journey not yet past the Hollows gets the chart without the four breathers; past them, they are behind it. */
function shortBreathers(j: Journey): void {
  const c = j.chart;
  if (c.regionSet !== 'road' || !c.systems.some((s) => s.name in BREATHERS_MOVED)) return;
  shortLeg(j, 6, BREATHERS_MOVED, false);
}

/**
 * A road journey still at or before leg `leg` gets the chart dealt from the same seed. Each system it knows is matched by name, a cut
 * stop's to the one before it (`moved`); with `byCol`, the leg's first column is matched by column (a dealt name). The pursuit's place
 * on the trail is kept as near as it can be.
 */
function shortLeg(j: Journey, leg: number, moved: Record<string, string>, byCol: boolean): void {
  const c = j.chart;
  const known = c.systems.filter((s) => s.kind !== 'home' && regionOf(s) <= leg);
  const inLeg = (id: string) => id === c.home || known.some((s) => s.id === id);
  if (!inLeg(j.at)) return;
  const fresh = newJourney(j.seed ?? 0, false, 'road', j.survival).chart;
  if (fresh.home !== c.home || !roadRegion(fresh, leg)) return;
  const freshKnown = fresh.systems.filter((s) => s.kind !== 'home' && regionOf(s) <= leg);
  const minCol = (xs: { col: number }[]) => Math.min(...xs.map((s) => s.col));
  const to = (id: string): string | null => {
    if (id === c.home) return fresh.home;
    const old = known.find((s) => s.id === id);
    if (!old) return null;
    if (byCol && old.col === minCol(known)) return freshKnown.find((s) => s.col === minCol(freshKnown))?.id ?? null;
    const name = moved[old.name] ?? old.name;
    return freshKnown.find((s) => s.name === name)?.id ?? null;
  };
  const at = to(j.at);
  if (!at) return;
  const trail: string[] = [];
  for (const id of j.trail) { const n = to(id); if (n && trail[trail.length - 1] !== n) trail.push(n); }
  if (trail[trail.length - 1] !== at) trail.push(at);
  const seen = (ids: string[]) => [...new Set(ids.map(to).filter((x): x is string => !!x))];
  fresh.visited = seen(c.visited);
  fresh.seenNet = seen(c.seenNet);
  fresh.seenDay = c.seenDay;
  j.chart = fresh;
  j.at = at;
  j.dest = null;
  j.trail = trail;
  const last = trail.length - 1;
  j.hunt.idx = Math.min(j.hunt.idx, last);
  j.hunt.seenIdx = Math.min(j.hunt.seenIdx, last);
}

/** v26: the Reach's first stop on a road chart takes its fixed name, when the rest of the Reach is the road's stops. */
function nameAudit(j: Journey): void {
  const c = j.chart, first = ROAD[0];
  if (c.regionSet !== 'road' || !first?.name) return;
  const reach = c.systems.filter((s) => regionOf(s) === 0 && s.kind !== 'home' && s.kind !== 'gate' && s.kind !== 'edge').sort((a, b) => a.col - b.col);
  if (reach.length !== ROAD.length || !ROAD.every((r, k) => k === 0 || !r.name || r.name === reach[k]!.name)) return;
  reach[0]!.name = first.name;
}

/** The jobs retired in v24, and what took their flags over (Two Captains was the Account's last step; Recovery Order is now). */
const RETIRED_JOBS: Record<string, string | null> = { two_captains: 'recovery_order', someone_answered: null };

/**
 * The calmer story's jobs (31 → 32). Every stop still ahead, and the one she stands at (a save plays it again from the arrival), takes the
 * road's job as it is now, or none; a favour is asked at the dock and never pinned. The friends the favours make (content/favours.ts) come
 * from what the jobs they replaced were: so a journey past Halden's Reach that ran the medicine still has Ilse at the last gate.
 */
function calmJobs(j: Journey): void {
  const c = j.chart, q = c.situations ?? {};
  const past = new Set(c.visited.filter((id) => id !== j.at));
  if (c.regionSet === 'road') for (const s of c.systems) {
    if (past.has(s.id) || !roadRegion(c, regionOf(s))) continue;
    const stop = stopAt(c, s);
    if (!stop || (stop.name && stop.name !== s.name)) continue;
    const sit = q[s.id], pin = stop.job ?? stop.scene;
    if (pin) q[s.id] = { id: pin, seen: sit?.id === pin ? sit.seen : false, done: false, arc: true };
    else if (sit?.arc) delete q[s.id];
  }
  c.situations = q;
  calmPlaces(c);
  const f = j.carry.flags, has = (x: string) => f.includes(x), add = (x: string) => { if (!has(x)) f.push(x); };
  if ((has('job_nothing_to_declare_won') && !has('job_nothing_to_declare_sell')) || has('job_lose_prefect_won') || (has('job_dead_drop_won') && !has('job_dead_drop_tell'))) add('friend_ilse');
  if (has('drift_walked')) add('friend_drift');
  if (has('kessler_met') || has('job_wreck_remembered_won')) add('friend_dov');
  if (has('job_something_dark_won')) add('friend_ossie');
  if (has('orders_all')) add('friend_anand');
  if (has('job_finders_keepers_won')) add('friend_kestrel');
}

/** v24: re-pin the road's stops ahead to the reworked jobs and scenes (content/road.ts), and carry the retired jobs' flags over. */
function reworkJobs(j: Journey): void {
  const c = j.chart;
  const q = c.situations ?? {};
  const done = new Set([...c.visited, j.at]);
  for (const s of c.systems) {
    const sit = q[s.id];
    if (sit && sit.id in RETIRED_JOBS && !done.has(s.id)) delete q[s.id];
    if (c.regionSet !== 'road' || done.has(s.id) || !roadRegion(c, regionOf(s))) continue;
    const stop = stopAt(c, s);
    if (!stop || (stop.name && stop.name !== s.name)) continue;
    const pin = stop.job ?? stop.scene;
    if (pin) q[s.id] = { id: pin, seen: sit?.seen ?? false, done: false, arc: true };
    else if (sit?.arc) delete q[s.id];
  }
  c.situations = q;
  const f = j.carry.flags;
  for (const [old, now] of Object.entries(RETIRED_JOBS)) {
    if (!now) continue;
    for (const end of ['won', 'lost', 'declined', 'ignored']) if (f.includes(`job_${old}_${end}`) && !f.includes(`job_${now}_${end}`)) f.push(`job_${now}_${end}`);
  }
}

import type { ShipSystem } from './modules';
import type { Stats } from '../sim/stats';
import { PARTS } from './parts';

// ── what can be fitted ────────────────────────────────────────────────────
// One ship, many builds. Everything the ship can become is listed here; a
// refit deals three of them as cards (sim/offers.ts) and you take one. Nine
// branches, each a system or a few stat upgrades leading to three
// specialisations, with synergies between neighbours.
//
//   Weapons ─┬─ Lasers ──── emitters, capacitors, bank, lenses, pierce
//            │                └─ specialise: Cone · Heavy lance · Targeting array
//            ├─ Torpedoes ── bay ─ magazine, yield, tracking
//            │                └─ specialise: Heavy payload · Swarm · Precision
//            ├─ Mines ────── layer ─ yield, racks, seekers
//            │                └─ specialise: Minefield · Chain reaction · Graviton
//            ├─ Plasma ───── vent ─ heat, flow
//            │                └─ specialise: Ignition · Afterburner wake · Corona
//            └─ Close ────── ram prow · hull arc ─ capacitors, reach
//                             └─ specialise: Arc storm · Juggernaut · Shock prow
//   Ship ────┬─ Mobility ─── drive, thrusters, dampers, jets
//            │                └─ specialise: Drift drive · Evasive pattern · Afterburner
//            └─ Utility ──── tractor, krail matrix
//                             └─ specialise: Prospector · Salvage drones · Salvage scanners
//   Defence ──  Shields, armour, bulkheads, damage control, point defence
//   Reactor ──  Slipstream coupling, coolant flush, surge core: the power plant, wired into flying and firing
//                             └─ specialise: Fortress · Reactive armour · Regenerative hull
//   Synergies on the bridges between regions, once you own both halves.
//
// The rail is the field refit, under the ship's four systems
// (content/modules.ts): weapons and defence are Guns; the drive
// and the utility rigs are Rig; deep scanners and the evasive pattern are
// Signals. Contacts has no cards: it grows from favours
// at a port. Modules fitted in a system bring its cards round more often.
//   Salvage: one piece of tech per faction, opened by destroying its capital
//   ship in the run.
//
// Kinds: a 'stat' is a step up a ladder (each card adds one level); a
// 'system' switches a weapon or device on; a 'spec' is a specialisation
// (one per group; taking one closes the others); a 'synergy' needs both
// halves; 'tech' needs its faction's capital ship destroyed this run.
//
// Copy follows the brand: one short sentence in the second person, ending
// in a full stop, and a caveat only where it answers "wait, how does that
// work?". The figures are computed, not written: a card shows every number
// it changes (see FIGURES in sim/build.ts).

export type Branch =
  | 'laser' | 'torpedo' | 'mine' | 'plasma' | 'close' | 'mobility' | 'defence' | 'utility' | 'reactor' | 'synergy' | 'salvage';
type Category = 'weapons' | 'defence' | 'ship';
type UpgradeKind = 'stat' | 'system' | 'spec' | 'synergy' | 'tech';
type TechFaction = 'gutter' | 'custody' | 'office' | 'voice' | 'thren';

interface Req { id: string; lv?: number; }

export interface UpgradeDef {
  id: string;
  name: string;
  branch: Branch;
  cat: Category;
  kind: UpgradeKind;
  max: number;
  /** All of these must be owned, at the level given (default 1). */
  requires?: Req[];
  /** Specialisations: one per group, open once the branch has `needs` levels. */
  group?: string;
  needs?: number;
  tags: string[];
  /** Relative pull among the cards. Default 1. */
  weight?: number;
  /** Needs a long-term unlock (content/unlocks.ts) before it can be fitted. */
  locked?: boolean;
  /** Salvage: needs this faction's capital ship destroyed this run. */
  tech?: TechFaction;
  /** The ship system it belongs to, where it is not its branch's (content/modules.ts). */
  system?: ShipSystem;
  /** Only dealt in the arcade: what it changes (self-repair, encounters) has no part in the Story mode. */
  arcade?: boolean;
  /** The benefit, for the level about to be taken. */
  text: string | ((lv: number) => string);
  note?: string;
  /** Change the stat block for owning level `lv` (called once for each level owned). */
  apply(s: Stats, lv: number): void;
}

export interface BranchDef {
  name: string;
  cat: Category;
  /** What a ship built mostly from this branch is called. */
  identity: string;
  /** The ship system its cards belong to (content/modules.ts): modules fitted there bring its cards round more often. */
  system: ShipSystem;
}

export const BRANCHES: Record<Branch, BranchDef> = {
  laser: { name: 'Lasers', cat: 'weapons', identity: 'Gunship', system: 'guns' },
  torpedo: { name: 'Torpedoes', cat: 'weapons', identity: 'Torpedo boat', system: 'guns' },
  mine: { name: 'Mines', cat: 'weapons', identity: 'Minelayer', system: 'guns' },
  plasma: { name: 'Drive plasma', cat: 'weapons', identity: 'Plasma runner', system: 'guns' },
  close: { name: 'Close quarters', cat: 'weapons', identity: 'Brawler', system: 'guns' },
  mobility: { name: 'Mobility', cat: 'ship', identity: 'Interceptor', system: 'rig' },
  defence: { name: 'Defence', cat: 'defence', identity: 'Bulwark', system: 'guns' },
  utility: { name: 'Utility', cat: 'ship', identity: 'Prospector', system: 'rig' },
  reactor: { name: 'Reactor', cat: 'ship', identity: 'Burner', system: 'rig' },
  synergy: { name: 'Synergy', cat: 'weapons', identity: 'Hybrid', system: 'guns' },
  salvage: { name: 'Salvage', cat: 'ship', identity: 'Raider', system: 'guns' },
};

/** The ship system an upgrade's card belongs to. */
export const upgradeSystem = (u: UpgradeDef): ShipSystem => u.system ?? BRANCHES[u.branch].system;

export const UPGRADES: UpgradeDef[] = PARTS;

export const UPGRADE: Record<string, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** The text for the level about to be fitted. */
export function upgradeText(u: UpgradeDef, lv: number): string {
  return typeof u.text === 'function' ? u.text(lv) : u.text;
}

import type { Stats } from '../sim/stats';
import { DECOY, JAM, KILL_MEND } from '../sim/tuning';
import { LEGACY_BY_ID } from './legacy-parts';
import type { Branch, UpgradeDef } from './upgrades';

// ── what can be fitted (the upgrades rework, December 2026) ───────────────
// Six systems, each a Mark ladder and two mod slots:
//
//   Guns      lasers            Mk I–V · slot A at Mk II · slot B at Mk IV
//   Ordnance  torpedoes         (pick one of three or four mods in each slot;
//   Drive     drive, handling    taking one closes the others)
//   Defence   shields
//   Hull      plates, the frame  + the Reactor, which raises the Load rating
//   Rig       tractor, Cyrite
//
// A Mark is one big step you can feel: each bundles what several of the old
// stat cards did (content/legacy-parts.ts). In the Story the ladder goes on
// past Mk V at a fading share (sim/build.ts `overhaul`) and a rising price.
// A mod changes how the ship flies or fights. At Mk V a system's mod gets
// its follow-up (`FOLLOWS`): the old second card of that specialisation.
// Pairings switch on by themselves when two systems both reach Mk III.
// Salvaged tech is fitted at once when you destroy that faction's capital
// ship (sim/world.ts); it is never dealt.

const L = (id: string): UpgradeDef => {
  const u = LEGACY_BY_ID[id];
  if (!u) throw new Error(`no legacy part ${id}`);
  return u;
};
/** Apply a legacy row's levels `from` to `to` (inclusive). */
const run = (s: Stats, id: string, from: number, to = from) => { for (let i = from; i <= to; i++) L(id).apply(s, i); };

/** The six systems, in the bay's order. */
export const SYSTEMS = ['guns', 'ordnance', 'drive', 'defence', 'hull', 'rig'] as const;
export type PartSystem = (typeof SYSTEMS)[number];

/** The Mark at which each slot opens. */
export const SLOT_AT = { a: 2, b: 4 } as const;
/** The Mark at which a system's mods get their follow-up. */
export const FOLLOW_AT = 5;
/** The Mark both halves of a pairing need. */
export const PAIR_AT = 3;

export const markId = (sys: PartSystem): string => `mk_${sys}`;

interface MarkRow { sys: PartSystem; name: string; branch: Branch; cat: UpgradeDef['cat']; tags: string[]; text: string; apply: (s: Stats, lv: number) => void }

const MARKS: MarkRow[] = [
  {
    sys: 'guns', name: 'Lasers', branch: 'laser', cat: 'weapons', tags: ['laser', 'damage', 'rate'],
    text: 'Hit harder and fire faster.',
    // every Mark: harder and faster; every second: a bigger bank and longer reach
    apply: (s, lv) => { run(s, 'ph_emitters', lv); run(s, 'ph_capacitors', lv); if (lv % 2 === 0) { run(s, 'ph_bank', lv / 2); run(s, 'ph_lenses', lv / 2); } },
  },
  {
    sys: 'ordnance', name: 'Torpedoes', branch: 'torpedo', cat: 'weapons', tags: ['torpedo', 'damage', 'tracking'],
    text: 'Bigger blasts, and more torpedoes or better homing.',
    apply: (s, lv) => { run(s, 'tp_yield', lv); if (lv % 2) run(s, 'tp_magazine', (lv + 1) / 2); else run(s, 'tp_tracking', lv / 2); },
  },
  {
    sys: 'drive', name: 'Engines', branch: 'mobility', cat: 'ship', tags: ['mobility', 'speed', 'evasion'],
    text: 'Faster off the mark, and tighter turns.',
    apply: (s, lv) => { run(s, 'mo_impulse', lv); if (lv % 2) run(s, 'mo_thrusters', (lv + 1) / 2); else { run(s, 'mo_dampers', Math.min(2, lv / 2)); run(s, 'mo_jets', lv / 2); } },
  },
  {
    sys: 'defence', name: 'Shields', branch: 'defence', cat: 'defence', tags: ['defence', 'shield'],
    text: 'Your shield comes back sooner and faster.',
    apply: (s, lv) => { if (lv === 1) run(s, 'df_shield', 1); run(s, 'df_regen', lv); if (lv === 3) run(s, 'df_bulkheads', 1); },
  },
  {
    sys: 'hull', name: 'Hull', branch: 'close', cat: 'defence', tags: ['defence', 'armour'],
    text: 'More plates, and longer safe after a hit.',
    apply: (s, lv) => { if (lv % 2) run(s, 'df_armour', 1); else run(s, 'df_bulkheads', lv / 2); },
  },
  {
    sys: 'rig', name: 'Tractor', branch: 'utility', cat: 'ship', tags: ['utility', 'xp'],
    text: 'Pull Cyrite in from further away, and get more of it.',
    apply: (s, lv) => { run(s, 'ut_tractor', lv); if (lv % 2 === 0) run(s, 'ut_matrix', lv / 2); },
  },
];

interface ModRow {
  id: string;
  sys: PartSystem;
  slot: 'a' | 'b';
  /** Legacy rows applied on top of the mod's own, with their levels. */
  also?: Array<[string, number]>;
  /** At Mk V of its system: these legacy rows too. */
  follow?: Array<[string, number]>;
  /** Overrides of the legacy row. */
  name?: string;
  text?: string;
  /** A mod new in the rework, with no legacy row: its own name, words and rule. */
  own?: { name: string; branch: Branch; cat: UpgradeDef['cat']; tags: string[]; text: string; apply: (s: Stats) => void };
}

const MODS: ModRow[] = [
  // guns
  { id: 'ph_cone', sys: 'guns', slot: 'a', follow: [['ph_cone_wide', 1]], name: 'Spread shot', text: 'Every shot fans out into three.' },
  { id: 'ph_lance', sys: 'guns', slot: 'a', follow: [['ph_lance_cap', 2]], name: 'Heavy laser', text: 'Slow, heavy shots that punch through a line.' },
  { id: 'ph_chain', sys: 'guns', slot: 'a', follow: [['ph_chain_link', 1]], name: 'Chain laser', text: 'A hit jumps on to the next ship nearby.' },
  { id: 'ph_array', sys: 'guns', slot: 'b', follow: [['ph_fire_control', 1]], name: 'Auto-aim', text: 'Your shots bend onto the nearest ship ahead.' },
  { id: 'ph_pierce', sys: 'guns', slot: 'b', also: [['ph_pierce', 1]], name: 'Piercing shots', text: 'Each shot goes through two more targets.' },
  { id: 'ut_tactical', sys: 'guns', slot: 'b', also: [['ut_tactical', 2]], name: 'Tactical computer', text: 'Every weapon hits a fifth harder.' },
  { id: 'gn_ditch', sys: 'guns', slot: 'b', own: { name: 'Last stand', branch: 'laser', cat: 'weapons', tags: ['laser', 'damage', 'rate'], text: 'On your last plate, hit harder and fire faster.', apply: (s) => { s.lastDitch = true; } } },
  // ordnance
  { id: 'tp_heavy', sys: 'ordnance', slot: 'a', follow: [['tp_cluster', 1]], name: 'Heavy warheads', text: 'Each torpedo makes a much bigger blast.' },
  { id: 'tp_swarm', sys: 'ordnance', slot: 'a', follow: [['tp_swarm_volley', 1]], name: 'Swarm launcher', text: 'Fire three small torpedoes at once.' },
  { id: 'tp_precision', sys: 'ordnance', slot: 'a', follow: [['tp_painter', 1]], name: 'Smart torpedoes', text: 'They lock on in any direction, fly faster and hit harder.' },
  { id: 'tp_well', sys: 'ordnance', slot: 'b', name: 'Gravity well', text: 'Each blast drags ships and rock together.' },
  { id: 'mn_layer', sys: 'ordnance', slot: 'b', also: [['mn_yield', 2], ['mn_racks', 1]], follow: [['mn_seekers', 1]], name: 'Mine layer', text: 'Drop mines behind you when under attack.' },
  // the Arcade's Graviton unlock: a mine layer whose mines drag hulls in
  { id: 'mn_gravity', sys: 'ordnance', slot: 'b', also: [['mn_layer', 1], ['mn_yield', 2], ['mn_racks', 1]], name: 'Magnet mines', text: 'Mines behind you that pull ships in.' },
  { id: 'sy_arc_torps', sys: 'ordnance', slot: 'b', name: 'Shock torpedoes', text: 'Each blast zaps up to three ships nearby.' },
  // drive
  { id: 'mo_afterburner', sys: 'drive', slot: 'a', name: 'Afterburner', text: 'A much higher top speed.' },
  { id: 'mo_evasion', sys: 'drive', slot: 'a', name: 'Evasive roll', text: 'Your roll keeps you safe for longer.' },
  { id: 'mo_drift', sys: 'drive', slot: 'a', name: 'Drift drive', text: 'Off the throttle you keep your speed, turn faster and hit harder.' },
  { id: 'pl_vent', sys: 'drive', slot: 'b', also: [['pl_heat', 1], ['pl_flow', 1]], follow: [['pl_ignite', 1]], name: 'Plasma trail', text: 'Your engines leave a burning trail.' },
  { id: 'pl_corona', sys: 'drive', slot: 'b', name: 'Plasma skin', text: 'While you thrust, anything you brush burns.' },
  { id: 'pl_wake', sys: 'drive', slot: 'b', name: 'Plasma ring', text: 'Each roll leaves a ring of fire, and rolls come back sooner.' },
  // defence
  { id: 'df_flak', sys: 'defence', slot: 'a', also: [['df_flak_rate', 1]], follow: [['df_flak_rate', 2]], name: 'Flak turret', text: 'Shoots down enemy bolts that get close.' },
  { id: 'cl_arc', sys: 'defence', slot: 'a', also: [['cl_arc_power', 1]], follow: [['cl_arc_reach', 1]], name: 'Lightning field', text: 'Lightning hits anything close to you.' },
  { id: 'df_reactive', sys: 'defence', slot: 'a', name: 'Reactive armour', text: 'Losing a plate or a shield clears the fire around you.' },
  { id: 'df_fortress', sys: 'defence', slot: 'b', name: 'Fortress', text: 'An extra plate and shield charge, but a lower top speed.' },
  { id: 'df_regenerative', sys: 'defence', slot: 'b', name: 'Mending hull', text: 'Your hull mends itself faster, even in a fight.' },
  { id: 'sy_arc_shield', sys: 'defence', slot: 'b', name: 'Shock shield', text: 'When your shield breaks, it zaps every ship nearby.' },
  // hull
  { id: 'mo_deflector', sys: 'hull', slot: 'a', name: 'Deflectors', text: 'Rock near you drifts out of your way.' },
  { id: 'cl_ram', sys: 'hull', slot: 'a', also: [['cl_ram', 1]], follow: [['cl_ram', 1]], name: 'Ram prow', text: 'Ramming hits hard, and a ram that kills costs no hull.' },
  { id: 'cl_shock', sys: 'hull', slot: 'a', name: 'Shock prow', text: 'Every ram zaps the ships near your target.' },
  { id: 'hl_blowout', sys: 'hull', slot: 'a', own: { name: 'Blowout panels', branch: 'close', cat: 'defence', tags: ['defence', 'armour', 'control'], text: 'Lose a plate and the ships nearby are thrown back and stunned.', apply: (s) => { s.blowout = true; } } },
  // the Arcade's own: repair drones (the Story patches plates with supplies)
  { id: 'df_repair', sys: 'hull', slot: 'a', also: [['df_repair', 2]], name: 'Repair drones', text: 'Repairs start sooner, go faster and mend more.' },
  { id: 'mo_bow', sys: 'hull', slot: 'b', also: [['mo_deflector', 1]], name: 'Rock breaker', text: 'Rock you push aside at speed cracks open for Cyrite.' },
  { id: 'cl_juggernaut', sys: 'hull', slot: 'b', name: 'Battering ram', text: 'An extra plate, and rams hit nearly twice as hard.' },
  { id: 'df_control', sys: 'hull', slot: 'b', name: 'Second chance', text: 'Once, a hit that would wreck you leaves you one plate.' },
  { id: 'hl_salvage', sys: 'hull', slot: 'b', own: { name: 'Scavenger', branch: 'close', cat: 'defence', tags: ['defence', 'armour', 'repair'], text: 'Every sixth kill mends a plate.', apply: (s) => { s.killMend = KILL_MEND; } } },
  // rig
  { id: 'ut_prospector', sys: 'rig', slot: 'a', name: 'Prospector', text: 'Rock gives up Cyrite more often.' },
  { id: 'ut_salvager', sys: 'rig', slot: 'a', name: 'Salvage drones', text: 'Repairs turn up more often, and boosters last longer.' },
  { id: 'ut_scanner', sys: 'rig', slot: 'a', name: 'Loot scanner', text: 'More boosters, and elites drop twice the Cyrite.' },
  { id: 'rg_scrambler', sys: 'rig', slot: 'a', own: { name: 'Scrambler', branch: 'utility', cat: 'ship', tags: ['utility', 'defence', 'control'], text: 'Nearby guns miss, and homing shots lose you.', apply: (s) => { s.jam = JAM.reach; } } },
  // the Arcade's own: quiet running
  { id: 'ut_quiet', sys: 'rig', slot: 'a', also: [['ut_quiet', 1]], name: 'Quiet running', text: 'Enemies spot you later, and calm spells last longer.' },
  { id: 'rx_flux', sys: 'rig', slot: 'b', also: [['rx_flux', 2]], name: 'Slipstream', text: 'The faster you fly, the faster your lasers refill.' },
  { id: 'rx_surge', sys: 'rig', slot: 'b', name: 'Surge core', text: 'Quick kills stack extra damage for a few seconds.' },
  { id: 'rx_flush', sys: 'rig', slot: 'b', name: 'Coolant flush', text: 'Each roll refills half your lasers and loads a torpedo.' },
  { id: 'rg_decoy', sys: 'rig', slot: 'b', own: { name: 'Decoy drone', branch: 'utility', cat: 'ship', tags: ['utility', 'evasion', 'control'], text: 'Each roll leaves a decoy that nearby guns shoot at.', apply: (s) => { s.rollDecoy = DECOY.life; } } },
];

/** The slot group a mod closes: one mod per slot. */
export const slotGroup = (sys: PartSystem, slot: 'a' | 'b'): string => `${sys}_${slot}`;

const markRows: UpgradeDef[] = MARKS.map((m) => ({
  id: markId(m.sys), name: m.name, branch: m.branch, cat: m.cat, kind: 'stat', max: 5, tags: m.tags, text: m.text, apply: m.apply,
}));

const modRows: UpgradeDef[] = MODS.map((m) => {
  if (m.own) {
    const o = m.own;
    return {
      id: m.id, name: o.name, branch: o.branch, cat: o.cat, kind: 'spec', max: 1, tags: o.tags,
      group: slotGroup(m.sys, m.slot), requires: [{ id: markId(m.sys), lv: SLOT_AT[m.slot] }], text: o.text, apply: o.apply,
    } satisfies UpgradeDef;
  }
  const base = L(m.id);
  const extra = m.also ?? [];
  return {
    id: m.id, name: m.name ?? base.name, branch: base.branch, cat: base.cat, kind: 'spec', max: 1, tags: base.tags,
    group: slotGroup(m.sys, m.slot), requires: [{ id: markId(m.sys), lv: SLOT_AT[m.slot] }],
    ...(base.locked ? { locked: true } : {}), ...(base.arcade ? { arcade: true } : {}), ...(base.system ? { system: base.system } : {}),
    text: m.text ?? (typeof base.text === 'string' ? base.text : base.text(1)),
    ...(m.follow ? { note: `Gets stronger at level ${FOLLOW_AT}.` } : base.note ? { note: base.note } : {}),
    apply: (s: Stats) => { base.apply(s, 1); for (const [id, n] of extra) run(s, id, id === m.id ? 2 : 1, id === m.id ? 1 + n : n); },
  };
});

/** Salvaged tech, in the player's words: whose ship it came off, and what it does (copy review, 26 December 2026). */
const TECH: Record<string, { name: string; text: string; note?: string }> = {
  tech_gutter: { name: 'Gang scatterguns', text: 'Every fourth laser shot hits three times as hard.' },
  tech_custody: { name: 'Custody lenses', text: 'Your lasers reach further and go through one more target. Torpedo blasts are wider.' },
  tech_office: { name: 'Secret police cloak', text: 'Roll, and enemies lose sight of you for a moment.', note: 'The big ships aren’t fooled.' },
  tech_voice: { name: 'Voice shield', text: 'Your shield comes back sooner and faster.' },
  tech_thren: { name: 'Thren snares', text: 'Anything your torpedoes and mines catch slows right down.' },
};

/** Fitted when its faction's capital ship is destroyed, never dealt. */
const techRows: UpgradeDef[] = Object.entries(TECH).map(([id, words]) => ({ ...L(id), ...words }));

/** Everything that can sit on the ship: the Marks, the mods, salvaged tech. */
/** The torpedo bay every ship leaves with (content/web.ts STOCK); the opening fits it at the work bay. */
const stockRows: UpgradeDef[] = [{ ...L('tp_bay') }];

export const PARTS: UpgradeDef[] = [...stockRows, ...markRows, ...modRows, ...techRows];

/** The system each Mark and mod belongs to. */
export const PART_SYSTEM: Record<string, PartSystem> = Object.fromEntries([
  ...MARKS.map((m) => [markId(m.sys), m.sys] as const),
  ...MODS.map((m) => [m.id, m.sys] as const),
]);
export const MOD_SLOT: Record<string, 'a' | 'b'> = Object.fromEntries(MODS.map((m) => [m.id, m.slot]));
export const MODS_OF = (sys: PartSystem, slot: 'a' | 'b'): string[] => MODS.filter((m) => m.sys === sys && m.slot === slot).map((m) => m.id);

/** Follow-ups at Mk V: mod id → the legacy rows it adds. */
export const FOLLOWS: Record<string, Array<[string, number]>> = Object.fromEntries(MODS.filter((m) => m.follow).map((m) => [m.id, m.follow!]));

// ── pairings ──────────────────────────────────────────────────────────────
// Two systems at Mk III, or a mod and a Mark: the bonus switches on by itself.

export interface Pairing { id: string; name: string; text: string; needs: Array<{ id: string; lv?: number }>; apply: (s: Stats) => void }

export const PAIRINGS: Pairing[] = [
  { id: 'sy_plasma_torps', name: L('sy_plasma_torps').name, text: L('sy_plasma_torps').text as string, needs: [{ id: markId('ordnance'), lv: PAIR_AT }, { id: markId('drive'), lv: PAIR_AT }], apply: (s) => L('sy_plasma_torps').apply(s, 1) },
  { id: 'sy_ramjet', name: L('sy_ramjet').name, text: L('sy_ramjet').text as string, needs: [{ id: markId('drive'), lv: PAIR_AT }, { id: markId('hull'), lv: PAIR_AT }], apply: (s) => L('sy_ramjet').apply(s, 1) },
  { id: 'sy_detonator', name: L('sy_detonator').name, text: L('sy_detonator').text as string, needs: [{ id: 'mn_layer' }, { id: markId('guns'), lv: PAIR_AT }], apply: (s) => L('sy_detonator').apply(s, 1) },
];

export const pairingOn = (p: Pairing, levels: Record<string, number>): boolean => p.needs.every((n) => (levels[n.id] ?? 0) >= (n.lv ?? 1));

/** Apply the follow-ups and pairings a build has earned (after the parts themselves). */
export function applyEarned(s: Stats, levels: Record<string, number>): void {
  for (const m of MODS) {
    if (!m.follow || !(levels[m.id] ?? 0) || (levels[markId(m.sys)] ?? 0) < FOLLOW_AT) continue;
    // a follow-up carries on from the levels the mod already applies (cl_ram: 1 and 2 with the mod, 3 at Mk V)
    for (const [id, n] of m.follow) {
      const done = (id === m.id ? 1 : 0) + (m.also?.filter(([a]) => a === id).reduce((k, [, v]) => k + v, 0) ?? 0);
      run(s, id, done + 1, done + n);
    }
  }
  for (const p of PAIRINGS) if (pairingOn(p, levels)) p.apply(s);
}

// ── old saves ─────────────────────────────────────────────────────────────
// Save v31 (25 December 2026): a ship fitted from the old 110-part list is refitted
// to the Marks and mods. Nothing is refunded, and nothing it had is taken away
// that a Mark can stand in for.

/** The system each old branch now belongs to. */
const BRANCH_SYSTEM: Partial<Record<Branch, PartSystem>> = {
  laser: 'guns', torpedo: 'ordnance', mine: 'ordnance', mobility: 'drive', plasma: 'drive',
  defence: 'defence', close: 'hull', utility: 'rig', reactor: 'rig',
};
/** The retired yard modules and the Mark each stands for (sim/modules.ts RETIRED). */
const RETIRED_MARK: Record<string, [PartSystem, number]> = {
  md_hardpoints: ['guns', 2], md_gunnery: ['guns', 3], md_plate: ['hull', 1], md_shop: ['hull', 3],
  md_projector: ['defence', 2], md_capacitor: ['defence', 3], md_racks: ['rig', 1], md_tractor: ['rig', 2],
};
/** Ids that are the same part before and after: the stock bay, the reactor, the signals and contacts kit, salvaged tech. */
const KEPT = /^(tp_bay|rx_core|tech_.*|md_(baffles|array|jammer|spoofer|ghost|ledger|names|dock))$/;

/** An old build's levels as Marks and mods: every two levels of a system's stat parts is a Mark; a mod it had keeps its slot. */
export function fromLegacy(old: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {}, stat: Partial<Record<PartSystem, number>> = {}, mark: Partial<Record<PartSystem, number>> = {};
  const lift = (sys: PartSystem, lv: number) => { mark[sys] = Math.max(mark[sys] ?? 0, lv); };
  for (const [id, lv] of Object.entries(old)) {
    if (!lv) continue;
    if (KEPT.test(id)) { out[id] = lv; continue; }
    const r = RETIRED_MARK[id];
    if (r) { lift(r[0], r[1]); continue; }
    const row = LEGACY_BY_ID[id], sys = row && BRANCH_SYSTEM[row.branch];
    if (row && sys && (row.kind === 'stat' || row.kind === 'system')) stat[sys] = (stat[sys] ?? 0) + lv;
  }
  for (const sys of SYSTEMS) if (stat[sys]) lift(sys, Math.ceil(stat[sys]! / 2));
  // a mod it had stays, one to a slot, and its system climbs to the Mark the slot opens at
  const taken = new Set<string>();
  for (const m of MODS) {
    if (!(old[m.id] ?? 0) || taken.has(slotGroup(m.sys, m.slot))) continue;
    taken.add(slotGroup(m.sys, m.slot));
    out[m.id] = 1;
    lift(m.sys, SLOT_AT[m.slot]);
  }
  for (const sys of SYSTEMS) if (mark[sys]) out[markId(sys)] = mark[sys]!;
  return out;
}

// ── the first time a mod works in flight ──────────────────────────────────
// One short Signal names it, once a journey (or once a run in the Arcade), so
// the player links what just happened to what they fitted (sim/world.ts `firstUse`).
export const FIRST_USE: Record<string, string> = {
  gn_ditch: 'Last plate · guns running hot',
  hl_blowout: 'Panel blown · ships thrown back',
  hl_salvage: 'Plate mended from the wreck',
  rg_scrambler: 'Their fire is going wide',
  rg_decoy: 'Decoy out · their guns chase it',
  ph_chain: 'Your lance jumped to the next ship',
  tp_well: 'Ships dragged into the well',
  df_flak: 'Incoming bolt shot down',
  df_reactive: 'Fire cleared round the hull',
  sy_arc_shield: 'Shield break arced into them',
  cl_shock: 'The ram shocked every ship close by',
  rx_flush: 'Roll vented · torpedo racked',
  rx_surge: 'Kills are stacking your damage',
};

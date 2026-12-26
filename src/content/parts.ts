import type { Stats } from '../sim/stats';
import { DECOY, JAM, KILL_MEND } from '../sim/tuning';
import { LEGACY_BY_ID } from './legacy-parts';
import type { Branch, UpgradeDef } from './upgrades';

// ── what can be fitted (the upgrades rework, December 2026) ───────────────
// Six systems, each a Mark ladder and two mod slots:
//
//   Guns      lasers            levels 1–5 · slot A at level 2 · slot B at level 4
//   Ordnance  torpedoes         (pick one of three or four mods in each slot;
//   Drive     drive, handling    taking one closes the others)
//   Defence   shields
//   Hull      plates, the frame  + the Reactor, which raises the Load rating
//   Rig       tractor, Cyrite
//
// The player sees a Mark as a level ("Laser battery, level 3"): no Mk, no
// numerals (owner, 26 December 2026). A Mark is one big step you can feel: each bundles what several of the old
// stat cards did (content/legacy-parts.ts). In the Story the ladder goes on
// past level 5 at a fading share (sim/build.ts `overhaul`) and a rising price.
// A mod changes how the ship flies or fights. At level 5 a system's mod gets
// its follow-up (`FOLLOWS`): the old second card of that specialisation.
// Pairings switch on by themselves when two systems both reach level 3.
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

/** A Mark's words say what the level being bought adds (the bay shows no list of figures on a card: the words do the work). */
interface MarkRow { sys: PartSystem; name: string; branch: Branch; cat: UpgradeDef['cat']; tags: string[]; text: (lv: number) => string; apply: (s: Stats, lv: number) => void }

const MARKS: MarkRow[] = [
  {
    sys: 'guns', name: 'Laser battery', branch: 'laser', cat: 'weapons', tags: ['laser', 'damage', 'rate'],
    text: (lv) => (lv % 2 ? 'Your lasers hit harder and fire faster.' : 'Your lasers hit harder, fire faster and reach further, from a bigger bank.'),
    // every Mark: harder and faster; every second: a bigger bank and longer reach
    apply: (s, lv) => { run(s, 'ph_emitters', lv); run(s, 'ph_capacitors', lv); if (lv % 2 === 0) { run(s, 'ph_bank', lv / 2); run(s, 'ph_lenses', lv / 2); } },
  },
  {
    sys: 'ordnance', name: 'Torpedo rack', branch: 'torpedo', cat: 'weapons', tags: ['torpedo', 'damage', 'tracking'],
    text: (lv) => (lv % 2 ? 'Bigger blasts, quicker reloads and room for one more torpedo.' : 'Bigger blasts, and torpedoes that turn tighter and lock on from further away.'),
    apply: (s, lv) => { run(s, 'tp_yield', lv); if (lv % 2) run(s, 'tp_magazine', (lv + 1) / 2); else run(s, 'tp_tracking', lv / 2); },
  },
  {
    sys: 'drive', name: 'Main drive', branch: 'mobility', cat: 'ship', tags: ['mobility', 'speed', 'evasion'],
    text: (lv) => (lv % 2 ? 'Quicker off the mark, and you turn faster.' : 'Quicker off the mark, more grip in the turns and a quicker barrel roll.'),
    apply: (s, lv) => { run(s, 'mo_impulse', lv); if (lv % 2) run(s, 'mo_thrusters', (lv + 1) / 2); else { run(s, 'mo_dampers', Math.min(2, lv / 2)); run(s, 'mo_jets', lv / 2); } },
  },
  {
    sys: 'defence', name: 'Shield', branch: 'defence', cat: 'defence', tags: ['defence', 'shield'],
    text: (lv) => (lv === 1 ? 'A second shield charge, and the shield comes back sooner.' : lv === 3 ? 'The shield comes back sooner, and you’re safe a moment longer after a hit.' : 'The shield comes back sooner and fills up faster.'),
    apply: (s, lv) => { if (lv === 1) run(s, 'df_shield', 1); run(s, 'df_regen', lv); if (lv === 3) run(s, 'df_bulkheads', 1); },
  },
  {
    sys: 'hull', name: 'Hull plating', branch: 'close', cat: 'defence', tags: ['defence', 'armour'],
    text: (lv) => (lv === 1 || lv === 3 ? 'One more hull plate between you and a breach.' : 'After a hit you’re untouchable for a little longer.'),
    // two plates reach the cap (CAPS.maxPlates): every other level keeps you untouchable longer, so none is bought for nothing
    apply: (s, lv) => { if (lv === 1 || lv === 3) run(s, 'df_armour', 1); else run(s, 'df_bulkheads', 1); },
  },
  {
    sys: 'rig', name: 'Ore rig', branch: 'utility', cat: 'ship', tags: ['utility', 'xp'],
    text: (lv) => (lv % 2 ? 'Your tractor pulls Cyrite in from further away.' : 'Longer tractor reach, and every pickup is worth more.'),
    apply: (s, lv) => { run(s, 'ut_tractor', lv); if (lv % 2 === 0) run(s, 'ut_matrix', lv / 2); },
  },
];

interface ModRow {
  id: string;
  sys: PartSystem;
  slot: 'a' | 'b';
  /** Legacy rows applied on top of the mod's own, with their levels. */
  also?: Array<[string, number]>;
  /** At level 5 of its system: these legacy rows too. */
  follow?: Array<[string, number]>;
  /** What the follow-up does, for the bay, where the legacy row's own words will not do. */
  grows?: string;
  /** Overrides of the legacy row. */
  name?: string;
  text?: string;
  /** A mod new in the rework, with no legacy row: its own name, words and rule. */
  own?: { name: string; branch: Branch; cat: UpgradeDef['cat']; tags: string[]; text: string; apply: (s: Stats) => void };
}

const MODS: ModRow[] = [
  // guns
  { id: 'ph_cone', sys: 'guns', slot: 'a', follow: [['ph_cone_wide', 1]], text: 'Every shot becomes a fan of three lances, each a bit weaker and shorter.' },
  { id: 'ph_lance', sys: 'guns', slot: 'a', follow: [['ph_lance_cap', 2]], text: 'Slower, heavier lances that hit far harder and punch through a line of hulls.' },
  { id: 'ph_chain', sys: 'guns', slot: 'a', follow: [['ph_chain_link', 1]] },
  { id: 'ph_array', sys: 'guns', slot: 'b', follow: [['ph_fire_control', 1]] },
  { id: 'ph_pierce', sys: 'guns', slot: 'b', also: [['ph_pierce', 1]], text: 'Each lance passes through two more targets.' },
  { id: 'ut_tactical', sys: 'guns', slot: 'b', also: [['ut_tactical', 2]], text: 'All your weapons hit about a fifth harder.' },
  { id: 'gn_ditch', sys: 'guns', slot: 'b', own: { name: 'Last ditch', branch: 'laser', cat: 'weapons', tags: ['laser', 'damage', 'rate'], text: 'On your last plate, every weapon hits 40% harder and your lasers fire a third faster.', apply: (s) => { s.lastDitch = true; } } },
  // ordnance
  { id: 'tp_heavy', sys: 'ordnance', slot: 'a', follow: [['tp_cluster', 1]], text: 'Huge blasts, but the rack holds one fewer and reloads slower.' },
  { id: 'tp_swarm', sys: 'ordnance', slot: 'a', follow: [['tp_swarm_volley', 1]], text: 'Each press fires three small torpedoes at different targets. Smaller blasts.' },
  { id: 'tp_precision', sys: 'ordnance', slot: 'a', follow: [['tp_painter', 1]] },
  { id: 'tp_well', sys: 'ordnance', slot: 'b' },
  { id: 'mn_layer', sys: 'ordnance', slot: 'b', also: [['mn_yield', 2], ['mn_racks', 1]], follow: [['mn_seekers', 1]], name: 'Mine layer' },
  // the Arcade's Graviton unlock: a mine layer whose mines drag hulls in
  { id: 'mn_gravity', sys: 'ordnance', slot: 'b', also: [['mn_layer', 1], ['mn_yield', 2], ['mn_racks', 1]] },
  { id: 'sy_arc_torps', sys: 'ordnance', slot: 'b' },
  // drive
  { id: 'mo_afterburner', sys: 'drive', slot: 'a' },
  { id: 'mo_evasion', sys: 'drive', slot: 'a' },
  { id: 'mo_drift', sys: 'drive', slot: 'a' },
  { id: 'pl_vent', sys: 'drive', slot: 'b', also: [['pl_heat', 1], ['pl_flow', 1]], follow: [['pl_ignite', 1]], name: 'Plasma vent' },
  { id: 'pl_corona', sys: 'drive', slot: 'b' },
  { id: 'pl_wake', sys: 'drive', slot: 'b' },
  // defence
  { id: 'df_flak', sys: 'defence', slot: 'a', also: [['df_flak_rate', 1]], follow: [['df_flak_rate', 2]] },
  { id: 'cl_arc', sys: 'defence', slot: 'a', also: [['cl_arc_power', 1]], follow: [['cl_arc_reach', 1]] },
  { id: 'df_reactive', sys: 'defence', slot: 'a' },
  { id: 'df_fortress', sys: 'defence', slot: 'b', text: 'One more hull plate and one more shield charge, for a little top speed.' },
  { id: 'df_regenerative', sys: 'defence', slot: 'b' },
  { id: 'sy_arc_shield', sys: 'defence', slot: 'b' },
  // hull
  { id: 'mo_deflector', sys: 'hull', slot: 'a' },
  { id: 'cl_ram', sys: 'hull', slot: 'a', also: [['cl_ram', 1]], follow: [['cl_ram', 1]], grows: 'Your rams hit harder still.', text: 'Ramming hits hard, and a ram that destroys its target costs no hull.' },
  { id: 'cl_shock', sys: 'hull', slot: 'a' },
  { id: 'hl_blowout', sys: 'hull', slot: 'a', own: { name: 'Blowout panels', branch: 'close', cat: 'defence', tags: ['defence', 'armour', 'control'], text: 'Losing a plate blasts the hulls near you back, hurts them and spoils their aim for a few seconds.', apply: (s) => { s.blowout = true; } } },
  // the Arcade's own: repair drones (the Story patches plates with supplies)
  { id: 'df_repair', sys: 'hull', slot: 'a', also: [['df_repair', 2]], text: 'Self-repair starts sooner, works faster, and mends a second plate in a quiet spell.' },
  { id: 'mo_bow', sys: 'hull', slot: 'b', also: [['mo_deflector', 1]], text: 'Rock near you drifts away, and rock shoved aside at speed cracks and gives up its Cyrite.' },
  { id: 'cl_juggernaut', sys: 'hull', slot: 'b', text: 'An extra hull plate and rams that hit nearly twice as hard, for a little top speed.' },
  { id: 'df_control', sys: 'hull', slot: 'b' },
  { id: 'hl_salvage', sys: 'hull', slot: 'b', own: { name: 'Salvage frame', branch: 'close', cat: 'defence', tags: ['defence', 'armour', 'repair'], text: 'Every sixth hull you destroy mends a plate from its wreck.', apply: (s) => { s.killMend = KILL_MEND; } } },
  // rig
  { id: 'ut_prospector', sys: 'rig', slot: 'a' },
  { id: 'ut_salvager', sys: 'rig', slot: 'a' },
  { id: 'ut_scanner', sys: 'rig', slot: 'a' },
  { id: 'rg_scrambler', sys: 'rig', slot: 'a', own: { name: 'Scrambler', branch: 'utility', cat: 'ship', tags: ['utility', 'defence', 'control'], text: 'Enemy guns close to you fire wide, and their seeking shots lose you.', apply: (s) => { s.jam = JAM.reach; } } },
  // the Arcade's own: quiet running
  { id: 'ut_quiet', sys: 'rig', slot: 'a', also: [['ut_quiet', 1]], text: 'Enemies notice you much later, and the quiet between fights lasts longer.' },
  { id: 'rx_flux', sys: 'rig', slot: 'b', also: [['rx_flux', 2]], text: 'The faster you fly, the faster your laser bank refills, a lot faster.' },
  { id: 'rx_surge', sys: 'rig', slot: 'b' },
  { id: 'rx_flush', sys: 'rig', slot: 'b' },
  { id: 'rg_decoy', sys: 'rig', slot: 'b', own: { name: 'Decoy drone', branch: 'utility', cat: 'ship', tags: ['utility', 'evasion', 'control'], text: 'Every roll leaves a decoy behind for three seconds, and the guns near it fire at the decoy.', apply: (s) => { s.rollDecoy = DECOY.life; } } },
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
    ...(m.follow ? { note: `At level ${FOLLOW_AT}: ${m.follow.map(([id]) => L(id).name.toLowerCase()).join(', ')}.` } : base.note ? { note: base.note } : {}),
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

/** Follow-ups at level 5: mod id → the legacy rows it adds. */
export const FOLLOWS: Record<string, Array<[string, number]>> = Object.fromEntries(MODS.filter((m) => m.follow).map((m) => [m.id, m.follow!]));
/** What each follow-up does, in a sentence (the bay shows it before the mod is chosen): mod id → words. */
export const GROWS: Record<string, string> = Object.fromEntries(MODS.filter((m) => m.follow).map((m) => {
  const row = L(m.follow![0]![0]);
  return [m.id, m.grows ?? (typeof row.text === 'string' ? row.text : row.text(1))];
}));

// ── pairings ──────────────────────────────────────────────────────────────
// Two systems at level 3, or a mod and a Mark: the bonus switches on by itself.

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
    // a follow-up carries on from the levels the mod already applies (cl_ram: 1 and 2 with the mod, 3 at level 5)
    for (const [id, n] of m.follow) {
      const done = (id === m.id ? 1 : 0) + (m.also?.filter(([a]) => a === id).reduce((k, [, v]) => k + v, 0) ?? 0);
      run(s, id, done + 1, done + n);
    }
  }
  for (const p of PAIRINGS) if (pairingOn(p, levels)) p.apply(s);
}


// ── ways: how each level is taken (owner, 26 December 2026) ───────────────
// The owner wanted more choice and a ship that feels built by hand: every
// level of a Mark is fitted one of two or three ways ("Harder hits", "Faster
// fire", "Longer reach"). The Mark's level still counts every way taken, so
// the slots, pairings and follow-ups open as before (and the Load and the
// price follow the Mark). A level with no way (fitted before the ways, or
// handed over by a berth) is the Mark's own all-round step, `MARKS` above.
// A way gives its `max` steps in full, then fades like a Mark past level 5,
// so a ship can lean hard one way, at a falling return. Its step is about
// what the Mark's five levels gave that axis, over two picks.
// Never reorder or rename an id here: saves keep them as levels.

export interface WayDef {
  id: string; sys: PartSystem; name: string; text: string;
  /** Steps given in full; past it they fade (sim/build.ts `overhaul`). */
  max: number;
  /** The figure its words promise: once the caps stop it, the way is full, whatever else it still nudges. */
  key?: keyof Stats;
  apply: (s: Stats) => void;
}

export const WAYS: WayDef[] = [
  { id: 'wy_guns_hard', sys: 'guns', name: 'Harder hits', max: 2, text: 'Each lance hits a lot harder.', apply: (s) => { s.laserDamage *= 1.75; } },
  { id: 'wy_guns_fast', sys: 'guns', name: 'Faster fire', max: 2, text: 'You fire a lot faster, and each shot takes less from the bank.', apply: (s) => { s.laserCooldown *= 0.69; s.bankShot *= 0.88; } },
  { id: 'wy_guns_far', sys: 'guns', name: 'Longer reach', max: 2, text: 'Your lances fly further, from a bigger bank that refills faster.', apply: (s) => { s.laserSpeed *= 1.18; s.laserLife *= 1.1; s.bankMax += 45; s.bankRefill *= 1.4; } },
  { id: 'wy_ord_blast', sys: 'ordnance', name: 'Bigger blasts', max: 2, text: 'Torpedoes hit a lot harder, over a wider blast.', apply: (s) => { s.torpDamage *= 1.75; s.torpBlast *= 1.18; } },
  { id: 'wy_ord_rack', sys: 'ordnance', name: 'Fuller rack', max: 3, key: 'torpRack', text: 'One more torpedo in the rack, and quicker reloads.', apply: (s) => { s.torpRack += 1; s.torpReload *= 0.85; } },
  { id: 'wy_ord_seek', sys: 'ordnance', name: 'Sharper seekers', max: 2, text: 'Torpedoes turn tighter and lock on from further off your nose.', apply: (s) => { s.torpTurn *= 1.35; s.torpSeek *= 1.12; s.torpCone += 0.22; } },
  { id: 'wy_drv_thrust', sys: 'drive', name: 'More thrust', max: 2, text: 'You get up to speed a lot quicker.', apply: (s) => { s.drive *= 1.42; } },
  { id: 'wy_drv_turn', sys: 'drive', name: 'Tighter turns', max: 2, text: 'You turn faster and slide less in the turns.', apply: (s) => { s.turn *= 1.18; s.grip += 0.04; } },
  { id: 'wy_drv_roll', sys: 'drive', name: 'Quicker rolls', max: 2, text: 'Your barrel roll comes round sooner, throws you further and covers you longer.', apply: (s) => { s.rollCooldown *= 0.8; s.rollKick *= 1.12; s.rollIframes += 0.05; } },
  { id: 'wy_def_deep', sys: 'defence', name: 'Deeper shield', max: 2, key: 'shieldMax', text: 'One more shield charge to soak up hits.', apply: (s) => { s.shieldMax += 1; s.shieldDelay *= 0.9; } },
  { id: 'wy_def_quick', sys: 'defence', name: 'Quicker shield', max: 2, text: 'The shield starts coming back sooner and fills up faster.', apply: (s) => { s.shieldRecharge *= 0.6; s.shieldDelay *= 0.75; } },
  { id: 'wy_hull_plate', sys: 'hull', name: 'Extra plate', max: 2, key: 'maxPlates', text: 'One more hull plate between you and a breach.', apply: (s) => { s.maxPlates += 1; } },
  { id: 'wy_hull_bulk', sys: 'hull', name: 'Bulkheads', max: 3, text: 'After a hit you’re untouchable for a little longer.', apply: (s) => { s.grace += 0.35; } },
  { id: 'wy_hull_ram', sys: 'hull', name: 'Ram plating', max: 2, text: 'Your rams hit a third harder.', apply: (s) => { s.ramDamage *= 1.35; } },
  { id: 'wy_rig_reach', sys: 'rig', name: 'Longer tractor', max: 2, text: 'Your tractor pulls Cyrite in from a lot further away.', apply: (s) => { s.tractor *= 1.8; } },
  { id: 'wy_rig_rich', sys: 'rig', name: 'Richer pickups', max: 2, text: 'Every Cyrite pickup is worth more.', apply: (s) => { s.xpMult *= 1.12; } },
  { id: 'wy_rig_drill', sys: 'rig', name: 'Finer drills', max: 2, text: 'Rock gives up Cyrite more often.', apply: (s) => { s.crystalChance *= 1.25; } },
];
export const WAY: Record<string, WayDef> = Object.fromEntries(WAYS.map((w) => [w.id, w]));
/** The ways a system's levels can be taken, in the bay's order. */
export const waysOf = (sys: PartSystem): WayDef[] => WAYS.filter((w) => w.sys === sys);
export const isWay = (id: string): boolean => WAY[id] !== undefined;
/** The Mark a way is a level of. */
export const markOfWay = (id: string): string => markId(WAY[id]!.sys);
/** Levels of a Mark taken some way. */
export const wayLevels = (levels: Record<string, number>, sys: PartSystem): number => waysOf(sys).reduce((n, w) => n + (levels[w.id] ?? 0), 0);
/** Levels of a Mark taken no way: fitted before the ways, or handed over by a berth. Each is the Mark's own all-round step. */
export const freeLevels = (levels: Record<string, number>, sys: PartSystem): number => Math.max(0, (levels[markId(sys)] ?? 0) - wayLevels(levels, sys));
/** The levels after one more of `id`: a way is a level of its Mark too. */
export const bump = (levels: Record<string, number>, id: string): Record<string, number> => {
  const out = { ...levels, [id]: (levels[id] ?? 0) + 1 };
  if (isWay(id)) { const mk = markOfWay(id); out[mk] = (levels[mk] ?? 0) + 1; }
  return out;
};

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

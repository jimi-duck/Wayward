import { Kit, type V3 } from './kit';
import { block } from './parts';

// ── what is bolted on ─────────────────────────────────────────────────────
// The Wayward grows as she is fitted (content/upgrades.ts): a launcher rail
// for the torpedo bay, a lens pod for each laser emitter, a plate for each
// step of armour. Each upgrade level is one small part here, in the hull's
// own materials, so the new work looks bolted on in primer and clean metal,
// never painted over. Model space, +X toward the bow, +Z starboard.
//
// Only what is fitted is built, merged into a single group (a few draw
// calls however much she carries), and rebuilt when a fit lands.

type Part = (k: Kit) => void;
const sides = (f: (sd: number) => void) => { f(-1); f(1); };

const HY = 0.1;
const FLANK = 0.5;

/**
 * The prow's stretch: the hull runs straight to x 0.82, then the taper that once ended at x 2.14 runs on to 2.72, so she is longer and
 * finer forward without a new body. Anything placed on the prow goes through this, so it stays on the plating; past the tip it moves
 * forward with it.
 */
const BOW_FROM = 0.82, BOW_WAS = 2.14, BOW_TIP = 2.72;
export function bow(x: number): number {
  if (x <= BOW_FROM) return x;
  if (x >= BOW_WAS) return x + BOW_TIP - BOW_WAS;
  return BOW_FROM + (x - BOW_FROM) * (BOW_TIP - BOW_FROM) / (BOW_WAS - BOW_FROM);
}

/** A bolted rail along the flank: tube, muzzle ring, cradle. */
function tube(k: Kit, sd: number, x0: number, x1: number, y: number, r = 0.065): void {
  const len = x1 - x0, mid = (x0 + x1) / 2;
  k.cyl('pipe', r, r, len, [mid, y, sd * FLANK], 'x', 10);
  k.cyl('dark', r * 1.35, r * 1.35, 0.08, [x1 - 0.02, y, sd * FLANK], 'x', 10);
  k.cyl('rubber', r * 0.8, r * 0.8, 0.02, [x1 + 0.025, y, sd * FLANK], 'x', 10);
  for (const x of [x0 + 0.1, mid, x1 - 0.14]) block(k, 'dark', [0.07, r * 2.7, 0.1], [x, y - 0.015, sd * (FLANK - 0.05)], [0, 0, 0], 0.012);
}

/** A round on a rail: a spare warhead riding above the tube. */
function round(k: Kit, sd: number, x0: number, x1: number, y: number): void {
  k.cyl('hull', 0.04, 0.04, x1 - x0, [(x0 + x1) / 2, y, sd * (FLANK + 0.02)], 'x', 8);
  k.cyl('orange', 0.036, 0.04, 0.03, [x1 + 0.01, y, sd * (FLANK + 0.02)], 'x', 8);
}

/** A plate of primer bolted over the hull, with a bolt at each corner. */
function plate(k: Kit, size: V3, pos: V3, rot: V3 = [0, 0, 0]): void {
  block(k, 'primer', size, pos, rot, 0.02);
  const [sx, sy, sz] = size;
  const long = sx >= sz ? 0 : 2;
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const off: V3 = long === 0 ? [a * (sx / 2 - 0.035), b * (sy / 2 - 0.035), 0] : [0, b * (sy / 2 - 0.035), a * (sz / 2 - 0.035)];
    const sd = Math.sign(pos[2]) || 1;
    k.box('hull', [0.02, 0.02, 0.02], [pos[0] + off[0], pos[1] + off[1], pos[2] + off[2] + (long === 0 ? sd * (sz / 2 + 0.006) : 0)]);
  }
}

/** The upgrade table: id → one part per level (index 0 is level 1). */
export const FITTED: Record<string, Part[]> = {
  // torpedo bay: twin launch rails on the flanks; the magazine hangs spare rounds above them; the specs add to the rig
  tp_bay: [(k) => sides((sd) => tube(k, sd, 0.2, 1.45, HY - 0.1))],
  tp_magazine: [
    (k) => sides((sd) => round(k, sd, 0.4, 1.2, HY + 0.04)),
    (k) => sides((sd) => round(k, sd, 0.4, 1.2, HY - 0.2)),
    (k) => sides((sd) => { block(k, 'dark', [0.34, 0.2, 0.12], [-0.05, HY - 0.06, sd * (FLANK + 0.03)], [0, 0, 0], 0.025); k.cyl('hull', 0.075, 0.075, 0.3, [-0.05, HY - 0.06, sd * (FLANK + 0.1)], 'x', 10); }),
  ],
  tp_swarm: [(k) => sides((sd) => {
    block(k, 'dark', [0.46, 0.14, 0.24], [0.62, 0.58, sd * 0.3], [0, 0, 0], 0.02);
    for (const z of [-0.06, 0.06]) for (const dz of [0, 1]) k.cyl('rubber', 0.032, 0.032, 0.5, [0.64, 0.67 + dz * 0.0, sd * 0.3 + z], 'x', 8);
  })],
  tp_heavy: [(k) => {
    block(k, 'dark', [0.9, 0.08, 0.3], [bow(1.1), -0.45, 0], [0, 0, 0], 0.02);
    k.cyl('pipe', 0.11, 0.11, bow(1.85) - 0.55, [(bow(1.85) + 0.55) / 2, -0.52, 0], 'x', 12);
    k.cyl('dark', 0.15, 0.15, 0.08, [bow(1.85), -0.52, 0], 'x', 12);
    k.cyl('rubber', 0.1, 0.1, 0.02, [bow(1.85) + 0.05, -0.52, 0], 'x', 12);
  }],
  // lasers: a lens pod on the prow flank for each emitter, then on the shoulders
  ph_emitters: [1.78, 1.5, 1.22].map(bow).map((x, i) => (k: Kit) => sides((sd) => {
    block(k, 'dark', [0.2, 0.11, 0.1], [x, HY + 0.13, sd * (0.36 + i * 0.045)], [0, sd * -0.12, 0], 0.02);
    k.cyl('pipe', 0.028, 0.034, 0.12, [x + 0.14, HY + 0.13, sd * (0.36 + i * 0.045)], 'x', 8);
    k.cyl('blue', 0.02, 0.02, 0.012, [x + 0.205, HY + 0.13, sd * (0.36 + i * 0.045)], 'x', 8);
  })).concat([0.1, -0.2].map((x) => (k: Kit) => sides((sd) => {
    block(k, 'dark', [0.22, 0.1, 0.1], [x, HY + 0.4, sd * 0.2], [0, 0, 0], 0.02);
    k.cyl('pipe', 0.028, 0.034, 0.12, [x + 0.15, HY + 0.4, sd * 0.2], 'x', 8);
    k.cyl('blue', 0.02, 0.02, 0.012, [x + 0.215, HY + 0.4, sd * 0.2], 'x', 8);
  }))),
  ph_cone: [(k) => {
    k.cyl('pipe', 0.15, 0.06, 0.26, [bow(2.36), 0.04, 0], 'x', 12, true);
    k.cyl('dark', 0.16, 0.16, 0.03, [bow(2.49), 0.04, 0], 'x', 12);
  }],
  ph_lance: [(k) => sides((sd) => {
    k.cyl('pipe', 0.022, 0.022, 0.7, [bow(2.44), 0.04, sd * 0.1], 'x', 8);
    k.cyl('dark', 0.04, 0.04, 0.06, [bow(2.77), 0.04, sd * 0.1], 'x', 8);
  })],
  // armour: primer plates over the flanks and belly; bulkheads ribbed along the shoulders
  df_armour: [
    (k) => sides((sd) => plate(k, [0.7, 0.3, 0.05], [-1.0, HY, sd * 0.49])),
    (k) => sides((sd) => plate(k, [0.7, 0.26, 0.05], [-1.75, HY - 0.02, sd * 0.49])),
  ],
  df_bulkheads: [
    (k) => sides((sd) => { for (const x of [-0.15, 0.1, 0.35]) block(k, 'hull', [0.05, 0.5, 0.08], [x, HY + 0.02, sd * 0.5], [0, 0, 0], 0.012); }),
    (k) => { for (const x of [-1.7, -1.2, -0.7, -0.2]) block(k, 'primer', [0.4, 0.04, 0.5], [x, -0.52, 0], [0, 0, 0], 0.015); },
  ],
  df_fortress: [(k) => { block(k, 'primer', [1.2, 0.05, 0.4], [bow(2.15) - 0.1, HY - 0.24, 0], [0, 0, 0.06], 0.02); block(k, 'dark', [0.5, 0.2, 0.06], [bow(2.3), HY - 0.18, 0], [0, 0, 0.06], 0.02); }],
  df_shield: [(k) => sides((sd) => {
    k.cyl('dark', 0.09, 0.11, 0.1, [1.05, 0.5, sd * 0.3], 'y', 10);
    k.cyl('blue', 0.06, 0.06, 0.02, [1.05, 0.565, sd * 0.3], 'y', 10);
  })],
  // mines: a rack astern under the keel, and a mine in it per rack
  mn_layer: [(k) => { block(k, 'dark', [0.5, 0.1, 0.36], [-2.15, -0.5, 0], [0, 0, 0], 0.02); k.cyl('hull', 0.045, 0.045, 0.3, [-2.15, -0.43, 0], 'z', 8); }],
  mn_racks: [-1.9, -2.15, -2.4].map((x) => (k: Kit) => sides((sd) => {
    k.cyl('dark', 0.075, 0.075, 0.07, [x, -0.6, sd * 0.1], 'y', 10);
    k.cyl('orange', 0.03, 0.03, 0.075, [x, -0.6, sd * 0.1], 'y', 6);
  })),
  pl_vent: [(k) => { block(k, 'dark', [0.34, 0.1, 0.3], [-2.35, 0.56, 0], [0, 0, 0], 0.02); for (const z of [-0.09, 0, 0.09]) k.box('orange', [0.2, 0.012, 0.03], [-2.33, 0.62, z]); }],
  // arc and tractor
  cl_arc: [(k) => sides((sd) => { k.cyl('pipe', 0.012, 0.03, 0.5, [0.25, -0.04, sd * 1.12], 'x', 6); k.cyl('blue', 0.016, 0.016, 0.03, [0.52, -0.04, sd * 1.12], 'x', 6); })],
  ut_tractor: [
    (k) => { k.cyl('dark', 0.12, 0.16, 0.08, [bow(1.7), -0.33, 0], 'y', 12); k.cyl('rubber', 0.1, 0.1, 0.01, [bow(1.7), -0.375, 0], 'y', 12); },
    (k) => k.ring('hull', 0.2, 0.012, [bow(1.7), -0.38, 0], 'y', 16),
    (k) => { k.ring('hull', 0.27, 0.012, [bow(1.7), -0.38, 0], 'y', 20); k.cyl('blue', 0.03, 0.03, 0.012, [bow(1.7), -0.385, 0], 'y', 8); },
  ],
  // ── the mods (the upgrades rework): one part each, where its slot lives on her ──
  // guns, slot A, on the prow: chain lances wind coils round the lance pods
  ph_chain: [(k) => sides((sd) => {
    k.cyl('pipe', 0.026, 0.026, 0.5, [bow(2.3), 0.04, sd * 0.12], 'x', 8);
    for (const x of [2.18, 2.42]) k.ring('pipe', 0.045, 0.01, [bow(x), 0.04, sd * 0.12], 'x', 10);
    k.ring('blue', 0.045, 0.008, [bow(2.3), 0.04, sd * 0.12], 'x', 10);
  })],
  // guns, slot B, on the spine forward of the bridge
  ph_array: [(k) => {
    k.cyl('pipe', 0.016, 0.016, 0.26, [0.8, 0.66, 0], 'y', 6);
    k.cyl('dark', 0.13, 0.025, 0.05, [0.8, 0.8, 0], 'y', 14);
    k.cyl('blue', 0.022, 0.022, 0.02, [0.8, 0.83, 0], 'y', 8);
  }],
  ph_pierce: [(k) => {
    k.cyl('pipe', 0.04, 0.04, 1.3, [1.05, 0.6, 0], 'x', 10);
    k.cyl('dark', 0.065, 0.065, 0.12, [1.7, 0.6, 0], 'x', 10);
    for (const x of [0.6, 1.05, 1.5]) block(k, 'dark', [0.08, 0.1, 0.12], [x, 0.54, 0], [0, 0, 0], 0.012);
  }],
  ut_tactical: [(k) => {
    k.cyl('dark', 0.1, 0.13, 0.09, [0.8, 0.6, 0], 'y', 14);
    k.cyl('blue', 0.05, 0.07, 0.03, [0.8, 0.66, 0], 'y', 12);
  }],
  gn_ditch: [(k) => sides((sd) => {
    block(k, 'dark', [0.36, 0.12, 0.1], [0.75, 0.56, sd * 0.12], [0, 0, 0], 0.015);
    for (const x of [0.65, 0.75, 0.85]) k.box('orange', [0.03, 0.125, 0.105], [x, 0.56, sd * 0.12]);
  })],
  // ordnance, slot A: a painter turret under the bow
  tp_precision: [(k) => {
    k.cyl('dark', 0.08, 0.11, 0.08, [bow(1.35), -0.42, 0], 'y', 12);
    k.cyl('pipe', 0.02, 0.025, 0.24, [bow(1.35) + 0.14, -0.45, 0], 'x', 8);
    k.cyl('blue', 0.016, 0.016, 0.01, [bow(1.35) + 0.265, -0.45, 0], 'x', 8);
  }],
  // ordnance, slot B, astern under the keel
  mn_gravity: [(k) => {
    block(k, 'dark', [0.5, 0.1, 0.36], [-2.15, -0.5, 0], [0, 0, 0], 0.02);
    k.ring('blue', 0.13, 0.014, [-2.15, -0.57, 0], 'y', 16);
    k.cyl('hull', 0.05, 0.05, 0.06, [-2.15, -0.58, 0], 'y', 10);
  }],
  tp_well: [(k) => {
    k.cyl('dark', 0.09, 0.09, 0.09, [-1.6, -0.56, 0], 'y', 12);
    k.ring('pipe', 0.13, 0.01, [-1.6, -0.56, 0], 'x', 16);
    k.ring('pipe', 0.13, 0.01, [-1.6, -0.56, 0], 'z', 16);
    k.ring('blue', 0.13, 0.008, [-1.6, -0.56, 0], 'y', 16);
  }],
  sy_arc_torps: [(k) => sides((sd) => { for (const x of [0.95, 1.15, 1.35]) k.ring('blue', 0.09, 0.008, [x, HY - 0.1, sd * FLANK], 'x', 12); })],
  // drive, slot A, round the stern
  mo_afterburner: [(k) => sides((sd) => { for (const x of [-2.25, -2.45]) block(k, 'dark', [0.12, 0.06, 0.16], [x, HY + 0.12, sd * 0.52], [0, 0, 0], 0.012); k.box('orange', [0.3, 0.012, 0.05], [-2.35, HY + 0.155, sd * 0.52]); })],
  mo_evasion: [(k) => sides((sd) => {
    block(k, 'dark', [0.2, 0.08, 0.12], [-1.4, HY + 0.02, sd * 0.53], [0, 0, 0], 0.015);
    for (const y of [-0.025, 0.025]) k.cyl('rubber', 0.022, 0.03, 0.05, [-1.4, HY + 0.02 + y, sd * 0.6], 'z', 8);
  })],
  mo_drift: [(k) => sides((sd) => { block(k, 'hull', [0.42, 0.03, 0.22], [-2.1, -0.42, sd * 0.3], [sd * 0.35, 0, 0], 0.012); })],
  // drive, slot B, on the stern deck
  pl_corona: [(k) => sides((sd) => { k.cyl('pipe', 0.02, 0.02, 1.6, [-1.3, 0.5, sd * 0.4], 'x', 6); for (const x of [-2, -1.3, -0.6]) k.cyl('orange', 0.03, 0.03, 0.03, [x, 0.53, sd * 0.4], 'y', 8); })],
  pl_wake: [(k) => sides((sd) => { block(k, 'dark', [0.3, 0.14, 0.1], [-2.35, 0.55, sd * 0.22], [0, 0, 0], 0.02); k.box('orange', [0.012, 0.08, 0.06], [-2.505, 0.55, sd * 0.22]); })],
  // defence, slot A, on the foredeck by the shield emitters
  df_flak: [(k) => sides((sd) => {
    k.cyl('dark', 0.07, 0.08, 0.06, [1.35, 0.5, sd * 0.22], 'y', 10);
    for (const dz of [-0.025, 0.025]) k.cyl('pipe', 0.012, 0.012, 0.18, [1.45, 0.53, sd * 0.22 + dz], 'x', 6);
  })],
  df_reactive: [(k) => sides((sd) => { for (const [x, y] of [[0.35, HY + 0.12], [0.6, HY + 0.12], [0.475, HY - 0.08]]) block(k, 'primer', [0.2, 0.16, 0.04], [x!, y!, sd * 0.515], [0, 0, 0], 0.03); })],
  // defence, slot B
  df_regenerative: [(k) => sides((sd) => { for (const y of [HY - 0.12, HY - 0.18]) k.box('blue', [1.1, 0.012, 0.012], [-0.4, y, sd * 0.505]); })],
  sy_arc_shield: [(k) => sides((sd) => { k.cyl('pipe', 0.01, 0.02, 0.24, [1.05, 0.68, sd * 0.42], 'y', 6); k.cyl('blue', 0.018, 0.018, 0.02, [1.05, 0.8, sd * 0.42], 'y', 6); })],
  // hull, slot A, on the prow and the flanks
  mo_deflector: [(k) => sides((sd) => { block(k, 'dark', [0.3, 0.05, 0.12], [bow(1.75), -0.1, sd * 0.3], [0, sd * -0.2, 0], 0.012); k.box('blue', [0.22, 0.012, 0.02], [bow(1.75), -0.07, sd * 0.33]); })],
  cl_ram: [(k) => { k.wedge('primer', [[0, -0.18], [0.34, -0.03], [0.34, 0.03], [0, 0.18]], 0.08, [bow(2.05), -0.12, 0]); }],
  cl_shock: [(k) => {
    k.wedge('primer', [[0, -0.18], [0.34, -0.03], [0.34, 0.03], [0, 0.18]], 0.08, [bow(2.05), -0.12, 0]);
    sides((sd) => { k.cyl('pipe', 0.008, 0.016, 0.2, [bow(2.05) + 0.3, -0.12, sd * 0.07], 'x', 6); k.cyl('blue', 0.014, 0.014, 0.014, [bow(2.05) + 0.4, -0.12, sd * 0.07], 'x', 6); });
  }],
  hl_blowout: [(k) => sides((sd) => { plate(k, [0.5, 0.22, 0.04], [-0.35, HY + 0.12, sd * 0.5]); k.box('orange', [0.5, 0.012, 0.045], [-0.35, HY + 0.235, sd * 0.5]); })],
  df_repair: [(k) => { block(k, 'dark', [0.3, 0.1, 0.24], [-1.25, 0.55, 0], [0, 0, 0], 0.02); k.cyl('pipe', 0.04, 0.05, 0.03, [-1.25, 0.615, 0], 'y', 10); }],
  // hull, slot B
  mo_bow: [(k) => { k.wedge('primer', [[0, -0.32], [0.5, -0.06], [0.5, 0.06], [0, 0.32]], 0.05, [bow(1.7), -0.3, 0]); }],
  cl_juggernaut: [(k) => sides((sd) => { block(k, 'primer', [0.8, 0.36, 0.07], [bow(1.4), HY - 0.02, sd * 0.36], [0, sd * -0.18, 0], 0.03); })],
  df_control: [(k) => {
    block(k, 'dark', [0.26, 0.14, 0.2], [-1.6, 0.56, 0], [0, 0, 0], 0.02);
    sides((sd) => k.pipeTo('pipe', [-1.6, 0.6, sd * 0.1], [-1.15, 0.52, sd * 0.2], 0.014));
  }],
  hl_salvage: [(k) => {
    k.cyl('dark', 0.07, 0.09, 0.06, [-0.95, 0.53, 0.15], 'y', 10);
    k.pipeTo('pipe', [-0.95, 0.56, 0.15], [-0.65, 0.78, 0.15], 0.022);
    k.pipeTo('pipe', [-0.65, 0.78, 0.15], [-0.4, 0.66, 0.15], 0.018);
    sides((sd) => k.pipeTo('dark', [-0.4, 0.66, 0.15], [-0.36, 0.6, 0.15 + sd * 0.03], 0.012));
  }],
  // rig, slot A, under the belly and on the aft deck
  ut_prospector: [(k) => { k.cyl('dark', 0.08, 0.1, 0.08, [0.3, -0.46, 0], 'y', 12); k.cyl('pipe', 0.0, 0.06, 0.16, [0.3, -0.58, 0], 'y', 10); }],
  ut_salvager: [(k) => { block(k, 'dark', [0.4, 0.08, 0.28], [0.3, -0.48, 0], [0, 0, 0], 0.02); sides((sd) => block(k, 'hull', [0.1, 0.04, 0.08], [0.3, -0.54, sd * 0.07], [0, 0, 0], 0.01)); }],
  ut_scanner: [(k) => sides((sd) => { k.cyl('pipe', 0.008, 0.012, 0.36, [-0.6, 0.7, sd * 0.12], 'y', 6); k.cyl('blue', 0.012, 0.012, 0.012, [-0.6, 0.885, sd * 0.12], 'y', 6); })],
  rg_scrambler: [(k) => {
    for (const z of [-0.12, 0, 0.12]) k.cyl('pipe', 0.009, 0.012, 0.3, [-0.6, 0.67, z], 'y', 6);
    for (const y of [0.62, 0.72]) k.box('dark', [0.02, 0.02, 0.3], [-0.6, y, 0]);
  }],
  ut_quiet: [(k) => sides((sd) => { for (const x of [-1.95, -2.15, -2.35]) block(k, 'rubber', [0.05, 0.3, 0.06], [x, HY + 0.05, sd * 0.56], [0, 0, 0], 0.01); })],
  // rig, slot B, amidships on the spine
  rx_flux: [(k) => { k.cyl('dark', 0.05, 0.05, 0.4, [-0.95, 0.56, 0], 'x', 10); for (const x of [-1.08, -0.95, -0.82]) k.ring('blue', 0.075, 0.012, [x, 0.56, 0], 'x', 12); }],
  rx_surge: [(k) => { k.cyl('dark', 0.1, 0.1, 0.18, [-0.95, 0.6, 0], 'y', 12); k.ring('blue', 0.102, 0.01, [-0.95, 0.63, 0], 'y', 16); k.cyl('hull', 0.06, 0.06, 0.03, [-0.95, 0.7, 0], 'y', 10); }],
  rx_flush: [(k) => sides((sd) => { k.cyl('hull', 0.06, 0.06, 0.4, [-0.95, 0.57, sd * 0.09], 'x', 10); k.cyl('dark', 0.065, 0.065, 0.03, [-0.95, 0.57, sd * 0.09], 'x', 10); })],
  rg_decoy: [(k) => {
    block(k, 'dark', [0.34, 0.05, 0.2], [-0.95, 0.53, 0], [0, 0, 0], 0.015);
    k.wedge('hull', [[-0.12, -0.07], [0.12, 0], [-0.12, 0.07]], 0.05, [-0.95, 0.58, 0]);
    k.box('orange', [0.02, 0.02, 0.02], [-1.06, 0.6, 0]);
  }],
  // the Reactor: a housing on the aft deck, a band of light for each step
  rx_core: [1, 2, 3].map((i) => (k: Kit) => {
    if (i === 1) { k.cyl('dark', 0.14, 0.16, 0.12, [-1.85, 0.56, 0], 'y', 14); k.cyl('hull', 0.1, 0.1, 0.03, [-1.85, 0.635, 0], 'y', 12); }
    k.ring('blue', 0.155, 0.008, [-1.85, 0.5 + i * 0.03, 0], 'y', 18);
  }),
  // thrusters: a manoeuvring block each at the bow, stern and shoulder
  mo_thrusters: [1.65, -2.2, 0.75].map((x) => (k: Kit) => sides((sd) => {
    block(k, 'dark', [0.16, 0.1, 0.07], [bow(x), HY + 0.02, sd * (x > 1.5 ? 0.3 : 0.5)], [0, 0, 0], 0.015);
    k.cyl('rubber', 0.03, 0.04, 0.05, [bow(x), HY + 0.02, sd * (x > 1.5 ? 0.36 : 0.56)], 'z', 8);
  })),
};

/** The parts each Mark grew from (content/parts.ts), at the levels it carries them: what the hull shows for it. */
function asFitted(levels: Record<string, number>): Record<string, number> {
  const m = (id: string) => levels[id] ?? 0, half = (n: number) => Math.ceil(n / 2);
  return {
    ...levels,
    ph_emitters: m('mk_guns'),
    tp_magazine: half(m('mk_ordnance')),
    mo_thrusters: half(m('mk_drive')),
    df_shield: m('mk_defence') > 0 ? 1 : 0,
    df_armour: half(m('mk_hull')),
    df_bulkheads: Math.floor(m('mk_hull') / 2) + (m('mk_defence') >= 3 ? 1 : 0),
    ut_tractor: m('mk_rig'),
    mn_racks: m('mn_layer'),
  };
}

/** How many levels of each fitting show. */
export function shown(raw: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {}, levels = asFitted(raw);
  for (const id of Object.keys(FITTED)) {
    const n = Math.min(levels[id] ?? 0, FITTED[id]!.length);
    if (n > 0) out[id] = n;
  }
  return out;
}

/** A stable key for what is shown: the hull rebuilds only when this changes. */
export const fitKey = (s: Record<string, number>): string => Object.keys(s).sort().map((id) => `${id}${s[id]}`).join(',');

export function buildFits(s: Record<string, number>): Kit {
  const k = new Kit();
  for (const id of Object.keys(s)) for (let i = 0; i < s[id]!; i++) FITTED[id]![i]!(k);
  return k;
}

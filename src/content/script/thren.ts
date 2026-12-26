import type { Row } from '../../sim/script';
import { after, flag, notice, objective } from './kit';

// ── the Thren, rising ─────────────────────────────────────────────────────
// One meeting a leg, each closer than the last (docs/ROAD.md): the Slow Door,
// Low Harrow, Saltmarsh, Stillwater (here), Cradle Gap, Lucky Haven,
// Hollowforge and Ghostcinder (here), the Threshold. Gunfire with Thren close
// by draws more (sim/world.ts gunfireDraws); the first time, a notice says so.

export const THREN_ROWS: Row[] = [
  // the rule, told once, wherever it first happens
  notice('tn_drawn', '*', flag('thren_drawn'), 'white', 'They heard that', 'shooting brings more Thren'),

  // Ghostcinder: the crossing, with no fighting
  objective('tn_cinder_hint', 'h_cinder', after('hg_objective', 4), undefined, 'Hold your fire. Shooting brings more.'),
];

import type { Row } from '../../sim/script';
import { arrive, notice } from './kit';

// ── the chases (content/road.ts LEG_CHASES, sim/journey.ts chaseAt) ─────────
// One hunted stop a leg, each with a red notice on arrival saying who comes
// and why. In the Belt, Custody stops every hull at Kiln: pickets come fast
// there and at Tarik's Lamps, and wait at the Scrapgate. Inside a hub these
// stops are places and nobody hunts her there (sim/journey.ts skips the
// chase), so the notice stays off too: it went on announcing cutters, a cordon
// and Foundry drones that never came (25 December 2026).

const ROAD = { if: { not: ['hubs'] } };

export const CHASE_ROWS: Row[] = [
  notice('lc_branford', 'branford', arrive(4), 'red', 'Custody patrol', 'they’ve got your description', ROAD),
  notice('lc_gannet', 'm_gannet', arrive(4), 'red', 'Kellern security', 'they’re watching the gate', ROAD),
  notice('lc_still', 'd_still', arrive(4), 'red', 'Custody’s behind you', 'they follow you into the swarm', ROAD),
  notice('lc_torch', 'y_torch', arrive(4), 'red', 'Yard security', 'they want the yard kept quiet', ROAD),
  notice('lc_penny', 'f_penny', arrive(4), 'red', 'The Governor’s patrol', 'everyone wants your copy', ROAD),
  notice('lc_forge', 'h_forge', arrive(4), 'red', 'Factory drones', 'the Voice knows you’re here', ROAD),
  notice('lc_dusk', 'l_dusk', arrive(4), 'red', 'Calloway’s patrol', 'she wants you slowed down', ROAD),
  // Kiln's cordon (sim/cordon.ts): the pickets wait on the lane; the chase comes only if they see her
  notice('bc_kiln', 'b_kiln', arrive(4), 'amber', 'Custody checkpoint ahead', 'they stop every ship here', ROAD),
  notice('bc_tarik', 'b_tarik', arrive(4), 'red', 'Still being hunted', 'patrol ships, out of Kiln', ROAD),
];

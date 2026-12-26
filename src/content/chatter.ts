import type { Caller } from '../sim/comms';
import type { SystemKind } from './systems';

// ── radio chatter ─────────────────────────────────────────────────────────
// The lightest weight of transmission: one line, no answer, a few seconds on
// the radio strip, then gone (sim/desk.ts decides when). Rows, not code: who
// says it, what, and when it fits. `on` is the moment: the arrival, a fight
// won, a hold nearly full, or the quiet between. Lines never ask anything
// of the player and never carry a fact the story depends on.

export type Moment = 'arrive' | 'won' | 'haul' | 'calm';

export interface Chatter {
  id: string;
  from: string;
  caller: Caller;
  text: string;
  on: Moment[];
  /** Only in these kinds of system, and only once the Net holds (true) or not (false) the system. */
  kind?: SystemKind[];
  netted?: boolean;
}

export const CHATTER: Chatter[] = [
  { id: 'lane_notice', from: 'Gate Control', caller: 'custody', on: ['arrive'], kind: ['port', 'contested', 'gate'], text: '“Attention, all ships: stick to the marked route. We search whoever we like.”' },
  { id: 'lane_dark', from: 'Gate beacon', caller: 'unknown', on: ['arrive'], kind: ['transit', 'edge'], text: '“No ships reported. No ships expected.”' },
  { id: 'claim_chatter', from: 'Claim crew', caller: 'miners', on: ['arrive', 'calm'], kind: ['mining'], text: '“That’s the third go at this bit, and it’s still thin. Try the far side.”' },
  { id: 'pit_boss', from: 'Pit boss', caller: 'miners', on: ['arrive'], kind: ['mining'], text: '“Keep your cutters off the route, please. Somebody’s working that rock.”' },
  { id: 'depot_ping', from: 'Depot', caller: 'frontier', on: ['arrive'], kind: ['port'], text: '“Dock’s open. Two berths free, and one of them’s not what it says.”' },
  { id: 'net_notice', from: 'Old Sentinel', caller: 'office', on: ['arrive', 'calm'], netted: true, text: '“This system is protected by Custody. Welcome.”' },
  { id: 'net_static', from: 'Half a Sentinel', caller: 'unknown', on: ['calm'], netted: false, text: '“…unregistered ship… no, never mind. Carry on.”' },
  { id: 'hauler_grumble', from: 'Ore hauler', caller: 'guild', on: ['calm'], text: '“Hold’s heavy and the dock’s a day away. Why do I do this?”' },
  { id: 'tug_song', from: 'Tug', caller: 'frontier', on: ['calm'], text: '“…and the Wayward went down with all of her ore. Somebody write a better verse.”' },
  { id: 'kid_scanner', from: 'Kid with a scanner', caller: 'unknown', on: ['calm'], kind: ['port', 'transit'], text: '“Is that the stolen one? The orange one? Cool.”' },
  { id: 'patrol_bored', from: 'Custody patrol', caller: 'custody', on: ['calm'], kind: ['contested', 'port', 'gate'], text: '“Patrol four, nothing to report. Nothing to report. Still nothing.”' },
  { id: 'gutter_laugh', from: 'Gang crew', caller: 'gutter', on: ['calm', 'won'], kind: ['contested', 'transit'], text: '“Somebody’s got to lose today, and it’s not us. Keep flying.”' },
  { id: 'salvor_call', from: 'Scrapper', caller: 'miners', on: ['won'], text: '“Nice flying! I’ll be along for the bits, if you don’t mind.”' },
  { id: 'medic_beacon', from: 'Rescue beacon', caller: 'unknown', on: ['won'], text: '“Automated message: wreckage detected. No survivors requested.”' },
  { id: 'dock_gossip', from: 'Free dock', caller: 'frontier', on: ['won', 'calm'], kind: ['port'], text: '“Heard shooting out your way. Bring us the scrap, and we’ll say we didn’t.”' },
  { id: 'old_hand', from: 'Old hand', caller: 'miners', on: ['haul'], text: '“Heavy ships turn slow. Chuck out what you don’t use.”' },
  { id: 'cargo_cheer', from: 'Barge', caller: 'frontier', on: ['haul'], text: '“That’s a lot of iron on one ship. They pay by the Cyrite, you know, not the pound.”' },
  { id: 'drift_hum', from: 'Drift fleet', caller: 'unknown', on: ['calm'], kind: ['transit', 'edge', 'mining'], text: '“Don’t mind us, we’re only passing. The ships are old, and so are we.”' },
  { id: 'pilot_wave', from: 'Passing freighter', caller: 'guild', on: ['calm'], text: '“It’s clear up ahead. I never told you that.”' },
  { id: 'wake_report', from: 'Weather desk', caller: 'office', on: ['calm', 'arrive'], text: '“Not much dust, and the gates are quiet. A good day to be nobody.”' },
  { id: 'edge_voice', from: 'Edge Sentinel', caller: 'unknown', on: ['arrive', 'calm'], kind: ['edge', 'gate'], text: '“Automated warning. You are leaving mapped space. No map past this point has been updated in twenty-five years. Fly carefully.”' },
];

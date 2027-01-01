import type { AlienKind, Faction } from '../sim/enemies';

// ── echoes: the relay shows the night the gates closed ────────────────────
// Story delivery plan, pillar 1 (owner, 4 December 2026). A hub's relay
// recorded the Severance. As it wakes it plays the night back in the world:
// translucent hulls on the paths they flew, for a few seconds, while she keeps
// the helm. Nothing in an echo can be shot or hit. ADA-1 says what it is at
// the first one (`aloud`); after that Juno knows one when she sees it, and the
// line is in the archive (owner, 1 January 2027).
//
// A path point is [seconds, along, across] in the relay's own frame: `along`
// runs from the relay toward the Jump Gate, `across` to starboard of that.

export interface EchoActor {
  kind: AlienKind;
  /** The hull's lines are its faction's (render/hulls.ts); the echo draws them all in one ghost light. */
  faction: Faction;
  /** Who it was, for the docs and tests. */
  who: string;
  path: Array<[t: number, along: number, across: number]>;
}

export interface EchoDef {
  /** The hub stop (content/hubs.ts) whose relay holds it. */
  stop: string;
  /** How long it plays (seconds), fades included. */
  secs: number;
  /** What it shows, in ADA-1's words (English, for t()): the archive has it, and she says it as the first one begins. */
  line: string;
  aloud?: true;
  actors: EchoActor[];
}

/** The flag an echo leaves once it has played: it plays once. */
export const echoFlag = (stop: string): string => `echo_${stop}`;

/** The recorded hulls are drawn this much larger than life: the relay throws them up round her, a projection, not a fleet. */
export const ECHO_SCALE = 1.8;

/** Seconds an echo takes to come up out of nothing, and to go back. */
export const ECHO_FADE = 1.6;

export const ECHOES: EchoDef[] = [
  {
    // Halden: Ada's tender and Ilse's skiff run for the gate side by side; Custody comes out of the ring and turns them back, and a
    // cutter lays alongside the tender as she goes (the order, carried out). The Wall already holds all of it; now she sees it.
    stop: 'halden',
    secs: 18,
    line: '“Look. That’s Arthur’s memory of that night. That’s Ada’s ship, and Ilse’s beside it. I remember Ilse’s voice, but not her face. They took that off me.”',
    aloud: true,
    actors: [
      { kind: 'freighter', faction: 'custody', who: 'Ada’s ship',
        path: [[0, -110, -16], [7, -40, -14], [10, -18, -12], [13, -26, -30], [18, -95, -70]] },
      { kind: 'scout', faction: 'gutter', who: 'Ilse’s ship',
        path: [[0, -105, 16], [7, -38, 14], [10, -20, 16], [13, -30, 36], [18, -110, 75]] },
      { kind: 'lancer', faction: 'custody', who: 'Custody patrol ship',
        path: [[0, 100, -30], [4, 70, -28], [9, 0, -24], [12, -20, -22], [18, -88, -62]] },
      { kind: 'lancer', faction: 'custody', who: 'Custody patrol ship',
        path: [[0, 110, 34], [4, 78, 32], [9, 8, 28], [12, -4, 28], [18, 6, 30]] },
    ],
  },
  {
    // Kessel: two ore hulls of the Marches run for the gate; Custody's picket comes out of the ring across their bows and they
    // turn back into the dark, one of them Oduya's mother's (the moot already holds it; Ma Saffi counted twenty-three)
    stop: 'm_kessel',
    secs: 16,
    line: '“Frank kept that night as well. Two ore ships, and Custody waiting for them at the gate.”',
    actors: [
      { kind: 'freighter', faction: 'office', who: 'A Kessel ore ship',
        path: [[0, -115, -22], [6, -45, -20], [9, -30, -24], [12, -50, -60], [16, -120, -100]] },
      { kind: 'freighter', faction: 'office', who: 'A Kessel ore ship (Oduya’s mother’s on it)',
        path: [[0, -125, 18], [6, -55, 16], [9, -38, 20], [12, -60, 55], [16, -130, 95]] },
      { kind: 'lancer', faction: 'custody', who: 'Custody patrol ship',
        path: [[0, 105, -10], [5, 40, -8], [9, -12, -4], [12, -14, -2], [16, -10, 0]] },
      { kind: 'lancer', faction: 'custody', who: 'Custody patrol ship',
        path: [[0, 115, 22], [5, 50, 22], [9, -4, 26], [12, -2, 30], [16, 4, 30]] },
      { kind: 'raptor', faction: 'custody', who: 'Custody patrol ship',
        path: [[0, 120, -40], [5, 60, -40], [9, 4, -44], [12, 0, -46], [16, 8, -44]] },
    ],
  },
  {
    // the Belt: two ships that were turned away come out toward the Belt's gate; something crosses their bows in the dark and they
    // turn back (the Graveyard's log says as much: a ship met something out here and turned back). What it was stays unsaid
    stop: 'b_kessler',
    secs: 16,
    line: '“This is Betty’s memory. Two of the ships that got turned away. They met something out here, and turned back again.”',
    actors: [
      { kind: 'freighter', faction: 'gutter', who: 'A ship turned away at the Narrows',
        path: [[0, -120, -20], [6, -50, -18], [9, -30, -16], [12, -55, -55], [16, -125, -95]] },
      { kind: 'scout', faction: 'gutter', who: 'The ship with it',
        path: [[0, -112, 14], [6, -44, 12], [9, -26, 16], [12, -48, 50], [16, -118, 92]] },
      { kind: 'weaver', faction: 'thren', who: 'Something in the dark',
        path: [[0, -10, -120], [5, -12, -60], [9, -16, 0], [12, -18, 55], [16, -20, 120]] },
    ],
  },
  {
    // the Deep: the night the ring closed, a Drift fleet comes up to the gate together, finds it dark, and turns along the curve
    // looking for the next one; Custody pickets hold the gate and wave them on
    stop: 'd_lantern',
    secs: 16,
    line: '“This one’s Walter’s. A Drift fleet comes to a shut gate. So off they go, to look for one that isn’t.”',
    actors: [
      { kind: 'freighter', faction: 'gutter', who: 'A Drift ship',
        path: [[0, -120, -10], [6, -45, -8], [9, -28, -6], [12, -40, 50], [16, -60, 130]] },
      { kind: 'freighter', faction: 'gutter', who: 'A Drift ship',
        path: [[0, -130, 24], [6, -55, 22], [9, -36, 24], [12, -46, 80], [16, -64, 160]] },
      { kind: 'scout', faction: 'gutter', who: 'A Drift scout',
        path: [[0, -110, -40], [6, -40, -36], [9, -22, -30], [12, -30, 20], [16, -48, 100]] },
      { kind: 'lancer', faction: 'custody', who: 'Custody patrol ship',
        path: [[0, 100, 0], [5, 30, 0], [9, -10, 4], [12, -12, 6], [16, -8, 8]] },
    ],
  },
  {
    // the Yards: the night itself, the breakers go out from the slips in a line toward the gates, with Custody beside them
    stop: 'y_nine',
    secs: 16,
    line: '“This is what Ernest saw. The breakers going out, one after another. And every gate they got to went dark.”',
    actors: [
      { kind: 'freighter', faction: 'custody', who: 'Breaker BY9-001',
        path: [[0, -100, -30], [6, -20, -30], [10, 40, -30], [14, 100, -30], [16, 130, -30]] },
      { kind: 'freighter', faction: 'custody', who: 'Breaker BY9-002',
        path: [[0, -130, 10], [6, -50, 10], [10, 10, 10], [14, 70, 10], [16, 100, 10]] },
      { kind: 'freighter', faction: 'custody', who: 'Breaker BY9-003',
        path: [[0, -160, 50], [6, -80, 50], [10, -20, 50], [14, 40, 50], [16, 70, 50]] },
      { kind: 'lancer', faction: 'custody', who: 'Custody escort',
        path: [[0, -110, 80], [6, -30, 80], [10, 30, 80], [14, 90, 80], [16, 120, 80]] },
    ],
  },
  {
    // the Hollows: the Varo convoy leaves the foundry with its Cyrite under escort, and the Thren follow it out (docs/CANON.md)
    stop: 'h_forge',
    secs: 16,
    line: '“Hilda’s memory. The day the Varo convoy left: Cyrite from this factory, a government escort, and the swarm right behind them.”',
    actors: [
      { kind: 'freighter', faction: 'custody', who: 'Varo convoy, first ship',
        path: [[0, -90, -20], [6, -10, -20], [10, 50, -20], [14, 110, -20], [16, 140, -20]] },
      { kind: 'freighter', faction: 'custody', who: 'Varo convoy, second ship',
        path: [[0, -120, 20], [6, -40, 20], [10, 20, 20], [14, 80, 20], [16, 110, 20]] },
      { kind: 'lancer', faction: 'custody', who: 'Government escort',
        path: [[0, -100, 60], [6, -20, 60], [10, 40, 60], [14, 100, 60], [16, 130, 60]] },
      { kind: 'scout', faction: 'thren', who: 'The swarm, following them',
        path: [[0, -200, 0], [6, -120, 0], [10, -60, 0], [14, 0, 0], [16, 30, 0]] },
    ],
  },
  {
    // the Last Lanes: the night's last crossing, Ada's tender running out past the lights with Custody behind, the gate shut after her
    stop: 'l_toll',
    secs: 16,
    line: '“Florence kept this one. The last ship out that night was us, Juno. Me and Ada, running past the lights, and every gate shutting behind us.”',
    actors: [
      { kind: 'freighter', faction: 'custody', who: 'Ada’s ship (the Wayward, now)',
        path: [[0, -60, 0], [6, 20, 0], [10, 70, 0], [14, 120, 0], [16, 150, 0]] },
      { kind: 'lancer', faction: 'custody', who: 'Custody patrol ship',
        path: [[0, -150, -40], [6, -70, -40], [10, -20, -40], [14, 20, -40], [16, 30, -40]] },
      { kind: 'lancer', faction: 'custody', who: 'Custody patrol ship',
        path: [[0, -160, 40], [6, -80, 40], [10, -30, 40], [14, 10, 40], [16, 20, 40]] },
    ],
  },
];

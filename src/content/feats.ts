import type { PickupKind } from '../sim/pickups';

// ── feats: optional set pieces in a hub ───────────────────────────────────
// Two of the living-world plan's stop kinds (21 November 2026) that had not
// been built, done as things a hub offers off her line: nothing holds the gate
// for them, and each pays out when it is done (owner, 24 December 2026: "do it
// too"). The rules are in sim/feats.ts; render/feats.ts draws them.
//
//   triangulate · three old listening posts; each one she flies past gives a
//                 bearing, and where the three cross something hidden shows
//   ring        · a dead gate's debris ring sweeps round on a cycle; time a
//                 way through the gaps to what is at its core, and out again
//
// The third kind the plan named, "stand" (hold a rig or a ferry while its crew
// get clear), was already in the game as defend jobs: Hold the Last Shift and
// Anka's Lifeboat (content/missions.ts).

/** A spot in a hub: a share of the way to the Jump Gate, and units off the line (+ starboard). */
export interface Spot { along: number; off: number }

interface FeatBase {
  id: string;
  /** The hub's stop (content/hubs.ts). */
  stop: string;
  /** English, for t(): its name on the Navigation screen and the scope, once found, and the one word before. */
  name: string;
  word: string;
  /** English, for t(): its line on the Navigation screen before and after it is done. */
  line: string;
  lineDone: string;
  /** What it gives when done: Cyrite to pick up, and a cell. */
  reward: { cyrite: number; item?: PickupKind };
  /** ADA-1's line when it is done (English, for t()). */
  sayDone: string;
}

export interface TriDef extends FeatBase {
  kind: 'triangulate';
  /** The three listening posts, and where their bearings cross (the hidden thing). */
  posts: readonly [Spot, Spot, Spot];
  at: Spot;
  /** A post on the Navigation screen (English, for t()): its name, and its line before and after its bearing. */
  post: { name: string; line: string; lineDone: string };
  /** ADA-1, as each bearing comes in (English, for t()): the first, the second, the third. */
  sayPost: readonly [string, string, string];
}

export interface RingDef extends FeatBase {
  kind: 'ring';
  /** Round the system's dead gate (sim/scars.ts), on the flight plane above it. */
  at: 'dead';
  /** The ring: its middle radius, its depth, how many gaps, and seconds a turn. */
  r: number;
  depth: number;
  gaps: number;
  period: number;
  /** ADA-1 as she first comes up on the ring (English, for t()). */
  sayNear: string;
}

export type FeatDef = TriDef | RingDef;

export const FEATS: readonly FeatDef[] = [
  // the Reach: the first dead gate up close (the plan's Narrows set piece, where she now first meets one), its breaker's plate at the core
  {
    kind: 'ring', id: 'ft_halden_ring', stop: 'halden', at: 'dead', r: 62, depth: 14, gaps: 3, period: 46,
    name: 'Ring round the dead gate', word: 'Debris',
    line: 'Bits of a dead Jump Gate, going round · something in the middle',
    lineDone: 'A plate off a gate breaker · stamped at the yards',
    sayNear: '“That’s all that’s left of this gate. It goes round nice and slow. Wait for a gap, nip in, and don’t touch the sides.”',
    sayDone: '“That’s off a gate breaker, a machine for shutting gates. There’s a yard stamp on it, and a date: the week they all closed. Somebody had these built, Juno.”',
    reward: { cyrite: 6, item: 'repair' },
  },
  // the Drift Deep, where the question is what shape the closed gates make: three Warden posts, and where they cross, a Warden's cache
  {
    kind: 'triangulate', id: 'ft_deep_cache', stop: 'd_lantern',
    posts: [{ along: 0.15, off: -950 }, { along: 0.55, off: -1050 }, { along: 0.2, off: -300 }],
    at: { along: 0.36, off: -620 },
    name: 'Warden stash', word: 'Stash',
    line: 'Where the three signals cross',
    post: { name: 'Old Warden post', line: 'Still pinging away · fly past to see where it points', lineDone: 'Got it' },
    lineDone: 'A Warden stash, right where the signals cross',
    sayPost: [
      '“That’s an old Warden post, still pinging away. Each one points somewhere. The Wardens hid things where three of them cross, so let’s find the other two.”',
      '“That’s two. They cross somewhere off to the left. One more, and we’ll know where.”',
      '“And that’s three, all pointing at the same spot. Something’s been sitting there since the gates shut.”',
    ],
    sayDone: '“It’s a Warden stash. They left these for people on the run with nothing left. Nobody ever found this one. Go on, help yourself.”',
    reward: { cyrite: 8, item: 'repair' },
  },
];

/** The feats of a hub's stop. */
export const featsOf = (stop: string | undefined): FeatDef[] => (stop ? FEATS.filter((f) => f.stop === stop) : []);
/** The flag a feat leaves when done (and, for a triangulation, one per bearing). */
export const featDone = (id: string): string => `${id}_done`;
export const featBearing = (id: string, i: number): string => `${id}_b${i}`;

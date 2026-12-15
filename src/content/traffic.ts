// ── working traffic: names and what each hull is about ────────────────────
// Data for sim/traffic.ts. Every hull of the working traffic has a name painted on it and an errand you can read off
// the target card: where it is bound, or what it is doing. Plain trade names, nobody from the story.

/** Names painted on the trade's hulls. A system never repeats one while it is in the sky. */
export const HULL_NAMES: readonly string[] = [
  'Grey Tally', 'Copper Wren', 'Slow Fortune', 'Ninefold', 'Lantern Bell', 'Kittiwake', 'Second Wind', 'Old Reliable',
  'Long Odds', 'Brass Heron', 'Quiet Margin', 'Wet Penny', 'Bramble', 'Dogwatch', 'Fair Measure', 'Saltash',
  'Small Hours', 'Ember Jane', 'Good Intent', 'Plover', 'Ballast Queen', 'Northern Lass', 'Tuppence', 'Honest Weight',
  'Steady On', 'Last Orders', 'Cold Comfort', 'Sixpenny', 'Fairweather', 'Hope and Anchor', 'Whimbrel', 'Tidy Sum',
  'Morning Star', 'Rust Bucket', 'Dutiful', 'Mayfly', 'Heavy Going', 'Shilling', 'Wren of Tarn', 'Iron Maud',
  'Pennywise', 'Lark Rising', 'Fen Tiger', 'Keel and Cable', 'Small Mercy', 'Daybreak', 'Barley Mow', 'Tern',
];

/**
 * What a hull on each line is doing, by route id: the second line of its tag. `{port}` is the system's port.
 * A line not listed reads as crossing the system.
 */
export const ERRAND: Readonly<Record<string, string>> = {
  freight: 'Crossing the system',
  return: 'Crossing the system',
  passage: 'Through traffic',
  seam: 'Working the seam',
  shuttle: 'Dock shuttle',
  outbound: 'Crossing the system',
  inbound: 'Crossing the system',
  'dock-in': 'Inbound to {port}',
  moored: 'Moored at {port}',
  'cast-off': 'Leaving {port}',
  harbour: 'Harbour tender · {port}',
  through: 'In from the Jump Gate',
  jump: 'Bound for the Jump Gate',
  clear: 'Clearing the area',
};

/**
 * How each kind of hull flies: cruise speed (units/s), how fast it may turn (rad/s) and gain speed (units/s²). A liner is
 * quick on the straight and swings wide; a laden barge is slow at everything. Anything else (a gate-pass escort) flies as `other`.
 */
export const HANDLING: Readonly<Record<string, { v: number; turn: number; accel: number }>> = {
  hauler: { v: 15, turn: 0.4, accel: 3 },
  barge: { v: 10, turn: 0.34, accel: 2.4 },
  liner: { v: 22, turn: 0.24, accel: 3.4 },
  freighter: { v: 16, turn: 0.32, accel: 2.8 },
  courier: { v: 26, turn: 0.6, accel: 4.5 },
  tramp: { v: 14, turn: 0.36, accel: 2.6 },
  prospector: { v: 12, turn: 0.45, accel: 2.8 },
  tanker: { v: 13, turn: 0.3, accel: 2.2 },
  packet: { v: 20, turn: 0.26, accel: 3.2 },
  other: { v: 18, turn: 0.7, accel: 5 },
};

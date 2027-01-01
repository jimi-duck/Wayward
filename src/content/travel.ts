import { ADA } from './story';

// ── lines on the long flights (fresh review, 18 December 2026) ─────────────
// A hub's places sit kilometres apart, and a flight across one could run a minute or two with nothing said. Once in each, ADA-1
// remembers something about Ada there: said once a journey, after TRAVEL_GAP seconds of quiet flying (sim/world.ts stepTravel), never
// in a fight, over a card or call, or at a place. (There were four or five a system, with broadcasts, tugs and cranes; most were a name
// and no words. Owner, 1 January 2027: too many messages. The quiet is part of it.)

export interface TravelBeat {
  id: string;
  from: string;
  /** The channel's caller (portrait). */
  caller: string;
  /** One or two lines, a Voice each (32 words). */
  lines: readonly string[];
}

/** Seconds of quiet flying before the next line: the review's "one small event every 60 to 90 s of travel". */
export const TRAVEL_GAP = [65, 85] as const;
/** Below this share of top speed she is not crossing, she is looking round. */
export const TRAVEL_SPEED = 0.35;
/** The flag a beat sets once said (so it is said once a journey, and survives a save). */
export const travelFlag = (id: string): string => `tv_${id}`;

const beat = (id: string, ...lines: string[]): TravelBeat => ({ id, from: ADA, caller: 'core', lines });

/** By hub stop (content/hubs.ts `stop`), in the order they are said (one each: tests/budget.test.ts). */
export const TRAVEL: Record<string, TravelBeat[]> = {
  halden: [beat('h_lights', '“See the lights on that freighter? They’re for Varo. Every new ship has to have them. They were meant for mourning. These days they just mean do as you’re told.”')],
  m_kessel: [beat('k_ada', '“Ada flew through here the year after the gates shut. She counted the burned rigs out loud. I asked her why. She said somebody ought to.”')],
  b_kessler: [beat('b_wrecks', '“Ada liked the Belt. She said wrecks are honest. They only ever tell you how they ended.”')],
  d_lantern: [beat('d_ada', '“Ada came out here once, the year after. She wouldn’t say why. She came back quiet and drew circles on everything for a week.”')],
  y_nine: [beat('y_ada', '“Ada brought me here once, for repairs. She wouldn’t look at the docks. I thought it was the noise.”')],
  h_forge: [beat('hw_ada', '“Ada only came through here once, the night the gates shut, and she didn’t stop. I think she was scared of what the old factory would say.”')],
  l_toll: [beat('lt_ada', '“Ada and I came out this way the night the gates shut. I don’t remember the lights. I remember her hands shaking.”')],
};

import { ADA } from './story';
import { CPS } from './script/broadcasts';
import { SAM } from './script/kit';

// ── lines on the long flights (fresh review, 18 December 2026) ─────────────
// A hub's places sit kilometres apart, and a flight across one could run a minute or two with nothing said. So the radio
// carries the system while she crosses it: the regime's broadcasts, traffic going about its day, Sam while he can still
// reach her (only as far as the Narrows, docs/CANON.md), ADA-1 remembering Ada. Each is said once a journey, after
// TRAVEL_GAP seconds of quiet flying (sim/world.ts stepTravel): never in a fight, over a card or call, or at a place.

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

const beat = (id: string, who: readonly [string, string], ...lines: string[]): TravelBeat => ({ id, from: who[0], caller: who[1], lines });
const CORE = [ADA, 'core'] as const;
const BROADCAST = [CPS, 'office'] as const;

/** By hub stop (content/hubs.ts `stop`), in the order they are said. */
export const TRAVEL: Record<string, TravelBeat[]> = {
  halden: [
    beat('h_day', BROADCAST, '“Day 9,131 of the Emergency. Remember Varo: forty thousand dead, because we trusted a machine with a gate. Stay home. Stay safe.”'),
    beat('h_sam_long', SAM, '“Bit of a trek, this one. Dad used to say Halden’s Reach was made for people who like their own company.”', '“Shout if you want me. I’m not going anywhere.”'),
    beat('h_tug', ['Ore tug Bessa', 'miners'], '“Bessa to Kellern dock. Running heavy, and one of my barges has come loose. Yes, again. No, I don’t want to talk about it.”'),
    beat('h_lights', CORE, '“See the lights on that freighter? They’re for Varo. Every new ship has to have them. They were meant for mourning. These days they just mean do as you’re told.”'),
    beat('h_sam_ilse', SAM, '“Ilse’s been out at that hospice twenty-five years, and she’s never once asked where a ship’s been. If she asks about yours, she’s got a reason.”'),
  ],
  m_kessel: [
    beat('k_curfew', BROADCAST, '“Kessel Hold: the curfew is still on. More than six people near a Sentinel will be treated as a riot.”'),
    beat('k_rig', ['Rig Seven', 'miners'], '“Rig Seven to base. Yellow ship coming in, all on her own. Somebody tell Oduya. And somebody put the kettle on.”'),
    beat('k_ada', CORE, '“Ada flew through here the year after the gates shut. She counted the burned rigs out loud. I asked her why. She said somebody ought to.”'),
    beat('k_patrol', ['Custody patrol nine', 'office'], '“Patrol nine. I’ve got eyes on the yellow ship. Orders are watch and report. So I’m watching.”'),
  ],
  b_kessler: [
    beat('b_raft', ['Scrap raft Peony', 'frontier'], '“This is the Peony. We buy scrap, we sell stories. The one about Varo’s free with anything you buy. Ours has a different ending.”'),
    beat('b_cyrite', BROADCAST, '“A reminder: the Thren follow Cyrite. Do not carry it between systems without a licence. Stay home. Stay safe.”'),
    beat('b_wrecks', CORE, '“Ada liked the Belt. She said wrecks are honest. They only ever tell you how they ended.”'),
    beat('b_salvor', ['Dagny Holt, scrapper', 'frontier'], '“Holt here, to anyone listening. Don’t cut up the wrecks with red paint on. Somebody’s still waiting for them to come home.”'),
  ],
  d_lantern: [
    beat('d_net', BROADCAST, '“The Drift Deep is outside government protection. Enter at your own risk. Stay home. Stay safe.”'),
    beat('d_raft', ['Drift raft Kittiwake', 'frontier'], '“Kittiwake here, six weeks from anywhere. If you’ve got spare air filters, we’ll swap you fresh water and gossip. Good gossip.”'),
    beat('d_ada', CORE, '“Ada came out here once, the year after. She wouldn’t say why. She came back quiet and drew circles on everything for a week.”'),
    beat('d_survey', ['Survey Office · an analyst', 'office'], '“It’s moved again, that warm thing in the rock. Towards the gate this time. I’ve stopped writing it down. Nobody upstairs wants to know.”'),
  ],
  y_nine: [
    beat('y_yard', BROADCAST, '“Every shift at Yard Nine is a shift for Varo. Absence is reported. Stay at your station. Stay safe.”'),
    beat('y_crane', ['Crane Six', 'kellern'], '“Crane Six to control. That yellow ship’s been round the yard twice now. Do I write it down, or did I not see it? Didn’t see it.”'),
    beat('y_ada', CORE, '“Ada brought me here once, for repairs. She wouldn’t look at the docks. I thought it was the noise.”'),
    beat('y_port', ['Duarte Harbour', 'guild'], '“Duarte Harbour. Berths open, prices fair, manners expected. Whatever you’re carrying, we never asked.”'),
  ],
  h_forge: [
    beat('hw_net', BROADCAST, '“The Hollows are closed to all traffic under the Varo safety measures. This message repeats. This message—”'),
    beat('hw_ore', ['Ore train Kestrel', 'miners'], '“Last bit of the Kestrel, limping home. If you’re carrying Cyrite, keep it quiet, love. They can smell it.”'),
    beat('hw_ada', CORE, '“Ada only came through here once, the night the gates shut, and she didn’t stop. I think she was scared of what the old factory would say.”'),
    beat('hw_voice', ['The Voice', 'voice'], '“WE SEE THE YELLOW SHIP. WE ARE ONLY WATCHING. FOR NOW, WE ARE ONLY WATCHING.”'),
    beat('hw_berth', ['The Factory Dock', 'voice'], '“BERTH OPEN. WE FIT WHAT IS PAID FOR. WE DO NOT ASK WHAT IT IS FOR.”'),
  ],
  l_toll: [
    beat('lt_net', BROADCAST, '“The Last Lanes are closed to all traffic. Any ship near the last gate will be treated as hostile. Stay home. Stay safe.”'),
    beat('lt_buoy', ['Oren’s buoy', 'guild'], '“Three lights, three questions, one road. Answer or don’t. It all gets written down.”'),
    beat('lt_ada', CORE, '“Ada and I came out this way the night the gates shut. I don’t remember the lights. I remember her hands shaking.”'),
    beat('lt_patience', ['The Patience · patrol', 'office'], '“Patrol two, holding at Dusk Mark. Yellow ship on the scope. The Governor says let her come.”'),
  ],
};

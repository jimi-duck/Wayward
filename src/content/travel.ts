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
    beat('h_day', BROADCAST, '“Day 9,131 of the Emergency. Remember Varo. Forty thousand lost because a machine was trusted with a gate. Stay home. Stay safe.”'),
    beat('h_sam_long', SAM, '“Long way across, this one. Dad used to say the Reach was built for people who like their own company.”', '“Shout if you want me. I’m not going anywhere.”'),
    beat('h_tug', ['Ore tug Bessa', 'miners'], '“Bessa to Kellern dock, running heavy, second barge has no transponder. Yes, again. No, I don’t want to talk about it.”'),
    beat('h_lights', CORE, '“That freighter on the long scan is running Varo lights. Every hull built since the Emergency carries them. They were meant for mourning. Mostly they mean obey.”'),
    beat('h_sam_ilse', SAM, '“Ilse’s been on that dock twenty-five years and never once asked where a hull has been. Remember that if she asks you.”'),
  ],
  m_kessel: [
    beat('k_curfew', BROADCAST, '“Kessel Hold: rig curfew holds from second shift. More than six people near a mast will be treated as unrest.”'),
    beat('k_rig', ['Rig Seven', 'miners'], '“Seven to Holdfast. Yellow hauler on the lane, no escort. Tell Oduya. Tell her the gate might be listening.”'),
    beat('k_ada', CORE, '“Ada flew this lane the year after the gates shut. She counted the burned rigs out loud. I asked her why. She said someone ought to.”'),
    beat('k_patrol', ['Custody patrol nine', 'office'], '“Nine, logging a yellow hauler on the Kessel lane. Orders are watch and report. Watching.”'),
  ],
  b_kessler: [
    beat('b_raft', ['Dust Trader raft Peony', 'frontier'], '“Raft Peony, buying hull plate, selling stories. The Varo one’s free with anything you buy. Ours ends differently.”'),
    beat('b_cyrite', BROADCAST, '“A reminder: the Thren follow moving Cyrite. Carry no unlicensed Cyrite between systems. Stay home. Stay safe.”'),
    beat('b_wrecks', CORE, '“Ada liked the Belt. She said wrecks are honest. They only ever tell you how they ended.”'),
    beat('b_salvor', ['Salvor Dagny Holt', 'frontier'], '“Holt to anyone on this band. Don’t cut the hulks with the red paint. Somebody’s still waiting on them.”'),
  ],
  d_lantern: [
    beat('d_net', BROADCAST, '“The Drift Deep lies outside Continuance protection. Ships entering it do so at their own risk. Stay home. Stay safe.”'),
    beat('d_raft', ['Drift raft Kittiwake', 'frontier'], '“Kittiwake, forty days out from anywhere. Anyone with spare filters, we’ve got news and fresh water. Fair trade.”'),
    beat('d_ada', CORE, '“Ada came out here once, the year after. She wouldn’t say why. She came back quiet and drew circles on everything for a week.”'),
    beat('d_survey', ['Survey Office · an analyst', 'office'], '“The warm thing has moved again. Toward the claim’s gate, not away. I’ve stopped putting that in reports. They come back sealed.”'),
  ],
  y_nine: [
    beat('y_yard', BROADCAST, '“Yard Nine builds the escorts that keep the network safe. Every shift here is a shift for Varo. Stay home. Stay safe.”'),
    beat('y_crane', ['Crane Six', 'kellern'], '“Six to slip control. That yellow hauler’s been round the yard twice. Do I log it, or do I not see it? Not seeing it.”'),
    beat('y_ada', CORE, '“Ada brought me here once for a refit. She wouldn’t look at the slips. I thought she hated the noise.”'),
    beat('y_port', ['Duarte Harbour', 'guild'], '“Duarte Harbour, berths open, prices fair, manners expected. Whatever you’re carrying, we haven’t asked.”'),
  ],
  h_forge: [
    beat('hw_net', BROADCAST, '“Signal degraded. The Hollows are closed to all traffic under the Varo safety measures. Turn back. Stay safe.”'),
    beat('hw_ore', ['Ore train Kestrel', 'miners'], '“Last car of the Kestrel, limping home. If you’re carrying Cyrite out here, run cold and run quiet. They hear it.”'),
    beat('hw_ada', CORE, '“Ada only came through here once, the night the gates shut, and she didn’t stop. I think she was afraid of what the foundry would say.”'),
    beat('hw_voice', ['Unknown · a foundry channel', 'voice'], '“WE SEE THE YELLOW HULL. WE ARE ONLY WATCHING. FOR NOW, WE ARE ONLY WATCHING.”'),
    beat('hw_berth', ['Foundry Berth', 'voice'], '“BERTH OPEN. WE FIT WHAT IS PAID FOR. WE DO NOT ASK WHAT IT IS FOR.”'),
  ],
  l_toll: [
    beat('lt_net', BROADCAST, '“The Last Lanes are closed to all traffic. Any hull approaching the Threshold will be treated as hostile. Stay home. Stay safe.”'),
    beat('lt_buoy', ['Oren’s buoy', 'guild'], '“Toll light, burning. Three lights, three questions, one road. Answer or don’t. It is written down either way.”'),
    beat('lt_ada', CORE, '“Ada and I came out this way the night the gates shut. I don’t remember the lights. I remember her hands.”'),
    beat('lt_patience', ['The Patience · a picket', 'office'], '“Picket two, holding at Dusk Mark. Yellow hauler on the scope. The Governor says let her come.”'),
  ],
};

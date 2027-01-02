// ── berths: the cast face to face ─────────────────────────────────────────
// Each big system is about one person, and she meets them at its dock (story
// delivery plan, pillar 4; the calmer story, 1 January 2027): the world is
// paused, they are on screen, and there is room for more than the radio's short
// lines. Talk happens at the berth; flying stays flying. A berth plays once.
//
// She patches up first: the port's screen, and then the talk on her way out
// (ui/port.ts, main.ts). What the person asks of her is the last thing said, and
// Juno's answer casts off: it is what happens next, never a yes or a no
// (content/favours.ts).
//
// The dock lies where she comes in. If she flies on past it, or it is shut to
// her, they come out to her in a boat of their own (`boat`), and the same scene
// plays alongside (World.stepHost): so a line never says where it is spoken.
//
// A berth that is not the system's opening goes on from what the radio said a
// minute ago, never says it again, and never sends her to do what she has done
// (`has`, `not`; 25 December 2026, tests/berths.test.ts).

import type { Outcome } from '../sim/comms';
import type { StoryPlaceDef } from '../sim/places';

export interface BerthLine {
  /** Who says it: a person of the cast (their face from ui/radio.ts FACE_OF), ADA-1 (`ADA-1`), or Juno (`Juno`: the player says it, on the button). */
  who: string;
  /** English, for t(). */
  text: string;
  /** Said only with this flag, or only without it: what is left to do from here, as she stands (World.berthDue). */
  has?: string;
  not?: string;
}

export interface BerthDef {
  id: string;
  /** The hub stop whose port it plays at (content/hubs.ts). */
  stop: string;
  /** The people at the berth, by name: the first is its host, in its heading. */
  cast: string[];
  /** Flags it needs, and flags that stop it. */
  if: { has?: string[]; not?: string[] };
  lines: BerthLine[];
  /** Flags it sets once played (with `berth_<id>`). */
  sets?: string[];
  /** What it earns her besides: standing, and who is hunting her (sim/comms.ts Outcome). */
  gain?: Pick<Outcome, 'standing' | 'heat' | 'hunt'>;
  /** What the host comes out to her in, when she does not come to them. Only a hub's opening scene has one. */
  boat?: { name: string; look: 'skiff' | 'ferry' };
  /** A Mark step the host hands over, fitted free once played (the upgrades rework: parts from the world). The last line offers it. */
  gift?: string;
}

/** The flag a played berth leaves. */
export const berthFlag = (id: string): string => `berth_${id}`;

/** What is said at a berth as she stands: its lines, less the ones her flags rule out. */
export const berthLines = (b: BerthDef, flags: ReadonlySet<string>): BerthLine[] =>
  b.lines.filter((l) => (!l.has || flags.has(l.has)) && !(l.not && flags.has(l.not)));

/** The host coming out to her: a hull that pulls alongside, like any story place that is one (sim/places.ts), and then the talk. */
export const boatPlace = (b: BerthDef): StoryPlaceDef => ({
  id: `boat_${b.id}`, stop: b.stop, host: b.id, name: b.boat!.name, look: b.boat!.look, along: 0, off: -32, act: { hold: 1.5 }, r: b.boat!.look === 'ferry' ? 26 : 16,
  done: berthFlag(b.id), verb: `${b.cast[0]} is coming out to you`,
});

export const BERTHS: BerthDef[] = [
  {
    // Halden's Reach opens at the fuel dock (owner, 5 December 2026): she restocks first. Kellern's accountant keeps the dock's
    // books; asked about the gates, he gives her a copy of the real ones and sends her to Ilse (owner, 14 December 2026: one
    // meeting at the supply dock in place of Tobin's scene and the Tallyhouse shuttle). Then he asks his favour: the crate of medicine
    // Kellern took the money for and never sent (1 January 2027: it was a stranger's call 31 seconds after she arrived). Played before the
    // order is found
    id: 'halden_dock',
    stop: 'halden',
    cast: ['Adam Brook'],
    boat: { name: 'Adam Brook’s shuttle', look: 'skiff' },
    if: { not: ['ilse_lead', 'frag_order', 'ilse_met'] },
    lines: [
      { who: 'Adam Brook', text: '“Adam Brook, Kellern accounts. Got everything you need? I won’t ask where you got the ship.”' },
      { who: 'Juno', text: 'The Jump Gate won’t let me through. Why are they all locked?' },
      { who: 'Adam Brook', text: '“Since Varo. The government said a Sentinel let the Thren in, so now you need a Charter to cross. That’s a gate pass. The likes of us don’t get one.”' },
      { who: 'ADA-1', text: '“That’s not what Maud says.”' },
      { who: 'Adam Brook', text: '“I’m not surprised. I keep Kellern’s real books, not the ones the inspectors get. Take a copy. Every payment that night was signed off by an L. C. I don’t know who that is.”' },
      { who: 'Adam Brook', text: '“Ilse Marrow might. She was a Warden: she looked after one of the Sentinels, and she was on duty that very night. She lives out by the hospice now.”' },
      { who: 'Adam Brook', text: '“There’s a crate here, medicine for the hospice. They paid for it, and Kellern never sent it. Three patrols between here and her, with searchlights. If one lands on you, stop dead. Would you sneak it out?”' },
      { who: 'Juno', text: 'Go on, load it up.' },
    ],
    // the books are in her file, as the old Tallyhouse card left them
    sets: ['ilse_lead', 'frag_ledger', 'brook_met', 'clue_sig_reach', 'spike_aboard', 'crate_aboard'],
  },
  {
    // Halden's Reach: Ilse comes across to the fuel dock once the paper is aboard: Ada's ship up close, ADA-1 and her old watch
    // partner, the lie the families were told, the paper, and the relay. What Ada did is Ada's to tell (content/memories.ts)
    id: 'halden_ilse',
    stop: 'halden',
    cast: ['Ilse Marrow'],
    if: { has: ['frag_order'] },
    lines: [
      { who: 'Ilse Marrow', text: '“So this is Ada’s old ship. We worked a lot of long nights together, her and me. Is that computer of hers still on board?”' },
      { who: 'ADA-1', text: '“I’m here, Ilse. You used to cheat at cards. Kellern wiped a lot of my memory, but they left me that.”' },
      { who: 'Juno', text: 'She was my grandmother.' },
      { who: 'Ilse Marrow', text: '“Then you should know. Ada and I were Wardens. Looking after the Sentinels was the whole job. Then the order came to lock them all down, and I did as I was told.”' },
      { who: 'Ilse Marrow', text: '“Lost in service, they said. Rubbish. She didn’t die that night, Juno. What she did do, she should tell you herself. Go to the Narrows, her old gate. She left something there for you.”' },
      { who: 'Ilse Marrow', not: 'relay_halden', text: '“The Sentinel at this gate’s called Arthur. Well, he was. Wake him up, tell him the truth, and he’ll let people through again. He always had lovely manners.”' },
      { who: 'Ilse Marrow', has: 'relay_halden', text: '“I heard Arthur come back on, all the way out here. Last time I heard that sound, I was the one switching him off. Thank you, Juno.”' },
    ],
    sets: ['ada_named'],
  },
  // the Marches: Councillor Oduya at the claim hall, with the whole council on the line (1 January 2027: she called on the radio, then had a
  // card at the council's rigs, then a scene here, and said much the same in all three). What it cost Kessel to say no, what she was told
  // about her mother, and what it really was; then on to Ma Saffi, who kept the names
  {
    id: 'kessel_oduya',
    stop: 'm_kessel',
    cast: ['Councillor Oduya'],
    boat: { name: 'Councillor Oduya’s launch', look: 'skiff' },
    if: { not: ['relay_m_kessel'] },
    lines: [
      { who: 'Councillor Oduya', text: '“Good to meet you, Wayward. I’m Councillor Oduya. When the government shut the gates, Kessel said no. So Custody came and burned our rigs.”' },
      { who: 'Councillor Oduya', text: '“My mother was on an ore ship that night. ‘Lost in service,’ they told me. Twenty-five years, and that’s all I’ve ever had.”' },
      { who: 'ADA-1', text: '“They said that about Ada as well. It’s what they say when they don’t want you asking.”' },
      { who: 'Juno', text: 'They were turned away. I’ve read the order.' },
      { who: 'Councillor Oduya', not: 'moot_heard', text: '“The whole council’s on this line, and every rig we’ve got left. I’ve never heard them so quiet. Right, then. Kessel’s with you.”' },
      { who: 'Councillor Oduya', text: '“That starts with a better ore rig. My crews fitted it while we were nattering. It’ll pull Cyrite in from further off.”' },
      { who: 'Councillor Oduya', not: 'frag_manifests', text: '“Now go and find Ma Saffi, out on the Long Walk. She leads the Drift: families nobody will let land. She’s kept the name of every ship our Sentinel turned away. He’s called Frank. Read them to him.”' },
      { who: 'Juno', not: 'frag_manifests', text: 'I’ll read him every one.' },
    ],
    // (as the old card's "Read the evidence" left them: content/story.ts story_moot)
    sets: ['moot_heard', 'pact_holdfast', 'oduya_name'],
    gain: { standing: { miners: 1, frontier: 1 }, heat: 0.06, hunt: -0.5 },
    gift: 'mk_rig',
  },
  // the Salvage Belt: Dov Kessler at the Scrap Exchange, the moment she docks (1 January 2027: he used to call from the wreck, and talk again at
  // the dock after). The wreck in his yard is Ada's other ship, its recorder still running, and Custody has sent a crew to wipe it. He asks
  // her to keep them off while he cuts it out (content/favours.ts recorder)
  {
    id: 'belt_dov',
    stop: 'b_kessler',
    cast: ['Dov Kessler'],
    boat: { name: 'Dov’s tug', look: 'skiff' },
    if: { not: ['frag_blackbox', 'kessler_met', 'aster_cutting'] },
    lines: [
      { who: 'Dov Kessler', text: '“Dov Kessler, scrapper. I’ve been cutting up an old Warden ship in my yard. Her flight recorder’s still running, right back to the night the gates shut.”' },
      { who: 'Juno', text: 'Whose ship was it?' },
      { who: 'Dov Kessler', text: '“Aster, it says on the door. I’d had her laser lenses out before I read it. Sorry. Have them, they’re good lenses.”' },
      { who: 'ADA-1', text: '“Aster was Ada’s other ship, Juno. She took it out here five years ago, and never came back for me.”' },
      { who: 'Dov Kessler', text: '“Then you’ll want what’s on that recorder. Trouble is, Custody’s heard about it too. They’ve sent a crew to wipe it. Keep them off me while I cut it out?”' },
      { who: 'Juno', text: 'Let’s go. I’ll keep them off you.' },
    ],
    gift: 'mk_guns',
  },
  // the Drift Deep: Ossie Raine at Kindmere's stores, the moment she docks (1 January 2027: she used to hail from her ferry, and talk at the
  // dock after). Her map of every gate that turned her back shows the ring, and ADA-1 sees it first; then the warm thing in the rocks that
  // Walter can't hear past (content/favours.ts warm)
  {
    id: 'deep_ossie',
    stop: 'd_lantern',
    cast: ['Ossie Raine'],
    boat: { name: 'Ossie’s ferry', look: 'ferry' },
    if: { not: ['ring_seen'] },
    lines: [
      { who: 'Ossie Raine', text: '“All right, love? Ossie Raine. I run the ferry. Every time a gate turned me back, I put a cross on this map. Twenty-five years of crosses.”' },
      { who: 'Juno', text: 'They go all the way round.' },
      { who: 'ADA-1', text: '“It’s a ring, Juno. Right round the core. That’s not a wall to keep the Thren out. That’s a fence.”' },
      { who: 'Ossie Raine', text: '“And now something warm’s turned up in the rocks, humming away. Walter, the Sentinel here, can’t hear a thing over it.”' },
      { who: 'Ossie Raine', text: '“It’ll follow anyone who gets close. Lead it out to the old rig, and he’ll hear you. I’ve stuck the ferry’s spare engines on you. She’s too slow to need them.”' },
      { who: 'Juno', text: 'Go on. I’ll lead it off.' },
    ],
    sets: ['ring_seen'],
    gift: 'mk_drive',
  },
  // the Yards and Free Ports: Ben Anand at the claim office, the moment she docks (1 January 2027: his shuttle used to come out to her with
  // a card, and he talked at the dock after). The first work order, and the rest on their way to the fire; he asks her to save them
  // (content/favours.ts orders). Whose seal it is waits for Mirren's list, and the name for the Tollgate
  {
    id: 'yards_anand',
    stop: 'y_nine',
    cast: ['Ben Anand'],
    boat: { name: 'Ben Anand’s shuttle', look: 'skiff' },
    if: { not: ['frag_workorder'] },
    lines: [
      { who: 'Ben Anand', text: '“Ben Anand. I do the paperwork here. This is where they built the gate breakers, Juno: the machines that shut the gates.”' },
      { who: 'Ben Anand', text: '“Here’s the order for the very first one, with the government’s seal on it. That’s my pension gone. Take it.”' },
      { who: 'Juno', text: 'Whose seal?' },
      { who: 'Ben Anand', text: '“Only ever the seal, never a name. Old Mirren’s got the names, in a biscuit tin, out at her pier. Mind your manners. Everyone’s tried to buy that tin.”' },
      { who: 'Ben Anand', text: '“Trouble is, security’s rumbled me. They’re chucking the rest of the orders out to burn, four of them, on the way to Mirren’s. Grab them for me? There’s some Yard Nine armour in it for you.”' },
      { who: 'Juno', text: 'I’ll grab them.' },
    ],
    sets: ['frag_workorder', 'clue_sig_yards'],
    gift: 'mk_hull',
  },
];

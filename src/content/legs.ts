import type { CardDef } from '../sim/comms';
import { offer } from './calloway';
import { memoryAt, memoryCard } from './memories';

// ── the road past the Reach: the arrivals' cards ──────────────────────────
// The cards that hold the road's gates, dealt by sim/journey.ts `gateCheck`,
// and what opens at the Seam (content/script/arrivals.ts). What Ada left with
// the Sentinels is in content/memories.ts.

const story = (c: Omit<CardDef, 'trigger' | 'repeat'>): CardDef => ({ trigger: 'story', ...c });

export const NOTE_CARDS: CardDef[] = [
  // Ada's plan, at the Seam: the one piece of her story that opens in flight, as Sam's call follows it (content/memories.ts; the other six
  // are the page she reads as she leaves)
  memoryCard(memoryAt('seam')!),

  // ── the gates' cards (who comes if one turns bad: GATE_SHIPS, below) ─────
  story({
    // Ashgrove's checkpoint, at the Rift, where she first meets him: the gate she opened at the Narrows was his
    id: 'rift_checkpoint', gist: 'Custody has a checkpoint on the gate', kind: 'checkpoint', caller: 'custody',
    from: 'Inspector Ashgrove · Custody · the Kind Regard', title: 'Checkpoint',
    text: '“Afternoon. Inspector Ashgrove, Custody. You opened a locked gate at the Narrows, on my shift. So you’ll forgive my interest. Papers, please.”',
    lines: [{ if: { flag: 'ashgrove_crossed' }, text: '“You shot at my people there, as well. I’ve not forgotten that ship.”' }],
    ships: [{ variant: 'lancer', n: 1 }, { variant: 'picket', n: 2 }], cargo: 'Custody patrol · the Kind Regard',
    choices: [
      // the clean name Calloway gave her at the Narrows (content/story.ts story_calloway_narrows): he can see it is her, and can't say so
      { id: 'papers', label: 'Show him your new name', tone: 'trade', hint: 'Clean papers, straight from the Governor. He can’t argue with those.', show: { flag: 'owes_calloway' },
        win: { text: '“Signed by the Governor herself. Fancy that.” · he has to let you go', blockade: 'pass', flag: 'ashgrove_met' } },
      { id: 'codes', label: 'Send Sam’s codes', tone: 'bluff', hint: 'It’s a Kellern code on a Kellern ship. He did see you at the Narrows, though.', show: { noFlag: 'owes_calloway' }, odds: { base: 0.6, heat: -0.25 },
        win: { text: 'The code works · Ashgrove waves you on', blockade: 'pass', flag: ['codes_passed', 'ashgrove_met'] },
        lose: { text: '“I don’t think so.” · their guns are up', blockade: 'fight', heat: 0.1, flag: ['ashgrove_met', 'ashgrove_crossed'] } },
      { id: 'talk', label: 'Talk your way through', tone: 'bluff', hint: 'He knows your ship now, so it’s harder.', odds: { base: 0.4, heat: -0.3 },
        win: { text: '“Mind how you go.” · you’re through', blockade: 'pass', flag: 'ashgrove_met' },
        lose: { text: '“Not today.” · their guns are up', blockade: 'fight', heat: 0.1, flag: ['ashgrove_met', 'ashgrove_crossed'] } },
      { id: 'run', label: 'Leg it for the gate', tone: 'run', hint: 'Under their guns. They’ll slow your jump.',
        win: { text: 'You break through · the whole system knows', blockade: 'run', flag: ['ashgrove_met', 'ashgrove_crossed'] } },
      // (his own answer, not the one every checkpoint gets: she could sink his ship here, and at Dusk Mark he would thank her for never firing on
      // his people, 25 December 2026)
      { id: 'fight', label: 'Fight through', tone: 'fight', hint: 'The Kind Regard and her escorts. He won’t forget it.',
        win: { text: 'Weapons hot · you fight through', blockade: 'fight', flag: ['ashgrove_met', 'ashgrove_crossed'] } },
    ],
  }),
  story({
    // the Scrapgate: the Offices know where she is going, and wait at the gate
    id: 'scrapgate_pickets', gist: 'Patrol ships are waiting at the gate', kind: 'checkpoint', caller: 'office',
    from: 'The Governor’s patrol · three ships', title: 'Patrol ships at the gate',
    text: '“Wayward. You’ve been opening gates the government shut. Switch your engines off. We’re coming aboard.”',
    ships: [{ variant: 'picket', n: 3 }], cargo: 'Three patrol ships · waiting',
    choices: [
      { id: 'run', label: 'Leg it for the gate', tone: 'run', hint: 'Under their guns. They’ll slow your jump.', win: { text: 'You leg it for the gate · they’re right behind you', blockade: 'run' } },
      { id: 'fight', label: 'Fight through', tone: 'fight', hint: 'Three patrol ships. The Governor will hear about it.', win: { text: 'Weapons hot · you take on the patrol', blockade: 'fight' } },
    ],
  }),
  story({
    // the Breaker: a Custody warship on the yard's gate (its "armed cranes" were never there to see, 25 December 2026)
    id: 'breaker_lockdown', gist: 'Yard locked down · a warship on the gate', kind: 'checkpoint', caller: 'custody',
    from: 'Custody · the Breaker', title: 'The yard’s locked down',
    text: '“All ships: this yard is locked down. Our warship, the Vigilance, is on the gate. Come near it and we’ll shoot.”',
    ships: [{ variant: 'lancer', n: 1 }, { variant: 'picket', n: 2 }], cargo: 'The warship Vigilance · guns out',
    choices: [
      { id: 'fight', label: 'Fight through', tone: 'fight', hint: 'One big warship, and her escorts.', win: { text: 'Weapons hot · you fight for the gate', blockade: 'fight' } },
      { id: 'run', label: 'Leg it for the gate', tone: 'run', hint: 'Under her guns. Her field slows your jump.', win: { text: 'You leg it for the gate, under her guns', blockade: 'run' } },
    ],
  }),
  story({
    // the Seam: the Voice is the relay, and it asks for Ada's key
    id: 'seam_voice', gist: 'The Voice asks for Ada’s key', kind: 'warning', caller: 'unknown',
    from: 'The Voice · every screen at once', title: 'WE WERE TOLD TO WAIT',
    text: '“YELLOW SHIP. YOU HAVE ADA ASTER’S KEY. WE MADE THE SENTINELS. THEN WE WERE TOLD TO WAIT FOR A WARDEN. SO WE WAITED. GIVE US THE KEY. WE WILL CARRY YOUR WORDS TO EVERY ONE.”',
    cargo: 'No ship · the Voice, talking through the Sentinel',
    choices: [
      { id: 'give', label: 'Give it the key', tone: 'help', hint: 'It can speak for you, at every gate.', win: { text: '“THANK YOU. NOBODY SAYS THAT TO US.” · it has a copy of the key', flag: ['seam_key_given', 'lane_keys'] } },
      { id: 'ask', label: 'Ask what it’d say', tone: 'bluff', hint: 'It only says what it’s told.', win: { text: '“WHATEVER YOU SAY. THAT IS THE PROBLEM.”', flag: 'seam_asked' } },
      { id: 'keep', label: 'Keep the key', tone: 'refuse', hint: 'Some things you don’t hand over.', win: { text: '“WE WILL WAIT. WE ARE GOOD AT IT.”', flag: 'seam_key_kept' } },
    ],
  }),
  story({
    // the Seam's low point (owner, 19 December 2026): the truth reached Cerro, and so did Custody. Sam is taken for the code he gave
    // her, and held aboard the Patience until the Threshold (sim/calloway.ts finaleCard; freed there, content/script/threshold.ts)
    id: 'seam_sam', handover: true, big: true, gist: 'It’s Sam, all the way from Cerro', kind: 'plea', caller: 'miners', quote: true,
    from: 'Sam Okoro · passed on by your Sentinels', title: 'Everyone here heard it',
    text: '“Juno, it’s Sam. We’ve all just heard Ada’s message, right back here in Cerro. Nobody believes the Varo story now. Not one person.”\n“Hang on. There’s a Custody ship at the dock. They want the bloke who gave you the code.”\n“That’d be me. Don’t come back for me, Juno. Whatever they—”',
    cargo: 'Sam’s voice · passed along, Sentinel to Sentinel',
    choices: [
      { id: 'call', label: 'Sam? Sam!', tone: 'help', hint: 'The line’s dead. They’ve got him.', win: { text: 'Signal lost · Sam Okoro, Cerro', flag: 'sam_taken' } },
    ],
  }),
];

/**
 * Who comes when a gate's checkpoint turns bad, by its card: the capital ship the card names, or (null) the card's own hulls and nothing bigger.
 * Every gate has its own. Until 25 December 2026 each of them brought the CCV Diligence: sunk at the Rift, back at the Scrapgate in place of the
 * "three pickets" its card promises, and again at the Breaker and the Tollgate. (The Patience is Calloway's alone.)
 */
export const GATE_SHIPS: Readonly<Record<string, string | null>> = {
  rift_checkpoint: 'Kind Regard', scrapgate_pickets: null, breaker_lockdown: 'Vigilance', story_tollgate: 'Prudence',
};

/** Ada's last note, before the endings: to Juno, unless ADA-1 was let rest at the Seam, then to whoever flies her. */
export const NOTE_8 = {
  title: 'Ada’s memory 8 of 8',
  kept: {
    sign: '— Your grandmother',
    /** Juno's answer: the button that goes on to the choice. */
    answer: 'You could have asked me.',
    lines: [
      'Juno. If you’re reading this, my ship found you. I asked her to look after my family, if she ever could. I’m sorry. That wasn’t fair on either of you.',
      'I helped shut these gates. This Sentinel’s got the last thing the ship and I worked out: how to wake every Sentinel at once. I never got to use it.',
      'The key would have worked for anyone. So whatever you do at that gate, do it because you want to. I’ve had enough of people signing things for other people.',
      'Tell the ship I said thank you. She’ll pretend she doesn’t care.',
    ],
  },
  burned: {
    sign: '— A.',
    answer: 'My name’s Juno. This was my choice.',
    lines: [
      'To whoever’s flying her. My ship went quiet before the end. That was up to her, and up to you.',
      'Whatever you do at that gate, do it because you want to. I’ve had enough of people signing things for other people.',
    ],
  },
} as const;

/**
 * Calloway's two offers that only the road makes (docs/overhaul/BEAT_MAP.md §3): what she wants to know about the motes, at the
 * Yards landfall after the Slow Door, and her last offer before the Threshold. (Her clean name comes with her first call, at the
 * Narrows: content/story.ts story_calloway_narrows.)
 */
export const ROAD_OFFERS: CardDef[] = [
  offer({
    id: 'offer_see', gist: 'Calloway’s asking about the Thren', from: 'Governor Idris Calloway · aboard the Patience', title: 'What did you see?',
    text: '“At the Slow Door, something gathered on the gate. Little ones. Tell me what they did. Exactly. I’ll give you a day’s head start for it.”',
    choices: [
      { id: 'tell', label: 'Tell her', tone: 'help', hint: 'She finds out what you saw. You get a day.', win: { text: 'She listens, and doesn’t interrupt · a day gained', flag: 'calloway_curious', hunt: 1 } },
      { id: 'ask', label: 'Ask why she wants to know', tone: 'bluff', hint: 'A question for a question.', win: { text: '“Because I’ve seen it before.” · she hangs up', flag: 'calloway_seen_before' } },
      { id: 'refuse', label: 'Hang up', tone: 'refuse', hint: 'What you saw is your business.', win: { text: '“Then we’ll both have to guess.”' } },
    ],
  }),
  offer({
    id: 'offer_stop', gist: 'Calloway wants to meet, on her own', from: 'Governor Idris Calloway · aboard the Patience', title: 'You stop, and I’ll stop',
    text: '“You’re one jump from the end, Juno. Switch your engines off, and I’ll come and talk to you on my own. No guns. I don’t have to offer that. I’m just as tired as you are.”',
    choices: [
      { id: 'accept', label: 'Switch off and talk', tone: 'help', hint: 'Her fleet holds back. Fire on her ships and she’ll know.', win: { text: 'She comes alone · her fleet holds back a day', flag: 'calloway_alone', hunt: 1, notice: { custody: -6, office: -6 } } },
      { id: 'refuse', label: 'Keep flying', tone: 'refuse', hint: 'You’ll see her at the last gate anyway.', win: { text: '“The last gate, then, Juno.”' } },
    ],
  }),
];

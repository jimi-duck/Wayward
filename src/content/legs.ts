import type { CardDef } from '../sim/comms';
import { offer } from './calloway';

// ── the road past the Reach: the arrivals' cards ──────────────────────────
// Ada's notes, two to seven, and the cards that hold the road's gates
// (docs/overhaul/SCRIPT_EN_DE.md §2). Each note is a written message in the
// archive's style, read a line at a time; its lead becomes the next leg's
// goal. The note at the Scrapgate is her voice on the relay, not a note. The
// scripts that play them are in content/script/arrivals.ts; the gates' cards
// are dealt by sim/journey.ts `gateCheck`.

const story = (c: Omit<CardDef, 'trigger' | 'repeat'>): CardDef => ({ trigger: 'story', ...c });

/** ADA-1 finds each note as its Sentinel wakes: the notice that comes before it says who kept it ("Peg, the Rift Sentinel": Peg). */
export const memoryHerald = (keptBy: string): { headline: string; reason: string } => ({ headline: 'Ada’s memory', reason: `kept safe by ${keptBy.split(',')[0]!}` });

/** A Warden's note: the archive's frame, its lines, and the close that puts it on the Wall. Every shown line is written out, for the German. */
function note(n: number, w: { gist: string; from: string; title: string; kept: string; close: string }, lines: string[]): CardDef {
  return story({
    id: `warden_note_${n}`, gist: w.gist, herald: memoryHerald(w.kept), kind: 'warning', caller: 'unknown', glass: 'cyan', status: 'Read only', quote: true, notitle: true,
    from: w.from, title: w.title,
    // one quiet line and no labels (styles/neon.css), so each part says what it is
    letter: { head: [['From', 'A note from Ada Aster'], ['Kept by', `kept safe by ${w.kept}`]], sign: '— A.' },
    text: lines.join('\n'),
    cargo: 'The Wayward · a note a Sentinel kept',
    choices: [{ id: 'close', label: 'Close the note', tone: 'help', hint: '', win: { text: w.close, flag: `warden_note_${n}` } }],
  });
}

export const NOTE_CARDS: CardDef[] = [
  note(2, { gist: 'Ada’s second note · the lost ships', from: 'Found by ADA-1 · Ada’s memory 2 of 8', title: 'Ada’s memory 2 of 8', kept: 'Peg, the Rift Sentinel', close: 'Ada’s memory 2 of 8 · saved in the file' }, [
    'Twenty-three ships ran for the core that night, for the rich worlds in the middle. Every one of them got turned back, at a gate I’d helped to lock.',
    'I wrote them all down as they went. Ship, captain, how many on board. I never read the names out. I should have.',
    'The Drift did. They kept better books than me, and they read them out loud.',
    'Go and look at the wrecks in the Belt. One of them’s mine.',
  ]),
  story({
    // the Scrapgate: not a note but Ada's own voice on the relay, with its transcript
    id: 'warden_note_3', gist: 'Ada’s voice, saved by a Sentinel', herald: memoryHerald('Patch, the Scrapgate Sentinel'), kind: 'warning', caller: 'unknown', glass: 'cyan', status: 'Recording', quote: true, notitle: true,
    from: 'Found by ADA-1 · Ada’s memory 3 of 8', title: 'Ada’s voice',
    letter: { head: [['From', 'A recording of Ada Aster'], ['Kept by', 'kept safe by Patch, the Scrapgate Sentinel']], sign: '— Ada' },
    text: [
      '“Is this on? Right. This is Ada. I was on duty the night it happened. Every Warden had to hand in their key, and they had to hand it in to me.”',
      '“Ilse gave me hers and said, ‘Don’t lose it.’ I didn’t lose it. I didn’t hand it in, either.”',
      '“I told them all it would bring peace. I believed that, for a while.”',
      '“I kept the lot. Then I made one key out of all of them, a key for every gate, and hid it in my ship. If you can hear this, you’re sat right next to it.”',
      '“So wake them up. Then find a map of every gate they shut, and have a good look at the shape.”',
    ].join('\n'),
    cargo: 'The Wayward · a recording a Sentinel kept',
    choices: [{ id: 'close', label: 'Close the recording', tone: 'help', hint: '', win: { text: 'Ada’s memory 3 of 8 · saved in the file', flag: 'warden_note_3' } }],
  }),
  note(4, { gist: 'Ada’s fourth note · the Promise', from: 'Found by ADA-1 · Ada’s memory 4 of 8', title: 'Ada’s memory 4 of 8', kept: 'Olive, the Slow Door Sentinel', close: 'Ada’s memory 4 of 8 · saved in the file' }, [
    'Before all this, every Sentinel had three rules. Come in peace and you can come through. No warships. And nobody gets to shut a gate on people.',
    'We called it the Promise. I could say it off by heart when I was twelve. Every Warden could.',
    'They kept an eye out for the Thren, too, and warned people when a swarm was coming. Nobody does that now.',
    'The Sentinels were never the danger. They were there to look after us. We handed them over to people who turned them on us.',
    'Now find out who built the machines that shut the gates. Gate breakers, they called them. Ask at Yard Nine.',
  ]),
  note(5, { gist: 'Ada’s fifth note · the gate breakers', from: 'Found by ADA-1 · Ada’s memory 5 of 8', title: 'Ada’s memory 5 of 8', kept: 'Ivy, the Breaker Sentinel', close: 'Ada’s memory 5 of 8 · saved in the file' }, [
    'They built thirty-one gate breakers at Yard Nine, all ready for the day one government ran every gate. Kellern built them. Custody signed for them.',
    'The Survey Office wrote the new rules: the ones that turned the Sentinels into jailers.',
    'Now the bit I’ve been putting off. I’m the one who taught the Wardens how to load those rules in.',
    'Two days of classes, in a nice room with good coffee. Nobody asked what it was for. Nor did I.',
    'And I was in the room when they signed it. That’s the next one. I’ve left it at the Tollgate. It took me a while to write.',
  ]),
  note(6, { gist: 'Ada’s sixth note · the room', from: 'Found by ADA-1 · Ada’s memory 6 of 8', title: 'Ada’s memory 6 of 8', kept: 'Norman, the Tollgate Sentinel', close: 'Ada’s memory 6 of 8 · saved in the file' }, [
    'Forty of us were in the room. Halvard Brook and I were the only two Wardens. The wars between the systems had only just finished. We’d all buried somebody.',
    'Lucan Calloway wanted one government, one fleet and no more wars. The lockdown would last five years, he said. Then he signed it. L. C.',
    'Three people made sure those five years never ended: the boss of Kellern, the head of Custody and the chief at the Survey Office.',
    'I said yes because I wanted the funerals to stop. They didn’t. They just happened out of sight.',
    'I’ve been saying sorry to the Sentinels ever since.',
    'Next is Hollowforge, the old factory where the Sentinels were made. Something in there’s still awake. Go and talk to it.',
  ]),
  note(7, { gist: 'Ada’s seventh note · the plan', from: 'Found by ADA-1 · Ada’s memory 7 of 8', title: 'Ada’s memory 7 of 8', kept: 'Alf, the Seam Sentinel', close: 'Ada’s memory 7 of 8 · saved in the file' }, [
    'I saw what those five years did. Kessel’s rigs on fire. Families shot at, by a gate I’d helped to lock.',
    'So the ship and I made a plan. My key can wake the Sentinels, one at a time. Then you tell them the truth, and let them make up their own minds.',
    'The last gate’s called the Threshold. That’s where the First Sentinel is, and all the others listen to it. Wake that one, and it can give them all their old rules back.',
    'I never got that far. I was too scared of what it would ask me.',
    'So that’s where you’re going. The last gate, and the First Sentinel.',
  ]),

  // ── the gates' cards (who comes if one turns bad: GATE_SHIPS, below) ─────
  story({
    // Ashgrove's checkpoint, at the Rift: he locked the Narrows gate and watched it go dark; this time he asks first
    id: 'rift_checkpoint', gist: 'Ashgrove’s at the gate again', kind: 'checkpoint', caller: 'custody',
    from: 'Inspector Ashgrove · Custody · the Kind Regard', title: 'Checkpoint, again',
    text: '“Afternoon. Ashgrove again. You left the Narrows in a bit of a hurry, and without a Charter. Papers, please.”',
    lines: [{ if: { flag: 'ashgrove_crossed' }, text: '“You shot at my people last time. I’ve not forgotten that ship.”' }],
    ships: [{ variant: 'lancer', n: 1 }, { variant: 'picket', n: 2 }], cargo: 'Custody patrol · the Kind Regard',
    choices: [
      { id: 'codes', label: 'Send Sam’s codes', tone: 'bluff', hint: 'It’s a Kellern code on a Kellern ship. He did see you at the Narrows, though.', odds: { base: 0.6, heat: -0.25 },
        win: { text: 'The code works · Ashgrove waves you on', blockade: 'pass', flag: 'codes_passed' },
        lose: { text: '“I did warn you.” · their guns are up', blockade: 'fight', heat: 0.1, flag: 'ashgrove_crossed' } },
      { id: 'talk', label: 'Talk your way through', tone: 'bluff', hint: 'He knows your ship now, so it’s harder.', odds: { base: 0.4, heat: -0.3 },
        win: { text: '“Mind how you go.” · you’re through', blockade: 'pass' },
        lose: { text: '“Not today.” · their guns are up', blockade: 'fight', heat: 0.1, flag: 'ashgrove_crossed' } },
      { id: 'run', label: 'Leg it for the gate', tone: 'run', hint: 'Under their guns. They’ll slow your jump.',
        win: { text: 'You break through · the whole system knows', blockade: 'run', flag: 'ashgrove_crossed' } },
      // (his own answer, not the one every checkpoint gets: she could sink his ship here, and at Dusk Mark he would thank her for never firing on
      // his people, 25 December 2026)
      { id: 'fight', label: 'Fight through', tone: 'fight', hint: 'The Kind Regard and her escorts. He won’t forget it.',
        win: { text: 'Weapons hot · you fight through', blockade: 'fight', flag: 'ashgrove_crossed' } },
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
    id: 'seam_sam', handover: true, gist: 'It’s Sam, all the way from Cerro', kind: 'plea', caller: 'miners', quote: true,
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
 * Yards landfall after the Slow Door, and her last offer before the Threshold. The other road offers are `offer_meet` and
 * `offer_identity` (content/calloway.ts).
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

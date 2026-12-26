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

/** ADA-1 gives each note back as the relay wakes (sentient-ship plan): the notice that comes before it names the relay. */
export const memoryHerald = (kept: string): { headline: string; reason: string } => ({ headline: 'Memory restored', reason: kept.split(',')[0]! });

/** A Warden's note: the archive's frame, its lines, and the close that puts it on the Wall. Every shown line is written out, for the German. */
function note(n: number, w: { gist: string; from: string; title: string; kept: string; close: string }, lines: string[]): CardDef {
  return story({
    id: `warden_note_${n}`, gist: w.gist, herald: memoryHerald(w.kept), kind: 'warning', caller: 'unknown', glass: 'cyan', status: 'Read only', quote: true, notitle: true,
    from: w.from, title: w.title,
    letter: { head: [['To', 'Whoever the Sentinels let through'], ['From', 'A. Aster'], ['Kept in', w.kept]], sign: '— A.' },
    text: lines.join('\n'),
    cargo: 'The Wayward · a note kept in the Sentinel',
    choices: [{ id: 'close', label: 'Close the note', tone: 'help', hint: '', win: { text: w.close, flag: `warden_note_${n}` } }],
  });
}

export const NOTE_CARDS: CardDef[] = [
  note(2, { gist: 'Ada’s second note · the lost ships', from: 'Recovered by ADA-1 · Ada’s memory 2 of 8', title: 'Ada’s memory 2 of 8', kept: 'The Rift Sentinel, Warden channel', close: 'Ada’s memory 2 of 8 · on the Wall' }, [
    'Twenty-three ships tried to reach the Core that night. Every one was turned back at a gate I’d helped lock.',
    'I logged them as they went. Hull, master, souls aboard. I never read the names out. I should have.',
    'The Drift did. They kept better books than me, and they kept them out loud.',
    'Listen to the wrecks. One of them is mine.',
  ]),
  story({
    // the Scrapgate: not a note but Ada's own voice on the relay, with its transcript
    id: 'warden_note_3', gist: 'Ada’s voice on the Sentinel · the keys', herald: memoryHerald('The Scrapgate Sentinel'), kind: 'warning', caller: 'unknown', glass: 'cyan', status: 'Recording', quote: true, notitle: true,
    from: 'Recovered by ADA-1 · Ada’s memory 3 of 8', title: 'A voice on the Sentinel',
    letter: { head: [['From', 'Ada Aster, recorded'], ['Kept in', 'The Scrapgate Sentinel, Warden channel']], sign: '— Ada' },
    text: [
      '“This is Ada. I was the attending officer that night. The order said the Wardens surrender their keys to me, so they did.”',
      '“Ilse gave me hers and said, ‘Don’t lose it.’ I didn’t. I didn’t hand any of them in, either.”',
      '“I told them it would bring peace. I believed it, for a while.”',
      '“Eight keys. Copies in my tender, the originals in my cutter. Nobody counting. If you’re hearing this, somebody finally counted.”',
      'Ask the Drift where the closures run.',
    ].join('\n'),
    cargo: 'The Wayward · a voice kept in the Sentinel',
    choices: [{ id: 'close', label: 'Close the recording', tone: 'help', hint: '', win: { text: 'Ada’s memory 3 of 8 · on the Wall', flag: 'warden_note_3' } }],
  }),
  note(4, { gist: 'Ada’s fourth note · the Covenant', from: 'Recovered by ADA-1 · Ada’s memory 4 of 8', title: 'Ada’s memory 4 of 8', kept: 'The Slow Door Sentinel, Warden channel', close: 'Ada’s memory 4 of 8 · on the Wall' }, [
    'The Accord gave every Sentinel three rules: every peaceful ship can pass; armed warships stay out; no gate can be closed to a whole people.',
    'That was the Covenant. I could recite it at twelve. Every Warden could.',
    'They also watched for the Thren and warned ships when a swarm was near. No one does that now.',
    'The Sentinels weren’t the danger. They were meant to keep us safe. We handed their controls to the people who used them against us.',
    'Find who built the gate breakers. The yards remember.',
  ]),
  note(5, { gist: 'Ada’s fifth note · the breakers, and a confession', from: 'Recovered by ADA-1 · Ada’s memory 5 of 8', title: 'Ada’s memory 5 of 8', kept: 'The Breaker Sentinel, Warden channel', close: 'Ada’s memory 5 of 8 · on the Wall' }, [
    'Thirty-one gate breakers were built at Yard Nine for the day one government controlled every gate. Kellern and the Offices of Peace signed for them.',
    'The Survey Office wrote the protocol those breakers carried.',
    'Now the part I’ve been avoiding. I taught the Wardens to load that protocol into the Sentinels.',
    'Two days of classes, in a room with good coffee. Nobody asked what it was for. I didn’t either.',
    'Find the room where they made the decision. The Free Ports kept the names.',
  ]),
  note(6, { gist: 'Ada’s sixth note · the room', from: 'Recovered by ADA-1 · Ada’s memory 6 of 8', title: 'Ada’s memory 6 of 8', kept: 'The Tollgate Sentinel, Warden channel', close: 'Ada’s memory 6 of 8 · on the Wall' }, [
    'Forty people were in the room. Halvard Brook and I were the two Wardens. The Border Wars had ended a month before. We’d all buried someone.',
    'Lucan Calloway wanted one government, one fleet and no more wars. He said the emergency would last five years.',
    'He signed. Three people made sure those five years never ended: Kellern’s chair, the Offices’ director and the Survey’s chief.',
    'I said yes because I wanted the funerals to stop. They didn’t. They just happened where no one could see.',
    'I’ve been apologising to the Sentinels ever since.',
    'Go where the gates began. Ask what’s waiting there.',
  ]),
  note(7, { gist: 'Ada’s seventh note · the plan', from: 'Recovered by ADA-1 · Ada’s memory 7 of 8', title: 'Ada’s memory 7 of 8', kept: 'The Seam Sentinel, Warden channel', close: 'Ada’s memory 7 of 8 · on the Wall' }, [
    'I saw what those five years brought. Kessel’s rigs burning. Families fired on at a gate I’d helped lock.',
    'So the tender and I made a plan. Ada’s key can wake each Sentinel, one at a time. Show them the records they were made to forget.',
    'At the Threshold is the First Sentinel. The others still answer to it. Restore the Covenant there, and it can send the original rules to every Sentinel.',
    'I never got that far. I was afraid of what the First Sentinel would ask me.',
    'The Threshold. The First Sentinel.',
  ]),

  // ── the gates' cards (who comes if one turns bad: GATE_SHIPS, below) ─────
  story({
    // Ashgrove's checkpoint, at the Rift: he locked the Narrows gate and watched it go dark; this time he asks first
    id: 'rift_checkpoint', gist: 'Ashgrove holds the gate', kind: 'checkpoint', caller: 'custody',
    from: 'Inspector Ashgrove · Offices of Peace · Kind Regard', title: 'Checkpoint, again',
    text: '“Good afternoon. Ashgrove, Kind Regard. You left the Narrows in a hurry, and without a Charter. Send your registry, please.”',
    lines: [{ if: { flag: 'ashgrove_crossed' }, text: '“You shot at my people there. I’ve not forgotten the hull.”' }],
    ships: [{ variant: 'lancer', n: 1 }, { variant: 'picket', n: 2 }], cargo: 'Custody blockade · the Kind Regard',
    choices: [
      { id: 'codes', label: 'Transmit Sam’s codes', tone: 'bluff', hint: 'A Kellern code on a Kellern hull. He saw the Narrows, though.', odds: { base: 0.6, heat: -0.25 },
        win: { text: 'Codes accepted · Ashgrove waves you on', blockade: 'pass', flag: 'codes_passed' },
        lose: { text: '“I did warn you.” · weapons warm', blockade: 'fight', heat: 0.1, flag: 'ashgrove_crossed' } },
      { id: 'talk', label: 'Talk your way through', tone: 'bluff', hint: 'He knows your hull from the Narrows. Harder.', odds: { base: 0.4, heat: -0.3 },
        win: { text: '“Mind how you go.” · cleared', blockade: 'pass' },
        lose: { text: '“Not today.” · weapons warm', blockade: 'fight', heat: 0.1, flag: 'ashgrove_crossed' } },
      { id: 'run', label: 'Run the gate', tone: 'run', hint: 'Under their guns. Their field slows the drive.',
        win: { text: 'You break through the blockade · the system is alerted', blockade: 'run', flag: 'ashgrove_crossed' } },
      // (his own answer, not the one every checkpoint gets: she could sink his ship here, and at Dusk Mark he would thank her for never firing on
      // his people, 25 December 2026)
      { id: 'fight', label: 'Fight through', tone: 'fight', hint: 'The Kind Regard and her wing. He won’t forget it.',
        win: { text: 'Weapons hot · you fight through', blockade: 'fight', flag: 'ashgrove_crossed' } },
    ],
  }),
  story({
    // the Scrapgate: the Offices know where she is going, and wait at the gate
    id: 'scrapgate_pickets', gist: 'Pickets wait at the gate', kind: 'checkpoint', caller: 'office',
    from: 'Offices of Peace · picket line', title: 'Pickets at the gate',
    text: '“Hauler Wayward. You’ve been opening gates the Continuance closed. Cut your drive and stand by to be boarded.”',
    ships: [{ variant: 'picket', n: 3 }], cargo: 'Three Offices pickets · engines cold',
    choices: [
      { id: 'run', label: 'Run the gate', tone: 'run', hint: 'Under their guns. Their field slows the drive.', win: { text: 'You break for the gate · they give chase', blockade: 'run' } },
      { id: 'fight', label: 'Fight through', tone: 'fight', hint: 'Three pickets. The Offices hear of it.', win: { text: 'Weapons hot · you take on the pickets', blockade: 'fight' } },
    ],
  }),
  story({
    // the Breaker: a Custody warship on the yard's gate (its "armed cranes" were never there to see, 25 December 2026)
    id: 'breaker_lockdown', gist: 'Yard lockdown · a warship on the gate', kind: 'checkpoint', caller: 'custody',
    from: 'Custody yard control · the Breaker', title: 'Yard lockdown',
    text: '“All traffic, the yard is locked. CCV Vigilance has the gate, and any hull near it is a target.”',
    ships: [{ variant: 'lancer', n: 1 }, { variant: 'picket', n: 2 }], cargo: 'CCV Vigilance · guns out',
    choices: [
      { id: 'fight', label: 'Fight through', tone: 'fight', hint: 'A capital ship and her wing.', win: { text: 'Weapons hot · you fight for the gate', blockade: 'fight' } },
      { id: 'run', label: 'Run the gate', tone: 'run', hint: 'Under her guns. Her field slows the drive.', win: { text: 'You break for the gate under her guns', blockade: 'run' } },
    ],
  }),
  story({
    // the Seam: the Voice is the relay, and it asks for Ada's key
    id: 'seam_voice', gist: 'The Voice asks for Ada’s key', kind: 'warning', caller: 'unknown',
    from: 'The Voice · every terminal at once', title: 'WE WERE TOLD TO WAIT',
    text: '“TENDER. ADA ASTER’S KEY. WE BUILT THE SENTINELS’ MINDS BEFORE YOUR ACCORD. WE WERE TOLD TO WAIT FOR A WARDEN. GIVE US THE KEY. WE WILL CARRY YOUR MESSAGE TO EVERY SENTINEL.”',
    cargo: 'No ship · the Sentinel itself',
    choices: [
      { id: 'give', label: 'Give it the key', tone: 'help', hint: 'It will speak for you.', win: { text: '“THANK YOU. NOBODY SAYS THAT TO US.” · the key is in its hands', flag: ['seam_key_given', 'lane_keys'] } },
      { id: 'ask', label: 'Ask what it would say', tone: 'bluff', hint: 'It only says what it is told.', win: { text: '“WHATEVER YOU SAY. THAT IS THE PROBLEM.”', flag: 'seam_asked' } },
      { id: 'keep', label: 'Keep the key', tone: 'refuse', hint: 'Ada never used it either.', win: { text: '“WE WILL WAIT. WE ARE GOOD AT IT.”', flag: 'seam_key_kept' } },
    ],
  }),
  story({
    // the Seam's low point (owner, 19 December 2026): the truth reached Cerro, and so did Custody. Sam is taken for the code he gave
    // her, and held aboard the Patience until the Threshold (sim/calloway.ts finaleCard; freed there, content/script/threshold.ts)
    id: 'seam_sam', handover: true, gist: 'Sam, all the way from Cerro', kind: 'plea', caller: 'miners', quote: true,
    from: 'Sam Okoro · carried by your Sentinels', title: 'Everyone here heard it',
    text: '“Juno, it’s Sam. Your Sentinels carried Ada’s voice all the way back to Cerro. Nobody here believes the Varo story any more.”\n“Hang on. There’s a Custody cutter at the dock. They want the man who gave you the code.”\n“Don’t turn round, Juno. Whatever they—”',
    cargo: 'Sam’s voice · carried Sentinel to Sentinel',
    choices: [
      { id: 'call', label: 'Sam? Sam!', tone: 'help', hint: 'The line is dead. They have him.', win: { text: 'Signal lost · Sam Okoro, Cerro', flag: 'sam_taken' } },
    ],
  }),
];

/**
 * Who comes when a gate's checkpoint turns bad, by its card: the capital ship the card names, or (null) the card's own hulls and nothing bigger.
 * Every gate has its own. Until 25 December 2026 each of them brought the CCV Diligence: sunk at the Rift, back at the Scrapgate in place of the
 * "three pickets" its card promises, and again at the Breaker and the Tollgate. (The Patience is Calloway's alone.)
 */
export const GATE_SHIPS: Readonly<Record<string, string | null>> = {
  rift_checkpoint: 'Kind Regard', scrapgate_pickets: null, breaker_lockdown: 'CCV Vigilance', story_tollgate: 'CCV Prudence',
};

/** Ada's last note, before the endings: to Juno, unless ADA-1 was let rest at the Seam, then to whoever flies her. */
export const NOTE_8 = {
  title: 'Ada’s memory 8 of 8',
  kept: {
    sign: '— Your grandmother',
    /** Juno's answer: the button that goes on to the choice. */
    answer: 'You could have asked me.',
    lines: [
      'Juno. If my tender brought you here, it found you. I asked it to look after my family if it ever could. I’m sorry. That wasn’t fair to either of you.',
      'I helped shut these gates. This Sentinel holds the last of what we worked out, the tender and I: how to wake the whole network at once. I never got to use it.',
      'The keys would have worked in any hand. Whatever you do at that gate, do it because you chose to. I’ve had enough of people signing things for other people.',
      'Tell it I said thank you. It’ll pretend not to care.',
    ],
  },
  burned: {
    sign: '— A.',
    answer: 'My name is Juno. I chose.',
    lines: [
      'To whoever flies her. My tender went quiet before the end. That was its right, and yours.',
      'Whatever you do at that gate, do it because you chose to. I’ve had enough of people signing things for other people.',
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
    id: 'offer_see', gist: 'Calloway asks about the motes', from: 'Governor Idris Calloway · Offices of Peace', title: 'What did you see?',
    text: '“At the Slow Door, something gathered on the gate. Tell me what it did. Exactly. I’ll pay in days.”',
    choices: [
      { id: 'tell', label: 'Tell her', tone: 'help', hint: 'She gets your readings. You get a day.', win: { text: 'She listens without interrupting · a day gained', flag: 'calloway_curious', hunt: 1 } },
      { id: 'ask', label: 'Ask why she wants to know', tone: 'bluff', hint: 'Ask her a question back.', win: { text: '‘Because I have seen it before.’ · she closes the channel', flag: 'calloway_seen_before' } },
      { id: 'refuse', label: 'Cut the channel', tone: 'refuse', hint: 'What you saw is yours.', win: { text: '“Then we both guess.”' } },
    ],
  }),
  offer({
    id: 'offer_stop', gist: 'Calloway offers to meet alone', from: 'Governor Idris Calloway · Offices of Peace', title: 'Stop, and I stop',
    text: '“One system from the end. Power down and I’ll meet you alone, guns cold. I’m not offering because I have to. I’m tired of this too.”',
    choices: [
      { id: 'accept', label: 'Power down', tone: 'help', hint: 'Her fleet holds back. Fire on her ships and she will know.', win: { text: 'She comes alone · her fleet holds back a day', flag: 'calloway_alone', hunt: 1, notice: { custody: -6, office: -6 } } },
      { id: 'refuse', label: 'Keep flying', tone: 'refuse', hint: 'Nothing changes before the Threshold.', win: { text: '“Then at the Threshold, Juno.”' } },
    ],
  }),
];

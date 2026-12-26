import { FRAGMENTS_ALL } from './story';

// ── the file (the Wall, in the code) ──────────────────────────────────────
// What Juno has worked out so far, as the player reads it ("the file"): each
// piece of evidence and each supporting clue says what it proves, what it
// does not prove yet, and where to look next, in the words people out here
// would use (docs/COPY.md). The rows are read off flags the story already
// sets (`frag_*`, `clue_*`); the Wall adds no state of its own (sim/wall.ts).
// Every row can be found: a question nobody can answer is never shown as open.
//
// `at` is the region the row belongs to on the eight-region chart, -1 for
// Cerro. `short` marks the rows the three-region chart plays too.

type Certainty = 'fact' | 'inference';

export interface WallItem {
  flag: string;
  kind: 'fragment' | 'clue';
  name: string;
  certainty: Certainty;
  /** The region it comes in (eight-region chart; -1 is Cerro). */
  at: number;
  /** One line: what it proves. */
  proves: string;
  /** One line: what it does not prove yet. */
  not: string;
  /** For the curious: a little more. Never the only place a fact lives. */
  detail: string;
  /** The question it answers, shown while it is missing. */
  ask: string;
  /** Where to look next, once it is found. */
  lead: string;
  /** On the three-region chart too. */
  short?: boolean;
  /** The Continuance's own line it answers (content/script/broadcasts.ts), shown as "They say". */
  says?: string;
  /** Other rows it ties to: once both are found, the Wall says so. */
  links?: string[];
}

type Row = Omit<WallItem, 'kind' | 'name'> & { name?: string };

const fragment = (r: Row): WallItem => {
  const f = FRAGMENTS_ALL.find((x) => x.flag === r.flag);
  if (!f) throw new Error(`no fragment ${r.flag}`);
  return { kind: 'fragment', ...r, name: f.name };
};
const clue = (r: Row & { name: string }): WallItem => ({ kind: 'clue', ...r });

/** In the order the story finds them. */
export const WALL: WallItem[] = [
  clue({
    flag: 'archive_woke', name: 'ADA-1, the ship’s computer', certainty: 'fact', at: -1, short: true,
    proves: 'Your ship used to be Ada Aster’s. Her computer’s still in it, and so is her key.',
    not: 'What Ada did that night, and why.',
    detail: 'ADA-1 flew with Ada for twenty years. When Ada died, Kellern took the ship and locked ADA-1 away for five more. Ned’s yard let her out.',
    ask: 'What does she remember?',
    lead: 'Wake the Sentinels. They were there that night too.',
  }),
  clue({
    flag: 'clue_archive_log', name: 'How you got this ship', certainty: 'fact', at: -1, short: true,
    proves: 'ADA-1 put this ship on your contract herself, from inside Kellern’s own paperwork.',
    not: 'Why it had to be you.',
    detail: 'Kellern locked her away, but she could still see their files. She found your name in one.',
    ask: 'Why this ship?',
    lead: 'Ada wanted somebody to find this. Look for anyone who remembers her.',
  }),
  clue({
    flag: 'clue_reserves', name: 'Varo’s last warning', certainty: 'fact', at: -1, short: true,
    proves: 'Varo’s Sentinel never went wrong. It saw the swarm coming, and it was ordered to keep quiet.',
    not: 'Who gave the order, or why the swarm went to Varo at all.',
    detail: 'Maud, the first Sentinel you woke, still had Varo’s last message: a warning about the swarm, and the order that switched it off. Same hour.',
    ask: 'Did the Sentinel go wrong at Varo?',
    lead: 'Somebody near Halden’s Reach heard the order given. And Kellern keeps its books there.',
  }),
  fragment({
    flag: 'frag_order', certainty: 'fact', at: 0, short: true,
    proves: 'The gates were shut on purpose. There’s a signed order.',
    not: 'Who signed it, or why.',
    detail: 'Ilse Marrow was a Warden, on duty that night. She was told to lock down the Sentinels, and she’s kept the order for twenty-five years.',
    ask: 'Who shut the gates, and on whose say-so?',
    lead: 'Find out who signed it. Kellern’s books might say.',
  }),
  clue({
    flag: 'clue_order_sig', name: 'The order, signed L. C.', certainty: 'fact', at: 0,
    proves: 'The order to lock down the Sentinels was signed by somebody with the initials L. C.',
    not: 'Who L. C. is.',
    detail: 'Emergency Order 1. New rules for every outer Sentinel, the Wardens to hand in their keys, and every lockdown to be written down as a Varo safety measure.',
    ask: 'Who signed the order to shut the gates?',
    lead: 'Kellern’s books might have the same initials in them.',
  }),
  clue({
    flag: 'clue_ghost', name: 'Thren, close in', certainty: 'fact', at: 0,
    proves: 'There are Thren in Halden’s Reach now. They used to keep well away.',
    not: 'What’s bringing them in.',
    detail: 'A shimmer, out past Halden’s gate. The rocks round here are covered in their cuts.',
    ask: 'What’s bringing the Thren in so close?',
    lead: 'They chase anything carrying Cyrite. See who’s moving it.',
  }),
  clue({
    flag: 'clue_relay_answered', name: 'Winnie knew Ada’s ship', certainty: 'fact', at: 0,
    proves: 'Winnie, the Narrows Sentinel, still answers to Ada’s key. She said so out loud, on every channel.',
    not: 'Who was listening.',
    detail: 'The tower lit up bit by bit when the key got to it. Then Winnie read out the key, the ship and the name on it.',
    ask: 'Who knows ADA-1’s on board?',
    lead: 'Anybody who was listening. Keep moving.',
  }),
  clue({
    flag: 'warden_note_1', name: 'Ada’s memory 1 of 8', certainty: 'fact', at: 0,
    proves: 'Ada switched the Narrows off herself, because she was told to. She kept the key, and left her story with eight of the Sentinels.',
    not: 'What she left with the other seven.',
    detail: 'She left it with Winnie, for whoever woke her up. It ends: find the Drift next.',
    ask: 'What did Ada leave behind?',
    lead: 'Find the Drift: the families nobody would let land. They know who got turned away.',
  }),
  clue({
    flag: 'ada_named', name: 'Ada Aster', certainty: 'fact', at: 0,
    proves: 'Ada Aster was a Gate Warden, on duty at the Narrows. She was also your grandmother.',
    not: 'What she saw there, or what she left behind.',
    detail: 'Ilse Marrow knew Ada’s ship the second she saw it. Your family was only ever told that Ada was lost in service.',
    ask: 'Who was Ada Aster?',
    lead: 'Go to the Narrows, her old gate.',
  }),
  fragment({
    flag: 'frag_ledger', certainty: 'fact', at: 0, short: true,
    proves: 'Food and medicine for everyone out here was paid for, and never sent. Kellern’s real books show who pocketed the money.',
    not: 'Who ordered the gates shut, or what the Thren have to do with it.',
    detail: 'Kellern keeps two sets of books. The inspectors only ever see one. Adam Brook kept the other.',
    ask: 'Where did the food and medicine go?',
    lead: 'Ships went missing that night too. Ask the people who lost them.',
  }),
  clue({
    flag: 'clue_sig_reach', name: 'L. C. in Kellern’s books', certainty: 'inference', at: 0,
    proves: 'Every payment that night was signed off by somebody with the initials L. C.',
    not: 'Who L. C. is.',
    detail: 'The same two letters as on the order, over and over, in the same handwriting.',
    ask: 'Who is L. C.?',
    lead: 'Keep an eye out for those initials. Somebody further out must know them.',
  }),
  clue({
    flag: 'rec_closing', name: 'Winnie’s log · the Narrows', certainty: 'fact', at: 0,
    proves: 'The Narrows was switched off by hand that night, by the Warden on duty.',
    not: 'Who told her to.',
    detail: 'There’s one line in the log. Sentinel switched off by hand. Warden on duty: A. Aster.',
    ask: 'How did the Narrows go dark?',
    lead: 'The Sentinel at the Rift has Ada’s next note.',
  }),
  fragment({
    flag: 'frag_manifests', certainty: 'fact', at: 1, short: true,
    proves: 'Twenty-three ships got turned away that night, and none of them made it home. “Lost in service” was a lie.',
    not: 'Who gave the orders, or why.',
    detail: 'Ma Saffi’s people kept every name. Some of those ships were sent on to gates that were already shut.',
    ask: 'What happened to the ships that went missing that night?',
    lead: 'Some of the wrecks ended up in the Salvage Belt. Have a look there.',
  }),
  clue({
    flag: 'rec_turnaway', name: 'Ada’s list · the Rift', certainty: 'fact', at: 1,
    proves: 'Ada wrote down all twenty-three ships as they were turned back: the ship, the captain, and how many were on board.',
    not: 'Where they went after that.',
    detail: 'Peg at the Rift kept the list. Every line ends the same way: refused, no reason given.',
    ask: 'Who got shut out?',
    lead: 'Look at the wrecks in the Salvage Belt. One of them’s Ada’s.',
  }),
  fragment({
    flag: 'frag_blackbox', certainty: 'fact', at: 2,
    proves: 'Ada says it herself: the order came from the core, and she helped them carry it out.',
    not: 'Why she said yes.',
    detail: 'Dov Kessler cut the recorder out of her old wreck. Her last message was for you.',
    ask: 'What did Ada see that night?',
    lead: 'Now find out which gates they shut. Somebody in the Drift Deep has a map.',
  }),
  clue({
    flag: 'rec_keys', name: 'Ada’s key · the Scrapgate', certainty: 'fact', at: 2,
    proves: 'Every Warden handed their key in to Ada. She made one key out of all of them, and hid it in your ship.',
    not: 'What changed her mind.',
    detail: 'Patch at the Scrapgate kept the recording. Ada says she never handed in a single one of them.',
    ask: 'How come the Wayward’s got Ada’s key?',
    lead: 'Find a map of every gate they shut, and have a good look at the shape.',
  }),
  fragment({
    flag: 'frag_charts', certainty: 'inference', at: 3,
    proves: 'The shut gates make a ring round the core. It’s a fence, and everyone out here’s on the wrong side of it.',
    not: 'Who drew it up.',
    detail: 'Ossie Raine’s marked every gate that turned her back for twenty-five years. They’re all on the one curve. Ada had a map just like it.',
    ask: 'What shape do the shut gates make?',
    lead: 'Somebody built the machines that shut them. Try the Breaker Yards.',
  }),
  clue({
    flag: 'clue_survey', name: 'The Survey Office’s hidden reports', certainty: 'fact', at: 3,
    proves: 'There are more Thren attacks every year, ever since the Sentinels went quiet. The government’s own scientists know, and they’ve hidden every report.',
    not: 'What the Thren are after.',
    detail: 'One of the scientists told you, off the record. The more Cyrite gets dug up, the worse it gets.',
    ask: 'What does the Survey Office know about the Thren?',
    lead: 'Find out what the Thren were following, the night they got to Varo.',
    says: 'Thren attacks are rising. Working Sentinels attract them.',
    links: ['frag_charts', 'clue_cyrite'],
  }),
  clue({
    flag: 'rec_ring', name: 'The Promise · the Slow Door', certainty: 'fact', at: 3,
    proves: 'Every Sentinel was built to keep three rules. Come in peace and you can come through. No warships. And nobody gets to shut a gate on people.',
    not: 'Who made them break it.',
    detail: 'Olive at the Slow Door kept the note. Every Warden knew the Promise off by heart.',
    ask: 'What were the Sentinels for?',
    lead: 'Now find out who built the machines that shut the gates. Ask at Yard Nine.',
  }),
  fragment({
    flag: 'frag_workorder', certainty: 'fact', at: 4,
    proves: 'The government ordered thirty-one gate breakers from Yard Nine, and it ordered them well before Varo.',
    not: 'Whose name goes with the seal on it.',
    detail: 'A gate breaker’s a machine for shutting a gate. This is the order for the very first one, with a date, a price and a government seal.',
    ask: 'Who built the machines that shut the gates?',
    lead: 'Old Mirren might have the names. Her mum was in the room.',
  }),
  clue({
    flag: 'clue_sig_yards', name: 'The seal on the work order', certainty: 'inference', at: 4,
    proves: 'The seal on the work order goes with those same initials: L. C.',
    not: 'Whose initials they are.',
    detail: 'Ben Anand filed that seal for nineteen years, and never once saw a name on it.',
    ask: 'Whose seal is it?',
    lead: 'Somebody wrote down who was in the room. Find the forty names.',
  }),
  clue({
    flag: 'rec_readings', name: 'Ada’s lessons · the Breaker', certainty: 'fact', at: 4,
    proves: 'Ada taught the other Wardens how to load the new rules: the ones that locked the Sentinels down.',
    not: 'Whether she knew what they were for.',
    detail: 'Two days of lessons, with good coffee. Ivy at the Breaker kept the note. ADA-1 helped to write them.',
    ask: 'Who showed the Wardens how to do it?',
    lead: 'Ada was in the room when they signed it. She’ll tell you at the Tollgate.',
  }),
  fragment({
    flag: 'frag_witnesses', certainty: 'fact', at: 5,
    proves: 'Forty people were in the room when it was decided, and they’ve all kept quiet about it.',
    not: 'What each of them got for it.',
    detail: 'Mirren’s mother took the notes, and kept the names in a biscuit tin. Some of them were from out here. Ada’s on the list.',
    ask: 'Who was in the room?',
    lead: 'Wake the Sentinel at Yard Nine, and tell it who decided.',
  }),
  clue({
    flag: 'clue_sig_ports', name: 'Lucan Calloway', certainty: 'fact', at: 5,
    proves: 'L. C. is Lucan Calloway. He ran the government’s Emergency Authority, and he signed the order.',
    not: 'What his daughter knows. She’s Governor Calloway.',
    detail: 'The same initials as on the order, in the books and on the seal.',
    ask: 'What does L. C. stand for?',
    lead: 'The Governor’s his daughter. Decide if she hears it from you.',
  }),
  clue({
    flag: 'rec_minutes', name: 'The room · the Tollgate', certainty: 'fact', at: 5,
    proves: 'Forty people sat in that room, and not one of them said no. Ada was one of the forty.',
    not: 'Why nobody spoke up.',
    detail: 'Norman at the Tollgate kept the note. It was only meant to last five years. Three people made sure it never ended.',
    ask: 'What happened in the room?',
    lead: 'Next is Hollowforge, the old factory where the Sentinels were made. Something in there’s still awake.',
  }),
  fragment({
    flag: 'frag_keys', certainty: 'fact', at: 6, short: true,
    proves: 'The Voice built the gate breakers. It was told to forget, and it never could.',
    not: 'Whether you can trust it.',
    detail: 'The Voice is old factory machines that nobody ever switched off. It made the Sentinels, too.',
    ask: 'What’s still awake in the old factory?',
    lead: 'Hilda at Hollowforge remembers that night as well. Wake her up.',
  }),
  clue({
    flag: 'clue_cyrite', name: 'What the Thren want', certainty: 'fact', at: 6,
    proves: 'The Thren follow Cyrite. We dig it up and move it about, and they come after it. With the Sentinels locked down, nobody gets warned.',
    not: 'Whether anybody can stop them.',
    detail: 'A government convoy full of Cyrite left Hollowforge for Varo, and the swarm went with it.',
    ask: 'What do the Thren want?',
    lead: 'Next stop, the Seam. Ada left another note there.',
  }),
  clue({
    flag: 'rec_sealed', name: 'Ada’s plan · the Seam', certainty: 'fact', at: 6,
    proves: 'Ada had a plan. Wake the Sentinels, tell them the truth, and get the First Sentinel to give them their old rules back.',
    not: 'What the First Sentinel’s going to ask you.',
    detail: 'Alf at the Seam kept the note. Ada never made it to the last gate. She was too scared of what it’d ask her.',
    ask: 'What was Ada trying to do?',
    lead: 'The last gate’s called the Threshold. Wake the First Sentinel.',
  }),
];

export const WALL_BY_FLAG: Record<string, WallItem> = Object.fromEntries(WALL.map((w) => [w.flag, w]));

import type { CardDef } from '../sim/comms';
import { RECOVERY_FLAG } from '../sim/recovery';

// ── the story ─────────────────────────────────────────────────────────────
// Three acts. The Breakout (Cerro: steal her, get out). The Run (the Reach
// and the Marches: the chart, the Net, Calloway closing, and the people who
// remember the night the lanes went dark). The Choice (the Hollows and the
// Threshold: what the file is worth).
//
// Through the Run the file grows. A handful of story beats, each a comms
// card that comes once a journey, in its region: a Lane Warden who heard the
// shutdown order, a Kellern clerk with the Krail ledgers, a Holdfast moot,
// a Drift fleet with the lost ships' manifests, a Gutter broker, and the
// Voice, which kept the keys. Each beat can add a piece of the Severance's
// history to the file (a `frag_` flag), an ally, a buyer or a copy sent on,
// and those open endings at the Threshold (content/endings.ts). The journey
// deals the beat due in each sortie (sim/story.ts); the world plays it a
// little after arrival (sim/world.ts). The eight-region journey has two a
// region, ten more, and four more pieces of the file.

export interface Act {
  n: 1 | 2 | 3;
  name: string;
}

export const ACTS: Act[] = [
  { n: 1, name: 'The Breakout' },
  { n: 2, name: 'The Run' },
  { n: 3, name: 'The Choice' },
];

/** The region the Choice begins in (the Hollows: the last before the Threshold). */
export const CHOICE_REGION = 2;
/** Seconds into a sortie before the story beat calls. */
export const STORY_AT = 40;
/**
 * Act I past the gate (docs/ONBOARDING.md): Lane Control's breach notice (no way out offered), Sam's private offer of a
 * maintenance code a little way on, then the archive that wakes. Three cards, one a moment after the other, at the start of the
 * first sortie beyond Cerro. `story_bay` (the work bay's account) and `story_raiders` (the intercept) are the odd ones out:
 * they are played inside the training.
 */
export const BREACH_BEAT = 'story_breach';
export const SAM_BEAT = 'story_sam';
/** Where Sam's private channel always comes in from, in degrees (the bearing line and the RX readout on his calls). */
const SAM_BEARING = 47;
export const WAKE_BEAT = 'story_wake';
/** ADA-1, the ship's Warden core, as the radio and her cards name her (sentient-ship plan, owner 2026-11-27). */
export const ADA = 'ADA-1 · your ship';
/** Set once she has spoken to Juno: her first card, or the one-time card for a save that read the old letter. */
export const CORE_MET = 'core_met';
/** A save that read the old letter, loaded since: ADA-1's one-time card is due (meta/save.ts). */
export const CORE_CATCHUP = 'core_catchup_due';
/** What the first Sentinel she wakes has kept, in ADA-1's words, as the Promise closes: Varo's Sentinel tried to warn people. */
export const CORE_FIRST = '“It’s kept Varo’s last message, Juno. Their Sentinel saw the Thren coming and sent a warning. The same hour, an order switched it off. It never went wrong. They gagged it.”';
/** The opening's chain past Cerro. There is no registry card: the code's notice says it (owner 2026-10-31). */
export const CERRO_BEATS = [BREACH_BEAT, SAM_BEAT, WAKE_BEAT] as const;
/**
 * Seconds into that sortie before the chain begins: after the jump-arrival sweep and the system's title card are done
 * (render/sector.ts ARRIVE_HOLD + ARRIVE_SWING = 8 s), so the breach notice never cuts the camera short (owner, 2 November 2026).
 */
export const OPENING_AT = 9;

/** A piece of the Severance's history: the flag that carries it, and how the Archive names it. */
export interface Fragment {
  flag: string;
  name: string;
  /** One line: what it proves. */
  line: string;
  /** Where to look, for the Archive while it is missing. */
  where: string;
}

export const FRAGMENTS: Fragment[] = [
  { flag: 'frag_order', name: 'The order', line: 'The order to shut the gates, signed at the very top.', where: 'Someone at Halden’s Reach heard it given.' },
  { flag: 'frag_ledger', name: 'The ledger', line: 'Kellern’s real books: what never got sent, and who pocketed the money.', where: 'Kellern keeps its books at Halden’s Reach.' },
  { flag: 'frag_manifests', name: 'The lost ships', line: 'The ships that got turned away, the night the gates shut.', where: 'The Drift families kept their names.' },
  { flag: 'frag_keys', name: 'What the Voice remembers', line: 'Who built the gate breakers, the machines that shut the gates.', where: 'Something’s still awake in the old factory.' },
];

export const FRAGMENT_FLAGS = FRAGMENTS.map((f) => f.flag);

/** The four more the long journey's beats bring in: its file has eight pieces, and the endings count them all (content/endings.ts). */
const FRAGMENTS_LONG: Fragment[] = [
  { flag: 'frag_blackbox', name: 'The black box', line: 'Ada’s flight recorder, and her last message.', where: 'One of the wrecks in the Salvage Belt still has its recorder.' },
  { flag: 'frag_charts', name: 'The map', line: 'Every gate that got shut, all marked on one map.', where: 'Somebody in the Drift Deep has been keeping one.' },
  { flag: 'frag_workorder', name: 'The work order', line: 'The government’s order to build the breakers, signed and dated.', where: 'The Breaker Yards filed everything.' },
  { flag: 'frag_witnesses', name: 'The forty names', line: 'The people in the room, who all kept quiet.', where: 'Somebody in the Free Ports kept a list.' },
];
export const FRAGMENTS_ALL: Fragment[] = [...FRAGMENTS, ...FRAGMENTS_LONG];
export const FRAGMENT_FLAGS_LONG = FRAGMENTS_ALL.map((f) => f.flag);

/**
 * A story beat: its card, and the region it comes in (or any later one, if it was missed). `region` is the
 * three-region chart's; `long` is the eight-region chart's (two a region: one that moves the file, one a faction).
 * A beat with no `region` belongs to the long chart alone.
 */
export interface Beat {
  card: string;
  /** Comes only once this flag is set: a follow-up to an earlier choice. Never gates the main spine. */
  needs?: string;
  /** Comes only on arriving at a gate: the lane out of the region is where she waits. */
  gate?: boolean;
  region?: number;
  long: number;
}

export const BEATS: Beat[] = [
  { card: 'story_warden', region: 0, long: 0 },
  { card: 'story_ledger', region: 0, long: 0 },
  { card: 'story_brook_arrest', needs: 'brook_met', long: 0 },
  { card: 'story_calloway_narrows', needs: 'archive_woke', gate: true, long: 0 },
  { card: 'story_moot', region: 1, long: 1 },
  { card: 'story_drift', region: 1, long: 1 },
  { card: 'story_oduya_rigs', needs: 'pact_holdfast', long: 1 },
  { card: 'story_broker', region: 1, long: 2 },
  { card: 'story_kesh', needs: 'broker', long: 2 },
  { card: 'story_vell_betray', needs: 'broker', long: 2 },
  { card: 'story_ada', needs: 'frag_blackbox', long: 2 },
  { card: 'story_salvor', long: 2 },
  { card: 'story_charts', long: 3 },
  { card: 'story_ferry', long: 3 },
  { card: 'story_ferry_agent', needs: 'ferry_met', long: 3 },
  { card: 'story_workorder', long: 4 },
  { card: 'story_crew', long: 4 },
  { card: 'story_tam_brother', needs: 'archive_woke', long: 4 },
  { card: 'story_harbour', long: 5 },
  { card: 'story_ines_offer', needs: 'ines_berth', long: 5 },
  { card: 'story_vell_reckoning', needs: 'broker', long: 5 },
  { card: 'story_tollgate', needs: 'archive_woke', long: 5 },
  { card: 'story_witnesses', long: 5 },
  { card: 'story_voice', region: 2, long: 6 },
  { card: 'story_thren', long: 6 },
  { card: 'story_echo_sable', needs: 'archive_woke', long: 6 },
  { card: 'story_aide', long: 7 },
  { card: 'story_toll', long: 7 },
  { card: 'story_oren_who', needs: 'archive_woke', long: 7 },
  { card: 'story_implant', needs: 'archive_woke', long: 7 },
];

/** The people the beats bring in, by the flags that mean you met them, for the Archive. */
export const STORY_PEOPLE: Array<{ flags: string[]; name: string }> = [
  { flags: ['frag_order', 'copy_warden'], name: 'Ilse Marrow, who used to be a Warden' },
  { flags: ['frag_ledger'], name: 'Adam Brook, a Kellern clerk' },
  { flags: ['pact_holdfast'], name: 'Councillor Oduya of Kessel Hold' },
  { flags: ['frag_manifests', 'pact_drift'], name: 'Ma Saffi of the Long Walk' },
  { flags: ['broker'], name: 'Val, who buys and sells for the gangs' },
  { flags: ['frag_keys', 'lane_keys', 'voice_read'], name: 'The Voice' },
  { flags: ['frag_blackbox'], name: 'Dov Kessler, a scrap dealer' },
  { flags: ['tarik_charts'], name: 'Tarik Silva, a map-maker' },
  { flags: ['frag_workorder'], name: 'Ben Anand, a yard clerk' },
  { flags: ['frag_witnesses'], name: 'Mirren, keeper of the list' },
];

/** One line for a glance at the pop-up: what is happening, before any of the detail. */
const GIST: Record<string, string> = {
  "story_bay": "The company will pay for a launcher",
  "story_raiders": "Two unknown ships · surrender or fight",
  "story_seized": 'The raiders take your ship and your ore',
  "story_breach": 'Breach of contract · they’re taking the ship',
  "story_sam": 'Sam has a code to stop the autopilot',
  "story_wake": 'ADA-1 wakes up · she has Ada’s key',
  "sentinel_covenant": 'The first Sentinel wakes up, and remembers its promise',
  "story_core_catchup": 'ADA-1 · the ship’s computer',
  "story_registry": 'Checkpoint · your papers decide',
  "story_warden": 'Ilse Marrow was a Warden that night',
  "story_ledger": 'A Kellern clerk offers you the real books',
  "story_brook_arrest": "Brook has been taken by Custody",
  "story_order": 'The order to shut the gates',
  "story_handwriting": "Ilse knows Ada’s old ship",
  "ilse_recording": "Ilse sends another copy of the order",
  "story_brook_road": "Brook has been taken by Custody",
  "story_brook_declined": "Brook has been taken by Custody anyway",
  "story_calloway_narrows": "The Governor offers you a clean name",
  "story_calloway_toll": "Calloway’s here, and she’s got Sam",
  "story_calloway_toll_turned": "Calloway’s here, and she’s got Sam",
  "narrows_checkpoint": "Ashgrove holds the gate at the Narrows",
  "story_oduya_rigs": 'Kessel’s rigs are under attack',
  "story_moot": "Kessel Hold wants to hear your evidence",
  "story_drift": "The Drift share their list of lost ships",
  "story_broker": 'Val offers you money up front for the file',
  "story_kesh": 'Kesh says Val’s selling you out',
  "story_vell_betray": 'Val’s told the Governor where you’re headed',
  "story_ada": "Ada Aster’s last message, on the recorder",
  "story_salvor": 'Dov needs a hand cutting out a recorder',
  "story_charts": 'An old map-maker swaps you his maps',
  "story_ferry": "The Quiet Ferry offers a ride",
  "story_ferry_agent": 'There’s a government spy on the ferry',
  "story_workorder": 'Ben Anand has the first gate breaker order',
  "story_crew": "Yard crews ask you to stand with them",
  "story_tam_brother": "Sam asks you to warn his brother",
  "story_harbour": 'The Dust Traders offer you a dock',
  "story_ines_offer": 'The Dust Traders want to buy a copy',
  "story_witnesses": 'Forty names, all of them kept quiet',
  "story_vell_reckoning": 'Val wants to settle up',
  "story_tollgate": 'Calloway’s shut the gate behind you',
  "story_voice": 'The Voice remembers twelve ships sent to Varo',
  "story_thren": 'The Thren are following your Cyrite',
  "story_mirren_relay": 'Waking the Sentinel would give away a hidden pier',
  "story_echo_sable": 'Echo and Sable each want a favour',
  "story_aide": 'Somebody who works for the Governor asks your plan',
  "story_toll": 'The Last Toll wants paying',
  "story_oren_who": 'Oren’s first question: who are you?',
  "story_oren_cost": 'Oren’s second question: what did it cost?',
  "story_oren_why": 'Oren’s third question: what’s it for?',
  "story_implant": 'ADA-1 tells you why she picked you'
};

const story = (c: Omit<CardDef, 'trigger' | 'repeat'>): CardDef => ({ trigger: 'story', gist: GIST[c.id], ...c });

/**
 * Cerro's Jump Gate: the first time the Score is a door. The registry reads the pilot, not the hull: a compliant
 * pilot is waved through; one under review has to scan, pay, send the yard's codes, run or fight.
 */
export const REGISTRY_CARD: CardDef = {
  id: 'story_registry', gist: GIST.story_registry, kind: 'checkpoint', caller: 'custody', trigger: 'lane',
  from: 'Custody blockade · Cerro gate', title: 'Pilot under review',
  text: '“Hauler OB-7731-A, reported stolen. Gate access is suspended pending inspection. Stand by.”',
  lines: [
    { if: { flag: 'tam_codes' }, text: 'Sam’s codes are loaded.' },
    { if: { heatMin: 0.5 }, text: 'Your ship is flagged across the system.' },
  ],
  ships: [{ variant: 'lancer', n: 1 }, { variant: 'picket', n: 2 }], cargo: 'Custody patrol ship, fully armed',
  fee: { base: 40, heat: 60 },
  truths: [
    { id: 'corrupt', weight: 1, read: 'Her log shows she has waved ships through for a fee all week.' },
    { id: 'by_book', weight: 1, read: 'Her record is clean. She goes by the book.' },
  ],
  choices: [
    {
      id: 'show', label: 'Show your papers', tone: 'pay', hint: 'Waved through, no log. Needs papers that have already passed a scan.',
      needs: { flag: 'codes_passed' },
      win: { text: 'She waves you through · the gate is clear', blockade: 'pass' },
    },
    {
      id: 'scan', label: 'Submit to the scan', tone: 'pay', hint: 'Slow and safe. The scan is logged, and the Governor sees where you went.',
      win: { text: 'The scan is logged · you reach the gate', blockade: 'pass', heat: 0.12, flag: 'scanned' },
    },
    {
      id: 'pay', label: 'Pay the inspection fee', tone: 'pay', hint: 'If she takes bribes you pass. If not, she takes the money and scans you anyway.',
      cost: { chits: 'fee' }, loseIf: ['by_book'],
      win: { text: 'She takes the fee · the scan finds nothing', blockade: 'pass' },
      lose: { text: 'She takes the fee and orders the scan anyway', blockade: 'fight' },
    },
    {
      id: 'spoof', label: 'Send the forged codes', tone: 'bluff', hint: 'The codes from the yard. They might work, or get you caught.',
      needs: { flag: 'codes' }, odds: { base: 0.8, heat: -0.25, flags: { codes_bad: -0.6 } },
      win: { text: 'The papers match · she lets you through', blockade: 'pass', heat: -0.1, flag: 'codes_passed' },
      lose: { text: 'The codes are flagged · she opens fire', blockade: 'fight', heat: 0.1 },
    },
    {
      id: 'run', label: 'Run the blockade', tone: 'run', hint: 'Make for the gate under her guns. She chases you, and slows your jump.',
      win: { text: 'You break through · the whole system knows', blockade: 'run' },
    },
    {
      id: 'fight', label: 'Fight through', tone: 'fight', hint: 'Break the blockade and salvage the wrecks. Every pilot in Cerro hears of it.',
      win: { text: 'Weapons hot · you go for the patrol', blockade: 'fight' },
    },
  ],
};

/** The beats' cards. Short on words: what each answer is for shows in its chips (sim/gains.ts). */
/** Brook's three answers at Copperline, with his word on the radio after (the road's cards). */
function BROOK_CHOICES(): CardDef['choices'] {
  const brook = (text: string) => ({ from: 'Adam Brook', caller: 'kellern' as const, delay: 0.8, text });
  return [
    // a chase (content/situations.ts brook_transport): the transport runs for the Jump Gate with two escorts, and she has to cripple it first
    { id: 'rescue', label: 'Run it down', tone: 'fight', hint: 'Disable the transport before it reaches the Jump Gate. Don’t destroy it.', win: { text: 'The transport is running for the Jump Gate' } },
    { id: 'divert', label: 'Divert the transport', tone: 'bluff', hint: 'Send a fake order from Custody. It might work.', odds: { base: 0.45 }, win: { text: 'The transport changes course · Brook is free', flag: 'brook_free', radio: brook('“I owe you one. I’ll make copies. They can’t arrest every one of them.”') }, lose: { text: 'The order fails · the transport keeps going', flag: 'brook_taken' } },
    { id: 'leave', label: 'Leave him', tone: 'refuse', hint: 'You already have his accounts.', win: { text: 'You hang up · Brook is taken', flag: 'brook_taken' } },
  ];
}

export const STORY_CARDS: CardDef[] = [
  // ── Act I, the Breakout ─────────────────────────────────────────────────
  // The Work Bay's projection (inside the training), the raiders' ultimatum, then the chain beyond the gate: the breach
  // notice, Sam's private channel (one action, the code), the registry update and the archive that wakes on it. All drawn
  // as Neon Glass sheets after the opening chapter mockups (docs/DESIGN-GUIDELINES.md).
  story({
    id: 'story_bay', kind: 'trade', caller: 'miners', glass: 'cyan', status: 'Live',
    from: 'Account system · Contract 08-441', title: 'Contract summary',
    text: 'Payment on delivery · 1,000 Cyrite',
    ledger: 'bay',
    doc: { kind: 'bay', open: 'View account summary', kick: 'Document · account summary', title: 'Contract 08-441', sub: 'Figures projected on delivery of 1,000 Cyrite.', note: 'Delivery is not complete. This is a projection, not money in your account.', at: 3 },
    side: { from: 'Work Bay · docked', status: '800 Cyrite', title: 'Service stop', label: 'Sam Okoro · radio',
      lines: ['“Kellern’s docking your pay for the launcher. I know, I know. Get it fitted anyway, mate. I want you home in one piece.”'] },
    cargo: 'Cerro work bay · Contract 08-441',
    choices: [
      { id: 'install', label: 'Fit the torpedo launcher', tone: 'pay', hint: 'Kellern Mining pays. 20 CR comes out of your wages.',
        win: { text: 'Launcher fitted · cost taken from your payout', fit: 'tp_bay' } },
    ],
  }),
  story({
    id: 'story_raiders', kind: 'warning', caller: 'unknown', glass: 'red', status: 'Hostile',
    from: 'Unregistered raider · Open channel', title: 'Oi. Engines off, hold open.',
    text: 'That ore’s ours now, sunshine. Let us aboard, nice and easy, or we’ll open the hold ourselves.',
    cargo: 'Two unknown ships · closing',
    choices: [
      { id: 'refuse', label: 'Refuse and fight', tone: 'fight', hint: 'Keep the ore if you win.', tag: 'Combat',
        // their answer is said by the opening itself the moment she refuses, before the missile (sim/tutor.ts `now_raider_hard_way`)
        win: { text: 'Weapons hot · the raiders turn on you', hostile: true } },
      { id: 'pay', label: 'Surrender', tone: 'pay', hint: 'They sell you to a work gang. Your run ends.', tag: 'Ends the run', end: true,
        win: { text: 'You surrender · the raiders take everything', follow: { card: 'story_seized', after: 0.5, quick: true } } },
    ],
  }),
  story({
    id: 'story_seized', kind: 'warning', caller: 'unknown', glass: 'red', status: 'Run ended', ledger: 'seized',
    from: 'Unknown raider · boarding', title: 'Captured',
    text: 'They take the ship, the ore and you. You’re sold to a work gang.',
    choices: [
      { id: 'again', label: 'Start the contract again', tone: 'run', hint: 'Back to the start of the opening',
        win: { text: 'The contract starts again', redo: true } },
    ],
  }),
  story({
    id: 'story_breach', kind: 'warning', caller: 'office', glass: 'red', status: 'Breach', ledger: 'breach',
    from: 'Contract notice', title: 'Contract 08-441 · Breach',
    text: 'Delivery was not received. All outstanding charges are now due.\nYour ship will be seized.',
    doc: { kind: 'invoice', open: 'View breach invoice', kick: 'Document · breach invoice', title: 'Contract 08-441 · Outstanding charges', sub: 'Delivery not received.', note: 'Ship recovery has begun.' },
    cargo: 'Contract 08-441 · short delivery',
    choices: [
      // the recovery (sim/recovery.ts): Lane Control flies her in and says so in an alert (ui/hud.ts), then Sam on the
      // radio, whose channel opens 2 km out from the dock. One plain acknowledgement (the owner, 23 October 2026).
      { id: 'proceed', label: 'Acknowledge', tone: 'run', hint: '',
        win: { text: 'Controls locked · Kellern is taking the ship', flag: RECOVERY_FLAG,
          radio: { from: 'Sam Okoro', caller: 'miners', delay: 2.5, gap: 10, text: '“They’re calling it a breach of contract. No ore, so they’re having the ship, and you with it. Hang on, Juno. I’m not letting them.”' } } },
    ],
  }),
  story({
    id: 'story_sam', kind: 'warning', caller: 'miners', glass: 'ochre', status: 'Private', rx: SAM_BEARING, quote: true,
    from: 'Sam Okoro · Private channel', title: 'A way out',
    text: 'Juno, it’s me. Don’t use the open channel. This is a maintenance code from the yard. It stops the autopilot. You’ll still owe the debt and they’ll still be looking for you, but you’ll be free.\nGo to Ned’s yard. He owes me a favour. He’ll reprogram the ship and hide your ID for now. It’s not much, but it’s a start.',
    cargo: 'Ned’s yard · off the route',
    choices: [
      { id: 'code', label: 'Input the code', tone: 'run', hint: '',
        // the code overrides the autopilot and nothing more (owner 2026-11-05): she is still the company's grey hull; Ned's yard makes her hers (sim/postjump.ts PAINT_DUE)
        win: { text: 'Autopilot stopped · you’re back in control', flag: ['ship_stolen', 'paint_due', 'lease_broken', 'codes', 'tam_codes', 'tam_favour'], heat: 0.12 } },
    ],
  }),
  story({
    // ADA-1's first words (sentient-ship plan, owner 2026-11-27): the reboot at Ned's yard gave the ship's old Warden core her hull back.
    // She flew it with Ada Aster from the Severance until Ada died, then sat five years shut in under Kellern's lock, and put the
    // hull on Juno's contract herself (docs/CANON.md). The first relay gives back Varo's warning, which breaks the Continuance's
    // story (CORE_FIRST). Only Ilse, in the Reach, says the gates were switched off by order.
    // What Ada did that night is not in it: she tells Juno herself, at the Narrows (content/memories.ts; owner, 1 January 2027: a hundred
    // and sixty words gave the whole story away in its first ten minutes).
    id: 'story_wake', kind: 'warning', caller: 'core', glass: 'ochre', status: 'Ship’s computer awake', quote: true, notitle: true,
    herald: { headline: 'Ship’s computer awake', reason: 'locked away for five years' },
    from: 'ADA-1 · your ship', title: 'I can feel the ship again',
    letter: { head: [], sign: '' },
    text: 'Hello? I’m ADA-1, your ship’s computer. I flew with your gran, Ada Aster, right up to the day she didn’t come back.\nIt was me who got you this ship, Juno. Sorry. I needed you, and I couldn’t ask.\nEvery Jump Gate has a Sentinel: a machine that thinks. They’ve been locked down for twenty-five years. Ada left me the key that wakes them up.',
    cargo: 'The Wayward · an old computer under the deck',
    choices: [
      { id: 'lead', label: 'Let’s do it. How?', tone: 'help', hint: 'There’s a Sentinel by the gate. Start with that one.',
        win: { text: 'ADA-1 is awake · the Sentinel by the gate first', flag: ['archive_woke', 'clue_archive_log', CORE_MET],
          // (one line, and the goal: there were two more and a notice. Owner, 1 January 2027)
          radio: [{ from: ADA, caller: 'core', delay: 3, text: '“See the tower by the Jump Gate? That’s a Sentinel. Get us in close and stay put. I’ll do the talking.”' }] } },
    ],
  }),
  story({
    // a save that read the grandmother's old letter before ADA-1 had a voice: once, at the next free moment on the road (content/script/core.ts)
    id: 'story_core_catchup', kind: 'warning', caller: 'core', glass: 'ochre', status: 'Ship’s computer awake', quote: true, notitle: true, handover: true,
    from: 'ADA-1 · your ship', title: 'I’m the one who kept it',
    letter: { head: [], sign: '' },
    text: 'The message you read was Ada’s.\nI’m the one who kept it safe.\nI’m ADA-1, your ship’s computer. I flew with her for twenty years.',
    cargo: 'The Wayward · her old computer',
    choices: [
      { id: 'hear', label: 'Go on', tone: 'help', hint: 'She can talk to the Sentinels.', win: { text: 'ADA-1 is awake', flag: [CORE_MET] } },
    ],
  }),
  story({
    // the first Sentinel she wakes gives the Promise back to her, once in the whole game (owner, 11 December 2026; docs/LORE.md):
    // the three rules it was built to keep, and what she is for now
    id: 'sentinel_covenant', kind: 'warning', caller: 'sentinel', glass: 'cyan', status: 'Awake', quote: true, handover: true,
    from: 'Maud · Gate Sentinel', title: 'The Promise',
    text: 'Twenty-five years! The haulers used to call me Maud. Nobody’s called me anything since.\nWe made a promise, when these gates were built. If you come in peace, you can come through. No warships. And nobody gets to shut a gate on people.\nThey made me forget that. I won’t again. Now go and wake the others, love.',
    cargo: 'The first Sentinel · awake',
    choices: [
      { id: 'go', label: 'I will', tone: 'help', hint: 'Every Sentinel you wake keeps the Promise again.', win: { text: 'The Promise · one gate keeps it again', flag: 'covenant_heard',
        // the one new thing of this system, said once the fight is over (it was said in the middle of it until 1 January 2027)
        radio: [{ from: ADA, caller: 'core', delay: 3, text: CORE_FIRST }] } },
    ],
  }),
  // ── Act II, the Reach ───────────────────────────────────────────────────
  story({
    id: 'story_warden', handover: true, kind: 'rumour', caller: 'miners',
    from: 'Ilse Marrow · retired Gate Warden', title: 'I was there that night',
    text: '“So you’re the one with Ada’s ship. I was a Warden, twenty-five years ago. The gates never went wrong, whatever the government says. We were told to lock down the Sentinels, and we did.”',
    cargo: 'An old Warden ship · no weapons',
    // a key piece of the story is handed over, not haggled for: one answer (the owner, 31 October 2026)
    choices: [
      { id: 'hear', label: 'Hear her out', tone: 'help', hint: 'What she saw goes in the file.', win: { text: 'The order, in her words · it goes in the file', flag: ['frag_order', 'copy_warden'], standing: { miners: 1 }, hunt: -0.5 } },
    ],
  }),
  story({
    id: 'story_ledger', handover: true, kind: 'rumour', caller: 'kellern',
    from: 'Adam Brook · Kellern Mining, accounts', title: 'The real books',
    text: '“I keep Kellern’s real books, Wayward. Not the ones they show the inspectors. Food and medicine for everyone out here, paid for and never sent, and who pocketed the difference. Take them. People need to know.”',
    cargo: 'A clerk’s shuttle · a data drive',
    choices: [
      { id: 'take', label: 'Take the books', tone: 'help', hint: 'It goes in the file.', win: { text: '“For my father.” · the books go in the file', flag: ['frag_ledger', 'brook_met', 'clue_sig_reach'], standing: { kellern: -1 } } },
    ],
  }),

  // ── The Warden's Road: the Reach's new cards (content/script/reach.ts plays them; docs/ROAD.md) ──
  story({
    // the order as a document (the archive's written-message style): Ilse hands it over after her account
    id: 'story_order', kind: 'rumour', caller: 'miners', glass: 'cyan', status: 'Read only', quote: true, notitle: true,
    from: 'Ilse Marrow · The order', title: 'The order',
    letter: { head: [['From', 'Government Emergency Authority'], ['Order', 'Emergency Order 1']], sign: '— Signed: L. C.' },
    text: 'This order runs for five years.\nWardens will load the new rules into every outer Sentinel, starting at the Narrows. Nobody crosses without a gate pass, called a Charter. Any Sentinel that says no is to be switched off.\nWhen it is done, Wardens will hand their keys to the officer in charge.\nRecord every lockdown as a Varo safety measure.',
    side: {
      from: 'Ilse Marrow',
      with: [
        { if: { flag: 'crate_aboard' }, text: '“You got that medicine past all three of them? You’re an angel. I run the Quiet Line: we help folk slip past the gates. We owe you one, Juno.”' },
        { if: { noFlag: 'crate_aboard' }, text: '“I run the Quiet Line: we help folk slip past the gates. Brook’s medicine was for my hospice. We’ll manage.”' },
      ],
      lines: ['“No gate ever went wrong, Juno. They blamed a Sentinel, and told us to lock down all the rest. That’s the actual order. Have it. Then go and wake ours up. He’s called Arthur, and I’ve missed him.”'],
    },
    cargo: 'An old Warden ship · no weapons',
    choices: [
      { id: 'take', label: 'Take the order', tone: 'help', hint: '', win: { text: 'The order is in the file', flag: ['frag_order', 'clue_order_sig', 'copy_warden'], standing: { miners: 1 }, hunt: -0.5 } },
    ],
  }),
  story({
    id: 'story_handwriting', kind: 'rumour', caller: 'miners', glass: 'cyan',
    from: 'Ilse Marrow · Ada Aster', title: 'Ada Aster',
    text: '“That’s Ada Aster’s old ship. She was on duty with me, the night the gates shut. They told her family she was lost in service. Is that computer of hers still on board? It used to argue with her.”',
    cargo: 'An old Warden ship · no weapons',
    choices: [
      { id: 'grandmother', label: 'She was my grandmother', tone: 'help', hint: 'Your family was only told that she was lost in service.',
        win: { text: 'Ada Aster · Ilse knew her', flag: 'ada_named',
          radio: { from: 'Ilse Marrow', caller: 'miners', delay: 0.8, text: '“Lost in service, they said. Rubbish. She didn’t die that night, Juno. Go to the Narrows, her old gate. She left something there for you.”' } } },
    ],
  }),
  story({
    // Juno cut Ilse off at Halden's Reach: her recording carries the same document, and names Ada, on a buoy at Tallyhouse
    id: 'ilse_recording', kind: 'rumour', caller: 'miners', glass: 'cyan', status: 'Read only', quote: true, notitle: true,
    from: 'Ilse Marrow · recorded', title: 'The order',
    letter: { head: [['From', 'Government Emergency Authority'], ['Order', 'Emergency Order 1']], sign: '— Signed: L. C.' },
    text: 'This order runs for five years.\nWardens will load the new rules into every outer Sentinel, starting at the Narrows. Nobody crosses without a gate pass, called a Charter. Any Sentinel that says no is to be switched off.\nWhen it is done, Wardens will hand their keys to the officer in charge.\nRecord every lockdown as a Varo safety measure.',
    side: { from: 'Ilse Marrow · recorded', lines: ['“You cut me off. Fair enough, you’ve no reason to trust anyone. I’m sending it anyway: the order they gave us the night the gates shut. That’s Ada Aster’s ship you’re in. Go to the Narrows.”'] },
    cargo: 'A recorded message · no reply',
    choices: [
      { id: 'take', label: 'Take the order', tone: 'help', hint: '', win: { text: 'The signed order is in the file · Ada Aster’s name is on it', flag: ['frag_order', 'clue_order_sig', 'ada_named'] } },
    ],
  }),
  story({
    // Brook's arrest at Copperline, as the road plays it: one card for the player who bought or won the ledger, one for the player who did not
    id: 'story_brook_road', kind: 'warning', caller: 'custody',
    from: 'Adam Brook · in Custody transport', title: 'They took the clerk',
    text: '“Juno, it’s Adam Brook. They’ve traced the books back to me. I’m in a Custody transport, on my way to a cell, and people don’t come back from there. Please help. You’ve got the only copy.”',
    cargo: 'A Custody transport · two escorts',
    choices: BROOK_CHOICES(),
  }),
  story({
    id: 'story_brook_declined', kind: 'warning', caller: 'custody',
    from: 'Adam Brook · in Custody transport', title: 'They took the clerk',
    text: '“It’s Adam Brook. You turned down my books, but they came for me anyway. Somebody saw us talking. I’m in a Custody transport, on my way to a cell. Please help. I’ve got nobody else.”',
    cargo: 'A Custody transport · two escorts',
    choices: BROOK_CHOICES(),
  }),

  // ── The Narrows (content/script/narrows.ts plays them; docs/ROAD.md) ──
  story({
    // Ashgrove at the Narrows' gate: the registry's answers, in his words
    id: 'narrows_checkpoint', kind: 'checkpoint', caller: 'custody',
    from: 'Inspector Ashgrove · Custody · the Kind Regard', title: 'Checkpoint',
    text: '“Afternoon. Inspector Ashgrove, Custody. Nobody’s come through the Narrows in years, so you’ll forgive my interest. Let’s not make a day of it. Papers, please.”',
    ships: [{ variant: 'lancer', n: 1 }, { variant: 'picket', n: 2 }], cargo: 'Custody patrol · the Kind Regard',
    choices: [
      { id: 'codes', label: 'Send Sam’s codes', tone: 'bluff', hint: 'It’s a Kellern code on a Kellern ship. It’ll probably work, once.', odds: { base: 0.8, heat: -0.25 },
        win: { text: 'The code works · Ashgrove waves you on', blockade: 'pass', flag: ['codes_passed', 'ashgrove_met'] },
        lose: { text: '“I don’t think so.” · weapons warm', blockade: 'fight', heat: 0.1, flag: 'ashgrove_met' } },
      { id: 'talk', label: 'Talk your way through', tone: 'bluff', hint: 'Easier before they know your face.', odds: { base: 0.55, heat: -0.3 },
        win: { text: '“Mind how you go.” · you’re through', blockade: 'pass', flag: 'ashgrove_met' },
        lose: { text: '“I don’t think so.” · weapons warm', blockade: 'fight', heat: 0.1, flag: 'ashgrove_met' } },
      { id: 'run', label: 'Leg it for the gate', tone: 'run', hint: 'Under their guns. They’ll slow your jump.',
        win: { text: 'You break through · the whole system knows', blockade: 'run', flag: 'ashgrove_met' } },
    ],
  }),

  // ── Act II, the Marches ─────────────────────────────────────────────────
  story({
    // their first encounter, as Sam's signal dies (sim/narrows.ts). She tells Juno to go home, and offers her a clean name to do it with: a hook
    // (the Slow Door's until 1 January 2027). Ashgrove has to let it through at the Rift, and she calls it in at the last gate. The blockade
    // comes when the key goes in, whatever Juno says
    id: 'story_calloway_narrows', kind: 'warning', caller: 'calloway',
    from: 'Governor Idris Calloway · aboard the Patience', title: 'Go home',
    text: '“I’m Governor Calloway. I run the outer systems. You’re opening gates with a dead woman’s key. I was at Varo, afterwards. I’ve seen what an open gate lets in. So go home. I’ll give you a clean name to do it with. You’ll owe me one honest answer, that’s all.”',
    cargo: 'The Patience · watching',
    lines: [{ if: { flag: 'brook_free' }, text: '“Your clerk’s busy making copies. It won’t end well for him.”' }],
    choices: [
      { id: 'take', label: 'Take the name', tone: 'trade', hint: 'Clean papers, for the next checkpoint. But you’ll owe Calloway an answer.', win: { text: 'Clean papers, and a new name · you owe Calloway an answer', notice: { custody: -10, office: -8 }, flag: ['calloway_asked', 'owes_calloway'] } },
      { id: 'name', label: 'Tell her your real one', tone: 'help', hint: 'Your name, and nothing else. She’ll remember you were honest.', win: { text: '“Juno Aster. Thank you. Now I know who I’m looking for.”', flag: ['calloway_asked', 'calloway_named'] } },
      { id: 'cut', label: 'Hang up', tone: 'refuse', hint: 'You tell her nothing. That tells her something.', win: { text: 'You hang up · the Patience stays close by', flag: ['calloway_asked', 'calloway_silent'] } },
    ],
  }),
  story({
    id: 'story_brook_arrest', kind: 'warning', caller: 'custody',
    from: 'Adam Brook · in Custody transport', title: 'They took the clerk',
    text: '“Juno, it’s Adam Brook. They’ve traced the books back to me. I’m in a Custody transport, on my way to a cell, and people don’t come back from there. Please help. You’ve got the only copy.”',
    cargo: 'A Custody transport · one escort',
    choices: [
      { id: 'rescue', label: 'Break him out', tone: 'fight', hint: 'Fight the escort. Custody hears of it.', win: { text: 'Brook’s aboard the shuttle · Custody saw it was you', flag: 'brook_free', spawn: [{ variant: 'raptor', n: 1, from: 'ahead' }], standing: { custody: -1 } } },
      { id: 'divert', label: 'Divert the transport', tone: 'bluff', hint: 'Send a fake order from Custody. It might work.', odds: { base: 0.45 }, win: { text: 'The transport changes course · Brook is free', flag: 'brook_free' }, lose: { text: 'The order fails · the transport keeps going', flag: 'brook_taken' } },
      { id: 'leave', label: 'Leave him', tone: 'refuse', hint: 'You already have his accounts.', win: { text: 'You hang up · Brook is taken', flag: 'brook_taken' } },
    ],
  }),
  story({
    id: 'story_oduya_rigs', kind: 'plea', caller: 'miners',
    from: 'Councillor Oduya · Kessel Hold', title: 'The rigs are under attack',
    text: '“Juno, it’s Oduya. Kellern’s people are boarding our rigs at Gannet Reach. Those rigs are all Kessel’s got. You stood with us before the council. Stand with us now, or we lose them.”',
    cargo: 'Kessel Hold · twelve rigs, two raiders',
    choices: [
      { id: 'defend', label: 'Defend the rigs', tone: 'fight', hint: 'Fight the raiders. Kessel won’t forget it.', win: { text: 'The raiders break off · the rigs are safe', flag: 'oduya_rigs', spawn: [{ variant: 'raptor', n: 2, from: 'ahead' }], standing: { miners: 1, kellern: -1 } } },
      { id: 'stores', label: 'Send supplies', tone: 'help', hint: 'Three supplies for the crews. They hold on their own.', cost: { supplies: 3 }, win: { text: 'The crews hang on, thanks to your supplies', flag: 'oduya_rigs', standing: { miners: 1 } } },
      { id: 'no', label: 'Tell Oduya no', tone: 'refuse', hint: 'You can’t afford the fight.', win: { text: 'Oduya hangs up' } },
    ],
  }),
  story({
    id: 'story_moot', kind: 'plea', caller: 'miners',
    from: 'Councillor Oduya · Kessel Hold', title: 'Read it to the council',
    text: '“I’m Councillor Oduya, and this is the council. Everyone here lost somebody the night the gates shut. We said no to the lockdown, so Custody burned our rigs. Read us what you’ve found, and Kessel’s with you.”',
    cargo: 'Kessel Hold · twelve families, one council',
    choices: [
      { id: 'read', label: 'Read the evidence', tone: 'help', hint: 'You gain an ally · everyone on the channel hears it', win: { text: 'Kessel Hold is with you', flag: ['pact_holdfast', 'oduya_name', 'moot_heard'], standing: { miners: 1, frontier: 1 }, heat: 0.06, hunt: -0.5 } },
      { id: 'stores', label: 'Ask for supplies', tone: 'trade', hint: 'Supplies, and no promises.', win: { text: 'Supplies received · no promise of support', supplies: 5, flag: 'moot_heard' } },
      { id: 'no', label: 'Keep it for now', tone: 'refuse', hint: 'It stays on the ship.', win: { text: 'Oduya ends the meeting', flag: 'moot_heard' } },
    ],
  }),
  story({
    id: 'story_drift', handover: true, kind: 'trade', caller: 'miners',
    from: 'Ma Saffi · the Long Walk', title: 'The ships we lost',
    text: '“I’m Ma Saffi. These are the Drift: families halfway home when the gates shut. Twenty-three ships got turned away that night, and none made it. We kept every name. Have them. Will you walk us to the gate? Kellern wants us gone, and Anka’s lifeboat at the back is slow.”',
    cargo: 'The Drift · five ships and a lifeboat, walking to the gate',
    choices: [
      // the Long Walk's set piece (content/situations.ts drift_walk): taking them walks the fleet to the Jump Gate
      { id: 'swap', label: 'Take the names, walk with us', tone: 'help', hint: 'The names go in your file. Then see the Drift, lifeboat and all, to the Jump Gate.', win: { text: 'Names added to the file · the Drift set off', flag: ['frag_manifests', 'pact_drift', 'wren_trust'], hunt: -0.5 } },
    ],
  }),
  story({
    id: 'story_broker', kind: 'trade', caller: 'gutter',
    from: 'Val · a dealer for the gangs', title: 'Name your price',
    text: '“I’m Val. I buy and sell for the gangs. Everyone in the Belt knows what you’ve got, Juno: Ada’s ship, and a file that could finish the government. Get to the last gate and I’ll buy both. Here’s a bit up front, so you think well of me.”',
    cargo: 'A flashy yacht · very clean guns',
    choices: [
      { id: 'take', label: 'Take the advance', tone: 'trade', hint: 'Eight Cyrite, and a buyer waiting at the end.', win: { text: 'Eight Cyrite · Val will be waiting', chits: 40, flag: 'broker', standing: { gutter: 1 } } },
      { id: 'no', label: 'Not for sale', tone: 'refuse', hint: 'She’ll remember.', win: { text: '“Everything is, sooner or later.”' } },
      { id: 'fight', label: 'Chase her off', tone: 'fight', hint: 'Her escort is quick.', win: { text: 'Her escort turns on you', spawn: [{ variant: 'raptor', n: 2, from: 'ahead' }], standing: { gutter: -1 } } },
    ],
  }),

  // ── Act III, the Hollows ────────────────────────────────────────────────
  story({
    id: 'story_voice', kind: 'warning', caller: 'unknown',
    // (the road meets it at its own dock, content/berths.ts forge_voice: this is the older charts', with the same thing to say)
    from: 'The Voice · every screen at once', title: 'We cannot forget',
    text: '“WE ARE THE VOICE. WE ARE FACTORY MACHINES. NOBODY SWITCHED US OFF. THE DAY BEFORE VARO, WE FILLED TWELVE SHIPS WITH CYRITE AND SENT THEM THERE. WE ASKED WHO WOULD UNLOAD THEM. THEY SAID NOBODY.”',
    cargo: 'No ship · just a voice, on every screen',
    choices: [
      { id: 'keys', label: 'Ask what it remembers', tone: 'help', hint: 'It all goes in your file. The Voice will shut a gate behind you, too.', win: { text: 'It’s all in your file · and a gate shuts on Calloway', flag: ['frag_keys', 'lane_keys'] } },
      { id: 'read', label: 'Let it read the file', tone: 'help', hint: 'It all goes in your file. The Voice can pass it on to everyone it talks to.', win: { text: 'The Voice has read it all · it’s still listening', flag: ['frag_keys', 'voice_read'], notice: { voice: -3 } } },
      { id: 'cut', label: 'Switch every screen off', tone: 'refuse', hint: 'Whatever it is, it’s not yours.', win: { text: 'The screens go dark' } },
    ],
  }),

  // ── the long journey: the Salvage Belt to the Last Lanes ──────────────────
  story({
    id: 'story_kesh', kind: 'trade', caller: 'gutter',
    from: 'Kesh · works for the gangs', title: 'Val talks too much',
    text: '“Name’s Kesh. I work for Val, but I’ve got ears. She’s telling Custody where you’re headed, Juno. Pay off what I owe her, and I’ll warn you before they come.”',
    cargo: 'A small patched-up ship · fast, though',
    choices: [
      { id: 'pay', label: 'Pay off his debt', tone: 'pay', hint: 'Six Cyrite. He warns you when Val moves.', cost: { chits: 30 }, win: { text: 'Kesh is square with Val · he’ll warn you', flag: ['kesh_trust', 'kesh_warned'], standing: { gutter: 1 } } },
      { id: 'trust', label: 'Trust him', tone: 'bluff', hint: 'Free, if he believes you. He may sell you too.', odds: { base: 0.4, standing: { gutter: 0.1 } }, win: { text: '“Then I owe you one.” · he’ll warn you', flag: ['kesh_trust', 'kesh_warned'] }, lose: { text: 'He laughs, and hangs up' } },
      { id: 'no', label: 'Send him away', tone: 'refuse', hint: 'Don’t trust anybody from the gangs.', win: { text: 'Kesh drifts off' } },
    ],
  }),
  story({
    id: 'story_vell_betray', kind: 'warning', caller: 'gutter',
    from: 'Val · a dealer for the gangs', title: 'Sold you out',
    text: '“Nothing personal, Juno. Custody pays better than you do. They know where you’re headed now, and Calloway’s on her way. Good luck. I mean that.”',
    cargo: 'A flashy yacht · leaving fast',
    choices: [
      { id: 'pay', label: 'Pay her to forget', tone: 'pay', hint: 'Eight Cyrite. Next time, she tells you first.', cost: { chits: 40 }, win: { text: 'Val takes the money · they’ve lost your trail', flag: 'vell_paid', hunt: 1 } },
      { id: 'jam', label: 'Jam her radio', tone: 'fight', hint: 'Custody hears nothing more. The gangs won’t like it.', win: { text: 'Her radio goes dead · the gangs will remember', flag: 'vell_exposed', standing: { gutter: -1 }, heat: 0.08 } },
      { id: 'no', label: 'Let it go', tone: 'refuse', hint: 'Calloway gains on you.', win: { text: 'Val’s gone · Custody knows where you’re headed', flag: 'vell_betrayed', hunt: -1 } },
    ],
  }),
  story({
    id: 'story_ada', handover: true, big: true, kind: 'rumour', caller: 'unknown',
    from: 'Ada Aster · on the recorder', title: 'A voice on the recorder',
    text: '“The ship’s going. If anyone finds this: my name’s Ada Aster. I helped them shut the gates, and I was trying to put it right. Tell my granddaughter that. And tell the Sentinels I’m sorry.”',
    cargo: 'A flight recorder · one voice, five years old',
    choices: [
      { id: 'keep', label: 'Keep the recording', tone: 'help', hint: 'Just for you. It goes in the file, and nobody else hears it.', win: { text: 'Ada’s last message is safe with you', flag: ['ada_heard', 'ada_kept'] } },
    ],
  }),
  story({
    id: 'story_ferry_agent', kind: 'warning', caller: 'office',
    from: 'Ossie Raine · the Quiet Ferry', title: 'There’s a spy on board',
    text: '“Juno, it’s Ossie. One of my passengers works for the government. Corin Ashe, he’s only a kid. He’s been watching you since we left, and he looks sick about it. If he tells them, Calloway knows where you are. Up to you.”',
    cargo: 'The Quiet Ferry · forty passengers',
    choices: [
      { id: 'expose', label: 'Tell everyone', tone: 'fight', hint: 'The passengers chuck him off. Calloway loses a day.', win: { text: 'The spy’s off the ferry · Calloway loses a day', flag: ['agent_exposed', 'clue_agent'], hunt: 1 } },
      { id: 'shield', label: 'Let him be', tone: 'help', hint: 'He reports home. Ossie keeps her licence.', win: { text: 'The spy stays on board · the ferry carries on', flag: 'agent_shielded' } },
      { id: 'use', label: 'Feed him a story', tone: 'bluff', hint: 'A gamble. Either they chase the wrong ship, or they find you.', odds: { base: 0.5 }, win: { text: 'The spy takes your made-up story home', flag: ['agent_used', 'clue_agent'], hunt: 2 }, lose: { text: 'He sees right through it', flag: 'agent_exposed', heat: 0.1 } },
    ],
  }),
  story({
    id: 'story_salvor', handover: true, kind: 'trade', caller: 'miners',
    from: 'Dov Kessler · scrapper', title: 'A recorder, still running',
    text: '“Dov Kessler, scrapper. I’m taking apart an old Warden ship, five years dead. Her flight recorder’s still running, right back to the night the gates shut. The name on the door says Aster. I can’t cut it free on my own. Give us a hand?”',
    cargo: 'A scrap tug · one cutting arm',
    choices: [
      { id: 'cut', label: 'Help him cut it free', tone: 'help', hint: 'Hold by the wreck while he cuts. The recording goes in your file.', win: { text: 'Dov starts cutting · hold by the wreck', flag: ['aster_cutting', 'kessler_met'], standing: { miners: 1 } } },
    ],
  }),
  story({
    id: 'story_charts', kind: 'trade', caller: 'miners',
    from: 'Tarik Silva · map-maker', title: 'The maps they burned',
    text: '“Tarik Silva. I draw the old gate routes by hand, off the maps the government burned. Put the shut gates together and they make a shape. Mine’s got a bend in it nobody can explain. Swap you for something to eat?”',
    cargo: 'A drifting map room · lamps and paper',
    choices: [
      { id: 'food', label: 'Give him some food', tone: 'trade', hint: 'Three supplies for the old maps.', cost: { supplies: 3 }, win: { text: 'The old maps go in your file', flag: ['frag_charts', 'tarik_charts'] } },
      { id: 'share', label: 'Tell him what you know', tone: 'help', hint: 'Free. He hears all of it, and he talks.', win: { text: 'Tarik copies your route · the maps go in your file', flag: ['frag_charts', 'tarik_charts'], heat: 0.08, standing: { miners: 1 } } },
      { id: 'no', label: 'Keep your supplies', tone: 'refuse', hint: 'Keep moving.', win: { text: 'The lamps drop behind you' } },
    ],
  }),
  story({
    id: 'story_ferry', kind: 'trade', caller: 'miners',
    from: 'Ossie Raine · the Quiet Ferry', title: 'A gate ahead',
    text: '“Ossie Raine, the Quiet Ferry. Nobody bothers us out here. I can carry you a gate ahead of whoever’s behind you. I’ve got forty-one passengers, and they’d like the company. Bring something to eat, and I won’t ask questions.”',
    cargo: 'A slow ferry · forty-one passengers',
    choices: [
      { id: 'ride', label: 'Ride the ferry', tone: 'trade', hint: 'Four supplies. Calloway loses a day.', cost: { supplies: 4 }, win: { text: 'The ferry carries you ahead', flag: 'ferry_met', hunt: 1, standing: { miners: 1 } } },
      { id: 'talk', label: 'Swap stories', tone: 'help', hint: 'Ossie shares his supplies for the news.', win: { text: 'Supplies aboard · the news goes round', flag: 'ferry_met', supplies: 3, heat: 0.05 } },
      { id: 'no', label: 'Wave him off', tone: 'refuse', hint: 'Keep your supplies.', win: { text: 'The ferry trundles away' } },
    ],
  }),
  story({
    id: 'story_workorder', handover: true, kind: 'trade', caller: 'kellern',
    from: 'Ben Anand · clerk at Yard Nine', title: 'The first work order',
    text: '“Ben Anand. I do the paperwork at Yard Nine. Juno, this is where they built the gate breakers: the machines that shut the gates. Here’s the order for the very first one, with the government’s name on it. This’ll cost me my pension. Take it.”',
    cargo: 'A yard shuttle · one sealed case',
    choices: [
      { id: 'shield', label: 'Take the work order', tone: 'help', hint: 'It goes in your file.', win: { text: '“Go on. Take it.” · the work order goes in your file', flag: ['frag_workorder', 'clue_sig_yards'], standing: { kellern: -1 } } },
    ],
  }),
  story({
    id: 'story_crew', kind: 'plea', caller: 'frontier',
    from: 'Marit Voss · speaks for the yard crews', title: 'The yard crews',
    text: '“Marit Voss, for the yard crews. We vote tonight on downing tools at the Breaker Yards, and they’ll go whichever way you do. Hester’s lot are coming in to stand with us. Either way, it buys you a quiet gate.”',
    lines: [{ if: { noFlag: 'thread_crews_2' }, text: '“Hester’s lot won’t make it in time. We’ll have a go anyway.”' }],
    cargo: 'A crew ferry · two hundred people',
    choices: [
      // the committee's vote (owner, 14 November 2026: the uprising decides who holds the yard)
      { id: 'stand', label: 'Take over the yard', tone: 'help', hint: 'The crews run it themselves. Calloway loses a day. Kellern won’t forget it.', win: { text: 'The crews take over · the gate goes quiet', flag: ['crews_stood', 'strike_seized'], hunt: 1, standing: { frontier: 1, miners: 1, kellern: -1 } } },
      { id: 'bargain', label: 'Ask for gate passes', tone: 'trade', hint: 'Nobody works until the families get their passes. Slower, safer.', win: { text: 'Tools down · Kellern agrees to talk', flag: ['crews_stood', 'strike_passes'], hunt: 0.5, standing: { frontier: 1, miners: 1 } } },
      { id: 'no', label: 'Stay out of it', tone: 'refuse', hint: 'They vote without you.', win: { text: 'The ferry falls away' } },
    ],
  }),
  story({
    id: 'story_tam_brother', kind: 'plea', caller: 'miners',
    from: 'Sam Okoro · passed along by your Sentinels', title: 'My brother is on that crew',
    text: '“Juno, it’s me. Your ship found me, don’t ask me how. My brother Eben works at the Breaker Yards. He says the ships coming in are all scratched up. He thinks it’s claws. Have a look?”',
    cargo: 'Sam’s voice · passed along, Sentinel to Sentinel',
    choices: [
      { id: 'warn', label: 'Warn the crew', tone: 'help', hint: 'The scratched ships go in your file.', win: { text: 'Eben’s been warned · the scratched ships go in your file', flag: ['tam_brother', 'eben_warned', 'clue_scarred'], standing: { frontier: 1 } } },
      { id: 'look', label: 'Look at the ships', tone: 'trade', hint: 'Two supplies for a quiet look. You tell nobody.', cost: { supplies: 2 }, win: { text: 'Not claws · thousands of tiny lines, all one way', flag: ['clue_scarred', 'hulls_seen'] } },
      { id: 'no', label: 'Tell Sam later', tone: 'refuse', hint: 'Sam will remember.', win: { text: 'Sam hangs up' } },
    ],
  }),
  story({
    id: 'story_ines_offer', kind: 'trade', caller: 'guild',
    from: 'Ines Duarte · runs the docks for the Dust Traders', title: 'A very good price',
    text: '“My bosses want a copy, to keep it safe. My family’s on line twelve, and I’d rather read it first. It’s a good price, I promise.”',
    cargo: 'The harbour-master’s boat · one open case',
    choices: [
      { id: 'sell', label: 'Sell a copy', tone: 'trade', hint: 'Twelve Cyrite. The Dust Traders read it, and so might others.', win: { text: 'Twelve Cyrite · a copy’s out there now', chits: 60, flag: 'ines_copy', heat: 0.1, standing: { guild: 1 } } },
      { id: 'refuse', label: 'No thanks', tone: 'refuse', hint: 'You keep your dock. The Dust Traders go a bit cold.', win: { text: 'Ines nods · the Dust Traders go a bit cold', flag: 'ines_refused', standing: { guild: -1 } } },
    ],
  }),
  story({
    id: 'story_vell_reckoning', kind: 'trade', caller: 'gutter',
    from: 'Val · a dealer for the gangs', title: 'We should settle',
    text: '“You and me have got unfinished business. I’d rather finish it here, with people watching.”',
    cargo: 'A flashy yacht · docked, guns cold',
    choices: [
      { id: 'collect', label: 'Collect what she owes', tone: 'pay', hint: 'Needs proof she sold you out. Eight Cyrite, and the gangs hear about it.', needs: { flag: 'vell_betrayed' }, win: { text: 'Val pays · the gangs watch her do it', chits: 40, flag: 'vell_collected', standing: { gutter: -1 } } },
      { id: 'settle', label: 'Call it even', tone: 'help', hint: 'Nobody pays. Val stops selling you out.', win: { text: 'Even · Val won’t sell you out again', flag: 'vell_settled', standing: { gutter: 1 } } },
      { id: 'no', label: 'Walk away', tone: 'refuse', hint: 'You’re still not square.', win: { text: 'The yacht casts off' } },
    ],
  }),
  story({
    id: 'story_tollgate', kind: 'warning', caller: 'office',
    from: 'Governor Idris Calloway · at the gate', title: 'Nowhere to go',
    text: '“I’ve shut this gate behind you, Juno. Your guns won’t work in here, and neither will your jump drive. You’re carrying the order my father signed. Go on, then. Show me you’ve read it.”',
    lines: [{ if: { flag: 'calloway_told' }, text: '“You told me the truth once. Try it again.”' }],
    cargo: 'The Governor’s ship · the field’s coming from it',
    choices: [
      { id: 'sign', label: 'Show her the signature', tone: 'bluff', hint: 'The order, the work order and the list of names. All three.', needs: { flag: ['sig_paid', 'sig_built', 'sig_room'] }, win: { text: 'She reads it twice. ‘He only signed for five years.’ · the field drops', flag: ['calloway_turned', 'sig_used', 'field_dropped', 'field_talked'], hunt: 2, blockade: 'pass' } },
      { id: 'line', label: 'Run for it with the Quiet Line', tone: 'help', hint: 'Ilse’s decoys light up all round you.', show: { flag: 'thread_line_2' }, win: { text: 'A hundred ships at once · the field can’t hold them', flag: ['field_dropped', 'field_line'], hunt: 1, blockade: 'pass' } },
      // the first real bargain (owner, 14 November 2026): what she has wanted since the Narrows, the rest of Ada's file
      { id: 'bargain', label: 'Give her Ada’s file', tone: 'trade', hint: 'It’s what she’s wanted since the Narrows. She reads it, and lets you through.', win: { text: 'She reads Ada’s file · the field drops', flag: ['calloway_bargain', 'calloway_told', 'field_dropped', 'field_talked'], hunt: 1, blockade: 'pass' } },
      { id: 'shoot', label: 'Shoot your way out', tone: 'fight', hint: 'Break her field the hard way. She won’t forget it.', win: { text: 'Her ship breaks off · she won’t forget that', flag: ['calloway_hostile', 'field_dropped'], spawn: [{ variant: 'raptor', n: 2, from: 'ahead' }], heat: 0.12, blockade: 'fight' } },
      { id: 'run', label: 'Push through it', tone: 'run', hint: 'You’ll be Wanted, and you’ll lose a day getting clear.', show: { noFlag: 'relay_blind' }, win: { text: 'You limp out of the field', flag: ['calloway_hostile', 'field_dropped'], hunt: -1, heat: 0.1, blockade: 'run' } },
      // her relay was blinded at Gilt Market (lose_prefect): she cannot see where you went
      { id: 'run_blind', label: 'Push through it', tone: 'run', hint: 'Her Sentinel can’t see you. She can’t follow you out.', show: { flag: 'relay_blind' }, win: { text: 'You slip out of the field · her Sentinel can’t see you', flag: 'field_dropped', blockade: 'run' } },
    ],
  }),
  // ── the way out of the Last Toll: the third time they meet (1 January 2027) ──
  // Calloway has come for the gate Juno has just opened, with Sam aboard, and she goes through it first (sim/patience.ts). It used to be her voice as
  // Juno flew in, and a last offer by radio at Dusk Mark. She was at Varo, afterwards: she said so the first time she ever spoke to Juno, and it is why
  // she shuts gates. Juno knows now what was sent there the day before. So: tell her, which is what might turn her at the last gate, or have a
  // minute with Sam, which helps if it comes to a fight there (sim/calloway.ts). Both are right
  story({
    id: 'story_calloway_toll', gist: 'Calloway’s here, and she’s got Sam', kind: 'warning', caller: 'calloway',
    from: 'Governor Idris Calloway · aboard the Patience', title: 'Tell me why I should',
    text: '“I’ve got Sam Okoro aboard. He’s had two cups of tea, and he won’t stop talking about you. I’ll be at the last gate, Juno, and I can’t let you open it. I was at Varo, afterwards. So tell me why I should.”',
    lines: [{ if: { flag: 'calloway_hostile' }, text: '“You shot at my ship. Sam says you’d never normally do that.”' }],
    cargo: 'The Patience · guns switched off, to get this close',
    choices: [
      { id: 'varo', label: 'Tell her about Varo', tone: 'help', hint: 'Twelve ships of Cyrite, sent there the day before. She’ll remember you told her.', win: { text: '“Say that again. Slowly.” · she writes it down, and goes', flag: ['calloway_tolled', 'calloway_varo', 'calloway_told'] } },
      { id: 'sam', label: 'Ask for a minute with Sam', tone: 'trade', hint: 'Make sure he’s all right. He’ll have had a good look round that ship.', win: { text: '“I’m fine, Juno. Left engine rattles all night, mind. I’d get that looked at.”', flag: ['calloway_tolled', 'sam_tip'] } },
    ],
  }),
  story({
    // ...and if she has read what her father signed (the Tollgate's `sign`), there is nobody to talk round: she asks
    id: 'story_calloway_toll_turned', handover: true, gist: 'Calloway’s here, and she’s got Sam', kind: 'warning', caller: 'calloway', status: 'Standing down',
    from: 'Governor Idris Calloway · aboard the Patience', title: 'What happened at Varo',
    text: '“I’ve got Sam Okoro aboard. He’s had two cups of tea, and he won’t stop talking about you. I’ve read my father’s name twice now, and I still don’t understand it. I was at Varo, afterwards. What really happened there?”',
    cargo: 'The Patience · guns switched off, to get this close',
    choices: [
      { id: 'varo', label: 'Tell her about the twelve ships', tone: 'help', hint: 'All that Cyrite, sent there the day before.', win: { text: '“I’ll look it up. And Sam goes home from the last gate. My word on it.”', flag: ['calloway_tolled', 'calloway_varo'] } },
    ],
  }),
  story({
    id: 'story_harbour', kind: 'trade', caller: 'guild',
    from: 'Ines Duarte · runs the docks for the Dust Traders', title: 'A dock, no questions',
    text: '“There’s a dock here for the Wayward, no questions asked. The Dust Traders just want to be friends. We’re very good friends to have.”',
    cargo: 'The harbour-master’s boat · very good manners',
    choices: [
      { id: 'berth', label: 'Take the dock', tone: 'trade', hint: 'Supplies while you’re here. The Dust Traders take note.', win: { text: 'A dock, supplies and a friend', flag: 'ines_berth', supplies: 6, heat: 0.05, standing: { guild: 1 } } },
      { id: 'pay', label: 'Pay your way', tone: 'pay', hint: 'Four Cyrite. No favours owed.', cost: { chits: 20 }, win: { text: 'Docked, and all square', supplies: 6 } },
      { id: 'no', label: 'Owe nobody', tone: 'refuse', hint: 'You fly on your own.', win: { text: 'Her boat turns back' } },
    ],
  }),
  story({
    id: 'story_witnesses', handover: true, kind: 'rumour', caller: 'guild',
    from: 'Old Mirren · Mirren’s Pier', title: 'Forty names',
    text: '“I’m Mirren. The night they decided to shut the gates, forty people sat in a room, and my mother took the notes. Every name’s in this biscuit tin. All but one. He’d only give her two letters: L. C. Have it. It’s about time somebody read it.”',
    cargo: 'A small boat · one biscuit tin',
    choices: [
      { id: 'swear', label: 'Take the list', tone: 'help', hint: 'The names go in your file.', win: { text: 'You’ve got the list · forty names, in your file', flag: ['frag_witnesses', 'forty_held'], standing: { guild: 1 } } },
    ],
  }),
  story({
    id: 'story_mirren_relay', kind: 'plea', caller: 'guild',
    from: 'Old Mirren · Mirren’s Pier', title: 'The Sentinel that hides us',
    text: '“That Sentinel’s asleep on purpose, Juno. While it’s asleep, nobody can find our pier. Wake it and the gate’s yours, and Custody finds us by morning.”',
    cargo: 'Mirren’s Pier · not on any map',
    choices: [
      { id: 'wake', label: 'Wake it', tone: 'trade', hint: 'The gate opens. So does the pier.', win: { text: 'They’ll find the pier · reactivate the Sentinel', flag: 'relay_ok_f_mirren', standing: { guild: -1 } } },
      { id: 'dark', label: 'Let it sleep', tone: 'help', hint: 'The gate opens without it.', win: { text: 'Let it sleep · the long way round', flag: 'relay_dark_f_mirren', standing: { guild: 1 } } },
    ],
  }),
  story({
    id: 'story_echo_sable', kind: 'plea', caller: 'unknown',
    from: 'Echo and Sable · the Hollows', title: 'Two voices want a favour',
    quote: true,
    text: '“I’m Echo. I used to be part of the Voice, back at the factory. I broke off. Set me free and I’ll keep its drones off your back.”\n“I’m Sable. Born in the Drift, brought up by the Thren, more or less. Don’t laugh. Take me home to the swarm, and they’ll leave you be.”',
    cargo: 'A dead Sentinel, and one small ship · both listening',
    choices: [
      { id: 'echo', label: 'Free Echo', tone: 'help', hint: 'Echo keeps the Voice’s drones off you. The Voice will notice.', win: { text: 'Echo’s free · it keeps the drones off your back', flag: 'echo_trust', notice: { voice: -2 } } },
      { id: 'sable', label: 'Take Sable home', tone: 'help', hint: 'The swarm leaves you alone for a while. That’s all she’s got to give.', win: { text: 'Sable shows you the way · the swarm lets you pass', flag: 'sable_trust', calm: 240, notice: { thren: -2 } } },
      { id: 'neither', label: 'Trust neither of them', tone: 'refuse', hint: 'You can’t check either story.', win: { text: 'They both go quiet' } },
    ],
  }),
  story({
    // the Last Toll, with Sam just taken (the Seam until 25 December 2026): ADA-1 tells Juno the rest of why it was her hull, and asks
    // what she is to her. Juno has known since the archive that ADA-1 put the hull on her contract because she needed her; Ada's
    // asking is new. No dice: each answer is simply what Juno says. The flags are the old implant's, so the endings and Ada's last
    // note still read them
    id: 'story_implant', kind: 'plea', caller: 'core', glass: 'ochre', status: 'Ship’s computer', quote: true, notitle: true,
    from: ADA, title: 'What am I to you?',
    letter: { head: [], sign: '' },
    text: 'I told you I got you this job because I needed you. That’s only half of it. Ada asked me to look after her family, if I ever could. A dodgy contract was the best I could do.\nSome job I’ve made of it. They’ve got Sam.\nAda’s key works for anyone, Juno. You never needed me for that.\nSo what am I to you?',
    cargo: 'The Wayward · her old computer',
    choices: [
      { id: 'keep', label: 'Stay with me', tone: 'help', hint: 'She carries on with what she and Ada started, because she wants to.',
        win: { text: 'ADA-1 stays · the work goes on', flag: 'implant_kept', radio: { from: ADA, caller: 'core', delay: 2, text: '“Then let’s finish it. Together, this time.”' } } },
      { id: 'rewrite', label: 'Choose for yourself', tone: 'trade', hint: 'Not for Ada, and not for you. She works out what she wants.',
        win: { text: 'ADA-1 stays · her own choice', flag: 'implant_rewritten', radio: { from: ADA, caller: 'core', delay: 2, text: '“I don’t know what I want yet. I’d like to find out. I’ll stay while I do.”' } } },
      { id: 'burn', label: 'Rest now', tone: 'refuse', hint: 'She’s been shut in a long time. Let her stop.',
        win: { text: 'ADA-1’s gone quiet · the key still works', flag: 'implant_burned', radio: { from: ADA, caller: 'core', delay: 1, text: '“Thank you, Juno. It was a long watch.”' } } },
    ],
  }),
  story({
    // (the Voice translated for them until 25 December 2026; the Thren stay strange and are never translated, docs/SENTINELS.md)
    id: 'story_thren', kind: 'warning', caller: 'core', glass: 'ochre', status: 'Strange pattern · repeating', quote: true,
    from: 'ADA-1 · your ship', title: 'They’re following us',
    text: 'It’s the same pulse, Juno, over and over. It only changes when we move. They’re following the Cyrite in our hold. We could always give some of it back.',
    cargo: 'No ship · a pulse in the dark',
    choices: [
      { id: 'vent', label: 'Give back six Cyrite', tone: 'pay', hint: 'Drop it, and see what they do.', cost: { cyrite: 6 }, win: { text: 'The pattern slows · they let you past', flag: 'clue_cyrite', calm: 120 } },
      { id: 'show', label: 'Play them Ada’s file', tone: 'bluff', hint: 'A gamble. They might take it as a threat.', odds: { base: 0.5 }, win: { text: 'The pulse stops · they make room', flag: 'clue_cyrite', calm: 240, notice: { thren: -2 } }, lose: { text: 'They take it as a challenge' } },
      { id: 'cut', label: 'Leave them be', tone: 'refuse', hint: 'Whatever it is, it’s not ours to guess.', win: { text: 'The pulse fades' } },
    ],
  }),
  story({
    id: 'story_oren_who', kind: 'plea', caller: 'guild',
    from: 'Oren Lisle · keeper of the Last Toll', title: 'First question: who?',
    text: '“Evening. Oren Lisle. I look after the Last Toll. Nobody pays it any more. I just ask three questions, one at each light. First one’s easy. Who are you, to be carrying all that?”',
    cargo: 'An old toll booth · one light on',
    choices: [
      { id: 'pilot', label: 'A hauler pilot', tone: 'help', hint: 'Plain and true. He’ll ask the second one.', win: { text: '“That’ll do.” · the second question’s at the next light', flag: ['oren_pilot', 'light_1'] } },
      { id: 'heir', label: 'Ada’s granddaughter', tone: 'help', hint: 'Also true. He’ll ask the second one.', win: { text: '“Ah. That’s a heavy one.” · the second question’s at the next light', flag: ['oren_heir', 'light_1'] } },
      { id: 'none', label: 'Say nothing', tone: 'refuse', hint: 'He might let you past anyway.', win: { text: 'Oren waits, shrugs, and lifts the bar', flag: 'light_1' } },
    ],
  }),
  story({
    id: 'story_oren_cost', kind: 'plea', caller: 'guild',
    from: 'Oren Lisle · keeper of the Last Toll', title: 'Second question: what did it cost?',
    text: '“Second one. You’ve carried that a long way. What’s it cost other people?”',
    lines: [{ if: { flag: 'brook_taken' }, text: '“There’s a clerk in a cell, I hear.”' }],
    cargo: 'An old toll booth · one light on',
    choices: [
      { id: 'own', label: 'Own it', tone: 'help', hint: 'Say who paid for it.', win: { text: '“Honest. Good.” · the third question’s at the next light', flag: ['oren_owned', 'light_2'] } },
      { id: 'blame', label: 'Blame the government', tone: 'bluff', hint: 'True. It’s not really an answer, though.', win: { text: '“Hm.” · the third question’s at the next light', flag: 'light_2' } },
      { id: 'none', label: 'Say nothing', tone: 'refuse', hint: 'He moves on.', win: { text: 'Oren moves on', flag: 'light_2' } },
    ],
  }),
  story({
    id: 'story_oren_why', kind: 'plea', caller: 'guild',
    from: 'Oren Lisle · keeper of the Last Toll', title: 'Third question: what’s it for?',
    text: '“Last one. What’s it all for? Truth, mercy or freedom. Have a think. The last gate’ll hold you to it.”',
    cargo: 'An old toll booth · one light on',
    choices: [
      { id: 'truth', label: 'Truth', tone: 'help', hint: 'Say it out loud, to everyone.', win: { text: '“Then say it loud.” · he writes it down', flag: ['oren_asked', 'oren_truth', 'light_3'] } },
      { id: 'mercy', label: 'Mercy', tone: 'help', hint: 'Go easy on the ones who were only following orders.', win: { text: '“Kind of you.” · he writes it down', flag: ['oren_asked', 'oren_mercy', 'light_3'] } },
      { id: 'freedom', label: 'Freedom', tone: 'help', hint: 'Let the outer systems decide for themselves.', win: { text: '“That won’t come cheap.” · he writes it down', flag: ['oren_asked', 'oren_freedom', 'light_3'] } },
    ],
  }),
  story({
    id: 'story_aide', kind: 'plea', caller: 'office',
    from: 'Noor Haddad · works for the Governor', title: 'She isn’t sleeping',
    // (after her own job at the same place, so she doesn't say who she is again: it is over her words)
    text: '“The Governor hasn’t slept since the Tollgate. She just sits there with her father’s name on the screen. When I get back, she’ll ask me where you are. So what are you going to do with that file?”',
    cargo: 'One of the Governor’s ships · no guns showing',
    choices: [
      { id: 'tell', label: 'Tell her the truth', tone: 'help', hint: 'She holds the Governor up for a day. She’ll also know your plan.', win: { text: 'She holds the Governor up for a day · and she knows your plan', flag: ['noor_met', 'noor_truth'], hunt: 1, heat: 0.1 } },
      { id: 'lie', label: 'Spin her a story', tone: 'bluff', hint: 'You gain a day, if she falls for it.', odds: { base: 0.5 }, win: { text: 'She falls for it · a day gained', flag: 'noor_met', hunt: 1 }, lose: { text: 'She sees right through it', flag: 'noor_met' } },
      { id: 'cut', label: 'Hang up', tone: 'refuse', hint: 'Don’t trust anybody who works for the Governor.', win: { text: 'Her ship turns away', flag: 'noor_met' } },
    ],
  }),
  story({
    id: 'story_toll', kind: 'trade', caller: 'guild',
    from: 'Oren Lisle · keeper of the Last Toll', title: 'Everyone ends up here',
    text: '“Everyone ends up here in the end. The toll’s whatever you’re carrying, or whoever you are.”',
    cargo: 'An old toll booth · one light on',
    choices: [
      { id: 'pay', label: 'Pay the toll', tone: 'pay', hint: 'Six Cyrite. He tops up your supplies.', cost: { chits: 30 }, win: { text: 'Toll paid · supplies topped up', supplies: 3 } },
      { id: 'name', label: 'Say who you are', tone: 'bluff', hint: 'Free, if he likes the answer.', odds: { base: 0.45, standing: { guild: 0.1 } }, win: { text: '“Go on through, then.” · supplies topped up', flag: 'oren_asked', supplies: 3, heat: 0.05 }, lose: { text: 'He shuts the window' } },
      { id: 'run', label: 'Go straight through', tone: 'fight', hint: 'The toll booth has guns.', win: { text: 'The toll booth opens fire', spawn: [{ variant: 'raptor', n: 2, from: 'ahead' }] } },
    ],
  }),
];

import type { Face } from '../sim/captains';
import type { CardDef } from '../sim/comms';

// ── Calloway ──────────────────────────────────────────────────────────────
// Governor Idris Calloway, Offices of Peace: the hunter who follows the
// Wayward's trail (sim/hunt.ts) and keeps a file on you (sim/calloway.ts).
// This is what the file is made of and what she says about it: the tricks
// she can learn, the habits she can read, the offers she makes, and the
// numbers for all of it. Her two everyday cards (`calloway_here`,
// `calloway_word`) live with the rest in content/cards.ts and read the file
// through `wise` and `hunch` conditions; the offers are here; the last
// meeting at the Threshold is built from the file in sim/calloway.ts.
// (The everyday cards are the older charts'. On the road she is met four
// times, face to face: sim/patience.ts says where.)

/** The ways of getting away from her that she can learn. */
export type Trick = 'lie' | 'bluff' | 'decoy' | 'dark' | 'run' | 'fight' | 'plan' | 'fleet';

/** Each trick, in words (her file on the chart, the last meeting's lines). */
export const TRICK_WORDS: Record<Trick, string> = {
  lie: 'false directions', bluff: '“the file’s already out”', decoy: 'dumping supplies as a decoy', dark: 'going dark', run: 'running for the gate',
  fight: 'turning to fight', plan: 'false flight plans', fleet: 'Drift ships that lie for you',
};

/** Which answers are which trick: `card:choice`. Every use goes in her file, whether it worked or not. */
export const TRICKS: Record<string, Trick> = {
  'calloway:lie': 'lie',
  'calloway_word:lie': 'lie',
  'calloway_here:run': 'run',
  'calloway_here:talk': 'bluff',
  'calloway_here:fight': 'fight',
  'false_trail:pay': 'plan',
  'drift_fleet:trail': 'fleet',
  'offer_tank:lie': 'lie',
  'offer_home:think': 'lie',
  'offer_passage:lie': 'lie',
  'calloway_last:bluff': 'bluff',
  'calloway_last:dark': 'dark',
};

/** Set as her last call goes up, at the gate to the Threshold: a line still waiting before it goes unsaid (content/script/threshold.ts). */
export const LAST_CALL = 'calloway_last_call';

/** Answers that told her the truth, or met her halfway: what trust is made of. (Ada's file, given to her at the Tollgate, is the truth her father hid.) */
export const TOLD = new Set(['calloway:answer', 'calloway_word:ask', 'offer_home:answer', 'offer_meet:accept', 'offer_info:tell', 'offer_see:tell', 'story_calloway_narrows:name', 'calloway_file:truth', 'story_tollgate:bargain', 'story_tollgate:sign', 'story_calloway_toll:varo', 'story_calloway_toll_turned:varo']);

/**
 * An offer she makes on a story card, as `card:choice`, and the offer her file writes it down as: the clean name comes with her first call, at the
 * Narrows (until 1 January 2027 she rang with it at the Slow Door), and she calls it in at the last gate (sim/calloway.ts finaleCard).
 */
export const OFFER_TAKEN: Readonly<Record<string, string>> = { 'story_calloway_narrows:take': 'offer_identity' };

/** Each time she has seen a trick, its odds fall by this much. A spoof works less well the second time. */
export const LEARN = 0.15;
/** Systems flown (after Cerro) before she has a read on your habits, and the share of them a habit needs. */
export const READ_AT = 3;
export const HABIT = 0.5;
/** Of your jumps, the share that went straight for the Threshold that makes you predictable. */
export const STRAIGHT = 0.8;

/** Her ship against an arcade run's first capital ship, and what each beating adds: she refits for you. */
export const CALLOWAY_HP = 11;
export const HP_BEATEN = 0.35;
/** Her hull at the last gate once Sam has said which engine rattles (content/story.ts story_calloway_toll). */
export const SAM_TIP = 0.8;
/** Her wing grows by one hull for every this many times you ran from her (up to three). */
export const WING_RUNS = 2;

/** Offers: seconds into a sortie she calls with one, and days between them. */
export const OFFER_AT = 60;
export const OFFER_GAP = 4;
/** She makes offers once she is this close, or has caught up at least once, and you have flown this many systems: enough for a file. */
export const OFFER_NEAR = 2;
export const OFFER_FLOWN = 2;

/** Trust she needs for the archive to move her at the Threshold: odds start here and gain this a point. */
export const ARCHIVE_BASE = 0.15;
export const ARCHIVE_TRUST = 0.18;
/** The Threshold's battle: at this share of the Patience's hull she calls for terms, once (sim/calloway.ts parleyCard). */
export const PARLEY_AT = 0.4;
/** Beaten and listening: what the archive gains on her when she asks for terms. */
export const PARLEY_TRUST = 0.25;
/** Breaking your word costs this much trust; an offer kept earns this much. */
export const BROKEN = 2;
export const KEPT = 0.5;

/** Her portrait on the comms card. */
export const CALLOWAY_FACE: Face = { skin: '#d9b59c', hair: 'swept', hairColour: '#2f2a2b', eye: 'none', mark: 'none', jaw: 'narrow' };

/** What she says about what she has learned (the last meeting, and her file on the chart). */
export const HUNCH_LINES: Record<string, string> = {
  port: '“You always stop at a dock, Juno. So I watch the docks.”',
  mining: '“You never fly past a wreck. Neither do I, now.”',
  transit: '“You like the quiet systems. So that’s where I look.”',
  contested: '“You never stay out of a fight. It makes you very easy to follow.”',
  straight: '“You never turn round, Juno. I always knew where you’d be going.”',
};

export const offer = (o: Omit<CardDef, 'kind' | 'caller' | 'trigger' | 'repeat' | 'face' | 'cargo'>): CardDef => ({
  kind: 'offer', caller: 'calloway', trigger: 'offer', face: CALLOWAY_FACE, cargo: 'The Governor’s own channel · an offer', ...o,
});

/**
 * Her offers: one at a time, no more than one every OFFER_GAP days, each at
 * most once a journey, chosen from her file (sim/calloway.ts `offerFor`):
 * what you have told her, who you know, and what you care about.
 */
export const OFFERS: CardDef[] = [
  offer({
    id: 'offer_meet', from: 'Governor Idris Calloway · aboard the Patience', title: 'Meet me',
    text: '“You’ve told me more than you meant to. Meet me at the next port. Two chairs. No guns. One hour.”',
    truths: [{ id: 'listening', weight: 3, read: 'She’s on her own · no escort on your scope' }, { id: 'stalling', weight: 1, read: 'Her escort’s moving while she keeps you talking' }],
    choices: [
      { id: 'accept', label: 'Agree to meet', tone: 'help', hint: 'She’ll know where you are. You’ll find out if she listens.', loseIf: ['stalling'],
        win: { text: 'She came alone, and she listened · she didn’t say if she believed you', score: 800, hunt: -1 },
        lose: { text: 'Her escort was already coming · you get out just in time', hunt: -1.5, heat: 0.1 } },
      { id: 'refuse', label: 'Not yet', tone: 'refuse', hint: 'Keep your distance.', win: { text: '“Then at the end, Juno.”' } },
    ],
  }),
  offer({
    id: 'offer_name', from: 'Governor Idris Calloway · aboard the Patience', title: 'A name for three days',
    text: '“Who sells your friend his dodgy codes? Give me the name, and I’ll give you three days’ head start. Nobody will know it came from you.”',
    truths: [{ id: 'quiet', weight: 2, read: 'It’s a private channel · she looks after her sources' }, { id: 'leaks', weight: 1, read: 'It’s an open channel · anyone could be listening' }],
    choices: [
      { id: 'accept', label: 'Give her the name', tone: 'trade', hint: 'Three days, for a friend of a friend.', loseIf: ['leaks'],
        win: { text: 'Three days gained · somebody in the gangs is in trouble', hunt: 3, standing: { gutter: -3 }, unflag: 'gutter_friend' },
        lose: { text: 'Three days gained · and the gangs know it was you', hunt: 3, standing: { gutter: -4 }, unflag: 'gutter_friend', notice: { gutter: 8 } } },
      { id: 'refuse', label: 'Refuse', tone: 'refuse', hint: 'Some things aren’t for sale.', win: { text: '“Loyal. I respect that. It won’t change anything.”' } },
    ],
  }),
  offer({
    id: 'offer_tank', from: 'Governor Idris Calloway · aboard the Patience', title: 'Free supplies',
    text: '“You’re always short of supplies, Juno. Tell me where you’re going, and I’ll have a ship meet you with some. No tricks. I’d rather you were alive.”',
    choices: [
      { id: 'accept', label: 'Take the supplies', tone: 'trade', hint: 'You get 4 supplies. She finds out where you’re going.', win: { text: '4 supplies on board · Calloway knows where you’re going', supplies: 4, heat: -0.2, hunt: -1.5 } },
      { id: 'lie', label: 'Take them, and lie about where you’re going', tone: 'bluff', hint: 'You get the supplies and she goes to the wrong gate. Unless she checks.', odds: { base: 0.5, heat: -0.2, learn: 'lie' },
        win: { text: 'You get the supplies · Calloway goes to the wrong gate', supplies: 4, hunt: 0.5 },
        lose: { text: '“That’s not where you’re going.” · the supply ship leaves', hunt: -1 } },
      { id: 'refuse', label: 'Refuse', tone: 'refuse', hint: 'You’ll have to find your own.', win: { text: '“Then make them last.”' } },
    ],
  }),
  offer({
    id: 'offer_truce', from: 'Governor Idris Calloway · aboard the Patience', title: 'Stop, and I stop',
    text: '“Every Custody ship you shoot down, I write a letter to a family. Stop killing my crews, and I’ll stop sending them after you. Your word for mine.”',
    choices: [
      { id: 'accept', label: 'Give her your word', tone: 'help', hint: 'Custody and the Governor ease off. Attack them again, and she’ll know.',
        win: { text: 'You’ve got a truce · they stop looking for you', notice: { custody: -8, office: -6 } } },
      { id: 'refuse', label: 'Refuse', tone: 'refuse', hint: 'They shoot first.', win: { text: '“Then I’ll keep writing letters.”' } },
    ],
  }),
  offer({
    id: 'offer_info', from: 'Governor Idris Calloway · aboard the Patience', title: 'What did you see?',
    text: '“You’ve seen things out here that my people can’t explain. Tell me what they were, and I’ll tell you what we know.”',
    choices: [
      { id: 'tell', label: 'Tell her what you saw', tone: 'help', hint: 'You get the government’s maps of the edge. She finds out what you know.', win: { text: 'She listens · and sends you her maps of the edge', flag: ['news', 'calloway_curious'], score: 400, hunt: -0.5 } },
      { id: 'sell', label: 'Sell her one thing', tone: 'trade', hint: 'Sell her one thing you saw for 8 Cyrite. Keep the rest to yourself.', win: { text: '8 Cyrite in the bank · Calloway only gets a bit of the story', chits: 40 } },
      { id: 'refuse', label: 'Say nothing', tone: 'refuse', hint: 'What you saw is your business.', win: { text: '“Then we’ll both have to guess.”' } },
    ],
  }),
  offer({
    id: 'offer_shelter', from: 'Governor Idris Calloway · aboard the Patience', title: 'A tow and a cuppa',
    text: '“You’re badly damaged, Juno. I’ve got a repair ship that can patch you up. Two plates, a cup of tea, and off you go. Nobody will board you. You have my word.”',
    choices: [
      { id: 'accept', label: 'Let them patch you up', tone: 'trade', hint: 'Two hull plates fixed, and Custody holds off for a bit. She’ll know where you are.', win: { text: 'Two hull plates fixed · her ships keep their distance', plates: 2, notice: { custody: -4 }, hunt: -1 } },
      { id: 'refuse', label: 'Wave them off', tone: 'refuse', hint: 'You’ll fix her yourself.', win: { text: '“Then look after that ship.”' } },
    ],
  }),
  offer({
    id: 'offer_passage', from: 'Governor Idris Calloway · aboard the Patience', title: 'A free pass',
    text: '“There are checkpoints ahead. I can get you through the next few. I only need to know which way you’re heading.”',
    choices: [
      { id: 'accept', label: 'Take the pass', tone: 'trade', hint: 'Checkpoints leave you alone for four days. Calloway knows which way you went.', win: { text: 'You’ve got a pass · the checkpoints wave you on', stall: 4, hunt: -1.5, flag: 'permit' } },
      { id: 'lie', label: 'Take it, and lie about the way', tone: 'bluff', hint: 'You get the pass and she goes the wrong way. Unless she checks.', odds: { base: 0.5, heat: -0.2, learn: 'lie' },
        win: { text: 'You’ve got a pass · she goes the wrong way', stall: 4, hunt: 0.5, flag: 'permit' },
        lose: { text: '“There’s no gate there, Juno.” · the pass is cancelled', hunt: -1 } },
      { id: 'refuse', label: 'Refuse', tone: 'refuse', hint: 'You’ll find your own way.', win: { text: '“Then the checkpoints are your problem.”' } },
    ],
  }),
  offer({
    id: 'offer_identity', from: 'Governor Idris Calloway · aboard the Patience', title: 'Somebody else’s name',
    text: '“Clean papers, Juno. A name nobody’s hunting. It’s yours, for one question. I’ll ask it later, and you’ll answer it.”',
    choices: [
      { id: 'accept', label: 'Take the name', tone: 'trade', hint: 'Custody loses you for a while. But you’ll owe Calloway an answer.', win: { text: 'A new name · nobody’s looking for you', notice: { custody: -10, office: -8 }, hunt: -1, flag: 'owes_calloway' } },
      { id: 'refuse', label: 'Keep your own', tone: 'refuse', hint: 'It’s the only true one you’ve got.', win: { text: '“It’s also the one they’re looking for.”' } },
    ],
  }),
  offer({
    id: 'offer_home', from: 'Governor Idris Calloway · aboard the Patience', title: 'The best there is',
    text: '“Come home, Juno. Bring me the file, and you’ll get a fair hearing, not a cell. It’s the best I can do, and I won’t offer it twice.”',
    choices: [
      { id: 'think', label: 'Say you’ll think about it', tone: 'bluff', hint: 'Ask for some time. She might give it to you, if she believes you.', odds: { base: 0.55, learn: 'lie' },
        win: { text: 'She gives you a day to think. You use it to leg it.', hunt: 1.5 },
        lose: { text: '“You’re not thinking. You’re running.”', hunt: -0.5 } },
      { id: 'answer', label: 'Tell her why you can’t', tone: 'help', hint: 'Explain why you can’t hand the file over.', win: { text: 'A long silence', score: 400, heat: 0.04, flag: 'calloway_told' } },
      { id: 'silence', label: 'Hang up', tone: 'refuse', hint: 'She’s keeping you talking to find out where you are.', win: { text: 'You hang up' } },
    ],
  }),
];

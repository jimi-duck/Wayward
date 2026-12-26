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

/** The ways of getting away from her that she can learn. */
export type Trick = 'lie' | 'bluff' | 'decoy' | 'dark' | 'run' | 'fight' | 'plan' | 'fleet';

/** Each trick, in words (her file on the chart, the last meeting's lines). */
export const TRICK_WORDS: Record<Trick, string> = {
  lie: 'false headings', bluff: '“the file is already out”', decoy: 'stores dumped as a decoy', dark: 'going dark', run: 'running for the gate',
  fight: 'turning to fight', plan: 'false flight plans', fleet: 'Drift fleets that lie for you',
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
export const TOLD = new Set(['calloway:answer', 'calloway_word:ask', 'offer_home:answer', 'offer_meet:accept', 'offer_info:tell', 'offer_see:tell', 'story_calloway_narrows:name', 'calloway_file:truth', 'story_tollgate:bargain', 'story_tollgate:sign']);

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
  mining: '“You never pass up a wreck field. Neither do I, now.”',
  transit: '“You like the quiet systems. I know where to find you there.”',
  contested: '“You never stay out of a fight. That makes you easy to track.”',
  straight: '“You never change course, Juno. I knew where you’d be going.”',
};

export const offer = (o: Omit<CardDef, 'kind' | 'caller' | 'trigger' | 'repeat' | 'face' | 'cargo'>): CardDef => ({
  kind: 'offer', caller: 'calloway', trigger: 'offer', face: CALLOWAY_FACE, cargo: 'A Governor’s channel · an offer', ...o,
});

/**
 * Her offers: one at a time, no more than one every OFFER_GAP days, each at
 * most once a journey, chosen from her file (sim/calloway.ts `offerFor`):
 * what you have told her, who you know, and what you care about.
 */
export const OFFERS: CardDef[] = [
  offer({
    id: 'offer_meet', from: 'Governor Idris Calloway · Offices of Peace', title: 'Meet me',
    text: '“You’ve told me more than you meant to. Meet me at the next port. Two chairs. No guns. One hour.”',
    truths: [{ id: 'listening', weight: 3, read: 'She is alone on the channel · no escort appears on your sensors' }, { id: 'stalling', weight: 1, read: 'Her escort is moving while she keeps you talking' }],
    choices: [
      { id: 'accept', label: 'Agree to meet', tone: 'help', hint: 'She learns your location; you get a chance to see whether she will listen.', loseIf: ['stalling'],
        win: { text: 'She came alone and listened · she did not say whether she believed you', score: 800, hunt: -1 },
        lose: { text: 'Her escort was already moving · you break away before it reaches you', hunt: -1.5, heat: 0.1 } },
      { id: 'refuse', label: 'Not yet', tone: 'refuse', hint: 'Keep the distance.', win: { text: '“Then at the end, Juno.”' } },
    ],
  }),
  offer({
    id: 'offer_name', from: 'Governor Idris Calloway · Offices of Peace', title: 'A name for three days',
    text: '“Give me the name of your friend’s fence on the Leaky Tin, and I’ll give you three days. The Gutter won’t know it came from you.”',
    truths: [{ id: 'quiet', weight: 2, read: 'Office channel, encrypted · she keeps her sources' }, { id: 'leaks', weight: 1, read: 'The channel is open · anyone could be listening' }],
    choices: [
      { id: 'accept', label: 'Give her the name', tone: 'trade', hint: 'Buy three days by giving up a friend.', loseIf: ['leaks'],
        win: { text: 'Three days gained · a Gutter fence is now in danger', hunt: 3, standing: { gutter: -3 }, unflag: 'gutter_friend' },
        lose: { text: 'Three days gained · the Gutter heard you give up the name', hunt: 3, standing: { gutter: -4 }, unflag: 'gutter_friend', notice: { gutter: 8 } } },
      { id: 'refuse', label: 'Refuse', tone: 'refuse', hint: 'Some things are not for sale.', win: { text: '“Loyal. I can respect that. It changes nothing.”' } },
    ],
  }),
  offer({
    id: 'offer_tank', from: 'Governor Idris Calloway · Offices of Peace', title: 'Full stores',
    text: '“You’re always short of stores, Juno. Tell me your destination and a tender will resupply you. No tricks. I want you alive.”',
    choices: [
      { id: 'accept', label: 'Take the stores', tone: 'trade', hint: 'Receive 4 supplies, but Calloway learns your destination.', win: { text: 'The tender hands over 4 supplies · Calloway knows your destination', supplies: 4, heat: -0.2, hunt: -1.5 } },
      { id: 'lie', label: 'Take the stores and give a false destination', tone: 'bluff', hint: 'Get the stores and send her toward the wrong gate; she may check your story.', odds: { base: 0.5, heat: -0.2, learn: 'lie' },
        win: { text: 'You receive the stores · Calloway takes the wrong gate', supplies: 4, hunt: 0.5 },
        lose: { text: '“That’s not where you’re going.” · the tender pulls away', hunt: -1 } },
      { id: 'refuse', label: 'Refuse', tone: 'refuse', hint: 'You will need to find your own.', win: { text: '“Then count it carefully.”' } },
    ],
  }),
  offer({
    id: 'offer_truce', from: 'Governor Idris Calloway · Offices of Peace', title: 'Stop, and I stop',
    text: '“Every Custody ship you destroy leaves a family waiting for news. Stop killing my crews, and I’ll stop sending them after you. Your word for mine.”',
    choices: [
      { id: 'accept', label: 'Give her your word', tone: 'help', hint: 'Custody and the Offices will ease off. If you attack them again, Calloway will know.',
        win: { text: 'You agree to the truce · the bulletins are withdrawn', notice: { custody: -8, office: -6 } } },
      { id: 'refuse', label: 'Refuse', tone: 'refuse', hint: 'They shoot first.', win: { text: '“Then I’ll keep writing letters.”' } },
    ],
  }),
  offer({
    id: 'offer_info', from: 'Governor Idris Calloway · Offices of Peace', title: 'What did you see?',
    text: '“The Offices record things they can’t explain. You have seen more than anyone. Tell me what you found, and I’ll trade what we know.”',
    choices: [
      { id: 'tell', label: 'Tell her what you saw', tone: 'help', hint: 'Receive the Offices’ maps of the Net’s edge, but reveal what you know.', win: { text: 'She listens · and sends her maps of the Net’s edge', flag: ['news', 'calloway_curious'], score: 400, hunt: -0.5 } },
      { id: 'sell', label: 'Sell her one piece', tone: 'trade', hint: 'Sell one observation for 8 Cyrite. Keep the rest of what you know private.', win: { text: '8 Cyrite received · Calloway only gets one piece of the story', chits: 40 } },
      { id: 'refuse', label: 'Stay silent', tone: 'refuse', hint: 'What you saw is yours.', win: { text: '“Then we both guess.”' } },
    ],
  }),
  offer({
    id: 'offer_shelter', from: 'Governor Idris Calloway · Offices of Peace', title: 'Come alongside',
    text: '“Your hull is badly damaged. My tender can repair two plates before the next watch. I won’t board you. You have my word.”',
    choices: [
      { id: 'accept', label: 'Let the tender in', tone: 'trade', hint: 'Repair two hull plates and make the Custody stand off for now, but reveal your location.', win: { text: 'Two hull plates repaired · her fleet stands off', plates: 2, notice: { custody: -4 }, hunt: -1 } },
      { id: 'refuse', label: 'Wave the tender off', tone: 'refuse', hint: 'You will mend her yourself.', win: { text: '“Then be careful with that hull.”' } },
    ],
  }),
  offer({
    id: 'offer_passage', from: 'Governor Idris Calloway · Offices of Peace', title: 'A clean transit stamp',
    text: '“There are Net checkpoints ahead. I can authorise your passage through the next one. I only need to know which exit you’ll use.”',
    choices: [
      { id: 'accept', label: 'Take the permit', tone: 'trade', hint: 'Checkpoints will leave you alone for four days, but Calloway learns your exit.', win: { text: 'Stamped · the checkpoints wave you on', stall: 4, hunt: -1.5, flag: 'permit' } },
      { id: 'lie', label: 'Accept and name a false exit', tone: 'bluff', hint: 'Get the permit and send her toward the wrong exit; she may check your story.', odds: { base: 0.5, heat: -0.2, learn: 'lie' },
        win: { text: 'Stamped · she turns for the wrong exit', stall: 4, hunt: 0.5, flag: 'permit' },
        lose: { text: '“That’s not an exit.” · the permit is void', hunt: -1 } },
      { id: 'refuse', label: 'Refuse', tone: 'refuse', hint: 'You will find your own way.', win: { text: '“Then the checkpoints are yours.”' } },
    ],
  }),
  offer({
    id: 'offer_identity', from: 'Governor Idris Calloway · Offices of Peace', title: 'A name that is not yours',
    text: '“A clean registry. A name nobody hunts. Yours for one question answered, later, when I ask it.”',
    choices: [
      { id: 'accept', label: 'Take the name', tone: 'trade', hint: 'Custody and the Offices will lose your trail for a while. You will owe Calloway an answer.', win: { text: 'A new name · the bulletins go quiet', notice: { custody: -10, office: -8 }, hunt: -1, flag: 'owes_calloway' } },
      { id: 'refuse', label: 'Keep your own', tone: 'refuse', hint: 'It is the only one that is true.', win: { text: '“It’s also the one they hunt.”' } },
    ],
  }),
  offer({
    id: 'offer_home', from: 'Governor Idris Calloway · Offices of Peace', title: 'The best there is',
    text: '“Come home, Juno. Bring the archive and you’ll get a hearing, not a cell. It’s the best offer I can make, and I won’t make it twice.”',
    choices: [
      { id: 'think', label: 'Say you will think about it', tone: 'bluff', hint: 'Ask for time to decide. She may give it to you if she believes you.', odds: { base: 0.55, learn: 'lie' },
        win: { text: 'She gives you a day to think. You use it to run.', hunt: 1.5 },
        lose: { text: '“You’re not thinking. You’re running.”', hunt: -0.5 } },
      { id: 'answer', label: 'Tell her why you cannot', tone: 'help', hint: 'Explain why you cannot hand over the archive.', win: { text: 'A long silence on the channel', score: 400, heat: 0.04, flag: 'calloway_told' } },
      { id: 'silence', label: 'Cut the channel', tone: 'refuse', hint: 'She is using the open channel to locate you.', win: { text: 'Channel cut' } },
    ],
  }),
];

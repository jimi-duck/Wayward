import type { CardDef, ChoiceDef } from '../sim/comms';
import { sentinelFrom, sentinelName } from './sentinels';

// ── the Board: the Sentinel questions her ──────────────────────────────────
// Story delivery plan, pillar 2 (owner, 4 December 2026), reworked as the Sentinel's hearing (owner, 6 December 2026: "more like
// the earlier parts which question you about who did what… you have to remember, or the Sentinel isn't going to believe you…
// three options"). Once her key's link is made, a hub's Sentinel asks her two things in its own voice (owner: "make it two questions"): two answers each, and
// the override as the third ("the combat option should always be there"): taking it ends the questions and she forces the gate.
// Each answer is something the story has already told her by then (the Wall's rows up to this hub: content/wall.ts), so a player
// who listened can answer without reading every item. Both right and it believes her: it opens the gate itself. Fewer,
// and it refuses and calls Custody: she forces the override (sim/relaywake.ts stepHearing). She is never locked out. The right
// answer moves about (it was always the second, which a player learns by the third Sentinel: 25 December 2026), and no hub has both of
// its right answers first: the first is marked when the card opens, and a mashed key must not talk a Sentinel round
// (tests/hubs.test.ts). The Sentinel wakes believing the Continuance's story (docs/SENTINELS.md), so each question says what it was
// told and asks whether that is true.

/** Right answers out of a hub's two it needs to believe her (both: owner, 6 December 2026, two questions). */
export const BOARD_TRUST = 2;

export interface BoardDef {
  /** The hub stop (content/hubs.ts) whose relay asks it. */
  stop: string;
  /** The cards, in order: each one blank. */
  cards: string[];
}

/** A blank answered: the card's id, and whether it was right. */
export const boardFlag = (card: string, right: boolean): string => `${card}_${right ? 'right' : 'wrong'}`;
/** Which answer she gave a blank (the chapter close reads it back to her: content/chapters.ts). */
export const boardPick = (card: string, answer: string): string => `${card}_${answer}`;
/** Set when the relay has asked: it asks once. */
export const boardAsked = (stop: string): string => `board_asked_${stop}`;

/** The third answer to every question: she gives up on talking and forces it. */
export const BOARD_FORCE = 'force';

/**
 * What the Sentinel at `stop` makes of her first answer, right or wrong, said before it asks the second (content/sentinels.ts has the rest
 * of its voice). Every one used to say "That's not what I was told · go on", twelve times over (owner, 26 December 2026: "I still find the
 * Sentinels to be slightly lacking").
 */
const REPLY: Readonly<Record<string, readonly [right: string, wrong: string]>> = {
  halden: ['Switched off? Good heavens.', 'Yes. That’s what the letter said.'],
  m_kessel: ['None of them. No. I had a feeling.', 'Good. That’s what I keep telling myself.'],
  b_kessler: ['The core! I knew nobody here would’ve asked for it.', 'Did they? Nobody ever mentioned it to me, love.'],
  d_lantern: ['A ring? Did you say a ring?', 'One by one? Funny. I heard them all go at once, in a ring.'],
  y_nine: ['Shut gates. Hang on, I’m writing that down.', 'Clearing wrecks. Yes. That’s what I put in the book.'],
  h_forge: ['Led there? Oh, duck. That’s wicked.', 'Bad luck, then. Poor loves.'],
  l_toll: ['They used them. I always did wonder, sweetheart.', 'Saved us, did they? I’d like to think so, sweetheart.'],
};

/** One of the Sentinel at `stop`'s questions: two answers, `right` the true one, and the override. The last one has no `next`. */
function blank(stop: string, id: string, step: string, text: string, answers: Array<[id: string, label: string]>, right: string, next?: string): CardDef {
  return {
    id, kind: 'warning', caller: 'sentinel', trigger: 'story', glass: 'cyan', status: step, quote: true,
    from: sentinelFrom(stop), title: `${sentinelName(stop)} wants the truth`,
    text,
    cargo: 'Gate Sentinel · still following orders',
    choices: answers.map(([aid, label]): ChoiceDef => {
      const ok = aid === right, reply = REPLY[stop]![ok ? 0 : 1];
      return {
        id: aid, label, tone: 'help' as const, hint: '',
        win: {
          // (the log's line; after the second answer comes its verdict: content/sentinels.ts VERDICT)
          text: next ? `“${reply}”` : ok ? '“I thought as much.”' : '“Are you sure about that?”',
          flag: [boardFlag(id, ok), boardPick(id, aid)],
          ...(next ? { follow: { card: next, after: 0.4, quick: true, said: reply } } : {}),
        },
      };
    }).concat([{
      // (owner, 6 December 2026: the fight is always there as the third answer: she stops talking and takes the gate)
      id: BOARD_FORCE, label: 'Force the gate', tone: 'fight' as const, tag: 'Combat', hint: 'It calls Custody · a long hold under fire',
      win: { text: 'You stop talking and force it', flag: [boardPick(id, BOARD_FORCE)] },
    }]),
  };
}

export const BOARD_CARDS: CardDef[] = [
  // Halden's Reach · Arthur, by the book: what Ilse's order and its initials already told her
  blank('halden', 'board_halden_1', 'Question 1 of 2',
    '“Good morning. Arthur, they used to call me. Maud says I’m to hear you out. I was told Varo’s Sentinel went wrong and let the Thren in. So: no Charter, no crossing. Was I told the truth?”',
    [['neglect', 'Yes. It went wrong.'], ['order', 'No. Somebody switched off its warning.']], 'order', 'board_halden_2'),
  blank('halden', 'board_halden_2', 'Question 2 of 2',
    '“I had an order to lock this gate, signed at the bottom. All very proper. Do you know whose order it was?”',
    [['lc', 'Someone who signs as L. C.'], ['ada', 'Ada Aster']], 'lc'),
  // Kessel Hold · Frank, gruff and ashamed: the lost ships, and Ada's own memory at the Narrows
  blank('m_kessel', 'board_kessel_1', 'Question 1 of 2',
    '“Frank, the miners called me. I turned ships away the night this gate shut. They told me there was another way home, and everyone got there safe. Did they?”',
    [['routed', 'No. None of them made it home.'], ['lost', 'Yes. They all got home safe.']], 'routed', 'board_kessel_2'),
  blank('m_kessel', 'board_kessel_2', 'Question 2 of 2',
    '“Winnie at the Narrows was the first of us to go quiet. They told me she broke down. Somebody switched her off, didn’t they? Who was it?”',
    [['custody', 'Custody did it, from outside.'], ['ada', 'Ada Aster, her own Warden.']], 'ada'),
  // Kessler's Wreck · Betty, who never stops talking: Ada's last call from her wreck
  blank('b_kessler', 'board_belt_1', 'Question 1 of 2',
    '“I’m Betty, love. Ada used to park up next to me and talk for hours. Locked down like I was, I never heard a word. They told me folk out here asked for the gates to be shut. Did they?”',
    [['narrows', 'Yes. They asked for it.'], ['core', 'No. The order came from the core.']], 'core', 'board_belt_2'),
  blank('b_kessler', 'board_belt_2', 'Question 2 of 2',
    '“And they told me no Warden would ever lock up a Sentinel. They looked after us. But somebody did it, love. Who?”',
    [['ada', 'Ada Aster. She said so herself.'], ['custody', 'No Warden. Custody did it alone.']], 'ada'),
  // Lantern Mile · Walter, hard of hearing: Ossie Raine's map, every closed gate on one ring
  blank('d_lantern', 'board_deep_1', 'Question 1 of 2',
    '“Walter’s the name. You’ll have to speak up, it’s noisy out here. They told me the gates shut one by one, wherever the Thren turned up. Is that right?”',
    [['swarm', 'Yes. One by one, as the Thren came.'], ['ring', 'No. All at once, in a ring.']], 'ring', 'board_deep_2'),
  blank('d_lantern', 'board_deep_2', 'Question 2 of 2',
    '“Well, a ring’s got an inside. They said it was there to keep the Thren out of the core. What was it keeping out, then?”',
    [['thren', 'The Thren.'], ['people', 'Everyone who doesn’t live there.']], 'people'),
  // Yard Nine · Ernest, who writes everything down: the work orders, and Mirren's list
  blank('y_nine', 'board_yards_1', 'Question 1 of 2',
    '“Ernest. I keep the book here. Everything in, everything out. They told me those big machines, the gate breakers, were for clearing wrecks. Were they?”',
    [['gates', 'No. They were built to shut gates.'], ['wrecks', 'Yes. They cleared wrecks.']], 'gates', 'board_yards_2'),
  blank('y_nine', 'board_yards_2', 'Question 2 of 2',
    '“They told me nobody planned any of it. One bad night, everyone in a panic. So was there anybody in the room when it was decided?”',
    [['nobody', 'Nobody. It just happened.'], ['forty', 'Forty people. Mirren’s got their names.']], 'forty'),
  // Hollowforge · Hilda, who sings: what the Thren follow, and what is left in the Voice
  blank('h_forge', 'board_hollows_1', 'Question 1 of 2',
    '“I’m Hilda, duck. Don’t mind the singing, it passes the time. They told me the Thren just eat whatever’s in front of them. So Varo was plain bad luck. Was it?”',
    [['hunger', 'Yes. They eat whatever they find.'], ['cyrite', 'No. They follow Cyrite. They were led.']], 'cyrite', 'board_hollows_2'),
  blank('h_forge', 'board_hollows_2', 'Question 2 of 2',
    '“That old factory next door made me, you know. They told me the Voice is long gone, and it’s only machines ticking over. Is there anybody still in there?”',
    [['echo', 'Yes. I’ve talked to one of them.'], ['nothing', 'No. Only machines.']], 'echo'),
  // the Last Toll · Florence, who kept the light on: what the Wardens did that night, and who waits past the last gate
  blank('l_toll', 'board_last_1', 'Question 1 of 2',
    '“I’m Florence, sweetheart. Come in out of the cold. They told me the Wardens shut the gates to save us all from another Varo. Is that how it was?”',
    [['keys', 'No. The government used their keys.'], ['saved', 'Yes. They saved us.']], 'keys', 'board_last_2'),
  blank('l_toll', 'board_last_2', 'Question 2 of 2',
    '“They told me there’s nothing past the last gate. Just the edge. But I hear things at night. Is there anyone out there?”',
    [['nobody', 'No one. It’s just the edge.'], ['people', 'Yes. Everyone who got shut out.']], 'people'),
];

export const BOARDS: BoardDef[] = [
  { stop: 'halden', cards: ['board_halden_1', 'board_halden_2'] },
  { stop: 'm_kessel', cards: ['board_kessel_1', 'board_kessel_2'] },
  { stop: 'b_kessler', cards: ['board_belt_1', 'board_belt_2'] },
  { stop: 'd_lantern', cards: ['board_deep_1', 'board_deep_2'] },
  { stop: 'y_nine', cards: ['board_yards_1', 'board_yards_2'] },
  { stop: 'h_forge', cards: ['board_hollows_1', 'board_hollows_2'] },
  { stop: 'l_toll', cards: ['board_last_1', 'board_last_2'] },
];

/** Whether every blank of a board was answered right. */
export const boardClean = (b: BoardDef, flags: ReadonlySet<string>): boolean => b.cards.every((c) => flags.has(boardFlag(c, true)));

/** How many of a board's questions she got right. */
export const boardScore = (b: BoardDef, flags: ReadonlySet<string>): number => b.cards.filter((c) => flags.has(boardFlag(c, true))).length;
/** She gave up on talking at one of a board's questions. */
export const boardForced = (b: BoardDef, flags: ReadonlySet<string>): boolean => b.cards.some((c) => flags.has(boardPick(c, BOARD_FORCE)));

// ── what the Sentinel saw ──────────────────────────────────────────────────
// A Sentinel remembers every ship (docs/SENTINELS.md), so a hub's Sentinel knows what she did in its system's jobs (owner's jobs
// review, 11 December 2026: "the jobs feel off and unconnected"). Before its first question it says what it saw, in one line. A job
// done well earns her one second chance: if one answer is wrong it asks that question again. A dark answer (sold, reported,
// handed over) it logged: it says so, and there is no second chance. Dark outweighs good.

export interface SeenDef {
  /** The job (content/missions.ts), as its `job_<id>_<answer>` flags name it. */
  job: string;
  /** Any of these flags: she did it well. */
  good: string[];
  /** Any of these: she settled it darkly. */
  dark: string[];
  /** What the Sentinel says it saw. */
  saw: string;
  /** What it says it logged. */
  logged?: string;
}

const done = (job: string, ...answers: string[]): string[] => answers.length ? answers.map((a) => `job_${job}_${a}`) : [`job_${job}_won`];

export const SEEN: Record<string, SeenDef[]> = {
  halden: [
    { job: 'pirate_toll', good: done('pirate_toll'), dark: [], saw: 'You saw off those thugs at Miners’ Gap. The crews can get to me again.' },
  ],
  m_kessel: [
    // (the story's own scene, so its flag is the scene's)
    { job: 'drift_walk', good: ['drift_walked'], dark: [], saw: 'You walked the Drift families all the way to my gate. I counted every ship.' },
    { job: 'keep_distance', good: done('keep_distance', 'record'), dark: done('keep_distance', 'sell'), saw: 'You worked out when that patrol looks away. Families will get past because of you.', logged: 'You sold that patrol’s timings. Families paid for it. I saw.' },
    { job: 'missing_shift', good: done('missing_shift', 'search'), dark: done('missing_shift', 'tell'), saw: 'You found the missing shift out in the wrecks. Nine people came home.', logged: 'You shopped those missing miners to Custody. I saw.' },
    { job: 'wanted', good: done('wanted', 'warn'), dark: done('wanted', 'bring'), saw: 'You warned Brannock, and let the bounty go. I saw that.', logged: 'You hunted Brannock down for Kellern’s money. I saw.' },
    { job: 'heavy_tanker', good: done('heavy_tanker', 'warn'), dark: done('heavy_tanker', 'strike'), saw: 'You warned that tanker, when you could have robbed it.', logged: 'You went after a tanker for Kellern. I saw.' },
  ],
  b_kessler: [
    { job: 'ransom_crew', good: done('ransom_crew', 'take'), dark: done('ransom_crew', 'sell'), saw: 'You brought that lad home alive. I saw it.', logged: 'You sold that crew to the Governor with the lad still aboard. I saw it.' },
    { job: 'wreck_remembered', good: done('wreck_remembered', 'read'), dark: [], saw: 'You got that wreck’s log out before anyone could wipe it.' },
    { job: 'the_witness', good: done('the_witness', 'guard'), dark: done('the_witness', 'tell'), saw: 'You kept Brother Orrin alive. He saw what I saw.', logged: 'You handed Brother Orrin to Custody. I saw it.' },
    { job: 'long_walk', good: done('long_walk'), dark: [], saw: 'You walked Dunne’s old ship to the gate. Slow, but he got there.' },
  ],
  d_lantern: [
    { job: 'last_shift', good: done('last_shift'), dark: [], saw: 'You stood by Hester’s rig till the shift was done. They’re all still working.' },
    { job: 'something_dark', good: done('something_dark'), dark: [], saw: 'You went to look at that warm thing in the rock. Not many come back.' },
  ],
  y_nine: [
    { job: 'cradle_crew', good: done('cradle_crew'), dark: done('cradle_crew', 'fuel'), saw: 'You cut that crew out of a sealed dock. I counted them out.', logged: 'You took that crew’s supplies and left them locked in. It’s in the book.' },
    { job: 'kill_zone', good: done('kill_zone'), dark: [], saw: 'You cleared the crossing at Torchwall. Hester’s crews got through.' },
  ],
  h_forge: [
    { job: 'recovery_order', good: done('recovery_order'), dark: [], saw: 'You beat Kellern’s tug at Coldvault. Your ship’s still yours.' },
    { job: 'sables_crossing', good: done('sables_crossing'), dark: [], saw: 'You took Sable through the swarm. They let you both past.' },
  ],
  l_toll: [
    { job: 'dead_drop', good: done('dead_drop'), dark: done('dead_drop', 'tell'), saw: 'You carried Pike’s names out past the patrols. I counted every one.', logged: 'You sold Pike’s names to Custody. I saw.' },
    { job: 'drift_cache', good: done('drift_cache', 'no'), dark: done('drift_cache', 'recover', 'winch'), saw: 'You left the Drift’s cases where they were. I saw that.', logged: 'You took cases that belong to the Drift families. I saw.' },
  ],
};

/** What a hub's Sentinel makes of her jobs in its system: a dark deed first, then a good one; null if it saw neither. */
export function seenOf(stop: string, flags: ReadonlySet<string>): { dark: boolean; line: string } | null {
  const rows = SEEN[stop] ?? [];
  // (a job won by a dark answer also carries its `_won` flag: the dark test comes first)
  const bad = rows.find((r) => r.dark.some((f) => flags.has(f)));
  if (bad) return { dark: true, line: bad.logged ?? bad.saw };
  const good = rows.find((r) => r.good.some((f) => flags.has(f)) && !r.dark.some((f) => flags.has(f)));
  return good ? { dark: false, line: good.saw } : null;
}

/** Set when a hub's Sentinel has given her its one second chance. */
export const boardAgain = (stop: string): string => `board_again_${stop}`;
/** What it says as it asks again. */
export const BOARD_AGAIN = 'That doesn’t sound like the person I’ve been watching. I’ll ask you once more.';

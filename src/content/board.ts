import type { CardDef, ChoiceDef } from '../sim/comms';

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

const TITLE = 'The Sentinel wants answers';
/** The third answer to every question: she gives up on talking and forces it. */
export const BOARD_FORCE = 'force';
const SENTINEL = 'Gate Sentinel';

/** One of a Sentinel's questions: two answers, `right` the true one, and the override. The last one has no `next`. */
function blank(id: string, step: string, text: string, answers: Array<[id: string, label: string]>, right: string, next?: string): CardDef {
  return {
    id, kind: 'warning', caller: 'sentinel', trigger: 'story', glass: 'cyan', status: step, quote: true,
    from: SENTINEL, title: TITLE,
    text,
    cargo: 'Gate Sentinel · still following the old order',
    choices: answers.map(([aid, label]): ChoiceDef => {
      const ok = aid === right;
      return {
        id: aid, label, tone: 'help' as const, hint: '',
        win: {
          text: ok ? 'Your answer conflicts with what I was told · I’m listening' : 'Your answer matches what I was told · I still believe it',
          flag: [boardFlag(id, ok), boardPick(id, aid)],
          ...(next ? { follow: { card: next, after: 0.4, quick: true } } : {}),
        },
      };
    }).concat([{
      // (owner, 6 December 2026: the fight is always there as the third answer: she stops talking and takes the gate)
      id: BOARD_FORCE, label: 'Force the override', tone: 'fight' as const, tag: 'Combat', hint: 'It calls Custody · a long hold under fire',
      win: { text: 'You stop answering and go for the override', flag: [boardPick(id, BOARD_FORCE)] },
    }]),
  };
}

export const BOARD_CARDS: CardDef[] = [
  // the Reach: what Ilse's order and its initials already told her
  blank('board_halden_1', 'Question 1 of 2',
    '“Ada Aster’s key. I know that signal. For twenty-five years I’ve been told a gate mind let the Thren into Varo, so only ships with a Charter could pass. Is that true?”',
    [['neglect', 'Yes. The gate mind failed.'], ['order', 'No. Varo’s warning was switched off by order.']], 'order', 'board_halden_2'),
  blank('board_halden_2', 'Question 2 of 2',
    '“Then who ordered me to lock the gate?”',
    [['lc', 'Someone who signs as L. C.'], ['ada', 'Ada Aster']], 'lc'),
  // the Marches: the manifests, and Ada's own memory at the Narrows
  blank('board_kessel_1', 'Question 1 of 2',
    '“Ada Aster’s key. I turned ships away the night this gate closed. I was told they’d reach safety by another route. Did they?”',
    [['routed', 'No. They were sent towards gates that were already closed.'], ['lost', 'Yes. They all got home safely.']], 'routed', 'board_kessel_2'),
  blank('board_kessel_2', 'Question 2 of 2',
    '“The Narrows Sentinel went quiet that night. I was told it failed. Was it overridden? Who did it?”',
    [['custody', 'Custody, from outside'], ['ada', 'Its own watch officer, Ada Aster']], 'ada'),
  // the Salvage Belt: Ada's last call from her wreck
  blank('board_belt_1', 'Question 1 of 2',
    '“Ada Aster’s key. I was told the Narrows asked for the lockdown to stop the Border Wars spreading. Was that true? Who really ordered it?”',
    [['narrows', 'The Narrows'], ['core', 'The core']], 'core', 'board_belt_2'),
  blank('board_belt_2', 'Question 2 of 2',
    '“I was told no Warden would lock a Sentinel. But someone did. Who was it?”',
    [['ada', 'Ada Aster, in her own words'], ['custody', 'No Warden. Custody did it alone']], 'ada'),
  // the Drift Deep: Ossie Raine's chart, every closure on one curve
  blank('board_deep_1', 'Question 1 of 2',
    '“Ada Aster’s key. I was told the gates fell one by one, wherever a swarm came near. Is that how it happened?”',
    [['swarm', 'Yes. Each one closed as a swarm came.'], ['ring', 'No. They closed as one ring.']], 'ring', 'board_deep_2'),
  blank('board_deep_2', 'Question 2 of 2',
    '“A ring has an inside. I was told it kept the Thren out of the core. What was it built to keep out?”',
    [['thren', 'The Thren'], ['people', 'Everyone who wasn’t in the core']], 'people'),
  // the Yards and Free Ports: the work orders, and Mirren's list
  blank('board_yards_1', 'Question 1 of 2',
    '“Ada Aster’s key. I was told the breakers were built to clear wrecks from the lanes. Is that what they were for?”',
    [['gates', 'No. They were built to shut the gates.'], ['wrecks', 'Yes. They cleared the lanes.']], 'gates', 'board_yards_2'),
  blank('board_yards_2', 'Question 2 of 2',
    '“I was told nobody chose this. That it simply happened, in a panic. Was anyone in the room when it was decided?”',
    [['nobody', 'No one. It just happened.'], ['forty', 'Forty people. Mirren kept their names.']], 'forty'),
  // the Hollows: what the Thren follow, and what is left in the Voice
  blank('board_hollows_1', 'Question 1 of 2',
    '“Ada Aster’s key. I was told the Thren are a blind swarm that eats ships. Was Varo just their hunger?”',
    [['hunger', 'Yes. They eat what they find.'], ['cyrite', 'No. They follow moving Cyrite.']], 'cyrite', 'board_hollows_2'),
  blank('board_hollows_2', 'Question 2 of 2',
    '“I was told the Voice is a dead foundry, nothing in it but drones. Is anyone still in there?”',
    [['echo', 'Yes. A shard of it spoke to me.'], ['nothing', 'No. Only machines.']], 'echo'),
  // the Last Lanes: what the Wardens did that night, and who waits past the last gate
  blank('board_last_1', 'Question 1 of 2',
    '“Ada Aster’s key. I was told the Wardens shut the gates to save us from another Varo. Is that what they did?”',
    [['keys', 'No. The Continuance used their keys.'], ['saved', 'Yes. They saved us.']], 'keys', 'board_last_2'),
  blank('board_last_2', 'Question 2 of 2',
    '“I was told nothing lies past the Threshold but the edge. Is anyone out there?”',
    [['nobody', 'No one. It’s the edge.'], ['people', 'Yes. Everyone the gates shut out.']], 'people'),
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
    { job: 'pirate_toll', good: done('pirate_toll'), dark: [], saw: 'I watched you break the toll at Miners’ Gap. Those crews can reach my gate again.' },
  ],
  m_kessel: [
    // (the story's own scene, so its flag is the scene's)
    { job: 'drift_walk', good: ['drift_walked'], dark: [], saw: 'You walked the Drift fleet to my gate. I counted every ship.' },
    { job: 'keep_distance', good: done('keep_distance', 'record'), dark: done('keep_distance', 'sell'), saw: 'You recorded the patrol’s loop. Families will get past that checkpoint.', logged: 'You sold the patrol’s timing. Families paid for that. I logged it.' },
    { job: 'missing_shift', good: done('missing_shift', 'search'), dark: done('missing_shift', 'tell'), saw: 'You found the missing shift in the wrecks. Nine people came home.', logged: 'You reported the missing miners to Custody. I logged it.' },
    { job: 'wanted', good: done('wanted', 'warn'), dark: done('wanted', 'bring'), saw: 'You warned Brannock instead of taking the bounty. I saw that.', logged: 'You hunted Brannock for Kellern’s bounty. I logged it.' },
    { job: 'heavy_tanker', good: done('heavy_tanker', 'warn'), dark: done('heavy_tanker', 'strike'), saw: 'You warned the tanker instead of robbing it for Kellern.', logged: 'You went after a tanker for Kellern. I logged it.' },
  ],
  b_kessler: [
    { job: 'ransom_crew', good: done('ransom_crew', 'take'), dark: done('ransom_crew', 'sell'), saw: 'You brought the dockhand’s boy back alive. I saw it.', logged: 'You sold that crew to the Offices with the boy still aboard. I logged it.' },
    { job: 'wreck_remembered', good: done('wreck_remembered', 'read'), dark: [], saw: 'You recovered the wreck’s log before anyone could erase it.' },
    { job: 'the_witness', good: done('the_witness', 'guard'), dark: done('the_witness', 'tell'), saw: 'You kept Brother Orrin alive. He saw what I saw.', logged: 'You handed Brother Orrin to Custody. I logged it.' },
    { job: 'long_walk', good: done('long_walk'), dark: [], saw: 'You brought Dunne’s hauler to the gate. Slowly, but safely.' },
  ],
  d_lantern: [
    { job: 'last_shift', good: done('last_shift'), dark: [], saw: 'You held Hester’s rig through the last shift. Forty people still work it.' },
    { job: 'something_dark', good: done('something_dark'), dark: [], saw: 'You went looking at the warm thing in the rock, and came back. Few do.' },
  ],
  y_nine: [
    { job: 'cradle_crew', good: done('cradle_crew'), dark: done('cradle_crew', 'fuel'), saw: 'You cut forty crew out of a sealed cradle. I counted them out.', logged: 'You took the cradle crew’s stores and left them sealed in. I logged it.' },
    { job: 'kill_zone', good: done('kill_zone'), dark: [], saw: 'You cleared the crossing at Torchwall. Hester’s crews got through.' },
  ],
  h_forge: [
    { job: 'recovery_order', good: done('recovery_order'), dark: [], saw: 'You beat Kellern’s tug at Coldvault. The registry is still yours.' },
    { job: 'sables_crossing', good: done('sables_crossing'), dark: [], saw: 'You took Sable through the swarm gate. The Thren let you both pass.' },
  ],
  l_toll: [
    { job: 'dead_drop', good: done('dead_drop'), dark: done('dead_drop', 'tell'), saw: 'You carried Pike’s names out past the pickets. I counted every one.', logged: 'You sold Pike’s drop to Custody. I logged it.' },
    { job: 'drift_cache', good: done('drift_cache', 'no'), dark: done('drift_cache', 'recover', 'winch'), saw: 'You left the Drift’s cases where they lay. I saw that.', logged: 'You took cases that belong to the Drift. I logged it.' },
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
export const BOARD_AGAIN = 'That doesn’t fit what I saw you do. I’ll ask once more.';

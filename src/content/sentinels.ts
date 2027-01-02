// ── the Sentinels as people (docs/SENTINELS.md) ──
// The owner, 26 December 2026: "I still find the Sentinels to be slightly lacking". So each one is somebody now. The people who used a
// gate gave its Sentinel a name; the lockdown took the names off them, along with everything else. Locked down, one is only
// "Gate Sentinel", and talks like a machine. Awake, it has its name back, a voice of its own and its own memory of the night, and it
// passes word about her down the line to the next. Lines for t(); caps 32 words.

/** What the people who used each gate called its Sentinel, by stop script (`first` is the first system's, which has no script). */
export const SENTINEL_NAME: Readonly<Record<string, string>> = {
  first: 'Maud', halden: 'Arthur', narrows: 'Winnie', m_kessel: 'Frank', rift: 'Peg', b_kessler: 'Betty', scrapgate: 'Patch', d_lantern: 'Walter',
  slowdoor: 'Olive', y_nine: 'Ernest', breaker: 'Ivy', tollgate: 'Norman', h_forge: 'Hilda', seam: 'Alf', l_toll: 'Florence',
};

/** A locked-down Sentinel has no name: this is all a ship sees of it. */
export const SENTINEL = 'Gate Sentinel';
/** The one at the last gate. It was the first ever made, so nobody ever had to tell it apart from another. */
export const FIRST_SENTINEL = 'The First Sentinel';

/** Its name, or what the HUD calls one that has none. */
export const sentinelName = (script: string | undefined): string => SENTINEL_NAME[script ?? ''] ?? 'The Sentinel';
/** Who is speaking, once it is awake: its own name, then what it is. */
export const sentinelFrom = (script: string | undefined): string => {
  const name = SENTINEL_NAME[script ?? ''];
  return name ? `${name} · ${SENTINEL}` : SENTINEL;
};

/** The next Sentinel heard of her from the last: it still asks, because it still believes the lie until shown. `{name}` is the last one's. */
export const WORD_TRUSTED = '“Juno Aster, is it? {name} sent your name down the line. Says you tell the truth. I’d still like to hear it for myself.”';
/** ...and when she forced the last one. */
export const WORD_FORCED = '“{name} went dead after you’d been. It’s put the wind up all of us. Is that what you’re here to do to me?”';
/** ...in its own words, where it has some: of the Sentinel before it on the road, trusted or forced. */
export const WORD: Readonly<Record<string, { trusted?: string; forced?: string }>> = {
  m_kessel: { trusted: '“Winnie at the Narrows says you’re straight. Winnie says that about everyone. I’ll make my own mind up, ta.”' },
  b_kessler: {
    trusted: '“Ooh, it’s you! Peg at the Rift’s told me all about you. Sorry, love, I don’t get many visitors. Only wrecks.”',
    forced: '“Peg at the Rift’s gone quiet, and you were the last one there. Please don’t do that to me, love.”',
  },
  d_lantern: {
    trusted: '“Who’s that? Speak up! Patch says you’re a good ’un. At least, I think that’s what Patch said.”',
    forced: '“Patch has stopped answering. My hearing’s bad, but I know quiet when I hear it. Was that you?”',
  },
  y_nine: {
    trusted: '“Juno Aster. Olive at the Slow Door’s put you down as honest. I’ll be checking that, mind.”',
    forced: '“Olive at the Slow Door: not a peep since you called. I’ve written that down. I write everything down.”',
  },
  h_forge: {
    trusted: '“Norman at the Tollgate says you stood up to the Governor. He’s never done that in his life. Come in, duck.”',
    forced: '“They’ve all gone quiet behind you, duck. I don’t like it. I don’t like it one bit.”',
  },
  l_toll: {
    trusted: '“Alf says you’re nearly there, sweetheart. They’re all talking about you, the whole way up the line.”',
    forced: '“Alf’s gone quiet at the Seam. He kept his gate open for people, you know. He deserved better than that.”',
  },
};

/**
 * What each Sentinel says as her account holds (by stop script): that it believes her, and its own memory of the night. One line, at the
 * moment it turns (25 December 2026: every one said the same words, and gave its memory a minute or three later, when she was long gone).
 * A gate system's Sentinel goes by the last hub Sentinel's word, and says so.
 */
export const VERDICT: Record<string, string> = {
  halden: '“Then I’ve been had. A hundred ships in my queue that night, and I sent every one of them home. ‘For their own safety.’ I’m so sorry. The gate’s open.”',
  m_kessel: '“So none of them got home. And I let Custody’s warships in after. Eleven, I counted. I watched them burn the rigs, and I wrote down ‘order restored’. Get going. Gate’s open.”',
  rift: '“Frank says you’re all right, and Frank doesn’t like anybody. Those warships came back through me after Kessel, guns still warm. ‘That’s allowed,’ they said. It wasn’t. Go on, you’re through.”',
  b_kessler: '“All those nights, and that’s all she was trying to say. Well, I’ve heard it now. She was still talking to me when her lights went out, love. Go on. Gate’s open.”',
  scrapgate: '“Betty vouched for you. They built me out of broken ships, did you know that? Bits of everyone who tried to leave. So go on. Leave. Do it for them.”',
  d_lantern: '“A fence! I knew it. The order hit every gate in the same second. I heard them all go quiet, the whole way round. My friends. Then me. Go on through.”',
  slowdoor: '“No rush. Walter’s told me all about you. The people who wrote the lockdown sat right here, typing it into me. I thought they’d come to fix the lights.”',
  y_nine: '“Forty people. Right. I signed thirty-one breakers out of here, and wrote ‘tug’ next to every one. Thirty-one lies, in my own handwriting. I’ll be correcting the book. You’re through.”',
  breaker: '“Ernest says you’re in the book. I watched them build the breakers, right outside my window. Machines for shutting gates like me. I never said a word. I’m saying one now: go.”',
  h_forge: '“Government ships, duck. I watched them go by, every hold full, and the Thren get up and follow them out. I wrote it all down. Somebody rubbed it out.”',
  seam: '“Hilda says you’re the one. I kept my gate open an extra hour that night, after they told me to shut it. Nineteen ships got out. Then they found me. Go on.”',
  l_toll: '“I knew they were out there. I saw Ada’s ship run past my lights that night, and I wrote her down as lost. And here she is. Go and get them, Juno.”',
};

/** Two that never hear her out, so their stops' scripts say it: the Narrows' (Ada's own post) and the Tollgate's, awake inside Calloway's field. */
export const MEMORY: Record<string, string> = {
  narrows: '“You’re not Ada. That’s her ship, though. She called me Winnie. Last thing I ever asked her was why, and she wouldn’t say. Hang on. She’s left a note in here.”',
  tollgate: '“Norman. How do you do. L. C.? That’s Lucan Calloway. He signed the order that shut me down. That’s his daughter parked there, and she’s never once asked to read it.”',
};

/**
 * The First Sentinel, at the Threshold: the one Ada never reached, for fear of what it would ask her (her memory 7). It asks Juno instead,
 * and Winnie gets there first: it is the clue she and Ada never finished (memory 1), and the word is the Promise, which is what the gates were
 * for (memory 4). What is left for Juno is what to tell everybody, which is the choice (content/endings.ts, ui/ending.ts).
 */
export const FIRST_ASKS = '“Ada’s key, and it’s not Ada. I’ve been saving a question for her for twenty-five years. You’ll have to do. What are the gates for?”';
/** Winnie, from the Narrows, two thirds of the way through the waking. */
export const WINNIE_ANSWERS = '“Ooh, I know this one! Me and Ada never finished it. ‘You give it, then you keep it.’ Seven letters. It’s Promise! Tell it Promise.”';
/** Awake, it hears every Sentinel she woke, and calls the roll: `{names}` is `rollCall`. The gate opens on the last of them (sim/gathering.ts). */
export const FIRST_ANSWERED = '“Promise. That’ll do nicely. I can hear them all. {names}. What a racket!”';
/** ...with Winnie asleep, or forced dark, so nobody answered. */
export const FIRST_OPENS = '“No idea? Never mind. You came, at least. I can hear them all. {names}. What a racket!”';
/** ...and if she woke none of them by name (a save from before they had any). */
export const FIRST_OPENS_ALONE = '“I can hear them all. I’d forgotten the noise. They still listen to me, you know.”';

/** The names of the Sentinels she woke and did not force dark, in the order she met them, as the First Sentinel says them. */
export function rollCall(awake: readonly string[]): string {
  return awake.map((s) => SENTINEL_NAME[s]).filter((n): n is string => !!n).join('. ');
}

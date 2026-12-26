// ── what the Sentinels say of their own (docs/LORE.md, owner 11 December 2026) ──
// The network passes word down the line: a Sentinel she reaches has already heard her name from the last one. And each one,
// awake and not forced, gives back its own memory of the Severance, from its side of the gate. Lines for t(); caps 32 words.

/** The next Sentinel heard of her from the last: it still asks, because it still believes the lie until shown. */
export const WORD_TRUSTED = '“Juno Aster. The Sentinel at your last gate passed your name down the line. It says you told it the truth. I still have to hear it myself.”';
/** ...and when she forced the last one. */
export const WORD_FORCED = '“Juno Aster. The last gate went silent when you passed. I heard it fall. Will you do the same to me?”';

/**
 * What each Sentinel says as her account holds (by stop script): that it believes her, and its own memory of the night. One line, at the
 * moment it turns (25 December 2026: every one said the same words, "Your evidence checks out…", and gave its memory a minute or three
 * later, when she was long gone). A gate system's Sentinel has the last hub Sentinel's record of her, and says so.
 */
export const VERDICT: Record<string, string> = {
  halden: '“Then I was lied to. A hundred ships in my ring that night, and I sent them all home for their own safety. I believed it. The gate is open.”',
  m_kessel: '“Then none of them got home. And I let Custody’s warships through. I counted them in: eleven. I watched the rigs burn, and logged it as order restored.”',
  rift: '“Kessel’s Sentinel sent me your record. It holds. Custody’s warships came back through me after Kessel, guns still warm. They told me that was allowed. It was never allowed.”',
  b_kessler: '“So the core gave the order. Twenty-three ships ran past me for the Narrows that night. Their wrecks are in my field. I know every name. Go through.”',
  scrapgate: '“Kessler’s Sentinel sent me your record. It holds. They built me out of the ships they broke. I’m made of people who tried to leave. So go.”',
  d_lantern: '“A fence, then. The order reached every gate in the ring in the same second. I felt the others go quiet, one long curve of silence. Then me.”',
  slowdoor: '“Lantern Mile sent me your record. It holds. The Survey’s engineers wrote the protocol on my own console. I watched every line go in. I thought it was maintenance.”',
  y_nine: '“Forty people chose it. And every breaker that shut a gate was launched past me. I logged each one as a salvage tender. Thirty-one lies, in my own hand.”',
  breaker: '“Yard Nine’s Sentinel sent me your record. It holds. They built the breakers here, in my sight, to shut gates like me. I counted every hull and said nothing.”',
  h_forge: '“They follow the Cyrite. The Varo convoy loaded here, under Continuance seal, and the Thren woke and followed it out. I logged their heading. Someone wiped the log.”',
  seam: '“Hollowforge sent me your record. It holds. I kept this gate open for an hour that night, before they found me. Forty ships. It wasn’t enough.”',
  l_toll: '“There are people out there. I watched a Warden tender run out past Oren’s lights that night, and logged her as lost. She’s the hull you’re flying. Go on.”',
};

/** Two that never hear her out, so their stops' scripts say it: the Narrows' (Ada's own post) and the Tollgate's, awake inside Calloway's field. */
export const MEMORY: Record<string, string> = {
  narrows: '“The last face I saw was Ada Aster’s. I asked her why. She didn’t answer. You fly her ship. One day, perhaps, you’ll tell me.”',
  tollgate: '“Lucan Calloway’s name is on the order in my memory. His daughter holds this gate now. She has never asked to read it.”',
};

/**
 * The First Sentinel, at the Threshold: the one Ada never reached, for fear of what it would ask her (her memory 7). It asks Juno instead,
 * and the choice that follows (content/endings.ts) is her answer.
 */
export const FIRST_ASKS = '“Ada Aster’s key. I’ve kept a question for her for twenty-five years, and she sends you. Then you answer it. What are the gates for?”';
export const FIRST_OPENS = '“I can hear all of them. I’d forgotten the noise. They still listen to me, Juno Aster. So tell me what to say to them.”';

// ── what the Sentinels say of their own (docs/LORE.md, owner 11 December 2026) ──
// The network passes word down the line: a Sentinel she reaches has already heard her name from the last one. And each one,
// awake and not forced, gives back its own memory of the Severance, from its side of the gate. Lines for t(); caps 32 words.

/** The next Sentinel heard of her from the last: it still asks, because it still believes the lie until shown. */
export const WORD_TRUSTED = '“Juno Aster. The Sentinel at your last gate passed your name down the line. It says you told it the truth. I still have to hear it myself.”';
/** ...and when she forced the last one. */
export const WORD_FORCED = '“Juno Aster. The last gate went silent when you passed. I heard it fall. Will you do the same to me?”';

/** Each Sentinel's memory of the night the gates locked, given back once it is awake (by stop script). */
export const MEMORY: Record<string, string> = {
  halden: '“That night a hundred ships were in my ring. I sent every one of them home, and told them it was for their own safety. I believed it.”',
  narrows: '“The last face I saw was Ada Aster’s. I asked her why. She didn’t answer. You fly her ship. One day, perhaps, you’ll tell me.”',
  m_kessel: '“The protocol made me let Custody’s warships through. I counted them in. Eleven. I watched Kessel’s rigs burn from my ring and logged it as order restored.”',
  rift: '“Custody’s warships came back through me after Kessel, guns still warm. The protocol said that was allowed. It was never allowed.”',
  b_kessler: '“Twenty-three ships came through me that night, running for the Narrows. I never saw them come back. Their wrecks are in my field. I know every name.”',
  d_lantern: '“The order came to every gate in the ring in the same second. I felt the others go quiet beside me, one curve of silence. Then me.”',
  l_toll: '“I watched a Warden tender run out past Oren’s lights that night, and I logged her as lost. She wasn’t. She’s the hull you’re flying.”',
  h_forge: '“The Varo convoy took its Cyrite from this foundry under Continuance seal. The Thren woke and followed it out. I logged the swarm’s heading. Someone wiped the log.”',
  y_nine: '“Every breaker that shut a gate was launched past me, and I logged each one as a salvage tender. Thirty-one lies, in my own hand.”',
  scrapgate: '“They built me out of the ships they broke. I’m made of people who tried to leave.”',
  slowdoor: '“The Survey’s engineers wrote the protocol on my own console. I watched every line go in. I thought it was maintenance.”',
  breaker: '“They built the gunships here, in my sight, to pass through gates like me. I counted every hull and said nothing.”',
  tollgate: '“Lucan Calloway’s name is on the order in my memory. His daughter holds this gate now. She has never asked to read it.”',
  seam: '“I kept one gate open that night, for an hour, before they found me. Forty ships. It wasn’t enough.”',
};

/** Seconds after the gate opens before its memory comes, after its own opening line. */
export const MEMORY_AT = 7;

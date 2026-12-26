import type { Row } from '../../sim/script';
import { DORIS, after, flag, radio } from './kit';
import { CPS } from './broadcasts';
import { ADA } from '../story';

// ── the world answers when a Sentinel wakes (docs/LORE.md, owner 11 December 2026) ──
// Doris, who hosts the Night Shift, has news of it on her show at the next stop; the Continuance's broadcasts crack; Governor Idris
// Calloway hears what the Sentinels say of the order. One line a stop at most from each voice, flavour that waits for a quiet sky and is
// dropped if it waits too long.
//
// The Night Shift (owner, 26 December 2026: "I find a lantern to be quite confusing"). It was the Lantern, a signal that read a text at
// 02:14 and was never explained. It is a pirate radio show now: Doris breaks in on the opening's broadcast (content/intro.ts), tells
// everyone what Juno did, in plain words, a stop later, and at the Slow Door tells Juno her secret: she is a Sentinel herself, the one
// that said no (content/script/truth.ts sd_heard). So nobody needs a job to find it out.

const STALE = 150;
const doris = (id: string, stop: string, f: string, text: string): Row => radio(id, stop, flag(f), DORIS[0], DORIS[1], text, { stale: STALE });
const cps = (id: string, stop: string, f: string, text: string): Row => radio(id, stop, flag(f), CPS, 'office', text, { stale: STALE });
const idris = (id: string, stop: string, f: string, text: string): Row => radio(id, stop, flag(f), 'Governor Idris Calloway', 'calloway', text);

export const ANSWER_ROWS: Row[] = [
  // her first show since a gate opened, and ADA-1 says what she is listening to
  doris('lan_halden', 'halden', 'relay_first', '“Evening, all. Doris here, on the Night Shift. A Sentinel’s awake! First one in twenty-five years. The haulers used to call her Maud. Lovely to have you back, Maud.”'),
  radio('lan_halden_ada', 'halden', after('lan_halden', 2), ADA, 'core', '“Pirate radio. The government’s been after Doris for years, and never found her. Ada never missed a show.”', { stale: STALE }),
  doris('lan_narrows', 'narrows', 'relay_halden', '“Doris here. That’s Arthur awake as well, at Halden’s Reach. He says sorry for the last twenty-five years. Always had lovely manners, Arthur.”'),
  doris('lan_kessel', 'm_kessel', 'relay_narrows', '“Doris again. The Narrows is open! Kessel Hold, get the kettle on. There’s a yellow ship coming your way, and she’s one of ours.”'),
  doris('lan_rift', 'rift', 'relay_m_kessel', '“This is the Night Shift. Frank at Kessel says eleven warships went through his gate that night. The government says four. I know who I believe.”'),
  doris('lan_belt', 'b_kessler', 'relay_rift', '“Seen that mark on the walls? Three lines in a circle. The circle’s a gate. The lines are the Promise: come in peace, no warships, nobody shut out.”'),
  doris('lan_scrap', 'scrapgate', 'relay_b_kessler', '“Quiet one tonight. Betty’s given me twenty-three names, the ships that never got home. I’m going to read them all out. Put the kettle on, and listen.”'),
  doris('lan_deep', 'd_lantern', 'relay_scrapgate', '“Doris here. For anyone just joining us: Varo was a lie, the gates were shut on purpose, and somebody called L. C. signed for it. More as I get it.”'),
  doris('lan_forge', 'h_forge', 'relay_tollgate', '“Doris here. Norman’s told me whose name is on that order. Lucan Calloway. That’s the Governor’s dad, that is. Explains a lot.”'),
  // the regime's voice cracks: a threat, then a broadcast cut off mid-word
  cps('cps_capital', 'rift', 'relay_m_kessel', '“Going near a Gate Sentinel is now punishable by death. If you see a ship near one, tell Custody.”'),
  cps('cps_cut', 'scrapgate', 'relay_b_kessler', '“Citizens, the outer gates stay closed for your safe—”'),
  // the Governor hears the Sentinels read the order back (whose order it was, Juno learns at Mirren's Pier: she never says)
  idris('idris_narrows', 'm_kessel', 'relay_narrows', '“That Sentinel at the Narrows reads the order out to anyone who’ll listen. I’ve heard it three times now. Stop waking them up, Juno.”'),
  idris('idris_kessel', 'b_kessler', 'relay_m_kessel', '“The Sentinel at Kessel says eleven warships. Our records say four. One of them’s lying, and I don’t think it’s the machine.”'),
  // the Night Shift, moved to a safe place (content/missions.ts voice_wire)
  radio('lan_secret', 'y_nine', flag('voice_asked'), DORIS[0], DORIS[1], '“That’s the show moved. Ta, Juno. I owe you a request. What d’you fancy? Nothing too modern. I’ve only got the one record.”'),
  radio('lan_secret_ada', 'y_nine', after('lan_secret', 1), ADA, 'core', '“Ada used to hum along to that record, every night. I never had the heart to tell her she was flat.”'),
];

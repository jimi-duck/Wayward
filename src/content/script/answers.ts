import type { Row } from '../../sim/script';
import { DORIS, after, flag, radio } from './kit';
import { ADA } from '../story';

// ── the world answers when a Sentinel wakes (docs/LORE.md, owner 11 December 2026) ──
// Doris, who hosts the Night Shift, has news of it on her show as Juno comes into the next big system: one line, and nobody else
// says a word as she arrives (owner, 1 January 2027; the short systems between, the government's broadcasts and the Governor's
// calls about it are gone). Flavour that waits for a quiet sky and is dropped if it waits too long.
//
// The Night Shift (owner, 26 December 2026: "I find a lantern to be quite confusing"). It was the Lantern, a signal that read a text at
// 02:14 and was never explained. It is a pirate radio show now: Doris breaks in on the opening's broadcast (content/intro.ts), tells
// everyone what Juno did, in plain words, at the next big system, and at the Slow Door tells Juno her secret: she is a Sentinel herself, the one
// that said no (content/script/truth.ts sd_heard). So nobody needs a job to find it out.

const STALE = 150;
const doris = (id: string, stop: string, f: string, text: string): Row => radio(id, stop, flag(f), DORIS[0], DORIS[1], text, { stale: STALE });

export const ANSWER_ROWS: Row[] = [
  doris('lan_halden', 'halden', 'relay_first', '“Evening, all. Doris here, on the Night Shift. A Sentinel’s awake! First one in twenty-five years. The haulers used to call her Maud. Lovely to have you back, Maud.”'),
  doris('lan_kessel', 'm_kessel', 'relay_narrows', '“Doris again. The Narrows is open! Kessel Hold, get the kettle on. There’s a yellow ship coming your way, and she’s one of ours.”'),
  doris('lan_belt', 'b_kessler', 'relay_rift', '“Seen that mark on the walls? Three lines in a circle. The circle’s a gate. The lines are the Promise: come in peace, no warships, nobody shut out.”'),
  doris('lan_deep', 'd_lantern', 'relay_scrapgate', '“Doris here. If you’re out by Lantern Mile, give Walter a shout from me. A proper shout. He never could hear a thing.”'),
  doris('lan_yards', 'y_nine', 'relay_slowdoor', '“Doris here. Olive’s awake, bless her. If you’re out by Yard Nine, keep your head down. That’s where they built the machines that shut us all in.”'),
  doris('lan_forge', 'h_forge', 'relay_tollgate', '“Doris here. That’s the old factory you’re coming up on, Juno. It’s where they made us. I don’t go back much.”'),
  // (not news of a Sentinel, this time: what Sam being taken did to Cerro. Calloway said where he was, on the same arrival, until 1 January 2027;
  // she says it herself by the gate now, content/script/legs.ts lt_calloway)
  doris('lan_last', 'l_toll', 'sam_taken', '“Doris here, Juno. I heard about Sam. Half of Cerro’s stood outside the Custody office, and they won’t go home. Keep going, love.”'),
  // the Night Shift, moved to a safe place (content/missions.ts voice_wire)
  radio('lan_secret', 'y_nine', flag('voice_asked'), DORIS[0], DORIS[1], '“That’s the show moved. Ta, Juno. I owe you a request. What d’you fancy? Nothing too modern. I’ve only got the one record.”'),
  radio('lan_secret_ada', 'y_nine', after('lan_secret', 1), ADA, 'core', '“Ada used to hum along to that record, every night. I never had the heart to tell her she was flat.”'),
];

import type { Row } from '../../sim/script';
import { after, flag, radio } from './kit';
import { CPS } from './broadcasts';
import { ADA } from '../story';

// ── the world answers when a Sentinel wakes (docs/LORE.md, owner 11 December 2026) ──
// The Lantern, the pirate signal that reads the Covenant every night at 02:14, reads her deed at the next stop; the
// Continuance's broadcasts crack; Governor Idris Calloway hears what the Sentinels say of the order. One line a stop
// at most from each voice, flavour that waits for a quiet sky and is dropped if it waits too long.

export const LANTERN = 'Lantern · 02:14';
const STALE = 150;
const lantern = (id: string, stop: string, f: string, text: string): Row => radio(id, stop, flag(f), LANTERN, 'unknown', text, { stale: STALE });
const cps = (id: string, stop: string, f: string, text: string): Row => radio(id, stop, flag(f), CPS, 'office', text, { stale: STALE });
const idris = (id: string, stop: string, f: string, text: string): Row => radio(id, stop, flag(f), 'Governor Idris Calloway', 'calloway', text);

export const ANSWER_ROWS: Row[] = [
  lantern('lan_narrows', 'narrows', 'relay_halden', '“Lantern, 02:14. A gate in the Reach woke today and spoke for itself. Somebody remembers the Covenant. Every gate open to every peaceful ship.”'),
  lantern('lan_kessel', 'm_kessel', 'relay_narrows', '“Lantern, 02:14. The Narrows is talking again. Kessel Hold, if you can hear this, she’s coming your way. Leave a light on.”'),
  lantern('lan_rift', 'rift', 'relay_m_kessel', '“Lantern, 02:14. Kessel’s Sentinel counted eleven warships through its ring. Write it on your walls. Write it on your hulls.”'),
  lantern('lan_belt', 'b_kessler', 'relay_rift', '“Lantern, 02:14. Three strokes in a ring, scratched on a dock wall in the Marches. Then on another. Then on a hundred.”'),
  lantern('lan_scrap', 'scrapgate', 'relay_b_kessler', '“Lantern, 02:14. Twenty-three names, read out at last. Say them. They were never lost to the Thren.”'),
  // the regime's voice cracks: a threat, then a broadcast cut off mid-word
  cps('cps_capital', 'rift', 'relay_m_kessel', '“Contact with a Gate Sentinel is now a capital offence. Report any ship near a Sentinel’s mast.”'),
  cps('cps_cut', 'scrapgate', 'relay_b_kessler', '“Citizens, the outer gates remain closed for your safe—”'),
  // the Governor hears the Sentinels read the order back (whose order it was, Juno learns at Mirren's Pier: she never says)
  idris('idris_narrows', 'm_kessel', 'relay_narrows', '“The Narrows Sentinel reads that order out to anyone who asks. I’ve heard it three times now. Stop waking them, Aster.”'),
  idris('idris_kessel', 'b_kessler', 'relay_m_kessel', '“Kessel’s Sentinel says eleven warships. Our records say four. One of them is lying, and it isn’t the machine, is it?”'),
  // the Lantern's secret, at Yard Nine (the Sentinel That Said No, missions.ts voice_wire, was Keelberth's): the voice that kept hope alive was
  // a Sentinel
  radio('lan_secret', 'y_nine', flag('voice_asked'), 'The Sentinel That Said No', 'sentinel', '“Every night at 02:14 I read the Covenant on the last frequency they left me. They called me the Lantern. I never knew if anyone heard.”'),
  radio('lan_secret_ada', 'y_nine', after('lan_secret', 1), ADA, 'core', '“It’s the Lantern, Juno. It was a Sentinel all along. Twenty-five years offline, and it never stopped reading.”'),
];

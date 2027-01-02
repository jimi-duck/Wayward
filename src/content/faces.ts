// ── faces: the people of the road whose portraits the cards already carry (src/art/contacts) ──
// Their radio lines (ui/radio.ts) and berths (ui/berth.ts) show the same face. By name, as `from` gives it before any ` · `.

/** The people of the road whose faces the cards already carry (src/art/contacts): their radio lines show the same face, small. */
export const FACE_OF: Record<string, string> = {
  'Sam Okoro': 'story_sam', 'Ilse Marrow': 'story_warden', 'Adam Brook': 'story_ledger', 'Councillor Oduya': 'story_moot', 'Marit Voss': 'story_crew',
  'Ma Saffi': 'story_drift', 'Val': 'story_broker', 'Noor Haddad': 'story_aide', 'Ossie Raine': 'story_ferry', 'Ines Duarte': 'story_harbour',
  'Kesh': 'story_kesh', 'Dov Kessler': 'story_salvor', 'Oren Lisle': 'story_toll', 'Tarik Silva': 'story_charts', 'Old Mirren': 'story_witnesses',
  'Ben Anand': 'story_workorder', 'the yard foreman': 'foreman',
  'Hester': 'story_hester', 'Hester Vane': 'story_hester', 'Tobin Hale': 'story_tobin', 'Owen Pike': 'story_pike', 'Hauler Dunne': 'story_dunne',
};

/** Somebody with no face: the mark that stands for them at a dock (src/art/emblems). */
export const MARK_OF: Record<string, string> = { 'The Voice': 'voice' };

/** The two whose portraits sit with the captains' (src/art/captains): the Governor, and the Inspector who keeps turning up at gates. */
const CAPTAIN_FACE: Record<string, string> = { 'Governor Idris Calloway': 'calloway', 'Inspector Ashgrove': 'ashgrove' };

/**
 * Whose picture goes with a name, as `from` gives it (their role, after a ` · `, is left off): the folder and the file, or null for
 * somebody nobody has drawn. Cards (ui/comms.ts) and radio lines (ui/radio.ts) both ask here, so one person is always one face.
 */
export function faceOf(from: string): ['captain' | 'contact', string] | null {
  const name = from.split(' · ')[0]!.trim();
  if (name in CAPTAIN_FACE) return ['captain', CAPTAIN_FACE[name]!];
  return name in FACE_OF ? ['contact', FACE_OF[name]!] : null;
}

/**
 * Who each of them is, in a few words, small after their name on a radio message (owner, 26 December 2026: "make sure that all elements
 * of a story has been properly introduced"). About twenty-five people call her in ninety minutes, and one may ring first from a job she
 * turned down. A name that says it already (`Arthur · Gate Sentinel`) needs no row here. Lines for t().
 */
export const ROLE_OF: Record<string, string> = {
  'Sam Okoro': 'your best mate', 'Ned Varga': 'Sam’s mate', 'Owen Pike': 'the Quiet Line', 'Hester': 'the mining crews', 'Hester Vane': 'the mining crews',
  'Ilse Marrow': 'used to be a Warden', 'Adam Brook': 'Kellern accounts', 'Inspector Ashgrove': 'Custody', 'Councillor Oduya': 'Kessel Hold',
  'Ma Saffi': 'the Drift', 'Wren Saffi': 'the Drift', 'Anka Mor': 'the Drift', 'Dov Kessler': 'scrapper', 'Hauler Dunne': 'slowest hauler in the Belt',
  'Tarik Silva': 'map-maker', 'Ossie Raine': 'runs the ferry', 'Ben Anand': 'clerk at Yard Nine', 'Old Mirren': 'keeper of the list',
  'Joss Peller': 'yard worker', 'Marit Voss': 'yard crews', 'Quill': 'racing pilot', 'Noor Haddad': 'works for the Governor', 'Oren Lisle': 'the Last Toll',
  'The Voice': 'the old factory', 'The First Sentinel': 'the last gate',
};

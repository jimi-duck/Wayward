import type { CaptainDef, Personality, PersonalityDef } from '../sim/captains';

// ── named captains ────────────────────────────────────────────────────────
// The people in command of the capital ships, once a faction has noticed
// the Wayward enough to send someone by name (sim/captains.ts has the
// rules). Each is a name, a face, a ship of their faction's class, a
// personality, and what they say: the first time, out of an ambush, when
// they will deal, when they turn away, and when they come back after each
// way the last meeting could have gone. Which faction names which captains,
// and in what order, is in content/factions.ts.
//
// Personalities set how they come and what they will do; memory changes it
// (a scarred captain ambushes and never deals, whatever they were before).

export const PERSONALITIES: Record<Personality, PersonalityDef> = {
  duelist:  { word: 'Duelist · tells you first, fights fair',        approach: 'announce', fee: null, nerve: Infinity, hp: 1,    survive: 0.55, run: 0.55 },
  zealot:   { word: 'Zealot · won’t make a deal, won’t back down',  approach: 'announce', fee: null, nerve: Infinity, hp: 1.2,  survive: 0.35, run: 0.45 },
  broker:   { word: 'Broker · would rather be paid',           approach: 'announce', fee: 45,   nerve: 1.4,      hp: 0.9,  survive: 0.7,  run: 0.6 },
  ambusher: { word: 'Ambusher · hides behind rocks',        approach: 'ambush',   fee: null, nerve: Infinity, hp: 0.95, survive: 0.65, run: 0.4 },
  cautious: { word: 'Cautious · picks every fight carefully',           approach: 'announce', fee: 35,   nerve: 1.0,      hp: 0.85, survive: 0.8,  run: 0.65 },
};

export const CAPTAINS: CaptainDef[] = [
  {
    id: 'vance', name: 'Miles Vance', rank: 'Captain', ship: 'Reprimand', faction: 'custody', personality: 'duelist',
    face: { skin: '#c99a7a', hair: 'crop', hairColour: '#d8d2c4', eye: 'none', mark: 'none', jaw: 'square' },
    lines: {
      hail: '“Wayward? Captain Vance, of the Reprimand. I don’t shoot people in the back. So turn round and go home, or come and have it out.”',
      ambush: '“No speeches this time, Wayward.” The Reprimand comes out from behind a rock, guns lit.',
      bargain: '',
      leave: 'Vance keeps his distance, writes down which way you went, and lets you go.',
      back: {
        won: '“Last time cost you a ship, and here you are again. I respect that. A bit.”',
        scarred: '“You blew up my ship. I had to be fished out in a pod. Let’s finish it.”',
        escaped: '“I backed off last time because my escorts couldn’t take any more. They can now.”',
        evaded: '“You ran away last time. I’ve had a good look at every rock you could hide behind.”',
        bargained: '“You paid somebody else to let you go. You won’t pay me.”',
        left: '“I let you go once. I shouldn’t have.”',
      },
    },
  },
  {
    id: 'sorensen', name: 'Hale Sorensen', rank: 'Commander', ship: 'Due Process', faction: 'custody', personality: 'zealot',
    face: { skin: '#e2c2a6', hair: 'shaved', hairColour: '#3b3330', eye: 'implant', mark: 'brand', jaw: 'narrow' },
    lines: {
      hail: '“The law says that ship is stolen property. It says the same about you. There’s nothing to talk about.”',
      ambush: 'The government anthem, on every channel. The Due Process comes out from behind a rock.',
      bargain: '',
      leave: 'Sorensen breaks off. The law can wait.',
      back: {
        won: '“The law caught you once. You crawled away. It’ll catch you again.”',
        scarred: '“My crew died in your fire. I’ve had their names painted on my ship. Come and read them.”',
        escaped: '“I only left to load more guns. That’s all that was.”',
        evaded: '“Running away is as good as a confession. That’s two you’ve made.”',
        bargained: '“You paid off weaker officers than me. The law doesn’t take money.”',
        left: '“They ordered me off last time. Nobody’s ordering me now.”',
      },
    },
  },
  {
    id: 'kade', name: 'Brennan Kade', rank: 'Captain', ship: 'Ironmaw', faction: 'gutter', personality: 'broker',
    face: { skin: '#8d5a3c', hair: 'long', hairColour: '#2a2220', eye: 'patch', mark: 'tattoo', jaw: 'square' },
    lines: {
      hail: '“Oi, hauler! Kade, of the Ironmaw. You’ve been killing gang crews. That’s bad for business. Mine, mostly.”',
      ambush: '“Surprise!” The Ironmaw grinds out from behind a rock with its jaws open.',
      bargain: '“Or we can keep it friendly: {fee} Cyrite, and the Ironmaw eats somewhere else.”',
      leave: 'Kade looks at your guns, laughs, and takes the Ironmaw somewhere else.',
      back: {
        won: '“Look who’s up and about again! I sold the bits of your ship twice.”',
        scarred: '“New Ironmaw. Same teeth. And today I’m not selling.”',
        escaped: '“Last time was a bad day at work. This time I’ve brought partners.”',
        evaded: '“You gave me the slip in the rocks once. So I paid a miner to draw me a map.”',
        bargained: '“My favourite customer! Prices have gone up, I’m afraid.”',
        left: '“I walked away once, and my lot laughed for a week. Not again.”',
      },
    },
  },
  {
    id: 'vex', name: 'Sister Vera Hask', rank: 'Captain', ship: 'Last Mercy', faction: 'gutter', personality: 'ambusher',
    face: { skin: '#b07f62', hair: 'hood', hairColour: '#1c1a1a', eye: 'visor', mark: 'circuit', jaw: 'narrow' },
    lines: {
      hail: 'A soft voice on an open channel: “Sister Hask, of the Last Mercy. I’ll be quick, love.”',
      ambush: '“Peace be with you.” The Last Mercy appears behind you, guns warm.',
      bargain: '',
      leave: 'The Last Mercy slips back into the dark.',
      back: {
        won: '“I said a prayer for you last time. I’ll say another.”',
        scarred: '“You gave me these scars. I’ve kept every one.”',
        escaped: '“I only left to fetch my sisters. Here they are.”',
        evaded: '“You know how to run from me. I know which way you’ll go.”',
        bargained: '“You paid me once. I don’t do that twice.”',
        left: '“I let you go once. I’ve not forgiven myself.”',
      },
    },
  },
  {
    id: 'ashgrove', name: 'Ashgrove', rank: 'Inspector', ship: 'Kind Regard', faction: 'office', personality: 'cautious',
    face: { skin: '#f0d6c0', hair: 'swept', hairColour: '#8a7e72', eye: 'none', mark: 'none', jaw: 'narrow' },
    lines: {
      hail: '“Afternoon. Ashgrove, Custody, aboard the Kind Regard. Let’s not make a mess of the day.”',
      ambush: '“Sorry about the drama.” The Kind Regard’s suddenly very close.',
      bargain: '“A small fee of {fee} Cyrite would make the paperwork go away. Purely between us.”',
      leave: 'Ashgrove says goodbye, politely. The Kind Regard is gone.',
      back: {
        won: '“We’ve met. You were out cold for most of it.”',
        scarred: '“They’ve put me on your case full time. I asked them to.”',
        escaped: '“I left to have a think. I’ve had it.”',
        evaded: '“You went a way I didn’t expect. I expect it now.”',
        bargained: '“Your file’s been opened again, I’m afraid. And the fee’s gone up.”',
        left: '“I let you go last time. My bosses have been asking why.”',
      },
    },
  },
  {
    id: 'pell', name: 'Quiet Pell', rank: 'Inspector', ship: 'Silent Witness', faction: 'office', personality: 'ambusher',
    face: { skin: '#a6866e', hair: 'shaved', hairColour: '#2e2a28', eye: 'implant', mark: 'tattoo', jaw: 'square' },
    lines: {
      hail: 'A coded signal, and one word: “Pell.”',
      ambush: 'No warning. The Silent Witness is just there behind you, its escorts spreading out.',
      bargain: '',
      leave: 'The Silent Witness was never there.',
      back: {
        won: 'The Silent Witness sends you one file: the footage of your last crash.',
        scarred: 'The coded signal again, and a second word: “Owed.”',
        escaped: 'The Silent Witness, with twice as many ships.',
        evaded: 'Pell’s been waiting behind the very rock you used last time.',
        bargained: '“Pell doesn’t do deals.”',
        left: 'The Silent Witness doesn’t back off twice.',
      },
    },
  },
  {
    id: 'chorus', name: 'The Nine', rank: 'Factory', ship: 'Factory Nine', faction: 'voice', personality: 'zealot',
    face: { skin: '#9aa3ab', hair: 'hood', hairColour: '#2b3036', eye: 'visor', mark: 'circuit', jaw: 'square' },
    lines: {
      hail: 'Nine voices, half a beat apart: “HAULER. YOU ARE MADE OF PARTS WE WANT.”',
      ambush: 'The rock around you opens, and it’s not rock. Factory Nine’s been waiting.',
      bargain: '',
      leave: 'The Nine go quiet, and Factory Nine grinds away.',
      back: {
        won: '“WE KEPT A PIECE OF YOUR SHIP. WE HAVE LEARNED ITS SHAPE.”',
        scarred: '“YOU CUT AWAY THREE OF US. WE HAVE GROWN FOUR.”',
        escaped: '“WE WENT AWAY TO GROW. WE HAVE GROWN.”',
        evaded: '“WE HAVE MAPPED THE WAY YOU RUN. ALL NINE OF US.”',
        bargained: '“WE NOTED YOUR PAYMENT. WE DO NOT TAKE IT TWICE.”',
        left: '“WE LET YOU PASS ONCE. WE HAVE TAKEN ANOTHER VOTE.”',
      },
    },
  },
  {
    id: 'loom', name: 'The Loom', rank: 'Thren', ship: 'Thren Hollow', faction: 'thren', personality: 'ambusher',
    face: { skin: '#7d6a8c', hair: 'hood', hairColour: '#3a2d44', eye: 'implant', mark: 'tattoo', jaw: 'narrow' },
    lines: {
      hail: 'A pattern on every channel, too slow to be talking.',
      ambush: 'Webs right across your path, and the Thren Hollow unfolding out of them.',
      bargain: '',
      leave: 'The webs thin out, and the Hollow’s gone.',
      back: {
        won: 'The same pattern, with your ship’s number woven into it.',
        scarred: 'The pattern’s ragged where you tore it. And it’s louder.',
        escaped: 'Twice as many webs, with the Hollow in the middle.',
        evaded: 'The webs are already across the way you ran last time.',
        bargained: 'The Loom can’t be paid off twice.',
        left: 'The Hollow doesn’t let go twice.',
      },
    },
  },
];

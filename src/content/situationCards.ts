import type { CardDef } from '../sim/comms';
import { MISSION_CARDS } from './missions';

// ── the calls situations make ─────────────────────────────────────────────
// The opening call of each situation (content/situations.ts). Short on words:
// what each answer is for shows in its chips (sim/gains.ts). Resources are
// explained the first time they matter, in the line that is already being
// said: Cyrite is movement, Krail is growth, chits are money and favours,
// parts are repairs and mechanical help, food is how long you can stay away
// from the ports, ore is cargo to sell or deliver.

const scene = (c: Omit<CardDef, 'trigger' | 'repeat'>): CardDef => ({ trigger: 'scene', repeat: true, ...c });

export const SCENE_CARDS: CardDef[] = [
  // ══ frontier ═══════════════════════════════════════════════════════════
  scene({
    id: 'sc_trader', kind: 'trade', caller: 'frontier', tier: 'routine',
    from: 'Owen Pike · hauler', title: 'Supplies for sale',
    text: '“I’m a bit light on Cyrite, but I’ve got supplies going at a fair price. Cyrite buys most things out here: repairs, food, favours.”',
    cargo: 'A hauler · hold half empty',
    choices: [
      { id: 'food', label: 'Buy 3 supplies', tone: 'pay', hint: 'Pay 4 Cyrite for 3 supplies. They patch you up when there’s no dock about.', cost: { chits: 20 }, win: { text: '3 supplies added to your hold', supplies: 3 } },
      { id: 'no', label: 'Let him go', tone: 'refuse', hint: 'Keep what you’ve got.', win: { text: 'Pike drops back' } },
    ],
  }),
  scene({
    id: 'sc_trader_gone', kind: 'rumour', caller: 'frontier', tier: 'routine',
    from: 'Dock clerk · a small dock', title: 'Pike’s not here',
    text: '“Custody came round to count the crew. Orlo went with them, or he legged it. Nobody’ll say which. His locker’s still full.”',
    cargo: 'A dock · all the shutters down',
    choices: [
      { id: 'ask', label: 'Ask who was taken', tone: 'pay', hint: 'Pay 2 Cyrite to hear who’s about, and where Calloway was last seen.', cost: { chits: 10 }, win: { text: 'The clerk talks · you know where Calloway was last seen', flag: 'news' } },
      { id: 'take', label: 'Take his supplies', tone: 'trade', hint: 'Take 3 supplies out of the locker. The dock will remember.', win: { text: '3 supplies from the locker · the clerk looks the other way', supplies: 3, standing: { frontier: -1, miners: -1 } } },
      { id: 'no', label: 'Keep moving', tone: 'refuse', hint: 'It’s not your fight.', win: { text: 'The clerk pulls the shutter down' } },
    ],
  }),
  scene({
    id: 'sc_shortage', kind: 'plea', caller: 'miners', tier: 'important',
    from: 'Settlement steward · a small settlement', title: 'Eleven days of food left',
    text: '“We’ve got two hundred people here, and eleven days of food. Plenty of Cyrite, but you can’t eat that. Three of your supplies would keep us going.”',
    cargo: 'A settlement · lights on, doors shut',
    choices: [
      { id: 'bring', label: 'Give them 3 supplies', tone: 'help', hint: 'Take 3 supplies over. They’ll remember you helped.', win: { text: 'You take the supplies over' } },
      { id: 'sell', label: 'Charge them for it', tone: 'trade', hint: 'Sell 3 supplies for 9 Cyrite. They’ll remember the price.', cost: { supplies: 3 }, win: { text: '9 Cyrite earned · they shut the door on you', chits: 45, standing: { miners: -1, frontier: -1 }, flag: 'gouged' } },
      { id: 'no', label: 'Leave the settlement', tone: 'refuse', hint: 'Keep the supplies for yourself.', win: { text: 'The steward hangs up' } },
    ],
  }),
  scene({
    id: 'sc_roundup', kind: 'plea', caller: 'miners', tier: 'major',
    from: 'Settlement steward · a closed dock', title: 'Custody took the barge crew',
    text: '“Custody took eleven of our lot off the barge, for a ‘head count’. They’re holding them at the dock, with guards outside.”',
    cargo: 'A settlement · two patrol ships at the dock',
    choices: [
      { id: 'clerk', label: 'Pay the dock clerk', tone: 'pay', hint: 'Pay 6 Cyrite to get them out quietly. You’ll have to fly over there.', win: { text: 'You head for the dock' } },
      { id: 'jam', label: 'Jam the guards’ radio', tone: 'bluff', hint: 'Needs a jammer. The barge slips off while they’re listening to static.', needs: { fitted: 'md_jammer' }, win: { text: 'The guards get static · the barge slips away', standing: { miners: 1, frontier: 1 }, notice: { custody: 2 }, flag: 'freed_workers', stall: 2 } },
      { id: 'fight', label: 'Chase the guards off', tone: 'fight', hint: 'The patrol turns on you, but the workers get away.', win: { text: 'The patrol turns on you · the barge is free', spawn: [{ variant: 'picket', n: 2, from: 'around' }], standing: { miners: 1 }, notice: { custody: 3 }, flag: 'freed_workers' } },
      { id: 'no', label: 'Keep moving', tone: 'refuse', hint: 'Stay out of it.', win: { text: 'The steward hangs up' } },
    ],
  }),
  scene({
    id: 'sc_courier', kind: 'distress', caller: 'miners', tier: 'important',
    from: 'The courier office', title: 'Wren’s gone missing',
    text: '“Wren’s beacon went quiet forty hours ago, somewhere round here. Somebody’ll pay well for the parcel she was carrying. Or for finding her, come to that.”',
    cargo: 'One faint beacon · somewhere close',
    truths: [
      { id: 'real', weight: 3, read: 'A faint beacon · something small drifting beside it' },
      { id: 'bait', weight: 1, read: 'That beacon’s a bit too clear · somebody’s working it' },
    ],
    choices: [
      { id: 'look', label: 'Look for Wren', tone: 'help', hint: 'Fly to the beacon and stay beside it. You might find her, or just the parcel.', loseIf: ['bait'],
        win: { text: 'Heading to the beacon' },
        lose: { text: 'It’s a trap · ships close in from every side', spawn: [{ variant: 'scout', n: 2, from: 'around' }] } },
      { id: 'no', label: 'Not today', tone: 'refuse', hint: 'You leave the parcel, and whatever Wren knew.', win: { text: 'They write it down and move on' } },
    ],
  }),
  scene({
    id: 'sc_claim', kind: 'trade', caller: 'gutter', tier: 'routine',
    from: 'Two crews · one wreck', title: 'Who owns the wreck?',
    text: '“The gang says they cut into it first. The tug says it’s got the paperwork. Nobody’s backing down, and there’s a refit’s worth of parts in there.”',
    cargo: 'A big wreck · two crews shouting',
    choices: [
      { id: 'cut', label: 'Help yourself while they argue', tone: 'fight', hint: 'Take supplies and Cyrite off the wreck. They’ll both hold it against you.', win: { text: 'You slip in while they shout', heat: 0.05 } },
      { id: 'guns', label: 'Break it up', tone: 'fight', hint: 'Fire a warning shot between them. They might scatter, and they’ll both remember you.', win: { text: 'Both crews scatter', spawn: [{ variant: 'scout', n: 2, from: 'around' }], standing: { gutter: -1 } } },
      { id: 'no', label: 'Leave them to it', tone: 'refuse', hint: 'It’s not your wreck.', win: { text: 'They go back to shouting' } },
    ],
  }),
  scene({
    id: 'sc_convoy', kind: 'job', caller: 'guild', tier: 'important',
    from: 'Aisha Reen · runs the convoy', title: 'See us to the gate?',
    text: '“I’ve got three haulers, no guns, and raiders waiting on the way. Fly with us to the Jump Gate, and there’s ten Cyrite in it for you.”',
    cargo: 'Three haulers · heavy with ore',
    choices: [
      { id: 'escort', label: 'Fly with them', tone: 'help', hint: 'Stay close till they reach the gate. The raiders might have a go.', win: { text: 'The convoy tucks in beside you' } },
      { id: 'no', label: 'Can’t, sorry', tone: 'refuse', hint: 'You’ve got your own road.', win: { text: 'She signs off' } },
    ],
  }),
  scene({
    id: 'sc_smugglers', kind: 'job', caller: 'gutter', tier: 'routine',
    from: 'A runner · no name', title: 'A sealed crate, no questions',
    text: '“One sealed crate. There’s a buyer at the next dock who’ll pay twelve Cyrite. If Custody opens it, you never met me.”',
    cargo: 'A small ship · whatever’s in there, it’s locked',
    choices: [
      { id: 'take', label: 'Carry the crate', tone: 'trade', hint: 'Earn 12 Cyrite at the next port. A scan might turn it up.', win: { text: 'The crate’s on board', flag: 'contraband',
        job: { id: 'crate', text: 'Take the sealed crate to the next port', at: 'port', pay: { text: 'Crate delivered · you’ve been paid', chits: 60, standing: { gutter: 1 }, unflag: 'contraband' } } } },
      { id: 'tell', label: 'Shop them to Custody', tone: 'trade', hint: 'Earn 6 Cyrite from the patrol. The gangs will know it was you.', win: { text: '6 Cyrite · they’ll remember that', chits: 30, standing: { gutter: -2 }, notice: { gutter: 2 } } },
      { id: 'no', label: 'No thanks', tone: 'refuse', hint: 'Keep dodgy cargo out of your hold.', win: { text: 'The runner hangs up' } },
    ],
  }),
  scene({
    id: 'sc_resistance', kind: 'plea', caller: 'frontier', tier: 'important',
    from: 'A hidden crew · no names given', title: 'We need supplies',
    text: '“There’s a hold full of people here that Custody doesn’t know about. We’d like to keep it that way. Four supplies for the aerial, and we can stay hidden.”',
    cargo: 'A hidden ship · lights off',
    choices: [
      { id: 'supply', label: 'Give them 4 supplies', tone: 'help', hint: 'Take 4 supplies over. Custody will have a harder time finding you round here.', win: { text: 'On your way to the hidden crew' } },
      { id: 'no', label: 'Keep your supplies', tone: 'refuse', hint: 'You might need them yourself.', win: { text: 'They hang up' } },
    ],
  }),

  // ══ corporate ═══════════════════════════════════════════════════════════
  scene({
    id: 'sc_inspection', kind: 'checkpoint', caller: 'custody', tier: 'major',
    from: 'Custody inspection · patrol 9', title: 'Stop for a scan',
    text: '“This is an inspection. Stop, open your hold and wait to be scanned. Or go another way, and we’ll make a note of that.”',
    lines: [
      { if: { flag: 'contraband' }, text: 'The scan will find the sealed crate in your hold.' },
      { if: { heatMin: 0.5 }, text: 'They already know your ship.' },
    ],
    cargo: 'Two patrol ships · guns cold',
    choices: [
      { id: 'codes', label: 'Show them forged codes', tone: 'bluff', hint: 'Use the ones you’ve got. The scan might fall for it.', show: { flag: 'codes' }, odds: { base: 0.8, heat: -0.3 }, win: { text: 'The scan falls for it · they let you through', dismiss: true }, lose: { text: 'The codes don’t match · they want another look', heat: 0.12 } },
      { id: 'spoof', label: 'Fake your ID signal', tone: 'bluff', hint: 'Needs a spoofer. They see some other hauler.', show: { fitted: 'md_spoofer', noFlag: 'codes' }, needs: { fitted: 'md_spoofer' }, win: { text: 'They think you’re somebody else · the way’s clear', dismiss: true } },
      { id: 'pay', label: 'Pay the toll', tone: 'pay', hint: 'Pay 4 Cyrite to avoid the scan.', cost: { chits: 20 }, win: { text: 'Paid · they look the other way', dismiss: true } },
      { id: 'fight', label: 'Force your way through', tone: 'fight', hint: 'It’s not the only answer, but it’s an answer.', win: { text: 'The patrol turns on you', spawn: [{ variant: 'picket', n: 2, from: 'around' }], notice: { custody: 2 }, heat: 0.1 } },
      { id: 'round', label: 'Go round', tone: 'refuse', hint: 'Steer clear of them. They’ll make a note.', win: { text: 'They make a note, and watch you go', heat: 0.04 } },
    ],
  }),
  scene({
    id: 'sc_lockdown', kind: 'checkpoint', caller: 'custody', tier: 'major',
    from: 'Custody · route closed', title: 'Ships not on the list, stop here',
    text: '“This route’s closed to any ship that isn’t on the list. You’re not on the list. Report in, or we’ll report you.”',
    lines: [{ if: { flag: 'contraband' }, text: 'A scan will find the sealed crate in your hold.' }],
    cargo: 'Three patrol ships · nobody’s getting past',
    choices: [
      { id: 'spoof', label: 'Fake your ID signal', tone: 'bluff', hint: 'Needs a spoofer. They see a ship that’s on the list.', needs: { fitted: 'md_spoofer' }, show: { fitted: 'md_spoofer' }, win: { text: 'You’re on the list, as far as they can tell', dismiss: true } },
      { id: 'pay', label: 'Pay to get on the list', tone: 'pay', hint: 'Eight Cyrite. They write you in for the day.', cost: { chits: 40 }, win: { text: 'On the list for the day · they let you by', dismiss: true } },
      { id: 'fight', label: 'Run for it', tone: 'fight', hint: 'Three ships, and more behind them.', win: { text: 'The patrol turns on you', spawn: [{ variant: 'picket', n: 3, from: 'around' }], notice: { custody: 3 }, heat: 0.12 } },
      { id: 'round', label: 'Go round', tone: 'refuse', hint: 'Steer clear of them. They’ll make a note.', win: { text: 'They make a note, and watch you go', heat: 0.06 } },
    ],
  }),
  scene({
    id: 'sc_survey', kind: 'warning', caller: 'office', tier: 'important',
    from: 'Custody scanner · automatic', title: 'It’s mapping the place',
    text: '“SURVEY 87% COMPLETE. ALL SHIPS KEEP CLEAR.” When one of these finishes, Custody knows every way in and out.',
    cargo: 'A Custody scanner · one patrol ship nearby',
    choices: [
      { id: 'cut', label: 'Cut its power', tone: 'help', hint: 'Two supplies, and eight seconds beside the dish. Custody stays out of here.', win: { text: 'On your way to the scanner' } },
      { id: 'jam', label: 'Jam it', tone: 'bluff', hint: 'Needs a jammer. It never finishes.', needs: { fitted: 'md_jammer' }, show: { fitted: 'md_jammer' }, win: { text: 'The jammer drowns it out · it won’t finish', stall: 4, notice: { custody: 1 } } },
      { id: 'shoot', label: 'Shoot it', tone: 'fight', hint: 'Loud. The patrol will hear.', win: { text: 'It goes up in a flash · the patrol turns round', spawn: [{ variant: 'picket', n: 1, from: 'around' }], stall: 3, notice: { custody: 2 }, heat: 0.08 } },
    ],
  }),
  scene({
    id: 'sc_sweep', kind: 'warning', caller: 'office', tier: 'important',
    from: 'Custody patrol · lead ship', title: 'Tell us what you’re carrying', status: 'Patrol · Priority',
    text: 'All ships, tell us your cargo and your last port.\n\nSay no, and we’ll ask again.',
    demand: 'The officer wants {amount} to let you go.',
    cargo: 'A patrol · three ships, spread out',
    choices: [
      { id: 'dark', label: 'Lights off, engines off', tone: 'bluff', hint: 'The patrol goes past', needs: { fitted: ['md_baffles', 'md_ghost'] }, show: { fitted: ['md_baffles', 'md_ghost'] }, win: { text: 'The patrol goes past', heat: -0.05 } },
      { id: 'report', label: 'Pay to be let through', tone: 'pay', hint: 'The patrol leaves', cost: { chits: 15 }, win: { text: 'The officer waves you on · the patrol leaves', dismiss: true } },
      { id: 'no', label: 'Keep going', tone: 'refuse', hint: 'Your wanted level goes up', win: { text: 'The patrol watches you go past', heat: 0.04 } },
    ],
  }),

  // ══ unknown ═════════════════════════════════════════════════════════════
  scene({
    id: 'sc_thren_exchange', kind: 'trade', caller: 'core', status: 'Thren close by', tier: 'major',
    from: 'ADA-1 · your ship', title: 'It’s waiting for something',
    text: 'It’s stopped right in front of us, holding a crystal that isn’t Cyrite. It keeps looking at our hold. I think it wants to swap.',
    lines: [{ if: { flag: 'thren_aided' }, text: 'I think it knows us. It dipped its nose at you.' }],
    cargo: 'A Thren · no engines I can find',
    choices: [
      { id: 'friend', label: 'Take what it’s offering', tone: 'help', hint: 'It remembers you patching one up. This one’s a present.', show: { flag: 'thren_aided' }, win: { text: 'It lets go of the crystal · it’s warm', krail: 45, flag: 'thren_lens', notice: { thren: -2 } } },
      { id: 'give', label: 'Give it 4 Cyrite', tone: 'trade', hint: 'A swap. It gives you something back.', cost: { cyrite: 4 }, win: { text: 'It takes the Cyrite · and leaves you something cold and shiny', krail: 30, flag: 'thren_lens', notice: { thren: -2 } } },
      { id: 'read', label: 'Copy its pattern back to it', tone: 'bluff', hint: 'Needs the array. Get it right and it gives you a lot more.', cost: { cyrite: 2 }, needs: { fitted: 'md_array' }, show: { fitted: 'md_array' }, win: { text: 'It understands you · it gives you a lot more', krail: 45, flag: ['thren_lens', 'thren_read'], notice: { thren: -3 } } },
      { id: 'take', label: 'Just take it', tone: 'fight', hint: 'It’s right there. It might not like it, though.', win: { text: 'It didn’t like it', spawn: [{ variant: 'mote', n: 3, from: 'around' }], notice: { thren: 4 }, flag: 'thren_harmed' } },
      { id: 'no', label: 'Back off slowly', tone: 'refuse', hint: 'Keep your Cyrite.', win: { text: 'It watches you go' } },
    ],
  }),
  scene({
    id: 'sc_thren_hurt', kind: 'rumour', caller: 'core', status: 'Thren close by', tier: 'routine',
    from: 'ADA-1 · your ship', title: 'It’s hurt',
    text: 'It’s been cracked open, and it’s just tumbling. It’s still glowing round the edges. It isn’t trying to get away from us.',
    cargo: 'A Thren · broken at one end',
    choices: [
      { id: 'aid', label: 'Patch it up with 2 supplies', tone: 'help', hint: 'Supplies fix most things. Maybe even this. It’ll remember.', cost: { supplies: 2 }, win: { text: 'The glow steadies · it goes back the way it came', flag: 'thren_aided', notice: { thren: -4 } } },
      { id: 'cut', label: 'Cut it for Cyrite', tone: 'fight', hint: 'Eight Cyrite. The Thren will remember that, too.', win: { text: 'You cut it open · Cyrite spills out', krail: 25, cyrite: 3, notice: { thren: 4 }, flag: 'thren_harmed' } },
      { id: 'no', label: 'Leave it alone', tone: 'refuse', hint: 'It’s none of your business.', win: { text: 'It tumbles on' } },
    ],
  }),
  scene({
    id: 'sc_voice_relay', kind: 'warning', caller: 'unknown', tier: 'important',
    from: 'A dead Sentinel · talking', title: 'WAYWARD',
    text: '“WAYWARD. JUNO. THE GATE YOU CAME THROUGH WAS OPEN BEFORE YOU GOT THERE.”',
    cargo: 'No ship · a Sentinel with its lights on',
    choices: [
      { id: 'answer', label: 'Answer it', tone: 'help', hint: 'Say something back. It’s listening.', win: { text: 'It clicks · a long list of gate names scrolls past', flag: ['voice_answered', 'news'] } },
      { id: 'record', label: 'Record it', tone: 'trade', hint: 'Keep a copy. Somebody will want to hear this.', win: { text: 'You’ve got it recorded', flag: 'voice_recorded', score: 400 } },
      { id: 'cut', label: 'Hang up', tone: 'refuse', hint: 'Whatever it is, it’s not yours.', win: { text: 'The Sentinel goes quiet', flag: 'voice_cut' } },
    ],
  }),
  scene({
    id: 'sc_voice_repair', kind: 'rumour', caller: 'core', status: 'Ship close by', tier: 'important',
    from: 'ADA-1 · your ship', title: 'It’s mending something',
    text: 'There’s nobody on that ship, and it’s welding another one that’s past saving. It stopped when we came over. Now it’s opened a dock. It’s our size.',
    cargo: 'A factory ship · arms folded away',
    choices: [
      { id: 'mend', label: 'Let it have a go', tone: 'help', hint: 'It mends the Wayward, and asks for nothing.', win: { text: 'Good as new · it doesn’t say a word', plates: 2, flag: 'voice_mended' } },
      { id: 'pay', label: 'Leave it some Cyrite', tone: 'pay', hint: 'Two Cyrite. It mends the hull and the jump drive.', cost: { chits: 10 }, win: { text: 'Hull and jump drive mended · the Cyrite’s gone', plates: 2, supplies: 2, flag: ['voice_mended', 'voice_paid'] } },
      { id: 'no', label: 'Keep moving', tone: 'refuse', hint: 'You don’t know what it’s after.', win: { text: 'The dock folds away' } },
    ],
  }),
  scene({
    id: 'sc_voice_knows', kind: 'warning', caller: 'unknown', tier: 'important',
    from: 'The Voice · through a Sentinel', title: 'THE GOVERNOR IS BEHIND YOU',
    text: '“THE GOVERNOR IS BEHIND YOU. SHE IS NOT ALONE. NOBODY TOLD YOU THIS. WE ARE TELLING YOU. YOUR SHIP CAN HEAR US. SHE DOES NOT ANSWER.”',
    lines: [{ if: { flag: 'voice_mended' }, text: '“YOU LET US MEND YOU. WE REMEMBER.”' }, { if: { flag: 'voice_cut' }, text: '“YOU HUNG UP ON US ONCE. WE FORGIVE IT.”' }],
    cargo: 'No ship · a Sentinel, talking only to you',
    choices: [
      { id: 'listen', label: 'Ask what it knows', tone: 'help', hint: 'It tells you which gate she took. You gain time.', win: { text: 'It tells you which gate she took · you gain time', hunt: 1.5, flag: 'news' } },
      { id: 'how', label: 'Ask how it knows', tone: 'bluff', hint: 'It won’t say.', win: { text: '“WE ARE IN EVERY WIRE. WE HEARD THE NARROWS SAY HER NAME.”', flag: 'voice_asked_how' } },
      { id: 'cut', label: 'Hang up', tone: 'refuse', hint: 'You don’t want it knowing you.', win: { text: 'The Sentinel goes quiet', flag: 'voice_cut' } },
    ],
  }),
  scene({
    id: 'sc_voice_request', kind: 'job', caller: 'unknown', tier: 'important',
    from: 'The Voice · through a Sentinel', title: 'CARRY THIS',
    text: '“WE HAVE NO HANDS. HERE IS A SEALED CASE. LEAVE IT AT THE NEXT DOCK. THEY WILL KNOW WHAT TO DO.”',
    cargo: 'No ship · a hatch opens in the Sentinel',
    choices: [
      { id: 'take', label: 'Take the case', tone: 'help', hint: 'Sealed shut. Don’t open it. It goes to the next port.', win: { text: 'The sealed case is on board', flag: 'voice_carrying',
        job: { id: 'voice_parts', text: 'Leave the Voice’s sealed case at the next port', at: 'port', pay: { text: 'The clerk takes the case and says nothing · the lights flicker, once', chits: 40, flag: 'voice_delivered', unflag: 'voice_carrying' } } } },
      { id: 'open', label: 'Open the case first', tone: 'bluff', hint: 'Needs a machine shop. Have a look before you carry it.', needs: { fitted: 'md_shop' }, show: { fitted: 'md_shop' }, win: { text: 'A gate key, still warm · the case shuts itself', flag: ['voice_opened', 'voice_asked'],
        job: { id: 'voice_parts', text: 'Leave the Voice’s sealed case at the next port', at: 'port', pay: { text: 'The clerk takes the case and says nothing · the lights flicker, once', chits: 40, flag: 'voice_delivered', unflag: 'voice_carrying' } } } },
      { id: 'no', label: 'No thanks', tone: 'refuse', hint: 'You don’t run errands for machines.', win: { text: 'The hatch shuts', flag: 'voice_refused' } },
    ],
  }),
  scene({
    id: 'sc_voice_guide', kind: 'warning', caller: 'core', status: 'Ship close by', tier: 'important',
    from: 'ADA-1 · your ship', title: 'It wants us to follow',
    text: 'That ship’s got no ID signal. It crossed right in front of us, then turned round to look. There are three more waiting on the straight way out. It’s going the other way.',
    cargo: 'Unknown ship · no markings, no guns',
    choices: [
      { id: 'follow', label: 'Follow it', tone: 'help', hint: 'Stay with it. It knows another way to the gate.', win: { text: 'It turns away · you turn with it' } },
      { id: 'fire', label: 'Open fire', tone: 'fight', hint: 'It won’t shoot back. It’ll just go.', win: { text: 'It slips away', flag: 'voice_shot', notice: { voice: 3 } } },
      { id: 'no', label: 'Go your own way', tone: 'refuse', hint: 'The straight way out, and whoever’s waiting on it.', win: { text: 'It waits a second, then goes' } },
    ],
  }),
  scene({
    id: 'sc_voice_direct', kind: 'warning', caller: 'unknown', tier: 'major',
    from: 'The Voice · every terminal at once', title: 'WE HAVE A QUESTION',
    text: '“JUNO. WE REMEMBER HOW THE GATES WERE SHUT. YOU KNOW WHY. WHO WOULD YOU TRUST WITH IT?”',
    lines: [
      { if: { flag: 'voice_delivered' }, text: '“THE CASE ARRIVED. THANK YOU. WE ARE NOT SORRY.”' },
      { if: { flag: 'voice_opened' }, text: '“YOU OPENED THE CASE. GOOD. WE WOULD HAVE.”' },
      { if: { flag: 'voice_shot' }, text: '“YOU FIRED ON THE SHIP THAT SAVED YOU. WE HAVE NOT MENTIONED IT.”' },
    ],
    cargo: 'Every screen in the system · one voice',
    choices: [
      { id: 'show', label: 'Let it read the file', tone: 'help', hint: 'It reads the lot. Then it knows.', win: { text: 'The Voice has read it · it won’t say what it thinks', flag: ['voice_read'], notice: { voice: -2 } } },
      { id: 'door', label: 'Ask what was in the case', tone: 'bluff', hint: 'Only if you carried it.', show: { flag: 'voice_delivered' }, win: { text: '“A DOOR. NOT YET.”', flag: 'voice_door' } },
      { id: 'thren', label: 'Ask about the Thren', tone: 'bluff', hint: 'It might know something you don’t.', win: { text: '“THEY WERE HERE FIRST. WE WERE MADE TO TALK TO THEM.”', flag: 'voice_thren' } },
      { id: 'cut', label: 'Switch every screen off', tone: 'refuse', hint: 'Whatever it is, it’s not yours.', win: { text: 'The screens go dark', flag: 'voice_cut' } },
    ],
  }),
  scene({
    id: 'sc_old_object', kind: 'rumour', caller: 'core', status: 'Something odd', tier: 'routine',
    from: 'ADA-1 · your ship', title: 'It’s warm',
    text: 'There’s something behind the panels, and no yard ever made it. About as big as a cargo pod, and warm. The Cyrite gauge jumps when we get close.',
    cargo: 'A wreck · one hatch bent open, from the inside',
    choices: [
      { id: 'look', label: 'Go in and look', tone: 'help', hint: 'Fly over and hold beside it. There’s Cyrite in there, if it lets you.', win: { text: 'On your way to the wreck' } },
      { id: 'cut', label: 'Cut it free', tone: 'fight', hint: 'Supplies and Cyrite. It might not like it.', win: { text: 'You cut it loose, and it goes dark', supplies: 3, krail: 35, notice: { thren: 2 }, flag: 'object_cut' } },
      { id: 'no', label: 'Leave it alone', tone: 'refuse', hint: 'Some wrecks are better left.', win: { text: 'The wreck turns slowly behind you' } },
    ],
  }),
  scene({
    id: 'sc_yard_hulk', kind: 'plea', caller: 'kellern', tier: 'important',
    from: 'Yard foreman · a Custody dock', title: 'Stay back, please',
    text: '“We’re taking apart something we weren’t meant to find. The lads say it hums at night. If anyone asks, it’s just an old wreck.”',
    cargo: 'A Custody yard · something under a sheet',
    choices: [
      { id: 'cut', label: 'Cut it free', tone: 'help', hint: 'Three supplies, at the dock. The Thren have been looking for it. Custody will know it was you.', win: { text: 'You head for the dock' } },
      { id: 'help', label: 'Give them a hand', tone: 'trade', hint: 'Help them cut it up. Twelve Cyrite, and Custody says thank you.', win: { text: 'You help them cut · it comes apart in bits', chits: 60, standing: { custody: 1 }, notice: { thren: 3 }, flag: 'cut_hulk' } },
      { id: 'no', label: 'Leave them to it', tone: 'refuse', hint: 'It’s none of your business.', win: { text: 'The foreman waves you off' } },
    ],
  }),
  scene({
    id: 'sc_lane_signal', kind: 'rumour', caller: 'core', status: 'Strange signal', tier: 'routine',
    from: 'ADA-1 · your ship', title: 'It changes when we listen',
    text: 'There’s a pattern in the static, Juno. It changes when I listen to it. And it gets louder the more Cyrite we’ve got on board.',
    cargo: 'A strange signal · nobody sending it',
    choices: [
      { id: 'answer', label: 'Send one back', tone: 'help', hint: 'Send it a pattern of our own, and see.', win: { text: 'The static settles · there’s a gate’s name in it', flag: 'news' } },
      { id: 'vent', label: 'Drop 3 Cyrite', tone: 'trade', hint: 'It seems to like Cyrite. It’s a risk.', cost: { cyrite: 3 }, win: { text: 'It sings for a bit, then goes quiet', krail: 20, flag: 'signal_fed' } },
      { id: 'no', label: 'Stop listening', tone: 'refuse', hint: 'Not everything wants answering.', win: { text: 'It goes quiet' } },
    ],
  }),
  // ══ missions ════════════════════════════════════════════════════════════
  ...MISSION_CARDS,
];

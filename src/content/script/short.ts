// ── short versions of long lines, for the flight ──────────────────────────
// The owner, 5 December 2026: the start is too much radio to follow while flying. A line not on a script row (a card's
// answer, the opening's lessons, the first Sentinel's ADA-1, Ned) and ADA-1's own long lines get a short version here, keyed by
// the whole line: the flight shows it, the radio log (L) keeps the whole. Twelve words at the most (tests/gists.test.ts,
// which also fails on a key whose line is gone). A name that is new still says who it is: this is all most players read.

export const SHORT: Record<string, string> = {
  // ── the opening (sim/tutor.ts, sim/postjump.ts, content/story.ts) ──
  '“08-441, the Work Bay is open for supplies. Take the upgrade you need and get back to the field. A late return comes out of your pay.”':
    '“08-441, take your upgrade and get back to work.”',
  '“Last hundred. Then through the gate to the company port, drop it off, and home for a proper kip.”':
    '“Last hundred. Then drop it off, and home for a kip.”',
  '“Juno, there’s word of raiders past the rocks. Eyes up. And don’t get hurt for Kellern. They wouldn’t for you.”':
    '“Raiders past the rocks, Juno. Eyes up. Don’t get hurt for Kellern.”',
  '“Nine hundred. See that ship drifting by the bay? Nell Marr’s. Raiders cleaned her out two days ago. You’ve got no torpedoes, so stop at the Work Bay first.”':
    '“See that ship drifting? Raiders. Get torpedoes at the Work Bay first.”',
  '“Forget the ore. Get to the Jump Gate, Juno! Your permit still gets you through, and they can’t follow.”':
    '“Forget the ore! Get to the Jump Gate. They can’t follow you.”',
  '“They’re calling it a breach of contract. No ore, so they’re having the ship, and you with it. Hang on, Juno. I’m not letting them.”':
    '“They’re taking the ship, and you with it. I’m not letting them.”',
  '“Juno? Ned. Sam said you’d be along. Ease her into the ring and leave the rest to me. No charge.”':
    '“Juno? Ned. Sam’s mate. Ease her in and leave it to me.”',
  '“There you go. New paint, new name. Funny thing, though: there’s an old computer sealed under your deck. The reboot’s woken it up.”':
    '“Done. Funny thing: there’s an old computer under your deck. It’s awake.”',
  '“Depot control. Plating and supplies, fair prices. Nice and slow into the ring, please.”':
    '“Depot control. Plating and supplies. Nice and slow into the ring.”',
  // ── the first Sentinel, and every gate after it (sim/uplink.ts, content/waves.ts, content/script/narrows.ts) ──
  '“See the tower by the Jump Gate? That’s a Sentinel. This one’s been locked down for twenty-five years. Ada’s key can wake it.”':
    '“See that tower by the gate? That’s a Sentinel. Let’s wake it.”',
  '“See that? A Charter’s a gate pass. Ministers have them, and company bosses, and their kids. Out here, nobody does. So we’ll have to change its mind.”':
    '“See that? They’ve got a Charter, a gate pass. We haven’t.”',
  '“Company. That’s Custody: government police, with warships. They’ve seen the Sentinel waking up. Stay close, Juno. We’re nearly there.”':
    '“That’s Custody, the government’s police. Stay close, Juno. We’re nearly there.”',
  '“They all had names, once. The people who used the gates gave them out. The government took those off them first.”':
    '“They all had names, once. The government took those off them first.”',
  '“Thren coming up behind you, Wayward. A whole swarm of them. Keep moving, and don’t let them box you in.”':
    '“Thren behind you! A whole swarm. Keep moving, don’t get boxed in.”',
  '“That’s Custody, on our patch! All crews, cover her. Shoot anything that gets near that Sentinel.”':
    '“That’s Custody, on our patch! All crews, cover her.”',
  '“Every rig we’ve got is round that Sentinel. You keep the key turned, love. We’ll keep them off.”':
    '“You keep the key turned, love. We’ll keep them off.”',
  '“Inspector Ashgrove, Custody. This gate’s been shut for twenty-five years, and it’s staying shut. Turn round, please.”':
    '“Inspector Ashgrove, Custody. This gate stays shut. Turn round, please.”',
  '“This was your grandmother’s gate, Juno. Her key’ll wake the Sentinel. And this is as far as my signal goes. You’ve still got the ship to talk to. Listen to her.”':
    '“Ada’s key’ll wake it. My signal stops here, so listen to ADA-1.”',
  '“We’ve got you covered, Juno, the lot of us. You keep that key turned. Nobody’s getting past.”':
    '“You keep that key turned, Juno. Nobody’s getting past us.”',
  '“They’ve got you covered, Juno, the lot of them. You keep that key turned. Nobody’s getting past.”':
    '“You keep that key turned, Juno. Nobody’s getting past them.”',
  '“It’s Ilse, love. We’ve got you covered, the lot of us. You keep that key turned. Nobody’s getting past.”':
    '“It’s Ilse. You keep that key turned, love. Nobody’s getting past us.”',
  // ── what the Sentinels kept of that night (content/echoes.ts) ──
  '“Look. That’s Arthur’s memory of that night. That’s Ada’s ship, and Ilse’s beside it. I remember Ilse’s voice, but not her face. They took that off me.”':
    '“That’s Arthur’s memory of that night. Ada’s ship, and Ilse’s beside it.”',
  '“This is Betty’s memory. Two of the ships that got turned away. They met something out here, and turned back again.”':
    '“Betty’s memory. Two ships that got turned away. Something turned them back.”',
  '“This one’s Walter’s. A Drift fleet comes to a shut gate. So off they go, to look for one that isn’t.”':
    '“Walter’s memory. A Drift fleet, looking for a gate that isn’t shut.”',
  '“This is what Ernest saw. The breakers going out, one after another. And every gate they got to went dark.”':
    '“Ernest saw this. The breakers going out, and gate after gate dark.”',
  '“Hilda’s memory. The day the Varo convoy left: Cyrite from this factory, a government escort, and the swarm right behind them.”':
    '“Hilda’s memory. The Varo convoy leaving, and the swarm right behind it.”',
  '“Florence kept this one. The last ship out that night was us, Juno. Me and Ada, running past the lights, and every gate shutting behind us.”':
    '“Florence’s memory. That’s us, Juno. Me and Ada, the last ship out.”',
  // ── the long runs between places (content/travel.ts) ──
  '“Bit of a trek, this one. Dad used to say Halden’s Reach was made for people who like their own company.”':
    '“Bit of a trek, this one. Dad said it suits loners.”',
  '“See the lights on that freighter? They’re for Varo. Every new ship has to have them. They were meant for mourning. These days they just mean do as you’re told.”':
    '“Those lights are for Varo. Really they mean do as you’re told.”',
  '“Ilse’s been out at that hospice twenty-five years, and she’s never once asked where a ship’s been. If she asks about yours, she’s got a reason.”':
    '“Ilse never asks where a ship’s been. If she does, answer her.”',
  '“Ada flew through here the year after the gates shut. She counted the burned rigs out loud. I asked her why. She said somebody ought to.”':
    '“Ada counted the burned rigs out loud. Somebody ought to, she said.”',
  '“Ada came out here once, the year after. She wouldn’t say why. She came back quiet and drew circles on everything for a week.”':
    '“Ada came here once. Drew circles on everything for a week after.”',
  '“Ada only came through here once, the night the gates shut, and she didn’t stop. I think she was scared of what the old factory would say.”':
    '“Ada never stopped here. I think that old factory frightened her.”',
  '“Ada and I came out this way the night the gates shut. I don’t remember the lights. I remember her hands shaking.”':
    '“Ada and I flew this way, that night. Her hands were shaking.”',
  // ── ADA-1's own long lines (content/script/core.ts, legs.ts) ──
  '“Ada had a partner on watch, the night the gates shut. Ilse Marrow. If she’s still with us, Juno, she’ll be at Halden’s Reach. She’ll know what really happened.”':
    '“Ada worked with Ilse Marrow. Find her at Halden’s Reach, Juno.”',
  '“L. C. Ada only ever said they were good with people. She didn’t mean it nicely. I never found out who it was. Somebody further out must know.”':
    '“L. C.? Ada never told me who. Somebody further out must know.”',
  '“No Sam out here, Juno. Just me. I’d been on my own five years before you turned up, so I’m a bit rusty at company. Bear with me.”':
    '“No Sam out here. Just me. I’m a bit rusty at company.”',
  '“It’s a ring, Juno. All the way round the core. That’s not a wall to keep the Thren out. That’s a fence.”':
    '“It’s a ring round the core. That’s no wall. It’s a fence.”',
  '“I helped her write those lessons. We thought it was for repairs. We were very good at it. That’s the worst part.”':
    '“I helped her write those lessons. We thought it was for repairs.”',
  '“This Sentinel sings when it wakes up, Juno. Lovely voice. But the Thren’ll hear it. Go slow, and I’ll keep it quiet.”':
    '“This one sings when it wakes, and the Thren can hear. Careful.”',
  '“That’s the Kestrel, Juno. The ore train Calloway told us about. One of the carriages has still got air in it.”':
    '“That’s the ore train Calloway meant. One carriage still has air.”',
  '“No warships means no warships. Even one that’s guarding somebody. The Promise was never kind, Juno. It was fair. It’s not the same thing.”':
    '“No warships means none. The Promise was never kind. It was fair.”',
  '“See that dead Sentinel, over at Palecairn? Something on it’s still talking. Two somethings. I think we should go and say hello.”':
    '“That dead Sentinel at Palecairn? Something on it’s talking. Two somethings.”',
  '“They’re all listening, Juno, right back to Maud. Wake the one by the Toll, and they’ll all push with you.”':
    '“They’re all listening, right back to Maud. Wake this one, Juno.”',
  '“Ada was scared of what the First Sentinel would ask her. I’m not. I think we’ve got an answer for it.”':
    '“Ada was scared of its question. I’m not. We’ve got an answer.”',
};

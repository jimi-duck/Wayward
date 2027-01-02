# The Expanse

What happens after the story. Owner, 1 December 2026: "I dislike ending. I
should be able to keep the ship... a super open world map where you can
explore, a few supply hubs, natural features, interesting things, a number of
enemies attacking constantly, with respite to supply and upgrade."

## How a player gets there

At the Threshold the file is worth something (one of the four endings, all
unchanged). The epilogue now has two ways on: **Fly on · the Expanse** (the
default: Enter, Space, `F`, controller A) and **End the journey here** (the old
way: the notice, then a new journey). Flying on writes the ending into the
Archive and keeps the ship, the hold, the build and the flags. The save keeps
`Journey.expanse` (sector, raids broken, wrecks, hubs found); it adds an
optional field and needs no version bump. `?expanse` (or `?expanse=3`) opens a
finished journey in the Expanse, for review.

## A sector (`sim/expanse.ts`, `content/expanse.ts`)

- One wide sortie, `SECTOR_LANE` 5,600 units (more than twice a story system).
  The Jump Gate at the far end leads to the next sector; there is no checkpoint,
  no story card, no chance card and no pursuit clock (the sortie is `quiet`).
- **Three supply hubs**, each its own depot with the usual damping field: one
  harbour near the start, one deep and off the line, one near the gate. Each
  docks like any port (jump fluid, supplies, the whole refit bay); the nearest
  hub is `Breakout.port`. Far hubs show on the scope once found, or inside
  1,500 units.
- **Natural features**: three broad expanses and 7 to 10 wild features dealt
  from the sector's seed (`layExpanse`), never on the start, the gate or a hub,
  at most two hazards.
- **Raids** (`Raids`): the first at 30 s, then every `raidGap` seconds (46 minus
  2.5 a sector minus 0.7 a raid, never under 22). A raid spends a budget
  (`2 + sector + n/2`) on hulls the sector knows (scouts and strike fighters,
  then cruisers, hunters, plasma cruisers, enforcers, interdictors from
  sector 6). It comes from a random bearing, 150 to 190 units out. No raid
  while the ship is within 380 units of a hub, and the clock waits 12 s after
  she leaves; nothing stacks past 10 hostile hulls. A raid with half its hulls
  shot down is **broken** and pays Cyrite and score; one she outflies is "lost
  her" and pays nothing.
- **Job postings** (2 January 2027): a board at every hub with two notes on it, six to a sector, all eleven jobs within
  two sectors. One at a time, 5.6 to 9 km from the hub. While one is on no raid comes, and two of them keep the raiders
  off for a while after ([MISSIONS.md](MISSIONS.md) "Job postings").
- **Wrecks never end it.** A hub tug tows her back to the sector's start for
  half the Cyrite and supplies; hardcore too.
- **Threat** is the Threshold's depth (8) in sector 1, plus 0.5 a sector to 14.

## Not done, on purpose

No new story, no new enemy types and no reward beyond Cyrite and score: the
loop is mine, raid, resupply, refit, a job if she fancies one, jump on. Ideas for
later: named sites with their own rewards, an Expanse best in the Archive.

Balance: [BALANCE-EXPANSE.md](BALANCE-EXPANSE.md), from `npm run pilot:expanse`.

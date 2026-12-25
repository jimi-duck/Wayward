# Online

The title's **Online** row (25 December 2026) opens a card for each online mode, then two ways in, the same for every
mode. The owner's rule: people meet either by sending a link or by both joining at the same time, so the screen offers
exactly those two and as few words as possible.

- **Cards.** Duel and Race side by side: picture (`src/art/online/duel|race`), name, and a line. The Duel's line is the
  pilots in Duels now (`/api/duel/battles`, bots not counted), asked every 6 s while the cards are up; Race's says
  "Four tracks" (race rooms are not listed). Race opened on 25 December 2026, after the owner's first look.
- **Play now**: `?duel&quick&mode=duel` joins a Duel someone is waiting in, else opens one and waits (the bot fills in).
  For Race, `?race&quick&online` asks the eight open race rooms (`quick1` to `quick8`) how many are in each and joins
  the first with someone waiting, else the first empty one; in the lobby, Race now races the bots at once and whoever
  joins races the next one. The other pilot there is "your rival", not "your friend".
- **Invite a friend**: the title makes the Duel's id (`src/duel/link.ts`), shares the link (share sheet on phones,
  clipboard on desktop), then opens `?duel&b=<id>&enter&mode=duel`. The friend's link is that same address, so it drops
  them straight into the Duel, not onto a list. The in-match "Share this duel" sends the same kind of link. Race does
  the same with a race room: the friend's link is `?race&r=<id>`, yours `?race&r=<id>&online`.
- From Online the Duel page shows no ids or "share from the menu" lines; waiting reads "Waiting for your opponent".
- **Back.** Leaving the Duel's page, or a race room entered from Online, returns to `?online`, which opens the Online
  screen again.
- **Gate War** stays off the menu (`?duel` still lists it, and offline practice lives there).
- **Backdrop.** `src/art/online/backdrop` (1920×1080) replaces the title art while the Online screen is up.

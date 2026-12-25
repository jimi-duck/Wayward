# Online

The title's **Online** row (25 December 2026) opens a card for each online mode, then the same three ways in for every mode.

- **Cards.** Duel and Race side by side, each with its picture (`src/art/online/duel|race`), one line and a live count.
  The Duel's count is the pilots in Duels now (`/api/duel/battles`, bots not counted), asked every 6 s while the cards
  are up. Race shows "Coming soon" until its first track is in: flip `ONLINE_READY.race` in `src/ui/online.ts`.
- **Ways in.** Quick match, Invite a friend, Practise vs bots. Each opens the Duel's own page (`src/duel/app.ts`):
  - Quick match: `?duel&quick&mode=duel` joins a Duel someone is waiting in, else opens a new one (the bot flies until someone joins).
  - Invite a friend: the title makes the Duel's id (`src/duel/link.ts`), shares the link (share sheet on phones, clipboard on
    desktop), then opens `?duel&b=<id>&enter&mode=duel`. The friend's link lands on the Duel list with that Duel first.
  - Practise vs bots: `?duel&practice&mode=duel`, offline.
- **Back.** Leaving the Duel's page returns to `?online`, which opens the Online screen again.
- **Gate War** stays off the menu (`?duel` still lists it).
- **Backdrop.** `src/art/online/backdrop` (1920×1080) replaces the title art while the Online screen is up.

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

## On the way in (2026-12-26)

The Duel and the Race are their own pages, and the title is plain HTML, so it used to show again while the next page
loaded. Owner: use the loading state instead. `public/early.js` (in the head, before the first paint) marks a `?duel` or
`?race` page `st-away`: the title stays hidden and the start-up screen shows "Joining the duel" or "Joining the race" with
an indeterminate shimmer (no percentage, no tip) until the mode's app replaces `#app`. Play now and Invite a friend put the
same screen up the moment they leave the title (`__stAway`), and coming back with the browser's Back takes it down.

## Off the live menu for now (2026-12-26)

Owner: hide Online on the live version for now. `#m-online` is hidden in `index.html`; `public/early.js` shows it on
any other host (Cloudflare previews, local builds) and on the live site only with `?online` (the way back from a duel
or race). The Duel and Race pages still open from a link.

## Two ways in, and the controls (2026-12-26)

Owner: two options, play against the computer or share a link that makes a match; and both games must show their
controls. The way-in step is now **Play the computer** (Duel: `?duel&practice&mode=duel`, straight into a duel with the
bot; Race: `?race&online`, the race's menu to pick a track and ship, then three laps against bots, its Race a friend button
left out) and **Share a link** (as Invite a friend was). Play now's addresses (`duelPage.quick`, `racePage.quick`) stay for
links. The controls are one card (`src/ui/ctlcard.ts`): keys or the phone's buttons, a row each. It floats bottom right
while a Duel ship is picked and the round counts in, and on the Race's menu, room and lights; the Duel's fight menu and the
Race's pause card list them too. It never shows over the flight.

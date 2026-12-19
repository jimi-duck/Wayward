# Autopilot report

`npm run pilot:autopilot`: 120 seeded runs a course, flown through the ship's own flight model (tools/autopilot.pilot.ts).
Slow is the time against a straight run at top speed. Contacts are touches of rock or hull a run; hit runs, the share with any.
Wobble is helm reversals a second. Laps (90th centile) is how much she turned, in whole turns. Overshoot (90th) is how far past a stop she sailed, units.

| Course | Reached | Time | Slow | Contacts | Hit runs | Wobble | Laps | Overshoot |
|---|---|---|---|---|---|---|---|---|
| Open space, gate anywhere | 100% | 13.4 s | 1.05x | 0.00 | 0% | 0.01 | 0.58 | 0.0 |
| Open space, at speed, gate behind | 100% | 11.7 s | 1.14x | 0.00 | 0% | 0.01 | 0.63 | 0.0 |
| Stop at a place | 100% | 9.6 s | 1.25x | 0.00 | 0% | 0.01 | 0.52 | 0.0 |
| Rock field to the gate | 100% | 14.0 s | 1.09x | 0.00 | 0% | 0.16 | 0.91 | 0.0 |
| Dense rock field | 100% | 12.9 s | 1.12x | 0.00 | 0% | 0.13 | 0.78 | 0.0 |
| Big rock dead ahead | 100% | 10.6 s | 1.03x | 0.00 | 0% | 0.03 | 0.32 | 0.0 |
| Stop in a rock field | 100% | 11.5 s | 1.28x | 0.00 | 0% | 0.20 | 0.87 | 0.0 |
| Thick field all round | 100% | 13.8 s | 1.20x | 0.00 | 0% | 0.39 | 1.87 | 0.0 |
| Hulls crossing | 100% | 13.2 s | 1.03x | 0.02 | 2% | 0.09 | 0.48 | 0.0 |

## Under a cut scene (19 December 2026)

While a camera cut scene plays (the way out of a jump and the arrival's shot, the rename's arc; not the short turn to a gate or Sentinel waking, where the helm stays hers),
`World.cinematic` is set by main.ts from `Sector.cutScene` and the autopilot flies her toward the objective, so she is never
left sitting still in a fight while the camera looks away. The helm waits until the shot ends (the guns stay hers); then it
hands back, unless she had switched it on herself. An open gate as the objective is flown through. Headless pilots never set it.

## Before (12 December 2026)

The same courses flown by the first autopilot (#776), which pointed the nose at the goal and let each rock ahead shove the course
sideways. In a field the shoves fought each other and she span on the spot, scraping rock.

| Course | Reached | Time | Slow | Contacts | Hit runs | Wobble | Laps | Overshoot |
|---|---|---|---|---|---|---|---|---|
| Open space, gate anywhere | 100% | 13.3 s | 1.04x | 0.00 | 0% | 0.00 | 0.51 | 0.0 |
| Open space, at speed, gate behind | 100% | 11.6 s | 1.13x | 0.00 | 0% | 0.00 | 0.53 | 0.0 |
| Stop at a place | 100% | 9.1 s | 1.19x | 0.00 | 0% | 0.00 | 0.51 | 0.0 |
| Rock field to the gate | 93% | 49.1 s | 3.84x | 0.98 | 55% | 1.01 | 28.60 | 0.0 |
| Dense rock field | 52% | 67.5 s | 5.87x | 1.27 | 68% | 0.96 | 34.00 | 0.0 |
| Big rock dead ahead | 100% | 11.4 s | 1.12x | 0.00 | 0% | 0.05 | 0.35 | 0.0 |
| Stop in a rock field | 97% | 46.8 s | 5.23x | 1.07 | 58% | 0.98 | 25.93 | 0.0 |
| Thick field all round | 39% | 27.0 s | 2.35x | 0.99 | 33% | 0.85 | 36.89 | 0.0 |
| Hulls crossing | 100% | 16.0 s | 1.25x | 0.18 | 18% | 0.35 | 1.72 | 0.0 |

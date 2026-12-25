# Artwork

Pictures made outside the game live here, one file per slot:
`src/art/<folder>/<id>.webp` (`.avif`, `.png` and `.jpg` also work). The build
finds them on its own; a picture that is not there leaves the screen as it was.

| Folder | Ids | Size | Shown in |
| --- | --- | --- | --- |
| `captains/` | `vance`, `calloway`, `vance-scarred`, … | 640×800 | comms call |
| `contacts/` | `story_sam`, `foreman`, … | 640×800 | comms call |
| `emblems/` | `custody`, `gutter`, … | 256×256, white on transparent | comms call |
| `ships/` | `lancer`, `picket`, … | 960×480, on black | comms call (the read) |
| `places/` | `kellern`, `gutter`, `netted`, … | 1280×320 | port |
| `endings/` | `broadcast`, `vanish`, … | 1280×720 | the Threshold, Archive |
| `sightings/` | `saw_thren`, … | 800×600 | Archive |
| `file/` | `frag_order`, … | 800×600 | Archive |
| `regions/` | `reach`, `hollows`, … | 1280×480 | not drawn yet |
| `fleet/` | `capital-vance`, `tanker`, `wayward-rig`, … | 960×480, on black | not drawn yet |
| `jobs/` | `sc_toll`, `sc_wire`, … | 960×1440 (2:3; older ones 1280×720, cropped to fit) | job offer card (the picture, full height down its right side) |
| `phenomena/` | `veil`, `well`, … | 800×600 | not drawn yet |
| `gates/` | `reach`, `breaker-yards`, … | 1280×720 | not drawn yet |
| `planets/` | `rocky`, `ice`, `gas`, `dead` | 1280×720 | not drawn yet |
| `debrief/` | `castoff`, `limping`, `adrift`, `lost`, `breach` | 1280×720 | castoff behind an escaped run, breach behind a breached run, limping at a port, adrift and lost behind the wreck screen (adrift, lost and breach at 1920×1080: they fill the screen) |
| `baybanners/` | one per refit bay tab | 1280×720 | drawn, shown behind the ship |
| `expanse/` | `supply`, `haven`, `market` | 1280×720 | port banner of an Expanse hub |
| `specs/` | the bay's 24 specialisations and 5 techs (`ph_cone`, `tech_gutter`, …) | 1280×720 | drawn, shown in the inspector |
| `online/` | `duel`, `race`, `backdrop` | 1280×720 (backdrop 1920×1080) | the title's Online screen: a card each, and the backdrop |

The full list, with a prompt for each, is `docs/art/briefs.md`
(`npm run art:brief` rewrites it). The plan, the workflow and the style rules are
[docs/ART-SLOTS.md](../../docs/ART-SLOTS.md). `npm run art:prep -- <folder>`
crops, resizes and converts raw generator output into these files.
`npm test` fails on a file whose name the game does not use.

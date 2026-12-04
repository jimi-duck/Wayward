import { ARMS } from './arms';
import { CARDS } from './cards';
import { COPY } from './copy';
import { COURSE } from './course';
import { BRIEFS } from './briefs';
import { ECONOMY } from './economy';
import { MISSIONS } from './missions';
import { POSTJUMP } from './postjump';
import { REACH_DE } from './reach';
import { REWRITE } from './rewrite';
import { ROAD } from './road';
import { SCENES } from './scenes';
import { SIGNALS } from './signals';
import { SPACE } from './space';
import { STORY } from './story';
import { UI } from './ui';
import { VARIETY } from './variety';
import { WORLD } from './world';
import { OVERHAUL, OVERHAUL_KEEP } from './overhaul';
import { REWORK, REWORK_KEEP } from './rework';
import { DIRECTION } from './direction';
import { PLACES_DE } from './places';
import { LOG } from './log';
import { CORE } from './core';
import { SIGNS_DE } from './signs';
import { EXPANSE, EXPANSE_KEEP } from './expanse';
import { HUBS_DE } from './hubs';
import { NAV_DE } from './nav';

// ── German ────────────────────────────────────────────────────────────────
// English on the left, German on the right. Short and informal (du), like the
// English: say what to do, cut the rest. Split by where the text lives:
//   ui     · the HUD, the panels, the start card (src/ui, index.html, main.ts)
//   world  · the sim's lines, ship systems, upgrades, modules, places, regions
//   cards  · comms cards (content/cards.ts)
//   story  · captains, Calloway, the endings, unlocks
//   space  · the shared world's features and expanses (content/features.ts)
//   scenes · situations: their calls, goals and the Archive's sightings (content/situations.ts)
//   core   · ADA-1, the ship's Warden core: her cards, her lines and what the Wall says of her

export const DE: Record<string, string> = { ...UI, ...WORLD, ...SPACE, ...CARDS, ...STORY, ...SCENES, ...ECONOMY, ...MISSIONS, ...COPY, ...VARIETY, ...REWRITE, ...POSTJUMP, ...ROAD, ...COURSE, ...BRIEFS, ...REACH_DE, ...OVERHAUL, ...SIGNALS, ...REWORK, ...ARMS, ...DIRECTION, ...PLACES_DE, ...LOG, ...CORE, ...SIGNS_DE, ...EXPANSE, ...HUBS_DE, ...NAV_DE };

/** Names, the same in German: the ship, the people, the factions, the places. */
export const KEEP = new Set<string>([
  ...OVERHAUL_KEEP,
  ...REWORK_KEEP,
  ...EXPANSE_KEEP,
  'Wayward', 'Calloway', 'OB-7731-A', 'Drifter', 'Ironmaw', '1.0 km',
  // captains and their ships
  'Isla Vance', 'Hale Sorensen', 'Brennan Kade', 'Ashgrove', 'Quiet Pell', 'CCV Reprimand', 'CCV Due Process', 'Last Mercy',
  'Kind Regard', 'Silent Witness', 'Foundry Nine', 'Thren Hollow',
  // capital ships
  'Red Tithe', 'Butcher’s Due', 'CCV Diligence', 'CCV Vigilance', 'CCV Patience', 'CCV Temperance', 'Quiet Hand', 'Gentle Inquiry',
  // systems and ports
  'Halden’s Reach', 'Tollmere', 'Vesta', 'Ashgrove', 'Corrin Deep', 'Marlow', 'Sallow', 'Pell', 'Northfold', 'Dunmore', 'Kettle', 'Branford',
  'Oriel', 'Wick', 'Lantern', 'Hask', 'Sable Run', 'Greyhollow', 'Imbrie', 'Coldwater', 'Tamsin’s Rest', 'Hollis', 'Fallow', 'Quarry Nine',
  'Hester', 'Adam Brook', 'Ilse Marrow', 'Oren Lisle', 'Ines Duarte', 'Cerro', 'Kellern Fuel Dock', 'Kellern Claim Office', 'Frontier Supply Depot', 'Kellern Audit Dock', 'Dust Traders Exchange', 'Guild Hall', 'The Bent Nail',
  'Copperline', 'Tallyhouse', 'Miners’ Gap', 'Ringhold', 'Salvage Barge', 'Holdfast Stores', 'The Claim Hall', 'Free Dock', 'Claim Shack', 'Kellern Mining',
  // the made-up names a region deals (content/regions.ts NAME_PEOPLE, NAME_PLACES)
  'Hadley', 'Morgan', 'Kowalski', 'Amara', 'Okafor', 'Jansen', 'Ibarra', 'Lindqvist', 'Castell', 'Nakamura', 'Brandt', 'Quill',
  '’s Rest', 'Deep', 'Yard', 'Station', 'Reach', 'Mere', 'Fell', 'Watch',
  'Foundry Seven', 'Mother Lathe', 'Foundry Thirty', 'The Hesse Choir', 'Thren Lattice', 'Thren Bloom', 'Thren Knot',
]);

import type { FeatureId } from './features';

// ── the Expanse ───────────────────────────────────────────────────────────
// After the Threshold the story is over and the ship is not. The Expanse is
// what lies past the last lane: wide sectors of open space with a few supply
// hubs, natural features worth the detour, and raiders who keep coming. Rules
// in sim/expanse.ts; these are the rows.

/** Where the Wayward flies on from the Threshold. */
export const EXPANSE_NAME = 'The Expanse';

/** The sectors' names, in turn (then numbered). */
export const SECTORS = [
  'Quiet Reach', 'Ember Shoals', 'The Long Dark', 'Saint’s Wake', 'Marrow Deep', 'Glass Tide', 'The Hollow Crown', 'Far Anchor',
] as const;

/** Hubs: free ports the old charts never held. Three to a sector, drawn by the sector's seed. */
export const HUBS = [
  'Kestrel Rest', 'Lantern Quay', 'Marrow Dock', 'Tally Hold', 'Ashwick Yard', 'Orrin’s Anchor',
  'Pale Harbour', 'Greywater Depot', 'Salt Reach Port', 'Cinder Wharf', 'Hollow Light', 'Wren Station',
] as const;

/** Where the three hubs stand: a harbour near the start, one deep in the middle off the line, one near the gate on the other side. Fractions of the lane, and units off it. */
export const HUB_PLAN: ReadonlyArray<{ along: number; off: number }> = [
  { along: 0.1, off: 320 }, { along: 0.5, off: -950 }, { along: 0.86, off: 720 },
];

/** The sector's length: from the start to the gate on. Wide enough to get lost in. */
export const SECTOR_LANE = 5600;

/** The natural features a sector is dealt from, with what each is good for (content/features.ts has the rest). */
export const WILD: ReadonlyArray<{ id: FeatureId; hazard?: boolean }> = [
  { id: 'veil' }, { id: 'shroud' }, { id: 'seam' }, { id: 'works' }, { id: 'graveyard' }, { id: 'breakers' }, { id: 'relic' }, { id: 'lanterns' },
  { id: 'storm', hazard: true }, { id: 'well', hazard: true }, { id: 'static', hazard: true },
];

/** The raiders by the sector they first come in. */
export const RAIDERS: ReadonlyArray<{ variant: string; from: number; weight: number }> = [
  { variant: 'scout', from: 1, weight: 3 },
  { variant: 'raptor', from: 1, weight: 2 },
  { variant: 'lancer', from: 2, weight: 2 },
  { variant: 'stalker', from: 3, weight: 2 },
  { variant: 'warbird', from: 4, weight: 2 },
  { variant: 'enforcer', from: 5, weight: 1.5 },
  { variant: 'interdictor', from: 6, weight: 1 },
];

/** What the radio says as the raids go: the first time, when one is broken, and at a hub. */
export const RAID_FIRST = '“Raiders on the scope. They know the Wayward by now. Keep your guns warm.”';
export const RAID_BROKEN = [
  '“That’s the last of them, for now. Breathe.”',
  '“Raid broken. They’ll be back. Top up while you can.”',
  '“Clear. Nobody out here forgets a ship like this.”',
] as const;
export const HUB_WELCOME = [
  '“Clamps are free. Take your time. Nobody raids a hub.”',
  '“Hub’s open. Fluid, plates, supplies, the bay. Fly out when you’re ready.”',
  '“Come in slow. The field keeps the guns off us.”',
] as const;

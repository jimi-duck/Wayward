// ── the ship's papers ─────────────────────────────────────────────────────
// Where the Wayward's parts came from. A hauler kept running for twenty years
// is not all factory: some modules are Obedience spec, most are not, and the
// ship's own system knows it. Only a quarter of the web is stamped, and a
// module with no stamp is simply unremarkable. Pure flavour: no rule reads it.
// The words are on the stamps in the bay; sim/papers.ts picks what the
// registry line says.

export type Origin = 'oem' | 'salvaged' | 'field' | 'nonoem' | 'aftermarket' | 'repaired' | 'unknown' | 'property';

/** What the stamp says. */
export const STAMP: Record<Origin, string> = {
  oem: 'Obedience spec',
  salvaged: 'Salvaged',
  field: 'Field mod',
  nonoem: 'Non-OEM',
  aftermarket: 'Aftermarket',
  repaired: 'Repaired',
  unknown: 'Unknown origin',
  property: 'Continuance property',
};

/** Module id to where it came from. Anything not here has no stamp. */
export const ORIGIN: Readonly<Record<string, Origin>> = Object.freeze({
  // the hull: plates from other ships, a cutting head that has been welded back, a reactor rebuilt
  mk_hull: 'salvaged', cl_ram: 'repaired', df_repair: 'field', df_control: 'oem', cl_juggernaut: 'aftermarket', rx_core: 'repaired',
  // guns and ordnance: the stock fit, and what was bolted on beside it
  mk_guns: 'oem', ph_lance: 'field', ph_cone: 'field', tp_bay: 'oem', mn_layer: 'salvaged',
  // the drive: pods that are not the pods she left the yard with
  mk_drive: 'nonoem', mo_afterburner: 'nonoem', pl_vent: 'field',
  // defence and the rig
  mk_defence: 'oem', cl_arc: 'unknown', mk_rig: 'oem', ut_scanner: 'aftermarket',
  // the yard's quiet kit
  md_ghost: 'unknown',
});

/** The ship's own answer to a fit, shown in the voice line for a moment. */
export const LOG = {
  accepted: 'Module compatibility: accepted',
  offSpec: 'Component: not factory spec',
} as const;

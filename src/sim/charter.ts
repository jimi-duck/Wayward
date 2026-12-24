// ── the Charter ───────────────────────────────────────────────────────────
// The two classes (docs/CANON.md "The Charter"). Since the Severance a Jump
// Gate lets through only a ship that holds a Charter: the government, Custody,
// Kellern's board and their families. Everyone else is Bonded, a "contract
// resident" kept in the system they were born in. Juno is Bonded.
//
// In play the Charter is the gate pass and nothing else: the Sentinel checks
// for it, a Chartered convoy goes through in front of her, and the Bonded wait
// in the work lane (sim/scars.ts). It is yes or no, never a number, a bar or a
// price (tests/charter.test.ts holds that), and the Civic Score stays gone.

/** How the scope labels a ship crossing on a Charter while the gate is locked to her. */
export const CHARTER_TAG = {
  freighter: 'Government freighter · Chartered',
  escort: 'Custody escort · Chartered',
} as const;

/** How it labels the Bonded leaving once she opens a gate. */
export const BONDED_LEAVING = { hauler: 'Bonded hauler · leaving', barge: 'Bonded barge · leaving' } as const;

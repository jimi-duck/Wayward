// ── a battle's address, with nothing else attached ──
// The title's Online screen makes an invite link before the Duel's own code has loaded, so these two live apart from
// net.ts (which brings the room, the rollback and the ships with it).

/** A new battle's address: six letters and digits, no look-alikes. */
export function newBattleId(): string {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => abc[x % abc.length]).join('');
}
/** The link that brings someone straight to a battle. */
export const battleLink = (id: string): string => `${location.origin}${location.pathname}?duel&b=${id}`;

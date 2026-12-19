import { dmathFingerprint } from '../core/fingerprint';

/** The maths fingerprint on a plain page (?fingerprint): two devices that show the same code compute the same duel. */
export function showFingerprint(root: HTMLElement): void {
  const t0 = performance.now();
  const code = dmathFingerprint();
  const ms = Math.round(performance.now() - t0);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;gap:12px;text-align:center;'
    + 'background:var(--void);color:var(--ink);font:16px Barlow,system-ui,sans-serif;';
  const head = document.createElement('div');
  head.textContent = 'Maths fingerprint';
  head.style.cssText = 'letter-spacing:.12em;text-transform:uppercase;color:var(--ink-2);font-size:13px';
  const big = document.createElement('div');
  big.textContent = code;
  big.style.cssText = 'font:600 44px "Share Tech Mono",ui-monospace,monospace;color:var(--teal)';
  const note = document.createElement('div');
  note.textContent = `Same code on two devices, same duel. Worked out in ${ms} ms.`;
  note.style.cssText = 'color:var(--ink-2);font-size:14px';
  box.append(head, big, note);
  root.replaceChildren(box);
}

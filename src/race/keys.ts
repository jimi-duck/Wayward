// ── Race: the keys, and changing them (Settings) ───────────────────────────
// Each action holds up to two keys. A key belongs to one action at a time: giving it to another takes it from the first.
// Esc and P always pause (input/keyboard.ts PAUSE_KEYS), so they can't be given to anything else. docs/RACE.md "Front door".

import { PAUSE_KEYS } from '../input/keyboard';

export type KeyAction = 'left' | 'right' | 'accel' | 'brake' | 'drift' | 'boost' | 'item' | 'behind';
export const KEY_ACTIONS: readonly KeyAction[] = ['left', 'right', 'accel', 'brake', 'drift', 'boost', 'item', 'behind'];
export type KeyMap = Record<KeyAction, string[]>;

/** The plan's table: A and D or the arrows, S brakes, Shift drifts, E boosts, Space uses the item, Q looks behind. */
export const DEFAULT_KEYS: Readonly<KeyMap> = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  accel: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  drift: ['ShiftLeft', 'ShiftRight'],
  boost: ['KeyE'],
  item: ['Space', 'KeyF'],
  behind: ['KeyQ'],
};

/** What each action is called in Settings (English; shown through t()). */
export const KEY_LABEL: Record<KeyAction, string> = {
  left: 'Steer left', right: 'Steer right', accel: 'Accelerate', brake: 'Brake', drift: 'Drift', boost: 'Boost', item: 'Use item', behind: 'Look behind',
};

/** Keys nothing else can have: pause, and the ones the browser or the page needs. */
const RESERVED = new Set([...PAUSE_KEYS, 'Tab', 'MetaLeft', 'MetaRight', 'ContextMenu', 'F5', 'F11', 'F12']);
export const canBind = (code: string): boolean => code.length > 0 && !RESERVED.has(code);

export const freshKeys = (): KeyMap => Object.fromEntries(KEY_ACTIONS.map((a) => [a, [...DEFAULT_KEYS[a]]])) as KeyMap;

/** A kept map, tidied: every action present, only codes that may be bound, two at most, no key twice. */
export function cleanKeys(raw: unknown): KeyMap {
  const out = freshKeys();
  if (!raw || typeof raw !== 'object') return out;
  const seen = new Set<string>();
  for (const a of KEY_ACTIONS) {
    const list = (raw as Record<string, unknown>)[a];
    if (!Array.isArray(list)) { out[a] = []; continue; }
    out[a] = [];
    for (const c of list) {
      if (out[a].length >= 2 || typeof c !== 'string' || !canBind(c) || seen.has(c)) continue;
      out[a].push(c);
      seen.add(c);
    }
  }
  // an action left with no key at all gets its defaults back where they're free
  for (const a of KEY_ACTIONS) if (!out[a].length) out[a] = DEFAULT_KEYS[a].filter((c) => !seen.has(c)).slice(0, 2);
  return out;
}

/** `code` becomes the action's first key (its old first key moves second); any other action holding it lets it go. */
export function rebind(map: KeyMap, action: KeyAction, code: string): KeyMap {
  if (!canBind(code)) return map;
  const out = { ...map } as KeyMap;
  for (const a of KEY_ACTIONS) if (a !== action) out[a] = map[a].filter((c) => c !== code);
  out[action] = [code, ...map[action].filter((c) => c !== code)].slice(0, 2);
  return out;
}

export const heldAny = (map: KeyMap, action: KeyAction, held: ReadonlySet<string>): boolean => map[action].some((c) => held.has(c));

/** A key's name on a keycap: A, Space, Shift, ←. */
export function keyName(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `Num ${code.slice(6)}`;
  const named: Record<string, string> = {
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift',
    ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', AltLeft: 'Alt', AltRight: 'R Alt', Enter: 'Enter', Backspace: 'Backspace',
    CapsLock: 'Caps', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
    Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '\\',
  };
  return named[code] ?? code;
}

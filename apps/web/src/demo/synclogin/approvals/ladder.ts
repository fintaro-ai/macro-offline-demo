/**
 * SyncLogin's security ladder (demo tools only): every approval carries a
 * level, and each level asks for its own confirmation. Quick needs a tap,
 * Standard a press held down, Critical a longer hold, and each may also ask
 * for a sign-in method the person picks in Settings › SyncLogin. Friction
 * follows consequence; people who trust their agents lower the ladder.
 *
 * State lives in the page only: a reload starts from the defaults. It is a
 * module store, as other demo-layer state is (`demo/agent/fx`), because two
 * separate Settings tabs read it (SyncLogin sets the ladder, Approvals asks
 * for it) and no provider spans both; nothing outside the demo imports it.
 */
import { createStore } from 'solid-js/store';

export const LEVELS = ['quick', 'standard', 'critical'] as const;
export type Level = (typeof LEVELS)[number];

export const METHODS = [
  'tap',
  'email-link',
  'passkey',
  'face-id',
  'passkey-face-id',
  'security-key',
] as const;
export type Method = (typeof METHODS)[number];

/** How the confirm control is pressed: a tap, or held for this many ms. */
export type Gesture = { kind: 'tap' } | { kind: 'hold'; ms: number };

export const GESTURES: Record<Level, Gesture> = {
  quick: { kind: 'tap' },
  standard: { kind: 'hold', ms: 900 },
  critical: { kind: 'hold', ms: 1600 },
};

export const DEFAULT_LADDER: Record<Level, Method> = {
  quick: 'tap',
  standard: 'passkey',
  critical: 'passkey-face-id',
};

const [ladder, setLadder] = createStore<Record<Level, Method>>({
  ...DEFAULT_LADDER,
});

const [keys, setKeys] = createStore({ securityKey: false });

/** Whether a security key is registered in Settings › SyncLogin. */
export function hasSecurityKey(): boolean {
  return keys.securityKey;
}

/**
 * Registers or removes the security key. Removing it moves every level that
 * asked for the key back to its default.
 */
export function setSecurityKey(registered: boolean): void {
  setKeys('securityKey', registered);
  if (registered) return;
  for (const level of LEVELS) {
    if (ladder[level] === 'security-key')
      setLadder(level, DEFAULT_LADDER[level]);
  }
}

/** The method each level asks for, as picked in Settings › SyncLogin. */
export { ladder };

export function setLevelMethod(level: Level, method: Method): void {
  setLadder(level, method);
}

export function resetLadder(): void {
  setLadder({ ...DEFAULT_LADDER });
}

/** The methods a level can ask for: the security key only once one exists. */
export function availableMethods(): readonly Method[] {
  return METHODS.filter(
    (method) => method !== 'security-key' || keys.securityKey
  );
}

/** Whether confirming needs a step beyond the gesture (a key, a face, a mail). */
export function needsVerification(method: Method): boolean {
  return method !== 'tap';
}

/** Priority 1 is the most urgent; ties go to the higher level, then the older request. */
export type Rankable = {
  priority: 1 | 2 | 3 | 4 | 5;
  level: Level;
  requestedAt: Date;
};

export function compareApprovals(a: Rankable, b: Rankable): number {
  return (
    a.priority - b.priority ||
    LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) ||
    a.requestedAt.getTime() - b.requestedAt.getTime()
  );
}

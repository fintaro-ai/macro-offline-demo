/**
 * What an agent computer's desktop shows right now, by harness: read by the
 * agent chapter's assertions and by tests. Side-effect free, so reading it
 * never loads the screen.
 */
export type DesktopSnapshot = {
  fields: Record<string, string>;
  focused: string | null;
  orders: { number: string; item: string; note: string; byPerson: boolean }[];
  driving: boolean;
  viewers: number;
};

const SNAPSHOTS = new Map<string, () => DesktopSnapshot>();

export function publishDesktop(
  harnessId: string,
  read: (() => DesktopSnapshot) | undefined
): void {
  if (read) SNAPSHOTS.set(harnessId, read);
  else SNAPSHOTS.delete(harnessId);
}

/** The desktop of a harness whose screen is open, else `undefined`. */
export function desktopSnapshot(
  harnessId: string
): DesktopSnapshot | undefined {
  return SNAPSHOTS.get(harnessId)?.();
}

/** Any open desktop (the chapter does not know the hired agent's harness id). */
export function anyDesktopSnapshot(): DesktopSnapshot | undefined {
  const [first] = SNAPSHOTS.values();
  return first?.();
}

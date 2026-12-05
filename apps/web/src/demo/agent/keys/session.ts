/**
 * "Du bist dran": one practice session as plain data and pure steps. A
 * session asks for each lesson in turn; the person presses the shortcut
 * (right), presses something else (wrong, asked again) or skips. At the end
 * a summary counts what went well. Pure: no DOM, no storage (the progress
 * kept between visits is plain data, read and written by `practice.ts`).
 */

export type ItemStatus = 'open' | 'correct' | 'skipped';

export type SessionItem = {
  id: string;
  status: ItemStatus;
  /** Wrong presses before this item was answered or skipped. */
  wrong: number;
};

export type SessionPhase =
  /** Waiting for the person's press. */
  | 'asking'
  /** The right press just happened; the result stays on screen for a moment. */
  | 'answered'
  | 'finished';

export type Session = {
  items: SessionItem[];
  /** The item asked for, from 0. */
  index: number;
  phase: SessionPhase;
  /** The last wrong press (`cmd+j`) of the item asked for, for the feedback. */
  lastWrong: string | undefined;
};

/** After this many wrong presses in a row the answer is shown. */
export const HINT_AFTER_WRONG = 2;

export function startSession(ids: readonly string[]): Session {
  return {
    items: ids.map((id) => ({ id, status: 'open', wrong: 0 })),
    index: 0,
    phase: ids.length === 0 ? 'finished' : 'asking',
    lastWrong: undefined,
  };
}

/** The item being asked for, if the session is not over. */
export function currentItem(session: Session): SessionItem | undefined {
  return session.phase === 'finished'
    ? undefined
    : session.items[session.index];
}

function withCurrent(
  session: Session,
  change: (item: SessionItem) => SessionItem
): Session {
  return {
    ...session,
    items: session.items.map((item, index) =>
      index === session.index ? change(item) : item
    ),
  };
}

/** A press that is not the shortcut: counted, and named in the feedback. */
export function markWrong(session: Session, pressed: string): Session {
  if (session.phase !== 'asking') return session;
  return {
    ...withCurrent(session, (item) => ({ ...item, wrong: item.wrong + 1 })),
    lastWrong: pressed,
  };
}

/** The shortcut was pressed. The result shows until `advance`. */
export function markCorrect(session: Session): Session {
  if (session.phase !== 'asking') return session;
  return {
    ...withCurrent(session, (item) => ({ ...item, status: 'correct' })),
    phase: 'answered',
  };
}

/** Moves on to the next item, or ends the session. */
export function advance(session: Session): Session {
  if (session.phase === 'finished') return session;
  const next = session.index + 1;
  if (next >= session.items.length) {
    return { ...session, phase: 'finished', lastWrong: undefined };
  }
  return { ...session, index: next, phase: 'asking', lastWrong: undefined };
}

/** The person gave this one up: it counts as skipped and the next one comes. */
export function skip(session: Session): Session {
  if (session.phase !== 'asking') return session;
  return advance(
    withCurrent(session, (item) => ({ ...item, status: 'skipped' }))
  );
}

/** Whether the answer should show: after two wrong presses, or on request. */
export function hintShown(session: Session, requested: boolean): boolean {
  const item = currentItem(session);
  if (!item) return false;
  return requested || item.wrong >= HINT_AFTER_WRONG;
}

/** "3/12": the item being asked for, of all of them. */
export function progressOf(session: Session): { done: number; total: number } {
  const total = session.items.length;
  if (session.phase === 'finished') return { done: total, total };
  return { done: Math.min(session.index + 1, total), total };
}

export type Summary = {
  total: number;
  /** Pressed right, with or without earlier wrong presses. */
  correct: number;
  /** Right at the first press. */
  firstTry: number;
  skipped: number;
  wrongPresses: number;
  /** Ids of what was skipped or took more than one press: worth another go. */
  retry: string[];
};

export function summarize(session: Session): Summary {
  const correct = session.items.filter((item) => item.status === 'correct');
  const skipped = session.items.filter((item) => item.status === 'skipped');
  return {
    total: session.items.length,
    correct: correct.length,
    firstTry: correct.filter((item) => item.wrong === 0).length,
    skipped: skipped.length,
    wrongPresses: session.items.reduce((sum, item) => sum + item.wrong, 0),
    retry: session.items
      .filter((item) => item.status !== 'correct' || item.wrong > 0)
      .map((item) => item.id),
  };
}

/** What is kept in this browser between visits: only the lessons known by heart. */
export type Progress = {
  v: 1;
  /** Lessons pressed right at the first press in some session. */
  known: string[];
};

export const EMPTY_PROGRESS: Progress = { v: 1, known: [] };

/** A progress read back from storage; anything malformed is dropped. */
export function readProgress(
  value: unknown,
  validIds: readonly string[]
): Progress {
  if (typeof value !== 'object' || value === null) return EMPTY_PROGRESS;
  const entry = value as Record<string, unknown>;
  if (entry.v !== 1 || !Array.isArray(entry.known)) return EMPTY_PROGRESS;
  const known = entry.known.filter(
    (id): id is string => typeof id === 'string' && validIds.includes(id)
  );
  return { v: 1, known: [...new Set(known)] };
}

/** The progress after a finished session: a lesson known stays known. */
export function updateProgress(progress: Progress, session: Session): Progress {
  const learned = session.items
    .filter((item) => item.status === 'correct' && item.wrong === 0)
    .map((item) => item.id);
  return { v: 1, known: [...new Set([...progress.known, ...learned])] };
}

/**
 * The lessons a new session asks for: what is not known yet, or all of them
 * once everything is, or when `all` says so.
 */
export function sessionIds(
  lessonIds: readonly string[],
  progress: Progress,
  all: boolean
): string[] {
  if (all) return [...lessonIds];
  const open = lessonIds.filter((id) => !progress.known.includes(id));
  return open.length > 0 ? open : [...lessonIds];
}

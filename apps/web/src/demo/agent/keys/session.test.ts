import { describe, expect, it } from 'vitest';
import {
  advance,
  currentItem,
  EMPTY_PROGRESS,
  HINT_AFTER_WRONG,
  hintShown,
  markCorrect,
  markWrong,
  progressOf,
  readProgress,
  sessionIds,
  skip,
  startSession,
  summarize,
  updateProgress,
} from './session';

const IDS = ['a', 'b', 'c'];

describe('a practice session', () => {
  it('asks for the first lesson', () => {
    const session = startSession(IDS);
    expect(session.phase).toBe('asking');
    expect(currentItem(session)?.id).toBe('a');
    expect(progressOf(session)).toEqual({ done: 1, total: 3 });
  });

  it('is over at once without lessons', () => {
    const session = startSession([]);
    expect(session.phase).toBe('finished');
    expect(currentItem(session)).toBeUndefined();
  });

  it('shows the right press, then moves on', () => {
    const answered = markCorrect(startSession(IDS));
    expect(answered.phase).toBe('answered');
    expect(currentItem(answered)?.status).toBe('correct');

    const next = advance(answered);
    expect(next.phase).toBe('asking');
    expect(currentItem(next)?.id).toBe('b');
    expect(progressOf(next)).toEqual({ done: 2, total: 3 });
  });

  it('counts wrong presses and names the last one', () => {
    const session = markWrong(markWrong(startSession(IDS), 'x'), 'cmd+j');
    expect(currentItem(session)?.wrong).toBe(2);
    expect(session.lastWrong).toBe('cmd+j');
    expect(session.phase).toBe('asking');
  });

  it('forgets the wrong press when it moves on', () => {
    const next = advance(markCorrect(markWrong(startSession(IDS), 'x')));
    expect(next.lastWrong).toBeUndefined();
    expect(currentItem(next)?.wrong).toBe(0);
  });

  it('ignores presses once the answer is in', () => {
    const answered = markCorrect(startSession(IDS));
    expect(markWrong(answered, 'x')).toBe(answered);
    expect(markCorrect(answered)).toBe(answered);
    expect(skip(answered)).toBe(answered);
  });

  it('skips to the next lesson and counts it as skipped', () => {
    const session = skip(startSession(IDS));
    expect(currentItem(session)?.id).toBe('b');
    expect(session.items[0]?.status).toBe('skipped');
  });

  it('ends after the last lesson, answered or skipped', () => {
    let session = startSession(['a', 'b']);
    session = advance(markCorrect(session));
    session = skip(session);
    expect(session.phase).toBe('finished');
    expect(progressOf(session)).toEqual({ done: 2, total: 2 });
    expect(advance(session)).toBe(session);
  });

  it('shows the answer after two wrong presses or on request', () => {
    let session = startSession(IDS);
    expect(hintShown(session, false)).toBe(false);
    expect(hintShown(session, true)).toBe(true);
    for (let wrong = 0; wrong < HINT_AFTER_WRONG; wrong++) {
      session = markWrong(session, 'x');
    }
    expect(hintShown(session, false)).toBe(true);
    // The next lesson starts without the answer.
    expect(hintShown(advance(markCorrect(session)), false)).toBe(false);
  });

  it('sums up what went well and what to retry', () => {
    let session = startSession(['a', 'b', 'c', 'd']);
    session = advance(markCorrect(session)); // a: first try
    session = advance(markCorrect(markWrong(session, 'x'))); // b: second try
    session = skip(session); // c: skipped
    session = advance(markCorrect(session)); // d: first try

    expect(session.phase).toBe('finished');
    expect(summarize(session)).toEqual({
      total: 4,
      correct: 3,
      firstTry: 2,
      skipped: 1,
      wrongPresses: 1,
      retry: ['b', 'c'],
    });
  });
});

describe('the progress kept in the browser', () => {
  it('starts empty', () => {
    expect(readProgress(undefined, IDS)).toEqual(EMPTY_PROGRESS);
    expect(readProgress('x', IDS)).toEqual(EMPTY_PROGRESS);
    expect(readProgress({ v: 2, known: ['a'] }, IDS)).toEqual(EMPTY_PROGRESS);
  });

  it('keeps only lessons that exist, once', () => {
    expect(
      readProgress({ v: 1, known: ['a', 'a', 'zzz', 3, 'c'] }, IDS)
    ).toEqual({ v: 1, known: ['a', 'c'] });
  });

  it('learns what was pressed right at the first press', () => {
    let session = startSession(IDS);
    session = advance(markCorrect(session)); // a
    session = advance(markCorrect(markWrong(session, 'x'))); // b: needed two
    session = skip(session); // c

    expect(updateProgress(EMPTY_PROGRESS, session)).toEqual({
      v: 1,
      known: ['a'],
    });
  });

  it('never forgets what is known', () => {
    const session = skip(startSession(['a']));
    expect(updateProgress({ v: 1, known: ['a'] }, session).known).toEqual([
      'a',
    ]);
  });

  it('asks for what is not known yet, or everything once all is', () => {
    expect(sessionIds(IDS, { v: 1, known: ['a'] }, false)).toEqual(['b', 'c']);
    expect(sessionIds(IDS, { v: 1, known: IDS }, false)).toEqual(IDS);
    expect(sessionIds(IDS, { v: 1, known: ['a'] }, true)).toEqual(IDS);
  });
});

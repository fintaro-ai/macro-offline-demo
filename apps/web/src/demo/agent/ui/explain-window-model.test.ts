import { describe, expect, it } from 'vitest';
import type { SceneInfo } from '../runtime/agent';
import {
  appendLine,
  type CORNER_ORDER,
  cornerBox,
  currentSentence,
  explainSteps,
  initialView,
  MS_PER_WORD,
  PHONE_CORNERS,
  pickCorner,
  reduceView,
  spokenPart,
  TRANSCRIPT_LIMIT,
  type TranscriptLine,
  transcriptScrollTop,
} from './explain-window-model';

const SCENES: SceneInfo[] = [
  { id: 'a1', title: 'Open Home', chapterId: 'a', chapterTitle: 'Home' },
  { id: 'a2', title: 'Add a task', chapterId: 'a', chapterTitle: 'Home' },
  { id: 'a3', title: 'Finish it', chapterId: 'a', chapterTitle: 'Home' },
  { id: 'b1', title: 'Open Mail', chapterId: 'b', chapterTitle: 'Mail' },
];

describe('explainSteps', () => {
  it('ticks the steps before the current one and lists the rest', () => {
    expect(explainSteps(SCENES, 'a2')).toEqual([
      { id: 'a1', title: 'Open Home', state: 'done' },
      { id: 'a2', title: 'Add a task', state: 'current' },
      { id: 'a3', title: 'Finish it', state: 'next' },
    ]);
  });

  it('shows only the chapter that plays', () => {
    expect(explainSteps(SCENES, 'b1').map((step) => step.id)).toEqual(['b1']);
  });

  it('has nothing current before a scene plays', () => {
    const steps = explainSteps(
      SCENES.map(({ chapterId: _chapter, ...scene }) => scene),
      undefined
    );
    expect(steps.every((step) => step.state === 'next')).toBe(true);
  });
});

describe('appendLine', () => {
  it('adds lines of both speakers in order', () => {
    let lines: readonly TranscriptLine[] = [];
    lines = appendLine(lines, 'agent', 'Hello.');
    lines = appendLine(lines, 'visitor', ' Show me Mail ');
    expect(lines).toEqual([
      { id: 1, from: 'agent', text: 'Hello.' },
      { id: 2, from: 'visitor', text: 'Show me Mail' },
    ]);
  });

  it('does not repeat a line the same speaker just said, nor blanks', () => {
    const once = appendLine([], 'agent', 'Here is Home.');
    expect(appendLine(once, 'agent', 'Here is Home.')).toBe(once);
    expect(appendLine(once, 'agent', '   ')).toBe(once);
    expect(appendLine(once, 'visitor', 'Here is Home.')).toHaveLength(2);
  });

  it('keeps the newest lines', () => {
    let lines: readonly TranscriptLine[] = [];
    for (let index = 0; index < TRANSCRIPT_LIMIT + 5; index += 1)
      lines = appendLine(lines, 'agent', `Line ${index}`);
    expect(lines).toHaveLength(TRANSCRIPT_LIMIT);
    expect(lines[0].text).toBe('Line 5');
    expect(lines[lines.length - 1].id).toBe(TRANSCRIPT_LIMIT + 5);
  });
});

describe('spokenPart', () => {
  const text = 'This is the task list.';

  it('says one word more each beat', () => {
    expect(spokenPart(text, 0, 1, false)).toBe('This');
    expect(spokenPart(text, MS_PER_WORD, 1, false)).toBe('This is');
    expect(spokenPart(text, MS_PER_WORD * 10, 1, false)).toBe(text);
  });

  it('follows the run speed', () => {
    expect(spokenPart(text, MS_PER_WORD, 2, false)).toBe('This is the');
  });

  it('never says less than the first word', () => {
    expect(spokenPart(text, -5000, 1, false)).toBe('This');
  });

  it('shows the whole line under reduced motion', () => {
    expect(spokenPart(text, 0, 1, true)).toBe(text);
  });
});

describe('currentSentence', () => {
  it('keeps the last sentence for the folded phone card', () => {
    expect(currentSentence('Here is Home. Now we add a task!')).toBe(
      'Now we add a task!'
    );
    expect(currentSentence('One sentence only.')).toBe('One sentence only.');
    expect(currentSentence('Done. ')).toBe('Done.');
  });
});

describe('the window view', () => {
  it('opens the transcript on desktop and folds the phone card', () => {
    expect(initialView(false)).toEqual({
      expanded: true,
      transcriptOpen: true,
      stepsOpen: false,
    });
    expect(initialView(true)).toEqual({
      expanded: false,
      transcriptOpen: true,
      stepsOpen: false,
    });
  });

  it('toggles each part on its own', () => {
    const phone = initialView(true);
    const opened = reduceView(phone, 'toggle-expanded');
    expect(opened.expanded).toBe(true);
    expect(reduceView(opened, 'toggle-steps').stepsOpen).toBe(true);
    expect(reduceView(opened, 'toggle-transcript')).toEqual({
      ...opened,
      transcriptOpen: false,
    });
  });
});

describe('pickCorner', () => {
  const viewport = { width: 1280, height: 800 };
  const size = { width: 320, height: 400 };
  const insets = { side: 16, top: 16, bottom: 16 };
  const at = (corner: (typeof CORNER_ORDER)[number]) =>
    cornerBox(corner, size, viewport, insets);

  it('starts bottom right, like the call player', () => {
    expect(at('bottom-right')).toEqual({
      left: 944,
      top: 384,
      width: 320,
      height: 400,
    });
    expect(pickCorner('bottom-right', size, viewport, [], insets)).toBe(
      'bottom-right'
    );
  });

  it('moves away from what the cursor points at', () => {
    const target = { left: 1000, top: 600, width: 120, height: 40 };
    expect(pickCorner('bottom-right', size, viewport, [target], insets)).toBe(
      'bottom-left'
    );
  });

  it('keeps clear of the target by a margin', () => {
    // 6px left of the window: inside the clearance, so it still moves.
    const target = { left: 900, top: 700, width: 38, height: 30 };
    expect(pickCorner('bottom-right', size, viewport, [target], insets)).toBe(
      'bottom-left'
    );
  });

  it('stays where it is while that corner is free', () => {
    const target = { left: 1000, top: 40, width: 120, height: 40 };
    expect(pickCorner('bottom-left', size, viewport, [target], insets)).toBe(
      'bottom-left'
    );
  });

  it('takes the corner that covers least when none is free', () => {
    const avoid = [
      { left: 0, top: 0, width: 1280, height: 300 },
      { left: 0, top: 500, width: 1280, height: 300 },
      { left: 1000, top: 300, width: 280, height: 200 },
    ];
    const corner = pickCorner('bottom-right', size, viewport, avoid, insets);
    expect(corner.endsWith('left')).toBe(true);
  });

  it('keeps the phone card above the dock', () => {
    const phone = { width: 390, height: 844 };
    const card = cornerBox('bottom-right', { width: 320, height: 120 }, phone, {
      side: 8,
      top: 12,
      bottom: 132,
    });
    expect(card.top + card.height).toBe(844 - 132);
  });
});

describe('the phone card', () => {
  const phone = { width: 390, height: 844 };
  const size = { width: 374, height: 120 };
  const insets = { side: 8, top: 12, bottom: 132 };

  it('sits above the dock while that covers nothing', () => {
    expect(
      pickCorner('bottom-right', size, phone, [], insets, PHONE_CORNERS)
    ).toBe('bottom-right');
  });

  it('moves to the top when it would cover what the agent works on', () => {
    const under = cornerBox('bottom-right', size, phone, insets);
    expect(
      pickCorner('bottom-right', size, phone, [under], insets, PHONE_CORNERS)
    ).toBe('top-right');
  });

  it('never takes a left corner: it spans the phone', () => {
    expect(PHONE_CORNERS.some((corner) => corner.endsWith('left'))).toBe(false);
  });
});

describe('transcriptScrollTop', () => {
  it('shows the newest line from its start while its spoken words fit', () => {
    expect(
      transcriptScrollTop({
        lineTop: 120,
        spokenBottom: 160,
        height: 80,
        rowHeight: 20,
      })
    ).toBe(120);
  });

  it('follows the spoken words in whole rows once they run past the bottom', () => {
    // Five rows spoken, four fit: one row scrolls out, none is cut.
    expect(
      transcriptScrollTop({
        lineTop: 120,
        spokenBottom: 220,
        height: 80,
        rowHeight: 20,
      })
    ).toBe(140);
    expect(
      transcriptScrollTop({
        lineTop: 120,
        spokenBottom: 215,
        height: 80,
        rowHeight: 20,
      })
    ).toBe(140);
  });
});

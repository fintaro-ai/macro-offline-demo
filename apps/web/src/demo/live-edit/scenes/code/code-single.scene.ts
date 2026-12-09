/**
 * One agent writes a small TypeScript module and its checks into the real
 * Code block, streaming line by line with syntax highlighting. It then "runs"
 * the file (a scripted result panel under the editor, never a real
 * execution), reads the two failures, selects the line that is wrong, types
 * the fix over it and runs again: all checks pass. The file is created in
 * Drive on the first run and put back to empty before every later one.
 */
import { registerLiveScene } from '../../registry';
import type { LiveScene } from '../../types';
import {
  BUGGY_COMPARE,
  FIXED_COMPARE,
  HEADER,
  PRICE,
  RUN_COMMAND,
  RUN_FAILED,
  RUN_FAILED_SUMMARY,
  RUN_PASSED,
  RUN_PASSED_SUMMARY,
  RUN_TITLE,
  rateLines,
  TESTS,
} from './discount-source';
import { CODE_SINGLE_FILE_ID } from './ids';
import {
  panelAdd,
  panelShow,
  pause,
  select,
  src,
  status,
  text,
  write,
} from './plan';

export const CODE_SINGLE: LiveScene = {
  id: 'code-single',
  kind: 'code',
  titleKey: 'demoLiveEdit.sceneCodeSingleTitle',
  descriptionKey: 'demoLiveEdit.sceneCodeSingleDescription',
  agents: [{ id: 'mara', name: 'Mara', color: 'blue', role: 'coder' }],
  parallel: false,
  file: {
    id: CODE_SINGLE_FILE_ID,
    fileType: 'ts',
    name: { de: 'rabatt', en: 'discount' },
    created: true,
    // A phone opens a file alone; the desktop in Drive, as the tour does.
    route: ({ touch }) =>
      touch
        ? `/code/${CODE_SINGLE_FILE_ID}`
        : `/drive/code/${CODE_SINGLE_FILE_ID}`,
  },
  timelines: [
    {
      agent: 'mara',
      steps: [
        status('liest die Aufgabe', 'reads the task'),
        pause(1400),

        status('schreibt die Rabattstufen', 'writes the discount tiers'),
        write(src(HEADER), 'stream'),
        pause(500),

        status('schreibt die Rabattfunktion', 'writes the discount function'),
        write(src(rateLines(BUGGY_COMPARE)), 'brisk', false),
        pause(500),

        status('schreibt die Preisfunktion', 'writes the price function'),
        write(src(PRICE), 'stream'),
        pause(500),

        status('schreibt die Prüfungen', 'writes the checks'),
        write(src(TESTS, false), 'stream'),
        pause(900),

        status('führt die Datei aus', 'runs the file'),
        panelShow(RUN_TITLE, 'running', [RUN_COMMAND]),
        pause(1300),
        panelAdd([...RUN_FAILED, RUN_FAILED_SUMMARY], 'failed'),
        pause(1800),

        status('sucht den Fehler', 'looks for the bug'),
        pause(900),
        select(BUGGY_COMPARE),
        pause(1300),
        status('behebt die Bedingung', 'fixes the condition'),
        write(text(FIXED_COMPARE, FIXED_COMPARE), 'brisk', false),
        pause(900),

        status('führt erneut aus', 'runs it again'),
        panelShow(RUN_TITLE, 'running', [RUN_COMMAND]),
        pause(1100),
        panelAdd([...RUN_PASSED, RUN_PASSED_SUMMARY], 'passed'),
        pause(2000),
        status('fertig', 'done'),
      ],
    },
  ],
};

registerLiveScene(CODE_SINGLE);

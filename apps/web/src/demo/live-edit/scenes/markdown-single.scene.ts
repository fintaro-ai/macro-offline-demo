/**
 * Proof scene: one agent writes a short meeting note into a new document,
 * typing live in the real Markdown editor. The note is created in Drive on
 * the first run and put back to its heading before every later one.
 */
import { ids } from '../../store/ids';
import { registerLiveScene } from '../registry';
import type { LiveScene } from '../types';

const FILE_ID = ids.uuid('live-edit:markdown-single');

export const MARKDOWN_SINGLE: LiveScene = {
  id: 'markdown-single',
  kind: 'markdown',
  titleKey: 'demoLiveEdit.sceneMarkdownSingleTitle',
  descriptionKey: 'demoLiveEdit.sceneMarkdownSingleDescription',
  agents: [{ id: 'mara', name: 'Mara', color: 'violet', role: 'writer' }],
  parallel: false,
  file: {
    id: FILE_ID,
    fileType: 'md',
    name: {
      de: 'Besprechungsnotiz – live geschrieben',
      en: 'Meeting note – written live',
    },
    created: true,
    // A phone opens a document alone; the desktop in Drive, as the tour does.
    route: ({ touch }) => (touch ? `/md/${FILE_ID}` : `/drive/md/${FILE_ID}`),
  },
  timelines: [
    {
      agent: 'mara',
      steps: [
        {
          kind: 'status',
          text: { de: 'liest die Unterlagen', en: 'reads the materials' },
        },
        { kind: 'wait', ms: 1400 },
        { kind: 'op', op: { kind: 'block', target: 'summary' } },
        {
          kind: 'status',
          text: {
            de: 'schreibt die Zusammenfassung',
            en: 'writes the summary',
          },
        },
        {
          kind: 'type',
          target: 'summary',
          text: {
            de: 'Das Team hat den Ablauf des Kundenworkshops abgestimmt. Im Mittelpunkt stehen ein klarer Zeitplan und feste Zuständigkeiten.',
            en: 'The team agreed on the schedule for the customer workshop. A clear timeline and fixed responsibilities come first.',
          },
        },
        { kind: 'wait', ms: 900 },
        {
          kind: 'status',
          text: {
            de: 'sammelt die nächsten Schritte',
            en: 'collects the next steps',
          },
        },
        { kind: 'op', op: { kind: 'block', target: 'step-1', prefix: '- ' } },
        {
          kind: 'type',
          target: 'step-1',
          pace: 'brisk',
          text: {
            de: 'Agenda bis Freitag an alle Teilnehmenden senden',
            en: 'Send the agenda to all participants by Friday',
          },
        },
        { kind: 'wait', ms: 500 },
        { kind: 'op', op: { kind: 'block', target: 'step-2', prefix: '- ' } },
        {
          kind: 'type',
          target: 'step-2',
          pace: 'brisk',
          text: {
            de: 'Raum und Technik für den Workshop reservieren',
            en: 'Book the room and equipment for the workshop',
          },
        },
        { kind: 'wait', ms: 500 },
        { kind: 'op', op: { kind: 'block', target: 'step-3', prefix: '- ' } },
        {
          kind: 'type',
          target: 'step-3',
          pace: 'brisk',
          text: {
            de: 'Offene Fragen im Team-Kanal klären',
            en: 'Settle open questions in the team channel',
          },
        },
        { kind: 'wait', ms: 700 },
        { kind: 'op', op: { kind: 'block', target: 'closing' } },
        {
          kind: 'type',
          target: 'closing',
          text: {
            de: 'Nächste Abstimmung: kommende Woche, gleiche Runde.',
            en: 'Next check-in: next week, same group.',
          },
        },
        { kind: 'wait', ms: 600 },
      ],
    },
  ],
};

registerLiveScene(MARKDOWN_SINGLE);

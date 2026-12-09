/**
 * One agent writes a project brief into a new note, typing live in the real
 * Markdown editor: headings, a paragraph, bullets, a table typed cell by
 * cell, and a checklist whose first items it ticks off. The editor's own
 * word count follows along. The note is created in Drive on the first run and
 * put back to its heading before every later one.
 */
import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene } from '../../types';
import {
  block,
  heading,
  list,
  paragraph,
  pause,
  status,
  table,
  text,
  tick,
  type,
} from './plan';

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
      de: 'Projektbrief – Kundenportal',
      en: 'Project brief – customer portal',
    },
    created: true,
    // A phone opens a document alone; the desktop in Drive, as the tour does.
    route: ({ touch }) => (touch ? `/md/${FILE_ID}` : `/drive/md/${FILE_ID}`),
  },
  timelines: [
    {
      agent: 'mara',
      steps: [
        status('liest die Unterlagen', 'reads the materials'),
        pause(1500),

        status('schreibt das Ziel', 'writes the goal'),
        ...heading('goal-h', text('Ziel', 'Goal')),
        ...paragraph(
          'goal',
          text(
            'Das Kundenportal bündelt Rechnungen, Verträge und Nachrichten an einem Ort. Bis Ende des Quartals soll die erste Version für Pilotkunden online sein.',
            'The customer portal brings invoices, contracts and messages together in one place. By the end of the quarter the first version should be online for pilot customers.'
          )
        ),

        status('sammelt den Umfang', 'collects the scope'),
        ...heading('scope-h', text('Umfang', 'Scope')),
        ...list('scope', '- ', [
          text(
            'Rechnungen einsehen und herunterladen',
            'View and download invoices'
          ),
          text('Verträge digital unterschreiben', 'Sign contracts digitally'),
          text(
            'Nachrichten an das Betreuungsteam senden',
            'Send messages to the support team'
          ),
        ]),
        pause(500),

        status('baut den Zeitplan', 'builds the schedule'),
        ...heading('plan-h', text('Zeitplan', 'Schedule')),
        ...table('plan', [
          [
            text('Phase', 'Phase'),
            text('Zeitraum', 'Period'),
            text('Verantwortlich', 'Owner'),
          ],
          [
            text('Konzept', 'Concept'),
            text('Oktober', 'October'),
            text('Produkt', 'Product'),
          ],
          [
            text('Umsetzung', 'Build'),
            text('November', 'November'),
            text('Entwicklung', 'Engineering'),
          ],
          [
            text('Pilotbetrieb', 'Pilot'),
            text('Dezember', 'December'),
            text('Kundenbetreuung', 'Customer care'),
          ],
        ]),
        pause(600),

        status('legt die nächsten Schritte an', 'sets up the next steps'),
        ...heading('next-h', text('Nächste Schritte', 'Next steps')),
        ...list('next', '- [ ] ', [
          text('Pilotkunden auswählen', 'Choose pilot customers'),
          text('Testkonten einrichten', 'Set up test accounts'),
          text('Schulung vorbereiten', 'Prepare the training'),
          text('Rückmeldungen sammeln', 'Collect feedback'),
        ]),
        pause(700),

        status('hakt Erledigtes ab', 'ticks off what is done'),
        tick('next', 0),
        pause(900),
        tick('next', 1),
        pause(900),

        block('closing', ''),
        type(
          'closing',
          text(
            'Nächste Abstimmung: kommende Woche, gleiche Runde.',
            'Next check-in: next week, same group.'
          )
        ),
        pause(800),
      ],
    },
  ],
};

registerLiveScene(MARKDOWN_SINGLE);

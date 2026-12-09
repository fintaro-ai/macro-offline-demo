/**
 * One agent writes while another reviews. The note starts as a rough draft
 * announcement; Jonas goes through it and suggests better phrases: he selects
 * a phrase, strikes it through and types the replacement right behind it, the
 * way a tracked change reads (the editor has no suggestion mode of its own),
 * and at the end takes his suggestions over. Meanwhile Mara adds a new section
 * below the draft. They never touch the same block, so the room merges both.
 */
import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene } from '../../types';
import {
  accept,
  heading,
  list,
  paragraph,
  pause,
  status,
  suggest,
  text,
} from './plan';

const FILE_ID = ids.uuid('live-edit:markdown-review');

/** The draft: seed blocks 1 to 3 (block 0 is the title). */
export const DRAFT = text(
  '# Ankündigung – Kundenportal (Entwurf)\n\nWir freuen uns sehr, ab sofort ein ganz neues Kundenportal anzubieten, das sehr viele Dinge einfacher macht.\n\nDort können Kunden Rechnungen ansehen, Verträge unterschreiben und mit uns chatten, und das alles an einem Ort.\n\nDas Portal ist irgendwie schneller als die alte Lösung und wurde in den letzten Monaten von unserem Team gebaut.',
  '# Announcement – customer portal (draft)\n\nWe are very happy to now offer a completely new customer portal that makes a lot of things much easier.\n\nThere, customers can view invoices, sign contracts and chat with us, and all of that in one place.\n\nThe portal is somehow faster than the old solution and was built by our team over the last few months.'
);

/** What Jonas suggests: the phrase in the draft and what replaces it, per paragraph. */
export const SUGGESTIONS = [
  {
    target: 'seed:1',
    edits: [
      {
        find: text('ganz neues', 'completely new'),
        replacement: text('neues', 'new'),
      },
      {
        find: text(
          'sehr viele Dinge einfacher macht',
          'a lot of things much easier'
        ),
        replacement: text(
          'den Alltag spürbar erleichtert',
          'everyday work noticeably easier'
        ),
      },
    ],
  },
  {
    target: 'seed:2',
    edits: [
      {
        find: text('mit uns chatten', 'chat with us'),
        replacement: text('direkt mit uns schreiben', 'message us directly'),
      },
      {
        find: text(
          'und das alles an einem Ort',
          'and all of that in one place'
        ),
        replacement: text('alles an einem Ort', 'all in one place'),
      },
    ],
  },
  {
    target: 'seed:3',
    edits: [
      {
        find: text('irgendwie schneller', 'somehow faster'),
        replacement: text('spürbar schneller', 'noticeably faster'),
      },
      {
        find: text('gebaut', 'built'),
        replacement: text('entwickelt', 'developed'),
      },
    ],
  },
] as const;

export const MARKDOWN_REVIEW: LiveScene = {
  id: 'markdown-review',
  kind: 'markdown',
  titleKey: 'demoLiveEdit.sceneMarkdownReviewTitle',
  descriptionKey: 'demoLiveEdit.sceneMarkdownReviewDescription',
  agents: [
    { id: 'mara', name: 'Mara', color: 'violet', role: 'writer' },
    { id: 'jonas', name: 'Jonas', color: 'teal', role: 'reviewer' },
  ],
  parallel: true,
  minAgents: 2,
  file: {
    id: FILE_ID,
    fileType: 'md',
    name: {
      de: 'Ankündigung – Kundenportal (Entwurf)',
      en: 'Announcement – customer portal (draft)',
    },
    seed: DRAFT,
    created: true,
    route: ({ touch }) => (touch ? `/md/${FILE_ID}` : `/drive/md/${FILE_ID}`),
  },
  timelines: [
    {
      agent: 'mara',
      steps: [
        status('liest den Entwurf', 'reads the draft'),
        pause(2600),
        status('ergänzt den Ausblick', 'adds the outlook'),
        ...heading(
          'outlook-h',
          text('Wie es weitergeht', 'What comes next'),
          'seed:3'
        ),
        ...paragraph(
          'outlook',
          text(
            'Im Dezember startet der Pilot mit ausgewählten Kunden. Danach öffnen wir das Portal Schritt für Schritt für alle.',
            'The pilot starts in December with selected customers. After that we open the portal to everyone, step by step.'
          ),
          'outlook-h'
        ),
        ...list(
          'outlook-points',
          '- ',
          [
            text('Pilotstart im Dezember', 'Pilot starts in December'),
            text(
              'Mobile Ansicht im ersten Quartal',
              'Mobile view in the first quarter'
            ),
            text(
              'Allgemeine Freigabe im Frühjahr',
              'General release in spring'
            ),
            text(
              'Rechnungen als PDF herunterladen',
              'Download invoices as PDF'
            ),
            text('Benachrichtigungen per E-Mail', 'Notifications by email'),
          ],
          'outlook',
          900
        ),
        pause(1400),
        status('schreibt den Schluss', 'writes the closing'),
        ...paragraph(
          'closing',
          text(
            'Rückmeldungen nehmen wir während des Piloten laufend auf und bauen sie direkt in die nächsten Versionen ein. Wer mitmachen möchte, meldet sich einfach bei seinem Betreuungsteam.',
            'We collect feedback continuously during the pilot and build it straight into the next versions. Anyone who wants to take part can simply contact their account team.'
          ),
          'outlook-points'
        ),
        pause(800),
      ],
    },
    {
      agent: 'jonas',
      startDelayMs: 3200,
      steps: [
        status('liest den Entwurf', 'reads the draft'),
        pause(3200),
        status('schlägt Änderungen vor', 'suggests changes'),
        ...SUGGESTIONS.flatMap((paragraphEdits) =>
          paragraphEdits.edits.flatMap((edit) =>
            suggest(paragraphEdits.target, edit.find, edit.replacement)
          )
        ),
        status('übernimmt die Änderungen', 'takes the changes over'),
        pause(2200),
        ...SUGGESTIONS.flatMap((paragraphEdits) => [
          accept(paragraphEdits.target),
          pause(2000),
        ]),
      ],
    },
  ],
};

registerLiveScene(MARKDOWN_REVIEW);

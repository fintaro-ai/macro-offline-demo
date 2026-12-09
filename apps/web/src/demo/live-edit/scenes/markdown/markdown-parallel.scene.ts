/**
 * Three agents write one shared report at the same time. The note starts with
 * its outline (a heading per section); each agent fills its own section, so
 * three cursors with three name flags move through the same document and the
 * bursts interleave: Mara writes the summary, Jonas builds the risk table cell
 * by cell, and Lena, who starts a moment later, sets up the next steps as a
 * checklist and ticks the first ones. They never write into the same block, so
 * nothing is lost; the sync room merges every keystroke. With two agents the
 * third section stays empty.
 */
import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene } from '../../types';
import { list, paragraph, pause, status, table, text, tick } from './plan';

const FILE_ID = ids.uuid('live-edit:markdown-parallel');

/** The section headings the agents write under (seed blocks 1 to 3). */
export const SECTIONS = {
  summary: 'seed:1',
  risks: 'seed:2',
  next: 'seed:3',
} as const;

export const MARKDOWN_PARALLEL: LiveScene = {
  id: 'markdown-parallel',
  kind: 'markdown',
  titleKey: 'demoLiveEdit.sceneMarkdownParallelTitle',
  descriptionKey: 'demoLiveEdit.sceneMarkdownParallelDescription',
  agents: [
    { id: 'mara', name: 'Mara', color: 'violet', role: 'writer' },
    { id: 'jonas', name: 'Jonas', color: 'teal', role: 'analyst' },
    { id: 'lena', name: 'Lena', color: 'orange', role: 'editor' },
  ],
  parallel: true,
  minAgents: 2,
  file: {
    id: FILE_ID,
    fileType: 'md',
    name: {
      de: 'Quartalsbericht – Kundenportal',
      en: 'Quarterly report – customer portal',
    },
    seed: text(
      '# Quartalsbericht – Kundenportal\n\n## Zusammenfassung\n\n## Risiken\n\n## Nächste Schritte',
      '# Quarterly report – customer portal\n\n## Summary\n\n## Risks\n\n## Next steps'
    ),
    created: true,
    route: ({ touch }) => (touch ? `/md/${FILE_ID}` : `/drive/md/${FILE_ID}`),
  },
  timelines: [
    {
      agent: 'mara',
      steps: [
        status('liest die Projektdaten', 'reads the project data'),
        pause(2200),
        status('schreibt die Zusammenfassung', 'writes the summary'),
        ...paragraph(
          'summary',
          text(
            'Das Kundenportal ist im Plan: Die Rechnungsansicht und die digitale Unterschrift sind fertig, der Pilot startet im Dezember mit zwölf Kunden.',
            'The customer portal is on track: the invoice view and digital signing are done, and the pilot starts in December with twelve customers.'
          ),
          SECTIONS.summary
        ),
        pause(900),
        ...paragraph(
          'summary-more',
          text(
            'Besonders erfreulich ist die schnelle Annahme im Test: Die meisten Konten sind schon in der ersten Woche aktiv.',
            'The quick uptake in testing is particularly good news: most accounts are active within the first week.'
          ),
          'summary'
        ),
        status('trägt die Kennzahlen ein', 'adds the key figures'),
        ...list(
          'summary-points',
          '- ',
          [
            text(
              'Nutzung im Test: 82 Prozent der Konten aktiv',
              'Usage in testing: 82 percent of accounts active'
            ),
            text(
              'Ladezeit der Startseite unter zwei Sekunden',
              'Home page loads in under two seconds'
            ),
            text(
              'Rückmeldungen aus dem Test sind überwiegend positiv',
              'Feedback from testing is mostly positive'
            ),
            text(
              'Keine offenen Fehler mit hoher Priorität',
              'No open bugs with high priority'
            ),
          ],
          'summary-more',
          900
        ),
        pause(900),
        ...paragraph(
          'summary-close',
          text(
            'Empfehlung: den Pilot wie geplant starten.',
            'Recommendation: start the pilot as planned.'
          ),
          'summary-points'
        ),
        pause(800),
      ],
    },
    {
      agent: 'jonas',
      startDelayMs: 1600,
      steps: [
        status('prüft die Risiken', 'checks the risks'),
        pause(1800),
        status('schreibt die Einordnung', 'writes the assessment'),
        ...paragraph(
          'risks-intro',
          text(
            'Vier Punkte verdienen Aufmerksamkeit, nach Dringlichkeit sortiert:',
            'Four points deserve attention, sorted by urgency:'
          ),
          SECTIONS.risks
        ),
        status('baut die Risikotabelle', 'builds the risk table'),
        ...table(
          'risks',
          [
            [
              text('Risiko', 'Risk'),
              text('Wahrscheinlichkeit', 'Likelihood'),
              text('Maßnahme', 'Action'),
            ],
            [
              text('Engpass im Support', 'Support bottleneck'),
              text('hoch', 'high'),
              text('Zwei Stellen früher besetzen', 'Fill two roles earlier'),
            ],
            [
              text('Datenmigration verzögert sich', 'Data migration slips'),
              text('mittel', 'medium'),
              text('Zusätzliche Testläufe', 'Extra test runs'),
            ],
            [
              text('Geringe Nutzung im Pilot', 'Low usage in the pilot'),
              text('niedrig', 'low'),
              text('Schulung für Pilotkunden', 'Training for pilot customers'),
            ],
            [
              text(
                'Abhängigkeit vom Signaturdienst',
                'Dependency on the signing service'
              ),
              text('niedrig', 'low'),
              text('Zweiten Anbieter vormerken', 'Line up a second provider'),
            ],
          ],
          'risks-intro',
          520
        ),
        pause(1000),
        ...paragraph(
          'risks-note',
          text(
            'Stand: Einschätzung des Projektteams, wöchentlich aktualisiert.',
            'Status: the project team’s assessment, updated weekly.'
          ),
          'risks'
        ),
        pause(800),
      ],
    },
    {
      agent: 'lena',
      startDelayMs: 3400,
      steps: [
        status('sortiert die Aufgaben', 'sorts the tasks'),
        pause(2600),
        status('schreibt die Einleitung', 'writes the introduction'),
        ...paragraph(
          'steps-intro',
          text(
            'Bis zum Pilotstart stehen diese Aufgaben an:',
            'These tasks are due before the pilot starts:'
          ),
          SECTIONS.next
        ),
        status('legt die nächsten Schritte an', 'sets up the next steps'),
        ...list(
          'steps',
          '- [ ] ',
          [
            text('Pilotkunden einladen', 'Invite pilot customers'),
            text('Support-Stellen ausschreiben', 'Post the support roles'),
            text(
              'Schulungsunterlagen fertigstellen',
              'Finish the training material'
            ),
            text(
              'Rückmeldungen wöchentlich auswerten',
              'Review feedback weekly'
            ),
            text(
              'Zweiten Signaturdienst prüfen',
              'Evaluate a second signing service'
            ),
          ],
          'steps-intro',
          1100
        ),
        pause(900),
        status('hakt Erledigtes ab', 'ticks off what is done'),
        tick('steps', 0),
        pause(1400),
        tick('steps', 2),
        pause(1400),
        ...paragraph(
          'steps-note',
          text(
            'Verantwortlich sind Produkt und Kundenbetreuung; der Stand steht jeden Montag im Team-Kanal.',
            'Product and customer care are responsible; the status goes to the team channel every Monday.'
          ),
          'steps'
        ),
        pause(800),
      ],
    },
  ],
};

registerLiveScene(MARKDOWN_PARALLEL);

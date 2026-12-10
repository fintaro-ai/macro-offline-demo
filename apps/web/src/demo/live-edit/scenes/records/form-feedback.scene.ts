/**
 * Live editing of a form: Mara builds a customer feedback form in the form
 * builder. She titles the section, adds the questions one by one (a single
 * choice whose answers appear one at a time, checkboxes, a 0 to 10 score, a
 * free-text question and an optional contact field), writes the help texts and
 * marks the important ones required, then publishes the layout so the preview
 * shows the finished form. Every question is a column of the form's answers
 * table, as in the app.
 *
 * The questions are invented. Adapter and ops: `adapters/form.ts`.
 */
import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene, LiveText, PlanStep } from '../../types';
import {
  FORM_SECTION_DESCRIPTION,
  FORM_SECTION_TITLE,
  helpTarget,
  registerFormScene,
} from './adapters/form';
import type { FormQuestionType } from './adapters/form-doc';
import { op, pause, status, text, typed } from './plan';

const FILE_ID = ids.uuid('live-edit:form-feedback');

registerFormScene(FILE_ID, {
  tableName: text('Antworten', 'Responses'),
});

type Choice = { key: string; label: LiveText };

/** A question the agent adds: its key, type, wording and (for choices) answers. */
type FormQuestion = {
  key: string;
  type: FormQuestionType;
  name: LiveText;
  choices?: readonly Choice[];
  required?: boolean;
  help?: LiveText;
};

export const FORM_TITLE = text('Kundenfeedback', 'Customer feedback');
export const FORM_INTRO = text(
  'Ihre Rückmeldung hilft uns, das Kundenportal besser zu machen. Die Umfrage dauert etwa zwei Minuten.',
  'Your feedback helps us improve the customer portal. The survey takes about two minutes.'
);

export const QUESTIONS: readonly FormQuestion[] = [
  {
    key: 'satisfaction',
    type: 'choice',
    name: text(
      'Wie zufrieden sind Sie insgesamt mit dem Portal?',
      'How satisfied are you with the portal overall?'
    ),
    required: true,
    choices: [
      { key: 'very', label: text('Sehr zufrieden', 'Very satisfied') },
      { key: 'satisfied', label: text('Zufrieden', 'Satisfied') },
      { key: 'neutral', label: text('Neutral', 'Neutral') },
      { key: 'unsatisfied', label: text('Unzufrieden', 'Dissatisfied') },
    ],
  },
  {
    key: 'features',
    type: 'checkboxes',
    name: text(
      'Welche Bereiche nutzen Sie regelmäßig?',
      'Which areas do you use regularly?'
    ),
    help: text('Mehrfachauswahl ist möglich.', 'You can pick more than one.'),
    choices: [
      { key: 'invoices', label: text('Rechnungen', 'Invoices') },
      { key: 'contracts', label: text('Verträge', 'Contracts') },
      { key: 'support', label: text('Support-Anfragen', 'Support requests') },
      { key: 'reports', label: text('Berichte', 'Reports') },
    ],
  },
  {
    key: 'recommend',
    type: 'number',
    name: text(
      'Wie wahrscheinlich empfehlen Sie uns weiter?',
      'How likely are you to recommend us?'
    ),
    required: true,
    help: text(
      'Eine Zahl von 0 (gar nicht) bis 10 (sehr wahrscheinlich).',
      'A number from 0 (not at all) to 10 (very likely).'
    ),
  },
  {
    key: 'improve',
    type: 'paragraph',
    name: text(
      'Was sollen wir als Nächstes verbessern?',
      'What should we improve next?'
    ),
    help: text(
      'Gern konkret, zum Beispiel eine Seite oder ein Ablauf.',
      'Be as specific as you like, for example a page or a flow.'
    ),
  },
  {
    key: 'contact',
    type: 'short',
    name: text(
      'E-Mail für Rückfragen (freiwillig)',
      'Email for follow-up questions (optional)'
    ),
  },
];

/** The steps that add one question, its answers and its help text. */
function questionSteps(question: FormQuestion): PlanStep[] {
  const steps: PlanStep[] = [
    status(
      `fügt die Frage „${question.name.de}“ hinzu`,
      `adds the question “${question.name.en}”`
    ),
    op('question', {
      key: question.key,
      type: question.type,
      name: question.name,
    }),
    pause(900),
  ];
  for (const choice of question.choices ?? []) {
    steps.push(op('option', { key: question.key, option: choice }), pause(650));
  }
  if (question.help) {
    steps.push(
      typed(helpTarget(question.key), question.help, { pace: 'brisk' }),
      pause(500)
    );
  }
  if (question.required) {
    steps.push(op('required', { key: question.key }), pause(600));
  }
  return steps;
}

export const FORM_FEEDBACK: LiveScene = {
  id: 'form-feedback',
  kind: 'form',
  titleKey: 'demoLiveRecords.sceneFormFeedbackTitle',
  descriptionKey: 'demoLiveRecords.sceneFormFeedbackDescription',
  agents: [{ id: 'mara', name: 'Mara', color: 'violet', role: 'designer' }],
  parallel: false,
  file: {
    id: FILE_ID,
    fileType: 'form',
    name: { de: 'Kundenfeedback', en: 'Customer feedback' },
    created: true,
    route: () => `/form/${FILE_ID}`,
  },
  timelines: [
    {
      agent: 'mara',
      steps: [
        status('plant die Umfrage', 'plans the survey'),
        pause(1800),
        status('schreibt den Titel', 'writes the title'),
        typed(FORM_SECTION_TITLE, FORM_TITLE),
        pause(500),
        status('schreibt die Einleitung', 'writes the introduction'),
        typed(FORM_SECTION_DESCRIPTION, FORM_INTRO, { pace: 'brisk' }),
        pause(900),
        ...QUESTIONS.flatMap(questionSteps),
        status(
          'speichert das Layout für die Vorschau',
          'saves the layout for the preview'
        ),
        op('publish'),
        pause(1800),
      ],
    },
  ],
};

registerLiveScene(FORM_FEEDBACK);

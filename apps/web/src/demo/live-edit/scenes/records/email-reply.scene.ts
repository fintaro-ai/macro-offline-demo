/**
 * Live editing of the mail composer: Elias drafts a reply to a customer's
 * questions in the app's own "New email" composer. The recipient becomes a
 * chip, the subject and the body are typed, and the draft is left for the
 * visitor to read, change or send: the scene never sends. The composer's own
 * autosave puts the draft in Drafts.
 *
 * The recipient is a role mailbox on a reserved `.example` domain; the text is
 * invented. Adapter and ops: `adapters/email-compose.ts` (the generic adapter
 * of kind `email`, which the lead-hunt adapter wraps).
 */
import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene } from '../../types';
import {
  MAIL_BODY,
  MAIL_SUBJECT,
  MAIL_TO,
  registerEmailSceneSubjects,
} from './adapters/email-compose';
import { op, pause, status, text, typed } from './plan';

const FILE_ID = ids.uuid('live-edit:email-reply');

export const REPLY = {
  to: text(
    'einkauf@musterkunde.example,',
    'purchasing@sample-customer.example,'
  ),
  subject: text(
    'Re: Angebot Kundenportal – Rückfragen',
    'Re: Customer portal proposal – questions'
  ),
  intro: text(
    'Guten Tag,\n\nvielen Dank für Ihre Rückfragen zum Angebot. Gern beantworte ich sie kurz:\n\n',
    'Hello,\n\nthank you for your questions about the proposal. I am happy to answer them briefly:\n\n'
  ),
  points: text(
    '1. Der Pilot startet im Januar mit zwölf Konten und dauert vier Wochen.\n2. Die Anmeldung läuft über Ihr bestehendes Firmenkonto, eine zusätzliche Registrierung ist nicht nötig.\n3. Ihre Daten bleiben in der EU gespeichert und werden nur für das Portal verwendet.\n\n',
    '1. The pilot starts in January with twelve accounts and runs for four weeks.\n2. Sign-in uses your existing company account, so no extra registration is needed.\n3. Your data stays stored in the EU and is used only for the portal.\n\n'
  ),
  close: text(
    'Am Donnerstag um 10:00 Uhr könnten wir alles in 30 Minuten gemeinsam durchgehen. Passt Ihnen der Termin?\n\nFreundliche Grüße',
    'On Thursday at 10:00 we could go through everything together in 30 minutes. Does that time suit you?\n\nKind regards'
  ),
} as const;

registerEmailSceneSubjects(FILE_ID, [REPLY.subject.de, REPLY.subject.en]);

export const EMAIL_REPLY: LiveScene = {
  id: 'email-reply',
  kind: 'email',
  titleKey: 'demoLiveRecords.sceneEmailReplyTitle',
  descriptionKey: 'demoLiveRecords.sceneEmailReplyDescription',
  agents: [{ id: 'elias', name: 'Elias', color: 'teal', role: 'writer' }],
  parallel: false,
  file: {
    id: FILE_ID,
    fileType: 'email',
    name: { de: 'Antwort an die Kundschaft', en: 'Reply to the customer' },
    created: true,
    // Desktop: the Mail view's "new email"; a phone has it as its own screen.
    route: ({ touch }) => (touch ? '/component/email-compose' : '/mail/new'),
  },
  timelines: [
    {
      agent: 'elias',
      steps: [
        status(
          'liest die Rückfragen der Kundschaft',
          'reads the customer’s questions'
        ),
        pause(2000),
        status('trägt den Empfänger ein', 'adds the recipient'),
        typed(MAIL_TO, REPLY.to, { exact: true }),
        op('field-done', { target: MAIL_TO }),
        pause(800),
        status('formuliert den Betreff', 'words the subject'),
        typed(MAIL_SUBJECT, REPLY.subject),
        op('field-done', { target: MAIL_SUBJECT }),
        pause(900),
        status('schreibt die Antwort', 'writes the reply'),
        typed(MAIL_BODY, REPLY.intro),
        pause(500),
        status('beantwortet die drei Fragen', 'answers the three questions'),
        typed(MAIL_BODY, REPLY.points, { pace: 'brisk' }),
        pause(700),
        status('schlägt einen Termin vor', 'suggests a time'),
        typed(MAIL_BODY, REPLY.close),
        pause(1600),
        status('liest den Entwurf noch einmal', 'reads the draft once more'),
        pause(2200),
        status(
          'der Entwurf liegt zur Prüfung bereit, nichts wird gesendet',
          'the draft is ready for review, nothing is sent'
        ),
        pause(1200),
      ],
    },
  ],
};

registerLiveScene(EMAIL_REPLY);

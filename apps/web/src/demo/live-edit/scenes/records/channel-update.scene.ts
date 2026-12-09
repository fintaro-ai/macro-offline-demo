/**
 * Live editing of a channel's message box: Noor writes a long weekly update
 * into the composer of a project channel, paragraph by paragraph, the way a
 * person would type it. A colleague's request sits above the empty box. The
 * message is never posted by the scene; the visitor presses send (or not).
 *
 * The channel is the scene's own (private, the viewer and three colleagues), so
 * it works in every world. Adapter and ops: `adapters/channel.ts`.
 */
import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene } from '../../types';
import { CHANNEL_MESSAGE_TARGET } from './adapters/channel';
import { pause, status, text, typed } from './plan';

const FILE_ID = ids.uuid('live-edit:channel-update');

/** The text of the update, in the order the agent types it. */
export const UPDATE_PARTS = {
  greeting: text(
    'Hallo zusammen,\n\nhier das Wochenupdate zum Kundenportal.\n\n',
    'Hi everyone,\n\nhere is the weekly update on the customer portal.\n\n'
  ),
  done: text(
    'Erledigt\n• Die Rechnungsansicht ist fertig und wurde von drei Pilotkunden getestet.\n• Die digitale Unterschrift läuft stabil, die Fehlerquote liegt unter einem Prozent.\n• Die Startseite lädt jetzt in unter zwei Sekunden.\n\n',
    'Done\n• The invoice view is finished and was tested by three pilot customers.\n• Digital signing runs steadily, with an error rate under one percent.\n• The home page now loads in under two seconds.\n\n'
  ),
  next: text(
    'Diese Woche\n• Wir bereiten den Pilotstart im Dezember mit zwölf Kunden vor.\n• Jonas schließt die offenen Punkte aus dem Sicherheitstest ab.\n• Mara aktualisiert die Hilfeseiten und die Einladungs-E-Mail.\n\n',
    'This week\n• We prepare the pilot start in December with twelve customers.\n• Jonas closes the open items from the security test.\n• Mara updates the help pages and the invitation email.\n\n'
  ),
  help: text(
    'Wo wir Hilfe brauchen\nFür den Pilot fehlen noch zwei Ansprechpersonen im Support. Wer kann am Montag und Dienstag einspringen? Bitte antwortet kurz hier im Thread.\n\n',
    'Where we need help\nThe pilot still needs two contacts in support. Who can step in on Monday and Tuesday? Please reply briefly here in the thread.\n\n'
  ),
  thanks: text(
    'Danke euch allen, das war eine starke Woche!',
    'Thank you all, this was a strong week!'
  ),
} as const;

export const CHANNEL_UPDATE: LiveScene = {
  id: 'channel-update',
  kind: 'channel',
  titleKey: 'demoLiveRecords.sceneChannelUpdateTitle',
  descriptionKey: 'demoLiveRecords.sceneChannelUpdateDescription',
  agents: [{ id: 'noor', name: 'Noor', color: 'rose', role: 'writer' }],
  parallel: false,
  file: {
    id: FILE_ID,
    fileType: 'channel',
    name: { de: 'kundenportal', en: 'customer-portal' },
    // The request the agent answers, from a colleague of the channel.
    seed: text(
      'Kannst du uns bitte das Wochenupdate zum Kundenportal schreiben? Kurz und klar, damit alle wissen, wo wir stehen.',
      'Could you write the weekly update on the customer portal for us? Short and clear, so everyone knows where we stand.'
    ),
    created: true,
    route: () => `/channels/${FILE_ID}`,
  },
  timelines: [
    {
      agent: 'noor',
      steps: [
        status(
          'liest die Anfrage im Kanal',
          'reads the request in the channel'
        ),
        pause(2200),
        status('beginnt das Wochenupdate', 'starts the weekly update'),
        typed(CHANNEL_MESSAGE_TARGET, UPDATE_PARTS.greeting),
        pause(700),
        status('trägt die erledigten Punkte ein', 'adds what is done'),
        typed(CHANNEL_MESSAGE_TARGET, UPDATE_PARTS.done, { pace: 'brisk' }),
        pause(900),
        status('plant die Woche', 'plans the week'),
        typed(CHANNEL_MESSAGE_TARGET, UPDATE_PARTS.next, { pace: 'brisk' }),
        pause(900),
        status('formuliert die Bitte um Hilfe', 'words the request for help'),
        typed(CHANNEL_MESSAGE_TARGET, UPDATE_PARTS.help, { pace: 'brisk' }),
        pause(1200),
        status('schließt die Nachricht ab', 'finishes the message'),
        typed(CHANNEL_MESSAGE_TARGET, UPDATE_PARTS.thanks),
        pause(1500),
        status(
          'die Nachricht liegt zum Senden bereit',
          'the message is ready to send'
        ),
        pause(1200),
      ],
    },
  ],
};

registerLiveScene(CHANNEL_UPDATE);

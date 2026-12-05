import type { SeedChannel } from './channels';

export const SLACK_DEMO_CHANNELS = [
  {
    key: 'slack-release-koordination',
    name: { de: 'release-koordination', en: 'release-coordination' },
    type: 'team',
    owner: 'max',
    members: 'all',
    createdDaysAgo: 120,
    viewedMinutesAgo: 60,
    messages: [
      {
        key: 'release-check',
        from: 'max',
        at: 'd-1 14:30',
        text: {
          de: 'Für die Freigabe fehlen noch der Importtest und die mobile Ansicht. Wer übernimmt den zweiten Durchlauf?',
          en: 'We still need the import test and the mobile check for release. Who can take the second pass?',
        },
        replies: [
          {
            key: 'release-reply',
            from: 'elif',
            at: 'd-1 14:45',
            text: {
              de: 'Ich übernehme die mobile Ansicht und hänge die Screenshots an die Checkliste.',
              en: 'I will check mobile and attach the screenshots to the checklist.',
            },
          },
        ],
      },
      {
        key: 'import-result',
        from: 'lukas',
        at: 'm-21',
        text: {
          de: 'Der Importtest ist grün. Die Prüfdaten für den nächsten Durchlauf sind vorbereitet.',
          en: 'The import test passed. The test data is ready for the next run.',
        },
        reactions: { '👍': ['max', 'elif'] },
      },
    ],
  },
  {
    key: 'slack-support-uebergabe',
    name: { de: 'support-übergabe', en: 'support-handover' },
    type: 'team',
    owner: 'tobias',
    members: 'all',
    createdDaysAgo: 90,
    viewedMinutesAgo: 45,
    messages: [
      {
        key: 'shift-start',
        from: 'tobias',
        at: 'd-1 16:05',
        text: {
          de: 'Übergabe für morgen: Zwei Rückmeldungen zum Export sind offen. Die Schritte zum Nachstellen stehen im Vorgang.',
          en: 'Handover for tomorrow: two export reports are open. The reproduction steps are in the ticket.',
        },
      },
      {
        key: 'shift-update',
        from: 'jonas',
        at: 'm-17',
        text: {
          de: 'Den ersten Fall konnte ich nachstellen. Ich ergänze die erwartete Ausgabe und übernehme die Rückmeldung.',
          en: 'I reproduced the first case. I will add the expected output and follow up.',
        },
      },
    ],
  },
  {
    key: 'slack-feedback-runde',
    name: { de: 'feedback-runde', en: 'feedback-round' },
    type: 'team',
    owner: 'sophie',
    members: 'all',
    createdDaysAgo: 40,
    viewedMinutesAgo: 25,
    messages: [
      {
        key: 'feedback-request',
        from: 'sophie',
        at: 'd-1 10:15',
        text: {
          de: 'Was war in der letzten Demo schwer zu finden? Ich sammle konkrete Beobachtungen für die nächste Runde.',
          en: 'What was hard to find in the last demo? I am collecting specific observations for the next round.',
        },
      },
      {
        key: 'feedback-workflow',
        from: 'lena',
        at: 'm-12',
        text: {
          de: 'Die ungelesenen Unterhaltungen waren sofort sichtbar. Bei der Suche wäre ein Beispiel mit zwei Trefferarten hilfreich.',
          en: 'Unread conversations were easy to spot. A search example with two result types would help.',
        },
      },
    ],
  },
] as const satisfies readonly SeedChannel[];

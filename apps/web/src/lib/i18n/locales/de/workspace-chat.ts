import type { PartialDictionary } from '../../dictionary';

export default {
  eyebrow: 'Chat · Team · Agenten',
  title: 'Kommunikation',
  intro:
    '{{name}} antwortet nur aus Ihren Bereichen. Dazu Ihr Team, Ihre Agenten und Direktnachrichten – auch aus WhatsApp, Signal und Teams.',
  introAreas:
    '{{name}} antwortet nur aus Ihren Bereichen ({{areas}}). Dazu Ihr Team, Ihre Agenten und Direktnachrichten – auch aus WhatsApp, Signal und Teams.',
  introProjects:
    '{{name}} antwortet nur aus Ihren Bereichen und Projekten ({{projects}}). Dazu Ihr Team, Ihre Agenten und Direktnachrichten – auch aus WhatsApp, Signal und Teams.',
  introAreasProjects:
    '{{name}} antwortet nur aus Ihren Bereichen ({{areas}}) und Projekten ({{projects}}). Dazu Ihr Team, Ihre Agenten und Direktnachrichten – auch aus WhatsApp, Signal und Teams.',
  rooms: 'Räume',
  assistantHint: 'Fragen ans Second Brain',
  assistantTitle: '{{name}} – Fragen ans Second Brain',
  assistantShort: '{{name}} – Second Brain',
  groupTeam: 'Team',
  groupAgents: 'Agenten',
  groupDirect: 'Direkt',
  latest: '{{name}}: {{text}}',
  roomsFailed:
    'Nicht alle Räume ließen sich laden – versuchen Sie es gleich wieder.',
  connected: 'Verbunden mit Macro · WhatsApp und Slack über Macro',
  pickRoom: 'Raum wählen',
  room: 'Raum',
  agentTasks: 'Nachrichten werden zu Aufgaben',
  teamMentions: '@Name erwähnt Kolleg:innen und Agenten',
  opening: 'Raum wird geöffnet …',
  roomUnavailable: 'Raum nicht erreichbar',
  emptyRoom: 'Hier ist es noch ruhig.',
  emptyDirect: 'Noch keine Nachrichten – schreiben Sie die erste.',
  callStarted: '{{name}} hat einen Anruf gestartet · {{time}}',
  assistantEmptyTitle: 'Fragen Sie das Brain Ihrer Firma',
  assistantEmptyText:
    'Ich antworte nur mit dem, was Sie sehen dürfen – und sage immer, woher es kommt.',
  remember: 'Merken Sie sich …',
  rememberPrefix: 'Merken Sie sich: ',
  exampleOffer: 'Was ist beim Polarwerk-Angebot offen?',
  exampleProject: 'Wie ist der Stand bei Projekt Nordlicht?',
  exampleDiscount: 'Wer darf Nachlässe über 5 % freigeben?',
  exampleHoliday: 'Wann ist Betriebsurlaub?',
  sourceMeta: '{{author}} · {{updated}}',
  suggestionWaiting: {
    one: 'Vorschlag „{{title}}“ wartet auf Freigabe · sichtbar für {{count}} Person',
    other:
      'Vorschlag „{{title}}“ wartet auf Freigabe · sichtbar für {{count}} Personen',
  },
  searching: 'sucht im Brain …',
  askPlaceholder: 'Fragen Sie etwas …',
  askLabel: 'Frage',
  send: 'Senden',
  clear: 'Verlauf leeren',
  voice: 'Sprechen',
  voiceStop: 'Aufnahme beenden',
  attach: 'Dateien anhängen',
  attachAfterFirstTask:
    'Schicken Sie die erste Aufgabe als Text; Dateien gehen, sobald der Agent seinen Raum hat.',
  removeFile: '{{name}} entfernen',
  messagePlaceholder: 'Nachricht schreiben …',
  agentPlaceholder: 'Aufgabe für den Agenten …',
  messageLabel: 'Nachricht',
  sendMessage: 'Nachricht senden',
  notSent: 'Nicht gesendet – bitte versuchen Sie es noch einmal.',
  taskFailed:
    'Gesendet – der Agent konnte die Aufgabe gerade aber nicht übernehmen.',
} satisfies NonNullable<PartialDictionary['workspaceChat']>;

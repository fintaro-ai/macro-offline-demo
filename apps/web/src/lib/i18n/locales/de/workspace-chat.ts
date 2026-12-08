import type { PartialDictionary } from '../../dictionary';

export default {
  eyebrow: 'Chat · Team · Agenten',
  title: 'Kommunikation',
  intro:
    '{{name}} antwortet nur aus deinen Bereichen. Dazu dein Team, eure Agenten und Direktnachrichten – auch aus WhatsApp, Signal und Teams.',
  introAreas:
    '{{name}} antwortet nur aus deinen Bereichen ({{areas}}). Dazu dein Team, eure Agenten und Direktnachrichten – auch aus WhatsApp, Signal und Teams.',
  introProjects:
    '{{name}} antwortet nur aus deinen Bereichen und Projekten ({{projects}}). Dazu dein Team, eure Agenten und Direktnachrichten – auch aus WhatsApp, Signal und Teams.',
  introAreasProjects:
    '{{name}} antwortet nur aus deinen Bereichen ({{areas}}) und Projekten ({{projects}}). Dazu dein Team, eure Agenten und Direktnachrichten – auch aus WhatsApp, Signal und Teams.',
  rooms: 'Räume',
  assistantHint: 'Fragen ans Second Brain',
  assistantTitle: '{{name}} – Fragen ans Second Brain',
  assistantShort: '{{name}} – Second Brain',
  groupTeam: 'Team',
  groupAgents: 'Agenten',
  groupDirect: 'Direkt',
  latest: '{{name}}: {{text}}',
  roomsFailed:
    'Nicht alle Räume ließen sich laden – versuche es gleich wieder.',
  connected: 'Verbunden mit Macro · WhatsApp und Slack über Macro',
  pickRoom: 'Raum wählen',
  room: 'Raum',
  agentTasks: 'Nachrichten werden zu Aufgaben',
  teamMentions: '@Name erwähnt Kolleg:innen und Agenten',
  opening: 'Raum wird geöffnet …',
  roomUnavailable: 'Raum nicht erreichbar',
  emptyRoom: 'Hier ist es noch ruhig.',
  emptyDirect: 'Noch keine Nachrichten – schreib die erste.',
  assistantEmptyTitle: 'Frag das Brain deiner Firma',
  assistantEmptyText:
    'Ich antworte nur mit dem, was du sehen darfst – und sage immer, woher es kommt.',
  remember: 'Merk dir …',
  rememberPrefix: 'Merk dir: ',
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
  askPlaceholder: 'Frag etwas …',
  askLabel: 'Frage',
  send: 'Senden',
  clear: 'Verlauf leeren',
  voice: 'Sprechen',
  voiceStop: 'Aufnahme beenden',
  attach: 'Dateien anhängen',
  attachAfterFirstTask:
    'Schick die erste Aufgabe als Text; Dateien gehen, sobald der Agent seinen Raum hat.',
  removeFile: '{{name}} entfernen',
  messagePlaceholder: 'Nachricht schreiben …',
  agentPlaceholder: 'Aufgabe für den Agenten …',
  messageLabel: 'Nachricht',
  sendMessage: 'Nachricht senden',
  notSent: 'Nicht gesendet – bitte versuch es noch einmal.',
  taskFailed:
    'Gesendet – der Agent konnte die Aufgabe gerade aber nicht übernehmen.',
} satisfies NonNullable<PartialDictionary['workspaceChat']>;

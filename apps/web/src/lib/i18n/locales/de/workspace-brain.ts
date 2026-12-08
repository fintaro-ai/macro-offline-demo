import type { PartialDictionary } from '../../dictionary';

export default {
  brainEyebrow: 'Wissen der Firma',
  brainTitle: '2nd Brain',
  brainText:
    'Suchen, sehen, was neu ist, und wie alles zusammenhängt – nach Abteilung und Projekt. Es erscheint nur, was du sehen darfst.',
  unreachable: 'Das Second Brain antwortet gerade nicht.',

  narrow: 'Eingrenzen',
  department: 'Abteilung',
  project: 'Projekt',
  all: 'Alle',
  viaProject: 'über Projekt',
  viaProjectHint:
    'Du bist nicht in dieser Abteilung – du siehst nur Notizen daraus, die einem deiner Projekte zugeordnet sind.',
  seesWithProjects:
    'Du siehst deine Abteilung, Allgemeines und alles, was deinen Projekten zugeordnet ist – auch aus anderen Abteilungen.',
  seesOwn: 'Du siehst deine Abteilung und Allgemeines.',
  narrowedTo: 'Eingegrenzt auf',
  narrowedAppliesTo: '– gilt für Suche, Wissensnetz und „Zuletzt geändert“.',
  resetFilter: 'Filter zurücksetzen',

  searchSection: 'Suche',
  searchTitle: 'Im Brain suchen',
  searchPlaceholder: 'Im Brain suchen …',
  searchNothing: 'Nichts gefunden – oder nicht in deinen Bereichen.',
  searchNothingNarrowed: 'In dieser Eingrenzung nichts gefunden.',
  searchFailed: 'Die Suche geht gerade nicht.',
  openNoteArrow: 'Notiz öffnen →',

  approvalsTitle: 'Freigaben',
  waitingForYou: {
    one: 'Ein Vorschlag wartet auf deine Entscheidung.',
    other: '{{count}} Vorschläge warten auf deine Entscheidung.',
  },
  nothingWaiting: 'Gerade wartet nichts auf dich.',
  ownOpen: {
    one: 'Ein eigener Vorschlag ist noch offen.',
    other: '{{count}} eigene Vorschläge sind noch offen.',
  },
  youReleaseFor: 'Du gibst frei für: {{areas}}.',
  toApprovals: 'Zu den Freigaben',

  netTitle: 'Wissensnetz',
  netText: 'So hängen eure Notizen zusammen.',
  netLoading: 'Wissensnetz lädt',
  netFailed: 'Das Netz lässt sich gerade nicht laden.',
  netSearchPlaceholder: 'Im Netz suchen – Titel, Schlagwort, Projekt …',
  netSearchLabel: 'Im Wissensnetz suchen',
  clearSearch: 'Suche leeren',
  netNotes: { one: '{{count}} Notiz', other: '{{count}} Notizen' },
  netNotesOf: {
    one: '{{shown}} von {{count}} Notiz',
    other: '{{shown}} von {{count}} Notizen',
  },
  netLegend: 'Farben je Abteilung',
  netImage: 'Wissensnetz: Notizen und ihre Verbindungen',
  netEmpty: 'Keine Notiz passt zu dieser Eingrenzung.',
  netHint:
    'Tippe auf einen Punkt: Du siehst, womit die Notiz verbunden ist – über Verweise (Linie) oder gemeinsame Schlagworte (gestrichelt). Es erscheint nur, was du sehen darfst.',
  netConnections: {
    one: 'Verbindungen · {{count}}',
    other: 'Verbindungen · {{count}}',
  },
  netLinksTo: 'verweist darauf',
  openNote: 'Notiz öffnen',

  recentSection: 'Neu im Brain',
  recentTitle: 'Zuletzt geändert',
  recentEmpty: 'Hier gibt es dazu noch nichts.',

  notePreview: 'Notiz-Vorschau',
  close: 'Schließen',
  loading: 'lädt …',
  noteMissing:
    'Diese Notiz gibt es nicht – oder sie liegt in einem Bereich, den du nicht sehen darfst.',
  noteByline: '{{author}} · zuletzt geändert {{date}}',
  assignment: 'Zuordnung',
  departmentHint: 'Abteilung – alle aus der Abteilung sehen die Notiz',
  projectHint: 'Projekt – die Projektmitglieder sehen die Notiz auch',

  justNow: 'gerade eben',
  minutesAgo: { one: 'vor {{count}} Min.', other: 'vor {{count}} Min.' },
  hoursAgo: { one: 'vor {{count}} Std.', other: 'vor {{count}} Std.' },

  approvalsEyebrow: 'Second Brain',
  approvalsPageTitle: 'Wissens-Freigaben',
  approvalsWaiting: {
    one: 'Ein Vorschlag wartet auf deine Entscheidung. Nichts landet im Brain, bevor jemand mit Rechten zustimmt.',
    other:
      '{{count}} Vorschläge warten auf deine Entscheidung. Nichts landet im Brain, bevor jemand mit Rechten zustimmt.',
  },
  approvalsNothing:
    'Gerade wartet nichts auf dich. Hier siehst du auch, was aus deinen eigenen Vorschlägen geworden ist.',
  tabWaiting: 'Wartet auf mich',
  tabDecided: 'Entschieden',
  tabMine: 'Von mir',
  emptyWaiting:
    'Nichts offen. Neue Vorschläge kommen aus dem Chat („Merk dir …“), von Agenten und aus Wissensübergaben.',
  emptyMine:
    'Du hast noch nichts vorgeschlagen. Sag im Chat einfach „Merk dir: …“.',
  emptyDecided: 'Noch nichts entschieden.',
  decideFailed: 'Das hat nicht geklappt.',
  toastAccepted: {
    one: '„{{title}}“ ist jetzt im Brain – sichtbar für {{count}} Person.',
    other: '„{{title}}“ ist jetzt im Brain – sichtbar für {{count}} Personen.',
  },
  toastAcceptedProjects: {
    one: '„{{title}}“ ist jetzt im Brain – für {{area}} und {{projects}}, sichtbar für {{count}} Person.',
    other:
      '„{{title}}“ ist jetzt im Brain – für {{area}} und {{projects}}, sichtbar für {{count}} Personen.',
  },
  toastRejected: '„{{title}}“ abgelehnt. {{name}} sieht deine Begründung.',
  toastQuestion: 'Rückfrage an {{name}} gestellt.',
  toastUndone: 'Entscheidung zu „{{title}}“ zurückgenommen.',
  toastFirstRelease:
    'Erste Freigabe für „{{title}}“ gegeben – Vier-Augen-Bereich: jetzt muss noch eine zweite Person zustimmen.',
  undo: 'Rückgängig',
  closeMessage: 'Meldung schließen',

  kindNew: 'Neues Wissen',
  kindAddition: 'Ergänzung',
  kindCorrection: 'Korrektur',
  kindContradiction: 'Widerspruch',
  sourceChat: 'aus dem Chat',
  sourceAgent: 'über einen Agenten',
  sourceGit: 'aus Git',
  sourceHandover: 'aus einer Wissensübergabe',
  sourceDashboard: 'aus dem Dashboard',
  statusOpen: 'offen',
  statusAccepted: 'übernommen',
  statusRejected: 'abgelehnt',
  statusQuestion: 'Rückfrage',
  statusWithdrawn: 'zurückgezogen',
  risk: 'Risiko {{level}}',
  riskLow: 'niedrig',
  riskMedium: 'mittel',
  riskHigh: 'hoch',
  fourEyesFirst: 'Vier Augen · 1 von 2 Freigaben ({{name}})',
  projectPillHint: 'Projekt – die Projektmitglieder sehen es zusätzlich',
  reason: 'Begründung: {{reason}}',
  aiAssessment: 'KI-Einschätzung',
  recommendation: 'Empfehlung:',
  whoSees: {
    one: 'Wer sieht das? {{count}} Person',
    other: 'Wer sieht das? {{count}} Personen',
  },
  whoSeesViaProjects: {
    one: 'Wer sieht das? {{count}} Person ({{extra}} über Projekte)',
    other: 'Wer sieht das? {{count}} Personen ({{extra}} über Projekte)',
  },
  history: { one: 'Verlauf ({{count}})', other: 'Verlauf ({{count}})' },
  or: ' oder ',
  waitsFor: 'Wartet auf die Freigabe durch {{names}}.',
  selfChecked:
    'Du hast das in der Übergabe geprüft. Freigeben muss jemand anderes (Vier-Augen-Prinzip).',
  selfCheckedWho:
    'Du hast das in der Übergabe geprüft. Freigeben muss jemand anderes (Vier-Augen-Prinzip) – das kann {{names}}.',
  assignProjects: 'Projekte zuordnen',
  alsoForProjects: 'Auch für Projekte:',
  assistantSuggestsProject: '{{name}} schlägt dieses Projekt vor',
  assistantSuggestsProjects:
    '{{name}} schlägt vor, es auch Projekten zuzuordnen (markiert).',
  projectMembersSee:
    'Projektmitglieder sehen das Wissen zusätzlich zur Abteilung – auch aus anderen Abteilungen.',
  projectChangeFirstRelease:
    'Änderst du die Projekte, zählt deine Zustimmung als erste Freigabe – danach muss noch jemand bestätigen.',
  notePlaceholder: 'Begründung oder Frage …',
  notePlaceholderLabel: 'Begründung oder Frage',
  reject: 'Ablehnen',
  ask: 'Rückfrage',
  accept: 'Übernehmen',
  hintReject:
    'Bitte kurz begründen – die Person, die es vorgeschlagen hat, sieht deine Begründung.',
  hintQuestion: 'Was möchtest du wissen? Schreib deine Frage ins Feld.',
  highRiskKey: 'Hohes Risiko: Übernehmen wird mit dem Hardware-Key bestätigt.',
  decidedCanUndo: 'Entschieden – du kannst die Entscheidung zurücknehmen.',
  takeBack: 'Zurücknehmen',
  confirmedByKey: 'bestätigt per Hardware-Key',

  keyDialogLabel: 'Freigabe bestätigen',
  cancel: 'Abbrechen',
  keyTitle: 'Mit Hardware-Key bestätigen',
  keyText: '„{{title}}“ – berühre deinen YubiKey oder bestätige mit Passkey.',
  keyUse: 'Key verwenden',
  keyNone: 'Kein Key zur Hand? Demo ohne Key',
  keyNotFound:
    'Kein Key erkannt. In der Demo kannst du trotzdem fortfahren – im Betrieb wäre die Freigabe hier gesperrt.',
  keyContinue: 'Demo: ohne Key fortfahren',
} satisfies NonNullable<PartialDictionary['workspaceBrain']>;

import type { PartialDictionary } from '../../dictionary';

export default {
  brainEyebrow: 'Wissen der Firma',
  brainTitle: '2nd Brain',
  brainText:
    'Suchen, sehen, was neu ist, und wie alles zusammenhängt – nach Abteilung und Projekt. Es erscheint nur, was Sie sehen dürfen.',
  unreachable: 'Das Second Brain antwortet gerade nicht.',

  narrow: 'Eingrenzen',
  department: 'Abteilung',
  project: 'Projekt',
  all: 'Alle',
  viaProject: 'über Projekt',
  viaProjectHint:
    'Sie sind nicht in dieser Abteilung – Sie sehen nur Notizen daraus, die einem Ihrer Projekte zugeordnet sind.',
  seesWithProjects:
    'Sie sehen Ihre Abteilung, Allgemeines und alles, was Ihren Projekten zugeordnet ist – auch aus anderen Abteilungen.',
  seesOwn: 'Sie sehen Ihre Abteilung und Allgemeines.',
  narrowedTo: 'Eingegrenzt auf',
  narrowedAppliesTo: '– gilt für Suche, Wissensnetz und „Zuletzt geändert“.',
  resetFilter: 'Filter zurücksetzen',

  searchSection: 'Suche',
  searchTitle: 'Im Brain suchen',
  searchPlaceholder: 'Im Brain suchen …',
  searchNothing: 'Nichts gefunden – oder nicht in Ihren Bereichen.',
  searchNothingNarrowed: 'In dieser Eingrenzung nichts gefunden.',
  searchFailed: 'Die Suche geht gerade nicht.',
  openNoteArrow: 'Notiz öffnen →',

  approvalsTitle: 'Freigaben',
  waitingForYou: {
    one: 'Ein Vorschlag wartet auf Ihre Entscheidung.',
    other: '{{count}} Vorschläge warten auf Ihre Entscheidung.',
  },
  nothingWaiting: 'Gerade wartet nichts auf Sie.',
  ownOpen: {
    one: 'Ein eigener Vorschlag ist noch offen.',
    other: '{{count}} eigene Vorschläge sind noch offen.',
  },
  youReleaseFor: 'Sie geben frei für: {{areas}}.',
  toApprovals: 'Zu den Freigaben',

  netTitle: 'Wissensnetz',
  netText: 'So hängen Ihre Notizen zusammen.',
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
    'Tippen Sie auf einen Punkt: Sie sehen, womit die Notiz verbunden ist – über Verweise (Linie) oder gemeinsame Schlagworte (gestrichelt). Es erscheint nur, was Sie sehen dürfen.',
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
    'Diese Notiz gibt es nicht – oder sie liegt in einem Bereich, den Sie nicht sehen dürfen.',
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
    one: 'Ein Vorschlag wartet auf Ihre Entscheidung. Nichts landet im Brain, bevor jemand mit Rechten zustimmt.',
    other:
      '{{count}} Vorschläge warten auf Ihre Entscheidung. Nichts landet im Brain, bevor jemand mit Rechten zustimmt.',
  },
  approvalsNothing:
    'Gerade wartet nichts auf Sie. Hier sehen Sie auch, was aus Ihren eigenen Vorschlägen geworden ist.',
  tabWaiting: 'Wartet auf mich',
  tabDecided: 'Entschieden',
  tabMine: 'Von mir',
  emptyWaiting:
    'Nichts offen. Neue Vorschläge kommen aus dem Chat („Merken Sie sich …“), von Agenten und aus Wissensübergaben.',
  emptyMine:
    'Sie haben noch nichts vorgeschlagen. Sagen Sie im Chat einfach „Merken Sie sich: …“.',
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
  toastRejected: '„{{title}}“ abgelehnt. {{name}} sieht Ihre Begründung.',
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
  waitsFor: 'Wartet auf die Freigabe durch {{names}}.',
  selfChecked:
    'Sie haben das in der Übergabe geprüft. Freigeben muss jemand anderes (Vier-Augen-Prinzip).',
  selfCheckedWho:
    'Sie haben das in der Übergabe geprüft. Freigeben muss jemand anderes (Vier-Augen-Prinzip) – das kann {{names}}.',
  assignProjects: 'Projekte zuordnen',
  alsoForProjects: 'Auch für Projekte:',
  assistantSuggestsProject: '{{name}} schlägt dieses Projekt vor',
  assistantSuggestsProjects:
    '{{name}} schlägt vor, es auch Projekten zuzuordnen (markiert).',
  projectMembersSee:
    'Projektmitglieder sehen das Wissen zusätzlich zur Abteilung – auch aus anderen Abteilungen.',
  projectChangeFirstRelease:
    'Ändern Sie die Projekte, zählt Ihre Zustimmung als erste Freigabe – danach muss noch jemand bestätigen.',
  notePlaceholder: 'Begründung oder Frage …',
  notePlaceholderLabel: 'Begründung oder Frage',
  reject: 'Ablehnen',
  ask: 'Rückfrage',
  accept: 'Übernehmen',
  hintReject:
    'Bitte kurz begründen – die Person, die es vorgeschlagen hat, sieht Ihre Begründung.',
  hintQuestion: 'Was möchten Sie wissen? Schreiben Sie Ihre Frage ins Feld.',
  highRiskKey: 'Hohes Risiko: Übernehmen wird mit dem Hardware-Key bestätigt.',
  decidedCanUndo: 'Entschieden – Sie können die Entscheidung zurücknehmen.',
  takeBack: 'Zurücknehmen',
  confirmedByKey: 'bestätigt per Hardware-Key',

  keyDialogLabel: 'Freigabe bestätigen',
  cancel: 'Abbrechen',
  keyTitle: 'Mit Hardware-Key bestätigen',
  keyText:
    '„{{title}}“ – berühren Sie Ihren YubiKey oder bestätigen Sie mit Passkey.',
  keyUse: 'Key verwenden',
  keyNone: 'Kein Key zur Hand? Demo ohne Key',
  keyNotFound:
    'Kein Key erkannt. In der Demo können Sie trotzdem fortfahren – im Betrieb wäre die Freigabe hier gesperrt.',
  keyContinue: 'Demo: ohne Key fortfahren',
} satisfies NonNullable<PartialDictionary['workspaceBrain']>;

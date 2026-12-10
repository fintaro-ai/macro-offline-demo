import type { PartialDictionary } from '../../dictionary';

export default {
  sceneAgentTeamTitle: 'Agententeam: fünf Dateien gleichzeitig',
  sceneAgentTeamDescription:
    'Fünf Agenten arbeiten gleichzeitig an einem Projekt: Mara schreibt den Angebotstext, Noor füllt die Preistabelle, Lena entwirft die Begleitmail (ein Entwurf, der nie gesendet wird), Elias baut eine einseitige Übersicht und Pavel aktualisiert die Aufgabenliste. Eine Tafel zeigt jeden Agenten mit seiner Datei, und Sie können jeden einzeln anhalten.',

  boardLabel: 'Agententeam',
  boardTitle: 'Agententeam',
  progress: {
    one: '{{done}} von {{count}} fertig',
    other: '{{done}} von {{count}} fertig',
  },
  collapse: 'Tafel einklappen',
  expand: 'Tafel anzeigen',

  stateWriting: 'Schreibt',
  stateWaiting: 'Wartet',
  stateDone: 'Fertig',
  statePaused: 'Angehalten',
  stateStopped: 'Gestoppt',
  stateUnavailable: 'Nicht verfügbar',

  open: 'Öffnen',
  openLabel: '{{file}} öffnen',
  pause: 'Anhalten',
  pauseLabel: '{{name}} anhalten',
  resume: 'Fortsetzen',
  resumeLabel: '{{name}} fortsetzen',
  openFailed: '{{file}} konnte nicht geöffnet werden.',

  kindNote: 'Notiz',
  kindSheet: 'Tabelle',
  kindHtml: 'Webseite',
  kindMail: 'E-Mail-Entwurf',

  summaryTitle: 'Das Team ist fertig',
  summaryStoppedTitle: 'Der Durchlauf wurde gestoppt',
  summaryFiles: { one: '{{count}} Datei', other: '{{count}} Dateien' },
  summaryEdits: { one: '{{count}} Änderung', other: '{{count}} Änderungen' },
  summaryTime: '{{time}} Min.',
  summaryMailNote:
    'Die Begleitmail liegt als Entwurf in den Entwürfen. Sie wurde nicht gesendet.',
  runAgain: 'Noch einmal',
  close: 'Schließen',
} satisfies PartialDictionary;

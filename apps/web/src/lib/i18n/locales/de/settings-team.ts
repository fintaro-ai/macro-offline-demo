import type { PartialDictionary } from '../../dictionary';

export default {
  title: 'Team',
  general: 'Allgemein',
  save: 'Speichern',
  cancel: 'Abbrechen',
  name: 'Name',
  nameDescription: 'So heißt Ihr Team in Einladungen und in der Abrechnung.',
  nameOwnerOnly: 'Nur der Teaminhaber kann den Teamnamen ändern.',
  namePlaceholder: 'Teamnamen eingeben',
  slug: 'Kürzel',
  slugDescription:
    'Kurzer Code in Aufgabenverweisen wie ENG-42 (GitHub, Branch-Namen).',
  slugOwnerOnly: 'Nur der Teaminhaber kann das Teamkürzel ändern.',
  slugPlaceholder: 'Teamkürzel eingeben',
  slugSavedAs: 'Wird als {{slug}} gespeichert',
  slugCharacters:
    'Das Teamkürzel darf nur Buchstaben ohne Umlaute, Leerzeichen, Bindestriche und Unterstriche enthalten',
  slugEmpty: 'Das Teamkürzel darf nicht leer sein',
  slugTooLong: 'Das Teamkürzel darf höchstens {{max}} Zeichen lang sein',
  autolink: 'GitHub-Autolink',
  autolinkBefore: 'Tragen Sie',
  autolinkAfter:
    'in GitHub als Referenzpräfix ein und fügen Sie dann diese Ziel-URL ein.',
  copyTargetUrl: 'Ziel-URL kopieren',
  autolinkCopied: 'URL für den GitHub-Autolink kopiert',
  autolinkCopyFailed:
    'Die URL für den GitHub-Autolink konnte nicht kopiert werden',
  linkSharing: 'Standard für die Linkfreigabe',
  linkSharingDescription:
    'Mit dieser Linkfreigabe beginnen neu geteilte Einträge. Bei „Nur Personen mit Zugriff“ ist sie zunächst aus.',
  linkSharingScope: 'Standard für die Linkfreigabe',
  preventBlocked: 'Abschließen blockierter Aufgaben verhindern',
  deleteTeam: 'Team löschen',
  deleteBefore: 'Möchten Sie',
  deleteAfter:
    ' wirklich löschen? Das lässt sich nicht rückgängig machen, und alle Mitglieder verlieren den Zugriff.',
  deletePhrase: '{{name}} löschen',
  confirmBefore: 'Geben Sie zur Bestätigung',
  confirmAfter: 'ein.',
} satisfies NonNullable<PartialDictionary['settingsTeam']>;

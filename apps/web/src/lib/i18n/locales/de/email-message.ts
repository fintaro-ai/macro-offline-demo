import type { PartialDictionary } from '../../dictionary';

export default {
  me: 'Ich',
  meRecipient: 'mich',
  unknownSender: 'Unbekannt',
  toRecipients: 'an',
  from: 'Von',
  to: 'An',
  cc: 'Cc',
  bcc: 'Bcc',
  collapseHeader: 'Nachrichtenkopf einklappen',
  expandHeader: 'Nachrichtenkopf ausklappen',
  opened: 'Geöffnet',
  notOpened: 'Nicht geöffnet',
  notOpenedYet: 'Noch nicht geöffnet',
  openedAt: 'Geöffnet: {{time}}',
  openedTimes: {
    one: '{{count}}-mal geöffnet · zuerst {{first}} · zuletzt {{last}}',
    other: '{{count}}-mal geöffnet · zuerst {{first}} · zuletzt {{last}}',
  },
  showQuotedText: 'Zitierten Text anzeigen',
  relatedOccurrences: {
    one: '{{count}} zugehörigen Termin anzeigen',
    other: '{{count}} zugehörige Termine anzeigen',
  },
  viewOriginal: 'Ursprüngliche E-Mail anzeigen',
  downloadFile: '{{name}} herunterladen',
  removeFile: '{{name}} entfernen',
  attachmentUnavailable: 'Anhang nicht verfügbar',
  tryAgainPlease: 'Bitte versuchen Sie es erneut',
  calendarFile: 'Kalenderdatei',
  downloadIcs: '.ics herunterladen',
  close: 'Schließen',
  yes: 'Ja',
  maybe: 'Vielleicht',
  no: 'Nein',
  cancelled: 'Abgesagt',
  byOrganizer: 'von {{name}}',
  sharedEvent: 'Geteilter Termin',
  organizedBy: 'organisiert von {{name}}',
  updatedInCalendar: 'In Ihrem Kalender aktualisiert',
  updatedInvitation: 'Aktualisierte Einladung',
  fromOrganizer: 'von {{name}}',
  invitation: 'Einladung',
  onCalendar: 'In Ihrem Kalender.',
  eventAmbiguous:
    'Dieser Termin passt zu mehreren Konten. Öffnen Sie Ihren Kalender, um auszuwählen.',
  notOnCalendar: 'Nicht in Ihrem Kalender.',
  connectToAdd: 'Verbinden Sie einen Kalender, um diesen Termin hinzuzufügen.',
  checkingCalendar: 'Ihr verbundener Kalender wird geprüft…',
  eventUnavailable:
    'Der Kalender ist nicht verfügbar. Die gespeicherten Termindetails werden angezeigt.',
  sharedEventShort: 'Geteilter Termin.',
  sharedEventLong:
    'Geteilter Termin. Öffnen Sie die ursprüngliche E-Mail oder den Anhang, um ihn einem Kalender hinzuzufügen.',
  connectToRespond: 'Verbinden Sie einen Kalender, um aus Macro zu antworten.',
  invitationAmbiguous:
    'Diese Einladung passt zu mehreren Konten. Öffnen Sie Ihren Kalender, um auszuwählen.',
  invitationUnavailable:
    'Der Kalender ist nicht verfügbar. Die gespeicherten Einladungsdetails werden angezeigt.',
  calendarStale:
    'Ihr Kalender wird noch aktualisiert. Bis dahin sind keine Antworten möglich.',
  responseNotAllowed:
    'Ihr verbundener Kalender erlaubt keine Antwort auf diesen Termin.',
  savedInvitation: 'Gespeicherte Einladung.',
  savedInvitationLong:
    'Gespeicherte Einladung. Öffnen Sie die ursprüngliche E-Mail oder den Anhang für weitere Optionen.',
  calendarInvitationNamed: 'Kalendereinladung: {{title}}',
  sharedEventNamed: 'Geteilter Termin: {{title}}',
  untitledEvent: 'Termin ohne Titel',
  calendarNotification: 'Kalenderbenachrichtigung',
  retryCalendar: 'Kalender erneut laden',
  onlineMeeting: 'Onlinebesprechung',
  showFewer: 'Weniger anzeigen',
  moreAttendees: { one: '+{{count}} weitere', other: '+{{count}} weitere' },
  showLess: 'Weniger anzeigen',
  showMore: 'Mehr anzeigen',
  lastResponse: 'Letzte Antwort: {{response}}',
  yourResponse: 'Ihre Antwort',
  connectCalendar: 'Kalender verbinden',
  joinMeeting: 'Besprechung beitreten',
  join: 'Beitreten',
  openInCalendar: 'Im Kalender öffnen',
  respondingAs: 'Antwort als {{email}}',
  viewYourDay: 'Ihren Tag anzeigen',
  savingResponse: 'Antwort wird gespeichert…',
  addedToCalendar: 'Zu Ihrem Kalender hinzugefügt',
  refreshFailedKnown:
    'Der Kalender ist nicht verfügbar. Die zuletzt bekannten Details und Ihre Antwort werden angezeigt.',
  refreshFailedSaved:
    'Der Kalender ist nicht verfügbar. Die gespeicherten Einladungsdetails werden angezeigt.',
  yourDay: 'Ihr Tag',
  loadingDay: 'Ihr Tag wird geladen…',
  loadingCalendar: 'Kalender wird geladen…',
  thisInvitation: 'Diese Einladung',
  overlapsInvitation: 'Überschneidet sich mit dieser Einladung',
  dayTimeUnresolved:
    'Die Uhrzeit dieser Einladung ist nicht geklärt. Überschneidungen konnten deshalb nicht geprüft werden.',
  dayUnavailable:
    'Der Kalender ist nicht verfügbar. Überschneidungen konnten nicht geprüft werden.',
  daySyncing:
    'Der Kalender wird abgeglichen. Diese Übersicht ist möglicherweise unvollständig.',
  dayEmpty: 'Keine Termine an diesem Tag.',
  dayMoreEvents: 'Weitere Termine finden Sie in Ihrem Kalender.',
  aGuest: 'Ein Gast',
  thisEvent: 'dieser Termin',
  proposedNewTime: 'schlägt eine neue Zeit vor:',
  accepted: 'sagt zu:',
  declined: 'sagt ab:',
  respondedMaybe: 'sagt vielleicht zu:',
  repliedTo: 'antwortet auf:',
  timeNotIncluded: 'Die Uhrzeit fehlt in dieser Benachrichtigung',
  timeUnavailable:
    'Uhrzeit nicht verfügbar. Bitte die ursprüngliche E-Mail ansehen',
  allDay: 'Ganztägig',
  timezoneUnresolved:
    'Zeitzone nicht erkannt: {{zone}}. Prüfen Sie die ursprüngliche Einladung.',
  floatingTime: 'Uhrzeit ohne Zeitzone.',
  keepLocal: 'Fassung aus Macro behalten',
  useProvider: 'Fassung aus dem Postfach verwenden',
  recheck: 'Erneut prüfen',
  retrySend: 'Erneut senden',
  keepOriginal: 'Original behalten und fortfahren',
  operationFailed:
    'Der Vorgang konnte nicht abgeschlossen werden. Laden Sie diesen Entwurf neu und versuchen Sie es erneut.',
  mailboxReady:
    'Die Fassung aus dem Postfach ist bereit. Laden Sie den Entwurf neu, um weiterzuschreiben.',
  reloadDraft: 'Entwurf neu laden',
  confirmKeepOriginal:
    'Das Original im Postfach behalten und das Senden dieser Kopie erlauben? Prüfen Sie vorher das Original und die gesendeten E-Mails.',
  confirmRetrySend:
    'Diese E-Mail noch einmal senden? Der frühere Versuch hat die Empfänger möglicherweise schon erreicht.',
  confirmUseProvider:
    'Den in Macro gespeicherten Entwurf durch die Fassung aus dem Postfach ersetzen?',
  confirmKeepLocal:
    'Den Entwurf im Postfach durch die in Macro gespeicherte Fassung ersetzen?',
  acceptDuplicateReviewed:
    'Ich habe das Original geprüft und weiß, dass die E-Mail doppelt ankommen kann.',
  acceptDuplicate: 'Ich weiß, dass die E-Mail dadurch doppelt ankommen kann.',
  confirm: 'Bestätigen',
  cancel: 'Abbrechen',
  working: 'Wird ausgeführt…',
  movePending:
    'Der Wechsel des Posteingangs wird abgeschlossen. Sie können diese Kopie bearbeiten. Senden ist möglich, sobald der ursprüngliche Entwurf geklärt ist.',
  moveConflict:
    'Der ursprüngliche Entwurf wurde in seinem Postfach geändert. Behalten Sie ihn und fahren Sie hier fort, oder löschen Sie ihn dort und prüfen Sie erneut.',
  moveSourceSent:
    'Das Original wurde schon gesendet. Wenn Sie diese Kopie senden, kommt die E-Mail möglicherweise doppelt an.',
  moveReauthorization:
    'Verbinden Sie den ursprünglichen Posteingang erneut, um diesen Entwurf zu verschieben, oder behalten Sie das Original und fahren Sie hier fort.',
  moveOriginalRemains:
    'Der ursprüngliche Gmail-Entwurf bleibt in seinem Postfach. Prüfen Sie ihn, bevor Sie mit dieser Kopie fortfahren.',
  acceptingRemote:
    'Die Fassung aus dem Postfach wird geladen. Warten Sie auf den Abgleich, bevor Sie den Entwurf wieder öffnen.',
  senderRefused:
    'Der Server hat die Absenderadresse abgelehnt. Prüfen Sie die Absenderadresse in den E-Mail-Einstellungen, bevor Sie es erneut versuchen.',
  recipientRefusedNamed:
    'Der Server hat die E-Mail an {{recipient}} abgelehnt. Prüfen Sie die Empfängeradresse, bevor Sie es erneut versuchen.',
  recipientRefused:
    'Der Server hat eine Empfängeradresse abgelehnt. Prüfen Sie die Empfänger, bevor Sie es erneut versuchen.',
  messageRefused:
    'Der Server hat diese Nachricht vor der Zustellung abgelehnt. Prüfen Sie Größe und Inhalt, bevor Sie es erneut versuchen.',
  connectionUnavailable:
    'Es wurde nichts gesendet, weil der Mailserver nicht erreichbar war. Senden Sie die Nachricht erneut.',
  providerRejected:
    'Der Mailserver hat diese Nachricht abgelehnt. Prüfen Sie Empfängeradresse und Absendereinstellungen, bevor Sie es erneut versuchen.',
  notSubmitted:
    'Diese Nachricht wurde nicht gesendet. Versuchen Sie es erneut.',
  accessRevoked:
    'Der Zugriff auf diesen Posteingang hat sich geändert. Verbinden Sie ihn erneut oder bitten Sie die zuständige Person um Zugriff.',
  invalidContent:
    'Ihr E-Mail-Anbieter konnte diesen Entwurf nicht speichern. Ändern Sie die Nachricht oder die Anhänge und versuchen Sie es erneut.',
  draftConflict:
    'Dieser Entwurf wurde in Ihrem Postfach geändert. Wählen Sie, welche Fassung bleibt. In beiden Fällen wird der geplante Versand aufgehoben.',
  sendUnknown:
    'Die Zustellung konnte nicht bestätigt werden. Macro sendet nicht automatisch erneut. Prüfen Sie die gesendeten E-Mails oder prüfen Sie hier noch einmal.',
  writeUnknown:
    'Das Speichern eines Entwurfs oder Anhangs konnte nicht bestätigt werden. Ihre lokale Kopie bleibt erhalten. Prüfen Sie erneut, bevor Sie weiterschreiben.',
  operationCancelled:
    'Dieser Vorgang wurde abgebrochen. Ihre lokale Kopie bleibt erhalten.',
  operationNeedsAttention:
    'Dieser Vorgang braucht Ihre Aufmerksamkeit. Ihre lokale Kopie bleibt erhalten.',
  replyAllToMessage: 'Allen auf die Nachricht antworten',
  collapseOrUnselect: 'Nachricht einklappen oder Auswahl aufheben',
  replyToMessage: 'Auf Nachricht antworten',
  forwardMessage: 'Nachricht weiterleiten',
  markDone: 'Als erledigt markieren',
  markNotDone: 'Als nicht erledigt markieren',
  markUnread: 'Als ungelesen markieren',
  markRead: 'Als gelesen markieren',
  blockSender: 'Absender blockieren',
  senderSignal: 'Absender als wichtig einstufen',
  senderNoise: 'Absender als unwichtig einstufen',
  previousMessage: 'Vorherige Nachricht',
  nextMessage: 'Nächste Nachricht',
  toggleMessage: 'Nachricht aus- oder einklappen',
  expandAll: 'Alle Nachrichten ausklappen',
  draft: 'Entwurf',
  draftHint: 'Das ist ein E-Mail-Entwurf',
  emailActions: 'E-Mail-Aktionen',
  itemNavigation: 'Zwischen Einträgen wechseln',
  sharing: 'Teilen',
  actions: 'Aktionen',
  createTask: 'Aufgabe erstellen',
  email: 'E-Mail',
  loadFailed: 'Diese E-Mail konnte nicht geladen werden',
  properties: 'Eigenschaften',
  labels: 'Labels',
  references: 'Verweise',
  movedToTrash: 'In den Papierkorb verschoben',
  undo: 'Rückgängig',
  restoredFromTrash: 'Aus dem Papierkorb wiederhergestellt',
  restoreFailed: 'Das Wiederherstellen aus dem Papierkorb ist fehlgeschlagen',
  trashFailed: 'Das Verschieben in den Papierkorb ist fehlgeschlagen',
  menuShare: 'Teilen',
  menuMarkDone: 'Als erledigt markieren',
  menuMarkNotDone: 'Als nicht erledigt markieren',
  menuMarkUnread: 'Als ungelesen markieren',
  menuMarkRead: 'Als gelesen markieren',
  menuAskMacro: 'Macro fragen',
  menuMoveToFolder: 'In Ordner verschieben',
  menuDelete: 'Löschen',
  menuSenderSignal: 'Absender → Wichtig',
  menuSenderNoise: 'Absender → Sonstiges',
  menuBlockSender: 'Absender blockieren',
} satisfies NonNullable<PartialDictionary['emailMessage']>;

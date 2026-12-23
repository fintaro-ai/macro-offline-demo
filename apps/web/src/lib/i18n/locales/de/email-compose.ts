import type { PartialDictionary } from '../../dictionary';

export default {
  from: 'Von',
  to: 'An',
  cc: 'Cc',
  bcc: 'Bcc',
  subject: 'Betreff',
  fromLabel: 'Von:',
  toLabel: 'An:',
  ccLabel: 'Cc:',
  bccLabel: 'Bcc:',
  subjectLabel: 'Betreff:',
  ccBccFromLabel: 'Cc/Bcc, Von:',
  replyingTo: 'Antwort',
  replyingToNamed: 'Antwort an {{name}}',
  forwarding: 'Weiterleitung',
  forwardingNamed: 'Weiterleitung an {{name}}',
  showCcBcc: 'Cc/Bcc anzeigen',
  hideCcBcc: 'Cc/Bcc ausblenden',
  sendingInbox: 'Sendender Posteingang',
  selectSendingInbox: 'Sendenden Posteingang wählen',
  fromAddress: 'Absenderadresse',
  recipientsPlaceholder: 'Macro-Nutzer oder E-Mail-Adressen',
  moreRecipients: {
    one: ' und {{count}} weitere…',
    other: ' und {{count}} weitere…',
  },
  sendEmail: 'E-Mail senden',
  scheduleSend: 'Senden planen',
  updateSchedule: 'Zeitplan ändern',
  sendAndMarkDone: 'Senden und als erledigt markieren',
  attach: 'Anhängen',
  attachFiles: 'Dateien anhängen',
  insertImage: 'Bild einfügen',
  format: 'Formatieren',
  deleteDraft: 'Entwurf löschen',
  deleteDraftMenu: 'Entwurf löschen',
  saveDraftMenu: 'Entwurf speichern',
  discard: 'Verwerfen',
  discardDraft: 'Entwurf verwerfen',
  draftOptions: 'Entwurfsoptionen',
  goBack: 'Zurück',
  closeDraft: 'Entwurf schließen',
  closeReply: 'Antwort schließen',
  editTo: 'Empfänger unter „An“ bearbeiten',
  editCc: 'Empfänger unter „Cc“ bearbeiten',
  editBcc: 'Empfänger unter „Bcc“ bearbeiten',
  editSubject: 'Betreff bearbeiten',
  editMessage: 'Nachricht bearbeiten',
  selectLastMessage: 'Letzte Nachricht auswählen',
  dropToAttach: 'Dateien zum Anhängen hier ablegen',
  mentionFiles: 'Mit `@` auf Dateien verweisen',
  replyPlaceholder:
    'Antworten. Mit @ Dateien teilen oder Personen in Cc setzen',
  forwardPlaceholder:
    'Weiterleiten. Mit @ Dateien teilen oder Personen in Cc setzen',
  uploadUnfinished: '{{name}} (Upload nicht abgeschlossen)',
  linkedAttachments:
    'Verknüpfte Cloud-Anhänge finden Sie in der ursprünglichen Outlook-Nachricht. Teilen Sie die Links aus Outlook, um sie in diese Weiterleitung aufzunehmen.',
  openInOutlook: 'In Outlook öffnen',
  signature: 'Signatur',
  signaturePreview: 'Vorschau der Signatur',
  signatureHint: 'Ihre Signatur bearbeiten Sie unter Einstellungen → E-Mail.',
  signatureOmit: 'Signatur weglassen',
  removeWatermark: 'Mit einem Abo entfällt der Hinweis',
  openAttachmentFailed: 'Dieser Anhang konnte nicht geöffnet werden',
  loadingDraft: 'Entwurf wird geladen…',
  localDraftFailed: 'Der lokale Entwurf konnte nicht geladen werden.',
  draftFailed: 'Dieser Entwurf konnte nicht geladen werden.',
  retry: 'Erneut versuchen',
  reload: 'Neu laden',
  retryDiscard: 'Verwerfen wiederholen',
  keepEditing: 'Weiter bearbeiten',
  addedToCc: '{{email}} zu Cc hinzugefügt',
  draftEmail: 'E-Mail-Entwurf',
  isDraftEmail: 'Das ist ein E-Mail-Entwurf.',
  emailTo: 'E-Mail an {{name}}',
  emailToTwo: 'E-Mail an {{first}} und {{second}}',
  emailToMany: 'E-Mail an {{names}} und weitere',
  unknown: 'Unbekannt',
  subjectLimit:
    'Der Betreff hat {{length}} Zeichen. Outlook erlaubt {{limit}}.',
  quotedText: 'zitierter Text',
  forwardedMessage: 'weitergeleitete Nachricht',
  showQuoted: 'Zitierten Text anzeigen',
  hideQuoted: 'Zitierten Text ausblenden',
  showForwarded: 'Weitergeleitete Nachricht anzeigen',
  hideForwarded: 'Weitergeleitete Nachricht ausblenden',
  customDate: 'Eigenes Datum',
  customDateOption: 'Eigenes Datum…',
  selectDate: 'Datum wählen',
  enterDate: 'Datum oder Zeitspanne eingeben',
  noDates: 'Kein Datum passt zu „{{query}}“',
  time: 'Uhrzeit',
  useQueriesLike: 'Eingaben wie',
  or: ' oder',
  invalidDate: 'Ungültiges Datum',
  currentLabel: 'Aktuell:',
  clear: 'Löschen',
  pickFromCalendar: 'Im Kalender wählen',
  sendTimeLocked:
    'Die Sendezeit kann während der Zustellung oder Wiederherstellung nicht geändert werden.',
  chooseSendTime: 'Sendezeit wählen',
  sendTimeSet: 'Sendezeit: {{time}}. Zum Ändern öffnen.',
  proposedTime:
    'Vorgeschlagene Sendezeit {{time}}. Die E-Mail bleibt für {{confirmed}} geplant, bis Sie „Zeitplan ändern“ wählen.',
  scheduledOpenMobile:
    'Geplant für {{time}}. Öffnen, um eine neue Zeit vorzuschlagen oder die Planung aufzuheben.',
  scheduledOpen:
    'Geplant für {{time}}. Öffnen, um eine neue Zeit vorzuschlagen.',
  scheduleSendTime: 'Sendezeit planen',
  discardProposed: 'Vorgeschlagene Zeit verwerfen',
  clearTime: 'Zeit entfernen',
  proposedLabel: 'Vorgeschlagen:',
  scheduledLabel: 'Geplant:',
  scheduleStays:
    'Der ursprüngliche Zeitplan gilt, bis die Änderung übernommen ist.',
  cancelBeforeEditing:
    'Heben Sie die Planung auf, bevor Sie die Nachricht bearbeiten.',
  cancellingSchedule: 'Planung wird aufgehoben…',
  cancelSchedule: 'Planung aufheben',
  scheduledSend: 'Geplanter Versand: {{time}}',
  cancel: 'Abbrechen',
  clearSendTime: 'Sendezeit entfernen',
  deliveryUnconfirmed: 'Zustellung nicht bestätigt',
  sending: 'Wird gesendet',
  sendingNow: 'Wird gesendet…',
  stillSending: 'Wird noch gesendet…',
  maybeSent:
    'Diese E-Mail wurde möglicherweise schon gesendet. Prüfen Sie „Gesendet“. Es wird nicht automatisch erneut gesendet.',
  deliveryStarted:
    'Die Zustellung hat begonnen. Abbrechen ist nicht mehr möglich.',
  checkStatus: 'Status prüfen',
  checkDeliveryStatus: 'Zustellstatus prüfen',
  sendFailedBefore: 'Senden vor der Zustellung fehlgeschlagen',
  cancelToRestore:
    'Brechen Sie ab, um diesen Entwurf wiederherzustellen und vor dem erneuten Senden zu prüfen.',
  restoreDraft: 'Entwurf wiederherstellen',
  restoreFailedDraft: 'Fehlgeschlagenen geplanten Entwurf wiederherstellen',
  scheduledFor: 'Geplant für {{time}}',
  updateTo: 'Änderung auf {{time}}. Bis dahin gilt der ursprüngliche Zeitplan',
  cancelChange: 'Änderung verwerfen',
  cancelScheduleChange: 'Änderung des Zeitplans verwerfen',
  cancelScheduledSend: 'Geplanten Versand abbrechen',
  cancelling: 'Wird abgebrochen…',
  sendsAt: 'Versand: {{time}}',
  scheduledHint:
    'Geplant für {{time}}. Über die Sendezeit können Sie eine Änderung vorschlagen oder die Planung aufheben.',
  hasBeenSent: 'Diese E-Mail wurde gesendet.',
  alreadySent: 'Diese E-Mail wurde schon gesendet.',
  draftGone: 'Dieser Entwurf ist nicht mehr verfügbar.',
  publicNow: 'Die Empfänger können diese Datei jetzt ansehen',
  publicNowDetail: 'Die Datei ist jetzt öffentlich, nur zum Ansehen',
  publicFailed: 'Die Empfänger können diese Datei möglicherweise nicht ansehen',
  publicFailedDetail:
    'Bitten Sie die Person, der das Dokument gehört, die Freigabe zu ändern',
  savingAsNew: 'Ihre Änderungen werden als neuer Entwurf gespeichert.',
  newerReplyKept:
    'Ihre neuere Antwort bleibt erhalten. Die frühere Nachricht wurde nicht wieder geöffnet.',
  draftNotSynced: 'Der Entwurf konnte nicht abgeglichen werden',
  draftSaveFailed: 'Der Entwurf konnte nicht gespeichert werden',
  draftDeleteFailed: 'Der Entwurf konnte nicht gelöscht werden',
  scheduledSentUpdated:
    'Diese geplante E-Mail wurde gesendet. Die Ansicht wurde aktualisiert.',
  changeInboxFailed:
    'Der Posteingang konnte nicht gewechselt werden. Wählen Sie denselben Posteingang noch einmal.',
  retryInboxChange: 'Wechsel wiederholen',
  loadingSenders: 'Absenderadressen werden geladen…',
  loadingAccounts: 'E-Mail-Konten werden geladen…',
  sendNoRecipients: 'Die E-Mail wurde nicht gesendet: Es fehlt ein Empfänger',
  emailFailed: 'Die E-Mail konnte nicht gesendet werden',
  sendNoAccounts:
    'Die E-Mail wurde nicht gesendet: Die E-Mail-Konten konnten nicht geladen werden',
  sendNotConnected:
    'Die E-Mail wurde nicht gesendet: Es ist kein E-Mail-Konto verbunden',
  isScheduled:
    'Diese E-Mail ist für {{time}} geplant. Wählen Sie eine neue Zeit oder heben Sie die Planung auf, um sie zu bearbeiten.',
  scheduledForHint:
    'Geplant für {{time}}. Wählen Sie eine neue Zeit oder heben Sie die Planung auf, um die E-Mail zu bearbeiten.',
  sendFailed: 'Die E-Mail konnte nicht gesendet werden',
  restoreThreadFailed:
    'Der Thread konnte nicht in den Posteingang zurückgelegt werden',
  sentNotDone:
    'E-Mail gesendet, der Thread konnte aber nicht als erledigt markiert werden',
  cancelBeforeDeleting:
    'Heben Sie die Planung auf, bevor Sie diesen Entwurf löschen.',
  changedElsewhere:
    'Der Entwurf wurde an anderer Stelle geändert. Ihr neuerer Text bleibt als neuer Entwurf erhalten.',
  attachmentsNotCopied:
    'Bereits gespeicherte Anhänge konnten nicht in den neuen Entwurf übernommen werden. Bitte hängen Sie die Dateien erneut an.',
  scheduledElsewhere:
    'Diese E-Mail wurde in einem anderen Tab geplant. Ihr neuerer Text bleibt als neuer Entwurf erhalten.',
  scheduledForCancel:
    'E-Mail für {{time}} geplant. Heben Sie die Planung auf, um sie zu bearbeiten.',
  scheduleCancelledEditable:
    'Planung aufgehoben. Sie können diese E-Mail wieder bearbeiten.',
  sentWhileEditing:
    'Die geplante E-Mail wurde gesendet, während Sie geschrieben haben. Ihr neuerer Text bleibt als neuer Entwurf erhalten und wurde nicht gesendet.',
  alreadySentKept:
    'Diese E-Mail wurde schon gesendet. Ihr neuerer Text bleibt als neuer Entwurf erhalten und wurde nicht gesendet.',
  scheduledSent: 'Geplante E-Mail gesendet',
  queuedLocked:
    'In der Warteschlange zum Senden. Brechen Sie das Senden ab, bevor Sie weiterschreiben.',
  scheduling: 'E-Mail wird geplant…',
  updatingSchedule: 'Zeitplan wird geändert…',
  uploadingShared: 'Dateien zum Teilen werden hochgeladen…',
  selectRecipient: 'Bitte wählen Sie mindestens einen Empfänger',
  enterMessage: 'Bitte geben Sie eine Nachricht ein',
  enterSubject: 'Bitte geben Sie einen Betreff ein',
  noLinkedAccount:
    'Das verbundene E-Mail-Konto wurde nicht gefunden. Wählen Sie einen sendenden Posteingang.',
  attachmentsExceed: 'Die Anhänge sind größer als {{limit}}',
  shareLinkQuestion:
    '„{{name}}“ ist als Anhang zu groß. Stattdessen in Macro hochladen und einen Link nur zum Ansehen teilen?',
  shareLinksQuestion: {
    one: '{{count}} Dateien sind als Anhang zu groß. Stattdessen in Macro hochladen und Links nur zum Ansehen teilen?',
    other:
      '{{count}} Dateien sind als Anhang zu groß. Stattdessen in Macro hochladen und Links nur zum Ansehen teilen?',
  },
  shareLink: 'Link teilen',
  shareLinks: 'Links teilen',
  savedOnDevice: 'Auf diesem Gerät gespeichert, Abgleich steht aus',
  untilOnline:
    'Änderungen bleiben auf diesem Gerät, bis Sie wieder online sind.',
  untilSync:
    'Änderungen bleiben auf diesem Gerät, bis der Abgleich weiterläuft.',
  statusUnreadable:
    'Der Status des lokalen Entwurfs konnte nicht gelesen werden.',
  retryToCheck:
    'Versuchen Sie es erneut, um den gespeicherten Entwurf zu prüfen.',
  statusUnreadableRetry:
    'Der Status des lokalen Entwurfs konnte nicht gelesen werden. Versuchen Sie es erneut, um den gespeicherten Entwurf zu prüfen.',
  syncUnavailable: 'Der Abgleich der Entwürfe ist nicht verfügbar',
  changesPreserved:
    'Ausstehende Änderungen bleiben erhalten. Aktualisieren Sie Macro oder laden Sie es neu.',
  notSavedOnDevice:
    'Die Änderungen konnten auf diesem Gerät nicht gespeichert werden',
  keepOpen: 'Lassen Sie dieses Fenster offen, bis das Speichern gelingt.',
  discardUnconfirmed: 'Das Verwerfen konnte nicht bestätigt werden.',
  saveUnconfirmed: 'Das letzte Speichern konnte nicht bestätigt werden.',
  serverNotSaved: 'Der Server konnte diesen Entwurf nicht speichern.',
  draftNotSaved: 'Der Entwurf konnte nicht gespeichert werden',
  editsStillHere:
    'Ihre Änderungen sind noch hier. Speichern Sie sie als neuen Entwurf, bevor Sie schließen.',
  saveAsNew: 'Als neuen Entwurf speichern',
  draftNotSavedDevice:
    'Der Entwurf konnte auf diesem Gerät nicht gespeichert werden',
  offline: 'Sie sind offline',
  attachOffline:
    'Offline können Sie keine Anhänge hinzufügen. Stellen Sie die Verbindung her und versuchen Sie es erneut.',
  writeFirst: 'Schreiben Sie eine Nachricht, bevor Sie senden.',
  reconnectToSend: 'Stellen Sie die Verbindung her, um diese E-Mail zu senden.',
  waitForMedia:
    'Warten Sie, bis Bilder und Videos hochgeladen sind, oder entfernen Sie sie.',
  refusalNotSaved: 'Entwurf nicht gespeichert',
  refusalSyncing: 'Der Entwurf wird noch abgeglichen, versuchen Sie es erneut',
  refusalAttachment: 'Anhang nicht hochgeladen',
  refusalUploading: 'Dateien werden noch hochgeladen',
  undo: 'Rückgängig',
  queuedToSend: 'E-Mail in der Warteschlange zum Senden',
  emailSent: 'E-Mail gesendet',
  recoverHint:
    'Öffnen Sie die Unterhaltung oder die Entwürfe, um den Entwurf wiederherzustellen.',
  checkSentMail:
    'Prüfen Sie Ihre gesendeten E-Mails. Es wird nicht automatisch erneut gesendet.',
  cannotUnschedule:
    'Diese E-Mail wurde schon gesendet, die Planung lässt sich nicht mehr aufheben.',
  undoScheduleFailed:
    'Der geplante Versand konnte nicht rückgängig gemacht werden',
  scheduleCancelled: 'Planung aufgehoben.',
  cancelledNotReopened:
    'Planung aufgehoben, der Entwurf konnte aber nicht geöffnet werden. Sehen Sie in den Entwürfen nach.',
  chooseValidTime: 'Wählen Sie eine gültige Sendezeit.',
  timePassed: 'Diese Sendezeit ist vorbei. Wählen Sie eine spätere Zeit.',
  updateScheduleFailed: 'Der Zeitplan konnte nicht geändert werden',
  scheduleFailed: 'Die E-Mail konnte nicht geplant werden',
  notReadyToSchedule:
    'Der Entwurf kann noch nicht geplant werden. Beheben Sie Speicher- oder Verbindungsfehler und versuchen Sie es erneut',
  scheduledNotDone:
    'E-Mail geplant, der Thread konnte aber nicht als erledigt markiert werden',
  viewMessage: 'Nachricht anzeigen',
  rescheduled: 'E-Mail neu geplant',
  scheduled: 'E-Mail geplant',
  cancelScheduleFailed: 'Die Planung konnte nicht aufgehoben werden',
  checkStatusFailed:
    'Der Zustellstatus konnte nicht geprüft werden. Versuchen Sie es erneut, sobald Sie eine Verbindung haben.',
  queuedConflict:
    'Dieser Entwurf wurde in Ihrem Postfach geändert. Brechen Sie ab, um ihn wiederherzustellen, und wählen Sie dann die Fassung.',
  queuedRejected:
    'Ihr E-Mail-Anbieter hat das Senden abgelehnt. Brechen Sie ab, um diesen Entwurf wiederherzustellen.',
  queuedAccess:
    'Der Zugriff auf diesen Posteingang hat sich geändert. Brechen Sie ab, um diesen Entwurf wiederherzustellen.',
  queuedInvalid:
    'Ihr E-Mail-Anbieter konnte diesen Entwurf nicht speichern. Brechen Sie ab, um ihn wiederherzustellen, und ändern Sie Nachricht oder Anhänge.',
  queuedCancel: 'Brechen Sie ab, um diesen Entwurf wiederherzustellen.',
  sendFailedReason: 'Senden vor der Zustellung fehlgeschlagen. {{reason}}',
  queuedSends: 'E-Mails in der Warteschlange',
  loadMoreSends: 'Weitere laden',
  updateStatusFailed: 'Der Zustellstatus konnte nicht aktualisiert werden',
  noSubject: '(Kein Betreff)',
  statusScheduled: 'Geplant',
  unconfirmedShort:
    'Zustellung nicht bestätigt. Prüfen Sie die gesendeten E-Mails. Es wird nicht automatisch erneut gesendet.',
  cancelAndRestore: 'Abbrechen und wiederherstellen',
  sendCancelled: 'Senden abgebrochen',
  unconfirmedLong:
    'Zustellung nicht bestätigt. Ihre E-Mail wurde möglicherweise schon gesendet. Prüfen Sie Ihre gesendeten E-Mails. Es wird nicht automatisch erneut gesendet.',
  needsAttention:
    'Beim Senden gab es ein Problem. Brechen Sie ab, um diesen Entwurf wiederherzustellen.',
  cancellationPending: 'Abbruch steht aus',
  checkingAcceptance: 'Annahme durch den Server wird geprüft',
  queuedOnDevice: 'Auf diesem Gerät in der Warteschlange',
  cancelSendFailed: 'Das Senden konnte nicht abgebrochen werden',
  checkSendFailed: 'Der Sendestatus konnte nicht geprüft werden',
  viewSaved: 'Gespeicherte Nachricht anzeigen',
  cancellingSend: 'Senden wird abgebrochen…',
  waitingConfirmation: 'Warten auf Bestätigung',
  tooLate: 'Zu spät zum Rückgängigmachen',
  deliveryHasStarted: 'Die Zustellung hat schon begonnen',
  undoSendFailed: 'Das Senden konnte nicht rückgängig gemacht werden',
  wasAlreadySent: 'Die E-Mail wurde schon gesendet',
} satisfies NonNullable<PartialDictionary['emailCompose']>;

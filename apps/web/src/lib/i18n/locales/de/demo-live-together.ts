import type { PartialDictionary } from '../../dictionary';

// Demo-Builds (src/demo/live-together): „Zusammen live“, formelles „Sie“.
export default {
  title: 'Zusammen live',
  intro:
    'Zeigen Sie auf einem zweiten Gerät, worauf es ankommt: mit Zeiger und kurzen Notizen. Inhalte und Dateien bleiben auf jedem Gerät.',
  thisDevice: 'Dieses Gerät',
  secondDevice: 'Zweites Gerät',
  deviceA: 'Gerät A',
  deviceB: 'Gerät B',
  you: 'Sie',
  start: 'Live starten',
  haveInvite: 'Einladung erhalten? Beitreten',
  join: 'Beitreten',
  cancel: 'Abbrechen',

  scanHint: 'Mit der Kamera von {{device}} scannen',
  copyLink: 'Link kopieren',
  copyCode: 'Code kopieren',
  share: 'Teilen',
  copyManual: 'Text markiert. Mit Strg+C oder ⌘C kopieren.',
  expiresIn: 'Einladung läuft in {{time}} ab',
  replyLabel: 'Antwort von {{device}}',
  replyPlaceholder: 'Antwort hier einfügen',
  connect: 'Verbinden',

  inviteFrom: 'Einladung von {{device}}',
  joinPrivacy:
    'Nur Ihr Zeiger (wenn eingeschaltet) und Notizen, die Sie senden, gehen an {{device}}.',
  pasteInvite: 'Einladung einfügen',

  replyHint:
    'Senden Sie diese Antwort an {{device}}, zum Beispiel als Nachricht.',
  shareReply: 'Antwort teilen',
  copyReply: 'Antwort kopieren',
  inviteLinkField: 'Einladungslink',
  inviteCodeField: 'Einladungscode',
  replyField: 'Ihre Antwort',
  guestLinkField: 'Link für {{device}}',
  waitingForAccept: 'Wartet, bis {{device}} Ihre Antwort einfügt',
  askNewInvite: 'Bitten Sie {{device}} um eine neue Einladung.',
  pasteNewInvite: 'Neue Einladung einfügen',
  hostGuestInTerminal: 'Gast-Link steht im Terminal.',

  connecting: 'Verbindet …',
  waiting: 'Wartet auf {{device}}',
  connectedWith: 'Verbunden mit {{device}}',
  liveWith: 'Live mit {{device}}',
  disconnected: 'Getrennt',

  viaDirect: 'direkt im lokalen Netz',
  viaWlan: 'über den Host im WLAN',
  viaTailscale: 'über Tailscale',
  viaLocal: 'auf diesem Computer (Test)',
  shortViaDirect: 'Direkt verbunden',
  shortViaWlan: 'Über Host im WLAN',
  shortViaTailscale: 'Über Tailscale',
  shortViaLocal: 'Lokaler Test',

  pointer: 'Zeiger teilen',
  pointerHint:
    '{{device}} sieht, wohin Sie zeigen. Jedes Gerät behält seine eigene Ansicht.',

  notes: 'Notizen',
  noNotes: 'Noch keine Notizen',
  notePlaceholder: 'Kurze Notiz an {{device}}',
  counter: '{{count}} / 600',
  send: 'Senden',
  noteFrom: 'Notiz von {{device}}',
  notesFrom: {
    one: '{{count}} Notiz von {{device}}',
    other: '{{count}} Notizen von {{device}}',
  },
  reply: 'Antworten',

  end: 'Beenden',
  endSession: 'Sitzung beenden',
  newInvite: 'Neue Einladung',

  reasonPeerLeft: '{{device}} hat die Sitzung beendet.',
  reasonLost: 'Verbindung zu {{device}} verloren.',
  reasonSelf: 'Sie haben die Sitzung beendet.',
  reasonExpired: 'Die Einladung ist abgelaufen.',
  reasonInUse: 'Dieser Link ist schon in einem anderen Tab geöffnet.',
  reasonInvalid: 'Dieser Link ist ungültig.',
  reasonOver: 'Diese Sitzung ist beendet.',
  reasonUnreachable:
    'Host nicht erreichbar. Sind beide Geräte im selben Netzwerk?',
  reasonNotPrivate: 'Live-Links funktionieren nur im privaten Netzwerk.',
  reasonNoPath:
    'Kein direkter Weg gefunden. Beide Geräte müssen im selben WLAN sein.',
  reasonNoWebrtc: 'Dieser Browser kann nicht direkt verbinden.',
  reasonInterrupted: 'Verbindung unterbrochen.',
  reasonBadCode: 'Das ist kein gültiger Code. Bitte vollständig kopieren.',
  reasonNotReply: 'Das ist eine Einladung, keine Antwort.',
  reasonNotInvite: 'Das ist eine Antwort, keine Einladung.',
  reasonStaleReply:
    'Diese Antwort gehört zu einer anderen Einladung. Bitte die Antwort auf diese Einladung einfügen.',
  hostNewLinks: 'Für eine neue Sitzung braucht es neue Links vom Host.',
  hostGone: 'Host nicht mehr erreichbar',
  hostGoneBody:
    'Ein Teil der App konnte nicht laden. Was schon offen ist, funktioniert weiter. Neu laden, sobald der Host wieder läuft.',

  techTitle: 'Für Technik',
  techBody:
    'Geräte lassen sich auch über einen eigenen Host im WLAN oder über Tailscale verbinden.',
  mapOpen: 'Netzplan öffnen',
  menuItem: 'Zusammen live',
  railLabel: 'Zusammen live öffnen',
  panelSectionBody: 'Zwei Geräte koppeln und gemeinsam zeigen.',
  a11yQr: 'QR-Code zum Beitreten',
  a11yQrReply: 'QR-Code mit der Antwort',
} satisfies PartialDictionary['demoLiveTogether'];

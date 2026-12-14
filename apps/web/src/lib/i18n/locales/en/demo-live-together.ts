// Demo builds only (src/demo/live-together): two devices point things out
// together with a pointer and short notes ("Zusammen live").
export default {
  title: 'Live together',
  intro:
    'Point things out on a second device with a pointer and short notes. Content and files stay on each device.',
  thisDevice: 'This device',
  secondDevice: 'Second device',
  deviceA: 'Device A',
  deviceB: 'Device B',
  you: 'You',
  start: 'Go live',
  haveInvite: 'Got an invite? Join',
  join: 'Join',
  cancel: 'Cancel',

  scanHint: 'Scan with the camera on {{device}}',
  copyLink: 'Copy link',
  copyCode: 'Copy code',
  share: 'Share',
  copyManual: 'Text selected. Press Ctrl+C or ⌘C to copy.',
  expiresIn: 'Invite expires in {{time}}',
  replyLabel: 'Reply from {{device}}',
  replyPlaceholder: 'Paste the reply here',
  connect: 'Connect',

  inviteFrom: 'Invite from {{device}}',
  joinPrivacy:
    'Only your pointer (when on) and the notes you send reach {{device}}.',
  pasteInvite: 'Paste invite',

  replyHint: 'Send this reply to {{device}}, for example in a message.',
  shareReply: 'Share reply',
  copyReply: 'Copy reply',
  inviteLinkField: 'Invite link',
  inviteCodeField: 'Invite code',
  replyField: 'Your reply',
  guestLinkField: 'Link for {{device}}',
  waitingForAccept: 'Waiting for {{device}} to paste your reply',
  askNewInvite: 'Ask {{device}} for a new invite.',
  pasteNewInvite: 'Paste a new invite',
  hostGuestInTerminal: 'The guest link is in the terminal.',

  connecting: 'Connecting…',
  waiting: 'Waiting for {{device}}',
  connectedWith: 'Connected to {{device}}',
  liveWith: 'Live with {{device}}',
  disconnected: 'Disconnected',

  viaDirect: 'directly on the local network',
  viaWlan: 'through the host on Wi-Fi',
  viaTailscale: 'through Tailscale',
  viaLocal: 'on this computer (test)',
  shortViaDirect: 'Direct link',
  shortViaWlan: 'Via host on Wi-Fi',
  shortViaTailscale: 'Via Tailscale',
  shortViaLocal: 'Local test',

  pointer: 'Share pointer',
  pointerHint:
    '{{device}} sees where you point. Each device keeps its own view.',

  notes: 'Notes',
  noNotes: 'No notes yet',
  notePlaceholder: 'Short note to {{device}}',
  counter: '{{count}} / 600',
  send: 'Send',
  noteFrom: 'Note from {{device}}',
  notesFrom: {
    one: '{{count}} note from {{device}}',
    other: '{{count}} notes from {{device}}',
  },
  reply: 'Reply',

  end: 'End',
  endSession: 'End session',
  newInvite: 'New invite',

  reasonPeerLeft: '{{device}} ended the session.',
  reasonLost: 'Lost the connection to {{device}}.',
  reasonSelf: 'You ended the session.',
  reasonExpired: 'The invite expired.',
  reasonInUse: 'This link is already open in another tab.',
  reasonInvalid: "This link isn't valid.",
  reasonOver: 'This session has ended.',
  reasonUnreachable:
    "Can't reach the host. Are both devices on the same network?",
  reasonNotPrivate: 'Live links only work on a private network.',
  reasonNoPath:
    'No direct path found. Both devices need to be on the same Wi-Fi.',
  reasonNoWebrtc: "This browser can't connect directly.",
  reasonInterrupted: 'Connection interrupted.',
  reasonBadCode: "That isn't a valid code. Copy all of it.",
  reasonNotReply: "That's an invite, not a reply.",
  reasonStaleReply:
    'This reply belongs to another invite. Paste the reply to this invite.',
  reasonNotInvite: "That's a reply, not an invite.",
  hostNewLinks: 'A new session needs new links from the host.',
  hostGone: 'Host no longer reachable',
  hostGoneBody:
    "Part of the app couldn't load. What's already open keeps working. Reload once the host runs again.",

  techTitle: 'For IT',
  techBody:
    'Devices can also connect through your own host on Wi-Fi or Tailscale.',
  mapOpen: 'Open network map',
  menuItem: 'Live together',
  railLabel: 'Open Live together',
  panelSectionBody: 'Pair two devices and point things out together.',
  a11yQr: 'QR code to join',
  a11yQrReply: 'QR code with the reply',
};

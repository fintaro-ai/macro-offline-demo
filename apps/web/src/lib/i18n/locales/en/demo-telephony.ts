/**
 * The offline demo's telephony: the simulated Dialpad consent page and the
 * phone simulation in the demo controls (`src/demo/telephony`).
 */
export default {
  title: 'Telephony (simulation)',
  note: 'Macro has no phone service of its own. Real numbers come in through Dialpad (Settings → Integrations) and WhatsApp. Everything here is simulated in this browser.',
  dialpadConnected: 'Dialpad connected: {{line}}',
  dialpadNotConnected: 'Dialpad is not connected',
  importCall: 'New phone call (Dialpad)',
  connectDialpad: 'Connect in Settings',
  callHeading: 'In the open call',
  noCall: 'Start or join a call to simulate phone participants.',
  dialInInfo: 'Dial-in: {{number}} · PIN {{pin}}',
  dialIn: 'Simulate a phone dial-in',
  dialOutLabel: 'Number to call',
  dialOut: 'Call number',
  ringing: 'Calling {{number}}…',
  invalidNumber: 'Enter a phone number with its country code, e.g. +43.',
  phoneParticipant: 'Phone {{number}}',
  hangUp: 'Hang up',
  hangUpLabel: 'Hang up {{name}}',
  consentTitle: 'Connect Dialpad to Macro',
  consentDescription:
    'Macro imports the calls on your Dialpad number into Calls, with transcripts and summaries.',
  consentLine: 'Phone number',
  consentDemoLine: 'Demo line',
  consentOwnNumber: 'My own number',
  consentOwnNumberPlaceholder: '+43 1 555 0100',
  consentInvalid: 'Enter a phone number with its country code.',
  consentScopes: 'Macro will be able to:',
  consentScopeCalls: 'Read your call history',
  consentScopeTranscripts: 'Read transcripts and AI recaps of answered calls',
  consentScopeContacts: 'Read the names of your Dialpad contacts',
  consentNote:
    'Simulation: nothing connects to Dialpad, and nothing leaves this browser.',
  consentDone:
    'Dialpad is connected. You can close this tab; Macro finishes setup in a few seconds.',
  consentCancelled: 'Connecting was cancelled. You can close this tab.',
  consentBack: 'Back to Macro',
  consentExpired:
    'This connection request has expired. Start again in Settings → Integrations.',
};

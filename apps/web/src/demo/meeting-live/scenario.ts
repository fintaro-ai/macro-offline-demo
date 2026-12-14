import type { DemoLocale } from '../store/types';
import type { MeetingLine } from './meeting-engine.mjs';

export const INTERVAL_MS = 5000;

/** Both languages share the same turns so switching language keeps the playhead. */
export function pilotMeeting(locale: DemoLocale): MeetingLine[] {
  const say = (de: string, en: string) => (locale === 'de' ? de : en);

  return [
    {
      speaker: 'Mila',
      text: say(
        'Können wir den neuen Kalender am Montag für alle Teams öffnen?',
        'Can we open the new calendar to all teams on Monday?'
      ),
      insight: {
        suggestion: say(
          'Wie viele Teams kann der Support am ersten Tag betreuen?',
          'How many teams can support help on day one?'
        ),
      },
    },
    {
      speaker: 'Noah',
      text: say(
        'Für zwei Teams haben wir genug Zeit. Bei fünf wird es eng.',
        'We have time for two teams. Five would be a stretch.'
      ),
      insight: {
        suggestion: say(
          'Schlagen Sie einen Pilotstart mit zwei Teams vor. Wer macht mit?',
          'Suggest a two-team pilot. Who could take part?'
        ),
      },
    },
    {
      speaker: 'Ari',
      text: say(
        'Design und Vertrieb haben schon zugesagt. Ich schicke ihnen bis Freitag die Einladungen.',
        'Design and Sales have volunteered. I’ll send their invitations by Friday.'
      ),
      insight: {
        task: say(
          'Ari · Bis Freitag beide Teams einladen',
          'Ari · Invite both teams by Friday'
        ),
        suggestion: say(
          'Bestätigen Sie die beiden Teams und den Starttermin.',
          'Confirm the two teams and their start date.'
        ),
      },
    },
    {
      speaker: 'Mila',
      text: say(
        'Abgemacht. Am Montag starten nur Design und Vertrieb.',
        'Agreed. Only Design and Sales will start on Monday.'
      ),
      insight: {
        decision: say(
          'Pilotstart am Montag mit Design und Vertrieb',
          'Monday pilot with Design and Sales'
        ),
        suggestion: say(
          'Woran erkennen wir, ob wir für die übrigen Teams bereit sind?',
          'How will we know when we’re ready for the other teams?'
        ),
      },
    },
    {
      speaker: 'Noah',
      text: say(
        'Ich würde die ersten zehn Buchungen prüfen. Doppelte Termine wären ein Grund zu warten.',
        'I’d check the first ten bookings. Duplicate events would be a reason to wait.'
      ),
      insight: {
        suggestion: say(
          'Fragen Sie nach einem klaren Kriterium für die Freigabe.',
          'Ask for a clear condition for expanding the pilot.'
        ),
      },
    },
    {
      speaker: 'Ari',
      text: say(
        'Dann halten wir fest, dass wir erst nach zehn Buchungen ohne Doppeltermin erweitern.',
        'Let’s agree to expand only after ten bookings without a duplicate.'
      ),
      insight: {
        decision: say(
          'Erst nach zehn Buchungen ohne Doppeltermin erweitern',
          'Expand only after ten bookings without a duplicate'
        ),
        suggestion: say(
          'Wer prüft die Buchungen und bis wann?',
          'Who will check the bookings, and by when?'
        ),
      },
    },
    {
      speaker: 'Noah',
      text: say(
        'Ich prüfe die Buchungen bis Dienstagmittag und trage die Ergebnisse ein.',
        'I’ll check the bookings and log the results by noon on Tuesday.'
      ),
      insight: {
        task: say(
          'Noah · Bis Dienstagmittag die Buchungen auswerten',
          'Noah · Review bookings by noon on Tuesday'
        ),
        suggestion: say(
          'Vereinbaren Sie einen Termin, um die Ergebnisse gemeinsam zu prüfen.',
          'Pick a time to review the results together.'
        ),
      },
    },
    {
      speaker: 'Mila',
      text: say(
        'Passt euch Dienstag um zwei? Ich bereite bis dahin die Übersicht vor.',
        'Does Tuesday at two work? I’ll have the summary ready by then.'
      ),
      insight: {
        task: say(
          'Mila · Übersicht bis Dienstag um 14 Uhr vorbereiten',
          'Mila · Prepare the summary by Tuesday at 2 pm'
        ),
        suggestion: say(
          'Klären Sie, was passiert, wenn bis dahin noch Buchungen fehlen.',
          'Ask what happens if there are too few bookings by then.'
        ),
      },
    },
    {
      speaker: 'Ari',
      text: say(
        'Passt. Wenn uns noch Buchungen fehlen, lassen wir den Pilot einen Tag länger laufen.',
        'That works. If we need more bookings, we’ll keep the pilot open another day.'
      ),
      insight: {
        decision: say(
          'Bei weniger als zehn Buchungen den Pilot um einen Tag verlängern',
          'Extend the pilot one day if there are fewer than ten bookings'
        ),
        suggestion: say(
          'Fassen Sie Termin und Freigabekriterium für alle zusammen.',
          'Recap the review time and the condition for expanding.'
        ),
      },
    },
    {
      speaker: 'Mila',
      text: say(
        'Gut, wir sehen uns Dienstag um zwei und entscheiden anhand der zehn Buchungen.',
        'Great, we’ll meet on Tuesday at two and decide based on the ten bookings.'
      ),
      insight: {
        suggestion: say(
          'Für Dienstag vorbereiten: Wie viele der zehn Buchungen waren fehlerfrei?',
          'For Tuesday’s review, how many of the ten bookings went through correctly?'
        ),
      },
    },
  ];
}

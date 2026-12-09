/**
 * Lena drafts the cover mail: recipient, subject, then the body in three
 * short paragraphs. The draft appears in Mail's Drafts and grows there; it is
 * never sent (`mail-draft.ts` has no send path at all).
 */
import type { LiveText, PlanStep } from '../../types';
import { pause, status, type as typed } from '../markdown/plan';
import {
  CUSTOMER_MAIL,
  CUSTOMER_NAME,
  euros,
  OFFER_VALID_DAYS,
  offerTotals,
  PROJECT_WEEKS,
  text,
} from './offer-data';

/** The targets the mail adapter types into. */
export const MAIL_SUBJECT = 'subject';
export const MAIL_BODY = 'body';

export const MAIL_SUBJECT_TEXT: LiveText = text(
  `Ihr Angebot für das Self-Service-Portal`,
  `Your offer for the self-service portal`
);

/** The body the draft ends with, in both languages. */
export function mailBody(): LiveText {
  const totals = offerTotals();
  return text(
    [
      'Guten Tag,',
      `vielen Dank für Ihr Interesse. Unser Angebot Donautal für das Self-Service-Portal im Überblick: fünf Bausteine, umgesetzt in ${PROJECT_WEEKS} Wochen, für ${euros(totals.net).de} netto (${euros(totals.gross, true).de} brutto).`,
      `Die Preise gelten ${OFFER_VALID_DAYS} Tage. Gern gehen wir die Positionen in einem kurzen Gespräch mit Ihnen durch.`,
      'Freundliche Grüße\nIhr Angebotsteam',
    ].join('\n\n'),
    [
      'Hello,',
      `thank you for your interest. Our Donautal offer for the self-service portal at a glance: five parts, delivered in ${PROJECT_WEEKS} weeks, for ${euros(totals.net).en} net (${euros(totals.gross, true).en} gross).`,
      `The prices hold for ${OFFER_VALID_DAYS} days. We are glad to go through the items with you in a short call.`,
      'Kind regards\nYour offer team',
    ].join('\n\n')
  );
}

export function mailSteps(): PlanStep[] {
  return [
    status('liest die Anfrage', 'reads the request'),
    pause(3600),
    status('legt den Entwurf an', 'starts the draft'),
    {
      kind: 'op',
      op: {
        kind: 'mail-to',
        email: CUSTOMER_MAIL,
        name: CUSTOMER_NAME,
      },
    },
    pause(1400),
    status('schreibt den Betreff', 'writes the subject'),
    typed(MAIL_SUBJECT, MAIL_SUBJECT_TEXT),
    pause(900),
    status('schreibt den Text', 'writes the message'),
    typed(MAIL_BODY, mailBody()),
    pause(1400),
    status('liest den Entwurf gegen', 'proofreads the draft'),
    pause(2600),
    status('legt den Entwurf ab', 'saves the draft'),
    pause(1200),
  ];
}

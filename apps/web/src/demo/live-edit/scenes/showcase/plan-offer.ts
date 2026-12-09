/**
 * Mara writes the offer text into the note: the starting point, the scope as
 * a bullet list, price and schedule, and the next steps. Each section sits
 * under the heading the note starts with, so the note reads in order however
 * the other agents' edits interleave.
 */
import type { PlanStep } from '../../types';
import { list, paragraph, pause, status } from '../markdown/plan';
import {
  CUSTOMER_NAME,
  euros,
  OFFER_VALID_DAYS,
  offerTotals,
  PROJECT_WEEKS,
  text,
} from './offer-data';
import { OFFER_SECTIONS } from './team-parts';

export function offerSteps(): PlanStep[] {
  const totals = offerTotals();
  const priceText = text(
    `Das Angebot beträgt ${euros(totals.net).de} netto, nach 5 % Rabatt auf die gesamte Leistung. Mit 19 % Umsatzsteuer sind das ${euros(totals.gross, true).de} brutto. Die Preise gelten ${OFFER_VALID_DAYS} Tage.`,
    `The offer comes to ${euros(totals.net).en} net, after a 5% discount on the whole service. With 19% sales tax that is ${euros(totals.gross, true).en} gross. The prices hold for ${OFFER_VALID_DAYS} days.`
  );
  return [
    status('liest die Anfrage', 'reads the request'),
    pause(1800),

    status('schreibt die Ausgangslage', 'writes the starting point'),
    ...paragraph(
      'situation',
      text(
        `${CUSTOMER_NAME} möchte Rechnungen, Anfragen und Dokumente seiner Kundschaft an einem Ort bündeln. Heute laufen diese Wege über E-Mail und Telefon, und das kostet das Team jede Woche mehrere Stunden.`,
        `${CUSTOMER_NAME} wants to bring invoices, requests and documents for its customers into one place. Today these go through email and phone, and that costs the team several hours every week.`
      ),
      OFFER_SECTIONS.situation
    ),
    pause(1400),

    status('beschreibt den Leistungsumfang', 'describes the scope'),
    ...paragraph(
      'scope-intro',
      text(
        'Wir liefern das Portal in fünf Bausteinen:',
        'We deliver the portal in five parts:'
      ),
      OFFER_SECTIONS.scope
    ),
    ...list(
      'scope',
      '- ',
      [
        text(
          'Analyse und Konzept: Abläufe, Rollen und Ziele gemeinsam festlegen',
          'Analysis and concept: agree on processes, roles and goals together'
        ),
        text(
          'Portal-Entwicklung: Anmeldung, Rechnungsansicht, Anfragen und Dokumentenablage',
          'Portal development: sign-in, invoice view, requests and document storage'
        ),
        text(
          'Schnittstellen: Anbindung an Warenwirtschaft und Zahlungsdienst',
          'Interfaces: connection to the ERP system and the payment service'
        ),
        text(
          'Schulung: zwei Termine für das Team',
          'Training: two sessions for the team'
        ),
        text(
          'Betrieb und Support: zwölf Monate mit festen Reaktionszeiten',
          'Operations and support: twelve months with fixed response times'
        ),
      ],
      'scope-intro',
      700
    ),
    pause(1500),

    status('trägt Preis und Zeitplan ein', 'adds price and schedule'),
    ...paragraph('price', priceText, OFFER_SECTIONS.price),
    ...paragraph(
      'schedule-intro',
      text(
        `Der Zeitplan über ${PROJECT_WEEKS} Wochen:`,
        `The schedule over ${PROJECT_WEEKS} weeks:`
      ),
      'price'
    ),
    ...list(
      'schedule',
      '1. ',
      [
        text(
          'Woche 1 bis 2: Analyse und Konzept',
          'Weeks 1 to 2: analysis and concept'
        ),
        text(
          'Woche 3 bis 10: Entwicklung und Schnittstellen',
          'Weeks 3 to 10: development and interfaces'
        ),
        text(
          'Woche 11 bis 12: Test und Schulung',
          'Weeks 11 to 12: testing and training'
        ),
        text('Woche 13: Start im Betrieb', 'Week 13: go live'),
      ],
      'schedule-intro',
      650
    ),
    pause(1500),

    status('schließt mit den nächsten Schritten', 'closes with the next steps'),
    ...paragraph(
      'next',
      text(
        'Wenn Sie zustimmen, bestätigen wir den Starttermin und schicken Ihnen den Vertrag. Rückfragen besprechen wir gern in einem kurzen Gespräch.',
        'If you agree, we confirm the start date and send you the contract. We are glad to talk through any questions in a short call.'
      ),
      OFFER_SECTIONS.next
    ),
    pause(1800),
    status('liest den Text noch einmal', 'reads the text once more'),
    pause(2500),
  ];
}

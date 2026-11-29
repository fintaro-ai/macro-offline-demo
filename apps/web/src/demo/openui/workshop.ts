import type { DemoLocale } from '../store/types';

// KO-PILOT-01, synthetic Macro source 01a22935-dd25-7575-984c-55a24a470446.
// German is the original transcript. English is its demo translation.
export const workshop = {
  de: {
    roles: ['Werkstattleitung', 'Projektleitung'],
    lines: [
      'Beim Schichtwechsel suchen wir die richtigen Handgriffe fürs Umrüsten. Könnt ihr für die drei Packtische je eine kurze Rüstkarte entwerfen?',
      'Je Tisch eine einseitige Karte im A4-Format mit Materialliste, fünf Arbeitsschritten und einem Feld für die Sichtkontrolle. Wir liefern ein bearbeitbares Dokument und eine Druck-PDF je Karte. Passt das?',
      'Ja, so passt das Format. Eine Korrektur zum Umfang: Im ersten Durchgang nehmen wir nur Packtisch Nord und Packtisch Süd. Packtisch West kommt vielleicht später. Der Ausdruck soll auch in Schwarzweiß lesbar sein.',
      'Ich stelle je Tisch die Materialliste und die fünf freigegebenen Schritte bereit. Ich habe sie heute noch nicht dabei. Unsere Schichtleitung prüft die Entwürfe im Probedurchlauf.',
      'Gibt es schon abgestimmte Preise, einen Liefertermin oder eine Bestellung?',
      'Preis und Termin sind offen. Bereitet erst einen Angebotsentwurf vor. Eine Bestellung haben wir noch nicht ausgelöst.',
    ],
    title: 'Kieselprobe · Angebotsentwurf',
    sections: [
      [
        'Leistungsumfang · S2–S3',
        'Je eine Rüstkarte für Packtisch Nord und Süd. Packtisch West bleibt außerhalb des ersten Durchgangs.',
      ],
      [
        'Lieferumfang · S2–S3',
        'Pro Tisch eine schwarzweiß lesbare A4-Seite mit Materialliste, fünf Schritten und Sichtkontrollfeld. Jeweils als bearbeitbares Dokument und Druck-PDF.',
      ],
      [
        'Mitwirkung und Prüfung · S4',
        'Materiallisten und freigegebene Schritte stehen aus. Die Schichtleitung prüft die Entwürfe im Probedurchlauf.',
      ],
      [
        'Kaufmännischer Stand · S5–S6',
        'Preis und Liefertermin sind offen. Es liegt keine Bestellung vor.',
      ],
    ],
  },
  en: {
    roles: ['Workshop lead', 'Project lead'],
    lines: [
      'At shift changes we need the right changeover steps. Could you draft a short setup card for each of the three packing tables?',
      'One A4 page per table, with a material list, five steps and a visual inspection field. Each card will be provided as an editable document and a print PDF. Does that work?',
      'Yes. One correction: the first round covers only the North and South packing tables. West may follow later. The printout must be legible in black and white.',
      'I will supply the material list and the five approved steps for each table. I do not have them today. Our shift lead will check the drafts in a trial run.',
      'Have you agreed prices, a delivery date or placed an order yet?',
      'Price and timing are open. Please prepare a draft proposal first. We have not placed an order.',
    ],
    title: 'Kieselprobe · Draft proposal',
    sections: [
      [
        'Scope · S2–S3',
        'One setup card each for the North and South packing tables. West is outside the first round.',
      ],
      [
        'Deliverables · S2–S3',
        'One monochrome-legible A4 page per table with a material list, five steps and a visual inspection field. Provide an editable document and a print PDF for each.',
      ],
      [
        'Inputs and review · S4',
        'Material lists and approved steps are pending. The shift lead will review the drafts in a trial run.',
      ],
      [
        'Commercial status · S5–S6',
        'Price and delivery date are open. No order has been placed.',
      ],
    ],
  },
};

export function workshopArtifact(locale: DemoLocale) {
  const { sections } = workshop[locale];
  const cards = sections.map(
    ([heading, body]) =>
      'Card([CardHeader(' +
      JSON.stringify(heading) +
      '), TextContent(' +
      JSON.stringify(body) +
      ')])'
  );

  return {
    id: 'ko-pilot-01-proposal-' + locale,
    version: 1,
    library: 'macro-openui-v1',
    locale,
    source: 'root = Stack([' + cards.join(', ') + '])',
  };
}

type SavedArtifact = ReturnType<typeof workshopArtifact>;

function key(locale: DemoLocale) {
  return 'macro.demo.openui.workshop.v1.' + locale;
}

// Each locale has one immutable fixture revision. Repeated saves, including
// from another tab, write the same record. Reading never initializes storage.
export function readArtifact(locale: DemoLocale): SavedArtifact | null {
  const raw = localStorage.getItem(key(locale));
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  const parsed = workshopArtifact(locale);
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    value.id !== parsed.id ||
    !('locale' in value) ||
    value.locale !== locale ||
    !('version' in value) ||
    value.version !== 1 ||
    !('library' in value) ||
    value.library !== parsed.library ||
    !('source' in value) ||
    typeof value.source !== 'string' ||
    !value.source
  ) {
    throw new Error('Unsupported workshop artifact');
  }
  return { ...parsed, source: value.source };
}

export function saveArtifact(locale: DemoLocale) {
  const stored = readArtifact(locale);
  if (stored) return stored;
  const draft = workshopArtifact(locale);
  localStorage.setItem(key(locale), JSON.stringify(draft));
  const confirmed = readArtifact(locale);
  if (!confirmed || confirmed.source !== draft.source) {
    throw new Error('Unconfirmed workshop artifact');
  }
  return confirmed;
}

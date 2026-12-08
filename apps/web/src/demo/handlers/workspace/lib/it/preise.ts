/**
 * Guide prices for the setup's package configurator: PLACEHOLDERS (about
 * 16,000 € once including hardware, setup and onboarding; about 320 € a
 * month for maintenance and support including the cloud subscription; more
 * data in steps of 500 GB). Change values only here.
 */
export const PREISE = {
  platzhalter: true,
  paket: {
    50: { groesse: 'M', nutzer: 'bis 50 Nutzer', einmalig: 16000 },
    100: { groesse: 'L', nutzer: 'bis 100 Nutzer', einmalig: 20000 },
  } as Record<50 | 100, { groesse: string; nutzer: string; einmalig: number }>,
  datenInklusiveGb: 500,
  datenStufeGb: 500,
  datenStufeEinmalig: 500,
  wartungMonat: 320,
  agentenReserve: 1.2,
};

export const DATENSTUFEN = [500, 1000, 1500, 2000];

export interface Kalkulation {
  paket: string;
  nutzer: string;
  datenGb: number;
  einmalig: { posten: string; euro: number }[];
  monatlich: { posten: string; euro: number }[];
  summeEinmalig: number;
  summeMonatlich: number;
}

export function kalkulieren(
  groesse: 50 | 100,
  datenGb: number,
  agentenBudgetMonat: number
): Kalkulation {
  const p = PREISE.paket[groesse];
  const name = `Server ${p.groesse}`;
  const stufen = Math.max(
    0,
    Math.ceil((datenGb - PREISE.datenInklusiveGb) / PREISE.datenStufeGb)
  );
  const einmalig = [
    {
      posten: `${name}: Hardware, Einrichtung & Onboarding`,
      euro: p.einmalig,
    },
    ...(stufen
      ? [
          {
            posten: `Zusätzlicher Speicher (+${stufen * PREISE.datenStufeGb} GB)`,
            euro: stufen * PREISE.datenStufeEinmalig,
          },
        ]
      : []),
  ];
  const monatlich = [
    { posten: 'Wartung & Support inkl. Cloud-Abo', euro: PREISE.wartungMonat },
    {
      posten: 'Agenten-Budget (Obergrenze inkl. 20 % Reserve)',
      euro: Math.ceil(agentenBudgetMonat * PREISE.agentenReserve),
    },
  ];
  return {
    paket: name,
    nutzer: p.nutzer,
    datenGb,
    einmalig,
    monatlich,
    summeEinmalig: einmalig.reduce((a, x) => a + x.euro, 0),
    summeMonatlich: monatlich.reduce((a, x) => a + x.euro, 0),
  };
}

/** The order number's prefix (`WS-2026-1234`). */
export function bestellPrefix(): string {
  return 'WS';
}

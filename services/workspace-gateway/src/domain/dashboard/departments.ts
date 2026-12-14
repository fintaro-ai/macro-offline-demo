/**
 * Department templates for the welcome page: the tiles a department starts
 * with, which the person's own wishes then add to. Copied from the demo
 * backend (`lib/dashboard/abteilungen.ts`).
 */
export interface AbteilungsVorlage {
  id: string;
  label: string;
  beschreibung: string;
  bloecke: string[];
}

export const ABTEILUNGEN: AbteilungsVorlage[] = [
  {
    id: 'vertrieb',
    label: 'Vertrieb',
    beschreibung: 'Pipeline, Angebote, Umsatz',
    bloecke: [
      'b_pipeline',
      'b_umsatz',
      'b_angebote',
      'b_termine',
      'b_aufgaben',
      'b_freigaben',
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    beschreibung: 'Kampagnen, Leads, Anfragen',
    bloecke: [
      'b_kampagnen',
      'b_leads',
      'b_post',
      'b_termine',
      'b_aufgaben',
      'b_neu',
    ],
  },
  {
    id: 'office',
    label: 'Office / Verwaltung',
    beschreibung: 'Posteingang, Rechnungen, Termine',
    bloecke: [
      'b_post',
      'b_rechnungen',
      'b_termine',
      'b_aufgaben',
      'b_freigaben',
      'b_neu',
    ],
  },
  {
    id: 'projekte',
    label: 'Projekte',
    beschreibung: 'Fortschritt, Meilensteine, Risiken',
    bloecke: [
      'b_projekt',
      'b_budget',
      'b_meilensteine',
      'b_risiken',
      'b_aufgaben',
      'b_freigaben',
    ],
  },
  {
    id: 'technik',
    label: 'Technik / Fertigung',
    beschreibung: 'Störungen, Wartung, Wissen',
    bloecke: ['b_stoerungen', 'b_termine', 'b_aufgaben', 'b_wissen', 'b_neu'],
  },
  {
    id: 'gf',
    label: 'Geschäftsführung',
    beschreibung: 'Umsatz, Pipeline, Projekte, Agenten',
    bloecke: [
      'b_umsatz',
      'b_pipeline',
      'b_projekt',
      'b_agenten',
      'b_freigaben',
      'b_termine',
    ],
  },
];

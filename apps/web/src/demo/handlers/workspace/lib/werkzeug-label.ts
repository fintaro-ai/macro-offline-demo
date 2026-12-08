/** Bezeichnungen für Menschen (Manufaktur, Probelauf) – die description ist fürs Sprachmodell geschrieben. */
export const WERKZEUG_LABEL: Record<string, string> = {
  pipeline: 'Verkaufschancen',
  umsatz_monate: 'Umsatz & Plan',
  projekt_status: 'Projektstand Nordlicht',
  meilensteine: 'Meilensteine',
  risiken: 'Projektrisiken',
  meine_aufgaben: 'Meine Aufgaben',
  termine_heute: 'Meine Termine',
  freigaben_offen: 'Offene Wissens-Freigaben',
  wissen_neu: 'Neues im Second Brain',
  brain_suche: 'Suche im Second Brain',
  kampagnen: 'Marketing-Kampagnen',
  posteingang: 'Posteingang',
  rechnungen_offen: 'Offene Rechnungen',
  stoerungen: 'Störungen & Wartung',
  agenten_status: 'Digitales Team',
  tickets: 'Service-Tickets',
  uebergaben: 'Wissensübergaben',
};

export function werkzeugLabel(name: string): string {
  return WERKZEUG_LABEL[name] ?? name.replace(/_/g, ' ');
}

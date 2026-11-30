import type { DemoSeedContext } from '../registry';
import type { SeedText } from './channels';

/** Demo documents the chat mentions (the documents domain seeds them as `doc:<key>`). */
export const DOC_NAMES: Record<string, { name: SeedText; block: string }> = {
  'okr-q1-2027': { name: { de: 'Q1-2027-OKRs', en: 'Q1 2027 OKRs' }, block: 'md' },
  'roadmap-2027': { name: { de: 'Produkt-Roadmap 2027', en: 'Product Roadmap 2027' }, block: 'md' },
  'angebot-donautal': {
    name: { de: 'Angebot Donautal Logistik – Flottenmodul', en: 'Proposal Donautal Logistik – Fleet Module' },
    block: 'md',
  },
  'protokoll-jour-fixe': {
    name: { de: 'Protokoll Jour fixe – Geschäftsführung', en: 'Jour fixe minutes – management team' },
    block: 'md',
  },
  'dsgvo-verzeichnis': {
    name: { de: 'DSGVO-Verarbeitungsverzeichnis', en: 'GDPR Record of Processing Activities' },
    block: 'md',
  },
  'onboarding-checkliste': {
    name: { de: 'Onboarding-Checkliste neue Mitarbeitende', en: 'Onboarding checklist for new hires' },
    block: 'md',
  },
  'postmortem-login': {
    name: { de: 'Incident-Postmortem „Login-Störung“', en: 'Incident postmortem: login outage' },
    block: 'md',
  },
  urlaubsplan: {
    name: { de: 'Urlaubs- und Vertretungsplan Weihnachten', en: 'Christmas holiday and cover plan' },
    block: 'md',
  },
  'brand-guidelines': { name: { de: 'Brand-Guidelines (Kurzfassung)', en: 'Brand guidelines (short)' }, block: 'md' },
  'canvas-architektur': {
    name: { de: 'Systemarchitektur Alpenblick Cloud', en: 'Alpenblick Cloud system architecture' },
    block: 'canvas',
  },
  'sheet-umsatzplanung': { name: { de: 'Umsatzplanung 2027', en: 'Revenue plan 2027' }, block: 'spreadsheet' },
  'pptx-investor-update': {
    name: { de: 'Investor-Update Q4 2026.pptx', en: 'Investor Update Q4 2026.pptx' },
    block: 'pptx',
  },
  'img-dashboard': { name: { de: 'Screenshot Einsatzplanung.png', en: 'Field scheduling screenshot.png' }, block: 'image' },
  'leitfaden-stadtwerke': {
    name: { de: 'Leitfaden Kundengespräch Stadtwerke', en: 'Call guide: municipal utilities' },
    block: 'md',
  },
};

export function docMention(key: string, ctx: Pick<DemoSeedContext, 'ids' | 'text'>): string {
  const doc = DOC_NAMES[key];
  const data = {
    documentId: ctx.ids.uuid(`doc:${key}`),
    documentName: doc ? ctx.text(doc.name) : key,
    blockName: doc?.block ?? 'md',
  };
  return `<m-document-mention>${JSON.stringify(data)}</m-document-mention>`;
}

/** `d-<days> HH:MM` (local time that many days ago) or `m-<minutes>`. */
export function resolveSeedTime(at: string, ctx: Pick<DemoSeedContext, 'now'>): string {
  const minutes = /^m-(\d+)$/.exec(at);
  if (minutes) return new Date(ctx.now.getTime() - Number(minutes[1]) * 60_000).toISOString();
  const day = /^d-(\d+) (\d{2}):(\d{2})$/.exec(at);
  if (!day) return ctx.now.toISOString();
  const date = new Date(ctx.now.getTime());
  date.setDate(date.getDate() - Number(day[1]));
  date.setHours(Number(day[2]), Number(day[3]), 0, 0);
  // Never in the future, never later than yesterday evening's last hour.
  const latest = ctx.now.getTime() - 60 * 60_000;
  return new Date(Math.min(date.getTime(), latest)).toISOString();
}

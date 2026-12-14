/**
 * The dashboard's data tools and who may use them (spec: `POST
 * /werkzeuge/:name`). A tool is available when it lists `alle` or one of
 * the person's data areas; `projekt` stands for any project area the person
 * is in. Which system answers each tool is open (spec question 7); the
 * tools themselves run in group B (`routes/connected.ts`).
 */
import type { Caller } from '../../identity/caller';

export interface ToolInfo {
  name: string;
  gruppen: readonly string[];
  /** Label for people (workshop tool picker). */
  label: string;
}

export const TOOLS: readonly ToolInfo[] = [
  { name: 'pipeline', gruppen: ['vertrieb', 'gf'], label: 'Verkaufschancen' },
  {
    name: 'umsatz_monate',
    gruppen: ['vertrieb', 'it', 'gf'],
    label: 'Umsatz & Plan',
  },
  { name: 'projekt_status', gruppen: ['projekt'], label: 'Projektstand' },
  { name: 'meilensteine', gruppen: ['projekt'], label: 'Meilensteine' },
  { name: 'risiken', gruppen: ['projekt'], label: 'Projektrisiken' },
  { name: 'meine_aufgaben', gruppen: ['alle'], label: 'Meine Aufgaben' },
  { name: 'termine_heute', gruppen: ['alle'], label: 'Meine Termine' },
  {
    name: 'freigaben_offen',
    gruppen: ['alle'],
    label: 'Offene Wissens-Freigaben',
  },
  { name: 'wissen_neu', gruppen: ['alle'], label: 'Neues im Second Brain' },
  { name: 'brain_suche', gruppen: ['alle'], label: 'Suche im Second Brain' },
  {
    name: 'kampagnen',
    gruppen: ['vertrieb', 'marketing'],
    label: 'Marketing-Kampagnen',
  },
  { name: 'posteingang', gruppen: ['alle'], label: 'Posteingang' },
  {
    name: 'rechnungen_offen',
    gruppen: ['vertrieb', 'it', 'office', 'gf'],
    label: 'Offene Rechnungen',
  },
  {
    name: 'stoerungen',
    gruppen: ['technik', 'it'],
    label: 'Störungen & Wartung',
  },
  { name: 'agenten_status', gruppen: ['it', 'gf'], label: 'Digitales Team' },
  {
    name: 'tickets',
    gruppen: ['vertrieb', 'it', 'projekte', 'technik'],
    label: 'Service-Tickets',
  },
  { name: 'uebergaben', gruppen: ['office'], label: 'Wissensübergaben' },
];

export function toolByName(name: string): ToolInfo | undefined {
  return TOOLS.find((tool) => tool.name === name);
}

export function mayUseTool(caller: Caller, tool: ToolInfo): boolean {
  const gruppen = caller.persona.gruppen ?? [];
  return tool.gruppen.some(
    (g) =>
      g === 'alle' ||
      gruppen.includes(g) ||
      (g === 'projekt' && caller.projekte.length > 0)
  );
}

/** Names of the tools the caller may use, in catalogue order. */
export function toolsFor(caller: Caller): string[] {
  return TOOLS.filter((tool) => mayUseTool(caller, tool)).map((t) => t.name);
}

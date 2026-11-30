/**
 * Canvas content: diagrams drawn in the legacy canvas JSON (boxes, text,
 * arrows), migrated with the app's own `migrateLegacyCanvas` and seeded
 * with `createCanvasSeed`, the backend's new-canvas path. A new or unknown
 * canvas starts from the golden blank canvas.
 */
import { createCanvasSeed } from '@app/features/block-canvas/core/collaboration';
import { migrateLegacyCanvas } from '@app/features/block-canvas/core/migrate-legacy';
import { plainRichText } from '@macro-inc/lexical-core/canvas-text';
import { ids } from '../../../store/ids';
import type { DemoLocale } from '../../../store/types';
import { bytesFromBase64 } from '../model';

/** `static_assets/canvas-golden.1.bin`, the backend's new-canvas seed. */
const CANVAS_GOLDEN =
  'bG9ybwAAAAAAAAAAAAAAAHO+ZFkAA7gAAABMT1JPAAADAAMBEAEAAAAAAAAAAAEBAAAAAAAFAQAAAQAGAQQBAAAGHgZmb3JtYXQEZmlsZQZyb290SWQKY2FudmFzTWV0YQAQAQQCBgAEAQAEAgIGCwIGAQAeAwEFDXsidmVyc2lvbiI6Mn0FC2NhbnZhcy1yb290AAIAZnIBAAQAAgB2dgEABgAAdAB8AAMAjBciugEAAAAFAAAADAAAAAAAAAAAAAAAAAAAAgB2dhhvwQeVAAAAnAAAAExPUk8AAAEAAwRmaWxlBA17InZlcnNpb24iOjJ9BmZvcm1hdAMCBnJvb3RJZAQLY2FudmFzLXJvb3QAAQAAAAAAAAAAAAEAAAACAAcAgwVzY2VuZQMBAAAEAgAABQAAAAABAAUBAgABAAAAAEUAAgDW6vtqAQAAAAUAAAAMAIAKY2FudmFzTWV0YQAHAIMFc2NlbmX1kAJ1dAAAAAAAAAA=';

type Text = { de: string; en: string };
type Box = {
  id: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  label: Text | string;
  fill?: string;
  shape?: 'rectangle' | 'ellipse';
};
type Arrow = [from: string, to: string, fromSide?: string, toSide?: string];
type Note = { id: string; x: number; y: number; w: number; text: Text; size?: number };
type Diagram = { boxes: Box[]; arrows: Arrow[]; notes: Note[] };

const BLUE = '#dbeafe';
const GREEN = '#dcfce7';
const AMBER = '#fef3c7';
const ROSE = '#ffe4e6';
const SLATE = '#e2e8f0';

const ARCHITECTURE: Diagram = {
  boxes: [
    { id: 'app', x: 60, y: 120, label: { de: 'Techniker-App\n(iOS/Android, offline)', en: 'Technician app\n(iOS/Android, offline)' }, fill: BLUE },
    { id: 'web', x: 60, y: 300, label: { de: 'Web-App Disposition', en: 'Dispatch web app' }, fill: BLUE },
    { id: 'portal', x: 60, y: 480, label: { de: 'Kundenportal', en: 'Customer portal' }, fill: BLUE },
    { id: 'gateway', x: 380, y: 300, label: 'API-Gateway\n(OAuth2, Rate Limits)', fill: SLATE },
    { id: 'planning', x: 700, y: 120, label: { de: 'Planungsdienst\n(Touren, Qualifikationen)', en: 'Planning service\n(routes, skills)' }, fill: GREEN },
    { id: 'sync', x: 700, y: 300, label: { de: 'Sync-Dienst\n(Offline-Konflikte)', en: 'Sync service\n(offline conflicts)' }, fill: GREEN },
    { id: 'maintenance', x: 700, y: 480, label: { de: 'Wartung & Fristen', en: 'Maintenance & deadlines' }, fill: GREEN },
    { id: 'db', x: 1020, y: 210, label: 'PostgreSQL\n(RZ Süd, Nürnberg)', fill: AMBER, shape: 'ellipse' },
    { id: 'events', x: 1020, y: 400, label: { de: 'Event-Bus\n(Audit-Log)', en: 'Event bus\n(audit log)' }, fill: AMBER },
    { id: 'sso', x: 380, y: 100, label: 'Entra ID / SSO', fill: ROSE },
    { id: 'sap', x: 1020, y: 580, label: 'SAP PM / ERP', fill: ROSE },
  ],
  arrows: [
    ['app', 'gateway', 'right', 'left'],
    ['web', 'gateway', 'right', 'left'],
    ['portal', 'gateway', 'right', 'left'],
    ['sso', 'gateway', 'bottom', 'top'],
    ['gateway', 'planning', 'right', 'left'],
    ['gateway', 'sync', 'right', 'left'],
    ['gateway', 'maintenance', 'right', 'left'],
    ['planning', 'db', 'right', 'left'],
    ['sync', 'db', 'right', 'left'],
    ['sync', 'events', 'right', 'left'],
    ['maintenance', 'events', 'right', 'left'],
    ['events', 'sap', 'bottom', 'top'],
  ],
  notes: [
    { id: 'title', x: 60, y: 10, w: 900, size: 30, text: { de: 'Alpenblick Cloud – Systemarchitektur (Release 4.3)', en: 'Alpenblick Cloud – system architecture (release 4.3)' } },
    { id: 'hosting', x: 1020, y: 60, w: 300, size: 16, text: { de: 'Hosting ausschließlich in Deutschland, ISO/IEC 27001', en: 'Hosted only in Germany, ISO/IEC 27001' } },
    { id: 'todo', x: 380, y: 520, w: 280, size: 16, text: { de: 'Offen: Rate Limits pro Mandant (Max)', en: 'Open: per-tenant rate limits (Max)' } },
  ],
};

const ORG_CHART: Diagram = {
  boxes: [
    { id: 'lena', x: 520, y: 80, label: { de: 'Lena Hofer\nGeschäftsführerin', en: 'Lena Hofer\nManaging Director' }, fill: BLUE },
    { id: 'max', x: 120, y: 260, label: 'Maximilian Gruber\nCTO', fill: GREEN },
    { id: 'sophie', x: 420, y: 260, label: { de: 'Sophie Wagner\nVertrieb DACH', en: 'Sophie Wagner\nSales DACH' }, fill: GREEN },
    { id: 'anna', x: 720, y: 260, label: { de: 'Anna Steiner\nFinanzen', en: 'Anna Steiner\nFinance' }, fill: GREEN },
    { id: 'katharina', x: 1020, y: 260, label: 'Katharina Huber\nMarketing', fill: GREEN },
    { id: 'lukas', x: 20, y: 440, label: { de: 'Lukas Mayer\nProdukt', en: 'Lukas Mayer\nProduct' }, fill: AMBER },
    { id: 'david', x: 220, y: 440, label: 'David Novak\nSenior Dev', fill: AMBER },
    { id: 'elif', x: 20, y: 600, label: 'Elif Yılmaz\nUX', fill: AMBER },
    { id: 'felix', x: 220, y: 600, label: { de: 'Felix Brandstätter\nData', en: 'Felix Brandstätter\nData' }, fill: AMBER },
    { id: 'jonas', x: 420, y: 440, label: 'Jonas Berger\nCustomer Success', fill: AMBER },
    { id: 'tobias', x: 420, y: 600, label: { de: 'Tobias Schmid\nSupport (Graz)', en: 'Tobias Schmid\nSupport (Graz)' }, fill: AMBER },
    { id: 'miriam', x: 720, y: 440, label: 'Miriam Kovač\nPeople', fill: AMBER },
  ],
  arrows: [
    ['lena', 'max', 'bottom', 'top'],
    ['lena', 'sophie', 'bottom', 'top'],
    ['lena', 'anna', 'bottom', 'top'],
    ['lena', 'katharina', 'bottom', 'top'],
    ['max', 'lukas', 'bottom', 'top'],
    ['max', 'david', 'bottom', 'top'],
    ['sophie', 'jonas', 'bottom', 'top'],
    ['jonas', 'tobias', 'bottom', 'top'],
    ['anna', 'miriam', 'bottom', 'top'],
  ],
  notes: [
    { id: 'title', x: 20, y: 0, w: 900, size: 30, text: { de: 'Organigramm 2027 – Alpenblick Software GmbH', en: 'Org chart 2027 – Alpenblick Software GmbH' } },
    { id: 'open', x: 720, y: 600, w: 420, size: 16, text: { de: 'Neu 2027: 2 × Senior Backend (Wien), 1 × Vertrieb München', en: 'New in 2027: 2 × senior backend (Vienna), 1 × sales Munich' } },
  ],
};

const DATA_MODEL: Diagram = {
  boxes: [
    { id: 'kunde', x: 80, y: 120, label: { de: 'Kunde\nid, name, vertrag', en: 'Customer\nid, name, contract' }, fill: BLUE },
    { id: 'standort', x: 80, y: 320, label: { de: 'Standort\nadresse, geo', en: 'Site\naddress, geo' }, fill: BLUE },
    { id: 'anlage', x: 400, y: 320, label: { de: 'Anlage\ntyp, seriennr.', en: 'Asset\ntype, serial no.' }, fill: GREEN },
    { id: 'auftrag', x: 720, y: 220, label: { de: 'Einsatz\nstatus, termin', en: 'Job\nstatus, slot' }, fill: AMBER },
    { id: 'techniker', x: 1040, y: 120, label: { de: 'Techniker:in\nqualifikationen', en: 'Technician\nskills' }, fill: ROSE },
    { id: 'wartung', x: 720, y: 420, label: { de: 'Wartungsplan\nintervall, frist', en: 'Maintenance plan\ninterval, deadline' }, fill: GREEN },
    { id: 'bericht', x: 1040, y: 320, label: { de: 'Einsatzbericht\nfotos, unterschrift', en: 'Job report\nphotos, signature' }, fill: SLATE },
  ],
  arrows: [
    ['kunde', 'standort', 'bottom', 'top'],
    ['standort', 'anlage', 'right', 'left'],
    ['anlage', 'auftrag', 'right', 'left'],
    ['anlage', 'wartung', 'right', 'left'],
    ['techniker', 'auftrag', 'left', 'right'],
    ['auftrag', 'bericht', 'right', 'left'],
  ],
  notes: [
    { id: 'title', x: 80, y: 10, w: 900, size: 30, text: { de: 'Datenmodell Einsatzplanung (vereinfacht)', en: 'Field scheduling data model (simplified)' } },
  ],
};

const DIAGRAMS: Record<string, Diagram> = {
  systemarchitektur: ARCHITECTURE,
  'org-chart': ORG_CHART,
  datenmodell: DATA_MODEL,
};

function text(value: Text | string, locale: DemoLocale): string {
  return typeof value === 'string' ? value : value[locale];
}

function legacyCanvas(diagram: Diagram, locale: DemoLocale) {
  return {
    nodes: [
      ...diagram.boxes.map((box, index) => ({
        id: box.id,
        type: 'shape',
        shape: box.shape ?? 'rectangle',
        x: box.x,
        y: box.y,
        width: box.w ?? 240,
        height: box.h ?? 96,
        label: text(box.label, locale),
        sortOrder: index,
        style: {
          fillColor: box.fill ?? SLATE,
          strokeColor: '#334155',
          strokeWidth: 2,
          cornerRadius: 12,
          textSize: 16,
        },
      })),
      ...diagram.notes.map((note, index) => ({
        id: note.id,
        type: 'text',
        text: text(note.text, locale),
        x: note.x,
        y: note.y,
        width: note.w,
        height: (note.size ?? 18) * 1.6,
        sortOrder: diagram.boxes.length + index,
        style: { textSize: note.size ?? 18, strokeColor: '#0f172a' },
      })),
    ],
    edges: diagram.arrows.map(([from, to, fromSide, toSide], index) => ({
      id: `edge-${index}-${from}-${to}`,
      from: { type: 'connected', node: from, side: fromSide ?? 'right' },
      to: { type: 'connected', node: to, side: toSide ?? 'left' },
      style: { toEndStyle: 'arrow', connectionStyle: 'smooth', strokeColor: '#475569' },
    })),
    groups: [],
  };
}

/** The canvas key behind a document id (`doc:<key>`). */
function diagramFor(documentId: string): Diagram | undefined {
  for (const [key, diagram] of Object.entries(DIAGRAMS)) {
    if (ids.uuid(`doc:${key}`) === documentId) return diagram;
  }
  return undefined;
}

export function canvasSnapshot(
  documentId: string,
  locale: DemoLocale,
  contentKey?: string | null
): Uint8Array {
  const diagram =
    (contentKey ? DIAGRAMS[contentKey] : undefined) ?? diagramFor(documentId);
  // A new canvas starts from the backend's golden blank canvas.
  if (!diagram) return bytesFromBase64(CANVAS_GOLDEN);
  const source = legacyCanvas(diagram, locale);
  const file = migrateLegacyCanvas(source as never, (markdown) =>
    plainRichText(markdown)
  );
  return createCanvasSeed(file, documentId);
}


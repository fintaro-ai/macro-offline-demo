/**
 * An agent draws a system overview on the canvas: boxes appear one by one,
 * each gets its label typed in, and arrows connect them (bound to the boxes,
 * so they follow when somebody moves one). A second agent works at the same
 * time and sticks review notes on the board. With one agent only the diagram
 * is drawn. The canvas is a new file in Drive; every run starts empty.
 *
 * The camera is the visitor's own: the whole drawing stays inside the area a
 * canvas shows when it opens (about 860 by 620 units from the corner). On a
 * narrow screen (a phone) each item takes its `compact` place instead: two
 * columns of 150-unit shapes inside about 350 by 600 units.
 */

import { ids } from '../../../store/ids';
import { CANVAS_COLORS as C } from '../../adapters/canvas-doc';
import { registerLiveScene } from '../../registry';
import type { LiveScene, PlanStep } from '../../types';
import {
  type DrawnBox,
  drawBox,
  drawLink,
  drawText,
  pause,
  status,
  text,
} from './plan';

const FILE_ID = ids.uuid('live-edit:canvas-architecture');

const BOX = { w: 170, h: 70 } as const;

/** The system's parts, left to right, top to bottom. */
export const ARCHITECTURE_BOXES: readonly DrawnBox[] = [
  {
    id: 'live-web',
    compact: { x: 20, y: 124, w: 150, h: 56 },
    x: 40,
    y: 90,
    ...BOX,
    fill: C.blue,
    label: text('Web-App', 'Web app'),
  },
  {
    id: 'live-gateway',
    compact: { x: 200, y: 124, w: 150, h: 56 },
    x: 290,
    y: 90,
    ...BOX,
    fill: C.amber,
    label: text('Gateway', 'Gateway'),
  },
  {
    id: 'live-docs',
    compact: { x: 200, y: 216, w: 150, h: 56 },
    x: 540,
    y: 90,
    ...BOX,
    fill: C.green,
    label: text('Dokumentdienst', 'Document service'),
  },
  {
    id: 'live-auth',
    compact: { x: 20, y: 216, w: 150, h: 56 },
    x: 290,
    y: 250,
    ...BOX,
    fill: C.rose,
    label: text('Anmeldung', 'Sign-in'),
  },
  {
    id: 'live-sync',
    compact: { x: 200, y: 308, w: 150, h: 56 },
    x: 540,
    y: 250,
    ...BOX,
    fill: C.violet,
    label: text('Sync-Raum', 'Sync room'),
  },
  {
    id: 'live-db',
    compact: { x: 200, y: 400, w: 150, h: 72 },
    shape: 'ellipse',
    x: 540,
    y: 410,
    w: 170,
    h: 90,
    fill: C.slate,
    label: text('Datenbank', 'Database'),
  },
];

/** The arrows, in the order they are drawn. */
export const ARCHITECTURE_LINKS = [
  { id: 'live-l-web', from: 'live-web', to: 'live-gateway' },
  {
    id: 'live-l-docs',
    from: 'live-gateway',
    to: 'live-docs',
    compact: { fromAnchor: 'bottom', toAnchor: 'top' },
  },
  {
    id: 'live-l-auth',
    compact: { fromAnchor: 'bottom', toAnchor: 'top' },
    from: 'live-gateway',
    to: 'live-auth',
    fromAnchor: 'bottom',
    toAnchor: 'top',
  },
  {
    id: 'live-l-sync',
    from: 'live-docs',
    to: 'live-sync',
    fromAnchor: 'bottom',
    toAnchor: 'top',
  },
  {
    id: 'live-l-db',
    from: 'live-sync',
    to: 'live-db',
    fromAnchor: 'bottom',
    toAnchor: 'top',
  },
  {
    id: 'live-l-check',
    compact: { fromAnchor: 'bottom', toAnchor: 'left' },
    from: 'live-auth',
    to: 'live-sync',
    fromAnchor: 'right',
    toAnchor: 'left',
    dashed: true,
  },
] as const;

/** Review notes, stuck on the board by the second agent. */
export const ARCHITECTURE_NOTES: readonly DrawnBox[] = [
  {
    id: 'live-note-1',
    compact: { x: 20, y: 344, w: 150, h: 64 },
    x: 40,
    y: 330,
    w: 150,
    h: 110,
    fill: C.stickyYellow,
    sticky: true,
    label: text(
      'Rate-Limit am\nGateway prüfen',
      'Check the rate\nlimit at the gateway'
    ),
  },
  {
    id: 'live-note-2',
    compact: { x: 20, y: 416, w: 150, h: 64 },
    x: 205,
    y: 350,
    w: 150,
    h: 110,
    fill: C.stickyPink,
    sticky: true,
    label: text(
      'Sitzungen laufen\nnach 12 h ab',
      'Sessions expire\nafter 12 h'
    ),
  },
  {
    id: 'live-note-3',
    compact: { x: 20, y: 488, w: 150, h: 64 },
    x: 40,
    y: 470,
    w: 150,
    h: 110,
    fill: C.stickyGreen,
    sticky: true,
    label: text('Wiederherstellung\neinmal testen', 'Test a restore\nonce'),
  },
  {
    id: 'live-note-4',
    compact: { x: 200, y: 488, w: 150, h: 64 },
    x: 205,
    y: 490,
    w: 150,
    h: 90,
    fill: C.stickyBlue,
    sticky: true,
    label: text(
      'Wer pflegt den\nSync-Raum?',
      'Who looks after\nthe sync room?'
    ),
  },
];

function diagramSteps(): PlanStep[] {
  const plan: PlanStep[] = [
    status('beschriftet die Übersicht', 'titles the overview'),
    ...drawText(
      {
        id: 'live-title',
        x: 40,
        y: 24,
        w: 520,
        size: 24,
        compact: { x: 20, y: 76, w: 350, size: 19 },
      },
      text('So hängt das System zusammen', 'How the system fits together')
    ),
    pause(300),
  ];
  const draw = (id: string): PlanStep[] => {
    const box = ARCHITECTURE_BOXES.find((candidate) => candidate.id === id);
    if (!box) throw new Error(`canvas scene: no box "${id}"`);
    return drawBox(box);
  };
  const link = (id: string): PlanStep[] => {
    const entry = ARCHITECTURE_LINKS.find((candidate) => candidate.id === id);
    if (!entry) throw new Error(`canvas scene: no link "${id}"`);
    return drawLink(entry);
  };
  plan.push(status('zeichnet den Einstieg', 'draws the entry point'));
  plan.push(
    ...draw('live-web'),
    ...draw('live-gateway'),
    ...link('live-l-web')
  );
  plan.push(status('ergänzt die Dienste', 'adds the services'));
  plan.push(...draw('live-docs'), ...link('live-l-docs'));
  plan.push(...draw('live-auth'), ...link('live-l-auth'));
  plan.push(status('verbindet Sync und Daten', 'connects sync and data'));
  plan.push(...draw('live-sync'), ...link('live-l-sync'));
  plan.push(...draw('live-db'), ...link('live-l-db'));
  plan.push(...link('live-l-check'), pause(900));
  return plan;
}

function noteSteps(): PlanStep[] {
  const plan: PlanStep[] = [
    status('liest die Skizze mit', 'reads along'),
    pause(2200),
    status('klebt Notizen an', 'sticks on notes'),
  ];
  for (const note of ARCHITECTURE_NOTES) {
    plan.push(...drawBox(note), pause(900));
  }
  return plan;
}

export const CANVAS_ARCHITECTURE: LiveScene = {
  id: 'canvas-architecture',
  kind: 'canvas',
  titleKey: 'demoLiveEdit.sceneCanvasArchitectureTitle',
  descriptionKey: 'demoLiveEdit.sceneCanvasArchitectureDescription',
  agents: [
    { id: 'mara', name: 'Mara', color: 'violet', role: 'designer' },
    { id: 'jonas', name: 'Jonas', color: 'orange', role: 'reviewer' },
  ],
  parallel: true,
  minAgents: 1,
  file: {
    id: FILE_ID,
    fileType: 'canvas',
    name: {
      de: 'Systemübersicht – live gezeichnet',
      en: 'System overview – drawn live',
    },
    created: true,
    route: ({ touch }) =>
      touch ? `/canvas/${FILE_ID}` : `/drive/canvas/${FILE_ID}`,
  },
  timelines: [
    { agent: 'mara', steps: diagramSteps() },
    { agent: 'jonas', startDelayMs: 9000, steps: noteSteps() },
  ],
};

registerLiveScene(CANVAS_ARCHITECTURE);

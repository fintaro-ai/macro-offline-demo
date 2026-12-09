/**
 * One agent writes an HTML dashboard into the Code block, and the block's
 * Render preview beside the source fills in as the page takes shape: first the
 * bare structure, then the styles, the key figures, the table, the chart's
 * frame and last the script that draws the chart from the table. The preview
 * refreshes at the end of each part (never per keystroke, which would reload
 * the frame constantly). The page is self-contained, like the seeded
 * artifacts: no external address, font or image.
 */

import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene } from '../../types';
import {
  before,
  pause,
  refresh,
  src,
  status,
  toEnd,
  write,
} from '../code/plan';
import {
  CHART,
  SCRIPT,
  SKELETON,
  STYLES,
  TABLE,
  TILES,
} from './dashboard-source';

export const HTML_DASHBOARD_FILE_ID = ids.uuid('live-edit:html-dashboard');

export const HTML_DASHBOARD: LiveScene = {
  id: 'html-dashboard',
  kind: 'html',
  titleKey: 'demoLiveEdit.sceneHtmlDashboardTitle',
  descriptionKey: 'demoLiveEdit.sceneHtmlDashboardDescription',
  agents: [{ id: 'elias', name: 'Elias', color: 'orange', role: 'designer' }],
  parallel: false,
  file: {
    id: HTML_DASHBOARD_FILE_ID,
    fileType: 'html',
    name: {
      de: 'Umsatz-Dashboard (live gebaut)',
      en: 'Revenue dashboard (built live)',
    },
    created: true,
    route: ({ touch }) =>
      touch
        ? `/code/${HTML_DASHBOARD_FILE_ID}`
        : `/drive/code/${HTML_DASHBOARD_FILE_ID}`,
  },
  timelines: [
    {
      agent: 'elias',
      steps: [
        status('liest die Vorgabe', 'reads the brief'),
        pause(1400),

        status('legt das Gerüst an', 'lays out the structure'),
        write(src(SKELETON, false), 'stream'),
        refresh(),
        pause(1200),

        status('gestaltet die Seite', 'styles the page'),
        before('</head>'),
        write(src(STYLES), 'stream'),
        refresh(),
        pause(1400),

        status('baut die Kennzahlen', 'builds the key figures'),
        before('</main>'),
        write(src(TILES), 'stream'),
        refresh(),
        pause(1100),

        status('trägt die Tabelle ein', 'adds the table'),
        write(src(TABLE), 'stream'),
        refresh(),
        pause(1100),

        status('bereitet das Diagramm vor', 'prepares the chart'),
        write(src(CHART), 'stream'),
        refresh(),
        pause(1300),

        status('schreibt das Skript', 'writes the script'),
        before('</body>'),
        write(src(SCRIPT), 'stream'),
        refresh(),
        pause(2200),

        status('prüft die Ansicht', 'checks the result'),
        toEnd(),
        pause(1200),
        status('fertig', 'done'),
      ],
    },
  ],
};

registerLiveScene(HTML_DASHBOARD);

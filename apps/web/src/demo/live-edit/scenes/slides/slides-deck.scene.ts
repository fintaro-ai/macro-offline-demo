/**
 * An agent builds a short deck in the presentation editor, one object at a
 * time: it writes the title slide, adds an agenda and types its points, adds
 * a chart slide where the columns appear and a callout is typed beside them,
 * and ends with a closing slide and speaker notes. The deck is a new file in
 * Drive; every run starts from its first slide.
 *
 * Positions are fractions of the slide, so the scene suits any slide size.
 */

import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene, PlanStep } from '../../types';
import { SLIDES_DECK_KEY } from './base-deck';
import {
  addShape,
  addSlide,
  adopt,
  fill,
  format,
  notes,
  pause,
  setChart,
  status,
  text,
  typeInto,
} from './plan';

const FILE_ID = ids.uuid(`doc:${SLIDES_DECK_KEY}`);

/** The colours the deck's accents use (the sample deck's own blues and greens). */
const ACCENT = '#2563eb';
const SOFT = '#dbeafe';

/** Quarterly revenue in millions of euros: last year, then this year. */
export const DECK_CHART = {
  categories: [
    text('Q1', 'Q1'),
    text('Q2', 'Q2'),
    text('Q3', 'Q3'),
    text('Q4', 'Q4'),
  ],
  lastYear: [3.1, 3.4, 3.8, 4.2],
  thisYear: [3.6, 4.1, 4.6, 5.3],
} as const;

function steps(): PlanStep[] {
  return [
    status('schreibt die Titelfolie', 'writes the title slide'),
    pause(1000),
    ...adopt({
      ref: 'cover',
      index: 0,
      title: 'cover-title',
      body: 'cover-sub',
      clearRest: true,
    }),
    ...typeInto(
      'cover-title',
      text('Produktstart 2027', 'Product launch 2027')
    ),
    ...typeInto(
      'cover-sub',
      text(
        'Zwischenstand für das Führungsteam',
        'Progress report for the leadership team'
      )
    ),

    status('legt die Agenda an', 'sets up the agenda'),
    ...addSlide({
      ref: 'agenda',
      layout: 'content',
      title: 'agenda-title',
      body: 'agenda-body',
    }),
    ...typeInto('agenda-title', text('Agenda', 'Agenda')),
    ...typeInto(
      'agenda-body',
      text(
        'Wo wir stehen\nZahlen im Überblick\nRisiken und Gegenmaßnahmen\nNächste Schritte',
        'Where we stand\nThe numbers at a glance\nRisks and countermeasures\nNext steps'
      ),
      'brisk'
    ),

    status('baut die Umsatzfolie', 'builds the revenue slide'),
    ...addSlide({
      ref: 'revenue',
      layout: 'titleOnly',
      title: 'revenue-title',
    }),
    ...typeInto(
      'revenue-title',
      text('Umsatz wächst in jedem Quartal', 'Revenue grows every quarter')
    ),
    ...addShape({
      ref: 'revenue-chart',
      slide: 'revenue',
      x: 0.07,
      y: 0.27,
      w: 0.55,
      h: 0.64,
      shape: {
        kind: 'chart',
        chartType: 'column',
        categories: [...DECK_CHART.categories],
        series: [
          {
            name: text('Vorjahr', 'Last year'),
            values: [...DECK_CHART.lastYear],
          },
        ],
        title: text('Umsatz in Mio. €', 'Revenue in € million'),
      },
    }),
    pause(500),
    ...setChart({
      shape: 'revenue-chart',
      categories: [...DECK_CHART.categories],
      series: [
        {
          name: text('Vorjahr', 'Last year'),
          values: [...DECK_CHART.lastYear],
        },
        {
          name: text('Dieses Jahr', 'This year'),
          values: [...DECK_CHART.thisYear],
        },
      ],
    }),
    ...addShape({
      ref: 'revenue-callout',
      slide: 'revenue',
      x: 0.67,
      y: 0.31,
      w: 0.26,
      h: 0.22,
      shape: { kind: 'shape', preset: 'roundRect' },
    }),
    ...fill('revenue-callout', SOFT),
    ...typeInto(
      'revenue-callout',
      text('+26 % im Schlussquartal', '+26 % in the last quarter')
    ),
    ...format({
      shape: 'revenue-callout',
      run: { size: 20, bold: true, color: '#1e3a8a' },
      para: { align: 'center' },
    }),
    ...addShape({
      ref: 'revenue-note',
      slide: 'revenue',
      x: 0.67,
      y: 0.58,
      w: 0.26,
      h: 0.26,
      shape: { kind: 'textBox' },
    }),
    ...typeInto(
      'revenue-note',
      text(
        'Abos tragen den Zuwachs, Schulungen stabilisieren sich.',
        'Subscriptions carry the growth, training is steadying.'
      ),
      'brisk'
    ),
    ...format({ shape: 'revenue-note', run: { size: 16 } }),
    ...notes(
      'revenue',
      text(
        'Zahlen aus dem Controlling, Stand Quartalsabschluss.',
        'Figures from finance, as of the quarter close.'
      )
    ),

    status('schließt die Präsentation ab', 'closes the deck'),
    ...addSlide({
      ref: 'close',
      layout: 'title',
      title: 'close-title',
      body: 'close-sub',
    }),
    ...typeInto('close-title', text('Vielen Dank', 'Thank you')),
    ...typeInto(
      'close-sub',
      text(
        'Fragen und Anmerkungen willkommen',
        'Questions and comments welcome'
      )
    ),
    ...addShape({
      ref: 'close-bar',
      slide: 'close',
      x: 0.275,
      y: 0.8,
      w: 0.2,
      h: 0.012,
      shape: { kind: 'shape', preset: 'rect' },
    }),
    ...fill('close-bar', ACCENT),
    pause(1200),
  ];
}

export const SLIDES_DECK: LiveScene = {
  id: 'slides-deck',
  kind: 'slides',
  titleKey: 'demoLiveEdit.sceneSlidesDeckTitle',
  descriptionKey: 'demoLiveEdit.sceneSlidesDeckDescription',
  agents: [{ id: 'mara', name: 'Mara', color: 'violet', role: 'designer' }],
  parallel: false,
  file: {
    id: FILE_ID,
    fileType: 'pptx',
    name: {
      de: 'Zwischenstand Produktstart – live gebaut.pptx',
      en: 'Launch progress – built live.pptx',
    },
    created: true,
    // The presentation block has no Drive-nested route (it falls back to Home).
    route: () => `/pptx/${FILE_ID}`,
  },
  timelines: [{ agent: 'mara', steps: steps() }],
};

registerLiveScene(SLIDES_DECK);

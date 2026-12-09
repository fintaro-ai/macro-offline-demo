// Demo builds only (src/demo/live-edit): agents that write into real files
// while the visitor watches, one at a time or several in parallel.
export default {
  title: 'Live editing',
  hint: 'Agents write into real files while you watch: one at a time, or several in parallel. Opens the file and starts at once.',
  noScenes: 'No live demos are available yet.',
  start: 'Start',
  stop: 'Stop',
  playing: 'Running',
  agentsLabel: 'Agents',
  agentCount: { one: '{{count}} agent', other: '{{count}} agents' },
  modeParallel: 'Agents write at the same time',
  modeSequence: 'Agents take turns',
  unknownScene: 'There is no live demo called "{{id}}".',

  barLabel: 'Live editing',
  pause: 'Pause',
  resume: 'Resume',
  restart: 'Start again',
  close: 'Close',
  speedLabel: 'Speed',
  speedValue: '{{speed}}×',
  statusPreparing: 'Getting the file ready …',
  statusRunning: 'Live',
  statusPaused: 'Paused',
  statusPausedInput: 'Paused while you edit',
  statusFinished: 'Done',
  statusStopped: 'Stopped',
  statusFailed: 'The live demo could not start.',

  chipsLabel: 'Agents at work',
  chipWriting: 'Agent {{name}} is writing …',
  chipWorking: 'Agent {{name}} is working …',
  chipWaiting: 'Agent {{name}} is waiting',
  chipDone: 'Agent {{name}} is done',
  chipPaused: 'Agent {{name}} is paused',
  chipStatus: 'Agent {{name}}: {{status}}',
  cursorLabel: 'Agent {{name}}',

  roleWriter: 'Writer',
  roleEditor: 'Editor',
  roleAnalyst: 'Analyst',
  roleCoder: 'Developer',
  roleDesigner: 'Designer',
  roleResearcher: 'Researcher',
  roleReviewer: 'Reviewer',

  panelLabel: 'Run result',
  panelRunning: 'Running',
  panelPassed: 'Passed',
  panelFailed: 'Failed',

  sceneCodeSingleTitle: 'Agent writes code and fixes a bug',
  sceneCodeSingleDescription:
    'Mara writes a small module with its checks into the Code block, line by line with syntax highlighting. She runs it, reads the two failures, fixes the wrong line and runs it again.',
  sceneCodeParallelTitle: 'Code and docs at the same time',
  sceneCodeParallelDescription:
    'Mara writes the code while Jonas writes its documentation, side by side in two panes. Each has a name, a color and a cursor.',
  sceneHtmlDashboardTitle: 'Agent builds a dashboard live',
  sceneHtmlDashboardDescription:
    'Elias writes an HTML dashboard step by step while the preview beside the code fills in: structure, styles, key figures, a table and a chart.',

  sceneMarkdownSingleTitle: 'Agent writes a project brief',
  sceneMarkdownSingleDescription:
    'Mara writes a project brief into a new note, typing live in the real editor: headings, bullets, a table and a checklist she ticks off.',
  sceneMarkdownParallelTitle: 'Three agents write one report',
  sceneMarkdownParallelDescription:
    'Mara, Jonas and Lena fill the sections of one shared report at the same time: summary, a risk table and next steps. Each has a name, a color and a cursor.',
  sceneMarkdownReviewTitle: 'Agent reviews while another writes',
  sceneMarkdownReviewDescription:
    'Jonas goes through a rough draft and suggests better phrases, struck through and rewritten in place, while Mara adds a new section below.',
  sceneSheetRevenueTitle: 'Agent builds a revenue table',
  sceneSheetRevenueDescription:
    'Mara builds a revenue table in a spreadsheet cell by cell: header, quarterly figures, formulas, totals and formats.',
  sceneSheetTeamTitle: 'Agents build a plan together',
  sceneSheetTeamDescription:
    'Mara, Elias and Noor fill one spreadsheet at the same time: revenue, costs and an evaluation with a chart. Each agent has its own color.',
  sceneCanvasArchitectureTitle: 'Agent draws a system diagram',
  sceneCanvasArchitectureDescription:
    'Mara draws an architecture diagram on the canvas: boxes appear, labels are typed and arrows connect them. Jonas sticks review notes on the board at the same time.',
  sceneSlidesDeckTitle: 'Agent builds a presentation',
  sceneSlidesDeckDescription:
    'Mara builds a short deck in the presentation editor: a title slide, an agenda, a chart slide where the columns appear and a callout is typed beside them, and a closing slide.',
};

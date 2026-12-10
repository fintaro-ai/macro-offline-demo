// Demo builds only (src/demo/live-edit/scenes/showcase): the agent team scene
// and its board, where five agents write five files at once.
export default {
  sceneAgentTeamTitle: 'Agent team: five files at once',
  sceneAgentTeamDescription:
    'Five agents work on one project at the same time: Mara writes the offer text, Noor fills the price table, Lena drafts the cover mail (a draft that is never sent), Elias builds a one-page overview and Pavel updates the task list. A board shows each agent and its file, and you can hold any one of them.',

  boardLabel: 'Agent team',
  boardTitle: 'Agent team',
  progress: { other: '{{done}} of {{count}} done' },
  collapse: 'Collapse the board',
  expand: 'Show the board',

  stateWriting: 'Writing',
  stateWaiting: 'Waiting',
  stateDone: 'Done',
  statePaused: 'Paused',
  stateStopped: 'Stopped',
  stateUnavailable: 'Not available',

  open: 'Open',
  openLabel: 'Open {{file}}',
  pause: 'Pause',
  pauseLabel: 'Pause {{name}}',
  resume: 'Resume',
  resumeLabel: 'Resume {{name}}',
  openFailed: 'Could not open {{file}}.',

  kindNote: 'Note',
  kindSheet: 'Spreadsheet',
  kindHtml: 'Web page',
  kindMail: 'Mail draft',

  summaryTitle: 'The team is done',
  summaryStoppedTitle: 'The run was stopped',
  summaryFiles: { one: '{{count}} file', other: '{{count}} files' },
  summaryEdits: { one: '{{count}} edit', other: '{{count}} edits' },
  summaryTime: '{{time}} min',
  summaryMailNote: 'The cover mail is a draft in Drafts. It has not been sent.',
  runAgain: 'Run again',
  close: 'Close',
};

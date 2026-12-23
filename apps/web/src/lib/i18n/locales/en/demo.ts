export default {
  // Shown on the plain page too, so it names no demo.
  externalLinkBlocked: "Links to other sites can't open here",
  externalLinkBlockedDescription:
    'This page runs offline, so nothing leaves it.',
  switchingToGerman: 'Loading the German demo content…',
  switchingToEnglish: 'Loading the English demo content…',

  // Demo shell (src/demo/ui): the trigger, the panel and its actions.
  shellTrigger: 'Demo',
  shellTriggerLabel: 'Open the demo controls',
  shellMenuItem: 'Demo controls',
  panelTitle: 'Macro demo',
  panelSubtitle: 'Alpenblick Software GmbH · runs offline in this browser',
  panelLanguage: 'Language',
  languageGerman: 'Deutsch',
  languageEnglish: 'English',
  panelBrand: 'Brand',
  panelOpenStudio: 'Open the Branding Studio',
  panelGuide: 'Guided tour',
  panelGuideDescription: 'Twelve chapters with stories from everyday work',
  panelLiveEvents: 'Simulate live events',
  panelSession: 'Start over',
  panelRestart: 'Restart the demo',
  panelOnboarding: 'Start onboarding again',
  panelSignOut: 'Sign out and show sign-in',
  panelReset: 'Reset demo data',
  panelAbout: 'About this demo',
  panelPreparing: 'Preparing the demo…',
  resetConfirmTitle: 'Reset the demo data?',
  resetConfirmBody:
    'Every change made in this browser is lost: the workspace returns to its original state in both languages, signed in as Lena Hofer.',
  resetConfirm: 'Reset',
  cancel: 'Cancel',
  close: 'Close',
  undock: 'Show the demo as a large window again',
  dock: 'Show the demo beside the app, with a live preview',
  dockSheet: 'Show the demo below the app, with a live preview',
  dockResize: 'Resize the demo column',
  dockResizeSheet: 'Resize the demo sheet',

  // Start dialog.
  startTitle: 'Macro demo · Alpenblick Software GmbH',
  startDescription:
    'The complete workspace of a fictional software company from Vienna. Choose a language, how to start and a brand.',
  startLanguage: 'Language',
  startMode: 'How to start',
  startWorkspace: 'Explore the workspace',
  startWorkspaceDescription:
    'Signed in as Lena Hofer, CEO, with the whole team’s work.',
  startOnboarding: 'Start with onboarding',
  startOnboardingDescription:
    'As the new hire Clara Neumann, go through the real onboarding, then join the team.',
  startSignIn: 'Show the sign-in page',
  startSignInDescription:
    'The real sign-in page: any email address and any six-digit code sign you in.',
  startBrand: 'Brand',
  startBrandHint: 'You can change it any time in the Branding Studio.',
  startPrivacy:
    'All data is fictional and stays in this browser. No servers are contacted.',
  startConfirm: 'Start the demo',
  startTipDesktop: 'The guided tour is under Demo, bottom left',
  startTipTouch: 'The guided tour is in More, under Demo controls',

  // Guided tour („Demo-Leitfaden“, src/demo/guide).
  guideTitle: 'Demo guide',
  guideDescription:
    'Twelve short stories show how a company in Germany or Austria works with Macro. Choose Show to jump to the screen.',
  guideShow: 'Show',
  guideChapterOf: 'Chapter {{index}} of {{count}}',
  guideProgress: { other: '{{seen}} of {{count}} shown' },
  guideSeen: 'Shown',
  guideNextChapter: 'Next chapter',
  guidePreviousChapter: 'Previous chapter',
  guideAllChapters: 'All chapters',
  guideOpen: 'Open the demo guide',
  guideClose: 'Close the demo guide',
  guideStartOver: 'Start over',
  guideStepNext: 'Next',
  guideStepBack: 'Back',
  guideStepDone: 'Done',
  guideStepClose: 'End the chapter',
  guideStepMissing:
    'This part isn’t on screen yet. Open it as described and the highlight follows.',
  guideWaiting: 'Continue the chapter here',
  guideShowSidebar: 'Show the sidebar to continue',

  guide1Title: 'Home: what matters today',
  guide1Summary: 'Focus, mentions, meetings',
  guide1Story:
    'Monday morning in Vienna: Lena Hofer opens Macro and sees at a glance what matters today – new mentions, customer emails, tasks that are due and the day’s meetings. Instead of opening five tools one after another, the day starts in one place.',
  guide1Step1Title: 'Focus instead of inbox chaos',
  guide1Step1Body:
    'Home collects mentions, messages, emails and tasks in one list. Signal shows what needs your attention; Noise waits until you have time.',
  guide1Step2Title: 'The day at a glance',
  guide1Step2Body:
    'Next to it you see today’s meetings and can start right away with the AI assistant, for example: “Prepare me for the Donautal call.”',

  guide2Title: 'Channels and direct messages',
  guide2Summary: 'Team talk instead of email ping-pong',
  guide2Story:
    'In the #vertrieb channel, Sophie Wagner from Munich aligns the offer for Donautal Logistik AG with the team. Questions, decisions and documents stay in the thread with the topic – instead of long chains of “Re: Re: Fwd:”.',
  guide2Step1Title: 'Every conversation in one place',
  guide2Step1Body:
    'Channels for teams and topics, direct messages for one-to-one talks, and groups such as the management round.',
  guide2Step2Title: 'Threads keep the context',
  guide2Step2Body:
    'Open #vertrieb: replies about the Donautal offer run in a thread, with reactions, mentions and linked documents.',
  guide2Step2Entry: 'Open #vertrieb to continue',
  guide2Step3Title: 'Write, mention, link',
  guide2Step3Body:
    'Type @ to mention colleagues, agents or documents. Tip: under Live events in the demo controls, a colleague writes to you in real time.',

  guide3Title: 'Email with Signal and Noise',
  guide3Summary: 'Customer requests first, newsletters later',
  guide3Story:
    'The question from Donautal Logistik AG about the offer and the tender documents from Stadtwerke Feldkirch land at the top in Signal; industry newsletters wait in Noise. The AI assistant drafts replies in the customer’s context – you review and send.',
  guide3Step1Title: 'Customer requests first',
  guide3Step1Body:
    'Signal separates what needs a reply from newsletters and notifications, so no customer request gets lost in the noise.',
  guide3Step1Entry: 'Open the inbox to continue',
  guide3Step2Title: 'Reply with an AI draft',
  guide3Step2Body:
    'Open the email from Donautal and let the assistant draft a reply – based on the offer and the conversation so far.',

  guide4Title: 'Edit documents together',
  guide4Summary: 'Offer, GDPR record, comments, versions',
  guide4Story:
    'The offer for Donautal and the GDPR record of processing activities are written together: sales, engineering and management edit at the same time, comment on sections and see every version. No more “offer_final_v7_LH.docx” attachments.',
  guide4Step1Title: 'All knowledge in one place',
  guide4Step1Body:
    'Drive holds offers, minutes, policies, spreadsheets and PDFs – organized by department and searchable.',
  guide4Step2Title: 'Comments and versions',
  guide4Step2Body:
    'Open the Donautal offer: comments sit right next to the text, and earlier versions can be compared at any time.',

  guide5Title: 'Tasks and projects',
  guide5Summary: 'Release 4.3, ISO 27001, board and list',
  guide5Story:
    'Release 4.3 “Gletscher” and the ISO 27001 certification run in parallel. Every task has an owner, a due date and a status – on the board, in the list or on the timeline.',
  guide5Step1Title: 'Projects at a glance',
  guide5Step1Body:
    'Projects such as Release 4.3, Expansion Germany 2027 and ISO/IEC 27001 & NIS2 bundle the work of several teams.',
  guide5Step2Title: 'Owners and due dates',
  guide5Step2Body:
    'Sort and filter by owner, priority and due date; overdue tasks stand out immediately.',
  guide5Step3Title: 'Labels for customer, bug, compliance',
  guide5Step3Body:
    'Labels and saved views give every team its own view of the same tasks.',

  guide6Title: 'CRM and sales pipeline',
  guide6Summary: 'Deals in euros, stages, contacts, email history',
  guide6Story:
    'Sales DACH at a glance: Donautal Logistik (€113,760), Stadtwerke Feldkirch (€84,000) and Hofmann Maschinenbau (€66,000) in their stages. On each customer you see contacts, meetings and the full email history – without copying anything into the CRM.',
  guide6Step1Title: 'Companies and contacts',
  guide6Step1Body:
    'Every customer, prospect and partner with their contacts – from Brauerei Kaltenbach to the law firm Pichler & Partner.',
  guide6Step2Title: 'The whole relationship',
  guide6Step2Body:
    'Open Donautal Logistik: deal stage, contacts, emails and notes on one page.',

  guide7Title: 'Calendar and booking links',
  guide7Summary: 'Jour fixe, customer meetings, intro call 30 min',
  guide7Story:
    'The Monday jour fixe at 9:30, Thursday’s sprint review, the video call with Donautal and the appointment at Moser Steuerberatung: every calendar in one view. New customers book a free slot themselves through the “Intro call 30 min” link.',
  guide7Step1Title: 'Your week under control',
  guide7Step1Body:
    'Meetings with guests, video links and notes; the discussion about a meeting stays with the meeting.',
  guide7Step2Title: 'Share your availability',
  guide7Step2Body:
    'Copy free times into an email or share the “Intro call 30 min” booking link.',
  guide7Step2Entry: 'Show the calendar sidebar to continue',

  guide8Title: 'AI assistant and agents',
  guide8Summary: 'Minutes, offer comparison, support triage',
  guide8Story:
    'The AI assistant summarizes the jour fixe minutes, compares offers and drafts replies – citing your own documents. Agents such as the sales assistant and support triage take on recurring work in the background.',
  guide8Step1Title: 'Ask in your context',
  guide8Step1Body:
    'Choose Auto, Chat or Code and ask, for example: “Summarize the minutes of the last jour fixe.”',
  guide8Step2Title: 'Agents on the team',
  guide8Step2Body:
    'The sales assistant, support triage and release checker work with the same permissions as your team.',
  guide8Step2Entry: 'Open Agents to continue',

  guide9Title: 'Routines and automations',
  guide9Summary: 'Weekly report, inbox, open offers',
  guide9Story:
    'Every Monday at 8:00 the weekly sales report is ready, every morning at 7:30 a summary of the inbox, and on Fridays a routine checks open offers. Recurring work runs reliably without anyone having to remember it.',
  guide9Step1Title: 'Scheduled routines',
  guide9Step1Body:
    'Every routine has a schedule, an instruction in plain language and a list of its runs with their results.',

  guide10Title: 'Teams, permissions and privacy',
  guide10Summary: 'Roles, sharing, guest access, GDPR',
  guide10Story:
    'Roles for owner, admins and members, sharing per document and channel, and guest access for partners such as the law firm Pichler & Partner. For the GDPR, Alpenblick documents its processing in a record of processing activities. (Demo text, not legal advice.)',
  guide10Step1Title: 'Members and roles',
  guide10Step1Body:
    'Admins manage roles, seats and invitations here. Access to the CRM can be set per person.',

  guide11Title: 'Onboarding new employees',
  guide11Summary: 'Invitation, checklist, settings',
  guide11Story:
    'Clara Neumann starts on Monday. She receives an invitation, sets up her inbox, tools and team in a few steps, and finds the onboarding checklist in Drive. Experience the onboarding yourself – from Clara’s point of view.',
  guide11Action: 'Start onboarding as Clara',
  guide11Step1Title: 'Invite colleagues',
  guide11Step1Body:
    'Invite sends new employees their access; an invitation link works for a whole department.',

  guide12Title: 'Experimental features',
  guide12Summary: 'Feature flags and open upstream pull requests',
  guide12Story:
    'This demo turns on every experimental feature and includes upstream changes that are still under review. About this demo lists every feature flag and every integrated pull request.',
  guide12Action: 'Show flags and pull requests',
  guide12Step1Title: 'Suggestions for you',
  guide12Step1Body:
    'The For you page is one of the experimental features: Macro suggests what to do next.',

  // Live agent (src/demo/agent): the cursor that drives the app, its
  // controls, the Live-Agent panel, chapters and commands.
  agentName: 'Live agent',
  agentMenuItem: 'Live agent',
  agentMenuItemDescription:
    'A cursor of its own shows the app or does what you ask',
  startAgent: 'Let the live agent guide you',
  startAgentDescription:
    'Start as Lena Hofer and watch: the live agent moves its own cursor through the workspace, creates real demo data and explains each step.',
  agentPanelTitle: 'Live agent',
  agentPanelDescription:
    'Write what the live agent should show or do. It answers briefly and then does it on screen with its own cursor. Everything runs offline in this browser.',
  agentPanelHint: 'Your own click or key press pauses the agent at any time.',
  agentInputLabel: 'Request to the live agent',
  agentInputPlaceholder: 'What should I show or do?',
  agentSend: 'Send',
  agentSuggestions: 'Try, for example',
  agentChapters: 'Chapters of the tour',
  agentStart: 'Start',
  agentStartChapter: 'Start the chapter {{chapter}}',
  agentStartTour: 'Start the whole tour',
  agentThinking: 'The local model is choosing…',
  agentThinkingChrome: 'Chrome’s built-in model is choosing…',
  agentThinkingClaude: '{{model}} is choosing…',

  // The live agent's model (src/demo/agent/ui/backend-section.tsx).
  agentBackendTitle: 'Model',
  agentBackendScripted: 'Scripted',
  agentBackendScriptedHint:
    'Matches requests to the tour’s commands in this browser. Nothing leaves the page.',
  agentBackendChrome: 'Chrome built-in AI',
  agentBackendChromeHint:
    'Chrome’s model on this device picks the command. Nothing leaves the page.',
  agentBackendClaude: 'Claude with your API key',
  agentBackendClaudeHint:
    'Claude picks the command. Your key and the request go from this browser to api.anthropic.com only, and usage is billed to your Anthropic account.',
  agentBackendChromeChecking:
    'Checking whether Chrome’s built-in AI is available…',
  agentBackendChromeUnsupported:
    'Not available in this browser. It needs a recent Chrome with built-in AI (the Prompt API) turned on.',
  agentBackendChromeUnavailable:
    'Chrome cannot run its built-in model on this device.',
  agentBackendChromeDownloadable:
    'Chrome has to download its model once before it can answer.',
  agentBackendChromeDownload: 'Download model',
  agentBackendChromeDownloading:
    'Chrome is downloading its model… {{percent}}%',
  agentBackendChromeReady: 'Ready. Runs on this device.',
  agentBackendClaudeModel: 'Claude model',
  agentBackendKeyLabel: 'Anthropic API key',
  agentBackendKeySave: 'Save key',
  agentBackendKeyCheck: 'Test key',
  agentBackendKeyRemove: 'Remove key',
  agentBackendKeySaved: 'Key saved in this browser.',
  agentBackendKeyShape:
    'This doesn’t look like an Anthropic API key (it starts with {{prefix}}).',
  agentBackendKeyStorage:
    'This browser can’t store the key (a private window or blocked storage).',
  agentBackendKeyChecking: 'Testing the key…',
  agentBackendKeyValid: 'The key works.',
  agentBackendKeyPrivacy:
    'The key stays in this browser until you remove it or reset the demo. It is never part of links, exports or the demo data. Anyone using this browser profile can use it.',
  agentBackendKeyMissing: 'Without a key the agent uses the scripted matcher.',
  agentBackendFellBack:
    '{{reason}} The agent used the scripted matcher instead.',
  agentBackendErrorUnauthorized: 'The key was refused.',
  agentBackendErrorRateLimited:
    'Too many requests, or no credit left on the account.',
  agentBackendErrorOverloaded: 'The model provider is busy right now.',
  agentBackendErrorRefused: 'The model declined this request.',
  agentBackendErrorBadAnswer: 'The model gave no usable answer.',
  agentBackendErrorNetwork: 'The model provider couldn’t be reached.',
  agentBackendErrorTimeout: 'The model took too long.',
  agentBackendErrorUnavailable: 'The model isn’t available.',
  agentTourTitle: 'Autopilot tour',
  agentControls: 'Live agent controls',
  agentWindowLabel: 'Call with {{name}}',
  agentWindowTranscript: 'Transcript',
  agentWindowSteps: 'Steps · {{index}} of {{count}}',
  // The Photoshop editor's panels on a phone
  psdShowPanels: 'Show layers and properties',
  psdHidePanels: 'Hide layers and properties',
  agentWindowStepDone: 'Done',
  agentWindowEmpty: 'The agent is about to start…',
  agentWindowYou: 'You',
  agentWindowMute: 'Mute the agent',
  agentWindowUnmute: 'Read the agent’s words aloud',
  agentShowDayTitle: 'A day with {{name}}',
  agentShowDaySummary:
    '{{name}} shows one working day, from the first question to the last receipt.',
  showLabel: '{{name}} is presenting',
  showSoundOff: 'Turn the sound off',
  showSoundOn: 'Sound on',
  showSampleData: 'Demo with sample data',
  showStatusToday: 'Works today',
  showStatusDemo: 'Demo only',
  showStatusNext: 'Your first step',
  // A show as a tutorial: first the figure's way, then the visitor's own
  learnLabel: 'Task, {{name}} helps',
  learnHint: 'Hint',
  learnDoIt: '{{name}} does it',
  learnBothRight: 'Your decision. Both are right.',
  learnOnlyYou: 'Only you do this. I will wait.',
  learnBack: 'Back to the example',
  learnNext: 'Next',
  learnAgain: 'Show it again',
  learnOverview: 'Overview',
  learnWatchOnly: 'To watch',
  learnTried: 'Tried already',
  learnStartHere: 'Good to start with',
  learnMenuItem: 'See examples and try them',
  learnMenuItemDescription:
    'Pick an example, watch it briefly, then do a similar one yourself.',
  agentWindowOpenPanel: 'Open the full panel',
  agentWindowShowMore: 'Show the transcript, steps and speed',
  agentWindowShowLess: 'Show less',
  agentChapter: 'Chapter',
  agentSceneOf: 'Step {{index}} of {{count}} · {{title}}',
  agentPrevious: 'Previous step',
  agentNext: 'Next step',
  agentPause: 'Pause',
  agentResume: 'Continue',
  agentSpeed: 'Speed',
  agentSpeedSlow: 'Slow',
  agentSpeedNormal: 'Normal',
  agentSpeedFast: 'Fast',
  agentSpeedTurbo: 'Turbo',
  agentSpeedValue: 'Speed {{value}}',
  agentWindowResetPosition: 'Move to the bottom right',
  agentStop: 'Stop the live agent',
  agentTakeover: 'You are taking over – continue?',
  agentDone: 'Done',
  agentStopped: 'Stopped',
  agentFailedShort: 'Stopped: a step did not work',
  agentReplay: 'Again',
  agentOpenPanel: 'New request',
  agentDismiss: 'Close',
  agentStepSkipped: 'Skipped: {{step}}',
  agentTakenUp: 'Working on it…',
  agentWaitingPage: 'Waiting for the page to load…',
  agentWaitingFor: 'Waiting for “{{name}}” to appear…',
  agentWaitingApp: 'Waiting for the app…',
  agentFailed:
    'I cannot get past “{{step}}” here. Start the step again, or reset the demo data in the demo controls.',

  agentChapterHomeTitle: 'Home and a new task',
  agentChapterHomeSummary:
    'From Home to a task draft with an assignee and due date.',
  agentHomeSceneHome: 'Home',
  agentHomeSceneTasks: 'Open Tasks',
  agentHomeSceneCreate: 'Draft a task',
  agentHomeWelcome:
    'Hello, I am the live agent. I use the app with my own cursor, just as you would. This is Lena Hofer’s Home at Alpenblick Software.',
  agentHomeInbox:
    'Everything that needs Lena’s attention comes together here: emails, messages, mentions and tasks.',
  agentHomeOpenTasks: 'Next I open Tasks.',
  agentHomeTasksList:
    'Lena’s open tasks, grouped by priority, each with a due date, a project and the people in charge.',
  agentHomeCreate: 'I’ll draft a task to follow up on the Donautal offer.',
  agentHomeAssign: '{{name}} from sales takes it on with Lena.',
  agentHomeDue: 'It is due on Friday.',
  agentHomeSubmit: 'You decide whether to create the task.',
  agentHomeUrgent: 'I’ll mark it as urgent.',

  agentChapterBrandTitle: 'Branding',
  agentChapterBrandSummary:
    'The Branding Studio: another brand over the whole app, the contrast check, and back again.',
  agentBrandSceneOpen: 'Open the Branding Studio',
  agentBrandSceneSwitch: 'Switch the brand',
  agentBrandSceneContrast: 'Check contrast',
  agentBrandSceneRestore: 'Back to your brand',
  agentBrandOpen: 'The Branding Studio gives the whole app another brand.',
  agentBrandStudio:
    'Right now “{{name}}” is applied. Each card is a complete brand: name, logo, colours and typefaces.',
  agentBrandSwitch: 'I apply “{{name}}”.',
  agentBrandSwitched:
    'Navigation, buttons and my own cursor follow at once, in every open view.',
  agentBrandContrastOpen: 'Does the brand stay readable? The studio checks it.',
  agentBrandContrast:
    'Every pairing of text and surface is measured against WCAG, in light and dark.',
  agentBrandRestore: 'I switch back to “{{name}}”.',
  agentBrandDone: 'Everything is as it was. You can change the brand any time.',

  agentCommandShowArea: 'Show an area',
  agentCommandCreateTask: 'Create a task',
  agentCommandSwitchLanguage: 'Switch the language',
  agentCommandSwitchBrand: 'Switch the brand',
  agentCommandStartChapter: 'Start the tour or a chapter',
  agentExampleShowPipeline: 'Show me the sales pipeline',
  agentExampleShowMail: 'Open the email inbox',
  agentExampleCreateTask:
    'Create a task for Sophie: follow up on the offer, due Friday',
  agentExampleLanguage: 'Switch to German',
  agentExampleBrand: 'Switch the brand to Original Macro',
  agentExampleChapter: 'Start the chapter Branding',
  agentExampleTour: 'Start the tour',
  agentParamArea: 'which area',
  agentParamTitle: 'the title after a colon',
  agentParamAssignee: 'for whom',
  agentParamDue: 'the due date',
  agentParamLanguage: 'which language',
  agentParamBrand: 'which brand',
  agentParamChapter: 'which chapter',
  agentReplyShowArea: 'I open {{area}}.',
  agentSayShowArea: 'This is {{area}}.',
  agentReplyTask: 'I’ll draft the task “{{title}}”.',
  agentReplyTaskFor: 'I’ll draft the task “{{title}}” for {{name}}.',
  agentReplyTaskDue: 'I’ll draft the task “{{title}}”, due {{date}}.',
  agentReplyTaskForDue:
    'I’ll draft the task “{{title}}” for {{name}}, due {{date}}.',
  agentReplyLanguage: 'I switch the demo to {{language}}.',
  agentReplyLanguageSame: 'The demo is already in {{language}}.',
  agentSayLanguage:
    'The demo controls hold the language. I choose {{language}}; the page reloads with that content.',
  agentSayLanguageDone: 'Done: the demo now runs in {{language}}.',
  agentReplyBrand: 'I apply the brand “{{brand}}”.',
  agentReplyBrandSame: 'The brand “{{brand}}” is already applied.',
  agentSayBrand: 'Done: the whole app now wears “{{brand}}”.',
  agentReplyChapter: 'I start the chapter “{{chapter}}”.',
  agentChapterDocsTitle: 'Documents',
  agentChapterDocsSummary:
    'Open a document from Drive, add a line to it and leave a comment for the team.',
  agentDocsSceneOpen: 'Open a document',
  agentDocsSceneWrite: 'Write a line',
  agentDocsSceneComment: 'Leave a comment',
  agentDocsIntro:
    'Documents live in Drive, next to your files and folders. I start there.',
  agentDocsFolder:
    'Folders keep notes and drafts together by topic, as in any file system.',
  agentDocsOpened:
    'I open “{{name}}”. It opens right here, with no download and no separate program.',
  agentDocsWrite: 'Now I add a line at the end, just as you would type it.',
  agentDocsWritten:
    'The text is saved while it is written. Nobody has to press “Save”.',
  agentDocsRecapStep: 'Added a line to “{{name}}”',
  agentDocsComment:
    'Questions about a text belong right next to it. I leave a comment for the team.',
  agentDocsCommented:
    'The comment sits under the document, so the answer stays with the text and does not get lost in a chat.',
  agentDocsRecapComment: 'Left a comment under “{{name}}”',
  agentChapterProjTitle: 'Projects and board',
  agentChapterProjSummary:
    'Open the project Release 4.3, read its Kanban board, move a task to another status and see the team board and the timelines.',
  agentProjSceneOpen: 'Open the project',
  agentProjSceneTeam: 'See who works on what',
  agentProjSceneRoadmap: 'Plan on the timeline',
  agentProjSceneProjects: 'Compare the projects',
  agentProjIntro:
    'A project gathers the tasks, the description and the people of one goal. I open Release 4.3.',
  agentProjOverview:
    'The overview shows the goal in words, so newcomers understand what the project is about.',
  agentProjKanban:
    'This saved view shows Release 4.3 as a board: one column per status, completed and canceled work included.',
  agentProjColumns:
    'The columns read from left to right: what is waiting, what is being worked on, what is in review and what is done.',
  agentProjStatus: 'I set “{{title}}” to “{{status}}”.',
  agentProjRecapStatus: '“{{title}}” is now “{{status}}”',
  // SceneStatus, Tasks, StatusDone and Board are no longer shown; they stay
  // until the other languages' entries for them are removed.
  agentProjSceneStatus: 'Change a status',
  agentProjTasks:
    'The tasks of the project are listed here, each with its status.',
  agentProjStatusDone:
    'One click on the status is enough. Everyone on the project sees it at once.',
  agentProjBoard: 'The same tasks as a board: one column per status.',
  agentProjSceneBoard: 'See the board',
  agentProjBoardCard:
    'Each card is a task. Dragging a card to another column changes its status.',
  agentProjCardMoved:
    'The card moves to the column of its new status. Everyone on the project sees it at once.',
  agentProjTeam:
    'The team board shows the same open tasks with one column per person, so you can see at a glance who has too much on their plate.',
  agentProjRoadmap:
    'The roadmap shows every open task as a bar from its start to its due date, grouped by project.',
  agentProjProjects:
    'One level up, the project timeline puts the projects side by side, from Release 4.3 to the campaign in the first quarter.',
  agentProjDone:
    'The board suits the daily stand-up, the team board the workload and the timelines the planning. All of them show the same tasks.',
  agentChapterCrmTitle: 'Customers and pipeline',
  agentChapterCrmSummary:
    'Open the sales pipeline, move a deal to the next stage and leave a note at the customer.',
  agentCrmSceneOpen: 'Open the pipeline',
  agentCrmSceneMove: 'Move a deal',
  agentCrmSceneCustomer: 'Open the customer',
  agentCrmSceneNote: 'Leave a note',
  agentCrmIntro:
    'Your sales pipeline lives next to your documents and mail. I open “Sales DACH”.',
  agentCrmOpened:
    'Every deal sits in a stage, from the first lead to won or lost.',
  agentCrmBoard:
    'As a board, you see at a glance where the deals stand. Donautal Logistik is waiting for the next step.',
  agentCrmMoveForward:
    'The customer has accepted the offer. I move the deal of {{company}} on to “{{stage}}”.',
  agentCrmMoveBack:
    'To keep the demo repeatable, I move the deal of {{company}} back to “{{stage}}”.',
  agentCrmMoved:
    'The stage is saved, and forecasts and reports follow automatically.',
  agentCrmRecapStage: 'Deal of {{company}} is now in “{{stage}}”',
  agentCrmCustomer:
    'Behind every deal there is a customer record. I open Donautal Logistik.',
  agentCrmRecord:
    'Contacts, deals, mail and notes of one customer come together here.',
  agentCrmNote:
    'I leave a note, so the whole team knows the state of the talks.',
  agentCrmNoted:
    'The note stays at the customer. Whoever calls next knows what was agreed.',
  agentCrmRecapNote: 'Left a note at {{company}}',
  agentChapterTypingTitle: 'Typing tour',
  agentChapterTypingSummary:
    'One calm pass through Macro: in each area I type one thing at reading pace, from a task to a note at the customer.',
  agentTypingSceneTask: 'Type a task',
  agentTypingSceneDocument: 'Add a paragraph',
  agentTypingSceneChannel: 'Post a message',
  agentTypingSceneMail: 'Reply to a mail',
  agentTypingSceneCalendar: 'Plan an event',
  agentTypingSceneCrm: 'Note at the customer',
  agentTypingTask: 'First, a task draft with an assignee and due date.',
  agentTypingDocument: 'Now a short paragraph at the end of the backlog.',
  agentTypingChannel: 'A quick update for #{{channel}}.',
  agentTypingMail: 'Now a reply to {{name}}.',
  agentTypingCalendar: 'An event with {{name}} as a guest.',
  agentTypingCrm: 'Last, a note at {{company}}.',
  agentTypingAgain: 'This is already here from an earlier run.',
  agentTypingRecapDocument: 'Paragraph in {{name}}',
  agentTypingRecapChannel: 'Message in #{{channel}}',
  agentTypingRecapMail: 'Reply to {{name}}',
  agentTypingRecapCalendar: 'Event with {{name}}',
  agentTypingRecapCrm: 'Note at {{company}}',
  agentTypingDone: 'That was one pass through Macro, typed key by key.',
  agentChapterSearchTitle: 'Search',
  agentChapterSearchSummary:
    'Search for a document across the whole workspace and open it from the hits.',
  agentSearchSceneSearch: 'Search',
  agentSearchSceneBroad: 'One search for everything',
  agentSearchSceneOpen: 'Open a hit',
  agentSearchIntro:
    'One search covers documents, mail, channels and tasks. I open it from the sidebar.',
  agentSearchIntroTouch:
    'One search covers documents, mail, channels and tasks. I open it from the bar at the bottom.',
  agentSearchType: 'I search for “{{query}}”.',
  agentSearchHits: 'The hits appear while I type, the best one first.',
  agentSearchShortcut:
    'The “/” key opens the search from every view, without reaching for the mouse.',
  agentSearchMarked:
    'The search term is marked in every hit, in titles as well as in the text of mails and documents.',
  agentSearchBroad:
    'A customer’s name works just as well. I search for “{{query}}”.',
  agentSearchBroadHits:
    'The channel, the offer, the mail and the open task appear in one list. Nobody has to remember where something was filed.',
  agentSearchOpen: 'I open the best hit.',
  agentSearchRecap: 'Searched for “{{query}}” and opened the hit',
  agentSearchDone:
    'From the question to the document in a few seconds, without knowing which folder it is in.',
  agentChapterSettingsTitle: 'Settings and language',
  agentChapterSettingsSummary:
    'Open the appearance settings, switch to the dark scheme and back, and see where the language is chosen.',
  agentSettingsSceneOpen: 'Open the settings',
  agentSettingsSceneDark: 'Change the colour scheme',
  agentSettingsSceneRestore: 'Restore the colour scheme',
  agentSettingsSceneLanguage: 'Where the language is chosen',
  agentSettingsIntro:
    'Everyone works differently. The settings let each person adapt the app. I open them.',
  agentSettingsModes:
    'Under “Appearance” you choose between light, dark and the setting of your device.',
  agentSettingsDark: 'I switch the colour scheme, a matter of one click.',
  agentSettingsDarkDone:
    'The whole app follows at once, which is easier on the eyes in the evening.',
  agentSettingsRecapMode: 'Colour scheme: {{mode}}',
  agentSettingsRestore: 'I put the colour scheme back as I found it.',
  agentSettingsRestored: 'Back to where we started.',
  agentSettingsPersonal:
    'The choice applies to you alone; your colleagues keep theirs.',
  agentSettingsLanguageIntro:
    'The language has its own control. I open the demo controls.',
  agentSettingsLanguage:
    'Here you switch between German and English. The page reloads, so I leave it to you or to the request “switch to English”.',
  agentSettingsLanguageWorld:
    'The demo’s content follows the language: documents, mail and tasks are there in both.',
  agentChapterOnboardTitle: 'Onboarding',
  agentChapterOnboardSummary:
    'Where a new colleague’s start begins: the setup card, the invitation and the demo’s own onboarding.',
  agentOnboardSceneSteps: 'The onboarding steps',
  agentOnboardStepsIntro:
    'You are starting as a new colleague. I will walk you through the onboarding, step by step.',
  agentOnboardStepWelcome:
    'First the workspace: it gets an accent colour of its own.',
  agentOnboardStepFeatures:
    'Here a new colleague picks what they want to try first, such as mail, CRM or documents.',
  agentOnboardStepSecurity:
    'What happens with the data: encrypted, audited, never sold.',
  agentOnboardStepEmail:
    'Here the work inbox is connected. The demo connects no real account, so I skip it.',
  agentOnboardStepTools:
    'Then the tools the team already uses, connected in one click.',
  agentOnboardStepTeam:
    'The invitation is waiting: one click and she is in the team.',
  agentOnboardStepPlan:
    'The plan: the demo goes on with Free, without payment details.',
  agentOnboardStepRoutines:
    'Last, routines take over recurring work. Now into the workspace.',
  agentOnboardWalked:
    'Done: the workspace is ready. Home shows what comes next.',
  agentOnboardSceneHome: 'The setup card',
  agentOnboardSceneTeam: 'Invite the team',
  agentOnboardSceneClara: 'The onboarding in the demo',
  agentOnboardIntro:
    'A good start decides how quickly a new colleague becomes productive. It begins on the home page.',
  agentOnboardSetup:
    'As long as the workspace is new, a card suggests the next steps, such as the setup or inviting colleagues.',
  agentOnboardInvite:
    'Colleagues are invited in the settings, under “Invite team”.',
  agentOnboardInviteTouch:
    'Colleagues are invited in the settings, under “Members”.',
  agentOnboardInvited:
    'Whoever is invited receives an e-mail and sets up inbox, tools and team in a few steps.',
  agentOnboardDemo:
    'This demo has its own onboarding as a new colleague. It is in the demo controls.',
  agentOnboardClara:
    'Here you start it again from the beginning. I do not start it myself, so you stay in this session.',
  agentOnboardChecklist:
    'On the first day a checklist in Drive lists what comes next, so nothing depends on someone remembering it.',
  agentOnboardDone: 'That is where the start of a new colleague begins.',
  agentCommandOpenDocument: 'Open a document',
  agentExampleOpenDocument: 'Open the document Price list 2027',
  agentParamDocument: 'which document',
  agentReplyOpenDocument: 'I open the document “{{document}}”.',
  agentSayOpenDocument: 'This is “{{document}}”.',
  agentCommandMoveDeal: 'Move a deal',
  agentExampleMoveDeal: 'Move the deal Donautal to Negotiation',
  agentParamDealCompany: 'which customer',
  agentParamDealStage: 'which stage',
  agentReplyMoveDeal: 'I move the deal of {{company}} to “{{stage}}”.',
  agentReplyMoveDealNext: 'I move the deal of {{company}} one stage on.',
  agentSayMoveDeal: 'Done: the deal of {{company}} is now in “{{stage}}”.',
  agentCommandSearch: 'Search',
  agentExampleSearch: 'Search for price list',
  agentParamSearch: 'what to search for',
  agentReplySearch: 'I search for “{{text}}”.',
  agentSaySearch: 'These are the hits for “{{text}}”.',
  agentCommandSwitchTheme: 'Switch the colour scheme',
  agentExampleSwitchTheme: 'Switch to dark mode',
  agentParamTheme: 'which colour scheme',
  agentReplySwitchTheme: 'I switch to the colour scheme “{{theme}}”.',
  agentSaySwitchTheme: 'Done: the colour scheme is now “{{theme}}”.',
  agentReplyTour: 'I start the tour.',
  agentReplyIncomplete:
    'For “{{command}}” I still need to know {{missing}}. For example:',
  agentReplyUnknown:
    'I did not understand that yet. This is what I can do, for example:',

  // Live agent effects (src/demo/agent/fx): the verb beside the spotlight,
  // the recap chip, the chapter cards and the summary.
  agentFxVerbPoint: 'Shows',
  agentFxVerbClick: 'Clicks',
  agentFxVerbTap: 'Taps',
  agentFxVerbOpen: 'Opens',
  agentFxVerbType: 'Types',
  agentFxVerbWrite: 'Writes',
  agentFxVerbDrag: 'Drags',
  agentFxGain: '+{{count}}',
  agentFxRecapLabel: 'What just happened?',
  agentFxCardChapterOf: 'Chapter {{index}} of {{count}}',
  agentFxCardYouWillSee: 'What you are about to see',
  agentFxCardDuration: {
    one: 'About {{count}} minute',
    other: 'About {{count}} minutes',
  },
  agentFxCardDurationShort: 'Less than a minute',
  agentFxOutroDone: 'Chapter complete',
  agentFxOutroNext: 'Next: {{chapter}}',
  agentFxSummaryTitle: 'Done. This is what you just saw',
  agentFxSummarySteps: { one: '{{count}} step', other: '{{count}} steps' },
  agentFxSummaryClicks: { one: '{{count}} click', other: '{{count}} clicks' },
  agentFxSummarySeconds: {
    one: '{{count}} second',
    other: '{{count}} seconds',
  },
  // Callouts beside the element the live agent acts on: what and why.
  agentCalloutTaskTitle: 'Name the task so everyone knows what to do',
  agentCalloutTaskDue: 'Set a due date so nothing slips',
  agentCalloutTaskCreate: 'Select Create to add this task',
  agentCalloutDocsClick: 'Click into the document to add a line',
  agentCalloutDocsWrite: 'Write the idea straight into the document',
  agentCalloutDocsComment: 'Send the comment so the team sees it',
  agentCalloutMailWrite: 'Answer right in the thread',
  agentCalloutMailSend: 'Send the reply to the customer',
  agentCalloutCalendarTitle: 'Give the meeting a clear title',
  agentCalloutCalendarGuest: 'Invite the customer as a guest',
  agentCalloutCalendarCreate: 'Save the event to the calendar',
  agentCalloutChannelsWrite: 'Answer the question in the channel',
  agentCalloutChannelsThread: 'Reply in the thread to keep the channel tidy',
  agentCalloutCrmStage: 'Move the deal to its next stage',
  agentCalloutCrmNote: 'Note it on the customer so the team knows',
  agentCalloutSearchQuery: 'Search mail, files and chats at once',
  agentCalloutSearchOpen: 'Open the best hit',
  agentCalloutAiAsk: 'Ask the AI about this document',
  agentCalloutAiSend: 'Send the question to the AI',
  agentCalloutShareOpen: 'Share the document with the team',
  agentCalloutShareSend: 'Share it in the channel',
  agentCalloutTailorCopy: 'Copy the link to share this demo',
  agentBrandRecapSwitched: 'Brand switched · {{name}}',
  agentBrandRecapContrast: 'Contrast checked',
  agentBrandRecapRestored: 'Brand restored · {{name}}',

  // Live agent, group "plattform": chapters agenten, routinen,
  // benachrichtigungen, team-und-freigaben, demo-welt and their commands.
  agentChapterAgentsTitle: 'Agents',
  agentChapterAgentsSummary:
    'The sales assistant: a session with its tool steps, and a new request answered from your own data.',
  agentAgentsSceneOpen: 'Open Agents',
  agentAgentsSceneSession: 'The sales assistant’s session',
  agentAgentsSceneAsk: 'A new request',
  agentAgentsIntro:
    'Agents are AI colleagues with a job of their own. Your sales team has an assistant that knows the pipeline and the offers.',
  agentAgentsList:
    'Every conversation is on the left, including the ones routines held overnight.',
  agentAgentsSession:
    'Here the sales assistant evaluated the December pipeline, with figures from your CRM instead of a gut feeling.',
  agentAgentsTools:
    'Every step stays traceable: this is what the agent searched before it answered.',
  agentAgentsAsk:
    'Now a new request: I ask it to prepare me for the call with {{customer}}.',
  agentAgentsSend: 'Sent. The answer arrives as it is written.',
  agentAgentsRecap: 'Request answered · {{customer}} · with sources',
  agentAgentsDone:
    'Status, value, contact and next step in seconds, with the sources to check. That is a call preparation nobody has to compile by hand.',

  agentChapterScreenTitle: 'An agent with its own computer',
  agentChapterScreenSummary:
    'Hire an agent teammate with a computer at a fixed monthly price, watch its screen live, take over, type, and hand back with a note.',
  agentScreenSceneHire: 'Hire an agent',
  agentScreenSceneWatch: 'Watch its screen',
  agentScreenSceneTakeOver: 'Take over',
  agentScreenSceneHandBack: 'Hand back with a note',
  agentScreenIntro:
    'An agent teammate is a member of your team with its own computer. It works in any web app, just like a colleague would.',
  agentScreenPrice:
    'The price shows before anything is bought: the computer is billed monthly with your team plan.',
  agentScreenHired:
    '{{name}} is on the team and greets you in a direct message, with a link to its screen.',
  agentScreenHiredBefore:
    '{{name}} was hired in an earlier run: here is the conversation with it.',
  agentScreenWatch:
    'This is {{name}}’s desktop, live: it is entering an order in the supplier portal.',
  agentScreenTakeOver:
    'You’re driving now: {{name}} pauses while your mouse and keyboard reach its computer.',
  agentScreenTyped:
    'What you type lands on the agent’s desktop. It keeps your input when it carries on.',
  agentScreenHandBack:
    'Handed back: {{name}} carries on from where you left off.',
  agentScreenReply: '{{name}} confirms in the DM, with your note.',
  agentScreenRecap:
    'Agent hired · {{name}} · screen watched, taken over, handed back',

  agentChapterRoutinesTitle: 'Routines',
  agentChapterRoutinesSummary:
    'A weekly routine from a template, run once, with the run in its history.',
  agentRoutinesSceneOpen: 'Open Routines',
  agentRoutinesSceneCreate: 'Create a weekly routine',
  agentRoutinesSceneRun: 'Run it and see the run',
  agentRoutinesSceneList: 'Back in the list',
  agentRoutinesIntro:
    'Routines are agents that work by themselves: on a schedule, or when something happens in your workspace.',
  agentRoutinesList:
    'These already run for Alpenblick: the inbox summary every morning, the sales report every Monday.',
  agentRoutinesTemplates:
    'A new routine starts from a description or from a template. I take the weekly sales report.',
  agentRoutinesCreate:
    'It runs every Monday at 8. I give it a name of its own and create it.',
  agentRoutinesRecapCreated: 'Routine created · {{name}} · Mondays at 8',
  agentRoutinesRun: 'Nobody has to wait until Monday: I run it once right now.',
  agentRoutinesRuns:
    'Every run is in the history, with its result. That is how you see what ran while you were in a meeting.',
  agentRoutinesRecapRun: 'Routine run once · result in the history',
  agentRoutinesDone:
    'The new routine is in the list, switched on. From now on the report writes itself.',

  agentChapterNotifyTitle: 'Notifications',
  agentChapterNotifySummary:
    'The inbox for everything that concerns you: read one, mark it as done, and mute a channel.',
  agentNotifySceneOpen: 'Open the inbox',
  agentNotifySceneRead: 'Read a notification',
  agentNotifySceneDone: 'Mark as done',
  agentNotifySceneMute: 'Mute a channel',
  agentNotifyIntro:
    'Mentions, replies, email, tasks: everything that concerns you arrives in one inbox instead of five.',
  agentNotifyList:
    'The newest is on top. A dot marks what you have not seen yet.',
  agentNotifyRead:
    'A click opens it beside the list. You answer right there and stay in the inbox.',
  agentNotifyDone:
    'What is dealt with leaves the list: I mark the top one as done.',
  agentNotifyRecapDone: 'Notification marked as done',
  agentNotifyCleared:
    'Gone, with Undo in case it was the wrong one. An empty inbox means nothing is waiting for you.',
  agentNotifyMute:
    'Not every channel needs your attention. I mute #{{channel}}.',
  agentNotifyRecapMuted: '#{{channel}} muted',
  agentNotifyMuted:
    'The channel stays readable, it just no longer interrupts. Mentions of you still get through.',

  agentChapterTeamTitle: 'Team and sharing',
  agentChapterTeamSummary:
    'Who is on the team and in which role, and a document shared with the sales channel.',
  agentTeamSceneMembers: 'The team’s members',
  agentTeamSceneRoles: 'Roles',
  agentTeamSceneShare: 'Share a document',
  agentTeamIntro:
    'Who may see and change what is decided in one place: the team settings.',
  agentTeamMembers:
    'Every member with role and plan. Below are the invitations still open, such as the one for the new colleague.',
  agentTeamRoles:
    'Members work, admins also manage the team. {{name}}’s role changes with one click; I leave it as it is.',
  agentTeamShareIntro:
    'Sharing works per document. The Donautal offer should reach the whole sales team.',
  agentTeamShareRecipient:
    'People, the team or a channel can receive it. I choose #{{channel}}.',
  agentTeamShareSend:
    'Everyone in the channel gets access, and the channel gets a message with the link.',
  agentTeamRecapShared: 'Document shared · #{{channel}}',
  agentTeamDone:
    'Shared. No attachment went around, and there is one version everybody works on.',

  agentChapterWorldTitle: 'Change the demo world',
  agentChapterWorldSummary:
    'The demo controls: the world in another language, the onboarding as a new colleague, and the reset.',
  agentWorldSceneControls: 'The demo controls',
  agentWorldSceneOnboarding: 'Start the onboarding',
  agentWorldSceneReset: 'Reset the demo',
  agentWorldIntro:
    'This workspace is a demo world you can change freely. Its controls are always here.',
  agentWorldLanguage:
    'Each language has a world of its own: the German one with German data, the English one with English data.',
  agentWorldOnboarding:
    'This starts the real onboarding as Clara, a new colleague on her first day. One click, and you see what new hires see.',
  agentWorldReset:
    'Everything you and I changed stays in this browser. The reset brings back the original world.',
  agentWorldConfirm:
    'The demo asks before it deletes anything. I cancel: your changes stay.',
  agentWorldDone:
    'When you want a fresh start, confirm here. The demo reloads with the original data.',

  agentChapterTailorTitle: 'Tailor the demo',
  agentChapterTailorSummary:
    'What a presenter can set: the brand, what the demo shows, and one link that opens it all for the next visitor.',
  agentTailorSceneBrand: 'Pick the brand',
  agentTailorSceneParts: 'Choose what shows',
  agentTailorSceneLink: 'One link for everything',
  agentTailorIntro:
    'You can set this demo up for whoever watches next. Everything for it is in the demo controls.',
  agentTailorBrand:
    'First the brand: Original Macro, or a kit from the Branding Studio. The whole app takes its colours, fonts and logo.',
  agentTailorPreset:
    'A preset decides what the demo shows: everything, sales, communication, or a minimal app.',
  agentTailorParts:
    'Below it every part switches on its own: email, calendar, CRM, connectors, tutorials. Your own selection can be saved as a preset.',
  agentTailorLinkStart:
    'And this is the link for the next visitor. Here you choose how they arrive: onboarding, signed in or signed out.',
  agentTailorLinkBrand:
    'The brand, the language and the page you are on go along with a switch each.',
  agentTailorLinkAgent:
    'Pick a chapter here, and I show it to them by myself as soon as the demo is ready.',
  agentTailorDone:
    'Copy the link, send it, done. Whoever opens it lands exactly in this demo.',

  agentCommandAgentRequest: 'Start an agent request',
  agentExampleAgentRequest:
    'Start an agent request: What does our pipeline look like?',
  agentParamAgentRequest: 'the request after a colon',
  agentReplyAgentRequest: 'I ask the agent: “{{text}}”.',
  agentSayAgentRequest:
    'That is the answer, with the steps the agent took to get there.',
  agentCommandCreateRoutine: 'Create a routine',
  agentExampleCreateRoutine: 'Create a routine: Monthly KPIs',
  agentParamRoutineTemplate: 'which template',
  agentReplyCreateRoutine:
    'I create the routine “{{template}}” from its template.',
  agentSayRoutineCreated:
    '“{{template}}” is created and switched on. This is when it runs.',
  agentCommandShareDocument: 'Share a document',
  agentExampleShareDocument:
    'Share the document Q1 2027 OKRs with the channel sales',
  agentParamShareDocument: 'which document',
  agentParamShareChannel: 'which channel',
  agentReplyShareDocument: 'I share “{{document}}” with #{{channel}}.',
  agentSayShared:
    'Shared with #{{channel}}. The channel got a message with the link.',
  agentCommandShowNotifications: 'Show what is new',
  agentExampleShowNotifications: 'Show my notifications',
  agentReplyShowNotifications:
    'I open your notifications and show what is unread.',
  agentSayNotifications: 'This is what you have not seen yet, newest first.',

  agentChapterDatabasesTitle: 'Databases',
  agentChapterDatabasesSummary:
    'The applications database: found in Drive, a new applicant, one cell changed and the same rows as a board.',
  agentDatabasesSceneOpen: 'Find the database',
  agentDatabasesSceneAdd: 'Add a record',
  agentDatabasesSceneEdit: 'Change a cell',
  agentDatabasesSceneView: 'Another view',
  agentDatabasesIntro:
    'A database holds records with typed fields, like a table that knows what a date or a rating is. The applications are kept in one.',
  agentDatabasesListed:
    'Databases are found in Drive, here under Shared with me. This is the one with the applications.',
  agentDatabasesGrid:
    'One row per applicant, one column per field. The columns are typed: a stage is chosen from a list, a rating is a number.',
  agentDatabasesAdd:
    'A new applicant has come in: {{name}}. A new record starts with the name.',
  agentDatabasesFields:
    'The other fields are picked from their lists, so nobody types a stage in three spellings.',
  agentDatabasesRecapAdded: '{{name}} · {{position}} · {{phase}}',
  agentDatabasesEdit:
    'The first call went well. {{name}} moves on to Screening, and the interview gets a rating.',
  agentDatabasesRecapEdited: '{{name}} · Screening · rating 4',
  agentDatabasesSaved:
    'Every cell saves as soon as it is left. There is no Save button, and a colleague sees the change at once.',
  agentDatabasesView:
    'The same records can be seen another way. The Pipeline view groups them by stage.',
  agentDatabasesBoard:
    'Here is {{name}}, in the column of the stage. Moving a card changes the stage in the table too.',
  agentDatabasesDone:
    'Back to the table. One source of truth, shown as a table, as a board or as a timeline.',
  agentCommandAddDatabaseRow: 'Add a row to a database',
  agentExampleAddDatabaseRow:
    'Add a row to the database Applications: Anna Berger',
  agentParamDatabase: 'which database',
  agentParamDatabaseRow: 'the name of the row after a colon',
  agentReplyAddDatabaseRow: 'I add “{{name}}” to the database {{database}}.',
  agentSayAddDatabaseRow:
    '“{{name}}” is a new row in {{database}}. It is saved already.',

  // Live events (src/demo/ui/live-events.ts).
  liveEventsDescription:
    'What happens while you present: a colleague writes, an email arrives, a task is assigned.',
  liveMessage: 'Sophie writes in #vertrieb',
  liveEmail: 'Donautal Logistik replies by email',
  liveTask: 'Max assigns you a task',
  liveAll: 'All three, one after another',
  liveUnavailable: 'Not available in this demo yet',
  liveRunning: 'Playing…',
  livePlayed: 'Live event played',
  liveFailed: 'The live event could not be played',
  liveView: 'View',

  // About this demo.
  aboutTitle: 'About this demo',
  aboutIntro:
    'This demo shows Macro as the workspace of Alpenblick Software GmbH, a fictional company from Vienna. It runs entirely in this browser: a built-in demo backend answers every request with invented data, and nothing leaves the page.',
  aboutTabOverview: 'Overview',
  aboutTabPullRequests: 'Pull requests',
  aboutTabFlags: 'Feature flags',
  aboutVersion: 'App version',
  aboutUpstream: 'Upstream',
  aboutUpstreamValue: '{{repo}} main at {{commit}}, {{date}}',
  aboutPullRequests: 'Integrated pull requests',
  aboutPullRequestsValue: {
    one: '{{count}} of {{total}} open upstream pull request',
    other: '{{count}} of {{total}} open upstream pull requests',
  },
  aboutPullRequestsBreakdown:
    '{{scripted}} applied as they are, {{resolved}} with resolved conflicts, {{skipped}} skipped',
  aboutPending: 'Pending',
  aboutPullRequestsPending:
    'The pull request inventory was not available when this version was built.',
  aboutFlags: 'Feature flags',
  aboutFlagsValue: { other: '{{on}} of {{count}} on' },
  aboutStorage: 'Saved in',
  aboutStorageIndexedDb: 'IndexedDB in this browser',
  aboutStorageLocal: 'Local storage in this browser',
  aboutStorageMemory: 'Memory only, lost on reload',
  aboutBackend: 'Demo backend',
  aboutBackendValue: {
    one: '{{count}} route, {{gaps}} open gaps',
    other: '{{count}} routes, {{gaps}} open gaps',
  },
  aboutContent: 'Content',
  aboutContentGerman: 'German',
  aboutContentEnglish: 'English',
  aboutFiction:
    'All companies, people and figures are invented. Notes on the GDPR and other law are demo texts, not legal advice.',
  aboutIntegrated: 'Integrated',
  aboutSkipped: 'Skipped',
  aboutStatusScripted: 'Applied',
  aboutStatusResolved: 'Conflicts resolved',
  aboutStatusSkipped: 'Skipped',
  aboutFlagsFilter: 'Filter flags',
  aboutFlagsNote:
    'Demo builds decide every flag without PostHog: names starting with enable are on, names starting with disable are off, with a few documented exceptions.',
  aboutFlagOn: 'On',
  aboutFlagOff: 'Off',
  aboutNoFlags: 'No flag matches',

  // Local speech input (src/demo/voice): the microphone button.
  voiceStart: 'Start voice input',
  voiceStop: 'Stop voice input',
  voiceLoadingLabel: 'Loading the speech model',
  voiceLoading: 'Loading the speech model… {{percent}} %',
  voiceListening: 'Listening…',
  voiceHearing: 'Hearing you…',
  voiceLocalNote:
    'Speech is recognised in this browser. No audio leaves the page.',
  voiceTranscript: 'Transcript',
  voiceChooseFolder: 'Choose models folder…',
  voiceUnsupported: 'This browser cannot record and recognise speech locally.',
  voiceNoModel:
    'The speech model is not on this device yet. Choose the models folder.',
  voiceIncompleteModel:
    'The models folder is missing files of the speech model. Choose a complete folder.',
  voiceMicrophoneDenied:
    'The microphone was not allowed. Allow it in the browser and try again.',
  voiceNoMicrophone: 'No microphone was found.',
  voiceLoadFailed: 'The speech model could not be started.',
  voiceEngineFailed: 'Voice input stopped because of an error.',
  voiceLanguage: 'Language',
  voiceLanguageAuto: 'German or English',
  voiceLanguageGerman: 'German',
  voiceLanguageEnglish: 'English',
  voiceModel: 'Model',
  voiceModelFast: 'Fast',
  voiceModelAccurate: 'Accurate',
  voiceNarration: 'Read answers aloud',
  voiceNarrationUnavailable: 'No voice is installed on this device.',

  // WebMCP (src/demo/webmcp): the demo controls' section, the tool
  // inspector and the question before a sending tool runs.
  webmcpTitle: 'WebMCP',
  webmcpAvailable: {
    one: 'This browser offers WebMCP. {{count}} tool is registered for AI agents.',
    other:
      'This browser offers WebMCP. {{count}} tools are registered for AI agents.',
  },
  agentChapterMailTitle: 'Email',
  agentChapterMailSummary:
    'The inbox sorted by importance, a customer thread, a short reply written and sent, and the thread under Sent.',
  agentMailSceneInbox: 'The inbox',
  agentMailSceneRead: 'Read the customer thread',
  agentMailSceneReply: 'Write and send a reply',
  agentMailSceneSent: 'The reply under Sent',
  agentMailIntro:
    'Email lives in the same workspace as everything else, so a customer’s request never has to be copied anywhere.',
  agentMailInbox:
    'The inbox is sorted by importance: customer requests that need an answer come first, newsletters and notifications wait below.',
  agentMailOpen:
    'The proposal for {{company}} has a new message. I open the thread.',
  agentMailThread:
    'The whole conversation in one place: our proposal, the questions and the latest request from procurement.',
  agentMailReply: 'I answer {{name}} with a short reply.',
  agentMailSend: 'Read through once, and it goes out. I send the reply.',
  agentMailSent: 'Sent. The thread is done and has left the inbox.',
  agentMailDone:
    'Under Sent, the thread is complete with the reply. Nothing was copied and no attachment went around.',
  agentMailRecapSent: 'Reply sent to {{name}} · {{subject}}',

  agentChapterChannelsTitle: 'Channels',
  agentChapterChannelsSummary:
    'The sales channel: read an open question, answer it, react with a thumbs-up and reply in a thread.',
  agentChannelsSceneOpen: 'Find the sales channel',
  agentChannelsSceneRead: 'Read the open question',
  agentChannelsScenePost: 'Post a message',
  agentChannelsSceneReact: 'React to a message',
  agentChannelsSceneThread: 'Answer in a thread',
  agentChannelsIntro:
    'Channels replace the internal e-mail ping-pong. Everything about a topic is in one place that the whole team can read.',
  agentChannelsList:
    'The channel "{{channel}}" is where sales and customer success coordinate. I open it.',
  agentChannelsQuestion:
    'A colleague is waiting for a decision here. Because it is written in the channel, nobody has to ask twice.',
  agentChannelsPost:
    'I give the decision in two sentences, in the same channel.',
  agentChannelsSend: 'Enter sends the message, just like in any chat.',
  agentChannelsPosted:
    'The answer is visible to everyone who is part of the channel, now and later.',
  agentChannelsRecapPosted: 'Message posted in #{{channel}}',
  agentChannelsReact:
    'For a short confirmation, a reaction is enough. I point at the question.',
  agentChannelsReacted:
    'One click instead of a message of its own keeps the channel quiet.',
  agentChannelsRecapReacted: 'Reacted with a thumbs-up',
  agentChannelsThread:
    'Details that only concern a few people belong in a thread. I open the one on the demo appointment.',
  agentChannelsThreadReply:
    'My answer goes into the thread, not into the main channel.',
  agentChannelsThreadDone:
    'The thread keeps the appointment discussion together, and the channel stays tidy.',
  agentChannelsRecapThread: 'Replied in the thread',

  agentChapterCalendarTitle: 'Calendar',
  agentChapterCalendarSummary:
    'A meeting with a customer contact next week: create the event with a guest and find it in the week.',
  agentCalendarSceneOpen: 'The week at a glance',
  agentCalendarSceneCreate: 'Create the event',
  agentCalendarSceneShow: 'Find it in the week',
  agentCalendarIntro:
    'The calendar sits next to mail and tasks. A customer meeting is created in the same place where the offer lives.',
  agentCalendarWeek:
    'This is the current week. What is missing for next week is the meeting about the offer.',
  agentCalendarNew: 'I create a new event.',
  agentCalendarTitle:
    'The title names the customer and the occasion, so everyone on the team can place it at a glance.',
  agentCalendarWhen:
    '{{day}}, from {{time}}: I choose the day and the times the way you would in the event form.',
  agentCalendarGuest:
    '{{name}} is invited by e-mail and sees the appointment in their own calendar. The address comes from the customer’s last e-mail.',
  agentCalendarCreate: 'One click on Create event sends the invitation.',
  agentCalendarCreated: 'The event is saved and the invitation is on its way.',
  agentCalendarShow:
    'To check it, I move on to next week. The event is in the grid.',
  agentCalendarDone:
    'Nothing had to be copied into a second tool: the appointment, the guest and the customer thread stay together.',
  agentCalendarRecap: 'Event created · {{title}} · {{day}}',

  agentReplayRecap: 'From an earlier run, not created twice · {{item}}',
  agentCalendarAgain:
    'This meeting is already in the calendar for {{day}}, from an earlier run. I do not create it twice.',
  agentChannelsPostAgain:
    'My answer is already in the channel from an earlier run. I do not post it twice.',
  agentChannelsReactAgain:
    'My thumbs-up is already on the message from an earlier run. The same button would take it back, so I leave it.',
  agentChannelsThreadAgain:
    'This thread already has my reply from an earlier run. I leave it at that.',
  agentRoutinesAgain:
    '“{{name}}” already exists from an earlier run. I do not create a second one: I open it and run it again.',
  agentTeamShareAgain:
    '#{{channel}} already got this document in an earlier run: here is the message with the link. I share nothing twice.',
  agentDocsWriteAgain:
    'This line is already in the document from an earlier run. I do not write it twice.',
  agentDocsCommentAgain:
    'My comment is already in the discussion from an earlier run. I do not send it twice.',
  agentMailReplyAgain:
    '{{name}} already has my reply from an earlier run. I do not send it twice.',
  agentHomeCreateAgain:
    'This task is already in the list from an earlier run. I do not create it twice.',
  agentCrmNoteAgain:
    'My note is already at the customer from an earlier run. I do not write it twice.',
  agentAgentsAskAgain:
    'The assistant already answered this request about {{customer}} in an earlier run. I do not ask twice: here is the answer.',
  fintaroBookAgain:
    '“{{title}}” is already in the calendar from an earlier run. I do not book it twice.',
  fintaroOfferAgain:
    '{{company}} already has my offer from an earlier run. I do not send it twice.',

  agentChapterAiTitle: 'AI assistant',
  agentChapterAiSummary:
    'Ask the assistant about the Jour-fixe minutes and watch the summary stream in.',
  agentAiSceneOpen: 'Open the minutes',
  agentAiSceneAsk: 'Ask the assistant',
  agentAiSceneAnswer: 'The streamed answer',
  agentAiIntro:
    'The assistant knows your documents, mail and appointments. Instead of reading the minutes myself, I let it name the key points.',
  agentAiOpen: 'I open "{{name}}".',
  agentAiAsk:
    'The Ask button in the document header starts a conversation. The document is attached as the source right away.',
  agentAiPrompt: 'My question: a summary in three sentences.',
  agentAiSend: 'I send the question.',
  agentAiStreaming:
    'The answer arrives word by word. The assistant reads the document, shows what it read and names its source at the end.',
  agentAiDone:
    'Open items and owners are listed right below, so following up on the meeting takes hardly any time.',
  agentAiRecap: 'Summary created · {{name}}',

  agentCommandReplyMail: 'Reply to a customer mail',
  agentExampleReplyMail: 'Reply to the mail from Donautal',
  agentParamReplyCompany: 'Which customer wrote?',
  agentParamReplyText: 'What should the reply say?',
  agentReplyReplyMail:
    'I open the mail from {{company}}, write a short reply and send it.',
  agentSayReplyMailRead:
    'This is the latest thread from {{company}}. I answer it right here.',
  agentSayReplyMailDone:
    'The reply to {{name}} is sent and the thread is under Sent.',
  agentCommandPostChannel: 'Post in a channel',
  agentExamplePostChannel: 'Post in the sales channel: offer is out',
  agentParamPostChannel: 'Which channel?',
  agentParamPostText: 'What should the message say?',
  agentReplyPostChannel: 'I post "{{text}}" in #{{channel}}.',
  agentSayPostChannel:
    'The message is in #{{channel}}, visible to everyone in the channel.',
  agentCommandCreateEvent: 'Create an event',
  agentExampleCreateEvent: 'Create an event with Donautal next week',
  agentParamEventGuest: 'Which customer should be invited?',
  agentParamEventDate: 'On which day?',
  agentParamEventTitle: 'What is the event called?',
  agentReplyCreateEvent:
    'I create the event for {{day}} at 10:00 and show it in the calendar.',
  agentSayCreateEvent:
    'The event for {{day}} is created and the invitation is sent.',
  agentCommandAskAi: 'Ask the AI assistant',
  agentExampleAskAi: 'Ask the AI to summarise the Jour fixe minutes',
  agentParamAiDocument: 'About which document?',
  agentParamAiQuestion: 'What should the assistant answer?',
  agentReplyAskAi: 'I open "{{name}}" and ask the assistant about it.',
  agentSayAskAi:
    'That is the assistant’s answer, with its source named at the end.',

  webmcpUnavailable: {
    one: 'This browser has no WebMCP yet. {{count}} tool still runs in the tool inspector.',
    other:
      'This browser has no WebMCP yet. {{count}} tools still run in the tool inspector.',
  },
  webmcpSomeRefused: {
    one: 'The browser refused {{count}} tool.',
    other: 'The browser refused {{count}} tools.',
  },
  webmcpOpenInspector: 'Tool inspector',
  webmcpOpenInspectorDescription:
    'See what AI agents can do here, and run a tool yourself',
  simTitle: 'Simulation',
  simStatusNext: 'Step {{step}} of {{total}} · Next: {{next}}',
  simStatusPlaying: 'Step {{step}} of {{total}} · {{next}} …',
  simStatusPaused: 'Paused before step {{step}} of {{total}}: {{next}}',
  simStatusDone: {
    one: 'The step has played. Start over to see it again.',
    other: 'All {{count}} steps have played. Start over to see them again.',
  },
  simPause: 'Pause',
  simPauseDescription: 'Nova and the agents stop where they are',
  simResume: 'Resume',
  simNextStep: 'Play the next step now',
  simSpeed: 'Speed',
  simSpeedValue: '{{speed}}×',
  simReset: 'Start over',
  simResetDescription:
    'Takes back what the simulation changed, then plays it again',
  simStepMessage: 'Nova writes to you',
  simStepTaskStart: 'Nova starts a task',
  simStepSession: 'An agent works on a request from Nova',
  simStepDocument: 'Nova edits a document',
  simStepTaskDone: 'Nova completes the task',
  webmcpInspectorTitle: 'WebMCP tools',
  webmcpInspectorDescription:
    'What this page offers to AI agents in the browser: tools that read the workspace and tools the live agent carries out on screen. Run one to see what an agent gets back.',
  webmcpTabTools: 'Tools',
  webmcpTabCalls: 'Calls',
  webmcpTabHowTo: 'Turn on in Chrome',
  webmcpKindRead: 'Reads',
  webmcpKindAction: 'Acts',
  webmcpConfirms: 'Asks first',
  webmcpSchema: 'Input schema',
  webmcpArguments: 'Arguments (JSON)',
  webmcpInvalidJson:
    'The arguments must be a JSON object, e.g. {"query": "Donautal"}.',
  webmcpRun: 'Run tool',
  webmcpRunning: 'Running…',
  webmcpResult: 'Result',
  webmcpResultFailed: 'Result (not done)',
  webmcpNoCalls: 'No tool has been called yet.',
  webmcpCallFromAgent: 'Browser agent',
  webmcpCallFromInspector: 'Inspector',
  webmcpStatusRunning: 'Running',
  webmcpStatusDone: 'Done',
  webmcpStatusFailed: 'Not done',
  webmcpHowToIntro:
    'WebMCP is a proposed web standard: a page offers tools, and an AI agent in the browser calls them instead of guessing its way through the screen. Chrome has it from version 149 and Edge from version 150, in an origin trial and behind a flag. Firefox and Safari do not have it yet.',
  webmcpHowToStep1: 'In Chrome, open chrome://flags/#enable-webmcp-testing.',
  webmcpHowToStep2: 'Set the flag to Enabled and relaunch Chrome.',
  webmcpHowToStep3:
    'Reload this page. The demo controls then show how many tools are registered.',
  webmcpHowToStep4:
    'Open DevTools, then Application, then WebMCP to see the tools and run one, or let an agent in the browser use them.',
  webmcpHowToNote:
    'The tools read and change only the demo data in this browser. Nothing leaves the page.',
  webmcpConfirmTitle: 'Allow the AI agent to do this?',
  webmcpConfirmBody: 'An AI agent asked this page to: {{action}}',
  webmcpConfirmDemoNote: 'Demo data only: nothing is really sent.',
  webmcpConfirmAllow: 'Allow',
  webmcpConfirmDecline: 'Decline',
  // The live agent's persona (Fintaro, Kira under the Kira kits): an openly
  // declared AI intern that the visitor trains (src/demo/agent/persona,
  // lessons and the fintaro chapters). `{{name}}` is the persona's name.
  fintaroRole: 'AI intern',
  fintaroAiLabel: 'AI',
  fintaroPanelDescription:
    '{{name}} is an AI intern in training. Tell it what to show or do, or show it a task once below and it repeats it with its own cursor. Everything runs offline in this browser.',
  fintaroCursorTag: '{{name}} · AI',
  agentViewersPart: '{{name}} shows: you do this',
  fintaroPhraseGreeting:
    'Hello, I am {{name}}, an AI intern. Show me a task once and I will repeat it. I only work with the demo data in this browser.',
  fintaroPhraseLearning: 'I am watching. Show me the task once, step by step.',
  fintaroPhraseMyTurn: 'Now it is my turn: I repeat what I learned.',
  fintaroPhraseLearned: 'Learned. {{name}} can repeat this task now.',
  fintaroPhraseDone:
    'Done. Please check my work: I am an AI and still learning.',
  fintaroPhraseStuck:
    'I am stuck at this step. Please show it to me once more.',
  // Calling the agent from its conversation (src/demo/agent/call): spoken
  // aloud and written into the call's transcript.
  agentCallGreeting:
    'Hello, I am {{name}}, an AI. While we talk, I will show you around {{app}}.',
  agentCallGoodbye:
    'That was the short tour. You can hang up whenever you like.',
  houseAiCallGreeting:
    'Hello, I am {{name}}, an AI. Ask me in this call’s chat or in our chat.',
  // Calling a call agent from the user card and Cmd+K (src/demo/agent/call).
  callPersonCommand: 'Call {{name}}',
  callPersonAction: 'Call',
  callPersonDescription: 'Starts a call in the direct message',
  // A phone call's own page in the Kira world (src/demo/seed/kira-day).
  callSourcePhone: 'Phone',
  callRecordAgreed: 'Written record: everyone agreed',
  callCopyTranscript: 'Copy transcript',
  callTranscriptCopied: 'Transcript copied',
  callTranscriptCopyFailed: 'Could not copy the transcript',
  // The bar under a draft the house AI wrote.
  draftedByName: 'Drafted by {{name}}',
  rewriteDraftWithName: 'Ask {{name}} to rewrite this draft',
  fintaroTrainTitle: 'Train {{name}}',
  fintaroTrainDescription:
    'Show a task once in the app. {{name}} watches your clicks and typing, then repeats it with its own cursor. The lesson stays in this browser.',
  fintaroTrainNameLabel: 'What are you teaching?',
  fintaroTrainNamePlaceholder: 'For example: write an offer',
  fintaroTrainStart: 'Start showing',
  fintaroTrainDefaultName: 'Task {{number}}',
  fintaroTrainLessons: 'What {{name}} has learned',
  fintaroTrainNone:
    'Nothing yet. Start with a short task of three to six steps.',
  fintaroTrainSteps: { one: '{{count}} step', other: '{{count}} steps' },
  fintaroTrainReplay: 'Repeat',
  fintaroTrainReplayLabel: 'Let {{name}} repeat “{{lesson}}”',
  fintaroTrainForget: 'Forget',
  fintaroTrainForgetLabel: 'Make {{name}} forget “{{lesson}}”',
  fintaroTrainSkipped: {
    one: '{{count}} action could not be learned and was left out.',
    other: '{{count}} actions could not be learned and were left out.',
  },
  fintaroRecorderLabel: '{{name}} is watching',
  fintaroRecorderSteps: {
    one: '{{count}} step seen',
    other: '{{count}} steps seen',
  },
  fintaroRecorderDone: 'Done',
  fintaroRecorderCancel: 'Cancel',
  fintaroReplayTitle: 'Repeating: {{lesson}}',
  fintaroReplayIntro: 'I repeat “{{lesson}}” as you showed me.',
  fintaroReplayClick: 'I click “{{name}}”.',
  fintaroReplayType: 'I type: {{text}}',
  fintaroReplayPress: 'I press {{key}}.',
  fintaroReplayGo: 'I go back to where we started.',
  fintaroReplayDone: {
    one: '{{count}} step repeated.',
    other: '{{count}} steps repeated.',
  },
  wholeFlowChapterTitle: 'The whole process with {{name}}',
  wholeFlowChapterSummary:
    'One customer from start to finish: a booked intro call, a mail, an offer from the template, the contract for signature and the won deal.',
  wholeFlowSceneBook: 'A call is booked',
  wholeFlowSceneWrite: 'Write to the customer',
  wholeFlowSceneOffer: 'Create and share the offer',
  wholeFlowSceneContract: 'Contract for signature',
  wholeFlowScenePipeline: 'Close the deal',
  wholeFlowSceneRecap: 'Recap',
  wholeFlowIntro:
    'I’m {{name}}, the AI on your team. Let’s play through one customer’s whole process, from the booking to the won deal.',
  wholeFlowBooking:
    '{{customer}} from {{company}} is booking an intro call through your booking link right now.',
  wholeFlowBookedAgain:
    'An earlier run already booked the intro call. Here is its confirmation.',
  wholeFlowBooked:
    'The confirmation is in your inbox, the contact is in the CRM and a follow-up task is in your list.',
  wholeFlowWrite: 'Now I write to {{customer}} and say thanks for the booking.',
  wholeFlowWriteAgain:
    'This mail is already in the thread from an earlier run.',
  wholeFlowWritten:
    '{{customer}} answers on their own in a moment; you’ll see it in the inbox.',
  wholeFlowOffer:
    'For the offer I take the team’s template and make a copy for {{company}}.',
  wholeFlowOfferAgain:
    'An earlier run already made the offer. I keep working with it.',
  wholeFlowOfferLine:
    'One line for {{company}}, then I share it with the sales team.',
  wholeFlowOfferShare: 'I share the offer in #{{channel}}.',
  wholeFlowOfferMailSay: 'And the offer goes to {{customer}} by mail.',
  wholeFlowWaitReply: 'Let’s wait a moment for {{customer}}’s answer.',
  wholeFlowReplied: '{{customer}} agrees and asks for the contract.',
  wholeFlowContract:
    'The order form for {{company}} is ready in Contracts. I check its fields and send it for signature.',
  wholeFlowContractSent:
    '{{customer}} signs on their own in a few seconds. The countersignature stays with you.',
  wholeFlowContractAgain:
    'An earlier run already sent the contract for signature.',
  wholeFlowContractSigned: '{{customer}} has signed.',
  wholeFlowPipeline: 'Last, I move the {{company}} deal to “{{stage}}”.',
  wholeFlowTask: 'And here is the follow-up task the booking made.',
  wholeFlowDone:
    'That was the whole process. You can do every step I took yourself, in the same screens.',
  wholeFlowCalloutSend: 'Send it to {{customer}}',
  wholeFlowCalloutPlaceFields: 'Check the fields before it goes out',
  wholeFlowCalloutStage: 'Change the stage right in the table',
  wholeFlowRecapBooked: 'Intro call booked · {{customer}}',
  wholeFlowRecapWritten: 'Mail sent · {{customer}}',
  wholeFlowRecapOffer: 'Offer created and shared · #{{channel}}',
  wholeFlowRecapContract: 'Contract sent for signature · {{customer}}',
  wholeFlowRecapWon: 'Deal won · {{company}}',
  wholeFlowMailGreeting: 'Hello {{customer}},',
  wholeFlowMailThanks:
    'thank you for booking the intro call. I am preparing the move of all your branches to Business.',
  wholeFlowOfferName: 'Proposal {{company}}',
  wholeFlowOfferDocLine:
    'For {{company}}: 10 users on the Business plan, {{price}} net per year.',
  wholeFlowOfferMail:
    'here is our offer for the move to Business: {{price}} net per year. The document “{{document}}” is ready for you.',
  fintaroChapterOfferTitle: '{{name}} learns: writing an offer',
  fintaroChapterOfferSummary:
    'An AI intern looks at an offer you wrote and writes the next one from prepared building blocks.',
  fintaroOfferSceneMeet: 'Meet {{name}}',
  fintaroOfferSceneShow: 'Your example',
  fintaroOfferSceneWrite: '{{name}} writes the offer',
  fintaroOfferSceneCheck: 'Check the result',
  fintaroOfferMeet:
    'Think of an apprentice: you show a task once, {{name}} repeats it, you check it. We start with offers.',
  fintaroOfferShow:
    'This is how you wrote the offer for {{company}}: a greeting, the positions with the price, and the terms.',
  fintaroOfferShown: 'I looked at the structure and remember it.',
  fintaroOfferWrite: 'The next offer goes to {{company}}.',
  fintaroOfferBlocks:
    'I use prepared building blocks and the price from the pipeline. A local AI model, if you load one, could word it more freely.',
  fintaroOfferSend:
    'I send it now. You can still change the wording next time.',
  fintaroOfferGreeting: 'Hello {{name}},',
  fintaroOfferBody:
    'thank you for your time. As agreed, our offer for {{company}}: annual package for field and maintenance planning, 70 users in the Business plan, {{price}} net per year.',
  fintaroOfferTerms:
    'Term 36 months, valid until 18 December 2026. We are happy to walk you through the offer in a call.',
  fintaroOfferRecap: 'Offer sent · {{company}} · {{price}} per year',
  fintaroOfferChecked: 'The offer is in the thread and under Sent.',
  fintaroChapterMailTitle: '{{name}} learns: sorting the inbox',
  fintaroChapterMailSummary:
    'You put one routine mail away, the AI intern repeats it and leaves customer mail to you.',
  fintaroMailSceneMeet: 'The inbox',
  fintaroMailSceneShow: 'Your example',
  fintaroMailSceneRepeat: '{{name}} sorts',
  fintaroMailSceneCheck: 'Check the result',
  fintaroMailMeet:
    '{{name}} learns to keep your inbox tidy. First a look at the inbox.',
  fintaroMailSignal:
    '“{{tab}}” shows mail from people who expect an answer. In between are notifications that nobody needs to answer.',
  fintaroMailShow:
    'You put routine mail away. This one is “{{subject}}”: it needs no answer, so you mark it done.',
  fintaroMailShown: 'Marked done. I noticed what kind of mail it was.',
  fintaroMailRepeat:
    'The same kind of mail: “{{subject}}”. I mark it done. Customer mail stays untouched.',
  fintaroMailRecap: {
    one: '{{count}} routine mail put away',
    other: '{{count}} routine mails put away',
  },
  fintaroMailChecked:
    'Routine mail is out of the way, customer mail waits for you.',
  fintaroMailTidy: 'There is no routine mail left to sort. The inbox is tidy.',
  fintaroChapterBookTitle: '{{name}} learns: booking a meeting',
  fintaroChapterBookSummary:
    'The AI intern reads which meeting a customer asks for and books it in the calendar.',
  fintaroBookSceneRead: 'Read the request',
  fintaroBookSceneBook: '{{name}} books',
  fintaroBookSceneCheck: 'Check the result',
  fintaroBookMeet:
    '{{name}} learns to book meetings. First it reads what the customer asks for.',
  fintaroBookRead:
    '{{company}} would like a presentation. I note it and book it in the calendar.',
  fintaroBookDo:
    'I create the event “{{title}}” with the calendar’s own dialog.',
  fintaroBookDetails:
    'The calendar fills in the rest. You can still move the time later.',
  fintaroBookRecap: 'Meeting booked · {{title}}',
  fintaroBookChecked: 'The meeting is in the calendar.',
  fintaroCommandIntroduce: 'Introduce {{name}}',
  fintaroCommandTrain: 'Explain how to train {{name}}',
  fintaroCommandReplay: 'Repeat a learned task',
  fintaroCommandOffer: 'Let {{name}} write an offer',
  fintaroCommandInbox: 'Let {{name}} sort the inbox',
  fintaroCommandBooking: 'Let {{name}} book a meeting',
  fintaroExampleIntroduce: 'Who are you?',
  fintaroExampleTrain: 'How do I train {{name}}?',
  fintaroExampleReplay: '{{name}}, repeat what I showed you',
  fintaroExampleOffer: '{{name}}, write an offer',
  fintaroExampleInbox: '{{name}}, sort my inbox',
  fintaroExampleBooking: '{{name}}, book a meeting',
  fintaroParamLesson: 'Learned task',
  fintaroReplyIntroduce: 'I am {{name}}, an AI intern. Here is how I work.',
  fintaroReplyTrain:
    'Open the Live agent panel and start “Train {{name}}” there: show a task once, then I repeat it.',
  fintaroReplyReplay: 'I repeat “{{lesson}}”.',
  fintaroReplyNoLesson:
    '{{name}} has not learned a task yet. Start “Train {{name}}” in the Live agent panel and show one.',
  fintaroReplyChapter: 'Gladly: {{chapter}}.',
  // Keyboard shortcuts: the show, the practice and their commands.
  agentChapterKeysTitle: 'Keyboard shortcuts',
  agentChapterKeysSummary:
    'The most important shortcuts of the app, pressed one by one: find and create, move around, arrange the view.',
  agentKeysSceneFind: 'Find and create',
  agentKeysSceneNavigate: 'Move around',
  agentKeysSceneView: 'Arrange the view',
  agentKeysIntro:
    'These are the app’s own shortcuts. I press each one for real, so you see what it does.',
  agentKeysIntroTouch:
    'A phone has no keyboard, so I only show the keys. On a computer they work like this.',
  agentKeysNavigate:
    'Press G, then a letter, and you jump to a part of the app.',
  agentKeysView:
    'A few more for the view itself: the navigation, the shortcut list, the settings and a second pane.',
  agentKeysRecap: {
    one: '{{count}} shortcut shown',
    other: '{{count}} shortcuts shown',
  },
  agentKeysDone:
    'That is the list. Say “Practise shortcuts” and it is your turn.',
  agentKeysDoneTouch: 'Practising needs a keyboard: try these on a computer.',
  keysAgentKeysLabel: 'Shortcut',
  keysThen: 'then',
  keysShowCommandMenu:
    'The command menu finds anything and runs any command from one place.',
  keysShowSearch: 'This opens the search across the whole workspace.',
  keysShowCreate:
    'This opens the menu to create something new: a task, a document, an email.',
  keysShowGoHome: 'And back to Home.',
  keysShowGoTasks: 'Straight to Tasks.',
  keysShowGoMail: 'Straight to Mail.',
  keysShowGoCalendar: 'Straight to Calendar.',
  keysShowGoChannels: 'Straight to Channels.',
  keysShowGoFiles: 'Straight to Files.',
  keysShowToggleNavigation:
    'This hides the navigation, so the content has more room.',
  keysShowToggleNavigationBack: 'The same shortcut brings the navigation back.',
  keysShowShortcuts: 'The list of all shortcuts is one key away.',
  keysShowSettings: 'This opens the settings.',
  keysShowNewPane:
    'This splits the view: a second pane opens beside the first.',
  keysShowClosePane: 'And this closes the second pane again.',
  keysPromptCommandMenu: 'Open the command menu',
  keysPromptSearch: 'Open the search',
  keysPromptCreate: 'Create something new',
  keysPromptGoHome: 'Go to Home',
  keysPromptGoTasks: 'Go to Tasks',
  keysPromptGoMail: 'Go to Mail',
  keysPromptGoCalendar: 'Go to Calendar',
  keysPromptGoChannels: 'Go to Channels',
  keysPromptGoFiles: 'Go to Files',
  keysPromptToggleNavigation: 'Hide the navigation',
  keysPromptShortcuts: 'Show the shortcut list',
  keysPromptSettings: 'Open the settings',
  keysPromptNewPane: 'Open a second pane',
  keysPromptClosePane: 'Close the second pane',
  keysPracticeLabel: 'Keyboard practice',
  keysPracticeYourTurn: 'Your turn',
  keysPracticeProgress: '{{done}}/{{total}}',
  keysPracticeRight: 'Right!',
  keysPracticeWrong: 'Not quite. Pressed:',
  keysPracticeWaitingNext: 'And the next key …',
  keysPracticeHintIs: 'The shortcut:',
  keysPracticeHint: 'Hint',
  keysPracticeSkip: 'Skip',
  keysPracticeStop: 'Stop',
  keysPracticeSummaryTitle: 'Done',
  keysPracticeSummary:
    '{{correct}} of {{total}} right, {{firstTry}} on the first try.',
  keysPracticeSummarySkipped: {
    one: '{{count}} skipped',
    other: '{{count}} skipped',
  },
  keysPracticeSummaryRetry: 'Worth another go:',
  keysPracticeAgain: 'Practise again',
  keysPracticeClose: 'Close',
  keysPanelTitle: 'Keyboard shortcuts',
  keysPanelDescription:
    'Watch the agent press the app’s most important shortcuts, or try them yourself. Nothing is tracked or sent; your progress stays in this browser.',
  keysPanelShow: 'Show shortcuts',
  keysPanelShowHint: 'The agent presses each one and shows the result.',
  keysPanelShowTouchHint: 'The agent shows the keys and says what they do.',
  keysPanelPractice: 'Practise shortcuts',
  keysPanelPracticeHint: 'The agent names a shortcut, you press it.',
  keysPanelPracticeTouchHint: 'Needs a keyboard: open the demo on a computer.',
  keysPanelKnown: {
    one: '{{count}} of {{total}} shortcuts known',
    other: '{{count}} of {{total}} shortcuts known',
  },
  keysPanelForget: 'Forget progress',
  agentCommandShowShortcuts: 'Show keyboard shortcuts',
  agentExampleShortcuts: 'Show the keyboard shortcuts',
  agentReplyShortcuts: 'I press the most important shortcuts for you.',
  agentReplyShortcutsTouch:
    'I show the most important shortcuts. A phone has no keyboard, so I only show the keys.',
  agentCommandPracticeShortcuts: 'Practise keyboard shortcuts',
  agentExamplePractice: 'Practise shortcuts',
  agentReplyPractice: 'Your turn: I name a shortcut, you press it.',
  agentSayPractice:
    'Press the shortcut I name. The bar has a hint and Skip if you need them.',
  agentReplyPracticeTouch:
    'Practising needs a keyboard. On a phone I can only show the shortcuts.',
  agentReplyPracticeEmpty:
    'The app offers none of these shortcuts on this page right now.',

  // A web link file in the Drive (src/demo/web-link).
  webLinkOpen: 'Open website',
  webLinkHint: 'Opens in a new tab. This demo does not load the page itself.',
  webLinkBroken: 'This link could not be read.',
};

/**
 * One working day in the KIRA world, shown by its assistant: a show
 * (`../show/`). An invented customer writes with three questions; every act
 * brings one of them closer to its answer. What arrives during the day is
 * let in by `seed/kira-day/story.ts`.
 */
import { KIRA_DAY_ROUTES as ROUTES } from '../../seed/kira-day/routes';
import {
  assistantAsks,
  assistantComments,
  assistantSumsUp,
  callEnds,
  endDay,
  startDay,
  technicianAnswers,
  technicianTypes,
  untilAnswered,
  withFreshMails,
} from '../../seed/kira-day/story';
import { KIRA_PACK } from '../../seed/world/kira';
import {
  call,
  click,
  moveTo,
  pause,
  press,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, byText } from '../core/target';
import { showChapter } from '../show/chapter';
import type { Show, ShowAct } from '../show/define';
import { COMPOSER as CHANNEL_COMPOSER, THREAD_COMPOSER } from './channel-steps';
import { EDITOR, replaceTextSteps } from './dokument-steps';
import {
  answeredPicture,
  callPicture,
  commentPicture,
  dayPicture,
  decisionPicture,
  passOnPicture,
  questionsPicture,
  startPicture,
} from './kira-tag-pictures';
import {
  ANSWER_A_MAIL,
  ASK_A_COLLEAGUE,
  ASK_ABOUT_A_CUSTOMER,
  ASK_LIKE_A_BRANCH,
  ASK_WHOSE_TURN,
  DECIDE_YOURSELF,
  TICK_THE_NEXT,
} from './kira-tag-practice';
import {
  ANSWER_MS,
  ASSISTANT,
  ASSISTANT_ROUTE,
  ask,
  COMPOSER_START,
  LOOK_MS,
  light,
  mentionSteps,
  open,
  openAlone,
  point,
  rewriteSteps,
  SEND,
  shows,
  TYPING_MS,
  taskOfMessage,
  transcriptSteps,
} from './kira-tag-steps';

const QUESTIONS = {
  access: {
    de: 'Wie melden sich unsere Leute an',
    en: 'How do our people sign in',
  },
  tablets: {
    de: 'Läuft der Assistent auch auf unseren Tablets',
    en: 'Does the assistant also run on our tablets',
  },
  start: {
    de: 'Können wir mit drei Filialen anfangen',
    en: 'Can we start with three branches',
  },
};

const DRAFT = {
  access: {
    de: 'Mit ihrer Mailadresse',
    en: 'With their email address',
  },
  tabletsOpen: {
    de: '[offen, Antwort der Technik',
    en: '[open, the technical',
  },
  startOpen: { de: '[offen, wartet auf', en: '[open, waiting for' },
  tablets: {
    de: 'Ja, mit einem aktuellen Browser. Eure',
    en: 'Yes, with an up-to-date browser. We will check your',
  },
  start: { de: 'Ja, gern. Wir starten', en: 'Yes, gladly. We start' },
};

/** What the viewer has the assistant add to a draft, and what it makes of it. */
const ONE_MORE_POINT = {
  de: 'Schreib noch, dass wir heute telefonieren.',
  en: 'Also say that we will talk today.',
};
const TALK_TODAY = { de: 'Wir telefonieren heute', en: 'We will talk today' };

/** The two notes that do not match: in the guide, and on the phone. */
const HOW_OFTEN = {
  guide: { de: 'einmal pro Woche', en: 'once a week' },
  call: { de: 'jeden Abend', en: 'every evening' },
};

/** Who is signed in to this world. */
const VIEWER = KIRA_PACK.people[0]?.firstName;

const WHO_WAITS: ShowAct = {
  id: 'wer-wartet',
  title: { de: 'Wer wartet auf mich?', en: 'Who is waiting for me?' },
  cardTitle: { de: 'Ein Tag mit Kira', en: 'A day with Kira' },
  clock: { de: 'In der Früh', en: 'In the morning' },
  status: 'demo',
  benefit: {
    de: 'Auf einen Blick: wer wartet, und was du entscheidest.',
    en: 'At a glance: who is waiting, and what you decide.',
  },
  picture: dayPicture,
  enter: 'iris',
  opening: [
    {
      de: `Servus ${VIEWER}! Ich bin *Kira*, deine KI in dieser Demo.`,
      en: `Hi ${VIEWER}! I am *Kira*, your AI in this demo.`,
      gesture: 'wave',
    },
    {
      de: 'Komm mit durch einen Tag. Die Kundin ist erfunden.',
      en: 'Come along for a day. The customer is invented.',
    },
    {
      de: 'Ich bereite vor. *Du entscheidest.*',
      en: 'I prepare. *You decide.*',
      gesture: 'present',
    },
  ],
  lesson: {
    can: {
      de: 'Frag mich, *wer auf dich wartet*.',
      en: 'Ask me *who is waiting for you*.',
    },
    given: ({ store }) => startDay(store),
    practice: ASK_ABOUT_A_CUSTOMER,
  },
  prepare: () => [
    call(({ store }) => startDay(store), { label: 'the day begins' }),
    ...openAlone(ASSISTANT_ROUTE, ASSISTANT),
  ],
  play: (tools) => {
    const { say, closer, heard, yours } = tools;
    const customer = shows(tools, {
      de: 'Drei Fragen zum Umstieg, Antwort',
      en: 'Three questions about the move, answer',
    });
    const waitingFor = shows(tools, {
      de: 'Seit sechs Tagen keine Antwort',
      en: 'No answer for six days',
    });
    const decided = shows(tools, {
      de: 'Gestern im Team entschieden',
      en: 'Decided in the team yesterday',
    });
    const lastDecision = shows(tools, {
      de: 'Jede Filiale bekommt eine Ansprechperson',
      en: 'Every branch gets one contact person',
    });
    const mail = byRole(
      'link',
      tools.context.text({
        de: 'Drei Fragen zum Umstieg unserer acht Filialen',
        en: 'Three questions about moving our eight branches',
      }),
      { contains: true }
    );
    const tablets = shows(tools, QUESTIONS.tablets);
    return [
      say(
        {
          de: 'Frag mich in der Früh einfach, *wer auf dich wartet*.',
          en: 'In the morning, just ask me *who is waiting for you*.',
        },
        'point'
      ),
      ...yours(
        ask(
          tools.text({
            de: 'Wer wartet auf mich?',
            en: 'Who is waiting for me?',
          })
        )
      ),
      waitFor({ target: customer, timeoutMs: ANSWER_MS }),
      closer(customer),
      say({
        de: 'Ganz oben steht die Rösterei, mit *drei Fragen*.',
        en: 'At the top is the roastery, with *three questions*.',
      }),
      ...point(customer),
      waitFor({ target: waitingFor, idle: true, timeoutMs: ANSWER_MS }),
      closer(waitingFor),
      say({
        de: 'Hier wartest du, *seit sechs Tagen*. Die Nachfrage liegt bereit.',
        en: 'Here you have waited *six days*. The follow-up is ready.',
      }),
      ...point(waitingFor),
      closer(lastDecision),
      say({
        de: 'Und das hat dein *Team* gestern entschieden.',
        en: 'And this is what your *team* decided yesterday.',
      }),
      ...point(decided),
      moveTo(lastDecision),
      closer(customer),
      say(
        {
          de: 'Die Rösterei zuerst. *Ein Klick*, und die Mail ist offen.',
          en: 'The roastery first. *One click*, and the mail is open.',
        },
        'nod'
      ),
      ...light(customer, 0),
      ...yours([
        moveTo(mail),
        pause(LOOK_MS),
        click(mail, { label: 'open the mail' }),
      ]),
      waitFor({ target: tablets, idle: true, timeoutMs: ANSWER_MS }),
      heard(),
      closer(tablets, { zoom: 1.3 }),
    ];
  },
};

const POINT_BY_POINT: ShowAct = {
  id: 'punkt-fuer-punkt',
  title: { de: 'Punkt für Punkt', en: 'Point by point' },
  clock: { de: 'In der Früh', en: 'In the morning' },
  status: 'demo',
  benefit: {
    de: 'Drei Fragen, ein Entwurf. Du siehst, was noch fehlt.',
    en: 'Three questions, one draft. You see what is still missing.',
  },
  picture: questionsPicture,
  enter: 'dive',
  goals: true,
  opening: [
    {
      de: 'Drei Fragen in einer Mail. Gehen wir sie *Punkt für Punkt* durch.',
      en: 'Three questions in one mail. Let us go through them *point by point*.',
      gesture: 'present',
    },
  ],
  lesson: {
    can: {
      de: 'Beantworte eine Kundenmail, *Punkt für Punkt*.',
      en: 'Answer a customer’s mail, *point by point*.',
    },
    context: {
      de: 'Eine Rösterei mit acht Filialen steigt um.',
      en: 'A roastery with eight branches is moving.',
    },
    given: ({ store }) => startDay(store),
    practice: ANSWER_A_MAIL,
  },
  prepare: (tools) => openAlone(ROUTES.mail, shows(tools, DRAFT.startOpen)),
  play: (tools) => {
    const { say, closer, tick, yours } = tools;
    const added = shows(tools, TALK_TODAY);
    /** The film shows it once the draft is complete (`YOUR_YES`). */
    const oneMorePoint = [
      say({
        de: 'Fehlt dir etwas? *Sag es mir*, ich schreibe es dazu.',
        en: 'Anything missing? *Tell me*, and I will add it.',
      }),
      ...yours(rewriteSteps(tools, ONE_MORE_POINT, added)),
      ...point(added),
    ];
    return [
      closer(shows(tools, QUESTIONS.tablets)),
      say(
        {
          de: 'Das schreibt die Rösterei.',
          en: 'This is what the roastery writes.',
        },
        'point'
      ),
      ...point(shows(tools, QUESTIONS.access), 350),
      ...point(shows(tools, QUESTIONS.tablets), 350),
      ...point(shows(tools, QUESTIONS.start), 350),
      say({
        de: 'Darunter liegt *mein Entwurf* für dich.',
        en: 'Below it is *my draft* for you.',
      }),
      closer(shows(tools, DRAFT.startOpen)),
      say({
        de: 'Frage eins ist *beantwortet*: Anmelden mit der Mailadresse.',
        en: 'Question one is *answered*: sign in with the email address.',
      }),
      ...point(shows(tools, DRAFT.access)),
      tick('access'),
      say({
        de: 'Frage zwei kann nur die *Technik* beantworten.',
        en: 'Question two is one for the *technical team*.',
      }),
      ...point(shows(tools, DRAFT.tabletsOpen)),
      say(
        {
          de: 'Und Frage drei entscheidest *du*.',
          en: 'And question three is *your* decision.',
        },
        'point'
      ),
      ...point(shows(tools, DRAFT.startOpen)),
      ...(tools.inLesson ? oneMorePoint : []),
    ];
  },
};

const PASS_IT_ON: ShowAct = {
  id: 'weitergeben',
  title: { de: 'Frage weitergeben', en: 'Pass it on' },
  clock: { de: 'Am Vormittag', en: 'Later that morning' },
  time: '10:20',
  status: 'today',
  benefit: {
    de: 'Frage, Antwort und Aufgabe stehen beisammen.',
    en: 'Question, answer and task are in one place.',
  },
  picture: passOnPicture,
  enter: 'orbit',
  goals: true,
  opening: [
    {
      de: 'Die *Tablet-Frage* gibst du im Kundenkanal weiter.',
      en: 'You pass on the *tablet question* in the customer channel.',
    },
  ],
  lesson: {
    can: {
      de: 'Gib eine Frage weiter. *Daraus wird eine Aufgabe.*',
      en: 'Pass a question on. *It becomes a task.*',
    },
    context: {
      de: 'Eine Rösterei fragt, ob alles auf ihren Tablets läuft.',
      en: 'A roastery asks whether it all runs on its tablets.',
    },
    given: ({ store }) => startDay(store),
    practice: ASK_A_COLLEAGUE,
    suggested: true,
  },
  prepare: () => openAlone(ROUTES.channel, CHANNEL_COMPOSER),
  play: (tools) => {
    const { say, closer, tick, yours, later } = tools;
    const question = shows(tools, {
      de: 'auch auf den Tablets der Rösterei',
      en: 'also run on the roastery’s tablets',
    });
    const answer = shows(tools, {
      de: 'Ja, mit einem aktuellen Browser',
      en: 'Yes, with an up-to-date browser',
    });
    return [
      closer(COMPOSER_START, { zoom: 1.35 }),
      ...yours([
        ...mentionSteps('technik', 'Technik'),
        // The menu leaves no space behind the name.
        type(
          tools.text({
            de: ' Läuft der Assistent auch auf den Tablets der Rösterei? Schaust du bitte bis 14 Uhr nach?',
            en: ' Does the assistant also run on the roastery’s tablets? Could you check by 2 pm, please?',
          }),
          {
            target: CHANNEL_COMPOSER,
            pace: 'swift',
            label: 'write the question',
          }
        ),
        press('Enter', { label: 'send the question' }),
      ]),
      waitFor({ target: question }),
      say({
        de: 'Dein Satz wird zur Aufgabe: *was, wer, bis wann*.',
        en: 'Your sentence becomes a task: *what, who, by when*.',
      }),
      ...yours(
        taskOfMessage(tools, question, {
          de: 'Tablet-Frage beantworten, bis 14 Uhr',
          en: 'Answer the tablet question, by 2 pm',
        })
      ),
      call(technicianTypes, { label: 'the technician types' }),
      say({
        de: 'Etwas später steht die *Antwort* da, direkt darunter.',
        en: 'A little later the *answer* is there, right below.',
      }),
      pause(TYPING_MS),
      later(18),
      call(({ store }) => technicianAnswers(store), {
        label: 'the technician answers',
      }),
      waitFor({ target: answer }),
      closer(answer),
      ...point(answer),
      tick('tablets'),
    ];
  },
};

const YOUR_YES: ShowAct = {
  id: 'dein-ja',
  title: { de: 'Du entscheidest', en: 'You decide' },
  clock: { de: 'Am Vormittag', en: 'Later that morning' },
  time: '11:05',
  status: 'demo',
  benefit: {
    de: 'Du gibst einen Punkt frei. Den Rest habe ich vorbereitet.',
    en: 'You approve one point. I have prepared the rest.',
  },
  picture: decisionPicture,
  enter: 'flip',
  goals: true,
  opening: [
    {
      de: 'Für Frage drei brauche ich jetzt *deine Entscheidung*.',
      en: 'Now I need *you*, for question three.',
      gesture: 'point',
    },
  ],
  lesson: {
    can: {
      de: 'Sag Ja oder Nein, *bevor* etwas zugesagt wird.',
      en: 'Say yes or no *before* anything is promised.',
    },
    context: {
      de: 'Eine Rösterei hat drei Fragen. Zwei sind *beantwortet*.',
      en: 'A roastery has three questions. Two are *answered*.',
    },
    given: ({ store }) => untilAnswered(store),
    suggested: true,
    practice: DECIDE_YOURSELF,
  },
  prepare: () => [
    open(ROUTES.channel, CHANNEL_COMPOSER),
    call(({ store }) => assistantAsks(store), { label: 'Kira asks' }),
    waitFor({ target: byData('agent-card', 'agent-request'), idle: true }),
  ],
  play: (tools) => {
    const { say, closer, wide, tick, cut, yours, context } = tools;
    const card = byData('agent-card', 'agent-request');
    const picture = byRole('img', context.t('agentRequests.screenshotLabel'), {
      within: card,
    });
    const details = byData('request-details');
    const effect = byText(/^(Ändern: trägt|Change: puts)/);
    const added = shows(tools, TALK_TODAY);
    const approve = byRole('button', context.t('demoSynclogin.reqApprove'));
    /** The film goes on until the reply is sent; that is the mail's own case. */
    const sendIt = [
      say({
        de: 'Noch ein Punkt? *Sag ihn mir*, ich schreibe ihn dazu.',
        en: 'One more point? *Tell me*, and I will add it.',
      }),
      ...yours(rewriteSteps(tools, ONE_MORE_POINT, added)),
      ...point(added),
      say({
        de: 'Passt. Du liest drüber und *schickst ab*.',
        en: 'All good. You read it over and *send it*.',
      }),
      closer(SEND, { zoom: 1.2 }),
      ...yours([
        moveTo(SEND),
        pause(LOOK_MS),
        click(SEND, { label: 'send the reply' }),
      ]),
      wide(),
      say(
        {
          de: 'Drei Fragen, *drei Antworten*.',
          en: 'Three questions, *three answers*.',
        },
        'cheer'
      ),
    ];
    return [
      closer(card, { zoom: 1.3 }),
      say({
        de: 'Eine Sache ist anders: *drei Filialen statt acht*.',
        en: 'One thing is different: *three branches instead of eight*.',
      }),
      ...point(picture),
      say({
        de: 'Alles dazu steht auf *einer Seite*.',
        en: 'Everything about it is on *one page*.',
      }),
      ...yours([
        moveTo(details),
        tools.heard(),
        click(details, { label: 'open the request' }),
      ]),
      waitFor({ target: approve, idle: true, timeoutMs: 20_000 }),
      closer(effect, { zoom: 1.35 }),
      say(
        {
          de: 'Hier steht genau, *was ich darf*. Und was nicht.',
          en: 'It says exactly *what I may do*. And what I may not.',
        },
        'point'
      ),
      ...point(effect),
      closer(approve, { zoom: 1.35 }),
      say(
        {
          de: 'Passt es? Dann *gib es frei*. Wenn nicht, lehn es ab.',
          en: 'All good? Then *approve it*. If not, decline.',
        },
        'nod'
      ),
      ...yours([
        moveTo(approve),
        tools.heard(),
        click(approve, { label: 'approve' }),
      ]),
      waitFor({
        target: byRole('button', context.t('demoSynclogin.reqToChannel')),
        timeoutMs: 15_000,
      }),
      tick('start'),
      pause(LOOK_MS),
      cut(openAlone(ROUTES.mail, shows(tools, DRAFT.start))),
      closer(shows(tools, DRAFT.tablets)),
      say({
        de: 'Beide offenen Stellen sind jetzt *ausgefüllt*.',
        en: 'Both open points are *filled in* now.',
      }),
      ...point(shows(tools, DRAFT.tablets), 400),
      ...point(shows(tools, DRAFT.start), 400),
      ...(tools.inLesson ? [] : sendIt),
    ];
  },
};

const THE_CALL: ShowAct = {
  id: 'gespraech',
  title: { de: 'Rund um den Anruf', en: 'Around the call' },
  clock: { de: 'Am Nachmittag', en: 'In the afternoon' },
  time: '14:05',
  status: 'demo',
  benefit: {
    de: 'Was ausgemacht ist, steht kurz an einem Ort.',
    en: 'What was agreed is in one place, in short.',
  },
  picture: callPicture,
  enter: 'fly',
  opening: [
    {
      de: 'Gleich ruft die Rösterei an. Frag mich nach dem *Stand*.',
      en: 'The roastery is about to call. Ask me *where things stand*.',
    },
  ],
  lesson: {
    can: {
      de: 'Halte fest, was *am Telefon* ausgemacht wurde.',
      en: 'Write down what was agreed *on the phone*.',
    },
    context: {
      de: 'Eine Rösterei fängt mit *drei Filialen* an.',
      en: 'A roastery starts with *three branches*.',
    },
    given: ({ store }) => untilAnswered(store),
    practice: ASK_WHOSE_TURN,
  },
  prepare: () => openAlone(ASSISTANT_ROUTE, ASSISTANT),
  play: (tools) => {
    const { say, closer, cut, wide, yours, later } = tools;
    const { t } = tools.context;
    const agreed = shows(tools, { de: 'Ausgemacht:', en: 'Agreed:' });
    const toAsk = shows(tools, { de: 'Noch fragen:', en: 'Still to ask:' });
    const summary = shows(tools, {
      de: 'Start mit den drei Filialen Nord, Mitte und Süd',
      en: 'Start with the three branches North, Centre and South',
    });
    const aside = shows(tools, {
      de: 'reinigen wir jeden Abend',
      en: 'clean it every evening',
    });
    const request = tools.text({
      de: 'Kira, bitte fass den Anruf für alle kurz zusammen. Danke!',
      en: 'Kira, please sum up the call for everyone. Thank you!',
    });
    const forAll = shows(tools, {
      de: 'Anruf mit der Rösterei',
      en: 'Call with the roastery',
    });
    return [
      ...yours(
        ask(
          tools.text({
            de: 'Wie ist der Stand bei der Rösterei?',
            en: 'Where do we stand with the roastery?',
          })
        )
      ),
      waitFor({ target: toAsk, timeoutMs: ANSWER_MS }),
      closer(agreed, { zoom: 1.25 }),
      say({
        de: 'Drei Zeilen: *ausgemacht, offen, noch zu fragen*.',
        en: 'Three lines: *agreed, open, still to ask*.',
      }),
      ...point(agreed, 300),
      ...point(shows(tools, { de: 'Offen:', en: 'Open:' }), 300),
      ...point(toAsk, 300),
      cut([
        later(25),
        call(({ store }) => callEnds(store), { label: 'the call is over' }),
        open(ROUTES.call, summary),
      ]),
      say({
        de: 'Der Anruf wurde mitgeschrieben. Die Kundin war *einverstanden*.',
        en: 'The call was written down. The customer *agreed* to that.',
      }),
      ...point(byText(t('demo.callRecordAgreed'), { contains: true })),
      closer(summary),
      say({
        de: 'In *zwei Sätzen* steht da, was ausgemacht ist.',
        en: '*Two sentences* say what was agreed.',
      }),
      ...point(summary),
      ...transcriptSteps(tools, aside),
      closer(aside),
      say({
        de: 'Nebenbei sagt sie: Die Mühle wird *jeden Abend* gereinigt.',
        en: 'In passing she says: they clean the grinder *every evening*.',
      }),
      ...point(aside),
      wide(),
      cut([open(ROUTES.channel, CHANNEL_COMPOSER)]),
      closer(COMPOSER_START, { zoom: 1.35 }),
      say({
        de: 'Im Kanal bittest du mich: *Fass das kurz zusammen.*',
        en: 'In the channel, you ask me: *Sum this up, please.*',
      }),
      ...yours([
        type(request, {
          target: CHANNEL_COMPOSER,
          pace: 'swift',
          label: 'write the request',
        }),
        press('Enter', { label: 'send the request' }),
      ]),
      pause(TYPING_MS),
      call(({ store }) => assistantSumsUp(store), { label: 'Kira sums up' }),
      waitFor({ target: forAll }),
      closer(forAll),
      say({
        de: 'So sieht jeder, was *ausgemacht* ist und wer *dran* ist.',
        en: 'Now everyone sees what was *agreed* and whose *turn* it is.',
      }),
      ...point(forAll),
    ];
  },
};

const DOES_THIS_FIT: ShowAct = {
  id: 'passt-das-so',
  title: { de: 'Was gilt jetzt?', en: 'Which one counts?' },
  clock: { de: 'Am Nachmittag', en: 'In the afternoon' },
  time: '15:30',
  status: 'demo',
  benefit: {
    de: 'Zwei Angaben, eine Entscheidung. Dann gilt sie für alle.',
    en: 'Two notes, one decision. Then it counts for everyone.',
  },
  picture: commentPicture,
  enter: 'orbit',
  opening: [
    {
      de: 'Zwei Angaben zur *Kaffeemühle* passen nicht zusammen.',
      en: 'Two notes on the *coffee grinder* do not match.',
      gesture: 'think',
    },
  ],
  lesson: {
    can: {
      de: 'Zwei Angaben widersprechen sich. *Du sagst, welche gilt.*',
      en: 'Two notes contradict each other. *You say which one counts.*',
    },
    context: {
      de: 'Eine Rösterei bekommt eine Anleitung für ihre Leute.',
      en: 'A roastery gets a guide for its people.',
    },
    given: ({ store }) => untilAnswered(store),
    practice: ASK_LIKE_A_BRANCH,
  },
  prepare: (tools) => [
    call(({ store }) => assistantComments(store), { label: 'Kira comments' }),
    ...openAlone(ROUTES.guide, shows(tools, HOW_OFTEN.guide)),
  ],
  play: (tools) => {
    const { say, closer, cut, wide, yours, text } = tools;
    const written = byText(text(HOW_OFTEN.guide), {
      within: EDITOR,
      contains: true,
    });
    const comment = shows(tools, { de: 'Was gilt?', en: 'Which one counts?' });
    const answer = shows(tools, {
      de: 'So steht es in der Anleitung',
      en: 'That is what the guide says',
    });
    const source = byRole(
      'link',
      text({ de: 'Kaffeemühle reinigen', en: 'Cleaning the coffee grinder' }),
      { contains: true }
    );
    const spot = byText(text(HOW_OFTEN.call), {
      within: EDITOR,
      contains: true,
    });
    const reply = text({
      de: 'Jeden Abend stimmt. Danke!',
      en: 'Every evening is right. Thank you!',
    });
    return [
      closer(written),
      say({
        de: 'In der Anleitung steht: *einmal pro Woche*.',
        en: 'The guide says: *once a week*.',
      }),
      ...point(written),
      closer(comment, { zoom: 1.3 }),
      say({
        de: 'Im Anruf hieß es: *jeden Abend*. Ich zeige dir beides.',
        en: 'On the call it was: *every evening*. I show you both.',
      }),
      ...point(comment),
      say(
        {
          de: 'Was gilt, entscheidest *du*.',
          en: 'Which one counts is *your* decision.',
        },
        'point'
      ),
      ...yours([
        click(comment, { label: 'open the comment' }),
        click(byRole('button', /^(Reply|Antworten)$/), { label: 'answer it' }),
        type(reply, {
          target: THREAD_COMPOSER,
          pace: 'swift',
          label: 'write the answer',
        }),
        press('Enter', { label: 'send the answer' }),
        waitFor({ target: byText(reply, { contains: true }) }),
        pause(500),
        click(comment, { label: 'the comment again' }),
        click(byRole('button', /^(Resolve|Erledigen)$/), {
          label: 'tick it off',
        }),
      ]),
      closer(written),
      say(
        {
          de: 'Ich trage es ein. Ab jetzt gilt *jeden Abend*.',
          en: 'I enter it. From now on it is *every evening*.',
        },
        'nod'
      ),
      ...replaceTextSteps(text(HOW_OFTEN.guide), text(HOW_OFTEN.call)),
      ...point(spot),
      cut(openAlone(ASSISTANT_ROUTE, ASSISTANT)),
      say({
        de: 'Fragt eine Filiale nach, bekommt sie *genau das*.',
        en: 'If a branch asks, it gets *exactly that*.',
      }),
      ...ask(
        text({
          de: 'Wie oft reinigen wir die Kaffeemühle?',
          en: 'How often do we clean the coffee grinder?',
        })
      ),
      waitFor({ target: answer, idle: true, timeoutMs: ANSWER_MS }),
      closer(answer),
      ...point(answer),
      wide(),
      moveTo(source),
      click(source, { label: 'open the source' }),
      closer(spot),
      say({
        de: 'Und hier ist *die Stelle*, aus der ich es habe.',
        en: 'And here is *the spot* I took it from.',
      }),
      ...point(spot),
    ];
  },
};

const WHAT_IS_MISSING: ShowAct = {
  id: 'was-fehlt',
  title: { de: 'Was fehlt noch?', en: 'What is still missing?' },
  clock: { de: 'Gegen Abend', en: 'Towards evening' },
  time: '17:10',
  status: 'today',
  benefit: {
    de: 'Du siehst, was fertig ist, was fehlt und wer dran ist.',
    en: 'You see what is done, what is missing and whose turn it is.',
  },
  picture: startPicture,
  enter: 'dive',
  opening: [
    {
      de: 'Was *fehlt noch*, bis die Rösterei startet?',
      en: 'What is *still missing* before the roastery starts?',
      gesture: 'think',
    },
  ],
  lesson: {
    can: {
      de: 'Schau nach, was *noch fehlt* und wer dran ist.',
      en: 'See what is *still missing* and whose turn it is.',
    },
    context: {
      de: 'Eine Rösterei fängt bald mit drei Filialen an.',
      en: 'A roastery starts soon, with three branches.',
    },
    given: ({ store }) => untilAnswered(store),
    practice: TICK_THE_NEXT,
    suggested: true,
  },
  prepare: () =>
    openAlone(ROUTES.start, byRole('checkbox', /Filialliste|Branch list/)),
  play: (tools) => {
    const { say, closer, yours } = tools;
    const list = byRole('checkbox', /Filialliste|Branch list/);
    const count = byText('3/5', { contains: true });
    return [
      closer(list),
      say({
        de: 'Auf einen Blick: fünf Punkte, *zwei sind fertig*.',
        en: 'At a glance: five points, *two are done*.',
      }),
      ...light(byRole('checkbox', /Was Kira darf|What Kira may/), 500),
      ...light(byRole('checkbox', /Kaffeemühle|grinder/i), 500),
      say({
        de: 'Die Filialliste ist da. *Haken drauf.*',
        en: 'The branch list is here. *Tick it off.*',
      }),
      ...yours([
        moveTo(
          shows(tools, {
            de: 'Die Filialliste ist da',
            en: 'The branch list is here',
          })
        ),
        pause(500),
        click(list, { label: 'tick the item' }),
        waitFor({ target: count, timeoutMs: 8000 }),
      ]),
      // On the item just ticked, its tag would hide the next one.
      moveTo(count),
      say({
        de: 'Zwei sind noch offen. Daneben steht, *wer dran ist*.',
        en: 'Two are still open. Beside them, you see *whose turn it is*.',
      }),
      ...light(byRole('checkbox', /älteste Tablets|oldest tablets/), 1700),
      ...light(byRole('checkbox', /Ansprechperson|Contact for each/), 1700),
    ];
  },
};

export const KIRA_DAY: Show = {
  id: 'kira-tag',
  fresh: withFreshMails,
  after: endDay,
  lesson: {
    heading: { de: 'Sieben Dinge zum Ausprobieren', en: 'Seven things to try' },
    hello: [
      {
        de: 'Servus! Diese *sieben Dinge* kannst du hier ausprobieren.',
        en: 'Hi! These are *seven things* you can try here.',
      },
    ],
    choose: {
      de: 'Das ist eine Übung. *Es wird nichts verschickt.*',
      en: 'This is practice. *Nothing is really sent.*',
    },
    chooseAgain: {
      de: 'Was davon würde dir *heute schon* helfen?',
      en: 'Which of these would help you *today*?',
    },
    home: ASSISTANT_ROUTE,
  },
  goals: [
    { id: 'access', label: { de: 'Zugang', en: 'Access' } },
    { id: 'tablets', label: { de: 'Tablets', en: 'Tablets' } },
    {
      id: 'start',
      label: { de: 'Start mit drei Filialen', en: 'Three branches first' },
    },
  ],
  acts: [
    WHO_WAITS,
    POINT_BY_POINT,
    PASS_IT_ON,
    YOUR_YES,
    THE_CALL,
    DOES_THIS_FIT,
    WHAT_IS_MISSING,
  ],
  goodbye: {
    id: 'schluss',
    title: { de: 'Das war der Tag', en: 'That was the day' },
    picture: answeredPicture,
    enter: 'fly',
    prepare: () => openAlone(ASSISTANT_ROUTE, ASSISTANT),
    points: [
      {
        status: 'today',
        text: {
          de: 'Kanäle, Aufgaben, Dokumente',
          en: 'Channels, tasks, documents',
        },
      },
      {
        status: 'demo',
        text: {
          de: 'Kiras Antworten, Mail-Entwurf, Freigabe, Gesprächsnotiz',
          en: 'Kira’s answers, mail draft, approval, call note',
        },
      },
      {
        status: 'next',
        text: {
          de: 'Eine Frage, die du oft bekommst, in einen Kanal schreiben',
          en: 'Write one question you often get into a channel',
        },
      },
    ],
    note: {
      de: 'Demo mit Beispieldaten. Stimme: KI-generiert.',
      en: 'Demo with sample data. Voice: AI-generated.',
    },
    opening: [
      {
        de: '*Drei Fragen beantwortet.* Und der Start ist auf Schiene.',
        en: '*Three questions answered.* And the start is on track.',
        gesture: 'cheer',
      },
      {
        de: 'Kanäle, Aufgaben, Dokumente: Das geht *heute schon*.',
        en: 'Channels, tasks, documents: that works *today*.',
        gesture: 'present',
      },
      {
        de: 'Alles andere siehst du hier als *Demo*.',
        en: 'Everything else you see here is a *demo*.',
      },
      {
        de: 'Nimm *eine Frage*, die du oft bekommst. Schreib sie in einen Kanal.',
        en: 'Take *one question* you often get. Write it in a channel.',
        gesture: 'wave',
      },
    ],
  },
};

export const KIRA_DAY_SHOW = showChapter(KIRA_DAY, {
  titleKey: 'demo.agentShowDayTitle',
  summaryKey: 'demo.agentShowDaySummary',
  names: ['mein tag', 'my day'],
  world: 'kira',
});

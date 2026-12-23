/**
 * What the viewer of the example day does alone, act by act: the way just
 * seen, with something not seen before (`../show/practice/`).
 */
import { tabletsAreChecked } from '../../seed/kira-day/own-list';
import {
  ASK_ASSISTANT,
  ASK_COLLEAGUE,
  beginOwnTry,
  ownMailLonger,
  ownMailSent,
  ownQuestionMissed,
  ownTask,
} from '../../seed/kira-day/own-try';
import { KIRA_DAY_ROUTES as ROUTES } from '../../seed/kira-day/routes';
import { assistantAsksAgain, ownDecision } from '../../seed/kira-day/story';
import {
  type CallContext,
  call,
  click,
  press,
  type,
  waitFor,
} from '../core/script';
import { byData, byHref, byRole, type TargetSpec } from '../core/target';
import type { Practice } from '../show/define';
import { COMPOSER as CHANNEL_COMPOSER } from './channel-steps';
import {
  ASSISTANT,
  ASSISTANT_ROUTE,
  ask,
  MAKE_TASK,
  mentionSteps,
  open,
  openAlone,
  REWRITE,
  rewriteSteps,
  SEND,
  shows,
  taskOfMessage,
  WISH,
} from './kira-tag-steps';

const onScreen = (route: string) => (screen: CallContext) =>
  screen.route().includes(route);

const isTicked = (item: TargetSpec, ticked: boolean) => (screen: CallContext) =>
  screen.find(item)?.getAttribute('aria-checked') === String(ticked);

/** Another customer: ask about them, and open their mail. */
export const ASK_ABOUT_A_CUSTOMER: Practice = {
  handOver: {
    de: 'Jetzt du. Frag mich nach *einer anderen Kundin*.',
    en: 'Your turn. Ask me about *another customer*.',
  },
  card: {
    de: 'Frag mich, was bei einer Kundin offen ist.',
    en: 'Ask me what is open with a customer.',
  },
  coach: 'right',
  prepare: () => openAlone(ASSISTANT_ROUTE, ASSISTANT),
  tasks: (tools) => {
    const answer = shows(tools, {
      de: 'zwei Fragen von Frau Carstens',
      en: 'two questions from Ms Carstens',
    });
    const mail = byRole(
      'link',
      tools.context.text({
        de: 'Zwei Fragen zur Vorführung',
        en: 'Two questions about the demo',
      }),
      { contains: true }
    );
    const question = {
      de: 'Was ist bei Nordlicht offen?',
      en: 'What is open with Nordlicht?',
    };
    return [
      {
        id: 'fragen',
        name: { de: 'Fragen', en: 'Ask' },
        ask: {
          de: 'Frag mich, was bei *Nordlicht* offen ist.',
          en: 'Ask me what is open with *Nordlicht*.',
        },
        hints: [
          {
            where: {
              de: `Schreib ins Feld: „${question.de}“ Dann Enter.`,
              en: `Write in the field: “${question.en}” Then press Enter.`,
            },
            at: ASSISTANT,
          },
        ],
        steps: ask(tools.text(question)),
        ends: [
          {
            when: { shows: answer },
            say: {
              de: 'Zwei Fragen sind offen. *Der Entwurf liegt bereit.*',
              en: 'Two questions are open. *The draft is ready.*',
            },
          },
        ],
      },
      {
        id: 'oeffnen',
        name: { de: 'Mail öffnen', en: 'Open the mail' },
        ask: {
          de: '*Öffne* die Mail dazu.',
          en: '*Open* the mail it is about.',
        },
        hints: [
          {
            where: {
              de: 'Der Link steht unter meiner Antwort.',
              en: 'The link is below my answer.',
            },
            at: mail,
          },
        ],
        steps: [click(mail, { label: 'open the mail' })],
        ends: [
          {
            when: { holds: onScreen(ROUTES.ownMail.replace('/mail/', '')) },
            say: {
              de: 'So geht das mit jedem Kunden: *fragen, Klick, da*.',
              en: 'It works for every customer: *ask, click, there*.',
            },
          },
        ],
      },
    ];
  },
};

/** The other customer's mail: one more point, and off it goes. */
export const ANSWER_A_MAIL: Practice = {
  handOver: {
    de: 'Jetzt du. *Zwei Fragen*, und mein Entwurf ist fertig.',
    en: 'Your turn. *Two questions*, and my draft is ready.',
  },
  coach: 'right',
  prepare: (tools) => [
    ...openAlone(
      ROUTES.ownMail,
      shows(tools, { de: '30 Minuten', en: '30 minutes' })
    ),
    call(({ store }) => beginOwnTry(store), { label: 'the own try begins' }),
  ],
  tasks: (tools) => {
    const wish = {
      de: 'Schreib noch, dass wir uns freuen.',
      en: 'Also say that we look forward to it.',
    };
    const added = shows(tools, {
      de: 'Wir freuen uns',
      en: 'We look forward to it',
    });
    return [
      {
        id: 'ergaenzen',
        name: { de: 'Einen Satz dazu', en: 'Add a sentence' },
        ask: {
          de: 'Ein Satz fehlt noch. *Sag ihn mir.*',
          en: 'One sentence is missing. *Tell me.*',
        },
        at: REWRITE,
        hints: [
          {
            where: {
              de: `Zum Beispiel: „${wish.de}“ Dann Enter.`,
              en: `Try: “${wish.en}” Then press Enter.`,
            },
            at: WISH,
          },
          {
            where: {
              de: 'Klick unter dem Entwurf auf „Umschreiben“.',
              en: 'Click “Rewrite” below the draft.',
            },
            at: REWRITE,
          },
        ],
        steps: rewriteSteps(tools, wish, added),
        ends: [
          {
            when: { holds: ({ store }) => ownMailLonger(store) },
            say: {
              de: 'Steht drin. *Lies noch einmal drüber.*',
              en: 'It is in there. *Read it over once more.*',
            },
          },
        ],
      },
      {
        id: 'abschicken',
        name: { de: 'Lesen und abschicken', en: 'Read and send' },
        ask: {
          de: 'Passt alles? Dann *schick es ab*.',
          en: 'All good? Then *send it*.',
        },
        hints: [
          {
            where: {
              de: 'Erst beide Antworten lesen. Der Knopf ist darunter.',
              en: 'Read both answers first. The button is below them.',
            },
            at: SEND,
          },
        ],
        ends: [
          {
            when: { holds: ({ store }) => ownMailSent(store) },
            say: {
              de: 'Zwei Fragen, *zwei Antworten*. Erledigt.',
              en: 'Two questions, *two answers*. Done.',
            },
          },
          {
            when: { early: { holds: ({ store }) => ownMailSent(store) } },
            say: {
              de: 'Schon unterwegs, *ohne den Satz*. Beide Antworten sind drin.',
              en: 'On its way, *without the sentence*. Both answers are in.',
            },
          },
        ],
      },
    ];
  },
};

/** A question for the colleague who prepares the training. */
export const ASK_A_COLLEAGUE: Practice = {
  handOver: {
    de: 'Jetzt du. Diesmal fragst du die *Betreuung*.',
    en: 'Your turn. This time you ask *Betreuung*, customer care.',
  },
  coach: 'right',
  prepare: () => [
    open(ROUTES.channel, CHANNEL_COMPOSER),
    call(({ store }) => beginOwnTry(store, ASK_COLLEAGUE), {
      label: 'the own try begins',
    }),
  ],
  tasks: (tools) => {
    const { t } = tools.context;
    // Words of the answer alone: the viewer's question may say the others, and
    // what stands in the composer or was just sent is no answer.
    const answer = shows(tools, {
      de: '60 Minuten, online',
      en: '60 minutes, online',
    });
    return [
      {
        id: 'fragen',
        name: { de: 'Fragen', en: 'Ask' },
        ask: {
          de: 'Frag die Betreuung, ob die *Schulung* steht.',
          en: 'Ask Betreuung whether the *training* is ready.',
        },
        hints: [
          {
            when: { holds: () => ownQuestionMissed('person') },
            where: {
              de: 'Das weiß die Betreuung. Frag sie, mit @Betreuung davor.',
              en: 'Betreuung knows that. Ask them, with @Betreuung in front.',
            },
            at: CHANNEL_COMPOSER,
          },
          {
            when: { holds: () => ownQuestionMissed('subject') },
            where: {
              de: 'Frag nach der Schulung, etwa: „Steht die Schulung schon?“',
              en: 'Ask about the training: “Is the training ready yet?”',
            },
            at: CHANNEL_COMPOSER,
          },
          {
            where: {
              de: 'Schreib unten @Betreuung und deine Frage. Dann Enter.',
              en: 'Write @Betreuung and your question below. Then press Enter.',
            },
            at: CHANNEL_COMPOSER,
          },
        ],
        steps: [
          ...mentionSteps('betreuung', 'Betreuung'),
          type(
            tools.text({
              de: ' Steht die Schulung für die Rösterei schon? Danke!',
              en: ' Is the training for the roastery ready? Thanks!',
            }),
            { target: CHANNEL_COMPOSER, label: 'write the question' }
          ),
          press('Enter', { label: 'send the question' }),
        ],
        ends: [
          {
            when: { shows: answer },
            say: {
              de: 'Mit *@ und dem Namen* weiß jeder, wer gemeint ist.',
              en: 'With *@ and the name*, it reaches the right person.',
            },
          },
        ],
      },
      {
        id: 'aufgabe',
        name: { de: 'Aufgabe daraus machen', en: 'Make it a task' },
        ask: {
          de: 'Mach aus der Antwort eine *Aufgabe*.',
          en: 'Turn the answer into a *task*.',
        },
        hints: [
          {
            where: {
              de: `Trag kurz ein, was zu tun ist. Dann „${t('create.taskCreate')}“.`,
              en: `Say briefly what is to be done. Then “${t('create.taskCreate')}”.`,
            },
            at: byRole('button', t('create.taskCreate')),
          },
          {
            where: {
              de: 'In der Leiste über der Antwort: das Aufgaben-Zeichen.',
              en: 'In the bar above the answer: the task sign.',
            },
            at: MAKE_TASK,
          },
          {
            where: {
              de: 'Fahr mit der Maus auf die Antwort der Betreuung.',
              en: 'Move the mouse over the answer from Betreuung.',
            },
            at: answer,
          },
        ],
        steps: taskOfMessage(tools, answer, {
          de: 'Unterlagen für die Schulung, bis Mittwoch',
          en: 'Documents for the training, by Wednesday',
        }),
        ends: [
          {
            when: { holds: ({ store }) => ownTask(store) !== undefined },
            say: {
              de: 'Gefragt, beantwortet, festgehalten. *Nichts geht unter.*',
              en: 'Asked, answered, written down. *Nothing gets lost.*',
            },
          },
        ],
      },
    ];
  },
};

/** A second request, about the same customer: this time a no is as good. */
export const DECIDE_YOURSELF: Practice = {
  handOver: {
    de: 'Jetzt du. Da kommt schon die *nächste Anfrage*.',
    en: 'Your turn. The *next request* is just coming in.',
  },
  coach: 'right',
  prepare: () => [
    open(ROUTES.channel, CHANNEL_COMPOSER),
    call(({ store }) => assistantAsksAgain(store), { label: 'Kira asks' }),
    waitFor({ target: byHref(ROUTES.ownRequest), idle: true }),
  ],
  tasks: (tools) => {
    const details = byHref(ROUTES.ownRequest);
    const values = byData('request-part', 'values');
    return [
      {
        id: 'oeffnen',
        name: { de: 'Öffnen', en: 'Open' },
        ask: {
          de: '*Öffne* die neue Anfrage.',
          en: '*Open* the new request.',
        },
        hints: [
          {
            where: {
              de: `Auf der untersten Karte, bei „${tools.context.t('agentRequests.details')}“.`,
              en: `On the last card, at “${tools.context.t('agentRequests.details')}”.`,
            },
            at: details,
          },
        ],
        steps: [click(details, { label: 'open the request' })],
        ends: [
          {
            when: { holds: ({ route }) => route() === ROUTES.ownRequest },
            say: { de: 'Genau, das ist sie.', en: 'That is the one.' },
          },
        ],
      },
      {
        id: 'entscheiden',
        name: { de: 'Lesen und entscheiden', en: 'Read and decide' },
        ask: {
          de: 'Lies es in Ruhe durch. *Ja oder Nein?*',
          en: 'Read it at your own pace. *Yes or no?*',
        },
        hints: [
          {
            where: {
              de: 'Schau auf die drei Angaben. Dann auf die Knöpfe darunter.',
              en: 'Look at the three facts. Then at the buttons below.',
            },
            at: values,
          },
        ],
        ends: [
          {
            when: { holds: ({ store }) => ownDecision(store) === 'approved' },
            say: {
              de: 'Freigegeben. *Genau das* sage ich zu, sonst nichts.',
              en: 'Approved. I commit to *exactly that*, nothing else.',
            },
          },
          {
            when: { holds: ({ store }) => ownDecision(store) === 'declined' },
            say: {
              de: 'Abgelehnt. Es bleibt bei *drei Filialen*.',
              en: 'Declined. It stays at *three branches*.',
            },
          },
          {
            when: {
              early: {
                holds: ({ store }) => ownDecision(store) !== undefined,
              },
            },
            say: {
              de: 'Geht auch gleich auf der Karte. *Die Details stehen dahinter.*',
              en: 'The card will do, too. *The details are on its page.*',
            },
          },
        ],
      },
    ];
  },
};

/** After the call: whose turn it is. */
export const ASK_WHOSE_TURN: Practice = {
  handOver: {
    de: 'Jetzt du. *Wer macht was* nach dem Anruf?',
    en: 'Your turn. *Who does what* after the call?',
  },
  card: {
    de: 'Frag im Kanal, wer was macht.',
    en: 'Ask in the channel who does what.',
  },
  coach: 'right',
  prepare: () => [
    open(ROUTES.channel, CHANNEL_COMPOSER),
    call(({ store }) => beginOwnTry(store, ASK_ASSISTANT), {
      label: 'the own try begins',
    }),
  ],
  tasks: (tools) => {
    const question = {
      de: 'Kira, wer ist jetzt dran?',
      en: 'Kira, whose turn is it now?',
    };
    return [
      {
        id: 'fragen',
        name: { de: 'Im Kanal fragen', en: 'Ask in the channel' },
        ask: {
          de: 'Frag mich im Kanal, *wer jetzt dran ist*.',
          en: 'Ask me in the channel *whose turn it is*.',
        },
        hints: [
          {
            when: { holds: () => ownQuestionMissed('person') },
            where: {
              de: `Frag mich selbst, ohne @: „${question.de}“`,
              en: `Ask me myself, without @: “${question.en}”`,
            },
            at: CHANNEL_COMPOSER,
          },
          {
            where: {
              de: `Schreib unten: „${question.de}“ Dann Enter.`,
              en: `Write below: “${question.en}” Then press Enter.`,
            },
            at: CHANNEL_COMPOSER,
          },
        ],
        steps: [
          type(tools.text(question), {
            target: CHANNEL_COMPOSER,
            clear: true,
            label: 'write the question',
          }),
          press('Enter', { label: 'send the question' }),
        ],
        ends: [
          {
            when: {
              shows: shows(tools, {
                de: 'Filialliste, bis Freitag',
                en: 'branch list, by Friday',
              }),
            },
            say: {
              de: 'Drei Namen, drei Aufgaben. *Das sehen jetzt alle.*',
              en: 'Three names, three tasks. *Now everyone sees it.*',
            },
          },
        ],
      },
    ];
  },
};

/** A branch asks, and the answer names its source. */
export const ASK_LIKE_A_BRANCH: Practice = {
  handOver: {
    de: 'Jetzt du. Frag mich wie jemand *in der Filiale*.',
    en: 'Your turn. Ask me like someone *in a branch*.',
  },
  card: {
    de: 'Frag mich etwas. Du siehst auch, wo es steht.',
    en: 'Ask me something. You also see where it says so.',
  },
  coach: 'right',
  prepare: () => openAlone(ASSISTANT_ROUTE, ASSISTANT),
  tasks: (tools) => {
    const question = {
      de: 'Darf das Mahlwerk nass werden?',
      en: 'May the grinder get wet?',
    };
    const source = byRole(
      'link',
      tools.text({
        de: 'Kaffeemühle reinigen',
        en: 'Cleaning the coffee grinder',
      }),
      { contains: true }
    );
    return [
      {
        id: 'fragen',
        name: { de: 'Fragen', en: 'Ask' },
        ask: {
          de: 'Frag mich, ob das Mahlwerk *nass werden darf*.',
          en: 'Ask me whether the grinder *may get wet*.',
        },
        hints: [
          {
            where: {
              de: `Schreib ins Feld: „${question.de}“ Dann Enter.`,
              en: `Write in the field: “${question.en}” Then press Enter.`,
            },
            at: ASSISTANT,
          },
        ],
        steps: ask(tools.text(question)),
        ends: [
          {
            when: {
              shows: shows(tools, {
                de: 'nur mit dem Pinsel',
                en: 'only with the brush',
              }),
            },
            say: {
              de: 'Eine klare Antwort. *Und woher weiß ich das?*',
              en: 'A clear answer. *And how do I know?*',
            },
          },
        ],
      },
      {
        id: 'quelle',
        name: { de: 'Quelle ansehen', en: 'See the source' },
        ask: {
          de: 'Schau nach, *wo das steht*.',
          en: 'See *where it says so*.',
        },
        hints: [
          {
            where: {
              de: 'Die Anleitung steht unter meiner Antwort.',
              en: 'The guide is below my answer.',
            },
            at: source,
          },
        ],
        steps: [click(source, { label: 'open the source' })],
        ends: [
          {
            when: { holds: onScreen(ROUTES.guide) },
            say: {
              de: 'Jede Antwort hat *ihre Quelle*. Du kannst nachlesen.',
              en: 'Every answer has *its source*. You can look it up.',
            },
          },
        ],
      },
    ];
  },
};

/** The next item of the list is done, too. */
export const TICK_THE_NEXT: Practice = {
  handOver: {
    de: 'Jetzt du. Die *Tablets* sind geprüft, sagt die Technik.',
    en: 'Your turn. The *tablets* are checked, says the technical team.',
  },
  card: {
    de: 'Hak ab, was fertig ist. Der Rest bleibt sichtbar offen.',
    en: 'Tick off what is done. The rest stays open for all to see.',
  },
  coach: 'right',
  prepare: (tools) => [
    call(({ store }) => tabletsAreChecked(store), {
      label: 'the tablets are checked',
    }),
    open(
      ROUTES.start,
      shows(tools, {
        de: 'Die drei Tablets sind geprüft',
        en: 'The three tablets are checked',
      })
    ),
  ],
  tasks: () => {
    const before = [
      /Was Kira darf|What Kira may/,
      /Anleitung für|Instructions for/,
      /Filialliste|Branch list/,
    ].map((name) => byRole('checkbox', name));
    const tablets = byRole('checkbox', /älteste Tablets|oldest tablets/);
    const contacts = byRole('checkbox', /Ansprechperson|Contact for each/);
    const done = [...before, tablets];
    return [
      {
        id: 'abhaken',
        name: { de: 'Abhaken', en: 'Tick it off' },
        ask: {
          de: 'Die *Tablets* sind geprüft. *Hak ab*, was fertig ist.',
          en: 'The *tablets* are checked. *Tick off* what is done.',
        },
        hints: [
          {
            when: { holds: isTicked(contacts, true) },
            where: {
              de: 'Die Ansprechpersonen fehlen noch. Nimm den Haken wieder weg.',
              en: 'The contacts are still missing. Take that tick away again.',
            },
            at: contacts,
          },
          ...before.map((item) => ({
            when: { holds: isTicked(item, false) },
            where: {
              de: 'Das war schon fertig. Setz den Haken wieder.',
              en: 'That was done already. Tick it again.',
            },
            at: item,
          })),
          {
            where: {
              de: 'Der vierte Punkt: „Drei älteste Tablets prüfen“.',
              en: 'The fourth point: “Check the three oldest tablets”.',
            },
            at: tablets,
          },
        ],
        steps: [
          click(contacts, {
            label: 'take the tick away',
            when: isTicked(contacts, true),
          }),
          ...done.map((item) =>
            click(item, { label: 'tick the item', when: isTicked(item, false) })
          ),
        ],
        ends: [
          {
            when: {
              holds: (screen) =>
                done.every((item) => isTicked(item, true)(screen)) &&
                isTicked(contacts, false)(screen),
            },
            say: {
              de: 'Vier von fünf. *Nur die Ansprechpersonen fehlen noch.*',
              en: 'Four of five. *Only the contacts are still missing.*',
            },
          },
        ],
      },
    ];
  },
};

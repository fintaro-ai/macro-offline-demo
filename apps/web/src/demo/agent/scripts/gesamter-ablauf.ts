/**
 * Chapter "Der ganze Ablauf": the house AI (Kira, Fintaro or the brand's
 * own) plays one customer's whole way through the app, from the booking to
 * the won deal. A prospect books an intro call on the booking link, the AI
 * writes to her, makes the offer from the team's template, shares it with
 * sales and mails it, sends the order form for signature, and closes the
 * deal in the pipeline. The customer answers and signs on her own, as the
 * simulated counterpart of the demo world does (`handlers/email/scripted.ts`,
 * `handlers/contracts/counterpart.ts`); the countersignature stays with the
 * person watching.
 *
 * Every step is one a visitor can take by hand in the same screens. A
 * replay creates nothing twice: the booking, the mails, the offer and the
 * sent contract are looked for first and shown when an earlier run left
 * them.
 */
import { packetStatus } from '@app/features/contracts/core/status';
import { bookingsTable } from '../../handlers/calendar-contacts-crm/scheduling/model';
import { packetsTable } from '../../handlers/contracts/model';
import { offerAnswerLine } from '../../handlers/email/scripted';
import { handleDemoRequest } from '../../runtime/router';
import { DOC_KEYS_KV } from '../../seed/documents-editors/rows';
import type { DemoCompanyRow } from '../../seed/world';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  assert,
  call,
  click,
  explainSteps,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData, byRole, byText } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { openArea } from './areas';
import {
  dealRow,
  dealTableSteps,
  openPipelineSteps,
  pickStageSteps,
  stageCell,
} from './crm';
import { appendLineSteps, documentNamed } from './dokument-steps';
import {
  backToMailListSteps,
  euro,
  personaOf,
  personaSay,
} from './fintaro-steps';
import {
  findCompanyByKey,
  findCompanyThread,
  type MailThread,
  openThreadSteps,
  replySteps,
  threadAnswered,
} from './mail-steps';
import { replayOf } from './replay';
import {
  openDocumentSteps,
  shareableDocuments,
  shareWithChannelSteps,
} from './share-steps';

/** The customer the whole process is played with (`seed/world.ts`). */
export const PROCESS_COMPANY = 'steinbauer';

/** The booking link's intro call on Lena's own page (`seed/calendar-contacts-crm/scheduling.ts`). */
const PROFILE_ID = ids.uuid('scheduling-profile:lena');
const EVENT_ID = ids.uuid('scheduling-event:intro');

/** One booking per world: a replay finds it under the same request. */
const REQUEST_ID = 'gesamter-ablauf:steinbauer';
export const PROCESS_BOOKING_ID = ids.uuid(`booking-request:${REQUEST_ID}`);
/** The confirmation thread and the follow-up the booking makes (`booking-effects.ts`). */
export const PROCESS_CONFIRMATION_ID = ids.uuid(
  `email-thread:booking:${PROCESS_BOOKING_ID}`
);
export const PROCESS_FOLLOW_UP_ID = ids.uuid(
  `task:booking-follow-up:${PROCESS_BOOKING_ID}`
);

/** The guest books in the company's time zone. */
const GUEST_TIME_ZONE = 'Europe/Vienna';
/** How many days ahead the guest looks for a free slot. */
const LOOK_AHEAD_DAYS = 14;

/**
 * The sales team's neutral offer template (`seed/documents-editors/catalog.ts`):
 * no customer and no deal figures, it ends on "Ihr Angebot" / "Your offer",
 * under which the copy gets the customer's line.
 */
export const OFFER_TEMPLATE_KEY = 'angebot-vorlage';
/** The channel the offer is shared with, as either world names it. */
const SALES_CHANNEL = { de: 'vertrieb', en: 'sales' };

/** How long the customer may take to answer or sign before the run goes on. */
const CUSTOMER_WAIT_MS = 45_000;

const MAIN = byData('view-shell-main');

async function demoJson<T>(
  path: string,
  init?: { method: string; body: unknown }
): Promise<{ status: number; body: T }> {
  const response = await handleDemoRequest(
    new Request(`https://demo.invalid${path}`, {
      method: init?.method ?? 'GET',
      headers: init ? { 'content-type': 'application/json' } : undefined,
      body: init ? JSON.stringify(init.body) : undefined,
    })
  );
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : {}) as T,
  };
}

/** The calendar day of `at` where the guest is, as `YYYY-MM-DD`. */
function guestDay(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: GUEST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/**
 * The prospect books the intro call on the public booking page, as a guest
 * would from her own browser: the first free slot from tomorrow on. The
 * booking route sends the confirmation, adds her to the CRM and makes the
 * follow-up task, and tells the open views to read again. Booked once per
 * world; false when no slot was free.
 */
export async function bookAsProspect(
  store: DemoStore,
  company: DemoCompanyRow,
  now: Date
): Promise<boolean> {
  if (bookingsTable(store).get(PROCESS_BOOKING_ID)) return true;
  const contact = company.contacts[0];
  if (!contact) return false;
  const base = `/calendar/scheduling/public/${PROFILE_ID}/${EVENT_ID}`;
  for (let ahead = 1; ahead <= LOOK_AHEAD_DAYS; ahead++) {
    const day = guestDay(new Date(now.getTime() + ahead * 86_400_000));
    const slots = await demoJson<{ slots?: { startsAt: string }[] }>(
      `${base}/slots?date=${day}&timeZone=${encodeURIComponent(GUEST_TIME_ZONE)}`
    );
    const slot = slots.body.slots?.[0];
    if (!slot) continue;
    const booked = await demoJson(`${base}/book`, {
      method: 'POST',
      body: {
        name: contact.name,
        email: contact.email,
        startsAt: slot.startsAt,
        timeZone: GUEST_TIME_ZONE,
        requestId: REQUEST_ID,
        answers: {},
      },
    });
    if (booked.status === 200) return true;
  }
  return false;
}

/** The team's offer template, unless a visitor deleted it. */
export function offerTemplate(
  context: ScriptContext
): { id: string; name: string } | undefined {
  const keys = context.store.world.kv[DOC_KEYS_KV] as
    | Record<string, string>
    | undefined;
  const id = keys?.[OFFER_TEMPLATE_KEY];
  if (!id) return undefined;
  return shareableDocuments(context).find((row) => row.id === id);
}

/**
 * The offer for the customer: a copy of the team's template under its own
 * name, made once per world (a replay finds it by its name). Returns the
 * copy, or undefined when the template is gone.
 */
export async function offerFromTemplate(
  context: ScriptContext,
  name: string
): Promise<{ id: string; name: string } | undefined> {
  const existing = documentNamed(context, name);
  if (existing) return existing;
  const template = offerTemplate(context);
  if (!template) return undefined;
  const copied = await demoJson<{
    data?: { documentMetadata?: { documentId?: string; id?: string } };
  }>(`/dss/documents/${template.id}/copy`, {
    method: 'POST',
    body: { documentName: name },
  });
  if (copied.status !== 200) return undefined;
  return documentNamed(context, name);
}

/** The order form drafted for the customer (`seed/contracts.ts`). */
function orderForm(context: ScriptContext, company: DemoCompanyRow) {
  const short = company.name.split(' ').at(1) ?? company.name;
  return packetsTable(context.store)
    .list()
    .find((row) => row.packet.title.includes(short));
}

/** Whether the order form has left the draft state (an earlier run sent it). */
function orderFormSent(context: ScriptContext, company: DemoCompanyRow) {
  const row = orderForm(context, company);
  if (!row) return false;
  return packetStatus(row.packet, context.now().toISOString()) !== 'draft';
}

/** Words of the process in the world's language. */
function processWords(context: ScriptContext, company: DemoCompanyRow) {
  const customer = company.contacts[0]?.name ?? company.name;
  const price = euro(context, company.pipelineValueEur ?? 0);
  return {
    customer,
    firstName: customer.split(' ')[0] ?? customer,
    price,
    offerName: context.worldT('demo.wholeFlowOfferName', {
      company: company.name,
    }),
    channel: context.text(SALES_CHANNEL),
    won: context.text({ de: 'Gewonnen', en: 'Won' }),
  };
}

function bookScene(
  context: ScriptContext,
  company: DemoCompanyRow,
  words: ReturnType<typeof processWords>
): AgentScene {
  const { t } = context;
  const persona = personaOf(context);
  // The confirmation's subject names the guest ("… mit Monika Steinbauer –
  // …"); her own thread's rows show her only as the sender.
  const confirmation: MailThread = {
    id: PROCESS_CONFIRMATION_ID,
    subject: context.text({
      de: `mit ${words.customer}`,
      en: `with ${words.customer}`,
    }),
    sender: '',
  };
  const booked = replayOf((screen) =>
    Boolean(bookingsTable(screen.store).get(PROCESS_BOOKING_ID))
  );
  return scene('book', t('demo.wholeFlowSceneBook'), [
    personaSay(context, 'greeting'),
    say(t('demo.wholeFlowIntro', { name: persona.name })),
    ...openArea(context, 'mail'),
    ...backToMailListSteps(context),
    booked.look,
    ...booked.first([
      say(
        t('demo.wholeFlowBooking', {
          customer: words.customer,
          company: company.name,
        })
      ),
      call(
        async (screen) => {
          const done = await bookAsProspect(
            screen.store,
            company,
            screen.now()
          );
          if (!done) throw new Error('no free slot on the booking link');
        },
        { label: 'the prospect books the intro call', timeoutMs: 20_000 }
      ),
      waitFor({ idle: true, label: 'the confirmation has arrived' }),
    ]),
    ...booked.again([say(t('demo.wholeFlowBookedAgain'))]),
    ...openThreadSteps(context, confirmation),
    moveTo(byText(words.customer, { contains: true, within: MAIN }), {
      label: 'point at the confirmation',
      onFail: 'skip',
    }),
    say(t('demo.wholeFlowBooked')),
    recap(t('demo.wholeFlowRecapBooked', { customer: words.customer })),
  ]);
}

function writeScene(
  context: ScriptContext,
  thread: MailThread,
  words: ReturnType<typeof processWords>
): AgentScene {
  const { t, worldT } = context;
  const paragraphs = [
    worldT('demo.wholeFlowMailGreeting', { customer: words.customer }),
    worldT('demo.wholeFlowMailThanks'),
  ];
  const second = paragraphs[1] ?? '';
  const written = replayOf((screen) =>
    threadAnswered(screen, thread.id, second)
  );
  return scene('write', t('demo.wholeFlowSceneWrite'), [
    navigate('/mail'),
    ...backToMailListSteps(context),
    written.look,
    ...written.first([
      say(t('demo.wholeFlowWrite', { customer: words.customer })),
      ...openThreadSteps(context, thread),
      ...explainSteps(replySteps(context, paragraphs), {
        send: t('demo.wholeFlowCalloutSend', { customer: words.firstName }),
      }),
    ]),
    ...written.again([
      ...openThreadSteps(context, thread),
      say(t('demo.wholeFlowWriteAgain')),
    ]),
    say(t('demo.wholeFlowWritten', { customer: words.customer })),
    recap(t('demo.wholeFlowRecapWritten', { customer: words.customer })),
  ]);
}

function offerScene(
  context: ScriptContext,
  company: DemoCompanyRow,
  thread: MailThread,
  words: ReturnType<typeof processWords>
): AgentScene {
  const { t, worldT } = context;
  let offer: { id: string; name: string } | undefined;
  const line = worldT('demo.wholeFlowOfferDocLine', {
    company: company.name,
    price: words.price,
  });
  const mail = [
    worldT('demo.wholeFlowMailGreeting', { customer: words.customer }),
    worldT('demo.wholeFlowOfferMail', {
      price: words.price,
      document: words.offerName,
    }),
  ];
  const mailed = mail[1] ?? '';
  const made = replayOf((screen) =>
    Boolean(documentNamed(screen, words.offerName))
  );
  const sent = replayOf((screen) => threadAnswered(screen, thread.id, mailed));

  /** The offer's own steps, chosen once the copy exists. */
  const inOffer = (
    steps: (document: { id: string; name: string }) => AgentStep[]
  ) =>
    call(
      async (screen) => {
        if (!offer) throw new Error('the offer document is missing');
        for (const step of steps(offer)) await screen.perform(step);
      },
      { label: 'work on the offer', timeoutMs: 120_000 }
    );

  return scene('offer', t('demo.wholeFlowSceneOffer'), [
    made.look,
    ...made.first([say(t('demo.wholeFlowOffer', { company: company.name }))]),
    ...made.again([say(t('demo.wholeFlowOfferAgain'))]),
    call(
      async (screen) => {
        offer = await offerFromTemplate(screen, words.offerName);
        if (!offer) throw new Error('the offer template is gone');
      },
      { label: 'copy the offer template' }
    ),
    inOffer((document) => [
      ...openDocumentSteps(document),
      ...made.first([
        say(t('demo.wholeFlowOfferLine', { company: company.name })),
        ...appendLineSteps(line),
        ...explainSteps(
          shareWithChannelSteps(words.channel, {
            share: say(
              t('demo.wholeFlowOfferShare', { channel: words.channel })
            ),
          }),
          {
            'open Share': t('demo.agentCalloutShareOpen'),
            share: t('demo.agentCalloutShareSend'),
          }
        ),
      ]),
    ]),
    navigate('/mail'),
    ...backToMailListSteps(context),
    sent.look,
    ...sent.first([
      say(t('demo.wholeFlowOfferMailSay', { customer: words.customer })),
      ...openThreadSteps(context, thread),
      ...replySteps(context, mail),
    ]),
    ...sent.again([
      ...openThreadSteps(context, thread),
      say(t('demo.wholeFlowWriteAgain')),
    ]),
    recap(t('demo.wholeFlowRecapOffer', { channel: words.channel })),
  ]);
}

function contractScene(
  context: ScriptContext,
  company: DemoCompanyRow,
  thread: MailThread,
  words: ReturnType<typeof processWords>
): AgentScene {
  const { t } = context;
  const packet = orderForm(context, company);
  const title = packet?.packet.title ?? company.name;
  const pane = byRole('region', t('contracts.packetPane', { title }));
  const answer = byText(offerAnswerLine(context.locale), { contains: true });
  const sentBefore = replayOf((screen) => orderFormSent(screen, company));

  return scene('contract', t('demo.wholeFlowSceneContract'), [
    // The customer's answer to the offer asks for the contract.
    navigate(`/mail/${thread.id}`),
    say(t('demo.wholeFlowWaitReply', { customer: words.customer })),
    waitFor({
      target: answer,
      timeoutMs: CUSTOMER_WAIT_MS,
      label: 'the customer asks for the contract',
      onFail: 'skip',
    }),
    moveTo(answer, { label: 'point at the answer', onFail: 'skip' }),
    say(t('demo.wholeFlowReplied', { customer: words.customer })),
    navigate('/contracts'),
    waitFor({ idle: true, label: 'Contracts has loaded' }),
    sentBefore.look,
    click(byRole('button', title, { contains: true }), {
      label: 'open the order form',
    }),
    waitFor({ target: pane, idle: true, label: 'the packet is open' }),
    ...sentBefore.first([
      say(t('demo.wholeFlowContract', { company: company.name })),
      ...explainSteps(
        [
          click(
            byRole('button', t('contracts.continuePlacing'), { within: pane }),
            {
              label: 'place fields',
            }
          ),
          click(byRole('button', t('contracts.reviewAndSend')), {
            label: 'review and send',
          }),
          click(
            byRole('button', t('contracts.sendTo', { name: words.firstName }), {
              within: byRole('article', t('contracts.reviewTitle')),
            }),
            { label: 'send for signature' }
          ),
        ],
        {
          'place fields': t('demo.wholeFlowCalloutPlaceFields'),
          'send for signature': t('demo.wholeFlowCalloutSend', {
            customer: words.firstName,
          }),
        }
      ),
      waitFor({ target: pane, idle: true, label: 'the packet is out' }),
      say(t('demo.wholeFlowContractSent', { customer: words.customer })),
    ]),
    ...sentBefore.again([say(t('demo.wholeFlowContractAgain'))]),
    // The counterpart signs a short while after the link went out.
    waitFor({
      target: byText(t('contracts.statusPartiallySigned'), { within: pane }),
      timeoutMs: CUSTOMER_WAIT_MS,
      label: 'the customer has signed',
      onFail: 'skip',
    }),
    say(t('demo.wholeFlowContractSigned', { customer: words.customer })),
    recap(t('demo.wholeFlowRecapContract', { customer: words.customer })),
  ]);
}

function pipelineScene(
  context: ScriptContext,
  company: DemoCompanyRow,
  words: ReturnType<typeof processWords>
): AgentScene {
  const { t } = context;
  const won = () => words.won;
  const alreadyWon = replayOf((screen) =>
    Boolean(screen.find(stageCell(company.name, words.won)))
  );
  const followUp = byText(words.customer, {
    within: byRole('grid'),
    contains: true,
  });
  return scene('pipeline', t('demo.wholeFlowScenePipeline'), [
    ...openPipelineSteps(context),
    ...dealTableSteps(context, company.name),
    alreadyWon.look,
    moveTo(dealRow(company.name)),
    say(
      t('demo.wholeFlowPipeline', { company: company.name, stage: words.won })
    ),
    ...alreadyWon.first(
      explainSteps(pickStageSteps(company.name, won), {
        [`open the stage of ${company.name}`]: t('demo.wholeFlowCalloutStage'),
      })
    ),
    highlight(dealRow(company.name)),
    recap(t('demo.wholeFlowRecapWon', { company: company.name })),
    ...openArea(context, 'tasks'),
    waitFor({ idle: true, label: 'the task list' }),
    moveTo(followUp, { label: 'point at the follow-up', onFail: 'skip' }),
    say(t('demo.wholeFlowTask')),
  ]);
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const company = findCompanyByKey(context, PROCESS_COMPANY);
  const thread = company && findCompanyThread(context, company.id);
  if (!company || !thread) return [];
  const words = processWords(context, company);

  return [
    bookScene(context, company, words),
    writeScene(context, thread, words),
    offerScene(context, company, thread, words),
    contractScene(context, company, thread, words),
    pipelineScene(context, company, words),
    scene('recap', t('demo.wholeFlowSceneRecap'), [
      assert({
        check: (screen) =>
          Boolean(bookingsTable(screen.store).get(PROCESS_BOOKING_ID)) ||
          'the booking is missing',
        message: 'the booking of the whole process',
      }),
      say(t('demo.wholeFlowDone')),
      personaSay(context, 'done'),
    ]),
  ];
}

export const WHOLE_PROCESS_CHAPTER: AgentChapter = {
  id: 'gesamter-ablauf',
  titleKey: 'demo.wholeFlowChapterTitle',
  summaryKey: 'demo.wholeFlowChapterSummary',
  // Mail replies, Place fields and the pipeline's table are the desktop's
  // screens (see the Fintaro and CRM chapters it shares steps with).
  touch: false,
  // It goes over areas the tour shows one by one: played on request.
  inTour: false,
  names: [
    'gesamter ablauf',
    'ganzer ablauf',
    'ganze ablauf',
    'whole process',
    'end to end',
    'prozess*',
    'process',
  ],
  build,
};

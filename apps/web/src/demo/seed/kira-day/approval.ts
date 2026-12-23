/**
 * The example day's one decision: the roastery wants to start with three
 * branches, and the house AI asks before it says yes in the reply. The card
 * waits in the customer's channel; its picture is what goes into the reply
 * (`assets/documents-editors/freigabe-steinbauer.<locale>.png`).
 */
import {
  type ActivityRow,
  type AgentApprovalRow,
  COMMS_TABLES,
  callAgentUserId,
} from '../../handlers/channels-calls-notifications/model';
import type { DemoStaticFileRow } from '../../handlers/documents-editors/files/static-file';
import { DOCS_TABLES } from '../../handlers/documents-editors/model';
import type { DemoRow, DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import type { DemoText } from '../world';

/** The code the card (with the demo tools) and the SyncLogin page show. */
export const KIRA_DAY_CODE = '4C7E · 91B2';
const OWN_CODE = '7A3D · 52F8';

/** The draft's open point (`threads.ts`), and what either answer puts there. */
export const DAY_APPROVAL_OPEN: DemoText = {
  de: '[offen, wartet auf Freigabe]',
  en: '[open, waiting for approval]',
};
export const DAY_APPROVAL_ANSWER: DemoText = {
  de: 'Ja, gern. Wir starten mit drei Filialen, die übrigen fünf folgen danach.',
  en: 'Yes, gladly. We start with three branches, the other five follow after that.',
};
export const DAY_APPROVAL_DECLINED: DemoText = {
  de: 'Das kläre ich noch. Ich melde mich vor eurem Treffen am Freitag.',
  en: 'I am still looking into that. I will get back to you before your meeting on Friday.',
};

/** What the technical team answered, for the draft's other open point. */
export const DAY_TABLETS = {
  open: {
    de: '[offen, Antwort der Technik folgt]',
    en: '[open, the technical answer follows]',
  },
  answer: {
    de: 'Ja, mit einem aktuellen Browser. Eure drei ältesten Geräte prüfen wir bis Montag.',
    en: 'Yes, with an up-to-date browser. We will check your three oldest devices by Monday.',
  },
} satisfies Record<string, DemoText>;

const PICTURE = { asset: 'freigabe-steinbauer', width: 1664, height: 640 };

function addRow(world: DemoWorld, table: string, row: DemoRow): void {
  world.tables[table] ??= {};
  world.tables[table][row.id] = row;
}

/** The seed key of the request's entry in the channel's timeline. */
export const DAY_ACTIVITY = 'channel-activity:steinbauer-start';

/** The day's approval, by a stable id. */
export function dayApprovalId(ids: DemoSeedContext['ids']): string {
  return ids.uuid('agent-approval:steinbauer-start');
}

/** The customer's mail, as a link in a message. */
function mailMention(
  threadId: string,
  text: (choice: DemoText) => string
): string {
  const mention = {
    documentId: threadId,
    blockName: 'email',
    documentName: text({
      de: 'Drei Fragen zum Umstieg unserer acht Filialen',
      en: 'Three questions about moving our eight branches',
    }),
  };
  return `<m-document-mention>${JSON.stringify(mention)}</m-document-mention>`;
}

/** The request a tutorial asks its viewer to answer alone, by a stable id. */
export function ownApprovalId(ids: DemoSeedContext['ids']): string {
  return ids.uuid('agent-approval:steinbauer-all-branches');
}

/**
 * The same customer wants more than was agreed: a request where both answers
 * are right, and which has to be read to be answered. It builds on the first
 * one's approval, whose answer is in the draft by then.
 */
export function ownApproval(
  first: AgentApprovalRow,
  ids: DemoSeedContext['ids'],
  text: (choice: DemoText) => string
): AgentApprovalRow {
  const threadId = ids.uuid('email-thread:steinbauer-upgrade');
  const mail = mailMention(threadId, text);
  return {
    ...first,
    id: ownApprovalId(ids),
    purpose: text({
      de: 'Die Rösterei möchte jetzt doch mit allen 8 Filialen anfangen. Darf ich das so zusagen?',
      en: 'The roastery now wants to start with all 8 branches after all. May I say yes to that?',
    }),
    details: {
      ...first.details,
      values: [
        {
          label: text({
            de: 'Filialen zum Start',
            en: 'Branches at the start',
          }),
          value: text({ de: '8 statt 3', en: '8 instead of 3' }),
        },
        {
          label: text({ de: 'Schulung', en: 'Training' }),
          value: text({
            de: 'für 3 Filialen vorbereitet',
            en: 'prepared for 3 branches',
          }),
        },
        {
          label: text({ de: 'Tablets', en: 'Tablets' }),
          value: text({
            de: '3 ältere noch nicht geprüft',
            en: '3 older ones not checked yet',
          }),
        },
      ],
      code: OWN_CODE,
    },
    followUp: {
      approved: text({ de: 'Danke!', en: 'Thank you!' }),
      declined: text({
        de: 'Gut, es bleibt bei drei Filialen.',
        en: 'All right, it stays at three branches.',
      }),
      draft: {
        threadId,
        open: text(DAY_APPROVAL_ANSWER),
        answer: text({
          de: 'Ja, gern. Wir starten mit allen acht Filialen.',
          en: 'Yes, gladly. We start with all eight branches.',
        }),
        declined: text(DAY_APPROVAL_ANSWER),
        approvedNote: text({
          de: `Im Entwurf stehen jetzt alle acht Filialen: ${mail}`,
          en: `The draft now says all eight branches: ${mail}`,
        }),
        declinedNote: text({
          de: `So steht es auch im Entwurf: ${mail}`,
          en: `That is what the draft says, too: ${mail}`,
        }),
      },
    },
  };
}

/** Writes the request, its card in the channel and the card's picture. */
export function seedDayApproval(
  world: DemoWorld,
  ctx: DemoSeedContext,
  channelKey: string
): void {
  const personaId = ctx.pack.houseAi?.personaId;
  const viewer = ctx.people[0]?.userId;
  if (!personaId || !viewer) return;
  const agentUserId = callAgentUserId(personaId);
  const channelId = ctx.ids.uuid(`channel:${channelKey}`);
  const threadId = ctx.ids.uuid('email-thread:steinbauer-upgrade');
  const createdAt = ctx.at({ minutes: -11 });
  const expiresAt = ctx.at({ hours: 20 });
  const mail = mailMention(threadId, ctx.text);

  const row: AgentApprovalRow = {
    id: dayApprovalId(ctx.ids),
    channelId,
    agentUserId,
    purpose: ctx.text({
      de: 'Die Rösterei möchte mit 3 statt 8 Filialen anfangen. Darf ich das so zusagen?',
      en: 'The roastery wants to start with 3 branches instead of 8. May I say yes to that?',
    }),
    addressedTo: [viewer],
    status: 'open',
    createdAt,
    expiresAt,
    answeredBy: null,
    answeredAt: null,
    windowMinutes: null,
    details: {
      service: ctx.text({ de: 'E-Mail', en: 'Email' }),
      operation: ctx.text({
        de: 'Zusage in die Antwort schreiben',
        en: 'Write the commitment into the reply',
      }),
      operationId: 'mail.draft.update@1',
      action: 'change',
      effect: ctx.text({
        de: 'Ändern: trägt die Zusage in den Entwurf an die Kundin ein. Abschicken müssen Sie selbst.',
        en: 'Change: puts the commitment into the draft to the customer. You send it yourself.',
      }),
      risk: 'medium',
      target: ctx.text({
        de: 'Antwort an Rösterei Steinbauer',
        en: 'Reply to Rösterei Steinbauer',
      }),
      values: [
        {
          label: ctx.text({
            de: 'Filialen zum Start',
            en: 'Branches at the start',
          }),
          value: ctx.text({ de: '3 statt 8', en: '3 instead of 8' }),
        },
        {
          label: ctx.text({ de: 'Übrige Filialen', en: 'Other branches' }),
          value: ctx.text({ de: '5, danach', en: '5, after that' }),
        },
        {
          label: ctx.text({
            de: 'Unterlagen, Schulung',
            en: 'Documents, training',
          }),
          value: ctx.text({ de: 'unverändert', en: 'unchanged' }),
        },
      ],
      code: KIRA_DAY_CODE,
    },
    followUp: {
      approved: ctx.text({ de: 'Danke!', en: 'Thank you!' }),
      declined: ctx.text({
        de: 'Gut, ich sage nichts zu.',
        en: 'All right, I will not commit to anything.',
      }),
      draft: {
        threadId,
        open: ctx.text(DAY_APPROVAL_OPEN),
        answer: ctx.text(DAY_APPROVAL_ANSWER),
        declined: ctx.text(DAY_APPROVAL_DECLINED),
        known: [
          {
            open: ctx.text(DAY_TABLETS.open),
            answer: ctx.text(DAY_TABLETS.answer),
          },
        ],
        approvedNote: ctx.text({
          de: `Punkt 2 und 3 stehen jetzt im Entwurf. Abschicken kannst du ihn selbst: ${mail}`,
          en: `Points 2 and 3 are now in the draft. You can send it yourself: ${mail}`,
        }),
        declinedNote: ctx.text({
          de: `Unter Punkt 3 steht jetzt, dass du dich vor Freitag meldest: ${mail}`,
          en: `Point 3 now says that you will get back to her before Friday: ${mail}`,
        }),
      },
    },
  };
  addRow(world, COMMS_TABLES.agentApprovals, row);

  const picture: DemoStaticFileRow = {
    id: ctx.ids.uuid('static-file:freigabe-steinbauer'),
    fileName: `${PICTURE.asset}.png`,
    contentType: 'image/png',
    size: 0,
    owner: agentUserId,
    createdAt,
    asset: PICTURE.asset,
  };
  addRow(world, DOCS_TABLES.staticFiles, picture);

  const activity: ActivityRow = {
    id: ctx.ids.uuid(DAY_ACTIVITY),
    parentType: 'channel',
    parentId: channelId,
    actorId: agentUserId,
    occurredAt: createdAt,
    action: 'agent_requested',
    payload: {
      kind: 'approval',
      request_id: row.id,
      agent_user_id: agentUserId,
      expires_at: expiresAt,
      purpose: row.purpose,
      addressed_to: row.addressedTo,
      danger: 'contact_outsider',
      screenshot: {
        file_id: picture.id,
        width: PICTURE.width,
        height: PICTURE.height,
      },
    },
  };
  addRow(world, COMMS_TABLES.activities, activity);
}

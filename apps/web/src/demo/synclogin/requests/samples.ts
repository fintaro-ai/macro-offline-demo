import {
  type AgentApprovalRow,
  type ApprovalDetails,
  callAgentUserId,
  commsTables,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';

type Sample = {
  key: string;
  purpose: string;
  hoursLeft: number;
  details: ApprovalDetails;
};

const HOUR_MS = 3_600_000;

function samples(de: boolean): Sample[] {
  return [
    {
      key: 'support-reply',
      purpose: de
        ? 'Das Ersatzteil geht heute raus. Darf ich das dem Kunden so antworten?'
        : 'The replacement part ships today. May I tell the customer so?',
      hoursLeft: 20,
      details: {
        service: de ? 'E-Mail' : 'Email',
        operation: de ? 'Antwort senden' : 'Send a reply',
        operationId: 'mail.message.send@1',
        action: 'send',
        effect: de
          ? 'Schreiben: schickt eine E-Mail an jemanden außerhalb des Teams'
          : 'Write: sends an email to someone outside the team',
        risk: 'high',
        target: de ? 'Anfrage zum Ersatzteil' : 'Request about the part',
        values: [
          {
            label: de ? 'Lieferung' : 'Delivery',
            value: de ? 'Donnerstag' : 'Thursday',
          },
          {
            label: de ? 'Anhang' : 'Attachment',
            value: de ? 'keiner' : 'none',
          },
        ],
        code: '7A19 · D3F0',
      },
    },
    {
      key: 'move-meeting',
      purpose: de
        ? 'Zwei Termine überschneiden sich. Darf ich die Teamrunde verschieben?'
        : 'Two meetings overlap. May I move the team round?',
      hoursLeft: 9,
      details: {
        service: de ? 'Kalender' : 'Calendar',
        operation: de ? 'Termin verschieben' : 'Move an event',
        operationId: 'calendar.event.update@1',
        action: 'change',
        effect: de
          ? 'Schreiben: ändert einen Termin und sagt den Gästen Bescheid'
          : 'Write: changes an event and tells its guests',
        risk: 'medium',
        target: de ? 'Teamrunde' : 'Team round',
        values: [
          {
            label: de ? 'Neue Uhrzeit' : 'New time',
            value: de ? '14:30 statt 14:00' : '2:30 pm instead of 2 pm',
          },
        ],
        code: '2E6B · 88C4',
      },
    },
  ];
}

/** Sample requests for a brand whose world has none; SyncLogin alone lists them. */
export function addSampleApprovals(store: DemoStore): void {
  const now = Date.now();
  const viewer = viewerId(store);
  for (const { key, purpose, hoursLeft, details } of samples(
    store.locale === 'de'
  )) {
    commsTables(store).agentApprovals.upsert({
      id: ids.uuid(`agent-approval:${key}`),
      channelId: null,
      agentUserId: callAgentUserId('assistant'),
      purpose,
      addressedTo: [viewer],
      status: 'open',
      createdAt: new Date(now - HOUR_MS / 2).toISOString(),
      expiresAt: new Date(now + hoursLeft * HOUR_MS).toISOString(),
      answeredBy: null,
      answeredAt: null,
      windowMinutes: null,
      details,
      followUp: null,
    } satisfies AgentApprovalRow);
  }
}

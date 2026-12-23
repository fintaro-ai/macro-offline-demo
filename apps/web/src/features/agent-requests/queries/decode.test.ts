import { expect, it } from 'vitest';
import {
  decodeAgentRequestPayload,
  decodeApprovalRequestState,
} from './decode';

const APPROVAL = {
  request_id: 'request-3',
  kind: 'approval',
  danger: 'payment',
  screenshot: { file_id: 'file-1', width: 1280, height: 800 },
  purpose: 'Pay the $120 renewal now?',
  agent_user_id: 'macro|agent@example.com',
  expires_at: '2026-12-04T12:00:00Z',
  addressed_to: ['macro|owner@example.com'],
};

it('reads an approval request with its screenshot', () => {
  expect(decodeAgentRequestPayload(APPROVAL)).toEqual({
    requestId: 'request-3',
    kind: 'approval',
    danger: 'payment',
    screenshot: { fileId: 'file-1', width: 1280, height: 800 },
    purpose: 'Pay the $120 renewal now?',
    agentUserId: 'macro|agent@example.com',
    expiresAt: '2026-12-04T12:00:00Z',
    addressedTo: ['macro|owner@example.com'],
  });
  expect(
    decodeAgentRequestPayload({ ...APPROVAL, screenshot: null })
  ).toMatchObject({ kind: 'approval', screenshot: null });
  expect(
    decodeAgentRequestPayload({ ...APPROVAL, danger: 'contact_outsider' })
  ).toMatchObject({ kind: 'approval', danger: 'contact_outsider' });
});

it('drops an approval whose screenshot has no size, since its card could not reserve the room', () => {
  expect(
    decodeAgentRequestPayload({
      ...APPROVAL,
      screenshot: { file_id: 'file-1', width: 0, height: 800 },
    })
  ).toBeUndefined();
});

it('reads an approval state, which names no request, and refuses an unknown status', () => {
  const body = {
    status: 'approved',
    answeredBy: 'macro|owner@example.com',
    answeredAt: '2026-12-04T11:00:00Z',
    expiresAt: '2026-12-04T12:00:00Z',
    canAnswer: false,
  };
  expect(decodeApprovalRequestState(body, 'request-3')).toEqual({
    requestId: 'request-3',
    ...body,
  });
  expect(
    decodeApprovalRequestState({ ...body, status: 'answered' }, 'request-3')
  ).toBeUndefined();
});

it('leaves other kinds of request to the generic row', () => {
  expect(
    decodeAgentRequestPayload({ ...APPROVAL, kind: 'credential' })
  ).toBeUndefined();
  expect(
    decodeAgentRequestPayload({ ...APPROVAL, danger: 'nuke' })
  ).toBeUndefined();
});

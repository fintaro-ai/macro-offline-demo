/**
 * Calls and meetings (`/call/…` on DSS): starting, joining and leaving
 * channel calls, live call lists, call records with transcripts and
 * summaries, team sharing, meeting links and guests. The media side is the
 * fake LiveKit room (`livekit/fake-livekit.ts`); its RTC token carries the
 * colleagues who are "in" the call.
 */

import { withRoomOccupants } from '@channel/Call/core/room-presence';
import { registerSoupEntity } from '../../graphql/soup/entities';
import { json, noContent, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { emitGateway } from '../../runtime/ws/gateway';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { registerEntityActions } from '../storage-drive-projects/entity-actions';
import { callAgentTicket, isAgentCall } from './call-agents';
import { callDurationMs, callEntity, callName, callStatusOf } from './entities';
import {
  liveScriptOf,
  liveScriptStartFor,
  releasedLiveTranscript,
} from './live-transcript';
import {
  apiMessage,
  emitMessageEvent,
  listItem,
  postMessage,
  recordActivity,
} from './messages';
import {
  activeParticipants,
  type CallRow,
  channelDisplayName,
  commsTables,
  ctxViewer,
  displayNameOf,
  type MeetingRow,
  type MessageRow,
  nowIso,
  personOf,
  type TranscriptSegment,
  timeOf,
  viewerId,
} from './model';

const OWNER = 'channels-calls-notifications';
const RTC_URL = 'wss://rtc.demo.invalid';

/* ---------------------------------------------------------------- token */

export function demoCallToken(
  store: DemoStore,
  call: CallRow,
  viewer: string
): string {
  const colleagues = (call.liveColleagues ?? [])
    .filter((id) => id !== viewer)
    .map(
      (id) =>
        callAgentTicket(store, id) ?? { identity: id, name: displayNameOf(id) }
    );
  const ticket = {
    callId: call.id,
    identity: viewer,
    name: displayNameOf(viewer),
    colleagues,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(ticket));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  void store;
  return `demo.${btoa(binary)}`;
}

function tokenResponse(
  store: DemoStore,
  call: CallRow,
  viewer: string,
  started: boolean,
  shareToken?: string
) {
  return {
    callId: call.id,
    channelId: call.channelId,
    participantId: viewer,
    roomName: `room-${call.id}`,
    serverUrl: RTC_URL,
    token: demoCallToken(store, call, viewer),
    started,
    shareToken: shareToken ?? null,
  };
}

/* ------------------------------------------------------- live transcript */

/**
 * When the call's live dialogue began. A call seeded as running gets it on
 * the first look, so a few lines are already there and the rest follow.
 */
function liveScriptFrom(store: DemoStore, call: CallRow, now: number): string {
  if (call.liveScriptFrom) return call.liveScriptFrom;
  const from = liveScriptStartFor(call.startedAt, now);
  commsTables(store).calls.update(call.id, { liveScriptFrom: from });
  return from;
}

/** The lines of a running call's dialogue spoken by `now`. */
export function liveTranscriptOf(
  store: DemoStore,
  call: CallRow,
  now = Date.now()
): TranscriptSegment[] {
  // A call agent's call holds what the agent said (`agent/call/`), no script.
  if (!call.isActive || call.transcript.length || isAgentCall(store, call))
    return call.transcript;
  const script = liveScriptOf(call, store.locale, viewerId(store));
  return releasedLiveTranscript(
    call,
    script,
    liveScriptFrom(store, call, now),
    now
  );
}

/* --------------------------------------------------------------- shapes */

/**
 * Everyone a running call's record reports: the people who joined through the
 * API plus the colleagues the fake room already holds. Without them a room
 * other people are in reads as empty until the viewer joins it, so nobody can
 * see who is in a channel before joining — see
 * `features/channel/Call/core/room-presence.ts`.
 */
function recordParticipants(call: CallRow) {
  if (!call.isActive) return call.participants;
  return withRoomOccupants(
    call.participants,
    call.liveColleagues ?? [],
    call.startedAt
  );
}

function apiCallRecord(store: DemoStore, call: CallRow, viewer: string) {
  const transcript = liveTranscriptOf(store, call);
  const channel = call.channelId
    ? commsTables(store).channels.get(call.channelId)
    : undefined;
  return {
    callId: call.id,
    channelId: call.channelId,
    channelName: channel ? channelDisplayName(channel, viewer) : null,
    createdBy: call.createdBy,
    customName: call.isActive ? null : call.customName,
    discussion:
      call.discussion === 'call_chat' || !call.channelId
        ? { kind: 'call_chat', call_id: call.id }
        : {
            kind: 'channel_thread',
            channel_id: call.channelId,
            root_id: call.id,
          },
    durationMs: callDurationMs(call),
    endedAt: call.endedAt,
    guests: call.guests,
    isActive: call.isActive,
    participants: recordParticipants(call),
    recordingUrl: null,
    recordingPreviewUrl: null,
    recordingStartedAt: null,
    roomName: `room-${call.id}`,
    sessions:
      call.isActive || !call.endedAt
        ? []
        : [{ startedAt: call.startedAt, endedAt: call.endedAt }],
    shareWithTeam: call.shareWithTeam,
    source: { provider: call.provider ?? 'macro', externalUrl: null },
    startedAt: call.startedAt,
    status: call.isActive ? null : callStatusOf(call, viewer),
    summary: call.isActive ? null : call.summary,
    teamShareAccessLevel: call.shareWithTeam ? 'view' : null,
    transcript: transcript.map((segment) => ({
      ...segment,
      diarizedSpeakerId: null,
      segmentId: null,
    })),
    userAccessLevel: call.createdBy === viewer ? 'owner' : 'edit',
    viewerHasDeclined: call.declinedBy.includes(viewer),
  };
}

function activeCallOf(
  store: DemoStore,
  channelId: string
): CallRow | undefined {
  return commsTables(store).calls.list(
    (call) => call.isActive && call.channelId === channelId
  )[0];
}

function activeSummary(call: CallRow) {
  return {
    callId: call.id,
    channelId: call.channelId,
    createdAt: call.startedAt,
    createdBy: call.createdBy,
    participantCount: Math.max(
      1,
      recordParticipants(call).filter((participant) => !participant.leftAt)
        .length
    ),
  };
}

/* ------------------------------------------------------------ lifecycle */

/** Starts a live call in a channel; colleagues "join" through the fake room. */
export function startCall(
  store: DemoStore,
  channelId: string,
  startedBy: string,
  options: { colleagues?: string[]; name?: string | null } = {}
): CallRow {
  const tables = commsTables(store);
  const channel = tables.channels.get(channelId);
  const at = nowIso();
  const members = channel
    ? activeParticipants(channel).map((participant) => participant.userId)
    : [];
  const colleagues =
    options.colleagues ??
    members
      .filter((id) => id !== startedBy && id !== viewerId(store))
      .slice(0, 2);
  const call: CallRow = {
    id: ids.fresh(),
    channelId,
    customName: options.name ?? null,
    createdBy: startedBy,
    startedAt: at,
    endedAt: null,
    isActive: true,
    participants: [{ userId: startedBy, joinedAt: at, leftAt: null }],
    guests: [],
    invitees: members,
    declinedBy: [],
    summary: null,
    transcript: [],
    shareWithTeam: true,
    discussion: 'channel_thread',
    meetingId: null,
    recording: false,
    liveColleagues: [
      ...new Set([
        ...(startedBy === viewerId(store) ? [] : [startedBy]),
        ...colleagues,
      ]),
    ],
    liveScriptFrom: at,
  };
  tables.calls.insert(call);
  const root: MessageRow = {
    id: call.id,
    parentType: 'channel',
    parentId: channelId,
    threadId: null,
    kind: 'call_root',
    senderId: startedBy,
    content: '',
    mentions: [],
    attachments: [],
    reactions: [],
    createdAt: at,
    updatedAt: at,
    editedAt: null,
    deletedAt: null,
  };
  tables.messages.insert(root);
  emitGateway({
    type: 'call_started',
    data: JSON.stringify({
      channel_id: channelId,
      call_id: call.id,
      created_by: startedBy,
    }),
  });
  emitMessageEvent({ type: 'channel', id: channelId }, startedBy, {
    type: 'call_root_posted',
    message: apiMessage(root),
  });
  return call;
}

function joinCall(store: DemoStore, call: CallRow, userId: string): CallRow {
  const at = nowIso();
  const participants = call.participants.filter(
    (participant) => participant.userId !== userId || participant.leftAt
  );
  participants.push({ userId, joinedAt: at, leftAt: null });
  // The colleagues in the room join the record as they appear.
  for (const colleague of call.liveColleagues ?? []) {
    if (!participants.some((participant) => participant.userId === colleague)) {
      participants.push({ userId: colleague, joinedAt: at, leftAt: null });
    }
  }
  return commsTables(store).calls.update(call.id, { participants })!;
}

const WRAP_UP: Record<'de' | 'en', [string, string][]> = {
  de: [
    [
      'Danke, dass ihr so schnell Zeit hattet.',
      'Kurz zusammengefasst: Wir gehen wie besprochen vor.',
    ],
    [
      'Ich schreibe die nächsten Schritte in den Kanal.',
      'Passt, dann bis später!',
    ],
  ],
  en: [
    [
      'Thanks for making time so quickly.',
      'In short: we go ahead as discussed.',
    ],
    ['I will post the next steps in the channel.', 'Sounds good, talk later!'],
  ],
};

/**
 * Ends a live call: archived record with summary and the transcript spoken
 * so far (a short wrap-up when nothing was), `call_ended`.
 */
export function endCall(store: DemoStore, call: CallRow): CallRow {
  const at = nowIso();
  const locale = store.locale;
  const speakers = call.participants.map((participant) => participant.userId);
  const start = timeOf(call.startedAt);
  const lines = WRAP_UP[locale].flat();
  const spoken = liveTranscriptOf(store, call, timeOf(at));
  // An agent's call keeps what it said, even nothing: no made-up wrap-up.
  const keepSpoken = spoken.length > 0 || isAgentCall(store, call);
  const transcript = keepSpoken
    ? spoken
    : lines.map((content, index) => ({
        transcriptId: ids.fresh(),
        sequenceNum: index,
        speakerId:
          speakers[index % Math.max(speakers.length, 1)] ?? call.createdBy,
        content,
        startedAt: new Date(start + index * 4000).toISOString(),
        endedAt: new Date(start + index * 4000 + 3500).toISOString(),
      }));
  const names = speakers.map((id) => displayNameOf(id)).join(', ');
  const summary =
    locale === 'de'
      ? `## Zusammenfassung\n\nKurzer Call mit ${names}.\n\n- Vorgehen wie besprochen bestätigt\n- Nächste Schritte werden im Kanal festgehalten`
      : `## Summary\n\nShort call with ${names}.\n\n- Confirmed the approach as discussed\n- Next steps will be posted in the channel`;
  const updated = commsTables(store).calls.update(call.id, {
    isActive: false,
    endedAt: at,
    participants: call.participants.map((participant) => ({
      ...participant,
      leftAt: participant.leftAt ?? at,
    })),
    guests: call.guests.map((guest) => ({
      ...guest,
      leftAt: guest.leftAt ?? at,
    })),
    transcript,
    summary: call.summary ?? summary,
    customName:
      call.customName ??
      (locale === 'de'
        ? `Call ${new Date(at).toLocaleDateString('de-AT')}`
        : `Call ${new Date(at).toLocaleDateString('en-US')}`),
  })!;
  commsTables(store).messages.update(call.id, { updatedAt: at });
  emitGateway({
    type: 'call_ended',
    data: JSON.stringify({ channel_id: call.channelId, call_id: call.id }),
  });
  if (call.channelId) {
    recordActivity(
      store,
      { type: 'channel', id: call.channelId },
      call.createdBy,
      'call_ended',
      {
        duration_ms: Math.max(0, timeOf(at) - start),
      }
    );
  }
  return updated;
}

function leaveCall(store: DemoStore, call: CallRow, userId: string): boolean {
  const at = nowIso();
  const participants = call.participants.map((participant) =>
    participant.userId === userId && !participant.leftAt
      ? { ...participant, leftAt: at }
      : participant
  );
  const updated = commsTables(store).calls.update(call.id, { participants })!;
  // A call the viewer started with the drawn colleagues ends with them;
  // a colleague's call goes on without the viewer.
  const othersStay =
    (updated.liveColleagues ?? []).length > 0 && updated.createdBy !== userId;
  if (othersStay) return false;
  endCall(store, updated);
  return true;
}

/* -------------------------------------------------------------- meetings */

function apiMeeting(meeting: MeetingRow) {
  return {
    id: meeting.id,
    title: meeting.title,
    shareToken: meeting.shareToken,
    callId: meeting.callId,
    channelId: null,
    scheduledStart: meeting.scheduledStart,
    scheduledEnd: meeting.scheduledEnd,
  };
}

function meetingByToken(
  store: DemoStore,
  token: string
): MeetingRow | undefined {
  return commsTables(store).meetings.list(
    (meeting) => meeting.shareToken === token && !meeting.cancelled
  )[0];
}

function meetingCall(
  store: DemoStore,
  meeting: MeetingRow,
  viewer: string
): CallRow {
  const tables = commsTables(store);
  const existing = meeting.callId
    ? tables.calls.get(meeting.callId)
    : undefined;
  if (existing?.isActive) return existing;
  const at = nowIso();
  const call: CallRow = {
    id: ids.fresh(),
    channelId: null,
    customName: meeting.title,
    createdBy: viewer,
    startedAt: at,
    endedAt: null,
    isActive: true,
    participants: [],
    guests: [],
    invitees: [viewer, ...meeting.invitees],
    declinedBy: [],
    summary: null,
    transcript: [],
    shareWithTeam: false,
    discussion: 'call_chat',
    meetingId: meeting.id,
    recording: false,
    liveColleagues: meeting.invitees.slice(0, 3),
    liveScriptFrom: at,
  };
  tables.calls.insert(call);
  tables.meetings.update(meeting.id, { callId: call.id });
  return call;
}

function callOr404(ctx: DemoCtx): CallRow | Response {
  const call = commsTables(ctx.store).calls.get(ctx.params.callId ?? '');
  return call ?? status(404, { message: 'call not found' });
}

/* ---------------------------------------------------------------- routes */

defineRoutes(
  'dss',
  (r) => {
    r.get('/call/active', (ctx) => ({
      calls: commsTables(ctx.store)
        .calls.list((call) => {
          if (!call.isActive || !call.channelId) return false;
          const channel = commsTables(ctx.store).channels.get(call.channelId);
          return Boolean(
            channel?.participants.some(
              (participant) => participant.userId === ctxViewer(ctx)
            )
          );
        })
        .map(activeSummary),
    }));

    r.get('/call/:channelId/active', (ctx) => {
      const call = activeCallOf(ctx.store, ctx.params.channelId ?? '');
      // "No call" is an answer without a content type.
      return call ? activeSummary(call) : noContent();
    });

    r.get('/call/:channelId', (ctx) => {
      const viewer = ctxViewer(ctx);
      const channelId = ctx.params.channelId ?? '';
      if (!commsTables(ctx.store).channels.get(channelId))
        return status(404, { message: 'channel not found' });
      const existing = activeCallOf(ctx.store, channelId);
      const call = existing
        ? joinCall(ctx.store, existing, viewer)
        : joinCall(ctx.store, startCall(ctx.store, channelId, viewer), viewer);
      return tokenResponse(ctx.store, call, viewer, !existing);
    });

    r.delete('/call/:channelId', (ctx) => {
      const call = activeCallOf(ctx.store, ctx.params.channelId ?? '');
      if (!call) return { callEnded: true };
      return { callEnded: leaveCall(ctx.store, call, ctxViewer(ctx)) };
    });

    r.post('/call/record/preview', async (ctx) => {
      const body = await ctx.json<{ callIds: string[] }>();
      const viewer = ctxViewer(ctx);
      return {
        previews: (body.callIds ?? []).map((callId) => {
          const call = commsTables(ctx.store).calls.get(callId);
          if (!call) return { type: 'does_not_exist', callId };
          const channel = call.channelId
            ? commsTables(ctx.store).channels.get(call.channelId)
            : undefined;
          return {
            type: 'exists',
            callId,
            channelId: call.channelId,
            channelName: channel ? channelDisplayName(channel, viewer) : null,
            customName: call.customName,
            startedAt: call.startedAt,
            endedAt: call.endedAt,
          };
        }),
      };
    });

    r.get('/call/record/:callId', (ctx) => {
      const call = callOr404(ctx);
      if (call instanceof Response) return call;
      return apiCallRecord(ctx.store, call, ctxViewer(ctx));
    });

    r.post('/call/record/:callId/join', (ctx) => {
      const call = callOr404(ctx);
      if (call instanceof Response) return call;
      if (!call.isActive) return status(410, { message: 'call ended' });
      const viewer = ctxViewer(ctx);
      const joined = joinCall(ctx.store, call, viewer);
      emitGateway({
        type: 'call_answered',
        data: JSON.stringify({
          channel_id: call.channelId,
          call_id: call.id,
          user_id: viewer,
        }),
      });
      return tokenResponse(ctx.store, joined, viewer, false);
    });

    r.post('/call/record/:callId/decline', (ctx) => {
      const call = callOr404(ctx);
      if (call instanceof Response) return call;
      if (!call.isActive) return status(404, { message: 'call ended' });
      const viewer = ctxViewer(ctx);
      commsTables(ctx.store).calls.update(call.id, {
        declinedBy: [...new Set([...call.declinedBy, viewer])],
      });
      emitGateway({
        type: 'call_declined',
        data: JSON.stringify({
          channel_id: call.channelId,
          call_id: call.id,
          user_id: viewer,
        }),
      });
      return {};
    });

    r.post('/call/record/:callId/share-with-team/toggle', (ctx) => {
      const call = callOr404(ctx);
      if (call instanceof Response) return call;
      const next = !call.shareWithTeam;
      commsTables(ctx.store).calls.update(call.id, { shareWithTeam: next });
      emitGateway({
        type: 'call_share_with_team_toggled',
        data: JSON.stringify({
          channel_id: call.channelId,
          call_id: call.id,
          share_with_team: next,
          toggled_by: ctxViewer(ctx),
        }),
      });
      return json(next);
    });

    r.post('/call/record/:callId/link', (ctx) => {
      const call = callOr404(ctx);
      if (call instanceof Response) return call;
      const tables = commsTables(ctx.store);
      let meeting = call.meetingId
        ? tables.meetings.get(call.meetingId)
        : undefined;
      if (!meeting) {
        meeting = {
          id: ids.fresh(),
          title: callName(ctx.store, call, ctxViewer(ctx)) ?? 'Call',
          shareToken: ids.fresh().replace(/-/g, '').slice(0, 16),
          callId: call.isActive ? call.id : null,
          createdBy: ctxViewer(ctx),
          createdAt: nowIso(),
          scheduledStart: null,
          scheduledEnd: null,
          invitees: call.participants
            .map((participant) => participant.userId)
            .filter((id) => id !== ctxViewer(ctx)),
        };
        tables.meetings.insert(meeting);
        tables.calls.update(call.id, { meetingId: meeting.id });
      }
      return apiMeeting(meeting);
    });

    /* meetings */
    r.post('/call/meetings/prepare', () => ({
      id: ids.fresh(),
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    }));
    r.delete('/call/meetings/prepare/:preparationId', () => ({}));

    r.post('/call/meetings', async (ctx) => {
      const body = await ctx.json<{
        title?: string;
        preparationId?: string;
        scheduledStart?: string;
        scheduledEnd?: string;
      }>();
      const meeting: MeetingRow = {
        id: body?.preparationId ?? ids.fresh(),
        title:
          body?.title?.trim() ||
          (ctx.locale === 'de' ? 'Spontaner Call' : 'Quick call'),
        shareToken: ids.fresh().replace(/-/g, '').slice(0, 16),
        callId: null,
        createdBy: ctxViewer(ctx),
        createdAt: nowIso(),
        scheduledStart: body?.scheduledStart ?? null,
        scheduledEnd: body?.scheduledEnd ?? null,
        invitees: [],
      };
      commsTables(ctx.store).meetings.upsert(meeting);
      return apiMeeting(meeting);
    });

    r.get('/call/meetings', (ctx) => ({
      meetings: commsTables(ctx.store)
        .meetings.list(
          (meeting) =>
            meeting.createdBy === ctxViewer(ctx) && !meeting.cancelled
        )
        .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt))
        .map(apiMeeting),
    }));

    r.get('/call/meetings/active', (ctx) => {
      const viewer = ctxViewer(ctx);
      const tables = commsTables(ctx.store);
      return {
        meetings: tables.meetings
          .list((meeting) => {
            const call = meeting.callId
              ? tables.calls.get(meeting.callId)
              : undefined;
            return (
              Boolean(call?.isActive) &&
              (meeting.createdBy === viewer ||
                meeting.invitees.includes(viewer))
            );
          })
          .map((meeting) => ({
            ...apiMeeting(meeting),
            createdBy: meeting.createdBy,
          })),
      };
    });

    r.patch('/call/meetings/:meetingId', async (ctx) => {
      const body = await ctx.json<{
        title?: string;
        scheduledStart?: string | null;
        scheduledEnd?: string | null;
      }>();
      const meeting = commsTables(ctx.store).meetings.update(
        ctx.params.meetingId ?? '',
        (current) => ({
          title: body?.title ?? current.title,
          scheduledStart:
            body?.scheduledStart !== undefined
              ? body.scheduledStart
              : current.scheduledStart,
          scheduledEnd:
            body?.scheduledEnd !== undefined
              ? body.scheduledEnd
              : current.scheduledEnd,
        })
      );
      return meeting
        ? apiMeeting(meeting)
        : status(404, { message: 'meeting not found' });
    });

    r.delete('/call/meetings/:meetingId', (ctx) => {
      commsTables(ctx.store).meetings.update(ctx.params.meetingId ?? '', {
        cancelled: true,
      });
      return {};
    });

    r.post('/call/meetings/invite/:shareToken/users', async (ctx) => {
      const meeting = meetingByToken(ctx.store, ctx.params.shareToken ?? '');
      if (!meeting) return status(404, { message: 'meeting not found' });
      const body = await ctx.json<{ userIds: string[] }>();
      commsTables(ctx.store).meetings.update(meeting.id, {
        invitees: [...new Set([...meeting.invitees, ...(body.userIds ?? [])])],
      });
      return {};
    });

    r.get('/call/join/:shareToken', (ctx) => {
      const meeting = meetingByToken(ctx.store, ctx.params.shareToken ?? '');
      return meeting
        ? apiMeeting(meeting)
        : status(404, { message: 'meeting not found' });
    });

    const participantsOf = (ctx: DemoCtx) => {
      const meeting = meetingByToken(ctx.store, ctx.params.shareToken ?? '');
      const call = meeting?.callId
        ? commsTables(ctx.store).calls.get(meeting.callId)
        : undefined;
      if (!call?.isActive) return { participants: [] };
      return {
        participants: [
          ...call.participants
            .filter((participant) => !participant.leftAt)
            .map((participant) => ({
              displayName: displayNameOf(participant.userId),
              avatarUrl: personOf(participant.userId)?.avatarUrl ?? null,
            })),
          ...call.guests
            .filter((guest) => !guest.leftAt)
            .map((guest) => ({
              displayName: guest.displayName,
              avatarUrl: null,
            })),
        ],
      };
    };
    r.get('/call/meetings/join/:shareToken/participants', participantsOf);
    r.get('/call/join/:shareToken/participants', participantsOf);

    r.post('/call/meetings/join/:shareToken', (ctx) => {
      const meeting = meetingByToken(ctx.store, ctx.params.shareToken ?? '');
      if (!meeting) return status(404, { message: 'meeting not found' });
      const viewer = ctxViewer(ctx);
      const call = joinCall(
        ctx.store,
        meetingCall(ctx.store, meeting, viewer),
        viewer
      );
      return tokenResponse(
        ctx.store,
        call,
        viewer,
        call.participants.length <= 1,
        meeting.shareToken
      );
    });

    r.post('/call/join/:shareToken', async (ctx) => {
      const meeting = meetingByToken(ctx.store, ctx.params.shareToken ?? '');
      if (!meeting) return status(404, { message: 'meeting not found' });
      const body = await ctx.json<{ displayName?: string }>();
      const call = meetingCall(ctx.store, meeting, meeting.createdBy);
      const guestId = `guest|${ids.fresh()}`;
      commsTables(ctx.store).calls.update(call.id, {
        guests: [
          ...call.guests,
          {
            id: guestId,
            displayName: body?.displayName ?? 'Gast',
            joinedAt: nowIso(),
            leftAt: null,
          },
        ],
      });
      const fresh = commsTables(ctx.store).calls.get(call.id)!;
      return {
        ...tokenResponse(ctx.store, fresh, guestId, false, meeting.shareToken),
        participantId: guestId,
      };
    });

    r.post('/call/join/:shareToken/leave', (ctx) => {
      const meeting = meetingByToken(ctx.store, ctx.params.shareToken ?? '');
      const call = meeting?.callId
        ? commsTables(ctx.store).calls.get(meeting.callId)
        : undefined;
      if (!call?.isActive) return { callEnded: true };
      return { callEnded: leaveCall(ctx.store, call, ctxViewer(ctx)) };
    });

    /* guest chat over the call's own thread */
    r.get('/call/guest-chat/:callId/thread', (ctx) => {
      const call = callOr404(ctx);
      if (call instanceof Response) return call;
      const root = commsTables(ctx.store).messages.get(call.id);
      const replies = commsTables(ctx.store)
        .messages.list(
          (row) =>
            row.parentType === 'call' &&
            row.parentId === call.id &&
            !row.deletedAt
        )
        .sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt));
      return {
        viewer_id: ctxViewer(ctx),
        thread: root
          ? {
              root: apiMessage(root),
              replies: replies.map(apiMessage),
              state: listItem(ctx.store, root).state,
            }
          : null,
      };
    });
    r.post('/call/guest-chat/:callId/messages', async (ctx) => {
      const call = callOr404(ctx);
      if (call instanceof Response) return call;
      const body = await ctx.json<{ id?: string; content: string }>();
      return apiMessage(
        postMessage(ctx.store, {
          parent: { type: 'call', id: call.id },
          senderId: ctxViewer(ctx),
          content: body.content,
          id: body.id,
          threadId: call.id,
        })
      );
    });
    r.get('/call/guest-chat/:callId', () => ({ messages: [] }));
  },
  OWNER
);

/* ------------------------------------------------------------ Soup CALL */

registerSoupEntity('CALL', {
  filterKey: 'callFilter',
  list: (context) =>
    commsTables(context.store)
      .calls.list((call) => {
        if (
          call.participants.some(
            (participant) => participant.userId === context.viewerId
          )
        )
          return true;
        if (call.invitees.includes(context.viewerId)) return true;
        if (!call.channelId) return call.createdBy === context.viewerId;
        const channel = commsTables(context.store).channels.get(call.channelId);
        return (
          Boolean(
            channel?.participants.some(
              (participant) => participant.userId === context.viewerId
            )
          ) && call.shareWithTeam
        );
      })
      .map((call) => callEntity(context.store, call, context.viewerId)),
  literals: {
    callId: (entity, value) => entity.id === value,
    channelId: (entity, value) => entity.channelId === value,
    speaker: (entity, value) =>
      Array.isArray(entity.speakers) && entity.speakers.includes(value),
    status: (entity, value) => entity.status === value,
    attended: (entity, value) => entity.attended === value,
  },
  sortValue: (entity, method) => {
    if (
      method === 'CREATED_AT' ||
      method === 'UPDATED_AT' ||
      method === 'VIEWED_UPDATED'
    ) {
      return timeOf(entity.startedAt as string);
    }
    return undefined;
  },
});

registerEntityActions('CALL', {
  rename: (id, name, context) => {
    const call = commsTables(context.store).calls.update(id, {
      customName: name.trim() || null,
    });
    return call
      ? (callEntity(context.store, call, context.viewerId) as never)
      : null;
  },
  deletePermanently: (id, context) => {
    if (!commsTables(context.store).calls.remove(id)) return null;
    commsTables(context.store).messages.update(id, { deletedAt: nowIso() });
    return [
      {
        __typename: 'GraphqlCacheDeletion',
        graphqlTypeName: 'GraphqlSoupCall',
        entityId: id,
      },
    ];
  },
  setSharePolicy: (id, policy, context) => {
    const call = commsTables(context.store).calls.update(id, {
      shareWithTeam: Boolean(policy.teamShareAccessLevel),
    });
    return call
      ? (callEntity(context.store, call, context.viewerId) as never)
      : null;
  },
});

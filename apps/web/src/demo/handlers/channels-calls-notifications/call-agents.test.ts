/**
 * The call agent's backend: its account and conversation follow the
 * persona, its calls put it in the room as a program participant, and their
 * transcript holds only what it said.
 *
 *   bunx vitest run --project demo src/demo/handlers/channels-calls-notifications
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { offerPersonaHandOver } from '../../agent/persona/hand-over';
import { seedWorld } from '../../seed';
import {
  demoCallOffered,
  setDemoSilentCallChannels,
} from '../../settings/access';
import { memberId, teamMembers, teamOf, users } from '../auth/model';
import { directoryOf } from '../calendar-contacts-crm/contacts/directory';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import {
  appendCallTranscript,
  bootAgentPersona,
  CALL_AGENT_PROGRAM,
  callAgentDmId,
  callAgentUserId,
  isAgentCall,
  isCallAgent,
  silentCallChannels,
  syncCallAgent,
} from './call-agents';
import { demoCallToken, endCall, liveTranscriptOf, startCall } from './calls';
import { answerAsHouseAi, isHouseAiConversation } from './house-ai';
import './index';
import { postMessage } from './messages';
import {
  channelDisplayName,
  commsTables,
  displayNameOf,
  personOf,
  userMention,
  viewerId,
} from './model';

const FINTARO = { id: 'fintaro', name: 'Fintaro' };
const KIRA = { id: 'kira', name: 'Kira' };

function ticketOf(token: string) {
  const binary = atob(token.replace(/^demo\./, ''));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as {
    colleagues: {
      identity: string;
      name: string;
      camera?: boolean;
      program?: string;
    }[];
  };
}

describe('the call agent', () => {
  const store = new DemoStore('de');

  beforeAll(async () => {
    setDemoStore(store);
    await store.load({
      locale: 'de',
      version: 41_208,
      seed: seedWorld,
      hooks: [],
    });
  });

  it('gets an AI-labelled agent account and one conversation with a greeting', () => {
    expect(syncCallAgent(store, FINTARO)).toBe(true);
    const id = callAgentUserId('fintaro');
    expect(users(store).get(id)).toMatchObject({
      firstName: 'Fintaro',
      lastName: '· KI',
      isAgent: true,
    });
    expect(isCallAgent(store, id)).toBe(true);
    expect(displayNameOf(id)).toBe('Fintaro · KI');

    const dm = commsTables(store).channels.get(callAgentDmId('fintaro'))!;
    expect(channelDisplayName(dm, viewerId(store))).toBe('Fintaro · KI');
    expect(dm.channelType).toBe('direct_message');
    expect(dm.participants.map((p) => p.userId).sort()).toEqual(
      [viewerId(store), id].sort()
    );
    const messages = commsTables(store).messages.list(
      (message) => message.parentId === dm.id
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]!.senderId).toBe(id);
    expect(messages[0]!.content).toContain('Fintaro, eine KI');

    // A second load changes nothing and posts no second greeting.
    expect(syncCallAgent(store, FINTARO)).toBe(false);
    expect(
      commsTables(store).messages.list((message) => message.parentId === dm.id)
    ).toHaveLength(1);
  });

  it('is a teammate in the directory, named as the AI', () => {
    syncCallAgent(store, FINTARO);
    const contact = directoryOf({ store, viewerId: viewerId(store) }).find(
      (row) => row.userId === callAgentUserId('fintaro')
    );
    expect(contact?.name).toBe('Fintaro · KI');
    expect(contact?.lists).toEqual(['teammates']);
  });

  it('swaps to the persona of another kit and is removed without one', () => {
    syncCallAgent(store, KIRA);
    expect(users(store).get(callAgentUserId('fintaro'))).toBeUndefined();
    expect(displayNameOf(callAgentUserId('fintaro'))).toBe('fintaro');
    expect(displayNameOf(callAgentUserId('kira'))).toBe('Kira · KI');
    expect(
      commsTables(store).channels.get(callAgentDmId('fintaro'))
    ).toBeUndefined();
    expect(users(store).get(callAgentUserId('kira'))?.firstName).toBe('Kira');

    syncCallAgent(store, undefined);
    expect(users(store).get(callAgentUserId('kira'))).toBeUndefined();
    expect(displayNameOf(callAgentUserId('kira'))).toBe('kira');
    expect(
      commsTables(store).channels.get(callAgentDmId('kira'))
    ).toBeUndefined();
  });

  it('does not take other agent accounts for call agents', () => {
    const others = users(store).list((row) => row.isAgent);
    for (const row of others) expect(isCallAgent(store, row.id)).toBe(false);
  });

  it('joins its call as a program participant without a camera', () => {
    syncCallAgent(store, FINTARO);
    const viewer = viewerId(store);
    const agentId = callAgentUserId('fintaro');
    const call = startCall(store, callAgentDmId('fintaro'), viewer);
    expect(call.liveColleagues).toEqual([agentId]);
    expect(isAgentCall(store, call)).toBe(true);
    expect(ticketOf(demoCallToken(store, call, viewer)).colleagues).toEqual([
      {
        identity: agentId,
        name: 'Fintaro · KI',
        camera: false,
        program: CALL_AGENT_PROGRAM,
      },
    ]);
    endCall(store, commsTables(store).calls.get(call.id)!);
  });

  it('keeps exactly what the agent said, live and after the call', () => {
    const viewer = viewerId(store);
    const agentId = callAgentUserId('fintaro');
    const call = startCall(store, callAgentDmId('fintaro'), viewer);
    // No scripted dialogue plays in an agent call, however long it runs.
    expect(liveTranscriptOf(store, call, Date.now() + 10 * 60_000)).toEqual([]);

    appendCallTranscript(
      store,
      call.id,
      agentId,
      'Guten Tag, ich bin Fintaro.'
    );
    appendCallTranscript(store, call.id, agentId, 'Hier ist Home.');
    appendCallTranscript(store, call.id, agentId, '   ');
    const live = liveTranscriptOf(
      store,
      commsTables(store).calls.get(call.id)!
    );
    expect(live.map((line) => line.content)).toEqual([
      'Guten Tag, ich bin Fintaro.',
      'Hier ist Home.',
    ]);
    expect(live.map((line) => line.sequenceNum)).toEqual([0, 1]);
    expect(live.every((line) => line.speakerId === agentId)).toBe(true);

    const ended = endCall(store, commsTables(store).calls.get(call.id)!);
    expect(ended.transcript.map((line) => line.content)).toEqual([
      'Guten Tag, ich bin Fintaro.',
      'Hier ist Home.',
    ]);
    // An ended call takes no more lines.
    expect(
      appendCallTranscript(store, call.id, agentId, 'Noch was.')
    ).toBeUndefined();
  });

  it('ends a silent agent call without putting words in its mouth', () => {
    const call = startCall(store, callAgentDmId('fintaro'), viewerId(store));
    expect(endCall(store, call).transcript).toEqual([]);
  });

  it('leaves no call, activity or notification behind once removed', () => {
    const agentId = callAgentUserId('fintaro');
    const dmId = callAgentDmId('fintaro');
    const tables = commsTables(store);
    const callIds = tables.calls
      .list((call) => call.channelId === dmId)
      .map((call) => call.id);
    // The earlier tests ended three calls in the agent's conversation.
    expect(callIds.length).toBeGreaterThan(0);
    expect(
      tables.activities.list((row) => row.parentId === dmId).length
    ).toBeGreaterThan(0);

    syncCallAgent(store, undefined);
    const gone = new Set([dmId, agentId, ...callIds]);
    const names = (row: object) =>
      Object.values(row).some(
        (value) =>
          (typeof value === 'string' && gone.has(value)) ||
          (Array.isArray(value) && JSON.stringify(value).includes(agentId))
      );
    expect(tables.calls.list(names)).toEqual([]);
    expect(tables.calls.list((call) => gone.has(call.id))).toEqual([]);
    expect(tables.messages.list(names)).toEqual([]);
    expect(tables.activities.list(names)).toEqual([]);
    expect(tables.notifications.list(names)).toEqual([]);
    expect(tables.channels.list(names)).toEqual([]);
    expect(users(store).get(agentId)).toBeUndefined();
  });
});

describe('the house AI as its own person', () => {
  const store = new DemoStore('de');

  beforeAll(async () => {
    setDemoStore(store);
    await store.load({
      locale: 'de',
      version: 41_209,
      seed: seedWorld,
      hooks: [],
    });
    // The answers load the live agent's catalogue; warm it once.
    await import('../../agent/persona/answer');
  }, 120_000);

  it('is the kit’s house AI only in branded worlds, without the tools', () => {
    for (const kitId of [
      'kira',
      'kira-editorial',
      'kira-sculptural',
      'kira-bento',
    ]) {
      expect(bootAgentPersona(kitId, false)?.name).toBe('Kira');
    }
    expect(bootAgentPersona('fintaro-workspace', false)?.name).toBe('Fintaro');
    // Original Macro: nothing new on the plain page.
    expect(bootAgentPersona(undefined, false)).toBeUndefined();
    expect(bootAgentPersona('macro', false)).toBeUndefined();
    // With the tools the live agent is called, Macro under Original Macro.
    expect(bootAgentPersona(undefined, true)?.name).toBe('Macro');
    expect(bootAgentPersona('kira', true)?.name).toBe('Kira');
  });

  it('offers no call in its DM while no live agent would speak there', () => {
    const dm = callAgentDmId(KIRA.id);
    expect(silentCallChannels(KIRA, false)).toEqual([dm]);
    expect(silentCallChannels(KIRA, true)).toEqual([]);
    expect(silentCallChannels(undefined, false)).toEqual([]);
    setDemoSilentCallChannels(silentCallChannels(KIRA, false));
    expect(demoCallOffered(dm)).toBe(false);
    expect(demoCallOffered('another-channel')).toBe(true);
    setDemoSilentCallChannels(silentCallChannels(KIRA, true));
    expect(demoCallOffered(dm)).toBe(true);
  });

  it('is a member of the team with an avatar and a DM that greets the viewer', () => {
    syncCallAgent(store, KIRA, { calls: false });
    const id = callAgentUserId('kira');
    const user = users(store).get(id)!;
    expect(user).toMatchObject({
      firstName: 'Kira',
      lastName: '· KI',
      isAgent: true,
    });
    expect(user.avatarUrl).toMatch(/^data:image\/svg\+xml/);
    const team = teamOf(store, viewerId(store))!;
    expect(teamMembers(store).get(memberId(team.id, id))?.role).toBe('member');

    const [greeting] = commsTables(store).messages.list(
      (message) => message.parentId === callAgentDmId('kira')
    );
    const viewer = personOf(viewerId(store))!;
    expect(greeting?.content).toContain(
      `Hallo ${viewer.firstName}, ich bin Kira, eine KI`
    );
    expect(greeting?.content).not.toContain('Fintaro');
    expect(greeting?.content).not.toContain('anrufen');
  });

  it('answers in its DM and in the thread of a mention', async () => {
    const viewer = viewerId(store);
    const ask = postMessage(store, {
      parent: { type: 'channel', id: callAgentDmId('kira') },
      senderId: viewer,
      content: 'Was kannst du?',
    });
    const reply = await answerAsHouseAi(store, ask);
    expect(reply?.senderId).toBe(callAgentUserId('kira'));
    expect(reply?.threadId).toBeNull();
    expect(reply?.content).toMatch(/^Fragen Sie mich zum Beispiel/);

    const channel = commsTables(store).channels.list(
      (row) => row.channelType !== 'direct_message'
    )[0]!;
    const mention = postMessage(store, {
      parent: { type: 'channel', id: channel.id },
      senderId: viewer,
      content: `${userMention(callAgentUserId('kira'))} wer bist du?`,
    });
    const answer = await answerAsHouseAi(store, mention);
    expect(answer?.threadId).toBe(mention.id);
    expect(answer?.content).toContain('Ich bin Kira, eine KI');

    // A message that does not address it gets no answer.
    const other = postMessage(store, {
      parent: { type: 'channel', id: channel.id },
      senderId: viewer,
      content: 'Guten Morgen zusammen',
    });
    expect(await answerAsHouseAi(store, other)).toBeUndefined();
  }, 30_000);

  it('hands a request it can show to the live agent, when one is there', async () => {
    const viewer = viewerId(store);
    const request = 'Kira, schreiben Sie ein Angebot';
    const ask = () =>
      postMessage(store, {
        parent: { type: 'channel', id: callAgentDmId('kira') },
        senderId: viewer,
        content: request,
      });
    const alone = await answerAsHouseAi(store, ask());
    expect(alone?.content).toContain('noch nicht selbst vorführen');

    const asked: string[] = [];
    const release = offerPersonaHandOver(async (text) => asked.push(text));
    try {
      const shown = await answerAsHouseAi(store, ask());
      expect(shown?.content).toContain('Gern, ich zeige es Ihnen');
      expect(asked).toEqual([request]);
    } finally {
      release();
    }
  }, 30_000);

  it('leaves its DM to itself: no colleague answers there', () => {
    expect(isHouseAiConversation(store, callAgentDmId('kira'))).toBe(true);
    syncCallAgent(store, undefined);
    expect(isHouseAiConversation(store, callAgentDmId('kira'))).toBe(false);
    const team = teamOf(store, viewerId(store))!;
    expect(
      teamMembers(store).get(memberId(team.id, callAgentUserId('kira')))
    ).toBeUndefined();
  });
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMeetingEngine } from './meeting-engine.mjs';

test('no consent means no transcription or assistance', async () => {
  const calls = [];
  const engine = createMeetingEngine({
    onEvent() {},
    transcribe: () => calls.push('audio'),
    assist: () => calls.push('text'),
  });
  engine.handle({ type: 'meeting:start', id: 'm', consent: false });
  await engine.handle({
    type: 'meeting:audio', id: 'm', sequence: 0, audio: Uint8Array.of(1),
  });
  await engine.handle({
    type: 'meeting:transcript', id: 'm', sequence: 1, final: true, text: 'Private',
  });
  assert.deepEqual(calls, []);
});

test('demo uses scripted content even with live adapters available', () => {
  const events = [];
  const calls = [];
  const engine = createMeetingEngine({
    onEvent: (event) => events.push(event),
    transcribe: () => calls.push('audio'),
    assist: () => calls.push('text'),
  });
  const started = engine.start({
    id: 'offline',
    mode: 'demo',
    consent: true,
    intervalMs: 2000,
    lines: [
      { speaker: 'Lea', text: 'Freitag?', insight: { suggestion: 'Uhrzeit klären' } },
      { speaker: 'Max', text: 'Ja.' },
    ],
  });
  engine.stop();
  assert.equal(started, true);
  assert.deepEqual(calls, []);
  assert.equal(events.find((e) => e.type === 'line')?.text, 'Freitag?');
  assert.equal(events.find((e) => e.type === 'insight')?.suggestion, 'Uhrzeit klären');
});

test('one valid audio turn reaches Astra Low once and only as text', async () => {
  const events = [];
  const audioCalls = [];
  const turns = [];
  const engine = createMeetingEngine({
    onEvent: (event) => events.push(event),
    transcribe: async ({ audio }) => {
      audioCalls.push([...audio]);
      return { speaker: 'Mia', text: 'Ich prüfe das.' };
    },
    assist: async (turn) => {
      turns.push(turn);
      return { task: 'Prüfung vorbereiten' };
    },
  });
  engine.handle({ type: 'meeting:start', id: 'm', consent: true });
  const frame = {
    type: 'meeting:audio', id: 'm', sequence: 1, audio: Uint8Array.of(2, 3),
  };
  await engine.handle({ ...frame, id: 'other' });
  await engine.handle(frame);
  await engine.handle(frame);
  engine.handle({ type: 'meeting:end', id: 'm' });
  await engine.handle({ ...frame, sequence: 2 });

  assert.deepEqual(audioCalls, [[2, 3]]);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].model, 'astra');
  assert.equal(turns[0].reasoning, 'low');
  assert.equal(turns[0].meetingId, 'm');
  assert.equal(turns[0].text, 'Ich prüfe das.');
  assert.equal('audio' in turns[0], false);
  assert.equal(events.find((e) => e.type === 'insight')?.task, 'Prüfung vorbereiten');
});

test('partial and paused turns stay private, final transcript skips ASR', async () => {
  const calls = [];
  const engine = createMeetingEngine({
    onEvent() {},
    transcribe: () => calls.push('unexpected audio'),
    assist: async ({ text }) => {
      calls.push(text);
      return { decision: 'Approved' };
    },
  });
  engine.handle({ type: 'meeting:start', id: 'm', consent: true });
  const turn = {
    type: 'meeting:transcript', id: 'm', sequence: 1, final: true, text: 'Approved',
  };
  await engine.handle({ ...turn, final: false, text: 'Appro' });
  engine.pause();
  await engine.handle({ ...turn, text: 'On hold' });
  engine.resume();
  await engine.handle(turn);
  engine.stop();
  assert.deepEqual(calls, ['Approved']);
});

test('revocation cancels in-flight assistance and suppresses late replies', async () => {
  const events = [];
  let entered;
  let finish;
  const active = new Promise((resolve) => { entered = resolve; });
  const pending = new Promise((resolve) => { finish = resolve; });
  const engine = createMeetingEngine({
    onEvent: (event) => events.push(event),
    transcribe: async () => ({ text: 'Earlier' }),
    assist: ({ signal }) => {
      entered(signal);
      return pending;
    },
  });
  engine.handle({ type: 'meeting:start', id: 'm', consent: true });
  const result = engine.handle({
    type: 'meeting:transcript', id: 'm', sequence: 0, final: true, text: 'Earlier',
  });
  const signal = await active;
  const queued = engine.handle({
    type: 'meeting:transcript', id: 'm', sequence: 1, final: true, text: 'Queued',
  });
  engine.handle({ type: 'meeting:revoke', id: 'm' });
  assert.equal(signal.aborted, true);
  finish({ decision: 'late result' });
  assert.equal(await result, false);
  assert.equal(await queued, false);
  assert.equal(events.some((e) => e.type === 'insight'), false);
  assert.equal(events.at(-1)?.status, 'revoked');
});

test('closed sessions reject delayed audio from a previous meeting', async () => {
  const turns = [];
  const engine = createMeetingEngine({
    onEvent() {},
    transcribe: async () => ({ text: 'Old meeting' }),
    assist: async ({ text }) => {
      turns.push(text);
      return {};
    },
  });
  engine.handle({ type: 'meeting:start', id: 'first', consent: true });
  const pending = engine.handle({
    type: 'meeting:audio', id: 'first', sequence: 0, audio: Uint8Array.of(7),
  });
  engine.handle({ type: 'meeting:end', id: 'first' });
  engine.handle({ type: 'meeting:start', id: 'second', consent: true });
  await engine.handle({
    type: 'meeting:transcript', id: 'second', sequence: 0, final: true, text: 'Current',
  });
  engine.stop();

  assert.equal(await pending, false);
  assert.deepEqual(turns, ['Current']);
});

test('failed transcription is redacted and the next turn still runs', async () => {
  const events = [];
  const turns = [];
  const engine = createMeetingEngine({
    onEvent: (event) => events.push(event),
    transcribe: async () => { throw new Error('confidential fixture'); },
    assist: async ({ text }) => {
      turns.push(text);
      return {};
    },
  });
  engine.handle({ type: 'meeting:start', id: 'm', consent: true });
  await engine.handle({
    type: 'meeting:audio', id: 'm', sequence: 0, audio: Uint8Array.of(12),
  });
  await engine.handle({
    type: 'meeting:transcript', id: 'm', sequence: 1, final: true, text: 'Retry',
  });
  engine.stop();
  assert.equal(events.find((e) => e.type === 'error')?.code, 'transcription-failed');
  assert.equal(JSON.stringify(events).includes('confidential fixture'), false);
  assert.deepEqual(turns, ['Retry']);
});

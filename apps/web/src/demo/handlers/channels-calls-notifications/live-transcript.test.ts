/**
 * The live transcript of a running call: lines appear as time passes, keep
 * their ids, and ending the call keeps exactly the lines spoken so far.
 *
 *   bunx vitest run --project demo src/demo/handlers/channels-calls-notifications
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { endCall, liveTranscriptOf, startCall } from './calls';
import './index';
import {
  LIVE_PRE_ROLL_LINES,
  liveScriptOf,
  liveSpeakers,
  lineOffsetMs,
  releasedLiveTranscript,
} from './live-transcript';
import { type CallRow, commsTables, viewerId } from './model';

const START = Date.parse('2026-12-07T10:00:00.000Z');

function call(overrides: Partial<CallRow> = {}): CallRow {
  return {
    id: 'call-1',
    channelId: 'channel-1',
    customName: null,
    createdBy: 'user-a',
    startedAt: new Date(START).toISOString(),
    endedAt: null,
    isActive: true,
    participants: [],
    guests: [],
    invitees: [],
    declinedBy: [],
    summary: null,
    transcript: [],
    shareWithTeam: true,
    discussion: 'channel_thread',
    meetingId: null,
    recording: false,
    liveColleagues: ['user-b'],
    ...overrides,
  };
}

describe('released lines', () => {
  const row = call();
  const script = liveScriptOf(row, 'en', 'viewer');
  const at = (ms: number) =>
    releasedLiveTranscript(row, script, row.startedAt, START + ms);

  it('releases one line every 5 to 7 seconds', () => {
    expect(at(0)).toEqual([]);
    for (let index = 1; index < script.length; index += 1) {
      const gap = lineOffsetMs(index) - lineOffsetMs(index - 1);
      expect(gap).toBeGreaterThanOrEqual(5000);
      expect(gap).toBeLessThanOrEqual(7000);
    }
    const counts = [10_000, 30_000, 60_000, 120_000].map((ms) => at(ms).length);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[3]).toBeGreaterThan(counts[0]!);
    expect(at(10 * 60_000)).toHaveLength(script.length);
  });

  it('keeps ids, order and times stable across reads', () => {
    const early = at(30_000);
    const late = at(90_000);
    expect(late.slice(0, early.length)).toEqual(early);
    expect(late.map((line) => line.transcriptId)).toEqual(
      late.map((_, index) => `call-1:live:${index}`)
    );
    expect(late.map((line) => line.sequenceNum)).toEqual(
      late.map((_, index) => index)
    );
    for (const line of late) {
      expect(Date.parse(line.startedAt)).toBeGreaterThan(START);
      expect(Date.parse(line.endedAt!)).toBeLessThanOrEqual(START + 90_000);
    }
  });

  it('speaks in turn without the viewer, unless that leaves one voice', () => {
    expect(liveSpeakers(call(), 'viewer')).toEqual(['user-a', 'user-b']);
    expect(liveSpeakers(call({ createdBy: 'viewer' }), 'viewer')).toEqual([
      'user-b',
      'viewer',
    ]);
    expect(script.slice(0, 4).map((line) => line.speakerId)).toEqual([
      'user-a',
      'user-b',
      'user-a',
      'user-b',
    ]);
  });

  it('plays a call’s own script when it has one', () => {
    const own = call({ liveScript: [{ speakerId: 'user-b', content: 'Hi' }] });
    expect(liveScriptOf(own, 'de', 'viewer')).toEqual([
      { speakerId: 'user-b', content: 'Hi' },
    ]);
  });
});

describe.each(['de', 'en'] as const)(
  'calls in the demo world (%s)',
  (locale) => {
    const store = new DemoStore(locale);

    beforeAll(async () => {
      setDemoStore(store);
      await store.load({ locale, version: 41_207, seed: seedWorld, hooks: [] });
    });

    it('shows the seeded pairing call’s first lines at once, then more', () => {
      const tables = commsTables(store);
      const live = tables.calls.get(ids.uuid('call:live-pairing'))!;
      expect(live.isActive).toBe(true);
      expect(live.liveScript!.length).toBeGreaterThanOrEqual(20);
      const now = Date.now();
      const first = liveTranscriptOf(store, live, now);
      expect(first).toHaveLength(LIVE_PRE_ROLL_LINES);
      expect(first[0]!.transcriptId).toBe(`${live.id}:live:0`);
      expect(first[0]!.content).toBe(live.liveScript![0]!.content);
      const speakers = new Set(first.map((line) => line.speakerId));
      expect([...speakers].sort()).toEqual(
        [...(live.liveColleagues ?? [])].sort()
      );
      // The start is kept, so a later read extends the same lines.
      const stored = tables.calls.get(live.id)!;
      expect(stored.liveScriptFrom).toBeTruthy();
      const later = liveTranscriptOf(store, stored, now + 30_000);
      expect(later.length).toBeGreaterThan(first.length);
      expect(later.slice(0, first.length)).toEqual(first);
    });

    it('ends a call with exactly the lines spoken so far', () => {
      const channel = commsTables(store).channels.list()[0]!;
      const started = startCall(store, channel.id, viewerId(store));
      const backdated = commsTables(store).calls.update(started.id, {
        startedAt: new Date(Date.now() - 40_000).toISOString(),
        liveScriptFrom: new Date(Date.now() - 40_000).toISOString(),
      })!;
      const spoken = liveTranscriptOf(store, backdated);
      expect(spoken.length).toBeGreaterThan(2);
      const ended = endCall(store, backdated);
      expect(ended.isActive).toBe(false);
      // A line may finish in the milliseconds between the read and the end.
      expect(ended.transcript.slice(0, spoken.length)).toEqual(spoken);
      expect(ended.transcript.length - spoken.length).toBeLessThanOrEqual(1);
      expect(
        ended.transcript.every((line) =>
          line.transcriptId.startsWith(`${started.id}:live:`)
        )
      ).toBe(true);
      expect(ended.summary).toBeTruthy();
      // An ended call's transcript no longer grows.
      expect(liveTranscriptOf(store, ended, Date.now() + 600_000)).toEqual(
        ended.transcript
      );
    });

    it('falls back to the wrap-up when nothing was said yet', () => {
      const channel = commsTables(store).channels.list()[1]!;
      const started = startCall(store, channel.id, viewerId(store));
      const ended = endCall(store, started);
      expect(ended.transcript.length).toBeGreaterThan(0);
      expect(
        ended.transcript.every((line) => !line.transcriptId.includes(':live:'))
      ).toBe(true);
    });
  }
);

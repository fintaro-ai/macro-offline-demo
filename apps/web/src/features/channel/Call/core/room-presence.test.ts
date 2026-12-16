import { describe, expect, it } from 'vitest';
import {
  audienceOf,
  roomRoster,
  viewerPresence,
  withRoomOccupants,
} from './room-presence';

describe('roomRoster', () => {
  it('lists the people still in the room, the viewer first', () => {
    const roster = roomRoster({
      participants: [
        { userId: 'ana', joinedAt: '2026-12-16T09:00:00Z' },
        { userId: 'bo', joinedAt: '2026-12-16T09:05:00Z' },
        { userId: 'cem', joinedAt: '2026-12-16T09:10:00Z' },
      ],
      viewerId: 'cem',
    });

    expect(roster.map((occupant) => occupant.userId)).toEqual([
      'cem',
      'ana',
      'bo',
    ]);
    expect(roster[0].isViewer).toBe(true);
  });

  it('leaves out whoever already left', () => {
    const roster = roomRoster({
      participants: [
        { userId: 'ana', joinedAt: '2026-12-16T09:00:00Z' },
        {
          userId: 'bo',
          joinedAt: '2026-12-16T09:05:00Z',
          leftAt: '2026-12-16T09:30:00Z',
        },
      ],
    });

    expect(roster.map((occupant) => occupant.userId)).toEqual(['ana']);
  });

  it('lists someone who rejoined once, at their newest join', () => {
    const roster = roomRoster({
      participants: [
        {
          userId: 'ana',
          joinedAt: '2026-12-16T09:00:00Z',
          leftAt: '2026-12-16T09:20:00Z',
        },
        { userId: 'bo', joinedAt: '2026-12-16T09:10:00Z' },
        { userId: 'ana', joinedAt: '2026-12-16T09:40:00Z' },
      ],
    });

    expect(roster.map((occupant) => occupant.userId)).toEqual(['bo', 'ana']);
  });

  it('keeps agents out of the face strip', () => {
    const roster = roomRoster({
      participants: [
        { userId: 'ana', joinedAt: '2026-12-16T09:00:00Z' },
        { userId: 'agent-1', joinedAt: '2026-12-16T09:01:00Z' },
      ],
      agentUserIds: ['agent-1'],
    });

    expect(roster.map((occupant) => occupant.userId)).toEqual(['ana']);
  });

  it('marks only the people with an open microphone as audible', () => {
    const roster = roomRoster({
      participants: [
        { userId: 'ana', joinedAt: '2026-12-16T09:00:00Z' },
        { userId: 'bo', joinedAt: '2026-12-16T09:05:00Z' },
      ],
      audibleUserIds: ['bo'],
    });

    expect(roster).toEqual([
      { userId: 'ana', presence: 'listening', isViewer: false },
      { userId: 'bo', presence: 'audible', isViewer: false },
    ]);
  });
});

describe('viewerPresence', () => {
  it('is away while the viewer is not in the room', () => {
    const roster = roomRoster({
      participants: [{ userId: 'ana', joinedAt: '2026-12-16T09:00:00Z' }],
      viewerId: 'cem',
    });

    expect(viewerPresence(roster)).toBe('away');
  });

  it('is listening for the normal way in', () => {
    const roster = roomRoster({
      participants: [{ userId: 'cem', joinedAt: '2026-12-16T09:00:00Z' }],
      viewerId: 'cem',
    });

    expect(viewerPresence(roster)).toBe('listening');
  });
});

describe('audienceOf', () => {
  it('reports nobody hearing a listener', () => {
    const roster = roomRoster({
      participants: [
        { userId: 'cem', joinedAt: '2026-12-16T09:00:00Z' },
        { userId: 'ana', joinedAt: '2026-12-16T09:05:00Z' },
        { userId: 'bo', joinedAt: '2026-12-16T09:06:00Z' },
      ],
      viewerId: 'cem',
      audibleUserIds: ['ana'],
    });

    expect(audienceOf(roster)).toEqual({ inRoom: 3, hearingViewer: 0 });
  });

  it('counts the others once the viewer is audible', () => {
    const roster = roomRoster({
      participants: [
        { userId: 'cem', joinedAt: '2026-12-16T09:00:00Z' },
        { userId: 'ana', joinedAt: '2026-12-16T09:05:00Z' },
        { userId: 'bo', joinedAt: '2026-12-16T09:06:00Z' },
      ],
      viewerId: 'cem',
      audibleUserIds: ['cem'],
    });

    expect(audienceOf(roster)).toEqual({ inRoom: 3, hearingViewer: 2 });
  });

  it('counts nobody in an empty room', () => {
    expect(audienceOf([])).toEqual({ inRoom: 0, hearingViewer: 0 });
  });
});

describe('withRoomOccupants', () => {
  it('adds a row for each person in the room who has none', () => {
    const merged = withRoomOccupants(
      [{ userId: 'ana', joinedAt: '2026-12-16T09:00:00Z', leftAt: null }],
      ['ana', 'bo'],
      '2026-12-16T09:10:00Z'
    );

    expect(merged).toEqual([
      { userId: 'ana', joinedAt: '2026-12-16T09:00:00Z', leftAt: null },
      { userId: 'bo', joinedAt: '2026-12-16T09:10:00Z', leftAt: null },
    ]);
  });

  it('keeps a real join time instead of the fallback', () => {
    const merged = withRoomOccupants(
      [{ userId: 'ana', joinedAt: '2026-12-16T09:00:00Z', leftAt: null }],
      ['ana'],
      '2026-12-16T09:10:00Z'
    );

    expect(merged).toEqual([
      { userId: 'ana', joinedAt: '2026-12-16T09:00:00Z', leftAt: null },
    ]);
  });

  it('brings back someone who left and is in the room again', () => {
    const merged = withRoomOccupants(
      [
        {
          userId: 'ana',
          joinedAt: '2026-12-16T09:00:00Z',
          leftAt: '2026-12-16T09:04:00Z',
        },
      ],
      ['ana'],
      '2026-12-16T09:10:00Z'
    );

    expect(roomRoster({ participants: merged })).toEqual([
      { userId: 'ana', presence: 'listening', isViewer: false },
    ]);
  });

  it('leaves the record alone when the room holds nobody else', () => {
    const participants = [
      { userId: 'ana', joinedAt: '2026-12-16T09:00:00Z', leftAt: null },
    ];

    expect(withRoomOccupants(participants, [], '2026-12-16T09:10:00Z')).toEqual(
      participants
    );
  });
});

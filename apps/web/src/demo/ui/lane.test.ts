import { describe, expect, it } from 'vitest';
import { laneSummary, parseLaneInfo } from './lane';

const LANE_JSON = {
  lane: 'team-a',
  main: { sha: '0123456789abcdef0123456789abcdef01234567' },
  merged: [
    { number: 12, branch: 'team-a/one', sha: 'a1' },
    { number: 13, branch: 'team-a/two', sha: 'b2' },
  ],
  skipped: [
    { number: 14, branch: 'team-a/three', sha: 'c3', reason: 'conflict' },
  ],
  fingerprint: 'f',
  builtAt: '2026-12-15T10:00:00.000Z',
};

describe('the lane marker', () => {
  it('names main’s short commit, the merged and the left-out pull requests', () => {
    const info = parseLaneInfo(LANE_JSON, 'team-a');
    if (!info) throw new Error('lane.json parses');

    expect(laneSummary(info)).toEqual({
      lane: 'team-a',
      mainSha: '0123456',
      pulls: '#12, #13',
      skipped: '#14',
      skippedCount: 1,
    });
  });

  it('ignores another lane’s or a malformed lane.json', () => {
    expect(parseLaneInfo(LANE_JSON, 'team-b')).toBeUndefined();
    expect(parseLaneInfo({ lane: 'team-a' }, 'team-a')).toBeUndefined();
    expect(parseLaneInfo('<html>', 'team-a')).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { isHiredAgent } from './format';

describe('isHiredAgent', () => {
  it('counts working, idle and paused agents but not requested or let-go ones', () => {
    const team = [
      { status: 'running' },
      { status: 'active' },
      { status: 'idle' },
      { status: 'paused' },
      { status: 'error' },
      { status: 'pending_approval' },
      { status: 'terminated' },
    ];

    expect(team.filter(isHiredAgent)).toEqual([
      { status: 'running' },
      { status: 'active' },
      { status: 'idle' },
      { status: 'paused' },
      { status: 'error' },
    ]);
  });
});

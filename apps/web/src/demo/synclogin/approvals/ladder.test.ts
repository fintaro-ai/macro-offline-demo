import { describe, expect, it } from 'vitest';
import {
  availableMethods,
  compareApprovals,
  DEFAULT_LADDER,
  GESTURES,
  ladder,
  needsVerification,
  resetLadder,
  setLevelMethod,
  setSecurityKey,
} from './ladder';
import { sampleApprovals } from './sample';

describe('security ladder', () => {
  it('asks more the more a level can do', () => {
    expect(GESTURES.quick).toEqual({ kind: 'tap' });
    const standard = GESTURES.standard;
    const critical = GESTURES.critical;
    expect(standard.kind).toBe('hold');
    expect(critical.kind).toBe('hold');
    if (standard.kind === 'hold' && critical.kind === 'hold') {
      expect(critical.ms).toBeGreaterThan(standard.ms);
    }
    expect(needsVerification(DEFAULT_LADDER.quick)).toBe(false);
    expect(needsVerification(DEFAULT_LADDER.critical)).toBe(true);
  });

  it('changes one level and resets to the defaults', () => {
    setLevelMethod('standard', 'security-key');
    expect(ladder.standard).toBe('security-key');
    expect(ladder.critical).toBe(DEFAULT_LADDER.critical);
    resetLadder();
    expect({ ...ladder }).toEqual(DEFAULT_LADDER);
  });
});

describe('security key', () => {
  it('is offered only once registered, and its removal resets its levels', () => {
    expect(availableMethods()).not.toContain('security-key');
    setSecurityKey(true);
    expect(availableMethods()).toContain('security-key');
    setLevelMethod('critical', 'security-key');
    setSecurityKey(false);
    expect(ladder.critical).toBe(DEFAULT_LADDER.critical);
    expect(availableMethods()).not.toContain('security-key');
  });
});

describe('approval order', () => {
  it('puts the most urgent first: priority, then level, then age', () => {
    const now = new Date('2026-12-16T12:00:00Z');
    const ids = sampleApprovals(now)
      .sort(compareApprovals)
      .map((approval) => approval.id);
    expect(ids).toEqual([
      'payment',
      'contract',
      'document',
      'call',
      'meeting',
      'email',
    ]);
  });

  it('breaks a priority tie by level before age', () => {
    const at = new Date('2026-12-16T12:00:00Z');
    const older = new Date(at.getTime() - 60_000);
    const quick = {
      priority: 3 as const,
      level: 'quick' as const,
      requestedAt: older,
    };
    const critical = {
      priority: 3 as const,
      level: 'critical' as const,
      requestedAt: at,
    };
    expect(compareApprovals(critical, quick)).toBeLessThan(0);
  });
});

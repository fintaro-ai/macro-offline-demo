import { afterEach, describe, expect, it } from 'vitest';
import {
  AGENT_SPEED_STEPS,
  AGENT_SPEED_STORAGE_KEY,
  atSpeed,
  parseAgentSpeed,
  rememberAgentSpeed,
  rememberedAgentSpeed,
  speedOf,
  speedStep,
} from './speed';

afterEach(() => localStorage.clear());

describe('parseAgentSpeed', () => {
  it('reads the step names and their German words', () => {
    expect(parseAgentSpeed('slow')).toBe(0.5);
    expect(parseAgentSpeed('Langsam')).toBe(0.5);
    expect(parseAgentSpeed(' normal ')).toBe(1);
    expect(parseAgentSpeed('FAST')).toBe(1.5);
    expect(parseAgentSpeed('schnell')).toBe(1.5);
    expect(parseAgentSpeed('Turbo')).toBe(2.5);
  });

  it('takes a number to the nearest step', () => {
    expect(parseAgentSpeed('1.5')).toBe(1.5);
    expect(parseAgentSpeed('1,5x')).toBe(1.5);
    expect(parseAgentSpeed('0.5×')).toBe(0.5);
    expect(parseAgentSpeed('2')).toBe(1.5);
    expect(parseAgentSpeed('2,3x')).toBe(2.5);
    expect(parseAgentSpeed('0.7')).toBe(0.5);
    expect(parseAgentSpeed('0.8')).toBe(1);
  });

  it('refuses what names no speed', () => {
    expect(parseAgentSpeed(null)).toBeUndefined();
    expect(parseAgentSpeed('')).toBeUndefined();
    expect(parseAgentSpeed('rasend')).toBeUndefined();
    expect(parseAgentSpeed('0')).toBeUndefined();
    expect(parseAgentSpeed('-1')).toBeUndefined();
    expect(parseAgentSpeed('99')).toBeUndefined();
    expect(parseAgentSpeed('NaN')).toBeUndefined();
  });
});

describe('speed steps', () => {
  it('go from slow over normal and fast to turbo', () => {
    expect(AGENT_SPEED_STEPS.map((step) => step.speed)).toEqual([
      0.5, 1, 1.5, 2.5,
    ]);
    expect(speedOf('normal')).toBe(1);
    expect(speedStep(1.2).id).toBe('normal');
    expect(speedStep(1.3).id).toBe('fast');
    expect(speedStep(0.1).id).toBe('slow');
    expect(speedStep(3).id).toBe('turbo');
  });

  it('divide script time by the speed', () => {
    expect(atSpeed(1500, 1.5)).toBe(1000);
    expect(atSpeed(1000, 0.5)).toBe(2000);
    expect(atSpeed(1000, 1)).toBe(1000);
    // No speed ever stretches a wait without end.
    expect(atSpeed(100, 0)).toBe(1000);
  });
});

describe('the remembered speed', () => {
  it('is normal for a new viewer', () => {
    expect(rememberedAgentSpeed()).toBe(1);
  });

  it('keeps the step chosen last', () => {
    rememberAgentSpeed(0.5);
    expect(localStorage.getItem(AGENT_SPEED_STORAGE_KEY)).toBe('slow');
    expect(rememberedAgentSpeed()).toBe(0.5);

    rememberAgentSpeed(2);
    expect(rememberedAgentSpeed()).toBe(1.5);
  });

  it('ignores what it cannot read', () => {
    localStorage.setItem(AGENT_SPEED_STORAGE_KEY, 'warp');
    expect(rememberedAgentSpeed()).toBe(1);
    rememberAgentSpeed(0);
    expect(localStorage.getItem(AGENT_SPEED_STORAGE_KEY)).toBe('warp');
  });
});

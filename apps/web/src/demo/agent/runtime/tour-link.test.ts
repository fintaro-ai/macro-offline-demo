import { afterEach, describe, expect, it, vi } from 'vitest';
import { rememberAfterReload, takeResumeNote } from './resume';
import { rememberedAgentSpeed } from './speed';
import { applyTourBootParam } from './tour-link';

function visit(search: string): void {
  history.replaceState(null, '', `/demo/${search}#/mail`);
}

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  visit('');
});

describe('applyTourBootParam', () => {
  it('starts the tour at the speed the link names and removes both', () => {
    visit('?demo-tools&demo-tour=tastatur&demo-tour-speed=slow');
    applyTourBootParam();

    // `?demo-tools` stays (written `demo-tools=`, which reads the same).
    expect([...new URLSearchParams(location.search).keys()]).toEqual([
      'demo-tools',
    ]);
    expect(location.hash).toBe('#/mail');
    expect(takeResumeNote()).toEqual({
      kind: 'run',
      chapterId: 'tastatur',
      speed: 0.5,
      link: true,
    });
    expect(rememberedAgentSpeed()).toBe(0.5);
  });

  it('remembers a speed without starting anything', () => {
    visit('?demo-tour-speed=schnell');
    applyTourBootParam();

    expect(location.search).toBe('');
    expect(takeResumeNote()).toBeUndefined();
    expect(rememberedAgentSpeed()).toBe(1.5);
  });

  it('drops a speed it cannot read and keeps the one chosen before', () => {
    localStorage.setItem('macro-demo:agent-speed', 'fast');
    visit('?demo-tour&demo-tour-speed=warp');
    applyTourBootParam();

    expect(location.search).toBe('');
    expect(takeResumeNote()).toEqual({ kind: 'run', link: true });
    expect(rememberedAgentSpeed()).toBe(1.5);
  });

  it('leaves a link without either alone', () => {
    visit('?demo-tools');
    applyTourBootParam();

    expect(location.search).toBe('?demo-tools');
    expect(takeResumeNote()).toBeUndefined();
  });
});

describe("a link's tour note", () => {
  it('waits for a cold first load longer than a reload note does', () => {
    vi.useFakeTimers({ now: 0 });
    visit('?demo-tour=onboarding');
    applyTourBootParam();

    vi.setSystemTime(2 * 60_000);
    expect(takeResumeNote()).toEqual({
      kind: 'run',
      chapterId: 'onboarding',
      link: true,
    });
  });

  it('is gone after five minutes', () => {
    vi.useFakeTimers({ now: 0 });
    visit('?demo-tour');
    applyTourBootParam();

    vi.setSystemTime(5 * 60_000 + 1);
    expect(takeResumeNote()).toBeUndefined();
  });

  it('leaves a reload note its one minute', () => {
    vi.useFakeTimers({ now: 0 });
    rememberAfterReload({ kind: 'run', chapterId: 'tastatur' });

    vi.setSystemTime(60_000 + 1);
    expect(takeResumeNote()).toBeUndefined();
  });
});

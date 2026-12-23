import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatPairs, serialize } from '../../url-state/params';
import { AGENT_CHAPTERS } from '../scripts';
import { CHOICE_ID } from '../show/practice/scene-ids';
import { rememberAfterReload, takeResumeNote } from './resume';
import { rememberedAgentSpeed } from './speed';
import { applyTourBootParam, openLesson } from './tour-link';
import { requestedTour, tourChapterIds } from './tour-request';

// Checking the chapter registry needs neither the sidebar nor translation data.
vi.mock('@components/app/sidebar-next/nav-items', () => ({
  SIDEBAR_NEXT_NAV_ITEMS: [],
}));
vi.mock('@app/lib/i18n', () => ({}));

function visit(search: string): void {
  history.replaceState(null, '', `/demo/${search}#/mail`);
}

/** A fresh `../../tools`, read as a demo build (or not) reads it. */
async function freshTools(demo = true) {
  vi.stubEnv('VITE_DEMO_MODE', demo ? 'true' : 'false');
  vi.resetModules();
  return import('../../tools');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  localStorage.clear();
  visit('');
});

describe('applyTourBootParam', () => {
  it('accepts links to exactly the registered chapters', () => {
    expect(new Set(tourChapterIds())).toEqual(
      new Set(AGENT_CHAPTERS.map((chapter) => chapter.id))
    );
  });

  it.each([
    'demo-tour=%21',
    'demo-tour=%20',
    'demo-tour=unknown-chapter',
    'demo-tour=task-steps',
    'demo-tour&demo-tour=tastatur',
    'demo-tour=tastatur&demo-tour=tastatur',
    'demo-tools=off&demo-tour=tastatur',
  ])('rejects %s without running even a pending tour', async (query) => {
    rememberAfterReload({ kind: 'run' });
    visit(`?${query}&demo-tour-speed=slow&keep=1`);
    const tools = await freshTools();
    applyTourBootParam();

    expect(takeResumeNote()).toBeUndefined();
    expect(rememberedAgentSpeed()).toBe(1);
    expect(tools.DEMO_TOOLS).toBe(false);
    expect(localStorage.getItem(tools.DEMO_TOOLS_STORAGE_KEY)).toBeNull();
    expect(location.search).toContain('keep=1');
    expect(location.search).not.toContain('demo-tour');
    expect(location.hash).toBe('#/mail');
  });

  it.each([
    ['?demo-tour', undefined],
    ['?demo-tour=tour', undefined],
    ['?demo-tour=TASTATUR', 'tastatur'],
  ] as const)(
    'enables tools for %s on this visit only',
    async (search, chapterId) => {
      visit(search);
      const tools = await freshTools();
      applyTourBootParam();

      expect(tools.DEMO_TOOLS).toBe(true);
      expect(localStorage.getItem(tools.DEMO_TOOLS_STORAGE_KEY)).toBeNull();
      expect(takeResumeNote()).toEqual({ kind: 'run', chapterId, link: true });
    }
  );

  it.each(['?demo-tour', '?demo-tour=tastatur'])(
    'leaves tools off for %s outside a demo build',
    async (search) => {
      visit(search);
      const tools = await freshTools(false);

      expect(tools.DEMO_TOOLS).toBe(false);
      expect(localStorage.getItem(tools.DEMO_TOOLS_STORAGE_KEY)).toBeNull();
    }
  );

  it('respects explicit tools even with a bad tour', async () => {
    visit('?demo-tools&demo-tour=!');
    const tools = await freshTools();
    applyTourBootParam();

    expect(tools.DEMO_TOOLS).toBe(true);
    expect(localStorage.getItem(tools.DEMO_TOOLS_STORAGE_KEY)).toBe('1');
    expect(takeResumeNote()).toBeUndefined();
  });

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

  it('leaves a tutorial in the address, for a reload to open it again', () => {
    const link =
      '?demo-tour=kira-tag&demo-tour-mode=lernen&demo-tour-act=dein-ja';
    visit(`${link}&demo-tour-speed=fast`);
    applyTourBootParam();

    expect(location.search).toBe(link);
    expect(openLesson()).toBe('kira-tag');
    expect(takeResumeNote()).toMatchObject({ learn: true, act: 'dein-ja' });
  });

  it('comes back to a tutorial’s tiles, as the open one stands in the address', () => {
    const search = formatPairs(
      serialize({ lesson: 'kira-tag' }, {}, 'address')
    );
    expect(requestedTour(new URLSearchParams(search))).toEqual({
      chapterId: 'kira-tag',
      learn: true,
      act: CHOICE_ID,
    });
  });

  it('takes a show that is only watched out of the address', () => {
    visit('?demo-tour=kira-tag&demo-tour-act=dein-ja');
    applyTourBootParam();

    expect(location.search).toBe('');
    expect(openLesson()).toBeUndefined();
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

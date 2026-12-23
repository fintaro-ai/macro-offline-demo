import {
  type DemoShellSurface,
  onDemoShellRequest,
} from '@app/demo/ui/visibility';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HelpMenu } from './help-menu';

const mocks = vi.hoisted(() => ({ tools: true, lesson: true }));

vi.mock('@app/demo/mode', () => ({ DEMO_MODE: true }));
vi.mock('@app/demo/tools', () => ({
  get DEMO_TOOLS() {
    return mocks.tools;
  },
}));
vi.mock('@app/demo/settings/access', () => ({
  demoAgentOffered: () => true,
  demoLessonOffered: () => mocks.lesson,
  demoShows: () => true,
}));
vi.mock('@app/features/video-tutorials/primitives/create-support-link', () => ({
  createSupportLink: () => ({ channelId: () => undefined, open: vi.fn() }),
}));

const EXAMPLES = 'See examples and try them';

async function openMenu() {
  render(() => <HelpMenu />);
  fireEvent.keyDown(screen.getByRole('button', { name: 'Help' }), {
    key: 'Enter',
  });
  await screen.findAllByRole('menuitem');
}

afterEach(() => {
  cleanup();
  mocks.tools = true;
  mocks.lesson = true;
});

describe('the examples in the help menu', () => {
  it('come first, and ask the shell for the tutorial', async () => {
    const asked: DemoShellSurface[] = [];
    const stop = onDemoShellRequest((surface) => asked.push(surface));
    await openMenu();
    const examples = screen.getByRole('menuitem', { name: EXAMPLES });
    expect(screen.getAllByRole('menuitem')[0]).toBe(examples);

    examples.focus();
    fireEvent.keyDown(examples, { key: 'Enter' });
    expect(asked).toEqual(['lesson']);
    stop();
  });

  it.each([
    { tools: true, lesson: false },
    { tools: false, lesson: true },
  ])('stay away with $tools tools and $lesson tutorial', async (state) => {
    Object.assign(mocks, state);
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: EXAMPLES })).toBeNull();
  });
});

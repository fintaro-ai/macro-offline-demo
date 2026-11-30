import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import {
  TutorialPill,
  TutorialRow,
  TutorialSidebarItem,
} from './views/BlockTutorial';

describe('tutorials switched off', () => {
  afterEach(cleanup);

  it('renders no entry for any variant', () => {
    const { container } = render(() => (
      <>
        <TutorialRow tutorial="crm" />
        <TutorialPill tutorial="crm" />
        <TutorialSidebarItem tutorial="crm" />
      </>
    ));
    expect(container.textContent).toBe('');
  });
});

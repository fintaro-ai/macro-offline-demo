import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { CallSourceBadge } from './CallSourceBadge';

afterEach(cleanup);

describe('CallSourceBadge', () => {
  it('names the app an imported call came from', () => {
    const { container } = render(() => (
      <CallSourceBadge source={{ provider: 'dialpad', externalUrl: null }} />
    ));
    expect(container.textContent).toBe('Dialpad');
  });

  it('shows a label in place of the provider, never on a Macro call', () => {
    const imported = render(() => (
      <CallSourceBadge
        source={{ provider: 'dialpad', externalUrl: null }}
        label="Phone"
      />
    ));
    expect(imported.container.textContent).toBe('Phone');

    const own = render(() => (
      <CallSourceBadge
        source={{ provider: 'macro', externalUrl: null }}
        label="Phone"
      />
    ));
    expect(own.container.textContent).toBe('');
  });
});

import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { SharedArtifactPage } from './shared-artifact-page';

afterEach(cleanup);

describe('SharedArtifactPage', () => {
  it('shows the page alone in a sandboxed frame, with a small footer', () => {
    render(() => (
      <SharedArtifactPage
        view={{ t: 'ready', name: 'Pipeline', html: '<p>hello</p>' }}
      />
    ));
    const frame = screen.getByTitle('Pipeline') as HTMLIFrameElement;
    expect(frame.getAttribute('srcdoc')).toBe('<p>hello</p>');
    // Scripts run; the page cannot reach the app or navigate it.
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(screen.getByText('Made with Macro')).toBeTruthy();
    expect(screen.getByText('View only')).toBeTruthy();
    // No app chrome: no navigation, no header, no buttons.
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('says it is loading', () => {
    render(() => <SharedArtifactPage view={{ t: 'loading' }} />);
    expect(screen.getByRole('status').textContent).toBe('Loading page');
  });

  it('says when the page is not available', () => {
    render(() => <SharedArtifactPage view={{ t: 'unavailable' }} />);
    expect(screen.getByRole('alert').textContent).toContain(
      'This page isn’t available'
    );
    expect(screen.queryByTitle(/./)).toBeNull();
  });
});

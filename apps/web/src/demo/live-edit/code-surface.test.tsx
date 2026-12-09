import { render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearLiveCode,
  publishLiveCode,
  resetLiveCodeBridge,
} from './code-bridge';
import { LiveCodeSurface } from './code-surface';

afterEach(() => resetLiveCodeBridge());

function mount(documentId: string | undefined, onText = vi.fn()) {
  const view = render(() => (
    <LiveCodeSurface
      documentId={documentId}
      onText={onText}
      source={() => <div data-testid="source">source</div>}
      preview={(html) => <div data-testid="preview">{html()}</div>}
    >
      <div data-testid="body">body</div>
    </LiveCodeSurface>
  ));
  return { view, onText };
}

describe('LiveCodeSurface', () => {
  it('is the block body and nothing else until a frame is published', () => {
    const { onText } = mount('doc');
    expect(screen.getByTestId('body')).toBeTruthy();
    expect(screen.queryByTestId('preview')).toBeNull();
    expect(document.querySelector('[data-demo-live-panel]')).toBeNull();
    expect(onText).not.toHaveBeenCalled();
  });

  it('hands every frame text to the host and ignores other files', () => {
    const { onText } = mount('doc');
    publishLiveCode('doc', { text: 'one' });
    publishLiveCode('other', { text: 'nope' });
    publishLiveCode('doc', { text: 'one two' });
    expect(onText.mock.calls.map((call) => call[0])).toEqual([
      'one',
      'one two',
    ]);
  });

  it('shows source beside the preview for a split frame, then the body again', () => {
    mount('doc');
    publishLiveCode('doc', { text: 'x', split: true, preview: '<p>hi</p>' });
    expect(screen.getByTestId('source')).toBeTruthy();
    expect(screen.getByTestId('preview').textContent).toBe('<p>hi</p>');
    publishLiveCode('doc', { text: 'xy', split: true, preview: '<p>hi!</p>' });
    expect(screen.getByTestId('preview').textContent).toBe('<p>hi!</p>');
    clearLiveCode('doc');
    expect(screen.getByTestId('body')).toBeTruthy();
    expect(screen.queryByTestId('preview')).toBeNull();
  });

  it('shows the run panel with its state and lines, and takes it away on clear', () => {
    mount('doc');
    publishLiveCode('doc', {
      text: 'x',
      panel: {
        title: 'Run',
        state: 'failed',
        lines: [
          { text: 'ok   a', tone: 'ok' },
          { text: 'FAIL b', tone: 'fail' },
        ],
      },
    });
    const panel = document.querySelector('[data-demo-live-panel]');
    expect(panel?.getAttribute('data-state')).toBe('failed');
    expect(panel?.textContent).toContain('Run');
    expect(panel?.textContent).toContain('FAIL b');
    expect(screen.getByRole('log').children).toHaveLength(2);
    clearLiveCode('doc');
    expect(document.querySelector('[data-demo-live-panel]')).toBeNull();
  });

  it('starts from the frame already published when it mounts later', () => {
    publishLiveCode('doc', { text: 'early', split: true, preview: 'p' });
    const { onText } = mount('doc');
    expect(onText).toHaveBeenCalledWith('early');
    expect(screen.getByTestId('preview').textContent).toBe('p');
  });

  it('subscribes to nothing without a document id', () => {
    const { onText } = mount(undefined);
    publishLiveCode('doc', { text: 'x' });
    expect(onText).not.toHaveBeenCalled();
  });
});

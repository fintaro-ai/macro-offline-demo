import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { DraftOriginBar } from './draft-origin-bar';

afterEach(cleanup);

describe('DraftOriginBar', () => {
  it('links what else the suggestion cites', () => {
    render(() => (
      <DraftOriginBar onRewrite={() => undefined}>
        <button type="button">Offer</button>
      </DraftOriginBar>
    ));
    expect(screen.getByText('Drafted by Macro')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Offer' })).toBeDefined();
  });

  it('signs with a demo kit’s own AI and lists no sources', () => {
    render(() => (
      <DraftOriginBar author="Kira" onRewrite={() => undefined}>
        <button type="button">Offer</button>
      </DraftOriginBar>
    ));
    expect(screen.getByText('Drafted by Kira')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Offer' })).toBeNull();
  });
});

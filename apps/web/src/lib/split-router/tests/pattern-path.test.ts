import { describe, expect, it } from 'vitest';
import { defineRoute } from '../routes/define';
import { createRoutesManifest, decodePane } from '../routes/manifest';
import { routePatternPath } from '../routes/pattern-path';

const parent = defineRoute({ id: 'app', path: 'app' });
const channel = defineRoute({ id: 'channel', path: 'channel/:channelId' });
const legacy = defineRoute({ id: 'legacy', path: ':type/:id' });
const booking = defineRoute({ id: 'booking', path: 'book/:profile/:slug?' });

function manifest() {
  return createRoutesManifest({
    definitions: [
      { ...parent, children: [{ ...channel }, { ...legacy }] },
      { ...booking },
    ] as never,
    defaultRoute: () => ({ matches: [{ id: 'app', params: {} }] }),
  });
}

function patternOf(path: string, kindParams?: string[]) {
  const routes = manifest();
  const route = decodePane(routes, path.split('/').filter(Boolean));
  if (!route) throw new Error(`no route for ${path}`);
  return routePatternPath(routes, route, kindParams);
}

describe('routePatternPath', () => {
  it('shows parameters by name, never by value', () => {
    expect(patternOf('app/channel/0197a1b2-3c4d')).toBe(
      '/app/channel/:channelId'
    );
    expect(patternOf('book/jane-doe/intro-call')).toBe('/book/:profile/:slug');
  });

  it('shows a page kind by value only for the named parameters', () => {
    expect(patternOf('app/channel/abc')).not.toContain('abc');
    expect(patternOf('app/task/abc123xyz', ['type'])).toBe('/app/task/:id');
  });

  it('does not show a kind that is not a short word', () => {
    expect(patternOf('app/Jane.Doe/42', ['type'])).toBe('/app/:type/:id');
  });
});

import { describe, expect, it } from 'vitest';
import { publicPageUrl } from './core/share-link';
import { sharedArtifactRoute } from './route';

/** Matches `a/:id` style route paths against a link's hash path. */
function matchRoutePath(pattern: string, path: string) {
  const want = pattern.split('/');
  const have = path.replace(/^\//, '').split('/');
  if (want.length !== have.length) return undefined;
  const params: Record<string, string> = {};
  for (const [index, part] of want.entries()) {
    if (part.startsWith(':'))
      params[part.slice(1)] = decodeURIComponent(have[index]);
    else if (part !== have[index]) return undefined;
  }
  return params;
}

describe('sharedArtifactRoute', () => {
  const ID = '0197c1a2-8f3b-7c10-9d4e-5a6b7c8d9e0f';

  it('is the route the public page link names', () => {
    const link = publicPageUrl('https://demo.example/app/?demo-tools', ID);
    const hash = new URL(link ?? '').hash;
    expect(hash).toBe(`#/shared/${ID}`);
    expect(matchRoutePath(sharedArtifactRoute.path, hash.slice(1))).toEqual({
      documentId: ID,
    });
  });

  it('does not take other pages of the demo', () => {
    expect(
      matchRoutePath(sharedArtifactRoute.path, '/code/abc')
    ).toBeUndefined();
    expect(matchRoutePath(sharedArtifactRoute.path, '/shared')).toBeUndefined();
  });
});

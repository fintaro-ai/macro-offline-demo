import { describe, expect, it } from 'vitest';
import { hashHasNoRoute } from './boot-route';

describe('hashHasNoRoute', () => {
  it('sees no route in an empty hash, a bare # or #/', () => {
    for (const hash of ['', '#', '#/', '#/?x=1', '#?x=1']) {
      expect(hashHasNoRoute(hash)).toBe(true);
    }
  });

  it('sees a route in any path', () => {
    for (const hash of [
      '#/home',
      '#/variants/warmthunder?wt-tab=mail',
      '/mail',
    ]) {
      expect(hashHasNoRoute(hash)).toBe(false);
    }
  });
});

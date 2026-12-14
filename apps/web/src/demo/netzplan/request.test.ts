import { afterEach, describe, expect, it } from 'vitest';
import {
  applyNetzplanBootParam,
  netzplanAllowed,
  netzplanLinked,
} from './request';

afterEach(() => {
  history.replaceState(null, '', '/');
});

describe('?demo-map', () => {
  it('puts the page on the Netzplan route and keeps the parameter', () => {
    history.replaceState(null, '', '/app/?demo-map=1#/home');
    applyNetzplanBootParam();
    expect(location.search).toBe('?demo-map=1');
    expect(location.hash).toBe('#/netzplan');
    expect(netzplanLinked()).toBe(true);
  });

  it('leaves a page without it alone', () => {
    history.replaceState(null, '', '/app/?demo-gallery#/home');
    applyNetzplanBootParam();
    expect(location.hash).toBe('#/home');
    expect(netzplanLinked()).toBe(false);
  });

  it('opens in demo builds for the link or with the tools, never otherwise', () => {
    expect(
      netzplanAllowed({ demoMode: true, tools: false, linked: true })
    ).toBe(true);
    expect(
      netzplanAllowed({ demoMode: true, tools: true, linked: false })
    ).toBe(true);
    expect(
      netzplanAllowed({ demoMode: true, tools: false, linked: false })
    ).toBe(false);
    expect(
      netzplanAllowed({ demoMode: false, tools: true, linked: true })
    ).toBe(false);
  });
});

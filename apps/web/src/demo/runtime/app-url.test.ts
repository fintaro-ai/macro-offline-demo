import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  demoWindowUrl,
  strayAppUrl,
  toDemoAppUrl,
  withPageLoad,
} from './app-url';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('demo return URLs', () => {
  it('keeps the downloaded file and demo query for checkout returns', () => {
    const page = 'file:///Downloads/Alpenblick%20Demo.html?demo-fast';
    vi.stubGlobal('location', new URL(page + '#/home'));
    expect(toDemoAppUrl('null/app')).toBe(page + '#/');
    expect(toDemoAppUrl('null/onboarding?subscriptionSuccess=true')).toBe(
      page + '#/onboarding?subscriptionSuccess=true'
    );
    expect(toDemoAppUrl('/settings/billing')).toBe(page + '#/settings/billing');
    expect(toDemoAppUrl('#/home')).toBe(page + '#/home');
    expect(toDemoAppUrl(page + '#/home')).toBe(page + '#/home');
  });

  it('keeps Chromium file-origin returns inside the downloaded page', () => {
    const page = 'file:///Downloads/Alpenblick%20Demo.html?demo-fast';
    vi.stubGlobal('location', {
      href: page + '#/home',
      protocol: 'file:',
      origin: 'file://',
    });
    expect(toDemoAppUrl(location.origin + '/app/settings/billing')).toBe(
      page + '#/settings/billing'
    );
    expect(toDemoAppUrl(location.origin + '/app')).toBe(page + '#/');
    expect(
      toDemoAppUrl(location.origin + '/onboarding?subscriptionCancel=true')
    ).toBe(page + '#/onboarding?subscriptionCancel=true');
    expect(
      toDemoAppUrl(location.origin + '/app/onboarding?subscriptionSuccess=true')
    ).toBe(page + '#/onboarding?subscriptionSuccess=true');
    for (const url of [
      'file:///Downloads/another.html',
      'file:///app/notes.txt',
      'file://server/app/settings/billing',
    ]) {
      expect(toDemoAppUrl(url)).toBe(url);
    }
  });

  it('leaves unrelated URLs alone even when they also have opaque origins', () => {
    vi.stubGlobal('location', new URL('file:///Downloads/Demo.html'));
    for (const url of [
      'file:///Downloads/another.html#/home',
      'data:text/plain,demo',
      '//external.invalid/return',
      'https://external.invalid/return',
    ]) {
      expect(toDemoAppUrl(url)).toBe(url);
    }
  });

  it('marks a return URL so that navigating to it loads the page again', () => {
    vi.stubGlobal(
      'location',
      new URL('https://demo.invalid/app/?demo-fast#/onboarding')
    );
    const url = new URL(
      withPageLoad(
        'https://demo.invalid/app/?demo-fast#/onboarding?subscriptionSuccess=true'
      )
    );
    expect(url.searchParams.has('demo-fast')).toBe(true);
    expect(url.searchParams.get('demo-return')).toEqual(expect.any(String));
    expect(url.hash).toBe('#/onboarding?subscriptionSuccess=true');
    // Only the hash differs otherwise, which would not reload the page.
    expect(url.search).not.toBe(location.search);
  });

  it('still maps a served app URL to its demo hash route', () => {
    vi.stubGlobal('location', new URL('https://demo.invalid/app/?demo-fast'));
    expect(toDemoAppUrl('https://demo.invalid/app/settings/billing')).toBe(
      'https://demo.invalid/app/?demo-fast#/settings/billing'
    );
  });

  it('maps app URLs to the page when it is served from another folder', () => {
    const page = 'https://pages.invalid/macro-offline-demo/?demo-fast';
    vi.stubGlobal('location', new URL(`${page}#/home`));
    const origin = 'https://pages.invalid';
    expect(toDemoAppUrl(`${origin}/app/settings/billing`)).toBe(
      `${page}#/settings/billing`
    );
    expect(toDemoAppUrl(`${origin}/onboarding?subscriptionSuccess=true`)).toBe(
      `${page}#/onboarding?subscriptionSuccess=true`
    );
    expect(toDemoAppUrl(`${origin}/macro-offline-demo/tasks`)).toBe(
      `${page}#/tasks`
    );
    expect(toDemoAppUrl(`${origin}/macro-offline-demo/`)).toBe(`${page}#/`);
  });
});

describe('same-origin URLs that leave the served page', () => {
  it('turns web paths into hash routes of a project site', () => {
    const page = 'https://pages.invalid/macro-offline-demo/?demo-fast';
    vi.stubGlobal('location', new URL(`${page}#/home`));
    const origin = 'https://pages.invalid';
    expect(strayAppUrl('/app')).toBe(`${page}#/`);
    expect(strayAppUrl(`${origin}/app/settings/team-members`)).toBe(
      `${page}#/settings/team-members`
    );
    expect(strayAppUrl('/macro-offline-demo/app/tasks?view=board')).toBe(
      `${page}#/tasks?view=board`
    );
    // Another site of the same origin is not a file of this one.
    expect(strayAppUrl('/other-site/report.pdf')).toBe(
      `${page}#/other-site/report.pdf`
    );
  });

  it('leaves the page, its files, other origins and file pages alone', () => {
    vi.stubGlobal(
      'location',
      new URL('https://pages.invalid/macro-offline-demo/index.html#/home')
    );
    for (const url of [
      '/macro-offline-demo/index.html?demo-reset',
      '/macro-offline-demo/',
      '#/tasks',
      '/macro-offline-demo/assets/guide.pdf',
      './canvas-render.html',
      'https://external.invalid/app/home',
      'blob:https://pages.invalid/1f0c',
    ]) {
      expect(strayAppUrl(url)).toBeUndefined();
    }
    vi.stubGlobal('location', new URL('file:///Downloads/Demo.html#/home'));
    expect(strayAppUrl('file:///app/settings/billing')).toBeUndefined();
  });

  it('keeps web paths in the page at a domain root too', () => {
    vi.stubGlobal('location', new URL('https://demo.example/#/home'));
    expect(strayAppUrl('/app/settings/billing')).toBe(
      'https://demo.example/#/settings/billing'
    );
    expect(strayAppUrl('/manifest.json')).toBeUndefined();
  });
});

describe('windows the app opens on its own pages', () => {
  it('lands a form respond or preview link on the downloaded page (Chromium)', () => {
    const page = 'file:///Downloads/Demo.html?demo-fast';
    vi.stubGlobal('location', {
      href: `${page}#/form/f1`,
      protocol: 'file:',
      origin: 'file://',
    });
    expect(demoWindowUrl('file:///app/form/f1/respond?preview=true')).toBe(
      `${page}#/form/f1/respond?preview=true`
    );
    expect(toDemoAppUrl('file:///app/form/f1/respond')).toBe(
      `${page}#/form/f1/respond`
    );
    // Real files and other app paths stay as they are.
    expect(demoWindowUrl('file:///app/notes.txt')).toBeUndefined();
    expect(demoWindowUrl('file:///Downloads/form/report.pdf')).toBeUndefined();
  });

  it('lands a link built from a null file origin on the downloaded page', () => {
    const page = 'file:///Downloads/Demo.html';
    vi.stubGlobal('location', new URL(`${page}#/form/f1`));
    expect(demoWindowUrl('null/app/form/f1/respond?preview=true')).toBe(
      `${page}#/form/f1/respond?preview=true`
    );
    expect(demoWindowUrl('about:blank')).toBeUndefined();
    expect(demoWindowUrl('file:///Downloads/other.html')).toBeUndefined();
  });

  it('keeps served pages on strayAppUrl', () => {
    vi.stubGlobal('location', new URL('https://demo.example/app/#/form/f1'));
    expect(demoWindowUrl('/app/form/f1/respond?preview=true')).toBe(
      'https://demo.example/app/#/form/f1/respond?preview=true'
    );
  });
});

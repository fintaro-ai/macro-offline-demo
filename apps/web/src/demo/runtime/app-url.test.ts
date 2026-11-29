import { afterEach, describe, expect, it, vi } from 'vitest';
import { toDemoAppUrl } from './app-url';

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

  it('still maps a served app URL to its demo hash route', () => {
    vi.stubGlobal('location', new URL('https://demo.invalid/app/?demo-fast'));
    expect(toDemoAppUrl('https://demo.invalid/app/settings/billing')).toBe(
      'https://demo.invalid/app/?demo-fast#/settings/billing'
    );
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { ORIGINAL_CHOICE } from '../../settings/choice';
import { demoLink } from '../../settings/link';
import {
  applyLogoBootParam,
  DEFAULT_LOGO_VARIANT,
  DEMO_LOGO_STORAGE_KEY,
  logoVariantRequest,
  readLogoVariant,
} from './logo-request';

const HREF = 'https://example.test/demo/#/mail';

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
});

describe('the logo variant in a link', () => {
  it('reads both variants, in English and German', () => {
    expect(logoVariantRequest('workspace')).toBe('workspace');
    expect(logoVariantRequest(' Kopfzeile ')).toBe('workspace');
    expect(logoVariantRequest('classic')).toBe('classic');
    expect(logoVariantRequest('klassisch')).toBe('classic');
    expect(logoVariantRequest('sideways')).toBeUndefined();
    expect(logoVariantRequest('')).toBeUndefined();
  });

  it('defaults to the workspace header', () => {
    expect(DEFAULT_LOGO_VARIANT).toBe('workspace');
    expect(readLogoVariant()).toBe('workspace');
  });

  it('stores classic and keeps the parameter and the route', () => {
    history.replaceState(null, '', '/?demo-logo=classic&demo-brand=kira#/mail');
    applyLogoBootParam();
    expect(readLogoVariant()).toBe('classic');
    expect(location.search).toBe('?demo-logo=classic&demo-brand=kira');
    expect(location.hash).toBe('#/mail');
  });

  it('forgets classic for a workspace link, leaving nothing stored', () => {
    localStorage.setItem(DEMO_LOGO_STORAGE_KEY, 'classic');
    history.replaceState(null, '', '/?demo-logo=workspace');
    applyLogoBootParam();
    expect(readLogoVariant()).toBe('workspace');
    expect(localStorage.getItem(DEMO_LOGO_STORAGE_KEY)).toBeNull();
  });

  it('ignores an unknown value and leaves the address alone', () => {
    localStorage.setItem(DEMO_LOGO_STORAGE_KEY, 'classic');
    history.replaceState(null, '', '/?demo-logo=sideways');
    applyLogoBootParam();
    expect(location.search).toBe('?demo-logo=sideways');
    expect(readLogoVariant()).toBe('classic');
  });

  it('round-trips through a copied demo link', () => {
    expect(demoLink(HREF, ORIGINAL_CHOICE)).not.toContain('demo-logo');
    const link = new URL(
      demoLink(HREF, ORIGINAL_CHOICE, { brand: 'kira', logo: 'classic' })
    );
    expect(link.searchParams.get('demo-logo')).toBe('classic');
    history.replaceState(null, '', `${link.search}${link.hash}`);
    applyLogoBootParam();
    expect(readLogoVariant()).toBe('classic');
  });
});

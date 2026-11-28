import { describe, expect, it } from 'vitest';
import { selfHostedSsoLabel } from './self-hosted-sso';

describe('selfHostedSsoLabel', () => {
  it('is off without a configured identity provider', () => {
    expect(selfHostedSsoLabel({})).toBeUndefined();
    expect(selfHostedSsoLabel({ VITE_SSO_IDP_NAME: '  ' })).toBeUndefined();
  });

  it('names the identity provider by default', () => {
    expect(selfHostedSsoLabel({ VITE_SSO_IDP_NAME: 'Zitadel' })).toBe(
      'Continue with Zitadel'
    );
  });

  it('prefers an explicit label', () => {
    expect(
      selfHostedSsoLabel({
        VITE_SSO_IDP_NAME: 'Zitadel',
        VITE_SSO_LOGIN_LABEL: 'Mit Firmenkonto anmelden',
      })
    ).toBe('Mit Firmenkonto anmelden');
  });
});

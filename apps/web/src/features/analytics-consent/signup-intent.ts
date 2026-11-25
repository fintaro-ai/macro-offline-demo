/**
 * The sign-up checkbox is answered before there is an account to record it
 * for. The yes waits in this browser until the first sign-in records it.
 */
const KEY = 'macro_consent_signup_statistik';

export function rememberSignupConsent(checked: boolean) {
  try {
    if (checked) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: no yes is remembered, which means no consent.
  }
}

export function hasSignupConsent(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function clearSignupConsent() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}

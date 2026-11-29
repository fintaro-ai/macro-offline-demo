/**
 * Third-party hosts the app calls directly. Nothing is ever sent: a stub
 * registered here answers, anything else is recorded and answered 404.
 */
import { defineExternalRoutes } from '../../runtime/router';

// Onboarding's story slides show the repository's stars.
defineExternalRoutes('api.github.com', (r) => {
  r.get('/repos/macro-inc/macro', () => ({ stargazers_count: 12_345 }));
});

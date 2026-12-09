/**
 * Says how each editor kind's adapter is loaded. Adapters load when the first
 * scene of their kind starts, so the plain page and the gallery never carry
 * editor code. A new adapter is one line here and its own file.
 */
import { registerLiveAdapter } from '../registry';

registerLiveAdapter('markdown', async () => {
  const { createMarkdownAdapter } = await import('./markdown');
  return createMarkdownAdapter();
});

// The "Find me leads" scenes drive the agent session, Mail and a database from
// one scene of kind `email`: a composite adapter (see lead-hunt/adapter-registration.test.ts).
// A second registration of 'email' would silently replace this one: wrap it instead.
registerLiveAdapter('email', async () => {
  const { createLeadHuntAdapter } = await import('./lead-hunt');
  return createLeadHuntAdapter();
});

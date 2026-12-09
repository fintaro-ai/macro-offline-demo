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

registerLiveAdapter('sheet', async () => {
  const { createSheetAdapter } = await import('./sheet');
  return createSheetAdapter();
});

registerLiveAdapter('canvas', async () => {
  const { createCanvasAdapter } = await import('./canvas');
  return createCanvasAdapter();
});

registerLiveAdapter('slides', async () => {
  const { createSlidesAdapter } = await import('./slides');
  return createSlidesAdapter();
});

// Code (and the parallel scene's documentation note) and HTML pages share one
// text-file adapter over the Code block (see text-file.ts); `code` is wrapped
// by the composite for the scene that writes a second file. Register each
// kind once: a second registration replaces the first.
registerLiveAdapter('code', async () => {
  const [
    { createTextFileAdapter },
    { realTextFileDeps },
    { createCodeDocsAdapter },
  ] = await Promise.all([
    import('./text-file'),
    import('./text-file-deps'),
    import('./code-docs'),
  ]);
  return createCodeDocsAdapter(
    createTextFileAdapter('code', realTextFileDeps()),
    {
      loadDocs: async () =>
        (await import('./markdown')).createMarkdownAdapter(),
    }
  );
});

registerLiveAdapter('html', async () => {
  const [{ createTextFileAdapter }, { realTextFileDeps }] = await Promise.all([
    import('./text-file'),
    import('./text-file-deps'),
  ]);
  return createTextFileAdapter('html', realTextFileDeps());
});

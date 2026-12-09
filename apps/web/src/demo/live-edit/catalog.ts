/**
 * Everything that is registered: the scenes of `scenes/*.scene.ts` and the
 * adapters of `adapters/index.ts`. Import this (not `registry.ts`) where the
 * list is wanted whole: the demo controls, the gallery, the session. A new
 * scene is one file in `scenes/`; nothing else needs to know about it.
 */
import './adapters';

import.meta.glob('./scenes/**/*.scene.ts', { eager: true });

export * from './registry';

/**
 * The files of the code scenes and who writes where in the parallel one.
 * Import-free apart from the id helper, so the composite adapter
 * (`adapters/code-docs.ts`) can read it without loading a scene.
 */
import { ids } from '../../../store/ids';
import type { LiveFileRef } from '../../types';

export const CODE_SINGLE_FILE_ID = ids.uuid('live-edit:code-single');
export const CODE_PARALLEL_FILE_ID = ids.uuid('live-edit:code-parallel');
export const CODE_PARALLEL_DOCS_ID = ids.uuid('live-edit:code-parallel-docs');

/** The agents of the parallel scene that write the documentation, not the code. */
export const CODE_PARALLEL_DOCS_AGENTS: readonly string[] = ['jonas'];

/** The documentation file of the parallel scene (a note beside the code). */
export const CODE_PARALLEL_DOCS_FILE: LiveFileRef = {
  id: CODE_PARALLEL_DOCS_ID,
  fileType: 'md',
  name: { de: 'Doku – Rabattrechner', en: 'Docs – discount calculator' },
  created: true,
  seed: {
    de: '# Doku – Rabattrechner',
    en: '# Docs – discount calculator',
  },
  route: () => `/md/${CODE_PARALLEL_DOCS_ID}`,
};

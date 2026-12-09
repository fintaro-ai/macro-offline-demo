/**
 * The duplicate-registration guard. `registerLiveAdapter` keeps one loader per
 * kind and a second call for the same kind silently replaces the first, so a
 * second `'email'` registration (another track's generic email adapter) would
 * switch the lead-hunt scenes off without a sound. This test reads the source of
 * `live-edit/adapters/index.ts` and fails when that happens.
 *
 * If it fails after a merge: do not add a second line. Edit the other track's
 * loader in place so the lead-hunt adapter wraps theirs:
 *
 *   registerLiveAdapter('email', async () =>
 *     (await import('./lead-hunt')).createLeadHuntAdapter(
 *       await (await import('./email')).createEmailAdapter()));
 */
import { describe, expect, it } from 'vitest';
import { hasLiveAdapter, loadLiveAdapter } from '../live-edit/registry';
import adaptersSource from '../live-edit/adapters/index.ts?raw';
import '../live-edit/adapters';

const REGISTRATION = /registerLiveAdapter\(\s*'email'/g;

/** The text of the one `registerLiveAdapter('email', ...)` call, up to the next registration. */
function emailLoader(source: string): string {
  const start = source.search(/registerLiveAdapter\(\s*'email'/);
  const rest = source.slice(start + 1);
  const next = rest.search(/registerLiveAdapter\(/);
  return next < 0 ? source.slice(start) : source.slice(start, start + 1 + next);
}

describe('the email adapter registration', () => {
  it('registers kind email exactly once', () => {
    expect(adaptersSource.match(REGISTRATION)).toHaveLength(1);
  });

  it('registers the lead-hunt adapter, wrapping any other email adapter', () => {
    expect(emailLoader(adaptersSource)).toContain('createLeadHuntAdapter');
  });

  it('keeps its registration at module scope, not inside another loader', () => {
    expect(adaptersSource).toMatch(/^registerLiveAdapter\(\s*'email'/m);
  });

  it('has an email adapter that loads and is of kind email', async () => {
    expect(hasLiveAdapter('email')).toBe(true);
    const adapter = await loadLiveAdapter('email');
    expect(adapter.kind).toBe('email');
  });
});

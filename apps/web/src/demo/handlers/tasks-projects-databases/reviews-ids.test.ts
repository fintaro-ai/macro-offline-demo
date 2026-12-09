/**
 * The Reviews demo's GitHub identities follow the active world pack: the
 * default cast keeps its logins, a pack with its own cast gets its first
 * names and a CI bot named after the team.
 *
 *   bunx vitest run --project demo src/demo/handlers/tasks-projects-databases/reviews-ids.test.ts
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  activateWorldPackById,
  DEFAULT_WORLD_PACK_ID,
  demoPerson,
} from '../../seed/world';
import { KIRA_PACK } from '../../seed/world/kira';
import { githubPeople } from './reviews-ids';

afterEach(() => activateWorldPackById(DEFAULT_WORLD_PACK_ID));

describe('githubPeople', () => {
  it('keeps the default cast’s logins and its CI bot', () => {
    const people = githubPeople();
    expect(people.lena!.login).toBe('lena-hofer');
    expect(people.ci!.login).toBe('alpenblick-ci[bot]');
  });

  it('names the accounts after the pack’s people and the team', () => {
    activateWorldPackById(KIRA_PACK.id);
    const people = githubPeople();
    expect(people.ci!.login).toBe('kira-ci[bot]');
    for (const account of Object.values(people)) {
      if (!account.userKey) continue;
      expect(account.login).toBe(
        demoPerson(account.userKey).firstName.toLowerCase()
      );
    }
    expect(JSON.stringify(people)).not.toMatch(/hofer|gruber|alpenblick/i);
  });
});

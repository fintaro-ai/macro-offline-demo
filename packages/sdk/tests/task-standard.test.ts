import { afterEach, describe, expect, test } from 'bun:test';
import { Macro } from '../src/macro';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const SKILL_ID = '0198a4cc-e138-7670-a308-a6b766602730';
const HOSTS = {
  auth: 'https://auth.example.test',
  cognition: 'https://cognition.example.test',
};

function respond(standard: unknown, skill: () => Response): string[] {
  const paths: string[] = [];
  globalThis.fetch = (async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const { pathname } = new URL(request.url);
    paths.push(pathname);
    if (pathname.endsWith('/team/task-standard')) {
      return Response.json(standard);
    }
    return skill();
  }) as typeof fetch;
  return paths;
}

describe('tasks.standard', () => {
  test('returns the skill and its markdown', async () => {
    const paths = respond(
      { skill: { documentId: SKILL_ID, name: 'Task standard' } },
      () =>
        Response.json({
          id: SKILL_ID,
          name: 'Task standard',
          description: '',
          content: '# Every task has a priority',
        }),
    );
    const macro = new Macro({ token: 'user-token', hosts: HOSTS });

    const standard = await macro.tasks.standard();

    expect(standard?.skill.id).toBe(SKILL_ID);
    expect(standard?.name).toBe('Task standard');
    expect(standard?.markdown).toBe('# Every task has a priority');
    expect(paths).toHaveLength(2);
    expect(paths[0]).toEndWith('/team/task-standard');
    expect(paths[1]).toContain(SKILL_ID);
  });

  test('is null when the team has none', async () => {
    const paths = respond({ skill: null }, () => {
      throw new Error('the skill must not be read');
    });
    const macro = new Macro({ token: 'user-token', hosts: HOSTS });

    expect(await macro.tasks.standard()).toBeNull();
    expect(paths).toHaveLength(1);
  });

  test('is null when the skill is not shared with the user', async () => {
    respond({ skill: { documentId: SKILL_ID, name: 'Task standard' } }, () =>
      Response.json({ message: 'forbidden' }, { status: 403 }),
    );
    const macro = new Macro({ token: 'user-token', hosts: HOSTS });

    expect(await macro.tasks.standard()).toBeNull();
  });
});

/**
 * Whoever sees the Kira world may take an invented street or phone number for
 * a real one: its mails are signed with name, role and company alone.
 *
 *   bunx vitest run --project demo src/demo/seed/email/signatures.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EMAIL_TABLES, type EmailMessageRow } from '../../handlers/email/model';
import type { DemoLocale } from '../../store/types';
import { loadDemoSeeds, seedWorld } from '..';
import { activateWorldPackById, DEFAULT_WORLD_PACK_ID } from '../world';
import { KIRA_PACK } from '../world/kira';

const NOW = new Date('2026-12-09T08:00:00Z');

/** The signatures of every mail, quoted ones too, as its reader sees them. */
function signatures(locale: DemoLocale): string[] {
  const world = seedWorld(locale, NOW);
  const mails = Object.values(
    world.tables[EMAIL_TABLES.messages] ?? {}
  ) as EmailMessageRow[];
  return mails.flatMap(({ bodyHtml, bodyText }) => {
    const page = document.createElement('div');
    page.innerHTML = (bodyHtml ?? '').replaceAll('<br>', '\n');
    const drawn = [...page.querySelectorAll('.signature')].map(
      (signature) => signature.textContent ?? ''
    );
    const written = (bodyText ?? '')
      .replaceAll(/^(> ?)+/gm, '')
      .split('\n--\n')
      .slice(1)
      .map((rest) => rest.split('\n\n')[0]!);
    return [...drawn, ...written];
  });
}

beforeAll(async () => {
  activateWorldPackById(KIRA_PACK.id);
  await loadDemoSeeds();
}, 180_000);

afterAll(() => activateWorldPackById(DEFAULT_WORLD_PACK_ID));

describe('the mail signatures of the Kira world', () => {
  it.each([
    ['de', 'Inhaberin'],
    ['en', 'Owner'],
  ] as const)('name no address and no phone number (%s)', (locale, role) => {
    const found = signatures(locale);
    const customer = found.filter((text) => text.includes(role));
    expect(customer.length).toBeGreaterThan(1);
    expect(customer.join('\n')).toContain(
      `Monika Steinbauer\n${role}\nRösterei Steinbauer GmbH`
    );
    // Neither can do without a digit, but for a town after the company.
    expect(found.filter((text) => /\d| · /.test(text))).toEqual([]);
  });
});

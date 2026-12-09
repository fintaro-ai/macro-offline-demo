import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_COMPANIES, DEMO_PEOPLE } from '../seed/world';
import { selectProfile } from './profile';
import { defaultProfile } from './profiles/default';
import { fintaroProfile } from './profiles/fintaro';
import { kiraProfile } from './profiles/kira';
import type { LeadProfile } from './types';

const PROFILES: readonly LeadProfile[] = [
  defaultProfile,
  fintaroProfile,
  kiraProfile,
];

/** Companies of the CRM seed that are not part of `DEMO_COMPANIES` (a literal list in that file). */
const crmSource = readFileSync(
  resolve(process.cwd(), 'src/demo/seed/calendar-contacts-crm/crm.ts'),
  'utf8'
);
const CRM_COMPANY_NAMES = [
  ...crmSource.matchAll(/^\s{4}name: '([^']+)',$/gm),
].map((match) => match[1]);

const KNOWN_COMPANY_NAMES = new Set(
  [...DEMO_COMPANIES.map((company) => company.name), ...CRM_COMPANY_NAMES].map(
    (name) => name.toLowerCase()
  )
);

const LOCALES = ['de', 'en'] as const;

describe.each(PROFILES)('lead profile $id', (profile) => {
  it('has exactly 6 leads numbered 1..6', () => {
    expect(profile.leads.map((lead) => lead.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('uses invented companies: unique and not in the seed world or the CRM', () => {
    const names = profile.leads.map((lead) => lead.company);

    expect(new Set(names).size).toBe(6);
    expect(CRM_COMPANY_NAMES.length).toBeGreaterThan(5);
    for (const name of names) {
      expect(KNOWN_COMPANY_NAMES.has(name.toLowerCase())).toBe(false);
    }
  });

  it('only has reserved .example role mailboxes, unique per lead', () => {
    const emails = profile.leads.map((lead) => lead.email);

    expect(new Set(emails).size).toBe(6);
    for (const email of emails) {
      expect(email).toMatch(/^[a-z]+@[a-z0-9-]+\.example$/);
    }
  });

  it('keeps score and fit consistent and in range', () => {
    for (const lead of profile.leads) {
      expect(lead.score).toBeGreaterThanOrEqual(62);
      expect(lead.score).toBeLessThanOrEqual(94);
      expect(lead.fit).toBe(lead.score >= 80 ? 'high' : 'medium');
    }
    expect(profile.leads.some((lead) => lead.fit === 'medium')).toBe(true);
  });

  it('covers AT with leads 1-3 and DE and CH with leads 4-6', () => {
    expect(profile.leads.slice(0, 3).map((lead) => lead.country)).toEqual([
      'AT',
      'AT',
      'AT',
    ]);
    expect(profile.leads.slice(3).map((lead) => lead.country)).toEqual([
      'DE',
      'DE',
      'CH',
    ]);
  });

  it.each(LOCALES)(
    'has short subjects and bodies of 160-200 characters in %s',
    (locale) => {
      for (const lead of profile.leads) {
        expect(lead.subject[locale].length).toBeGreaterThan(10);
        expect(lead.subject[locale].length).toBeLessThanOrEqual(70);
        expect(lead.body[locale].length).toBeGreaterThanOrEqual(160);
        expect(lead.body[locale].length).toBeLessThanOrEqual(200);
      }
    }
  );

  it('writes the German text formally and leaves the signature to the email writer', () => {
    for (const lead of profile.leads) {
      expect(lead.body.de).toMatch(/\bSie\b|\bIhr|\bIhnen\b/);
      expect(lead.body.de).not.toMatch(/\b(du|dich|dir|dein\w*)\b/i);
      expect(lead.body.de).not.toContain('{{name}}');
      expect(lead.body.en).not.toContain('{{name}}');
    }
  });

  it('names no person from the demo world and fills every LiveText in both languages', () => {
    const firstNames = DEMO_PEOPLE.map((person) => person.name.split(' ')[0]);
    const texts = profile.leads.flatMap((lead) => [
      lead.industry,
      lead.contactRole,
      lead.reason,
      lead.subject,
      lead.body,
    ]);

    for (const text of [
      ...texts,
      profile.prompt,
      profile.intro,
      profile.closing,
    ]) {
      expect(text.de.trim()).not.toBe('');
      expect(text.en.trim()).not.toBe('');
      for (const first of firstNames) {
        expect(text.de).not.toContain(` ${first}`);
        expect(text.en).not.toContain(` ${first}`);
      }
    }
  });

  it('composes the session notes from the lead', () => {
    const lead = profile.leads[0];

    expect(profile.foundNote(lead).de).toContain(lead.company);
    expect(profile.foundNote(lead).en).toContain(lead.city);
    expect(profile.scoredNote(lead).de).toContain(`${lead.score}/100`);
    expect(profile.scoredNote(lead).en).toContain(`${lead.score}/100`);
  });

  it('keeps the closing placeholders and the same prompt in every world', () => {
    expect(profile.closing.de).toContain('{{count}}');
    expect(profile.closing.de).toContain('{{link}}');
    expect(profile.closing.en).toContain('{{count}}');
    expect(profile.closing.en).toContain('{{link}}');
    expect(profile.prompt).toEqual({
      de: 'Finde mir Leads',
      en: 'Find me leads',
    });
    expect(profile.databaseName.de).toBe('Leads');
  });
});

describe('selectProfile', () => {
  it('maps fintaro and kira kits to their worlds and everything else to the default', () => {
    expect(selectProfile('fintaro').id).toBe('fintaro');
    expect(selectProfile('fintaro-dark').id).toBe('fintaro');
    expect(selectProfile('kira').id).toBe('kira');
    expect(selectProfile('kira-studio').id).toBe('kira');
    expect(selectProfile('warmthunder').id).toBe('default');
    expect(selectProfile(undefined).id).toBe('default');
  });

  it('uses different companies in different worlds', () => {
    const all = PROFILES.flatMap((profile) =>
      profile.leads.map((lead) => lead.company)
    );

    expect(new Set(all).size).toBe(18);
  });
});

/**
 * The world packs: which cast a brand opens, that the default cast is the
 * one every seed was written for (its data is unchanged), and that the Kira
 * brand's team follows the privacy rules (first names and public role text,
 * no photos, no surnames but the signed-in user's own, `.example` mailboxes).
 *
 *   bunx vitest run --project demo src/demo/seed/world/world-pack.test.ts
 */
import { describe, expect, it } from 'vitest';
import {
  FINTARO_KIT_IDS,
  housePersonaForKit,
  KIRA_KIT_IDS,
} from '../../agent/persona/persona';
import { hashString } from '../../runtime/timing';
import { worldKey } from '../../store/store';
import {
  activateWorldPack,
  activateWorldPackById,
  DEFAULT_WORLD_PACK_ID,
  DEMO_NEW_HIRE,
  DEMO_PEOPLE,
  DEMO_TEAM,
  DEMO_VIEWER,
  demoPerson,
  demoPersonHasCrmAccess,
  findDemoPerson,
  worldPackForKit,
} from '../world';
import { ALPENBLICK_PACK } from './alpenblick';
import { KIRA_PACK } from './kira';

/** The twelve keys every seed was written with. */
const SEED_KEYS = ALPENBLICK_PACK.people.map((person) => person.key);

describe('the default pack', () => {
  it('keeps the data every seed was written for (hash of the cast, taken before packs existed)', () => {
    // `shortName` and `taskPrefix` were added later, for the other packs.
    const {
      shortName: _short,
      taskPrefix: _prefix,
      ...team
    } = ALPENBLICK_PACK.team;
    const json = JSON.stringify([
      team,
      ALPENBLICK_PACK.people,
      ALPENBLICK_PACK.newHire,
    ]);
    expect(json.length).toBe(12_651);
    expect(hashString(json)).toBe(2_251_514_332);
  });

  it('has twelve people, no aliases and no rewrite', () => {
    expect(ALPENBLICK_PACK.people).toHaveLength(12);
    expect(ALPENBLICK_PACK.aliases).toEqual({});
    expect(ALPENBLICK_PACK.rewrite).toBeUndefined();
    expect(ALPENBLICK_PACK.noCrmAccess).toEqual(['felix']);
  });

  it('is what the live exports show until a pack is activated', () => {
    activateWorldPackById(DEFAULT_WORLD_PACK_ID);
    expect(DEMO_TEAM).toBe(ALPENBLICK_PACK.team);
    expect(DEMO_PEOPLE).toBe(ALPENBLICK_PACK.people);
    expect(DEMO_VIEWER).toBe(ALPENBLICK_PACK.people[0]);
    expect(DEMO_NEW_HIRE).toBe(ALPENBLICK_PACK.newHire);
  });
});

describe('which pack a kit opens', () => {
  it.each(KIRA_KIT_IDS)(
    'the Kira kit %s opens the Kira brand’s team',
    (kit) => {
      expect(worldPackForKit(kit)).toBe(KIRA_PACK);
    }
  );

  it.each(FINTARO_KIT_IDS)(
    'the Fintaro kit %s keeps the default cast',
    (kit) => {
      expect(worldPackForKit(kit)).toBe(ALPENBLICK_PACK);
    }
  );

  it('keeps the default cast for Original Macro, no kit and any other kit', () => {
    for (const kit of [undefined, 'macro-original', 'alpenblick', 'custom-1']) {
      expect(worldPackForKit(kit)).toBe(ALPENBLICK_PACK);
    }
  });

  it('gives each Kira kit the house AI the pack names', () => {
    for (const kit of KIRA_KIT_IDS) {
      expect(housePersonaForKit(kit)?.id).toBe(KIRA_PACK.houseAi?.personaId);
    }
  });

  it('saves the default world under the original key and another pack beside it', () => {
    expect(worldKey('de')).toBe('v1:de');
    expect(worldKey('en', DEFAULT_WORLD_PACK_ID)).toBe('v1:en');
    expect(worldKey('de', KIRA_PACK.id)).toBe('v1:de:kira');
    expect(worldKey('en', KIRA_PACK.id)).toBe('v1:en:kira');
  });
});

describe('the Kira brand’s team', () => {
  const { people, team, newHire } = KIRA_PACK;

  it('has one person per public team member and a stand-in for every seed key', () => {
    expect(people.filter((person) => !person.shared)).toHaveLength(9);
    expect(new Set(people.map((person) => person.key)).size).toBe(
      people.length
    );
    activateWorldPackById(KIRA_PACK.id);
    for (const key of SEED_KEYS) {
      const person = demoPerson(key);
      expect(person, key).toBeDefined();
      expect(people).toContain(person);
    }
    expect(Object.keys(KIRA_PACK.aliases).sort()).toHaveLength(3);
    for (const [alias, key] of Object.entries(KIRA_PACK.aliases)) {
      expect(SEED_KEYS).toContain(alias);
      expect(people.some((person) => person.key === key)).toBe(true);
    }
    activateWorldPackById(DEFAULT_WORLD_PACK_ID);
  });

  it('has unique ids and mailboxes, all on the team’s .example domain', () => {
    const everyone = [...people, newHire];
    expect(new Set(everyone.map((person) => person.email)).size).toBe(
      everyone.length
    );
    expect(new Set(everyone.map((person) => person.userId)).size).toBe(
      everyone.length
    );
    for (const person of everyone) {
      expect(person.email).toMatch(/^[a-z.]+@kira\.example$/);
      expect(person.userId).toBe(`macro|${person.email}`);
    }
    expect(KIRA_PACK.domain).toBe(team.domain);
    expect(KIRA_PACK.pendingInvite).toMatch(/@kira\.example$/);
  });

  it('shows a role in both languages for everyone', () => {
    for (const person of people) {
      expect(person.role.de.length, person.key).toBeGreaterThan(1);
      expect(person.role.en.length, person.key).toBeGreaterThan(1);
      expect(KIRA_PACK.blurbs?.[person.key], person.key).toBeTruthy();
    }
  });

  it('signs in as the founder, who is the owner and the only person with a surname', () => {
    const viewer = people[0]!;
    expect(viewer.teamRole).toBe('owner');
    expect(viewer.role.en).toMatch(/Founder/);
    expect(viewer.lastName).not.toBe('');
    expect(viewer.name).toBe(`${viewer.firstName} ${viewer.lastName}`);
    for (const person of [...people.slice(1), newHire]) {
      expect(person.lastName, person.key).toBe('');
      expect(person.name, person.key).toBe(person.firstName);
    }
    expect(people.filter((person) => person.teamRole === 'owner')).toHaveLength(
      1
    );
  });

  it('has no photos: every avatar is an initials picture made in the page', () => {
    for (const person of [...people, newHire]) {
      expect(person.avatarUrl).toMatch(/^data:image\/svg\+xml/);
      const svg = decodeURIComponent(person.avatarUrl);
      const elements = [...svg.matchAll(/<(\w+)/g)].map((match) => match[1]);
      expect(elements).toEqual(['svg', 'rect', 'text']);
    }
  });

  it('copies no phone number, place or tenure from anywhere', () => {
    for (const person of [...people, newHire]) {
      expect(person.phone, person.key).toMatch(/^\+49 555 01\d\d$/);
      expect(person.location, person.key).toBe('');
    }
    expect(new Set(people.map((person) => person.joinedDaysAgo)).size).toBe(1);
    expect(
      new Set([...people, newHire].map((person) => person.phone)).size
    ).toBe(people.length + 1);
  });

  it('describes the team by its public products only, with no legal form, headcount or office', () => {
    expect(team.name).toBe('KIRA');
    expect(team.slug).not.toBe('MACRO');
    for (const text of [
      team.description.de,
      team.description.en,
      KIRA_PACK.signatureFooter.de,
    ]) {
      expect(text).not.toMatch(/GmbH|AG\b|\d|Wien|Vienna|Straße|IBAN/);
    }
    expect(KIRA_PACK.mailLogo).toBe(false);
  });

  it('gives the setting’s one example no CRM access, as the default cast does', () => {
    activateWorldPackById(KIRA_PACK.id);
    const without = people.filter((person) => !demoPersonHasCrmAccess(person));
    expect(without.map((person) => person.key)).toEqual(KIRA_PACK.noCrmAccess);
    activateWorldPackById(DEFAULT_WORLD_PACK_ID);
  });

  it('finds a person by id or address in the active cast only', () => {
    activateWorldPack('kira');
    expect(findDemoPerson(people[1]!.email.toUpperCase())).toBe(people[1]);
    expect(findDemoPerson(ALPENBLICK_PACK.people[1]!.userId)).toBeUndefined();
    activateWorldPack(undefined);
    expect(findDemoPerson(ALPENBLICK_PACK.people[1]!.userId)).toBe(
      ALPENBLICK_PACK.people[1]
    );
  });

  it('keeps nothing of the default cast’s names', () => {
    const own = JSON.stringify([team, people, newHire, KIRA_PACK.blurbs]);
    for (const old of ALPENBLICK_PACK.people) {
      for (const word of [old.firstName, old.lastName]) {
        expect(own, word).not.toContain(word);
      }
    }
    expect(own).not.toMatch(/alpenblick/i);
  });
});

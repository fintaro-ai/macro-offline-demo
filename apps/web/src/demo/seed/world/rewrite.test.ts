/**
 * The rewrite that turns the default cast's words into a pack's: names,
 * salutations, mailboxes and the organization, in one pass.
 *
 *   bunx vitest run --project demo src/demo/seed/world/rewrite.test.ts
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ALPENBLICK_PACK } from './alpenblick';
import { KIRA_PACK } from './kira';
import {
  createRewriter,
  rewriteWorldData,
  runtimeWorldText,
  setRuntimeWorldRewriter,
} from './rewrite';

const old = (key: string) => ALPENBLICK_PACK.people.find((p) => p.key === key)!;
const now = (key: string) => KIRA_PACK.people.find((p) => p.key === key)!;
const rewriter = createRewriter(KIRA_PACK, 'de')!;

afterEach(() => setRuntimeWorldRewriter(undefined));

describe('createRewriter', () => {
  it('makes none for the default cast', () => {
    expect(createRewriter(ALPENBLICK_PACK, 'de')).toBeUndefined();
  });

  it('turns a mailbox into the stand-in’s, and a role mailbox onto the new domain', () => {
    expect(rewriter.text(`Von ${old('lena').email}`)).toBe(
      `Von ${now('lena').email}`
    );
    expect(rewriter.text(`macro|${old('sophie').email}`)).toBe(
      `macro|${now('sophie').email}`
    );
    expect(rewriter.text('vertrieb@alpenblick.example')).toBe(
      'vertrieb@kira.example'
    );
    expect(rewriter.text('monitoring@status.alpenblick.example')).toBe(
      'monitoring@status.kira.example'
    );
  });

  it('replaces first and full names, and the German genitive', () => {
    const lena = now('lena');
    expect(rewriter.text('Lena Hofer lädt ein')).toBe(`${lena.name} lädt ein`);
    expect(rewriter.text('Lenas Büro')).toBe(`${lena.firstName}s Büro`);
    const sophie = now('sophie');
    expect(rewriter.text('Sophies Team')).toBe(`${sophie.firstName}' Team`);
    expect(rewriter.text('Sophie’s team')).toBe(`${sophie.firstName}’s team`);
    expect(rewriter.text('Maximilian Gruber (Max)')).toBe(
      `${now('max').name} (${now('max').firstName})`
    );
  });

  it('keeps "Max" where it is a plan', () => {
    expect(rewriter.text('Claude Max')).toBe('Claude Max');
    expect(rewriter.text('Tarif Max')).toBe('Tarif Max');
    expect(rewriter.text('Max-Plan')).toBe('Max-Plan');
    expect(rewriter.text('Max hat angerufen')).toBe(
      `${now('max').firstName} hat angerufen`
    );
  });

  it('turns a title and surname into a neutral first-name salutation', () => {
    expect(rewriter.text(`Sehr geehrte Frau ${old('sophie').lastName},`)).toBe(
      `Guten Tag ${now('sophie').firstName},`
    );
    expect(rewriter.text(`Sehr geehrter Herr ${old('max').lastName}`)).toBe(
      `Guten Tag ${now('max').firstName}`
    );
    expect(
      createRewriter(KIRA_PACK, 'en')!.text(`Dear Ms ${old('sophie').lastName}`)
    ).toBe(`Dear ${now('sophie').firstName}`);
    expect(rewriter.text('Liebe Miriam,')).toBe(
      `Hallo ${now('miriam').firstName},`
    );
  });

  it('sends the keys that have no person of their own to the stand-in', () => {
    for (const [alias, key] of Object.entries(KIRA_PACK.aliases)) {
      expect(rewriter.text(old(alias).name)).toBe(now(key).name);
      expect(rewriter.text(old(alias).email)).toBe(now(key).email);
    }
  });

  it('replaces the organization with the team’s name and a platform wording per language', () => {
    expect(rewriter.text('Alpenblick Software GmbH')).toBe('KIRA');
    expect(rewriter.text('Willkommen bei Alpenblick')).toBe(
      'Willkommen bei KIRA'
    );
    expect(rewriter.text('Die Alpenblick Cloud')).toBe('Die KIRA-Plattform');
    expect(createRewriter(KIRA_PACK, 'en')!.text('The Alpenblick Cloud')).toBe(
      'The KIRA platform'
    );
    expect(rewriter.text('alpenblick/cloud/pull/1')).toBe('kira/cloud/pull/1');
  });

  it('drops invented headcount and offices of the default company', () => {
    expect(
      rewriter.text(
        'für alle 38 Kolleginnen und Kollegen in Wien, München und Berlin'
      )
    ).toBe('für das ganze Team');
  });

  it('is idempotent and leaves neutral text alone', () => {
    const text = `${old('lena').name} (${old('lena').email}) bei Alpenblick Cloud`;
    const once = rewriter.text(text);
    expect(rewriter.text(once)).toBe(once);
    expect(rewriter.applies('Kundentermin am Dienstag')).toBe(false);
    expect(rewriter.text('Kundentermin am Dienstag')).toBe(
      'Kundentermin am Dienstag'
    );
  });

  it('leaves a surname alone after a capitalized word: external people and businesses', () => {
    expect(rewriter.text('Sandra Gruber')).toBe('Sandra Gruber');
    expect(rewriter.text('Hausverwaltung Gruber & Söhne')).toBe(
      'Hausverwaltung Gruber & Söhne'
    );
    expect(rewriter.text('im Heurigen Mayer am Pfarrplatz')).toBe(
      'im Heurigen Mayer am Pfarrplatz'
    );
    expect(rewriter.text(`${old('sophie').lastName} hat zugesagt`)).toBe(
      `${now('sophie').firstName} hat zugesagt`
    );
  });

  it('turns the cast’s lowercase first names in a booking slug and a branch prefix', () => {
    expect(rewriter.text('lena-und-jonas')).toBe(
      `${now('lena').firstName.toLowerCase()}-und-${now('jonas').firstName.toLowerCase()}`
    );
    expect(rewriter.text('david/portal-rechnungen')).toBe(
      `${now('david').firstName.toLowerCase()}/portal-rechnungen`
    );
    // Keys and mailbox parts stay.
    expect(rewriter.text('"key":"david"')).toBe('"key":"david"');
    expect(rewriter.text('/api/max/users')).toBe('/api/max/users');
  });

  it('never leaves a word of the default cast behind', () => {
    const everything = ALPENBLICK_PACK.people
      .flatMap((person) => [person.name, person.firstName, person.email])
      .join(' | ');
    const result = rewriter.text(everything);
    for (const person of ALPENBLICK_PACK.people) {
      expect(result).not.toContain(person.lastName);
      expect(result).not.toContain(person.email);
    }
  });
});

describe('rewriteWorldData', () => {
  it('rewrites strings, nested values and object keys, and leaves data URLs alone', () => {
    const picture = `data:image/svg+xml,${old('lena').firstName}`;
    const data = {
      tables: {
        notes: {
          [old('lena').email]: {
            text: [`Hallo ${old('anna').firstName}`, 3, null],
            picture,
          },
        },
      },
      kv: { team: 'Alpenblick Software GmbH' },
    };
    rewriteWorldData(rewriter, data);
    expect(data.tables.notes).toEqual({
      [now('lena').email]: {
        text: [`Hallo ${now('miriam').firstName}`, 3, null],
        picture,
      },
    });
    expect(data.kv.team).toBe('KIRA');
  });
});

describe('a pack with its own team', () => {
  const english = createRewriter(KIRA_PACK, 'en')!;

  it('words a colleague without a gendered title or noun', () => {
    expect(
      rewriter.text(
        `Frau ${old('anna').lastName} aus unserer Buchhaltung meldet sich.`
      )
    ).toBe(`${now(KIRA_PACK.aliases.anna!).firstName} meldet sich.`);
    expect(
      english.text(`Ms ${old('anna').lastName} from our accounting team`)
    ).toBe(
      `${now(KIRA_PACK.aliases.anna!).firstName} from our accounting team`
    );
    expect(english.text(`Dear Ms ${old('sophie').lastName},`)).toBe(
      `Dear ${now('sophie').firstName},`
    );
  });

  it('drops the default company’s second office and towns for neutral wording', () => {
    expect(
      rewriter.text('Das Büro München braucht IT-Ausstattung Büro München.')
    ).toBe('Der neue Standort braucht IT-Ausstattung für den neuen Standort.');
    expect(rewriter.text(`${old('sophie').name} ist unterwegs – München`)).toBe(
      `${now('sophie').name} ist unterwegs`
    );
    expect(rewriter.text('büro-münchen')).toBe('neuer-standort');
    expect(english.text('The Munich office opens.')).toBe(
      'The new site opens.'
    );
    expect(english.text('munich-office')).toBe('new-site');
  });

  it('keeps an external customer’s town', () => {
    expect(rewriter.text('Wartungsplanung München')).toBe(
      'Wartungsplanung München'
    );
    expect(rewriter.text('Messegelände Wien, Halle C')).toBe(
      'Messegelände Wien, Halle C'
    );
  });

  it('turns the ticket prefix, the CI login and the greeting into the team’s', () => {
    expect(rewriter.text('Ticket ALP-142 und alp-77')).toBe(
      'Ticket KIRA-142 und kira-77'
    );
    expect(rewriter.text('alpenblick-ci[bot]')).toBe('kira-ci[bot]');
    expect(rewriter.text('Hallo Lena!')).toBe(
      `Hallo ${now('lena').firstName}!`
    );
  });

  it('collapses a name said twice in a row', () => {
    expect(
      rewriter.text(`${old('lena').firstName} und ${old('lena').firstName}`)
    ).toBe(now('lena').firstName);
  });
});

describe('runtimeWorldText', () => {
  it('does nothing until a rewriter is set, then replaces the cast’s words', () => {
    expect(runtimeWorldText(old('lena').name)).toBe(old('lena').name);
    setRuntimeWorldRewriter(rewriter);
    expect(runtimeWorldText(old('lena').name)).toBe(now('lena').name);
    expect(runtimeWorldText('Einstellungen')).toBe('Einstellungen');
  });
});

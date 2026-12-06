/**
 * Requests in other interface languages than German and English: the
 * matcher with translated command words (written here, independent of the
 * shipped translations), and which world each interface language loads.
 */
import type { PartialDictionary } from '@app/lib/i18n/dictionary';
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootInterfaceLanguage } from '../../store/meta';
import { demoLocaleFor } from '../../store/types';
import { voiceLanguageFor } from '../../voice/core/types';
import type { CommandWorld } from '../core/catalogue';
import { matchCommand, normalizeText } from '../core/matcher';
import { AGENT_COMMANDS } from './index';
import { languageChoices } from './languages';
import { phraseLookup } from './phrases';

/** Wednesday, 2 December 2026. */
const NOW = new Date(2026, 11, 2, 10, 30);

/** What a translator would write, kept short. */
const WORDS: Record<string, PartialDictionary> = {
  fr: {
    demoAgentCommands: {
      createTaskVerbs: 'crée*|créer|ajoute*|nouvelle',
      createTaskNouns: 'tâche*',
      searchVerbs: 'cherche*|recherche*|trouve*',
      searchCues: 'cherche|recherche',
      switchLanguageTopic: 'langue',
    },
  },
  ja: {
    demoAgentCommands: {
      createTaskVerbs: '作成|追加|作って',
      createTaskNouns: 'タスク',
      searchVerbs: '検索|探して',
      switchLanguageTopic: '言語',
    },
  },
  'zh-Hans': {
    demoAgentCommands: {
      createTaskVerbs: '新建|创建|添加',
      createTaskNouns: '任务',
      searchVerbs: '搜索|查找',
      switchLanguageTopic: '语言',
    },
  },
  th: {
    demoAgentCommands: {
      createTaskVerbs: 'สร้าง|เพิ่ม',
      createTaskNouns: 'งาน',
      searchVerbs: 'ค้นหา|หา',
      switchLanguageTopic: 'ภาษา',
    },
  },
};

function world(language: string): CommandWorld {
  return { locales: languageChoices(language) };
}

function ask(language: string, request: string) {
  const lookup = phraseLookup([WORDS[language], en, de]);
  const result = matchCommand(
    request,
    AGENT_COMMANDS,
    world(language),
    NOW,
    lookup
  );
  return result.kind === 'match'
    ? { id: result.command.id, params: result.params }
    : { id: result.kind, params: {} };
}

describe('requests in the interface language', () => {
  it.each([
    [
      'fr',
      'Crée une tâche : Rappeler Donautal',
      'create-task',
      { title: 'Rappeler Donautal' },
    ],
    ['fr', 'Recherche « liste de prix »', 'search', { text: 'liste de prix' }],
    ['fr', 'Passe en allemand', 'switch-language', { locale: 'de' }],
    ['fr', 'Change la langue en japonais', 'switch-language', { locale: 'ja' }],
    [
      'ja',
      'タスクを作成：見積もりを送る',
      'create-task',
      { title: '見積もりを送る' },
    ],
    ['ja', '「価格表」を検索して', 'search', { text: '価格表' }],
    ['ja', 'ドイツ語に切り替えて', 'switch-language', { locale: 'de' }],
    [
      'zh-Hans',
      '新建任务：给多瑙谷回电话',
      'create-task',
      { title: '给多瑙谷回电话' },
    ],
    ['zh-Hans', '搜索“价格表”', 'search', { text: '价格表' }],
    ['zh-Hans', '把语言换成英语', 'switch-language', { locale: 'en' }],
    ['th', 'สร้างงาน: โทรหาลูกค้า', 'create-task', { title: 'โทรหาลูกค้า' }],
    ['th', 'เปลี่ยนเป็นภาษาเยอรมัน', 'switch-language', { locale: 'de' }],
  ])('%s: "%s" is %s', (language, request, id, params) => {
    const answer = ask(language, request);
    expect(answer.id).toBe(id);
    expect(answer.params).toMatchObject(params);
  });

  it('still understands English and German under another language', () => {
    expect(ask('fr', 'Create a task: Call Donautal')).toMatchObject({
      id: 'create-task',
      params: { title: 'Call Donautal' },
    });
    expect(ask('ja', 'Lege eine Aufgabe an: Donautal anrufen')).toMatchObject({
      id: 'create-task',
      params: { title: 'Donautal anrufen' },
    });
  });

  it('does not know words no dictionary has', () => {
    const result = matchCommand(
      'Crée une tâche : Rappeler Donautal',
      AGENT_COMMANDS,
      world('fr'),
      NOW
    );
    expect(result.kind).toBe('unknown');
  });
});

describe('normalizeText', () => {
  it('takes accents off Latin letters and keeps other scripts whole', () => {
    expect(normalizeText('Tâche CRÉÉE, s’il vous plaît!')).toBe(
      'tache creee s il vous plait'
    );
    expect(normalizeText('Ｆｕｌｌ－ｗｉｄｔｈ ＡＢＣ')).toBe('full width abc');
    expect(normalizeText('Ærø Łódź')).toBe('aero lodz');
    expect(normalizeText('ไปที่ งาน')).toBe('ไปที่ งาน');
    expect(normalizeText('हिन्दी में')).toBe('हिन्दी में');
    expect(normalizeText('ガイド、検索。')).toBe('ガイド 検索');
  });
});

describe('the interface languages a request can name', () => {
  it('names each by its own name, in English, German and the interface language', () => {
    const french = languageChoices('fr').find((choice) => choice.id === 'fr');
    expect(french?.label).toBe('Français');
    expect(french?.names).toEqual(
      expect.arrayContaining(['Français', 'French', 'Französisch'])
    );
    const japanese = languageChoices('fr').find((choice) => choice.id === 'ja');
    expect(japanese?.names).toContain('japonais');
  });

  it('offers every interface language once', () => {
    const ids = languageChoices('en').map((choice) => choice.id);
    expect(ids).toHaveLength(21);
    expect(new Set(ids).size).toBe(21);
  });
});

describe('the world an interface language loads', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is German for German and English for every other language', () => {
    expect(demoLocaleFor('de')).toBe('de');
    for (const language of ['en', 'fr', 'ja', 'zh-Hans', 'th', 'pt-PT']) {
      expect(demoLocaleFor(language)).toBe('en');
    }
    expect(demoLocaleFor(undefined)).toBe('en');
  });

  it('keeps a French browser in French on the English world', () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      languages: ['fr-FR', 'en'],
      language: 'fr-FR',
    });
    expect(bootInterfaceLanguage({ locale: 'en' })).toBe('fr');
    // A language picked for this demo wins over the browser's.
    expect(bootInterfaceLanguage({ locale: 'en', language: 'ja' })).toBe('ja');
    // The German world under a French browser: German, until a pick.
    expect(bootInterfaceLanguage({ locale: 'de' })).toBe('de');
  });

  it('listens in the interface language, and for both under German or English', () => {
    expect(voiceLanguageFor('de')).toBe('auto');
    expect(voiceLanguageFor('en')).toBe('auto');
    expect(voiceLanguageFor('fr')).toBe('fr');
    expect(voiceLanguageFor('zh-Hant')).toBe('zh');
    expect(voiceLanguageFor('nb')).toBe('no');
    expect(voiceLanguageFor('pt-PT')).toBe('pt');
  });
});

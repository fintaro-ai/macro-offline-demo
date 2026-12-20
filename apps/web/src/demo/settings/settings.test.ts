import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PartialDictionary } from '../../lib/i18n/dictionary';
import de from '../../lib/i18n/locales/de';
import en from '../../lib/i18n/locales/en';
import { AGENT_COMMANDS } from '../agent/commands';
import { AGENT_CHAPTERS, chaptersFor } from '../agent/scripts';
import { DEMO_STORAGE_PREFIX } from '../store/meta';
import { readKit } from '../studio/engine/schema';
import fintaroKit from '../studio/presets/fintaro-workspace.json';
import {
  demoChapterOffered,
  demoCommandOffered,
  demoCreatableShown,
  demoNavShown,
  demoPromotionShown,
  demoRouteShown,
  demoSettingsTabShown,
  demoShows,
  demoToolOffered,
} from './access';
import {
  applyChoiceParams,
  choiceLink,
  computeBootChoice,
  DEMO_SETTINGS_SETS_KEY,
  DEMO_SETTINGS_STORAGE_KEY,
  type DemoChoice,
  kitChoice,
  ORIGINAL_CHOICE,
  parseChoice,
  parseCustomSets,
  readChoice,
  readChoiceParams,
  readCustomSets,
  reloadParts,
  writeChoice,
} from './choice';
import {
  DEMO_PART_GROUPS,
  DEMO_PARTS,
  demoPart,
  PARTS_BY,
  partNeedsReload,
  partsFor,
  settingsTabKeptIn,
  shownIn,
} from './parts';
import {
  DEMO_PRESETS,
  demoPreset,
  normalizeHidden,
  ORIGINAL_PRESET_ID,
  sameHidden,
} from './presets';
import {
  applyDemoPreset,
  DEMO_SETTINGS_REOPEN_KEY,
  deleteDemoCustomSet,
  demoChoice,
  demoCustomSets,
  demoReloadPending,
  demoSettingsReopened,
  followDemoKit,
  renameDemoCustomSet,
  resetDemoChoice,
  saveDemoCustomSet,
  setDemoPartShown,
  setDemoSettingsReloader,
  takeDemoSettingsReopen,
} from './state';

const GERMAN: PartialDictionary = de;

function message(dictionary: PartialDictionary, key: string): unknown {
  const [namespace = '', name = ''] = key.split('.');
  return (dictionary as Record<string, Record<string, unknown>>)[namespace]?.[
    name
  ];
}

function memoryStorage(entries: Record<string, string> = {}) {
  const data = new Map(Object.entries(entries));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    data,
  };
}

describe('the model of what a demo shows', () => {
  it('lists parts with distinct ids in every group', () => {
    const ids = DEMO_PARTS.map((part) => part.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const group of DEMO_PART_GROUPS) {
      expect(DEMO_PARTS.some((part) => part.group === group)).toBe(true);
    }
    // Part ids travel in URLs, comma separated.
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z-]*$/);
  });

  it('shows every part by default, so an untouched demo is the original app', () => {
    // Opt-in parts add what the original lacks, so they start off.
    expect(
      DEMO_PARTS.filter((part) => !part.shownByDefault).map((part) => part.id)
    ).toEqual(['drive-types', 'demo-simulation']);
    expect(ORIGINAL_CHOICE.hidden).toEqual([]);
    expect(demoPreset(ORIGINAL_PRESET_ID)?.hidden).toEqual([]);
  });

  it('has a label and a description for every part, in English and German', () => {
    for (const part of DEMO_PARTS) {
      for (const key of [part.labelKey, part.descriptionKey]) {
        expect(message(en, key), `en ${key}`).toBeTypeOf('string');
        expect(message(GERMAN, key), `de ${key}`).toBeTypeOf('string');
      }
    }
  });

  it('says how every part is applied', () => {
    for (const part of DEMO_PARTS) {
      const { direct, ...lists } = part.apply;
      const switches = Object.values(lists).flat().length;
      expect(switches > 0 || direct === true, part.id).toBe(true);
    }
  });

  it('covers the parts the request names', () => {
    for (const id of [
      'connect-tools',
      'invite-team',
      'tutorial-videos',
      'view-tours',
      'setup-prompts',
      'download-app',
      'billing',
      'mail',
      'calendar',
      'tasks',
      'drive',
      'channels',
      'crm',
      'agents',
      'routines',
      'databases',
      'contracts',
      'favorites',
      'recents',
      'home-composer',
      'model-picker',
      'voice-input',
      'ai-entries',
      'integrations-settings',
      'import-cards',
      'demo-agent',
      'demo-studio',
      'demo-booking-simulator',
      'demo-variants',
      'demo-webmcp',
      'demo-start-dialog',
      'demo-launcher',
    ]) {
      expect(demoPart(id), id).toBeDefined();
    }
  });

  it('marks only the demo layer as needing the demo tools', () => {
    for (const part of DEMO_PARTS) {
      expect(part.toolsOnly === true, part.id).toBe(part.group === 'demo');
    }
  });

  it('needs a reload exactly for the parts that turn a feature flag or are read at boot', () => {
    const reloading = DEMO_PARTS.filter(partNeedsReload).map((part) => part.id);
    expect(reloading).toEqual([
      'for-you',
      'contracts',
      'passwords',
      'reviews',
      'activity',
      'external',
      'demo-agent',
      'demo-simulation',
    ]);
    expect(reloadParts(['mail', 'reviews', 'for-you'])).toEqual([
      'for-you',
      'reviews',
    ]);
  });

  it('names only chapters and commands the live agent has', () => {
    const chapters = new Set(AGENT_CHAPTERS.map((chapter) => chapter.id));
    const commands = new Set(AGENT_COMMANDS.map((command) => command.id));
    for (const id of PARTS_BY.chapters.keys()) {
      expect(chapters.has(id), `chapter ${id}`).toBe(true);
    }
    for (const id of PARTS_BY.commands.keys()) {
      expect(commands.has(id), `command ${id}`).toBe(true);
    }
  });

  it('matches promotion ids exactly and by prefix', () => {
    expect(partsFor('promotions', 'home-setup')).toEqual([
      'connect-tools',
      'integrations-settings',
    ]);
    expect(partsFor('promotions', 'import:email')).toEqual(['import-cards']);
    expect(partsFor('promotions', 'calendar-accounts:stopped')).toEqual([
      'setup-prompts',
    ]);
    expect(partsFor('promotions', 'something-else')).toEqual([]);
  });

  it('hides a switch as soon as one part it depends on is hidden', () => {
    expect(shownIn([], 'chapters', 'team-und-freigaben')).toBe(true);
    expect(shownIn(['channels'], 'chapters', 'team-und-freigaben')).toBe(false);
    expect(shownIn(['drive'], 'chapters', 'team-und-freigaben')).toBe(false);
    expect(shownIn(['mail'], 'chapters', 'team-und-freigaben')).toBe(true);
    expect(shownIn(['mail'], 'nav', 'not-a-part')).toBe(true);
  });
});

describe('presets', () => {
  it('has the six built-in presets with texts in both languages', () => {
    expect(DEMO_PRESETS.map((preset) => preset.id)).toEqual([
      'original',
      'sales',
      'communication',
      'minimal',
      'dashboards',
      'synclogin',
    ]);
    for (const preset of DEMO_PRESETS) {
      for (const key of [preset.labelKey, preset.descriptionKey]) {
        expect(message(en, key), `en ${key}`).toBeTypeOf('string');
        expect(message(GERMAN, key), `de ${key}`).toBeTypeOf('string');
      }
    }
  });

  it('hides only known parts, each once', () => {
    for (const preset of DEMO_PRESETS) {
      expect(normalizeHidden(preset.hidden)).toHaveLength(preset.hidden.length);
    }
  });

  it('keeps what each preset is for', () => {
    const sales = demoPreset('sales')?.hidden ?? [];
    for (const id of ['crm', 'mail', 'calendar', 'scheduling']) {
      expect(sales, id).not.toContain(id);
    }
    for (const id of ['reviews', 'databases', 'passwords']) {
      expect(sales, id).toContain(id);
    }

    const communication = demoPreset('communication')?.hidden ?? [];
    for (const id of ['mail', 'channels', 'calendar']) {
      expect(communication, id).not.toContain(id);
    }
    for (const id of ['tasks', 'drive', 'crm', 'agents']) {
      expect(communication, id).toContain(id);
    }

    const minimal = demoPreset('minimal')?.hidden ?? [];
    for (const id of [
      'connect-tools',
      'integrations-settings',
      'tutorial-videos',
      'view-tours',
      'setup-prompts',
      'billing',
    ]) {
      expect(minimal, id).toContain(id);
    }
    expect(
      minimal.filter((id) => demoPart(id)?.group === 'navigation')
    ).toEqual([]);

    // The dashboard demos keep what they open and every area a dashboard
    // block counts, and drop the setup noise.
    const dashboards = demoPreset('dashboards')?.hidden ?? [];
    for (const id of [
      'agents',
      'drive',
      'mail',
      'tasks',
      'calendar',
      'crm',
      'channels',
      'notifications',
      'home-composer',
      'ai-entries',
    ]) {
      expect(dashboards, id).not.toContain(id);
    }
    for (const id of minimal) expect(dashboards, id).toContain(id);
    expect(sameHidden(dashboards, minimal)).toBe(false);

    // SyncLogin alone: every module and Macro-only settings page goes, the
    // integrations SyncLogin owns stay.
    const synclogin = demoPreset('synclogin')?.hidden ?? [];
    expect(synclogin).toContain('macro-settings');
    expect(synclogin).not.toContain('integrations-settings');
    for (const part of DEMO_PARTS) {
      if (part.group === 'navigation')
        expect(synclogin, part.id).toContain(part.id);
    }
  });

  it('keeps Machines and the MCP server in the SyncLogin preset', () => {
    const synclogin = demoPreset('synclogin')?.hidden ?? [];
    for (const tab of ['Harness', 'Agent']) {
      expect(shownIn(synclogin, 'settingsTabs', tab), tab).toBe(false);
      expect(settingsTabKeptIn(synclogin, tab), tab).toBe(true);
    }
    expect(settingsTabKeptIn(synclogin, 'Agents')).toBe(false);
    // Hiding only the Agents module keeps nothing.
    expect(settingsTabKeptIn(['agents'], 'Harness')).toBe(false);
  });

  it('hides no demo tool in a preset: those stay the presenter’s', () => {
    for (const preset of DEMO_PRESETS) {
      expect(preset.hidden.filter((id) => demoPart(id)?.toolsOnly)).toEqual([]);
    }
  });

  it('normalizes and compares hidden lists', () => {
    expect(normalizeHidden(['crm', 'nope', 'mail', 'crm'])).toEqual([
      'mail',
      'crm',
    ]);
    expect(sameHidden(['crm', 'mail'], ['mail', 'crm', 'crm'])).toBe(true);
    expect(sameHidden(['crm'], ['mail'])).toBe(false);
  });
});

describe('URL parameters', () => {
  it('reads nothing from a URL without the parameters', () => {
    expect(readChoiceParams('')).toBeUndefined();
    expect(readChoiceParams('?demo-tools&demo-fast')).toBeUndefined();
  });

  it('reads a preset and lists of known parts', () => {
    expect(
      readChoiceParams(
        '?demo-preset=sales&demo-hide=mail,%20crm,nope&demo-show=reviews'
      )
    ).toEqual({
      reset: false,
      preset: 'sales',
      hide: ['mail', 'crm'],
      show: ['reviews'],
    });
  });

  it('reads the simulation alias as its part', () => {
    expect(readChoiceParams('?demo-show=simulation')?.show).toEqual([
      'demo-simulation',
    ]);
  });

  it('applies a preset, then hide, then show', () => {
    const choice = applyChoiceParams(
      ORIGINAL_CHOICE,
      { reset: false, preset: 'minimal', hide: ['crm'], show: ['billing'] },
      []
    );
    const expected = normalizeHidden([
      ...(demoPreset('minimal')?.hidden ?? []).filter((id) => id !== 'billing'),
      'crm',
    ]);
    expect(choice.hidden).toEqual(expected);
    expect(choice.origin).toBe('manual');
    expect(choice.preset).toBeUndefined();
  });

  it('names the preset while the choice equals it', () => {
    const choice = applyChoiceParams(
      ORIGINAL_CHOICE,
      { reset: false, preset: 'sales', hide: [], show: [] },
      []
    );
    expect(choice.preset).toBe('sales');
    expect(sameHidden(choice.hidden, demoPreset('sales')?.hidden ?? [])).toBe(
      true
    );
  });

  it('adds to and removes from the stored choice without a preset', () => {
    const stored: DemoChoice = { hidden: ['mail', 'crm'], origin: 'manual' };
    const choice = applyChoiceParams(
      stored,
      { reset: false, hide: ['tasks'], show: ['crm'] },
      []
    );
    expect(choice.hidden).toEqual(['mail', 'tasks']);
  });

  it('ignores an unknown preset and keeps what is stored', () => {
    const stored: DemoChoice = { hidden: ['mail'], origin: 'manual' };
    expect(
      applyChoiceParams(
        stored,
        { reset: false, preset: 'nope', hide: [], show: [] },
        []
      )
    ).toBe(stored);
  });

  it('starts from the original on a reset', () => {
    const stored: DemoChoice = { hidden: ['mail'], origin: 'manual' };
    expect(
      applyChoiceParams(stored, { reset: true, hide: [], show: [] }, [])
    ).toBe(ORIGINAL_CHOICE);
    expect(
      applyChoiceParams(stored, { reset: true, hide: ['crm'], show: [] }, [])
        .hidden
    ).toEqual(['crm']);
  });

  it('applies a saved set of this browser by its id', () => {
    const sets = [{ id: 'set-1', name: 'Fair', hidden: ['mail', 'tasks'] }];
    const choice = applyChoiceParams(
      ORIGINAL_CHOICE,
      { reset: false, preset: 'set-1', hide: [], show: [] },
      sets
    );
    expect(choice.hidden).toEqual(['mail', 'tasks']);
    expect(choice.preset).toBe('set-1');
  });

  it('builds a visitor link that round-trips the choice', () => {
    const cases: DemoChoice[] = [
      ORIGINAL_CHOICE,
      {
        hidden: demoPreset('sales')?.hidden ?? [],
        preset: 'sales',
        origin: 'manual',
      },
      { hidden: ['mail', 'billing'], origin: 'manual' },
      {
        hidden: (demoPreset('minimal')?.hidden ?? []).filter(
          (id) => id !== 'billing'
        ),
        preset: 'minimal',
        origin: 'manual',
      },
      { hidden: ['mail'], preset: 'set-custom', origin: 'manual' },
    ];
    for (const choice of cases) {
      const link = choiceLink(
        'http://localhost:3071/index.html?demo-tools&demo-shell#/tasks',
        choice
      );
      const url = new URL(link);
      expect(url.hash).toBe('');
      expect(url.pathname).toBe('/index.html');
      expect(url.searchParams.has('demo-tools')).toBe(false);
      expect(url.searchParams.has('demo-shell')).toBe(false);
      expect(url.searchParams.has('demo-clean')).toBe(true);
      const params = readChoiceParams(url.search);
      expect(params).toBeDefined();
      if (!params) continue;
      // A visitor with another choice stored gets the link's choice.
      const opened = applyChoiceParams(
        { hidden: ['crm', 'tasks'], origin: 'manual' },
        params,
        []
      );
      expect(sameHidden(opened.hidden, choice.hidden), link).toBe(true);
    }
  });

  it('writes the shortest link for a preset', () => {
    expect(
      choiceLink('http://localhost:3071/', {
        hidden: demoPreset('sales')?.hidden ?? [],
        preset: 'sales',
        origin: 'manual',
      })
    ).toBe('http://localhost:3071/?demo-preset=sales&demo-clean');
    expect(
      choiceLink('http://localhost:3071/', {
        hidden: ['mail', 'crm'],
        origin: 'manual',
      })
    ).toBe(
      'http://localhost:3071/?demo-preset=original&demo-hide=mail,crm&demo-clean'
    );
  });
});

describe('persistence', () => {
  it('uses keys under the demo prefix, which starts and locale switches keep', () => {
    expect(DEMO_SETTINGS_STORAGE_KEY.startsWith(DEMO_STORAGE_PREFIX)).toBe(
      true
    );
    expect(DEMO_SETTINGS_SETS_KEY.startsWith(DEMO_STORAGE_PREFIX)).toBe(true);
  });

  it('round-trips a choice through storage', () => {
    const storage = memoryStorage();
    expect(readChoice(storage)).toBe(ORIGINAL_CHOICE);
    writeChoice(
      { hidden: ['crm', 'mail', 'nope'], preset: 'x', origin: 'kit', kit: 'k' },
      storage
    );
    expect(readChoice(storage)).toEqual({
      hidden: ['mail', 'crm'],
      preset: 'x',
      origin: 'kit',
      kit: 'k',
    });
  });

  it('falls back to the original for unreadable or foreign data', () => {
    expect(parseChoice('{')).toBe(ORIGINAL_CHOICE);
    expect(parseChoice('[]')).toBe(ORIGINAL_CHOICE);
    expect(parseChoice('{"v":2,"hidden":["mail"]}')).toBe(ORIGINAL_CHOICE);
    expect(parseChoice('{"v":1,"hidden":"mail"}').hidden).toEqual([]);
  });

  it('reads saved sets and drops broken ones', () => {
    expect(parseCustomSets(null)).toEqual([]);
    expect(
      parseCustomSets(
        JSON.stringify({
          v: 1,
          sets: [
            { id: 'set-1', name: ' Fair ', hidden: ['mail', 'nope'] },
            { id: 'sales', name: 'Shadows a built-in', hidden: [] },
            { id: 'set-2', name: '  ', hidden: [] },
            'broken',
          ],
        })
      )
    ).toEqual([{ id: 'set-1', name: 'Fair', hidden: ['mail'] }]);
  });

  it('boots with storage plus the URL, and a reset clears the choice', () => {
    const storage = memoryStorage();
    writeChoice({ hidden: ['mail'], origin: 'manual' }, storage);
    expect(computeBootChoice('', storage).hidden).toEqual(['mail']);
    expect(
      computeBootChoice('?demo-show=mail&demo-hide=crm', storage).hidden
    ).toEqual(['crm']);
    expect(computeBootChoice('?demo-reset', storage)).toBe(ORIGINAL_CHOICE);
    expect(
      computeBootChoice('?demo-reset&demo-preset=minimal', storage).preset
    ).toBe('minimal');
  });

  it('a boot choice read before the installer expands a state code reads the code', async () => {
    const { encodeStateCodeSync } = await import('../url-state/code');
    vi.resetModules();
    history.replaceState(
      null,
      '',
      `/?s=${encodeStateCodeSync({ v: 1, p: { hide: 'crm' } })}#/tasks`
    );
    try {
      const fresh = await import('./choice');
      expect(fresh.bootChoice().hidden).toEqual(['crm']);
    } finally {
      history.replaceState(null, '', '/');
    }
  });
});

describe('Branding Studio kits', () => {
  it('applies a kit’s preset and switches', () => {
    const choice = kitChoice(
      ORIGINAL_CHOICE,
      {
        id: 'kit-a',
        demo: { preset: 'minimal', hide: ['crm'], show: ['billing'] },
      },
      []
    );
    expect(choice.origin).toBe('kit');
    expect(choice.kit).toBe('kit-a');
    expect(choice.hidden).toContain('crm');
    expect(choice.hidden).toContain('connect-tools');
    expect(choice.hidden).not.toContain('billing');
  });

  it('never replaces a choice made by hand', () => {
    const manual: DemoChoice = { hidden: ['mail'], origin: 'manual' };
    const choice = kitChoice(
      manual,
      { id: 'kit-a', demo: { preset: 'sales' } },
      []
    );
    expect(choice.hidden).toEqual(['mail']);
    expect(choice.origin).toBe('manual');
    expect(choice.kit).toBe('kit-a');
  });

  it('takes back what a kit applied when the next kit has no choice', () => {
    const fromKit = kitChoice(
      ORIGINAL_CHOICE,
      { id: 'a', demo: { preset: 'sales' } },
      []
    );
    const next = kitChoice(fromKit, { id: 'b' }, []);
    expect(next.hidden).toEqual([]);
    expect(next.origin).toBe('default');
    expect(next.kit).toBe('b');
  });

  it('leaves the choice alone for the kit it already considered', () => {
    const fromKit = kitChoice(
      ORIGINAL_CHOICE,
      { id: 'a', demo: { preset: 'sales' } },
      []
    );
    expect(
      kitChoice(fromKit, { id: 'a', demo: { preset: 'minimal' } }, [])
    ).toBe(fromKit);
  });
});

describe('the running page’s choice', () => {
  let restoreReloader: () => void;
  let reloads: number;
  let reopens: boolean[];

  beforeEach(() => {
    vi.useFakeTimers();
    reloads = 0;
    reopens = [];
    restoreReloader = setDemoSettingsReloader((reopenControls) => {
      reloads++;
      reopens.push(reopenControls);
    });
    resetDemoChoice();
    for (const set of demoCustomSets()) deleteDemoCustomSet(set.id);
    vi.runAllTimers();
    reloads = 0;
  });

  afterEach(() => {
    restoreReloader();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('hides and shows a part live and stores it', () => {
    setDemoPartShown('mail', false);
    expect(demoShows('mail')).toBe(false);
    expect(demoNavShown('mail')).toBe(false);
    expect(demoNavShown('calendar')).toBe(true);
    expect(demoRouteShown('/mail/thread-1')).toBe(false);
    expect(demoRouteShown('/home')).toBe(true);
    expect(demoCreatableShown('email')).toBe(false);
    expect(demoSettingsTabShown('Email')).toBe(false);
    expect(demoToolOffered('list_mail_threads')).toBe(false);
    expect(demoToolOffered('list_tasks')).toBe(true);
    expect(demoChapterOffered('e-mail')).toBe(false);
    expect(demoCommandOffered('reply-to-mail')).toBe(false);
    expect(readChoice().hidden).toEqual(['mail']);
    expect(readChoice().origin).toBe('manual');

    setDemoPartShown('mail', true);
    expect(demoShows('mail')).toBe(true);
    expect(demoNavShown('mail')).toBe(true);
    expect(readChoice().hidden).toEqual([]);
    // Shown again equals the original preset.
    expect(demoChoice().preset).toBe('original');
    vi.runAllTimers();
    expect(reloads).toBe(0);
  });

  it('hides the start page card with either of its two parts', () => {
    setDemoPartShown('integrations-settings', false);
    expect(demoPromotionShown('home-setup')).toBe(false);
    expect(demoPromotionShown('import:email')).toBe(true);
    setDemoPartShown('integrations-settings', true);
    setDemoPartShown('connect-tools', false);
    expect(demoPromotionShown('home-setup')).toBe(false);
  });

  it('applies a preset in one step and names it', () => {
    expect(applyDemoPreset('minimal')).toBe(true);
    expect(demoChoice().preset).toBe('minimal');
    expect(demoShows('connect-tools')).toBe(false);
    setDemoPartShown('crm', false);
    expect(demoChoice().preset).toBeUndefined();
    expect(applyDemoPreset('nope')).toBe(false);
    resetDemoChoice();
    expect(demoChoice().hidden).toEqual([]);
    expect(demoChoice().origin).toBe('default');
  });

  it('reloads once when a part that turns a feature flag changes', () => {
    setDemoPartShown('mail', false);
    vi.runAllTimers();
    expect(reloads).toBe(0);

    setDemoPartShown('reviews', false);
    setDemoPartShown('activity', false);
    expect(demoReloadPending()).toBe(true);
    vi.runAllTimers();
    expect(reloads).toBe(1);
  });

  it('does not reload when the flags are back where the page booted', () => {
    setDemoPartShown('reviews', false);
    setDemoPartShown('reviews', true);
    expect(demoReloadPending()).toBe(false);
    vi.runAllTimers();
    expect(reloads).toBe(0);
  });

  it('saves, renames and deletes own presets', () => {
    setDemoPartShown('mail', false);
    setDemoPartShown('crm', false);
    const id = saveDemoCustomSet('  Trade fair  ');
    expect(id).toBeDefined();
    if (!id) return;
    expect(demoCustomSets()).toEqual([
      { id, name: 'Trade fair', hidden: ['mail', 'crm'] },
    ]);
    expect(demoChoice().preset).toBe(id);
    expect(readCustomSets()).toHaveLength(1);
    expect(saveDemoCustomSet('   ')).toBeUndefined();

    expect(renameDemoCustomSet(id, 'Fair 2')).toBe(true);
    expect(renameDemoCustomSet(id, ' ')).toBe(false);
    expect(demoCustomSets()[0]?.name).toBe('Fair 2');

    resetDemoChoice();
    expect(applyDemoPreset(id)).toBe(true);
    expect(demoChoice().hidden).toEqual(['mail', 'crm']);

    deleteDemoCustomSet(id);
    expect(demoCustomSets()).toEqual([]);
    expect(readCustomSets()).toEqual([]);
    // The choice itself stays, now without a name.
    expect(demoChoice().hidden).toEqual(['mail', 'crm']);
    expect(demoChoice().preset).toBeUndefined();
  });

  it('follows an applied kit unless the presenter chose by hand', () => {
    followDemoKit({ id: 'kit-a', demo: { preset: 'minimal' } });
    expect(demoChoice().preset).toBe('minimal');
    expect(demoChoice().origin).toBe('kit');

    setDemoPartShown('crm', false);
    followDemoKit({ id: 'kit-b', demo: { preset: 'sales' } });
    expect(demoChoice().origin).toBe('manual');
    expect(demoShows('crm')).toBe(false);
    expect(demoShows('agents')).toBe(true);

    // "Reset to original" hands the choice back to the kits.
    resetDemoChoice();
    followDemoKit({ id: 'kit-c', demo: { hide: ['mail'] } });
    expect(demoChoice().hidden).toEqual(['mail']);
  });

  it('leaves the route of a part that was just hidden for the start page', () => {
    location.hash = '#/companies/pipeline/p-1';
    setDemoPartShown('mail', false);
    expect(location.hash).toBe('#/companies/pipeline/p-1');
    setDemoPartShown('crm', false);
    expect(location.hash).toBe('#/home');
    location.hash = '';
  });

  it('stops offering the live agent chapters of a hidden part', () => {
    const all = chaptersFor(false).map((chapter) => chapter.id);
    expect(all).toContain('crm');
    setDemoPartShown('crm', false);
    const offered = chaptersFor(false).map((chapter) => chapter.id);
    expect(offered).not.toContain('crm');
    expect(offered).toHaveLength(all.length - 1);
  });

  it('reloads once when the live agent is switched', () => {
    setDemoPartShown('demo-agent', false);
    expect(demoReloadPending()).toBe(true);
    vi.runAllTimers();
    expect(reloads).toBe(1);
  });

  it('reopens the controls it reloaded from, though leaving the route closed them', () => {
    const panel = document.createElement('div');
    panel.setAttribute('data-demo-panel', '');
    document.body.append(panel);
    setDemoPartShown('demo-agent', false);
    // The phone sheet closes when a hidden route sends the page home.
    panel.remove();
    vi.runAllTimers();
    expect(reopens).toEqual([true]);

    // Back as the page booted: no reload. Hidden again with the controls
    // closed: a reload that leaves them closed.
    setDemoPartShown('demo-agent', true);
    setDemoPartShown('demo-agent', false);
    vi.runAllTimers();
    expect(reopens).toEqual([true, false]);
  });

  it('reopens the controls once after a reload they asked for', () => {
    expect(takeDemoSettingsReopen()).toBe(false);
    sessionStorage.setItem(DEMO_SETTINGS_REOPEN_KEY, '1');
    expect(takeDemoSettingsReopen()).toBe(true);
    expect(demoSettingsReopened()).toBe(true);
    expect(takeDemoSettingsReopen()).toBe(false);
  });
});

describe('a kit’s demo choice', () => {
  it('is part of the kit format and survives parsing', () => {
    const kit = readKit({
      ...fintaroKit,
      demo: { preset: 'sales', hide: ['crm'], show: ['agents'] },
    });
    expect(kit?.demo).toEqual({
      preset: 'sales',
      hide: ['crm'],
      show: ['agents'],
    });
    expect(readKit(fintaroKit)?.demo).toBeUndefined();
  });
});

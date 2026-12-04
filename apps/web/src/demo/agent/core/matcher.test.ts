import { describe, expect, it } from 'vitest';
import type { AgentCommand, CommandWorld } from './catalogue';
import { findDate, isoDay } from './dates';
import { matchCommand } from './matcher';
import { buildModelPrompt, readModelAnswer } from './model';

/** Wednesday, 2 December 2026. */
const NOW = new Date(2026, 11, 2, 10, 30);

const WORLD: CommandWorld = {
  areas: [
    {
      id: 'mail',
      label: 'E-Mail',
      names: ['e mail*', 'mail*', 'posteingang', 'inbox'],
    },
    { id: 'tasks', label: 'Aufgaben', names: ['aufgaben', 'tasks'] },
    {
      id: 'companies',
      label: 'Kunden',
      names: [
        'kunden',
        'crm',
        'vertriebspipeline',
        'sales pipeline',
        'pipeline',
      ],
    },
    {
      id: 'branding-studio',
      label: 'Branding Studio',
      names: ['branding studio', 'branding'],
    },
  ],
  people: [
    { id: 'macro|sophie', label: 'Sophie', names: ['Sophie Wagner', 'Sophie'] },
    {
      id: 'macro|max',
      label: 'Maximilian',
      names: ['Maximilian Gruber', 'Maximilian'],
    },
  ],
  brands: [
    {
      id: 'kira-bento',
      label: 'Kira · C Bento',
      names: ['Kira · C Bento', 'bento'],
    },
    {
      id: 'original',
      label: 'Original Macro',
      names: ['Original Macro', 'original'],
    },
  ],
  locales: [
    { id: 'de', label: 'Deutsch', names: ['deutsch', 'german'] },
    { id: 'en', label: 'English', names: ['englisch', 'english'] },
  ],
  chapters: [
    { id: 'branding', label: 'Branding', names: ['Branding', 'marke*'] },
    {
      id: 'home-und-aufgabe',
      label: 'Start und neue Aufgabe',
      names: ['aufgabe*', 'task*'],
    },
  ],
};

function command(
  id: string,
  keywords: AgentCommand['keywords'],
  params: AgentCommand['params'],
  hints?: readonly string[]
): AgentCommand {
  return {
    id,
    titleKey: 'demo.agentName',
    exampleKeys: [],
    keywords,
    hints,
    params,
    touch: true,
    reply: () => '',
    build: () => [],
  };
}

const LABEL = 'demo.agentName' as const;

const COMMANDS: AgentCommand[] = [
  command(
    'show-area',
    [],
    [
      {
        name: 'area',
        labelKey: LABEL,
        kind: 'choice',
        source: 'areas',
        required: true,
      },
    ],
    ['zeig*', 'oeffne*', 'show', 'open']
  ),
  command(
    'create-task',
    [
      ['leg*', 'erstell*', 'create', 'add', 'new'],
      ['aufgabe*', 'task*'],
    ],
    [
      {
        name: 'title',
        labelKey: LABEL,
        kind: 'text',
        required: true,
        cues: ['namens', 'called'],
      },
      { name: 'assignee', labelKey: LABEL, kind: 'choice', source: 'people' },
      { name: 'due', labelKey: LABEL, kind: 'date' },
    ]
  ),
  command(
    'switch-language',
    [['sprache', 'language', 'deutsch', 'german', 'englisch', 'english']],
    [
      {
        name: 'locale',
        labelKey: LABEL,
        kind: 'choice',
        source: 'locales',
        required: true,
      },
    ]
  ),
  command(
    'switch-brand',
    [['marke', 'brand', 'design']],
    [
      {
        name: 'brand',
        labelKey: LABEL,
        kind: 'choice',
        source: 'brands',
        required: true,
      },
    ]
  ),
  command(
    'start-chapter',
    [['tour', 'kapitel', 'chapter']],
    [{ name: 'chapter', labelKey: LABEL, kind: 'choice', source: 'chapters' }],
    ['start*']
  ),
];

function match(request: string) {
  const result = matchCommand(request, COMMANDS, WORLD, NOW);
  if (result.kind === 'unknown') {
    return { kind: result.kind, suggestions: result.suggestions.length };
  }
  return {
    kind: result.kind,
    command: result.command.id,
    params: result.params,
  };
}

describe('matchCommand', () => {
  it('opens the area a German request names', () => {
    expect(match('Zeig mir die Vertriebspipeline')).toEqual({
      kind: 'match',
      command: 'show-area',
      params: { area: 'companies' },
    });
  });

  it('opens the area an English request names', () => {
    expect(match('Open the email inbox, please')).toEqual({
      kind: 'match',
      command: 'show-area',
      params: { area: 'mail' },
    });
  });

  it('reads the title, the assignee and the due date of a German task', () => {
    expect(
      match(
        'Lege eine Aufgabe für Sophie an: Angebot nachfassen, fällig Freitag'
      )
    ).toEqual({
      kind: 'match',
      command: 'create-task',
      params: {
        title: 'Angebot nachfassen',
        assignee: 'macro|sophie',
        due: '2026-12-04',
      },
    });
  });

  it('reads an English task with the date at the end of its title clause', () => {
    expect(
      match(
        'Create a task for Maximilian Gruber: Send the contract by tomorrow'
      )
    ).toEqual({
      kind: 'match',
      command: 'create-task',
      params: {
        title: 'Send the contract',
        assignee: 'macro|max',
        due: '2026-12-03',
      },
    });
  });

  it('takes a quoted title and leaves the optional parameters open', () => {
    expect(match('Neue Aufgabe „Messe vorbereiten“ erstellen')).toEqual({
      kind: 'match',
      command: 'create-task',
      params: {
        title: 'Messe vorbereiten',
        assignee: undefined,
        due: undefined,
      },
    });
  });

  it('asks for the title when a task request has none', () => {
    const result = matchCommand(
      'Lege eine Aufgabe für Sophie an',
      COMMANDS,
      WORLD,
      NOW
    );
    expect(result.kind).toBe('incomplete');
    if (result.kind !== 'incomplete') return;
    expect(result.command.id).toBe('create-task');
    expect(result.missing).toEqual(['title']);
    expect(result.params.assignee).toBe('macro|sophie');
  });

  it('switches the language in either language', () => {
    expect(match('Stelle auf Englisch um')).toEqual({
      kind: 'match',
      command: 'switch-language',
      params: { locale: 'en' },
    });
    expect(match('Switch the language to German')).toEqual({
      kind: 'match',
      command: 'switch-language',
      params: { locale: 'de' },
    });
  });

  it('switches the brand by a word only that brand has', () => {
    expect(match('Wechsle die Marke zu Bento')).toEqual({
      kind: 'match',
      command: 'switch-brand',
      params: { brand: 'kira-bento' },
    });
  });

  it('opens the Branding Studio instead of switching to an unnamed brand', () => {
    expect(match('Zeig mir das Branding Studio')).toEqual({
      kind: 'match',
      command: 'show-area',
      params: { area: 'branding-studio' },
    });
  });

  it('starts a chapter, or the whole tour when none is named', () => {
    expect(match('Starte das Kapitel Branding')).toEqual({
      kind: 'match',
      command: 'start-chapter',
      params: { chapter: 'branding' },
    });
    expect(match('Start the tour')).toEqual({
      kind: 'match',
      command: 'start-chapter',
      params: { chapter: undefined },
    });
  });

  it('offers suggestions for a request no command fits', () => {
    expect(match('Bestelle bitte eine Pizza Margherita')).toEqual({
      kind: 'unknown',
      suggestions: 4,
    });
  });
});

describe('findDate', () => {
  const day = (text: string) => {
    const found = findDate(text, NOW);
    return found ? isoDay(found.date) : undefined;
  };

  it('reads relative days', () => {
    expect(day('heute')).toBe('2026-12-02');
    expect(day('bis morgen')).toBe('2026-12-03');
    expect(day('uebermorgen')).toBe('2026-12-04');
    expect(day('in 3 tagen')).toBe('2026-12-05');
    expect(day('next week')).toBe('2026-12-09');
  });

  it('takes a weekday as its next occurrence, never today', () => {
    expect(day('freitag')).toBe('2026-12-04');
    expect(day('wednesday')).toBe('2026-12-09');
    expect(day('montag')).toBe('2026-12-07');
  });

  it('reads written dates and moves a past day without a year to next year', () => {
    expect(day('am 12.12.')).toBe('2026-12-12');
    expect(day('am 1.3.')).toBe('2027-03-01');
    expect(day('2027-01-15')).toBe('2027-01-15');
    expect(day('am 31.2.2027')).toBeUndefined();
  });
});

describe('readModelAnswer', () => {
  const read = (answer: string) => {
    const result = readModelAnswer(answer, COMMANDS, WORLD, NOW);
    return result && { command: result.command.id, params: result.params };
  };

  it('accepts a command of the catalogue with allowed parameters', () => {
    expect(
      read(
        'Sure: {"command": "create-task", "params": {"title": "Angebot prüfen", "assignee": "Sophie Wagner", "due": "Freitag"}}'
      )
    ).toEqual({
      command: 'create-task',
      params: {
        title: 'Angebot prüfen',
        assignee: 'macro|sophie',
        due: '2026-12-04',
      },
    });
  });

  it('refuses a command the catalogue does not have', () => {
    expect(
      read('{"command": "delete-everything", "params": {}}')
    ).toBeUndefined();
  });

  it('refuses a required parameter with a value outside the catalogue', () => {
    expect(
      read('{"command": "switch-brand", "params": {"brand": "Evil Corp"}}')
    ).toBeUndefined();
  });

  it('refuses an answer that is not JSON', () => {
    expect(read('I would open the tasks.')).toBeUndefined();
  });

  it('lists every command and its allowed values in the prompt', () => {
    const [system, user] = buildModelPrompt('Zeig Mail', COMMANDS, WORLD, NOW);
    expect(system?.content).toContain(
      '- show-area: area (required, one of: mail=E-Mail'
    );
    expect(system?.content).toContain('Today is 2026-12-02.');
    expect(user?.content).toBe('Zeig Mail');
  });
});

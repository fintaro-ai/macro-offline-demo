import {
  createEvaluator,
  isBlockNode,
  parseProgram,
  rootInfo,
} from '@app/features/workspace-shell/core/dashboard/program';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BLOECKE, programmAus } from './bloecke';
import { DASHBOARD_EN } from './englisch';
import {
  demoAendern,
  demoHinzufuegen,
  pruefen,
  standardDashboard,
} from './generator';

// The world's language: German unless a test switches to the English world
const welt = vi.hoisted(() => ({ locale: 'de' }));
vi.mock('@app/demo/store/current', () => ({
  getDemoStore: () => ({ locale: welt.locale }),
}));
afterEach(() => {
  welt.locale = 'de';
});

const WERKZEUGE = [...new Set(BLOECKE.map((b) => b.werkzeug))];

function neueIds(vorher: string, nachher: string): string[] {
  const alt = rootInfo(vorher)?.ids ?? [];
  return (rootInfo(nachher)?.ids ?? []).filter((id) => !alt.includes(id));
}

/** Starts: an empty dashboard, and one with every block but `id`. */
function starts(id: string): string[] {
  return [
    programmAus('Test', 'Alle Bausteine', []),
    programmAus(
      'Test',
      'Alle Bausteine',
      BLOECKE.map((b) => b.id).filter((x) => x !== id)
    ),
  ];
}

describe('suggestion chips', () => {
  for (const block of BLOECKE) {
    const en = DASHBOARD_EN[block.label];

    it(`„+ ${block.label}“ adds exactly ${block.id}`, () => {
      expect(en).toBeDefined();
      for (const start of starts(block.id)) {
        // The chip sends the block's id
        for (const result of [
          demoHinzufuegen(WERKZEUGE, start, block.id),
          demoAendern(WERKZEUGE, start, block.id),
        ]) {
          expect(neueIds(start, result.programm)).toEqual([block.id]);
          expect(pruefen(result.programm).ok).toBe(true);
        }
        // Typed or spoken: the label in German and in English
        for (const wunsch of [`${block.label} dazu`, `add ${en}`]) {
          const result = demoAendern(WERKZEUGE, start, wunsch);
          expect(neueIds(start, result.programm), wunsch).toEqual([block.id]);
        }
      }
    });
  }

  it('adds nothing the person may not use, or that is already there', () => {
    const start = programmAus('Test', 'U', ['b_termine']);
    expect(
      demoHinzufuegen(['termine_heute'], start, 'b_pipeline').programm
    ).toBe(start);
    expect(demoHinzufuegen(WERKZEUGE, start, 'b_termine').programm).toBe(start);
  });
});

describe('the sales dashboard', () => {
  const verkauf = standardDashboard(
    {
      id: 'test',
      vorname: 'Test',
      name: 'Test Person',
      titel: 'Vertrieb',
      abteilung: 'Vertrieb',
      rolle: 'mitarbeiter',
    },
    WERKZEUGE,
    new Date(2026, 0, 5)
  );

  it('counts its own tiles as their blocks', () => {
    expect(rootInfo(verkauf)?.ids).toContain('k_pipeline');
    expect(demoHinzufuegen(WERKZEUGE, verkauf, 'b_aufgaben').programm).toBe(
      verkauf
    );
    expect(
      rootInfo(demoAendern(WERKZEUGE, verkauf, 'Pipeline entfernen').programm)
        ?.ids
    ).not.toContain('k_pipeline');
    expect(
      rootInfo(demoAendern(WERKZEUGE, verkauf, 'Termine nach oben').programm)
        ?.ids[0]
    ).toBe('l_termine');
  });
});

describe('sentences', () => {
  const start = programmAus('Test', 'U', ['b_aufgaben', 'b_termine']);

  it('understands English verbs', () => {
    expect(
      rootInfo(
        demoAendern(WERKZEUGE, start, 'appointments to the top').programm
      )?.ids
    ).toEqual(['b_termine', 'b_aufgaben']);
    expect(
      rootInfo(demoAendern(WERKZEUGE, start, 'remove my tasks').programm)?.ids
    ).toEqual(['b_termine']);
  });

  it('reads „freigeben“ as approvals', () => {
    const r = demoAendern(WERKZEUGE, start, 'Was ich freigeben soll, bitte');
    expect(neueIds(start, r.programm)).toEqual(['b_freigaben']);
  });
});

/** A tile's evaluated fields, with `daten` as the answer of every tool. */
function kachel(id: string, daten: Record<string, unknown> | undefined) {
  const programm = programmAus('Test', 'U', [id]);
  const ev = createEvaluator(parseProgram(programm), {
    query: (_call, fallback) => daten ?? fallback,
  });
  const node = ev.statement(id);
  if (!isBlockNode(node)) throw new Error(`${id} is no block`);
  return node.props;
}

describe('tiles', () => {
  it('weighs the pipeline against its target', () => {
    const unter = kachel('b_pipeline', {
      gewichtet: 3_900_000,
      ziel: 5_000_000,
    });
    expect(unter.trend).toBe('ab');
    expect(unter.hinweis).toBe('78 % vom Ziel (5 Mio €)');
    const ueber = kachel('b_pipeline', {
      gewichtet: 5_200_000,
      ziel: 5_000_000,
    });
    expect(ueber.trend).toBe('auf');
    expect(ueber.hinweis).toBe('104 % vom Ziel (5 Mio €)');
    // While it loads: no target, no arrow
    const laedt = kachel('b_pipeline', undefined);
    expect(laedt.trend).toBeNull();
    expect(laedt.hinweis).toBeNull();
  });

  it('shows open approvals without a link when there are none', () => {
    const keine = kachel('b_freigaben', { anzahl: 0, rows: [] });
    expect(keine.wert).toBe('Nichts offen');
    expect(keine.ziel).toBeNull();
    expect(keine.hinweis).toBe('Freigaben, die auf Sie warten');
    const drei = kachel('b_freigaben', { anzahl: 3, rows: [] });
    expect(drei.wert).toBe(3);
    expect(drei.ziel).toBe('/app/freigaben');
    // While it loads the count is unknown, not "nothing open"
    expect(kachel('b_freigaben', undefined).wert).toBeNull();
  });
});

describe('in the English world', () => {
  it('adds an English tile and answers in English', () => {
    welt.locale = 'en';
    const start = programmAus('Test', 'U', ['b_termine']);
    const r = demoHinzufuegen(WERKZEUGE, start, 'b_freigaben');
    expect(neueIds(start, r.programm)).toEqual(['b_freigaben']);
    expect(r.antwort).toBe('“What I have to approve” added.');
    expect(r.programm).toContain('"Approvals waiting for you"');
    expect(r.programm).not.toContain('Nichts offen');
    expect(demoAendern(WERKZEUGE, start, 'remove appointments').antwort).toBe(
      '“My appointments today” removed.'
    );
  });

  it('words the pipeline target and empty approvals in English', () => {
    welt.locale = 'en';
    expect(
      kachel('b_pipeline', { gewichtet: 3_900_000, ziel: 5_000_000 }).hinweis
    ).toBe('78% of target (€5m)');
    expect(kachel('b_freigaben', { anzahl: 0, rows: [] }).wert).toBe(
      'Nothing open'
    );
  });
});

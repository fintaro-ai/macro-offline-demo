// @vitest-environment jsdom
/**
 * The agent team scene's plan: it registers as a parallel scene of kind
 * `team` with five distinct agents, each agent has a file and a timeline of
 * about the right length, every text exists in both languages, and the five
 * files agree on the offer's figures (note, table, mail, page and tasks).
 */
import { describe, expect, it } from 'vitest';
import de from '../../../../lib/i18n/locales/de/demo-live-team';
import en from '../../../../lib/i18n/locales/en/demo-live-team';
import '../../adapters';
import { hasLiveAdapter, liveScene, liveSceneCards } from '../../registry';
import type { LiveLocale, LiveText, PlanStep } from '../../types';
import { pickText } from '../../types';
import { AGENT_TEAM, START_DELAYS, TEAM_AGENTS } from './agent-team.scene';
import {
  CUSTOMER_MAIL,
  DISCOUNT_RATE,
  euro,
  lineTotal,
  offerTotals,
  PRICE_LINES,
} from './offer-data';
import { finishedPage } from './plan-dashboard';
import { MAIL_SUBJECT_TEXT, mailBody } from './plan-mail';
import { PRICE_ROWS, priceFormulas } from './plan-prices';
import { partOfAgent, TEAM_PARTS, TEAM_SCENE_ID } from './team-parts';
import { nominalDurationMs } from './timing';

const LOCALES: LiveLocale[] = ['de', 'en'];

function stepsOf(agentId: string): readonly PlanStep[] {
  return (
    AGENT_TEAM.timelines.find((each) => each.agent === agentId)?.steps ?? []
  );
}

/** Everything an agent types, in one string per locale. */
function typedText(agentId: string, locale: LiveLocale): string {
  return stepsOf(agentId)
    .flatMap((step) =>
      step.kind === 'type' ? [pickText(step.text, locale)] : []
    )
    .join('\n');
}

function liveTexts(agentId: string): LiveText[] {
  return stepsOf(agentId).flatMap((step) => {
    if (step.kind === 'type' || step.kind === 'status') return [step.text];
    return [];
  });
}

describe('agent team registration', () => {
  it('registers a parallel scene of kind team with five agents', () => {
    const scene = liveScene(TEAM_SCENE_ID);
    expect(scene).toBe(AGENT_TEAM);
    expect(scene?.kind).toBe('team');
    expect(scene?.parallel).toBe(true);
    expect(scene?.agents).toHaveLength(5);
    expect(scene?.minAgents).toBe(2);
  });

  it('has an adapter loader for its kind', () => {
    expect(hasLiveAdapter('team')).toBe(true);
  });

  it('shows up as a gallery card with its kind and agents', () => {
    const card = liveSceneCards().find((each) => each.id === TEAM_SCENE_ID);
    expect(card).toBeDefined();
    expect(card).toMatchObject({
      kind: 'team',
      parallel: true,
      agentCount: 5,
      minAgents: 2,
      titleKey: 'demoLiveTeam.sceneAgentTeamTitle',
      descriptionKey: 'demoLiveTeam.sceneAgentTeamDescription',
    });
  });

  it('has a title and a description in both languages', () => {
    expect(en.sceneAgentTeamTitle).toBeTruthy();
    expect(de.sceneAgentTeamTitle).toBeTruthy();
    expect(en.sceneAgentTeamDescription).toBeTruthy();
    expect(de.sceneAgentTeamDescription).toBeTruthy();
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it('gives every agent its own name and colour', () => {
    const names = TEAM_AGENTS.map((agent) => agent.name);
    const colors = TEAM_AGENTS.map((agent) => agent.color);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(colors).size).toBe(colors.length);
  });
});

describe('agent team parts', () => {
  it('has one part per agent and one timeline per agent', () => {
    expect(TEAM_PARTS).toHaveLength(5);
    for (const agent of TEAM_AGENTS) {
      expect(partOfAgent(agent.id)).toBeDefined();
      expect(stepsOf(agent.id).length).toBeGreaterThan(0);
    }
    expect(new Set(TEAM_PARTS.map((part) => part.id)).size).toBe(5);
    expect(new Set(TEAM_PARTS.map((part) => part.file.id)).size).toBe(5);
  });

  it('requires only the offer text, the file the run opens first', () => {
    expect(
      TEAM_PARTS.filter((part) => !part.optional).map((part) => part.id)
    ).toEqual(['offer']);
    expect(AGENT_TEAM.file.id).toBe(TEAM_PARTS[0]?.file.id);
  });

  it('names every file in both languages', () => {
    for (const part of TEAM_PARTS) {
      for (const locale of LOCALES) {
        expect(pickText(part.file.name, locale).length).toBeGreaterThan(3);
      }
    }
  });

  it('routes each file to a page of the demo', () => {
    for (const part of TEAM_PARTS) {
      for (const touch of [false, true]) {
        const route = part.file.route?.({ touch });
        expect(route?.startsWith('/')).toBe(true);
      }
    }
  });
});

describe('agent team timing', () => {
  it('lets every agent work for about a minute and the scene for about 90 seconds', () => {
    const ends = TEAM_AGENTS.map((agent) => {
      const start = START_DELAYS[agent.id] ?? 0;
      const own = nominalDurationMs(stepsOf(agent.id), agent.id);
      return { id: agent.id, start, own, end: start + own };
    });
    for (const each of ends) {
      expect(each.own, `${each.id} works`).toBeGreaterThan(55_000);
      expect(each.end, `${each.id} ends`).toBeLessThan(105_000);
    }
    const last = Math.max(...ends.map((each) => each.end));
    expect(last).toBeGreaterThan(80_000);
    expect(last).toBeLessThan(100_000);
  });

  it('starts the agents within a few seconds of each other', () => {
    const starts = Object.values(START_DELAYS);
    expect(Math.max(...starts) - Math.min(...starts)).toBeLessThanOrEqual(
      12_000
    );
  });
});

describe('agent team texts', () => {
  it('says what each agent does in both languages', () => {
    for (const agent of TEAM_AGENTS) {
      const texts = liveTexts(agent.id);
      expect(texts.length).toBeGreaterThan(0);
      for (const entry of texts) {
        expect(entry.de.trim()).not.toBe('');
        expect(entry.en.trim()).not.toBe('');
      }
    }
  });

  it('keeps every status short enough for a chip', () => {
    for (const agent of TEAM_AGENTS) {
      for (const step of stepsOf(agent.id)) {
        if (step.kind !== 'status') continue;
        for (const locale of LOCALES) {
          expect(pickText(step.text, locale).length).toBeLessThanOrEqual(48);
        }
      }
    }
  });

  it('contains no web address of a real site, and no script that leaves the page', () => {
    for (const agent of TEAM_AGENTS) {
      for (const locale of LOCALES) {
        const text = typedText(agent.id, locale);
        expect(text).not.toMatch(/https?:\/\//);
        expect(text).not.toMatch(/<script/i);
      }
    }
  });
});

describe('agent team figures', () => {
  const totals = offerTotals();

  it('adds the price lines up to the totals the note and the mail name', () => {
    const subtotal = PRICE_LINES.reduce(
      (sum, line) => sum + lineTotal(line),
      0
    );
    expect(totals.subtotal).toBeCloseTo(subtotal, 2);
    expect(totals.discount).toBeCloseTo(subtotal * DISCOUNT_RATE, 2);
    expect(totals.net).toBeCloseTo(totals.subtotal - totals.discount, 2);
    expect(totals.gross).toBeCloseTo(totals.net + totals.vat, 2);
  });

  for (const locale of LOCALES) {
    it(`names the same net total in the note, the mail and the page (${locale})`, () => {
      const net = euro(totals.net, locale, false);
      expect(typedText('mara', locale)).toContain(net);
      expect(mailBody()[locale]).toContain(net);
      expect(finishedPage(locale)).toContain(net);
    });

    it(`names the offer in the mail's subject and the customer in its text (${locale})`, () => {
      expect(MAIL_SUBJECT_TEXT[locale].length).toBeGreaterThan(10);
      expect(mailBody()[locale]).toContain('Donautal');
    });
  }

  it('sums the table with formulas that cover every line', () => {
    const formulas = priceFormulas();
    expect(formulas[`E${PRICE_ROWS.first}`]).toBe(
      `=B${PRICE_ROWS.first}*D${PRICE_ROWS.first}`
    );
    expect(formulas[`E${PRICE_ROWS.subtotal}`]).toBe(
      `=SUM(E${PRICE_ROWS.first}:E${PRICE_ROWS.last})`
    );
    expect(Object.keys(formulas)).toHaveLength(PRICE_LINES.length + 5);
  });

  it('puts the customer address into the mail op', () => {
    const op = stepsOf('lena').find(
      (step) => step.kind === 'op' && step.op.kind === 'mail-to'
    );
    expect(op && op.kind === 'op' ? op.op.email : undefined).toBe(
      CUSTOMER_MAIL
    );
  });
});

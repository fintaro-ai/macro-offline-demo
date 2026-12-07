/**
 * What the simulation plays: one fixed round in which the agent teammate
 * Nova (`seed/agent-teammates.ts`) orders the Munich office's IT equipment
 * and hands two questions to the seeded agents. Every step names the seed
 * keys it works on, so its ids are the same in both locales and on every
 * run; the texts are demo data in German and English, like a seed's.
 *
 * `gapMs` is the pause before the step at 1x speed.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { AgentKey } from '../seed/ai-agents-routines-search/agents';
import type { DemoLocale } from '../store/types';

export type SimText = Record<DemoLocale, string>;

export type SimStep =
  | {
      key: string;
      kind: 'message';
      gapMs: number;
      labelKey: TranslationKey;
      /** How long Nova types before the message lands. */
      typingMs: number;
      text: SimText;
    }
  | {
      key: string;
      kind: 'task';
      gapMs: number;
      labelKey: TranslationKey;
      /** `tpd:task:<key>` in the tasks seed. */
      task: string;
      status: 'IN_PROGRESS' | 'COMPLETED';
      /** Adds Nova to the assignees. */
      assign?: boolean;
    }
  | {
      key: string;
      kind: 'session';
      gapMs: number;
      labelKey: TranslationKey;
      agent: AgentKey;
      /** Worded so the scripted answers pick a prepared intent. */
      prompt: SimText;
    }
  | {
      key: string;
      kind: 'document';
      gapMs: number;
      labelKey: TranslationKey;
      /** `doc:<key>` in the documents seed. */
      document: string;
      /** Markdown appended at the end of the document. */
      markdown: SimText;
    };

export const SIM_TASK_KEY = 'exp-office-it';
export const SIM_DOCUMENT_KEY = 'onboarding-checkliste';

export const SIM_SCRIPT: readonly SimStep[] = [
  {
    key: 'hello',
    kind: 'message',
    gapMs: 8_000,
    labelKey: 'demo.simStepMessage',
    typingMs: 2_500,
    text: {
      de: 'Guten Morgen! Ich übernehme jetzt die IT-Ausstattung für das Büro München und melde mich, sobald alles bestellt ist.',
      en: 'Good morning! I’m taking over the IT equipment for the Munich office now and will report back once everything is ordered.',
    },
  },
  {
    key: 'task-start',
    kind: 'task',
    gapMs: 12_000,
    labelKey: 'demo.simStepTaskStart',
    task: SIM_TASK_KEY,
    status: 'IN_PROGRESS',
    assign: true,
  },
  {
    key: 'sales-session',
    kind: 'session',
    gapMs: 14_000,
    labelKey: 'demo.simStepSession',
    agent: 'sales',
    prompt: {
      de: 'Wie ist der aktuelle Stand bei Donautal Logistik?',
      en: 'What is the current status with Donautal Logistik?',
    },
  },
  {
    key: 'checklist',
    kind: 'document',
    gapMs: 20_000,
    labelKey: 'demo.simStepDocument',
    document: SIM_DOCUMENT_KEY,
    markdown: {
      de: '## IT-Ausstattung Büro München\n\n- 2 × 27-Zoll-Monitor bestellt, Lieferung Donnerstag\n- 2 × Dockingstation bestellt, Lieferung Freitag\n- Zugänge werden am ersten Arbeitstag übergeben',
      en: '## IT equipment for the Munich office\n\n- 2 × 27-inch monitor ordered, arriving Thursday\n- 2 × docking station ordered, arriving Friday\n- Accounts are handed over on the first working day',
    },
  },
  {
    key: 'progress',
    kind: 'message',
    gapMs: 10_000,
    labelKey: 'demo.simStepMessage',
    typingMs: 3_000,
    text: {
      de: 'Monitore und Dockingstations sind bestellt. Ich habe die Onboarding-Checkliste um einen Abschnitt zur IT-Ausstattung ergänzt.',
      en: 'The monitors and docking stations are ordered. I added a section on the IT equipment to the onboarding checklist.',
    },
  },
  {
    key: 'support-session',
    kind: 'session',
    gapMs: 16_000,
    labelKey: 'demo.simStepSession',
    agent: 'support',
    prompt: {
      de: 'Sortiere die neuen Support-Tickets nach Dringlichkeit.',
      en: 'Triage the new support tickets by urgency.',
    },
  },
  {
    key: 'task-done',
    kind: 'task',
    gapMs: 16_000,
    labelKey: 'demo.simStepTaskDone',
    task: SIM_TASK_KEY,
    status: 'COMPLETED',
  },
  {
    key: 'done',
    kind: 'message',
    gapMs: 8_000,
    labelKey: 'demo.simStepMessage',
    typingMs: 2_500,
    text: {
      de: 'Erledigt ✅ Die Aufgabe „IT-Ausstattung Büro München bestellen“ ist abgeschlossen. Die Lieferscheine lege ich im Drive ab, sobald sie da sind.',
      en: 'Done ✅ The task “Order IT equipment for the Munich office” is complete. I’ll file the delivery notes in Drive once they arrive.',
    },
  },
];

/**
 * The in-memory runtime's model catalog and the ACP config options a session
 * advertises. Extra models (the optional local WebGPU model) are added by AI
 * providers through `registerExtraModel`.
 */
import {
  DEFAULT_MODEL,
  Model,
  MODEL_PRETTYNAME,
} from '@core/component/AI/constant/model';
import type { DemoLocale } from '../../../store/types';
import type { ConfigOption } from './acp';

export type CatalogModel = {
  id: string;
  name: string;
  group?: string;
  description?: string;
  supportsImages?: boolean;
};

const DESCRIPTIONS: Record<string, { de: string; en: string }> = {
  [Model.sonnet55]: {
    de: 'Ausgewogen: schnell und gründlich, Standard für den Alltag',
    en: 'Balanced: fast and thorough, the everyday default',
  },
  [Model.opus55]: {
    de: 'Am gründlichsten für komplexe Analysen und Entwürfe',
    en: 'Most thorough for complex analysis and drafting',
  },
  [Model.haiku55]: {
    de: 'Sehr schnell für kurze Fragen',
    en: 'Very fast for short questions',
  },
  [Model.gpt6Astra]: {
    de: 'Stark bei Tabellen, Zahlen und Struktur',
    en: 'Strong with tables, numbers and structure',
  },
  [Model.gpt62Sol]: {
    de: 'Ausführliche Antworten mit Quellen',
    en: 'Detailed answers with sources',
  },
  [Model.gpt6Luna]: {
    de: 'Kompakt und günstig',
    en: 'Compact and economical',
  },
  [Model.gemini4Hydrogen]: {
    de: 'Lange Dokumente und große Kontexte',
    en: 'Long documents and large contexts',
  },
};

const GROUPS: Record<string, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  google: 'Google',
};

const EXTRA_MODELS: CatalogModel[] = [];

/** Adds a model to the catalog (e.g. a local model once it is loaded). */
export function registerExtraModel(model: CatalogModel): void {
  const index = EXTRA_MODELS.findIndex((entry) => entry.id === model.id);
  if (index === -1) EXTRA_MODELS.push(model);
  else EXTRA_MODELS[index] = model;
}

export function unregisterExtraModel(id: string): void {
  const index = EXTRA_MODELS.findIndex((entry) => entry.id === id);
  if (index !== -1) EXTRA_MODELS.splice(index, 1);
}

export function catalogModels(locale: DemoLocale): CatalogModel[] {
  const base = Object.values(Model).map((id) => ({
    id,
    name: MODEL_PRETTYNAME[id] as string,
    group: GROUPS[id.split('/')[0] ?? ''] ?? undefined,
    description: DESCRIPTIONS[id]?.[locale],
    supportsImages: true,
  }));
  return [...base, ...EXTRA_MODELS];
}

export const DEFAULT_DEMO_MODEL: string = DEFAULT_MODEL;

export function modelName(id: string, locale: DemoLocale): string {
  return catalogModels(locale).find((model) => model.id === id)?.name ?? id;
}

export function isKnownModel(id: string, locale: DemoLocale): boolean {
  return catalogModels(locale).some((model) => model.id === id);
}

const EFFORTS = [
  { value: 'low', de: 'Niedrig', en: 'Low' },
  { value: 'medium', de: 'Mittel', en: 'Medium' },
  { value: 'high', de: 'Hoch', en: 'High' },
] as const;

export function configOptions(
  model: string,
  effort: string,
  locale: DemoLocale
): ConfigOption[] {
  return [
    {
      id: 'model',
      name: locale === 'de' ? 'Modell' : 'Model',
      category: 'model',
      type: 'select',
      currentValue: model,
      options: catalogModels(locale).map((entry) => ({
        value: entry.id,
        name: entry.name,
        ...(entry.description ? { description: entry.description } : {}),
        ...(entry.group ? { group: entry.group } : {}),
      })),
    },
    {
      id: 'reasoning_effort',
      name: locale === 'de' ? 'Denkaufwand' : 'Reasoning effort',
      category: 'thought_level',
      type: 'select',
      currentValue: effort,
      options: EFFORTS.map((entry) => ({
        value: entry.value,
        name: entry[locale],
      })),
    },
  ];
}

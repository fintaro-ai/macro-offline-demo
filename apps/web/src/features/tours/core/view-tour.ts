import { t, type TranslationKey } from '@app/lib/i18n';
import type { TourStep } from '@ui/components/Tour';

export type ViewTourVideo = {
  youtubeId: string;
  title: string;
  duration: string;
};

/** What the tour offers to connect when the view's data source isn't linked yet. */
export type ViewTourConnector =
  | { kind: 'email'; label: string }
  | {
      kind: 'mcp';
      label: string;
      /** Catalog slugs of the apps; connecting any one is enough. */
      apps: readonly string[];
    };

export type ViewTourStep = TourStep & {
  /** Shown when the step has a target but nothing to point at and no entry. */
  missingHint?: string;
};

export type ViewTour = {
  /** Stable id; dismissal is saved per user under it. */
  id: string;
  title: string;
  connector?: ViewTourConnector;
  video?: ViewTourVideo;
  steps: readonly ViewTourStep[];
};

/** Identity helper so tour definitions are checked against `ViewTour`. */
export const defineViewTour = (tour: ViewTour) => tour;

type TextKeys<T, K extends keyof T> = Omit<T, K> & {
  [P in K]: undefined extends T[P] ? TranslationKey | undefined : TranslationKey;
};

type ViewTourStepKeys = TextKeys<
  ViewTourStep,
  'title' | 'description' | 'entryLabel' | 'missingHint'
>;

type ViewTourConnectorKeys =
  | { kind: 'email'; label: TranslationKey }
  | { kind: 'mcp'; label: TranslationKey; apps: readonly string[] };

/** A tour written with message keys; its text follows the interface language. */
export type ViewTourKeys = Omit<
  ViewTour,
  'title' | 'connector' | 'video' | 'steps'
> & {
  title: TranslationKey;
  connector?: ViewTourConnectorKeys;
  video?: Omit<ViewTourVideo, 'title'> & { title: TranslationKey };
  steps: readonly ViewTourStepKeys[];
};

/** `value` with each named field read through `t` whenever it renders. */
function withText<T extends object>(
  value: T,
  keys: Record<string, TranslationKey | undefined>
): T {
  const result: Record<string, unknown> = { ...value };
  for (const [name, key] of Object.entries(keys)) {
    if (key) {
      Object.defineProperty(result, name, {
        enumerable: true,
        get: () => t(key),
      });
    }
  }
  return result as T;
}

/**
 * Defines a tour from message keys: titles, descriptions, entry labels,
 * hints, the connector label and the video title render translated.
 */
export function defineTranslatedTour(tour: ViewTourKeys): ViewTour {
  return withText(
    {
      ...tour,
      connector: tour.connector
        ? withText(tour.connector, { label: tour.connector.label })
        : undefined,
      video: tour.video
        ? withText(tour.video, { title: tour.video.title })
        : undefined,
      steps: tour.steps.map((step) =>
        withText(step, {
          title: step.title,
          description: step.description,
          entryLabel: step.entryLabel,
          missingHint: step.missingHint,
        })
      ),
    },
    { title: tour.title }
  ) as unknown as ViewTour;
}

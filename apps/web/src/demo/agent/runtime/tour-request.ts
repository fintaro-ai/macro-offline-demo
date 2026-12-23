export const DEMO_TOUR_PARAM = 'demo-tour';
/** `lernen`: the chapter as a tutorial. */
export const DEMO_TOUR_MODE_PARAM = 'demo-tour-mode';
/** The act of a show to begin with. */
export const DEMO_TOUR_ACT_PARAM = 'demo-tour-act';
const LEARN = 'lernen';

export type RequestedTour = {
  chapterId?: string;
  learn?: boolean;
  act?: string;
};

/**
 * Each chapter's id is its file name. Only the keys are read, keeping the
 * agent's scripts out of the startup bundle; the registry test checks both.
 * The glob sits in a function, not at module level, so a build that never
 * asks (`DEMO_MODE` off, see `../../tools.ts`) drops it with its loaders.
 */
export function tourChapterIds(): string[] {
  return Object.keys(
    import.meta.glob([
      '../scripts/*.ts',
      '!../scripts/*.test.ts',
      '!../scripts/*-{steps,practice}.ts',
      '!../scripts/{index,areas,replay,soft-wait}.ts',
    ])
  ).map((path) => path.slice('../scripts/'.length, -3));
}

export function tourChapterId(value: string | null): string | undefined {
  const id = value?.trim().toLowerCase();
  return id && tourChapterIds().includes(id) ? id : undefined;
}

export function toolsChoice(params: URLSearchParams): boolean | undefined {
  const value = params.get('demo-tools');
  if (value !== null) return !['off', '0', 'false'].includes(value);
}

/** Only an explicitly empty value or "tour" requests every chapter. */
export function requestedTour(
  params: URLSearchParams
): RequestedTour | undefined {
  const values = params.getAll(DEMO_TOUR_PARAM);
  if (values.length !== 1 || toolsChoice(params) === false) return;
  const [value = ''] = values;
  if (value === '' || value.trim().toLowerCase() === 'tour') return {};
  const chapterId = tourChapterId(value);
  if (!chapterId) return;
  return {
    chapterId,
    learn: params.get(DEMO_TOUR_MODE_PARAM) === LEARN || undefined,
    act: params.get(DEMO_TOUR_ACT_PARAM) || undefined,
  };
}

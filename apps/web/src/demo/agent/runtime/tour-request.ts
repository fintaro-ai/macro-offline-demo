export const DEMO_TOUR_PARAM = 'demo-tour';

// Each chapter's id is its file name. Vite emits only the keys here, keeping
// the agent's scripts out of the startup bundle. The registry test checks both.
export const TOUR_CHAPTER_IDS = Object.keys(
  import.meta.glob([
    '../scripts/*.ts',
    '!../scripts/*.test.ts',
    '!../scripts/*-steps.ts',
    '!../scripts/{index,areas,replay,soft-wait}.ts',
  ])
).map((path) => path.slice('../scripts/'.length, -3));

export function tourChapterId(value: string | null): string | undefined {
  const id = value?.trim().toLowerCase();
  return id && TOUR_CHAPTER_IDS.includes(id) ? id : undefined;
}

export function toolsChoice(params: URLSearchParams): boolean | undefined {
  const value = params.get('demo-tools');
  if (value !== null) return !['off', '0', 'false'].includes(value);
}

/** Only an explicitly empty value or "tour" requests every chapter. */
export function requestedTour(
  params: URLSearchParams
): { chapterId?: string } | undefined {
  const values = params.getAll(DEMO_TOUR_PARAM);
  if (values.length !== 1 || toolsChoice(params) === false) return;
  const [value = ''] = values;
  if (value === '' || value.trim().toLowerCase() === 'tour') return {};
  const chapterId = tourChapterId(value);
  if (chapterId) return { chapterId };
}

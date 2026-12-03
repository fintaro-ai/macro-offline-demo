/**
 * Chapter "Suche": search the whole workspace for a word and open the best
 * hit. The global shortcut cannot be pressed by the agent (the app ignores
 * synthetic keys for hotkeys), so the search opens from its entry in the
 * rail, as the shortcut is named in the narration.
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  assert,
  click,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole } from '../core/target';
import { highlight, recap } from '../fx/steps';

/** The search field of the search view; its label is not translated. */
export const SEARCH_FIELD = byRole('textbox', /^(search|suche)$/i);

/** Opens the search view from the rail and types the query into its field. */
export function searchSteps(
  context: ScriptContext,
  query: string,
  narrate: { type?: AgentStep } = {}
): AgentStep[] {
  return [
    navigate('/home'),
    click(byData('sidebar-next-search'), { label: 'open the search' }),
    waitFor({ route: '/search' }),
    waitFor({ target: SEARCH_FIELD }),
    ...(narrate.type ? [narrate.type] : []),
    type(query, { target: SEARCH_FIELD, clear: true, label: 'type the query' }),
    waitFor({ idle: true }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const query = context.text({ de: 'Preisliste', en: 'Price list' });
  const title = /(preisliste|price list) 2027/i;
  // The best hit is the first result row; its title is split by the highlight.
  const hit = byData('entity', undefined, { nth: 0 });

  return [
    scene('search', t('demo.agentSearchSceneSearch'), [
      say(t('demo.agentSearchIntro')),
      ...searchSteps(context, query, {
        type: say(t('demo.agentSearchType', { query })),
      }),
      assert({
        check: (screen) => title.test(screen.find(hit)?.textContent ?? ''),
        message: 'the price list as the best hit',
        retries: 3,
      }),
      moveTo(hit),
      say(t('demo.agentSearchHits')),
    ]),
    scene('open', t('demo.agentSearchSceneOpen'), [
      ...searchSteps(context, query),
      say(t('demo.agentSearchOpen')),
      click(hit, { label: 'open the best hit' }),
      waitFor({ route: /^\/drive\/.*\/?md\//, idle: true }),
      highlight(byRole('textbox', /document content|dokumentinhalt/i)),
      recap(t('demo.agentSearchRecap', { query })),
      say(t('demo.agentSearchDone')),
    ]),
  ];
}

export const SEARCH_CHAPTER: AgentChapter = {
  id: 'suche',
  titleKey: 'demo.agentChapterSearchTitle',
  summaryKey: 'demo.agentChapterSearchSummary',
  touch: false,
  names: ['suche', 'search', 'finden', 'find'],
  build,
};

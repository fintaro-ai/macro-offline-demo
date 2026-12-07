/**
 * Chapter "Suche": search the whole workspace for a word and open the best
 * hit. The search opens from its entry in the rail (the dock on a phone), as
 * a visitor would click it; the shortcut itself is named in the narration and
 * pressed by the keyboard chapter (`tastatur.ts`).
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  assert,
  click,
  explainSteps,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, labelled, type TargetSpec } from '../core/target';
import { highlight, recap } from '../fx/steps';

/**
 * The search field: the search view's field on desktop (its label is not
 * translated), the bar above the keyboard on a phone.
 */
export function searchField(context: ScriptContext): TargetSpec {
  return context.touch
    ? byRole('textbox', context.t('commandMenu.mobileSearchOrCreate'))
    : byRole(
        'textbox',
        labelled([context.t('common.search')], /^(search|suche)$/i)
      );
}

/** A hit of the search by its title: the best one when several match. */
export function searchHit(context: ScriptContext, title: RegExp): TargetSpec {
  // A phone lists hits as buttons; the desktop's rows carry the entity.
  return context.touch
    ? byRole('button', title, { nth: 0 })
    : byData('entity', undefined, { nth: 0 });
}

/**
 * Opens the search and types the query into its field: from the rail on
 * desktop, from the dock on a phone.
 */
export function searchSteps(
  context: ScriptContext,
  query: string,
  narrate: { type?: AgentStep } = {}
): AgentStep[] {
  const field = searchField(context);
  const entry = context.touch
    ? byRole('button', context.t('nav.search'))
    : byData('sidebar-next-search');
  return [
    // The sidebar's search entry is on every desktop page: Home is opened
    // only where it is missing, or to leave a search on screen.
    navigate('/home', {
      when: (screen) =>
        screen.route().startsWith('/search') || !screen.find(entry),
    }),
    click(entry, { label: 'open the search' }),
    waitFor({ route: '/search' }),
    waitFor({ target: field }),
    ...(narrate.type ? [narrate.type] : []),
    type(query, { target: field, clear: true, label: 'type the query' }),
    waitFor({ idle: true }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const query = context.text({ de: 'Preisliste', en: 'Price list' });
  const title = /(preisliste|price list) 2027/i;
  // The best hit is the first result; its title is split by the highlight.
  const hit = searchHit(context, title);
  // A customer's name finds what the areas hold about the customer.
  const customer = 'Donautal';
  const customerHit = searchHit(context, /donautal/i);
  // The shortcut needs a keyboard, and the marks are the desktop list's.
  const desktopOnly = (step: AgentStep) => (context.touch ? [] : [step]);

  return [
    scene('search', t('demo.agentSearchSceneSearch'), [
      say(
        t(
          context.touch ? 'demo.agentSearchIntroTouch' : 'demo.agentSearchIntro'
        )
      ),
      ...explainSteps(
        searchSteps(context, query, {
          type: say(t('demo.agentSearchType', { query })),
        }),
        { 'type the query': t('demo.agentCalloutSearchQuery') }
      ),
      assert({
        check: (screen) => title.test(screen.find(hit)?.textContent ?? ''),
        message: 'the price list as the best hit',
        retries: 3,
      }),
      moveTo(hit),
      say(t('demo.agentSearchHits')),
      ...desktopOnly(say(t('demo.agentSearchShortcut'))),
    ]),
    scene('broad', t('demo.agentSearchSceneBroad'), [
      ...searchSteps(context, customer, {
        type: say(t('demo.agentSearchBroad', { query: customer })),
      }),
      assert({
        check: (screen) =>
          /donautal/i.test(screen.find(customerHit)?.textContent ?? ''),
        message: 'hits for the customer',
        retries: 3,
      }),
      moveTo(customerHit),
      say(t('demo.agentSearchBroadHits')),
      ...desktopOnly(say(t('demo.agentSearchMarked'))),
    ]),
    scene('open', t('demo.agentSearchSceneOpen'), [
      ...searchSteps(context, query),
      say(t('demo.agentSearchOpen')),
      click(hit, {
        label: 'open the best hit',
        callout: t('demo.agentCalloutSearchOpen'),
      }),
      // A phone opens the document alone (`/md/…`), the desktop in Drive.
      waitFor({ route: /(^|\/)md\//, idle: true }),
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
  touch: true,
  names: ['suche', 'search', 'finden', 'find'],
  build,
};

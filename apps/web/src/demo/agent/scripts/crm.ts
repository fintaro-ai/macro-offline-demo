/**
 * Chapter "Kunden und Pipeline": open the sales pipeline, move the deal of
 * Donautal Logistik to the next stage with the table's own stage picker and
 * leave a note at the customer. The deal alternates between two stages, so
 * the chapter changes something visible every time it runs.
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  assert,
  type CallContext,
  call,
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
import {
  byData,
  byRole,
  byText,
  labelled,
  type TargetSpec,
} from '../core/target';
import { addRecap } from '../fx/cues';
import { highlight } from '../fx/steps';
import { openArea } from './areas';
import { replayOf } from './replay';
import { appears } from './soft-wait';

const MAIN = byData('view-shell-main');
const ASIDE = byData('view-shell-aside');
const COMPANY = 'Donautal Logistik AG';

/** The pipeline "Vertrieb DACH" in the sidebar, in either world. */
const PIPELINE_ENTRY = byRole('button', /^(vertrieb dach|sales dach)/i, {
  within: ASIDE,
});

/** What the demo's sales pipeline is made of, in the visitor's language. */
export function pipelineWords(context: ScriptContext) {
  return {
    proposal: context.text({ de: 'Angebot', en: 'Proposal' }),
    negotiation: context.text({ de: 'Verhandlung', en: 'Negotiation' }),
    allDeals: context.text({ de: 'Alle Deals', en: 'All deals' }),
    board: context.text({ de: 'Pipeline', en: 'Pipeline' }),
  };
}

/** Opens the pipeline from the sidebar of the customers area. */
export function openPipelineSteps(context: ScriptContext): AgentStep[] {
  return [
    ...openArea(context, 'companies'),
    click(PIPELINE_ENTRY, { label: 'open the sales pipeline' }),
    waitFor({ route: /^\/companies\/pipeline\//, idle: true }),
  ];
}

/** The row of a company in the pipeline's table. */
export function dealRow(company: string) {
  return byRole('row', company, { contains: true, within: MAIN });
}

/** The list of companies, the customers area's first entry. */
export function companiesEntry(context: ScriptContext): TargetSpec {
  return byRole(
    'button',
    labelled([context.t('crm.companies')], /^(unternehmen|companies)$/i),
    { within: ASIDE }
  );
}

/** How long the table gets to show its rows before the pipeline is reopened. */
const TABLE_ROWS_MS = 3000;

/**
 * Shows the pipeline's table of all deals with the row of `company` in it.
 * The app's table can come back from the board without its rows; leaving
 * the pipeline and opening it again fills it, as it does for a visitor.
 */
export function dealTableSteps(
  context: ScriptContext,
  company: string
): AgentStep[] {
  const table = byRole('button', pipelineWords(context).allDeals, {
    within: MAIN,
  });
  return [
    click(table, { label: 'show the table of all deals' }),
    call(
      async (screen) => {
        const row = () => dealRow(company);
        if (await appears(screen, row, TABLE_ROWS_MS)) return;
        await screen.perform(
          click(companiesEntry(context), { label: 'leave the pipeline' })
        );
        await screen.perform(waitFor({ route: /^\/companies$/, idle: true }));
        await screen.perform(
          click(PIPELINE_ENTRY, { label: 'open the sales pipeline again' })
        );
        await screen.perform(
          waitFor({ route: /^\/companies\/pipeline\//, idle: true })
        );
        await screen.perform(
          click(table, { label: 'show the table of all deals' })
        );
      },
      { label: 'the table shows its deals', timeoutMs: 40_000 }
    ),
    waitFor({ target: dealRow(company) }),
  ];
}

/** The stage cell of a company's deal; the cell's name is "Phase: Angebot". */
export function stageCell(company: string, stage?: string) {
  return byRole('button', new RegExp(`^(phase|stage): ${stage ?? ''}`, 'i'), {
    within: dealRow(company),
  });
}

/**
 * Moves the deal of `company` with the stage picker of its row: to `to`,
 * from wherever it is. Ends with the row showing the new stage.
 */
export function pickStageSteps(company: string, to: () => string): AgentStep[] {
  return [
    click(stageCell(company), { label: `open the stage of ${company}` }),
    click(() => byRole('option', to(), { within: byRole('dialog') }), {
      label: 'pick the stage',
    }),
    waitFor({ gone: byRole('listbox') }),
    assert({
      target: () => stageCell(company, to()),
      message: `the deal of ${company} in the new stage`,
    }),
  ];
}

/** A company's own page, `/companies/company/<id>` or `/company/<id>`. */
const COMPANY_PAGE = /\/company\/[^/]+$/;

export function onCompanyPage(screen: CallContext): boolean {
  return COMPANY_PAGE.test(screen.route());
}

/** Whether the discussion of the page on screen holds a sent note saying `note`. */
export function noteSent(screen: CallContext, note: string): boolean {
  const sent = screen.find(byText(note, { contains: true }));
  return Boolean(sent && !sent.closest('[contenteditable="true"]'));
}

/**
 * Opens the company from the list of companies, the way a visitor does:
 * the list's entry in the sidebar when another page of the area is on
 * screen, then the company's row. Nothing to do on the company's page.
 */
export function openCompanySteps(
  context: ScriptContext,
  company: string
): AgentStep[] {
  const entry = companiesEntry(context);
  const away = (screen: CallContext) => !onCompanyPage(screen);
  return [
    click(entry, {
      label: 'open the companies',
      when: (screen) =>
        away(screen) &&
        screen.route() !== '/companies' &&
        Boolean(screen.find(entry)),
    }),
    call(
      async (screen) => {
        // Without the sidebar (it can be hidden) the address leads there.
        if (away(screen) && screen.route() !== '/companies') {
          await screen.perform(navigate('/companies'));
        }
      },
      { label: 'the list of companies' }
    ),
    click(byText(company, { within: MAIN }), {
      label: `open ${company}`,
      when: away,
    }),
    waitFor({ route: COMPANY_PAGE, idle: true }),
    waitFor({ target: byRole('textbox', context.t('common.addToDiscussion')) }),
  ];
}

/** Writes a note in the company's discussion and sends it. */
export function noteSteps(context: ScriptContext, note: string): AgentStep[] {
  return [
    type(note, {
      target: byRole('textbox', context.t('common.addToDiscussion')),
      label: 'write the note',
    }),
    click(
      byRole('button', /^(send message|nachricht senden)$/i, {
        within: MAIN,
      }),
      {
        label: 'send the note',
      }
    ),
    waitFor({ idle: true }),
    assert({
      check: (screen) => noteSent(screen, note),
      message: 'the note at the customer',
      retries: 3,
    }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const words = pipelineWords(context);
  // Under 90 characters: the app's composer logs an editor error (update
  // listeners enqueueing updates) around the hundredth typed character.
  const note = context.text({
    de: 'Einkauf hat die Rückfragen zum Vertrag geklärt. Unterschrift bis Monatsende anpeilen.',
    en: 'Procurement has settled the open contract questions. Signature planned by month end.',
  });

  // A replay points at the note of the earlier run instead of a second one.
  const noted = replayOf((screen) => noteSent(screen, note));

  // The deal goes forward from the proposal and back from the negotiation.
  let target = words.negotiation;
  const toStage = () => target;

  return [
    scene('open', t('demo.agentCrmSceneOpen'), [
      say(t('demo.agentCrmIntro')),
      ...openPipelineSteps(context),
      say(t('demo.agentCrmOpened')),
      click(byRole('button', words.board, { within: MAIN }), {
        label: 'show the pipeline as a board',
      }),
      moveTo(byText(COMPANY, { within: MAIN, contains: true })),
      say(t('demo.agentCrmBoard')),
    ]),
    scene('move', t('demo.agentCrmSceneMove'), [
      ...openPipelineSteps(context),
      ...dealTableSteps(context, COMPANY),
      call(
        (screen) => {
          target = screen.find(stageCell(COMPANY, words.proposal))
            ? words.negotiation
            : words.proposal;
        },
        { label: 'read the stage of the deal' }
      ),
      moveTo(dealRow(COMPANY)),
      call(
        async (screen) => {
          const forward = target === words.negotiation;
          await screen.perform(
            say(
              t(
                forward ? 'demo.agentCrmMoveForward' : 'demo.agentCrmMoveBack',
                { company: COMPANY, stage: target }
              )
            )
          );
        },
        { label: 'say where the deal goes', timeoutMs: 20_000 }
      ),
      ...explainSteps(pickStageSteps(COMPANY, toStage), {
        [`open the stage of ${COMPANY}`]: t('demo.agentCalloutCrmStage'),
      }),
      highlight(dealRow(COMPANY)),
      call(
        () =>
          addRecap(
            t('demo.agentCrmRecapStage', { company: COMPANY, stage: target })
          ),
        { label: 'recap' }
      ),
      say(t('demo.agentCrmMoved')),
    ]),
    scene('customer', t('demo.agentCrmSceneCustomer'), [
      // From the pipeline the sidebar's list of companies leads there.
      click(companiesEntry(context), {
        label: 'open the companies',
        when: (screen) =>
          screen.route() !== '/companies' &&
          Boolean(screen.find(companiesEntry(context))),
      }),
      // Only when the click did not land there (no sidebar entry).
      navigate('/companies', {
        label: 'the list of companies',
        when: (screen) => screen.route() !== '/companies',
      }),
      say(t('demo.agentCrmCustomer')),
      ...openCompanySteps(context, COMPANY),
      say(t('demo.agentCrmRecord')),
    ]),
    scene('note', t('demo.agentCrmSceneNote'), [
      // The previous scene ends on the company's page: stay there.
      ...openCompanySteps(context, COMPANY),
      noted.look,
      ...noted.first([
        say(t('demo.agentCrmNote')),
        ...explainSteps(noteSteps(context, note), {
          'write the note': t('demo.agentCalloutCrmNote'),
        }),
        highlight(byText(note, { contains: true })),
        call(
          () => addRecap(t('demo.agentCrmRecapNote', { company: COMPANY })),
          { label: 'recap' }
        ),
      ]),
      ...noted.again([
        moveTo(byText(note, { contains: true }), {
          label: 'point at the earlier note',
          onFail: 'skip',
        }),
        say(t('demo.agentCrmNoteAgain')),
        call(() => addRecap(t('demo.agentReplayRecap', { item: COMPANY })), {
          label: 'recap',
        }),
      ]),
      say(t('demo.agentCrmNoted')),
    ]),
  ];
}

export const CRM_CHAPTER: AgentChapter = {
  id: 'crm',
  titleKey: 'demo.agentChapterCrmTitle',
  summaryKey: 'demo.agentChapterCrmSummary',
  touch: false,
  names: ['crm', 'kunden*', 'customers', 'pipeline', 'vertrieb*', 'sales'],
  build,
};

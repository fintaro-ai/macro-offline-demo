/**
 * Forms and polls: a form is a layout over one database table (questions
 * are columns, responses rows). Creation, the builder's layout, settings,
 * responding (and editing one's own response), summaries and tallies.
 * A submission writes a row and pushes `database_table_changed` and
 * `form_changed`.
 */
import type { FormTally } from '@service-storage/generated/schemas/formTally';
import type { QuestionTally } from '@service-storage/generated/schemas/questionTally';
import { json, status } from '../../runtime/reply';
import { defineRoutes } from '../../runtime/router';
import { emitGateway } from '../../runtime/ws/gateway';
import { DEMO_TEAM } from '../../seed/world';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { registerSurfaceSeeder } from '../documents-editors/content/registry';
import { recordActivity } from './activity';
import { applyOps, cellToValue, createDatabase } from './databases';
import { DB, type DbColumnRow, tableColumns, tableRows } from './databases-model';
import { asArray, isRecord, OWNER, TPD, viewerId } from './model';
import { definitions, optionsOf, valueOf } from './properties';

export type FormQuestionRow = {
  id: string;
  column: string;
  helpText: string;
  required: boolean;
  widget: string | null;
};

export type FormSectionRow = {
  id: string;
  kind: 'questions';
  title: string;
  description: string;
  questions: FormQuestionRow[];
};

export type FormResponseRow = {
  id: string;
  userId: string | null;
  row: string | null;
  submittedAt: string;
  updatedAt: string;
};

export type FormRow = {
  id: string;
  databaseId: string;
  tableId: string;
  name: string;
  description: string;
  ownerId: string;
  anonymous: boolean;
  audience: 'members' | 'public';
  closesAt: string | null;
  confirmationMessage: string;
  status: 'open' | 'closed';
  responsesVisible: boolean;
  tallyVisible: boolean;
  accentColor: string | null;
  isHiddenInDrive: boolean;
  respondentColumnId: string | null;
  submittedColumnId: string | null;
  sections: FormSectionRow[];
  responses: FormResponseRow[];
  createdAt: string;
  updatedAt: string;
  trashedAt: string | null;
  appearance?: unknown;
  /** A channel poll (shown as a poll card). */
  poll?: boolean;
};

export function formsTable(store: DemoStore) {
  return store.table<FormRow>(TPD.forms);
}

// The form builder edits the layout as a shared document on the surface
// under the form's own id; its room starts from the form's sections.
registerSurfaceSeeder(async (store, id) => {
  const form = formsTable(store).get(id);
  if (!form) return undefined;
  const { seedLayout } = await import('@macro-inc/collaboration/forms/layout');
  return {
    kind: 'binary',
    snapshot: seedLayout({
      sections: form.sections.map((section) => ({
        id: section.id,
        kind: section.kind,
        title: section.title,
        description: section.description,
        questions: section.questions.map((question) => ({ ...question })),
      })),
    }),
  };
});

function restForm(form: FormRow) {
  return {
    id: form.id,
    name: form.name,
    description: form.description,
    ownerId: form.ownerId,
    databaseId: form.databaseId,
    tableId: form.tableId,
    anonymous: form.anonymous,
    audience: form.audience,
    closesAt: form.closesAt,
    confirmationMessage: form.confirmationMessage,
    status: form.closesAt && Date.parse(form.closesAt) < Date.now() ? 'closed' : form.status,
    responsesVisible: form.responsesVisible,
    tallyVisible: form.tallyVisible,
    branding: { accentColor: form.accentColor, coverFileId: null, logoFileId: null },
    isHiddenInDrive: form.isHiddenInDrive,
    projectId: null,
    respondentColumnId: form.respondentColumnId,
    submittedColumnId: form.submittedColumnId,
    createdAt: form.createdAt,
    updatedAt: form.updatedAt,
    appearance: form.appearance ?? null,
  };
}

function columnKind(store: DemoStore, column: DbColumnRow) {
  const definition = definitions(store).get(column.definitionId);
  const dataType = definition?.dataType ?? 'STRING';
  const multi = definition?.isMultiSelect ?? false;
  switch (dataType) {
    case 'NUMBER':
      return column.config?.kind === 'percentage' ? { type: 'percentage' } : { type: 'number' };
    case 'BOOLEAN':
      return { type: 'boolean' };
    case 'DATE':
      return { type: 'date' };
    case 'DATE_RANGE':
      return { type: 'date_range' };
    case 'LINK':
      return { type: 'link' };
    case 'SELECT_STRING':
      return { type: 'select', multi };
    case 'SELECT_NUMBER':
      return { type: 'select_number', multi };
    case 'TAG':
      return { type: 'tag' };
    case 'ENTITY':
      return { type: 'entity', multi, target: definition?.specificEntityType ?? 'USER' };
    default:
      return { type: 'text' };
  }
}

function questionDetail(store: DemoStore, question: FormQuestionRow) {
  const column = DB.columns(store).get(question.column);
  if (!column) return undefined;
  const definition = definitions(store).get(column.definitionId);
  return {
    id: question.id,
    column: question.column,
    helpText: question.helpText,
    required: question.required,
    widget: question.widget,
    title: column.displayName ?? definition?.displayName ?? '',
    kind: columnKind(store, column),
    options: optionsOf(store, column.definitionId).map((option) => ({
      id: option.id,
      label: option.value.string ?? String(option.value.number ?? ''),
      color: option.color,
    })),
  };
}

function access(form: FormRow, viewer: string) {
  return form.ownerId === viewer ? 'owner' : 'edit';
}

export function formDetail(store: DemoStore, form: FormRow, viewer: string) {
  const db = DB.databases(store).get(form.databaseId);
  const tableGone = !db || Boolean(db.trashedAt) || !DB.tables(store).get(form.tableId);
  return {
    access: access(form, viewer),
    form: restForm(form),
    tableGone,
    sections: form.sections.map((section) => ({
      id: section.id,
      kind: 'questions',
      title: section.title,
      description: section.description,
      questions: tableGone
        ? []
        : section.questions.flatMap((question) => {
            const detail = questionDetail(store, question);
            return detail ? [detail] : [];
          }),
    })),
  };
}

/** Pushes what the forms service pings after a write to `form`. */
export function changed(store: DemoStore, form: FormRow) {
  emitGateway({ type: 'form_changed', data: { formId: form.id } });
  const table = DB.tables(store).get(form.tableId);
  if (table) {
    emitGateway({
      type: 'database_table_changed',
      data: { databaseId: form.databaseId, tableId: form.tableId, version: table.version },
    });
  }
}

function questionColumns(store: DemoStore, form: FormRow) {
  return form.sections.flatMap((section) =>
    section.questions.flatMap((question) => {
      const column = DB.columns(store).get(question.column);
      return column ? [{ question, column }] : [];
    })
  );
}

function tally(store: DemoStore, form: FormRow): FormTally {
  const rows = tableRows(store, form.tableId);
  const respondentOf = new Map(
    form.responses.filter((response) => response.row).map((response) => [response.row!, response.userId])
  );
  return {
    questions: questionColumns(store, form).flatMap(({ question, column }): QuestionTally[] => {
      const kind = columnKind(store, column);
      if (kind.type === 'boolean') {
        const values = rows.map((row) => valueOf(store, row.id, column.definitionId));
        const checked = values.filter((value) => value?.value === true).length;
        const answered = values.filter((value) => value !== null).length;
        return [
          {
            question: question.id,
            responses: answered,
            buckets: [
              { value: { kind: 'checkbox', checked: true }, count: checked },
              { value: { kind: 'checkbox', checked: false }, count: answered - checked },
            ],
          },
        ];
      }
      if (!['select', 'select_number', 'tag'].includes(kind.type)) return [];
      const counts = new Map<string, { count: number; voters: string[] }>();
      let responses = 0;
      for (const row of rows) {
        const value = valueOf(store, row.id, column.definitionId);
        const optionIds = value?.__typename === 'GraphqlSelectOptionPropertyValue' ? asArray(value.optionIds as string[]) : [];
        if (optionIds.length) responses += 1;
        for (const optionId of optionIds) {
          const entry = counts.get(optionId) ?? { count: 0, voters: [] };
          entry.count += 1;
          const voter = respondentOf.get(row.id);
          if (voter && !form.anonymous) entry.voters.push(voter);
          counts.set(optionId, entry);
        }
      }
      return [
        {
          question: question.id,
          responses,
          buckets: optionsOf(store, column.definitionId).map((option) => ({
            value: { kind: 'option', option: option.id },
            count: counts.get(option.id)?.count ?? 0,
            ...(form.anonymous ? {} : { voters: counts.get(option.id)?.voters ?? [] }),
          })),
        },
      ];
    }),
  };
}

function answersOf(store: DemoStore, form: FormRow, rowId: string) {
  return questionColumns(store, form).flatMap(({ question, column }) => {
    const value = valueOf(store, rowId, column.definitionId);
    if (!value) return [];
    let cell: unknown;
    switch (value.__typename) {
      case 'GraphqlStringPropertyValue':
        cell = { type: 'text', value: value.value };
        break;
      case 'GraphqlNumberPropertyValue':
        cell = { type: 'number', value: value.value };
        break;
      case 'GraphqlBooleanPropertyValue':
        cell = { type: 'boolean', value: value.value };
        break;
      case 'GraphqlDatePropertyValue':
        cell = { type: 'date', value: value.value };
        break;
      case 'GraphqlDateRangePropertyValue':
        cell = { type: 'date_range', value: { start: value.start, end: value.end } };
        break;
      case 'GraphqlLinkPropertyValue':
        cell = { type: 'link', value: value.urls };
        break;
      case 'GraphqlSelectOptionPropertyValue':
        cell = { type: 'options', value: asArray(value.optionIds as string[]).map((id) => ({ id })) };
        break;
      case 'GraphqlEntityReferencePropertyValue':
        cell = { type: 'entities', value: asArray(value.references as Record<string, unknown>[]).map((ref) => ({ entityId: ref.entityId, entityType: ref.entityType })) };
        break;
      default:
        return [];
    }
    return [{ question: question.id, value: cell }];
  });
}

/** Writes a submission as cells of the form's table. */
function writeSubmission(store: DemoStore, form: FormRow, viewer: string, answers: Record<string, unknown>[], rowId?: string) {
  const db = DB.databases(store).get(form.databaseId);
  if (!db) throw new Error('form database missing');
  const byQuestion = new Map(questionColumns(store, form).map((entry) => [entry.question.id, entry]));
  const cells: Record<string, unknown>[] = [];
  for (const answer of answers) {
    const entry = byQuestion.get(String(answer.question));
    if (!entry) continue;
    cells.push({ column: entry.column.id, value: answer.value ?? { type: 'clear' } });
  }
  if (form.submittedColumnId) {
    cells.push({ column: form.submittedColumnId, value: { type: 'date', value: new Date().toISOString() } });
  }
  if (form.respondentColumnId && !form.anonymous) {
    cells.push({ column: form.respondentColumnId, value: { type: 'entities', value: [{ entityType: 'USER', entityId: viewer }] } });
  }
  if (rowId && DB.rows(store).get(rowId)) {
    applyOps(store, db, viewer, [{ kind: 'rows', table: form.tableId, change: { kind: 'update', changes: { kind: 'per_row', rows: [{ row: rowId, cells }] } } }]);
    return rowId;
  }
  const id = ids.fresh();
  applyOps(store, db, viewer, [{ kind: 'rows', table: form.tableId, change: { kind: 'insert', rows: [cells], ids: [id] } }]);
  return id;
}

function missingRequired(store: DemoStore, form: FormRow, answers: Record<string, unknown>[]) {
  const answered = new Set(
    answers
      .filter((answer) => isRecord(answer.value) && answer.value.type !== 'clear')
      .map((answer) => String(answer.question))
  );
  return form.sections
    .flatMap((section) => section.questions)
    .find((question) => question.required && !answered.has(question.id) && DB.columns(store).get(question.column));
}

/** Creates a form with its database and Responses table. */
export function createForm(store: DemoStore, viewer: string, name: string, options: { anonymous?: boolean; hidden?: boolean; databaseId?: string; tableId?: string } = {}) {
  const now = new Date().toISOString();
  let databaseId = options.databaseId;
  let tableId = options.tableId;
  let respondentColumnId: string | null = null;
  let submittedColumnId: string | null = null;
  const sections: FormSectionRow[] = [{ id: ids.fresh(), kind: 'questions', title: '', description: '', questions: [] }];
  if (!databaseId || !tableId) {
    const db = createDatabase(store, viewer, name, store.locale === 'de' ? 'Antworten' : 'Responses');
    databaseId = db.id;
    tableId = db.tableIds[0]!;
    // The default Name column becomes the first question.
    const first = tableColumns(store, tableId)[0];
    if (first) sections[0]!.questions.push({ id: ids.fresh(), column: first.id, helpText: '', required: false, widget: 'short' });
    submittedColumnId = ids.fresh();
    const ops: Record<string, unknown>[] = [
      { kind: 'column', table: tableId, column: submittedColumnId, change: { kind: 'create', definition: { source: 'new', name: store.locale === 'de' ? 'Eingereicht' : 'Submitted', type: { type: 'date' } } } },
    ];
    if (!options.anonymous) {
      respondentColumnId = ids.fresh();
      ops.push({ kind: 'column', table: tableId, column: respondentColumnId, change: { kind: 'create', definition: { source: 'new', name: store.locale === 'de' ? 'Antwort von' : 'Respondent', type: { type: 'entity', target: 'USER', multi: false } } } });
    }
    applyOps(store, DB.databases(store).get(databaseId)!, viewer, ops);
  } else {
    for (const column of tableColumns(store, tableId)) {
      sections[0]!.questions.push({ id: ids.fresh(), column: column.id, helpText: '', required: false, widget: null });
    }
  }
  const form: FormRow = {
    id: ids.fresh(),
    databaseId,
    tableId,
    name,
    description: '',
    ownerId: viewer,
    anonymous: Boolean(options.anonymous),
    audience: 'members',
    closesAt: null,
    confirmationMessage: '',
    status: 'open',
    responsesVisible: true,
    tallyVisible: true,
    accentColor: null,
    isHiddenInDrive: Boolean(options.hidden),
    respondentColumnId,
    submittedColumnId,
    sections,
    responses: [],
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
  };
  formsTable(store).insert(form);
  recordActivity(store, { actorId: viewer, entityType: 'FORM', entityId: form.id, action: { __typename: 'GraphqlActivityCreated', nothing: true } });
  return form;
}

function layoutFrom(store: DemoStore, form: FormRow, body: Record<string, unknown>): FormSectionRow[] {
  return asArray(body.sections as Record<string, unknown>[])
    .filter((section) => (section.kind ?? 'questions') === 'questions')
    .map((section) => ({
      id: String(section.id ?? ids.fresh()),
      kind: 'questions' as const,
      title: String(section.title ?? ''),
      description: String(section.description ?? ''),
      questions: asArray(section.questions as Record<string, unknown>[])
        .filter((question) => DB.columns(store).get(String(question.column))?.tableId === form.tableId)
        .map((question) => ({
          id: String(question.id ?? ids.fresh()),
          column: String(question.column),
          helpText: String(question.helpText ?? ''),
          required: Boolean(question.required),
          widget: (question.widget as string | null) ?? null,
        })),
    }));
}

/**
 * `POST /forms/:id/collaboration`: publishes what the builder's shared
 * layout (the sync room under the form's id) holds into the form, as the
 * forms service does, so the preview and the respond page show the edited
 * questions. Before the first edit there is no room and nothing changes.
 * The world is saved at once: the Preview opens a second tab, which reads
 * it from IndexedDB. Dynamic imports keep `loro-crdt` out of install.
 */
export async function publishLayout(store: DemoStore, form: FormRow, viewer: string) {
  const { roomIfExists } = await import('../documents-editors/sync/rooms');
  const pending = roomIfExists(form.id, store);
  if (!pending) return { detail: formDetail(store, form, viewer) };
  const room = await pending;
  const { readLayout } = await import('@macro-inc/collaboration/forms/layout');
  let layout: Record<string, unknown>;
  try {
    layout = readLayout(room.doc) as unknown as Record<string, unknown>;
  } catch {
    await store.flush();
    return { detail: formDetail(store, form, viewer), publicationError: { kind: 'invalidDraft' } };
  }
  const sections = layoutFrom(store, form, layout);
  let next = form;
  if (JSON.stringify(sections) !== JSON.stringify(form.sections)) {
    next = formsTable(store).update(form.id, { sections, updatedAt: new Date().toISOString() })!;
    changed(store, next);
  }
  await store.flush();
  return { detail: formDetail(store, next, viewer) };
}

function share(form: FormRow) {
  return {
    id: form.id,
    owner: form.ownerId,
    is_public: form.audience === 'public',
    public_access_level: form.audience === 'public' ? 'view' : null,
    team_share_permissions: [
      { team_id: ids.uuid(`team:${DEMO_TEAM.key}`), access_level: 'edit' },
    ],
    channel_share_permissions: [],
  };
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/forms/accessible', (ctx) => {
      const viewer = viewerId(ctx);
      return formsTable(ctx.store)
        .list((form) => !form.trashedAt)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((form) => ({ access: access(form, viewer), form: restForm(form) }));
    });

    r.get('/forms', (ctx) => {
      const databaseId = ctx.query.get('databaseId');
      return formsTable(ctx.store)
        .list((form) => !form.trashedAt && (!databaseId || form.databaseId === databaseId))
        .map(restForm);
    });

    r.post('/forms', async (ctx) => {
      const body = (await ctx.json<{ name?: string; source?: Record<string, unknown> }>()) ?? {};
      const source = body.source ?? { kind: 'new' };
      const form = createForm(ctx.store, viewerId(ctx), String(body.name ?? (ctx.locale === 'de' ? 'Neues Formular' : 'New form')), {
        anonymous: Boolean(source.anonymous),
        hidden: Boolean(source.isHiddenInDrive),
        databaseId: source.kind === 'table' ? String(source.databaseId) : undefined,
        tableId: source.kind === 'table' ? String(source.tableId) : undefined,
      });
      return formDetail(ctx.store, form, viewerId(ctx));
    });

    r.get('/forms/:id', (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      return form ? formDetail(ctx.store, form, viewerId(ctx)) : status(404, { code: 'not_found', message: 'Form not found' });
    });

    r.post('/forms/:id/collaboration', async (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (!form) return status(404, { code: 'not_found', message: 'Form not found' });
      return publishLayout(ctx.store, form, viewerId(ctx));
    });

    r.patch('/forms/:id', async (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (!form) return status(404, { code: 'not_found', message: 'Form not found' });
      const body = (await ctx.json<Record<string, unknown>>()) ?? {};
      if ('anonymous' in body && body.anonymous !== form.anonymous && form.responses.length) {
        return status(409, { code: 'anonymity_fixed', message: ctx.locale === 'de' ? 'Nach der ersten Antwort lässt sich die Anonymität nicht mehr ändern.' : 'Anonymity is fixed once anyone has responded.' });
      }
      const patch: Partial<FormRow> = { updatedAt: new Date().toISOString() };
      for (const key of ['anonymous', 'audience', 'closesAt', 'confirmationMessage', 'description', 'status', 'tallyVisible', 'responsesVisible'] as const) {
        if (key in body) (patch as Record<string, unknown>)[key] = body[key];
      }
      if ('accentColor' in body) patch.accentColor = (body.accentColor as string | null) ?? null;
      const next = formsTable(ctx.store).update(form.id, patch)!;
      changed(ctx.store, next);
      return restForm(next);
    });

    r.put('/forms/:id/layout', async (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (!form) return status(404, { code: 'not_found', message: 'Form not found' });
      const body = (await ctx.json<Record<string, unknown>>()) ?? {};
      const next = formsTable(ctx.store).update(form.id, { sections: layoutFrom(ctx.store, form, body), updatedAt: new Date().toISOString() })!;
      changed(ctx.store, next);
      return { detail: formDetail(ctx.store, next, viewerId(ctx)) };
    });

    r.put('/forms/:id/appearance', async (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (form) formsTable(ctx.store).update(form.id, { appearance: (await ctx.json()) ?? null });
      return {};
    });

    r.post('/forms/:id/responses', async (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (!form) return status(404, { code: 'not_found', message: 'Form not found' });
      if (restForm(form).status === 'closed') {
        return status(409, { code: 'closed', message: ctx.locale === 'de' ? 'Dieses Formular nimmt keine Antworten mehr an.' : 'This form no longer takes responses.' });
      }
      const viewer = viewerId(ctx);
      if (form.responses.some((response) => response.userId === viewer)) {
        return status(409, { code: 'already_responded', message: ctx.locale === 'de' ? 'Sie haben bereits geantwortet.' : 'You have already responded.' });
      }
      const body = (await ctx.json<{ answers?: Record<string, unknown>[] }>()) ?? {};
      const answers = asArray(body.answers);
      const missing = missingRequired(ctx.store, form, answers);
      if (missing) {
        return status(400, { code: 'required', message: ctx.locale === 'de' ? 'Bitte beantworten Sie alle Pflichtfragen.' : 'Please answer every required question.', question: missing.id });
      }
      const row = writeSubmission(ctx.store, form, viewer, answers);
      const now = new Date().toISOString();
      const response: FormResponseRow = { id: ids.fresh(), userId: viewer, row, submittedAt: now, updatedAt: now };
      const next = formsTable(ctx.store).update(form.id, { responses: [...form.responses, response] })!;
      recordActivity(ctx.store, { actorId: viewer, entityType: 'FORM', entityId: form.id, action: { __typename: 'GraphqlActivityResponded', nothing: true } });
      changed(ctx.store, next);
      return { outcome: 'submitted', response: response.id, row };
    });

    r.get('/forms/:id/responses/mine', (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (!form) return status(404, { code: 'not_found', message: 'Form not found' });
      const viewer = viewerId(ctx);
      const response = form.responses.find((entry) => entry.userId === viewer);
      if (!response) return status(404, { code: 'no_response', message: 'No response' });
      if (form.anonymous) return { kind: 'anonymous' };
      return {
        kind: 'saved',
        response: { formId: form.id, id: response.id, row: response.row, status: 'saved', stoppedAtSection: null, submittedAt: response.submittedAt, updatedAt: response.updatedAt },
        answers: response.row ? answersOf(ctx.store, form, response.row) : [],
      };
    });

    r.put('/forms/:id/responses/mine', async (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (!form) return status(404, { code: 'not_found', message: 'Form not found' });
      const viewer = viewerId(ctx);
      const response = form.responses.find((entry) => entry.userId === viewer);
      if (!response) return status(404, { code: 'no_response', message: 'No response' });
      const body = (await ctx.json<{ answers?: Record<string, unknown>[] }>()) ?? {};
      const row = writeSubmission(ctx.store, form, viewer, asArray(body.answers), response.row ?? undefined);
      const now = new Date().toISOString();
      const next = formsTable(ctx.store).update(form.id, {
        responses: form.responses.map((entry) => (entry.id === response.id ? { ...entry, row, updatedAt: now } : entry)),
      })!;
      changed(ctx.store, next);
      return { outcome: 'submitted', response: response.id, row };
    });

    r.get('/forms/:id/responses/summary', (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (!form) return status(404, { code: 'not_found', message: 'Form not found' });
      const rows = tableRows(ctx.store, form.tableId).length;
      return { rows, submitted: Math.max(form.responses.length, rows), stopped: 0, stoppedBySection: [] };
    });

    r.get('/forms/:id/tally', (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      return form ? tally(ctx.store, form) : status(404, { code: 'not_found', message: 'Form not found' });
    });

    r.get('/forms/:id/permissions', (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      return form ? share(form) : status(404, { code: 'not_found', message: 'Form not found' });
    });

    r.patch('/forms/:id/permissions', async (ctx) => {
      const form = formsTable(ctx.store).get(ctx.params.id ?? '');
      if (!form) return status(404, { code: 'not_found', message: 'Form not found' });
      const body = (await ctx.json<Record<string, unknown>>()) ?? {};
      const next = formsTable(ctx.store).update(form.id, {
        audience: body.is_public === true ? 'public' : body.is_public === false ? 'members' : form.audience,
      })!;
      return share(next);
    });
  },
  OWNER
);

export { cellToValue, json };

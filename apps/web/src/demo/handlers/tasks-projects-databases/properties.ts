/**
 * The property system: the catalog (definitions, options, tag sets) and
 * the values assigned to entities, with the GraphQL reads and writes the
 * Tasks, Projects, CRM and database screens use. Values are stored in their
 * GraphQL shape (`GraphqlSelectOptionPropertyValue`, …), one row per entity.
 */
import { PROPERTY_OPTION_IDS } from '@property/constants';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { asArray, isRecord, SYS, snapToMidnight, TPD } from './model';

export type PropertyScope = 'SYSTEM' | 'USER' | 'TEAM' | 'DATABASE';

export type DefinitionRow = {
  id: string;
  scope: PropertyScope;
  principalId: string | null;
  displayName: string;
  dataType: string;
  isMultiSelect: boolean;
  specificEntityType: string | null;
  isSystem: boolean;
  isMetadata: boolean;
  createdAt: string;
  updatedAt: string;
  /** Property entity types a system definition is offered for. */
  appliesTo?: string[];
  /** Set on a tag set's definition. */
  tagScope?: 'USER' | 'TEAM' | null;
};

export type OptionRow = {
  id: string;
  propertyDefinitionId: string;
  displayOrder: number;
  value: { string?: string | null; number?: number | null };
  color: string | null;
  createdAt: string;
  updatedAt: string;
};

/** A stored value in its GraphQL shape (`__typename` and fields), or null. */
export type PropertyValue = Record<string, unknown> & { __typename: string };

export type Assignment = {
  /** The assignment id (`GraphqlProperty.id`). */
  aid: string;
  value: PropertyValue | null;
};

export type PropsRow = {
  /** The entity id. */
  id: string;
  entityType: string;
  values: Record<string, Assignment>;
};

// --- system catalog ----------------------------------------------------------

type SystemDefinition = {
  id: string;
  name: { de: string; en: string };
  dataType: string;
  isMultiSelect: boolean;
  specificEntityType: string | null;
  appliesTo: string[];
  options?: { id: string; de: string; en: string; color?: string }[];
};

const TASKS = ['TASK', 'DOCUMENT'];
const PROJECTS = ['INITIATIVE'];
const CRM = ['COMPANY', 'CONTACT'];

export const SYSTEM_DEFINITIONS: SystemDefinition[] = [
  {
    id: SYS.STATUS,
    name: { de: 'Status', en: 'Status' },
    dataType: 'SELECT_STRING',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: [...TASKS, ...PROJECTS],
    options: [
      { id: PROPERTY_OPTION_IDS.STATUS.NOT_STARTED, de: 'Nicht begonnen', en: 'Not Started' },
      { id: PROPERTY_OPTION_IDS.STATUS.IN_PROGRESS, de: 'In Arbeit', en: 'In Progress' },
      { id: PROPERTY_OPTION_IDS.STATUS.IN_REVIEW, de: 'In Prüfung', en: 'In Review' },
      { id: PROPERTY_OPTION_IDS.STATUS.COMPLETED, de: 'Erledigt', en: 'Completed' },
      { id: PROPERTY_OPTION_IDS.STATUS.CANCELED, de: 'Abgebrochen', en: 'Canceled' },
    ],
  },
  {
    id: SYS.PRIORITY,
    name: { de: 'Priorität', en: 'Priority' },
    dataType: 'SELECT_STRING',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: [...TASKS, ...PROJECTS],
    options: [
      { id: PROPERTY_OPTION_IDS.PRIORITY.LOW, de: 'Niedrig', en: 'Low' },
      { id: PROPERTY_OPTION_IDS.PRIORITY.MEDIUM, de: 'Mittel', en: 'Medium' },
      { id: PROPERTY_OPTION_IDS.PRIORITY.HIGH, de: 'Hoch', en: 'High' },
      { id: PROPERTY_OPTION_IDS.PRIORITY.URGENT, de: 'Dringend', en: 'Urgent' },
    ],
  },
  {
    id: SYS.ASSIGNEES,
    name: { de: 'Zuständig', en: 'Assignees' },
    dataType: 'ENTITY',
    isMultiSelect: true,
    specificEntityType: 'USER',
    appliesTo: [...TASKS, ...PROJECTS],
  },
  {
    id: SYS.DUE_DATE,
    name: { de: 'Fällig am', en: 'Due Date' },
    dataType: 'DATE',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: [...TASKS, ...PROJECTS],
  },
  {
    id: SYS.START_DATE,
    name: { de: 'Startdatum', en: 'Start Date' },
    dataType: 'DATE',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: [...TASKS, ...PROJECTS],
  },
  {
    id: SYS.PROJECT,
    name: { de: 'Projekt', en: 'Project' },
    dataType: 'ENTITY',
    isMultiSelect: false,
    specificEntityType: 'INITIATIVE',
    appliesTo: TASKS,
  },
  {
    id: SYS.PARENT_TASK,
    name: { de: 'Übergeordnete Aufgabe', en: 'Parent Task' },
    dataType: 'ENTITY',
    isMultiSelect: false,
    specificEntityType: 'TASK',
    appliesTo: TASKS,
  },
  {
    id: SYS.SUBTASKS,
    name: { de: 'Unteraufgaben', en: 'Subtasks' },
    dataType: 'ENTITY',
    isMultiSelect: true,
    specificEntityType: 'TASK',
    appliesTo: TASKS,
  },
  {
    id: SYS.DEPENDS_ON,
    name: { de: 'Abhängig von', en: 'Depends On' },
    dataType: 'ENTITY',
    isMultiSelect: true,
    specificEntityType: 'TASK',
    appliesTo: TASKS,
  },
  {
    id: SYS.BLOCKING,
    name: { de: 'Blockiert', en: 'Blocking' },
    dataType: 'ENTITY',
    isMultiSelect: true,
    specificEntityType: 'TASK',
    appliesTo: TASKS,
  },
  {
    id: SYS.EFFORT,
    name: { de: 'Aufwand', en: 'Effort' },
    dataType: 'SELECT_STRING',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: TASKS,
    options: [
      { id: '00000001-0000-0000-0008-000000000001', de: 'Klein', en: 'Small' },
      { id: '00000001-0000-0000-0008-000000000002', de: 'Mittel', en: 'Medium' },
      { id: '00000001-0000-0000-0008-000000000003', de: 'Groß', en: 'Large' },
    ],
  },
  {
    id: SYS.STORY_POINTS,
    name: { de: 'Story Points', en: 'Story Points' },
    dataType: 'NUMBER',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: TASKS,
  },
  {
    id: SYS.RELEVANT_DOCUMENTS,
    name: { de: 'Relevante Dokumente', en: 'Relevant Documents' },
    dataType: 'ENTITY',
    isMultiSelect: true,
    specificEntityType: 'DOCUMENT',
    appliesTo: TASKS,
  },
  {
    id: SYS.SOURCE,
    name: { de: 'Quelle', en: 'Source' },
    dataType: 'ENTITY',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: TASKS,
  },
  {
    id: SYS.TIME_LOGGED,
    name: { de: 'Erfasste Zeit', en: 'Time logged' },
    dataType: 'NUMBER',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: TASKS,
  },
  {
    id: SYS.COMPANIES,
    name: { de: 'Firmen', en: 'Companies' },
    dataType: 'ENTITY',
    isMultiSelect: true,
    specificEntityType: 'COMPANY',
    appliesTo: [...TASKS, ...CRM],
  },
  {
    id: SYS.CONTACTS,
    name: { de: 'Kontakte', en: 'Contacts' },
    dataType: 'ENTITY',
    isMultiSelect: true,
    specificEntityType: 'CONTACT',
    appliesTo: [...TASKS, ...CRM],
  },
  {
    id: SYS.STAGE,
    name: { de: 'Phase', en: 'Stage' },
    dataType: 'SELECT_STRING',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: CRM,
    options: [
      { id: PROPERTY_OPTION_IDS.STAGE.LEAD, de: 'Lead', en: 'Lead' },
      { id: PROPERTY_OPTION_IDS.STAGE.QUALIFIED, de: 'Qualifiziert', en: 'Qualified' },
      { id: PROPERTY_OPTION_IDS.STAGE.DEMO, de: 'Demo', en: 'Demo' },
      { id: PROPERTY_OPTION_IDS.STAGE.TRIAL, de: 'Testphase', en: 'Trial' },
      { id: PROPERTY_OPTION_IDS.STAGE.NEGOTIATION, de: 'Verhandlung', en: 'Negotiation' },
      { id: PROPERTY_OPTION_IDS.STAGE.CUSTOMER, de: 'Kunde', en: 'Customer' },
      { id: PROPERTY_OPTION_IDS.STAGE.CHURNED, de: 'Abgewandert', en: 'Churned' },
    ],
  },
  {
    id: SYS.COMPANY_OWNER,
    // The client formats this definition by its English name.
    name: { de: 'Owner', en: 'Owner' },
    dataType: 'ENTITY',
    isMultiSelect: false,
    specificEntityType: 'USER',
    appliesTo: CRM,
  },
  {
    id: SYS.REVENUE,
    name: { de: 'Umsatz', en: 'Revenue' },
    dataType: 'NUMBER',
    isMultiSelect: false,
    specificEntityType: null,
    appliesTo: CRM,
  },
];

// --- tables --------------------------------------------------------------------

export function definitions(store: DemoStore) {
  return store.table<DefinitionRow>(TPD.definitions);
}

export function options(store: DemoStore) {
  return store.table<OptionRow>(TPD.options);
}

export function propsTable(store: DemoStore) {
  return store.table<PropsRow>(TPD.props);
}

export function optionsOf(store: DemoStore, definitionId: string): OptionRow[] {
  return options(store)
    .list((option) => option.propertyDefinitionId === definitionId)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.id.localeCompare(b.id));
}

export function optionLabel(store: DemoStore, optionId: string): string {
  const option = options(store).get(optionId);
  if (!option) return '';
  return option.value.string ?? String(option.value.number ?? '');
}

/** The id of an entity's assignment of one definition (stable). */
export function assignmentId(entityId: string, definitionId: string): string {
  return ids.uuid(`tpd:assignment:${entityId}:${definitionId}`);
}

// --- GraphQL shapes ------------------------------------------------------------

export function graphqlOption(option: OptionRow) {
  return {
    __typename: 'GraphqlPropertyOption',
    id: option.id,
    propertyDefinitionId: option.propertyDefinitionId,
    displayOrder: option.displayOrder,
    value:
      option.value.number !== undefined && option.value.number !== null
        ? { __typename: 'GraphqlNumberPropertyOptionValue', value: option.value.number }
        : { __typename: 'GraphqlStringPropertyOptionValue', value: option.value.string ?? '' },
    color: option.color,
    createdAt: option.createdAt,
    updatedAt: option.updatedAt,
  };
}

export function graphqlDefinition(store: DemoStore, definition: DefinitionRow) {
  return {
    __typename: 'GraphqlPropertyDefinition',
    id: definition.id,
    owner: { scope: definition.scope, principalId: definition.principalId },
    displayName: definition.displayName,
    dataType: definition.dataType,
    isMultiSelect: definition.isMultiSelect,
    specificEntityType: definition.specificEntityType,
    isSystem: definition.isSystem,
    isMetadata: definition.isMetadata,
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
    options: () => optionsOf(store, definition.id).map(graphqlOption),
  };
}

/** One assignment as `GraphqlProperty`. */
export function graphqlProperty(
  store: DemoStore,
  definitionId: string,
  assignment: Assignment
) {
  const definition = definitions(store).get(definitionId);
  return {
    __typename: 'GraphqlProperty',
    id: assignment.aid,
    propertyDefinitionId: definitionId,
    displayName: definition?.displayName ?? '',
    dataType: definition?.dataType ?? 'STRING',
    isMultiSelect: definition?.isMultiSelect ?? false,
    specificEntityType: definition?.specificEntityType ?? null,
    isSystem: definition?.isSystem ?? false,
    isMetadata: definition?.isMetadata ?? false,
    value: assignment.value,
  };
}

const SYSTEM_ORDER = new Map(
  SYSTEM_DEFINITIONS.map((definition, index) => [definition.id, index])
);

/** Every property assigned to an entity, system ones first. */
export function entityProperties(store: DemoStore, entityId: string) {
  const row = propsTable(store).get(entityId);
  if (!row) return [];
  return Object.entries(row.values)
    .filter(([definitionId]) => definitions(store).get(definitionId))
    .sort(
      ([a], [b]) =>
        (SYSTEM_ORDER.get(a) ?? 1000) - (SYSTEM_ORDER.get(b) ?? 1000) ||
        a.localeCompare(b)
    )
    .map(([definitionId, assignment]) =>
      graphqlProperty(store, definitionId, assignment)
    );
}

export function valueOf(
  store: DemoStore,
  entityId: string,
  definitionId: string
): PropertyValue | null {
  return propsTable(store).get(entityId)?.values[definitionId]?.value ?? null;
}

export function selectIds(value: PropertyValue | null | undefined): string[] {
  return value?.__typename === 'GraphqlSelectOptionPropertyValue'
    ? asArray(value.optionIds as string[])
    : [];
}

export function referenceIds(value: PropertyValue | null | undefined): string[] {
  if (value?.__typename !== 'GraphqlEntityReferencePropertyValue') return [];
  return asArray(value.references as { entityId: string }[]).map(
    (reference) => reference.entityId
  );
}

export function dateOf(value: PropertyValue | null | undefined): string | null {
  return value?.__typename === 'GraphqlDatePropertyValue'
    ? String(value.value)
    : null;
}

export function numberOf(value: PropertyValue | null | undefined): number | null {
  return value?.__typename === 'GraphqlNumberPropertyValue'
    ? Number(value.value)
    : null;
}

// --- value builders (seeds and writes) ------------------------------------------

export const V = {
  select: (...optionIds: string[]): PropertyValue => ({
    __typename: 'GraphqlSelectOptionPropertyValue',
    optionIds,
  }),
  refs: (entityType: string, ...entityIds: string[]): PropertyValue => ({
    __typename: 'GraphqlEntityReferencePropertyValue',
    references: entityIds.map((entityId) => ({
      entityId,
      entityType,
      specificMessageId: null,
    })),
  }),
  date: (value: string, hasTime = false): PropertyValue => ({
    __typename: 'GraphqlDatePropertyValue',
    value,
    hasTime,
  }),
  range: (start: string, end: string): PropertyValue => ({
    __typename: 'GraphqlDateRangePropertyValue',
    start,
    end,
  }),
  number: (value: number): PropertyValue => ({
    __typename: 'GraphqlNumberPropertyValue',
    value,
  }),
  string: (value: string): PropertyValue => ({
    __typename: 'GraphqlStringPropertyValue',
    value,
  }),
  boolean: (value: boolean): PropertyValue => ({
    __typename: 'GraphqlBooleanPropertyValue',
    value,
  }),
  links: (...urls: string[]): PropertyValue => ({
    __typename: 'GraphqlLinkPropertyValue',
    urls,
  }),
};

/** `GraphqlSetPropertyValue` (a @oneOf input) → the stored value. */
export function fromGraphqlInput(input: unknown): PropertyValue | null {
  if (!isRecord(input)) return null;
  if (typeof input.boolean === 'boolean') return V.boolean(input.boolean);
  if (typeof input.date === 'string') return V.date(input.date, false);
  if (typeof input.dateWithTime === 'string')
    return V.date(input.dateWithTime, true);
  if (isRecord(input.dateRange))
    return V.range(String(input.dateRange.start), String(input.dateRange.end));
  if (typeof input.number === 'number') return V.number(input.number);
  if (typeof input.string === 'string') return V.string(input.string);
  if (typeof input.selectOption === 'string') return V.select(input.selectOption);
  if (Array.isArray(input.multiSelectOption))
    return V.select(...(input.multiSelectOption as string[]));
  const references = isRecord(input.entityReference)
    ? [input.entityReference]
    : Array.isArray(input.multiEntityReference)
      ? (input.multiEntityReference as Record<string, unknown>[])
      : undefined;
  if (references) {
    return {
      __typename: 'GraphqlEntityReferencePropertyValue',
      references: references.map((reference) => ({
        entityId: String(reference.entityId),
        entityType: String(reference.entityType),
        specificMessageId: reference.specificMessageId ?? null,
      })),
    };
  }
  if (typeof input.link === 'string') return V.links(input.link);
  if (Array.isArray(input.multiLink)) return V.links(...(input.multiLink as string[]));
  return null;
}

/** REST `SetPropertyValue` (`{ type: 'select_option', option_id }`) → stored value. */
export function fromRestValue(input: unknown): PropertyValue | null {
  if (!isRecord(input)) return null;
  const type = String(input.type ?? '');
  const reference = (value: unknown) => {
    const record = isRecord(value) ? value : {};
    return {
      entityId: String(record.entity_id ?? record.entityId ?? ''),
      entityType: String(record.entity_type ?? record.entityType ?? 'USER'),
      specificMessageId: null,
    };
  };
  switch (type) {
    case 'select_option':
      return V.select(String(input.option_id));
    case 'multi_select_option':
      return V.select(...asArray(input.option_ids as string[]));
    case 'entity_reference':
      return {
        __typename: 'GraphqlEntityReferencePropertyValue',
        references: [reference(input.reference ?? input)],
      };
    case 'multi_entity_reference':
      return {
        __typename: 'GraphqlEntityReferencePropertyValue',
        references: asArray(input.references as unknown[]).map(reference),
      };
    case 'date':
      return V.date(String(input.value), Boolean(input.has_time));
    case 'date_range': {
      const range = isRecord(input.value) ? input.value : input;
      return V.range(String(range.start), String(range.end));
    }
    case 'number':
      return V.number(Number(input.value));
    case 'string':
      return V.string(String(input.value));
    case 'boolean':
      return V.boolean(Boolean(input.value));
    case 'link':
      return V.links(String(input.value ?? input.url));
    case 'multi_link':
      return V.links(...asArray((input.value ?? input.urls) as string[]));
    default:
      return null;
  }
}

/** The tagged value activity events carry (`{ type: 'SelectOption', value }`). */
export function taggedValue(value: PropertyValue | null): unknown {
  if (!value) return null;
  switch (value.__typename) {
    case 'GraphqlSelectOptionPropertyValue':
      return { type: 'SelectOption', value: value.optionIds };
    case 'GraphqlEntityReferencePropertyValue':
      return {
        type: 'EntityReference',
        value: asArray(value.references as Record<string, unknown>[]).map(
          (reference) => ({
            entity_id: reference.entityId,
            entity_type: reference.entityType,
          })
        ),
      };
    case 'GraphqlDatePropertyValue':
      return { type: 'Date', value: value.value };
    case 'GraphqlNumberPropertyValue':
      return { type: 'Number', value: value.value };
    case 'GraphqlStringPropertyValue':
      return { type: 'String', value: value.value };
    case 'GraphqlBooleanPropertyValue':
      return { type: 'Boolean', value: value.value };
    default:
      return null;
  }
}

// --- writes ------------------------------------------------------------------------

export type PropertyChange = {
  store: DemoStore;
  entityType: string;
  entityId: string;
  definitionId: string;
  from: PropertyValue | null;
  to: PropertyValue | null;
  actorId: string;
};

const CHANGE_LISTENERS: ((change: PropertyChange) => void)[] = [];

/** Runs after every property write (side effects: completion, parents, counts). */
export function onPropertyChange(listener: (change: PropertyChange) => void) {
  CHANGE_LISTENERS.push(listener);
}

/** Writes one value without side effects (seeds, inverse relations). */
export function putValue(
  store: DemoStore,
  entityType: string,
  entityId: string,
  definitionId: string,
  value: PropertyValue | null
): Assignment {
  const table = propsTable(store);
  const row = table.get(entityId) ?? { id: entityId, entityType, values: {} };
  const assignment: Assignment = {
    aid: row.values[definitionId]?.aid ?? assignmentId(entityId, definitionId),
    value: normalizeValue(store, definitionId, value),
  };
  table.upsert({
    ...row,
    entityType: row.entityType || entityType,
    values: { ...row.values, [definitionId]: assignment },
  });
  return assignment;
}

function normalizeValue(
  store: DemoStore,
  definitionId: string,
  value: PropertyValue | null
): PropertyValue | null {
  if (!value) return null;
  if (value.__typename === 'GraphqlDatePropertyValue' && !value.hasTime) {
    return { ...value, value: snapToMidnight(String(value.value)) };
  }
  if (value.__typename === 'GraphqlSelectOptionPropertyValue') {
    const optionIds = asArray(value.optionIds as string[]);
    if (!optionIds.length) return null;
    const definition = definitions(store).get(definitionId);
    if (definition && !definition.isMultiSelect && optionIds.length > 1) {
      return { ...value, optionIds: optionIds.slice(-1) };
    }
  }
  if (
    value.__typename === 'GraphqlEntityReferencePropertyValue' &&
    !asArray(value.references as unknown[]).length
  ) {
    return null;
  }
  return value;
}

/** A property write with its side effects and activity. */
export function setValue(
  store: DemoStore,
  entityType: string,
  entityId: string,
  definitionId: string,
  value: PropertyValue | null,
  actorId: string
): Assignment {
  const from = valueOf(store, entityId, definitionId);
  const assignment = putValue(store, entityType, entityId, definitionId, value);
  for (const listener of CHANGE_LISTENERS) {
    try {
      listener({
        store,
        entityType,
        entityId,
        definitionId,
        from,
        to: assignment.value,
        actorId,
      });
    } catch (error) {
      console.error('[demo] property side effect failed', error);
    }
  }
  return assignment;
}

export function removeAssignment(
  store: DemoStore,
  entityId: string,
  predicate: (definitionId: string, assignment: Assignment) => boolean
): string[] {
  const row = propsTable(store).get(entityId);
  if (!row) return [];
  const removed = Object.entries(row.values).filter(([definitionId, assignment]) =>
    predicate(definitionId, assignment)
  );
  if (!removed.length) return [];
  const values = { ...row.values };
  for (const [definitionId] of removed) delete values[definitionId];
  propsTable(store).upsert({ ...row, values });
  return removed.map(([definitionId]) => definitionId);
}

/** `{ propertyDefinitionId, entityType?, value: { selectOption | entityRef | dateRange } }` */
export function matchesPropertyLiteral(
  store: DemoStore,
  entityId: string,
  kind: string,
  literal: unknown
): boolean {
  if (!isRecord(literal)) return true;
  if (typeof literal.entityType === 'string' && literal.entityType !== kind) {
    return false;
  }
  const definitionId = String(literal.propertyDefinitionId ?? '');
  const match = isRecord(literal.value) ? literal.value : {};
  const value = valueOf(store, entityId, definitionId);
  if (typeof match.selectOption === 'string') {
    return selectIds(value).includes(match.selectOption);
  }
  if (typeof match.entityRef === 'string') {
    return referenceIds(value).includes(match.entityRef);
  }
  if (isRecord(match.dateRange)) {
    const date =
      dateOf(value) ??
      (value?.__typename === 'GraphqlDateRangePropertyValue'
        ? String(value.start)
        : null);
    if (!date) return false;
    const time = Date.parse(date);
    const start = typeof match.dateRange.start === 'string' ? Date.parse(match.dateRange.start) : undefined;
    const end = typeof match.dateRange.end === 'string' ? Date.parse(match.dateRange.end) : undefined;
    if (start !== undefined && time < start) return false;
    if (end !== undefined && time >= end) return false;
    return true;
  }
  return value !== null;
}

/** Sort value of a property for `sortMethod: PROPERTY`. */
export function propertySortValue(
  store: DemoStore,
  entityId: string,
  definitionId: string | undefined
): string | number | null {
  if (!definitionId) return null;
  const value = valueOf(store, entityId, definitionId);
  if (!value) return null;
  switch (value.__typename) {
    case 'GraphqlSelectOptionPropertyValue': {
      const order = selectIds(value)
        .map((id) => options(store).get(id)?.displayOrder)
        .filter((n): n is number => typeof n === 'number');
      return order.length ? Math.min(...order) : null;
    }
    case 'GraphqlDatePropertyValue':
      return Date.parse(String(value.value));
    case 'GraphqlDateRangePropertyValue':
      return Date.parse(String(value.start));
    case 'GraphqlNumberPropertyValue':
      return Number(value.value);
    case 'GraphqlStringPropertyValue':
      return String(value.value).toLocaleLowerCase();
    case 'GraphqlBooleanPropertyValue':
      return value.value ? 1 : 0;
    case 'GraphqlEntityReferencePropertyValue':
      return referenceIds(value)[0] ?? null;
    default:
      return null;
  }
}

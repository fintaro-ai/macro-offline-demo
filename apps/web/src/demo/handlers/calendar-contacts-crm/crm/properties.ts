/**
 * CRM values in the shared property system (the tasks domain stores every
 * entity's properties): the team's German/English deal stages as the
 * team-scoped `Deal Stage` definition the CRM reads, a contact's Position,
 * and each company's Stage, Owner and Revenue. Written on load when missing,
 * so the visitor's own edits through `SetEntityProperty` stay.
 */
import { SYSTEM_PROPERTY_IDS } from '@property/constants';
import { ids } from '../../../store/ids';
import { registerLoadHook } from '../../../store/hooks';
import type { DemoStore } from '../../../store/store';
import type { DemoLocale } from '../../../store/types';
import {
  type DefinitionRow,
  definitions,
  entityProperties,
  type OptionRow,
  options,
  propsTable,
  putValue,
  selectIds,
  V,
  valueOf,
} from '../../tasks-projects-databases/properties';
import {
  CRM_KV,
  CRM_TEAM_ID,
  type CrmStageKey,
  companiesTable,
  contactsTable,
} from './model';

/** The name the app finds the team's stages by (`CRM_TEAM_STAGE_DEFINITION_NAME`). */
const DEAL_STAGE_NAME = 'Deal Stage';

export const DEAL_STAGE_DEFINITION_ID = ids.uuid('crm:deal-stage-definition');
export const POSITION_DEFINITION_ID = ids.uuid('crm:contact-position-definition');

type StageSeed = { key: CrmStageKey; de: string; en: string; color: string };

export const DEAL_STAGES: readonly StageSeed[] = [
  { key: 'lead', de: 'Lead', en: 'Lead', color: '#8a94a6' },
  { key: 'qualified', de: 'Qualifiziert', en: 'Qualified', color: '#4f6bed' },
  { key: 'proposal', de: 'Angebot', en: 'Proposal', color: '#9b6bd6' },
  { key: 'negotiation', de: 'Verhandlung', en: 'Negotiation', color: '#d9822b' },
  { key: 'won', de: 'Gewonnen', en: 'Won', color: '#2f9e6b' },
  { key: 'customer', de: 'Bestandskunde', en: 'Customer', color: '#1f7a8c' },
  { key: 'lost', de: 'Verloren', en: 'Lost', color: '#c2453d' },
  { key: 'partner', de: 'Partner & Dienstleister', en: 'Partners & suppliers', color: '#7a6a3f' },
];

export function stageOptionId(key: CrmStageKey): string {
  return ids.uuid(`crm:deal-stage:${key}`);
}

export function stageKeyOf(optionId: string): CrmStageKey | undefined {
  return DEAL_STAGES.find((stage) => stageOptionId(stage.key) === optionId)?.key;
}

/** The team's stage options, as the definitions table holds them now. */
export function teamStages(store: DemoStore): { id: string; label: string }[] {
  return options(store)
    .list((option) => option.propertyDefinitionId === DEAL_STAGE_DEFINITION_ID)
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((option) => ({ id: option.id, label: option.value.string ?? '' }));
}

/** The stage definition the CRM writes: the team's, else the system one. */
export function stageDefinitionId(store: DemoStore): string {
  return definitions(store).get(DEAL_STAGE_DEFINITION_ID)
    ? DEAL_STAGE_DEFINITION_ID
    : SYSTEM_PROPERTY_IDS.STAGE;
}

/** A company's current stage option id. */
export function companyStageId(store: DemoStore, companyId: string): string | undefined {
  return selectIds(valueOf(store, companyId, stageDefinitionId(store)))[0];
}

export function crmEntityProperties(store: DemoStore, entityId: string) {
  return entityProperties(store, entityId);
}

function stageLabel(stage: StageSeed, locale: DemoLocale): string {
  return locale === 'de' ? stage.de : stage.en;
}

/** Writes the team's deal-stage definition and options (labels in the world's language). */
export function writeTeamStages(
  store: DemoStore,
  stages: { id: string; label: string; color?: string | null }[]
): void {
  const now = new Date().toISOString();
  const existing = definitions(store).get(DEAL_STAGE_DEFINITION_ID);
  const definition: DefinitionRow = {
    id: DEAL_STAGE_DEFINITION_ID,
    scope: 'TEAM',
    principalId: CRM_TEAM_ID,
    displayName: DEAL_STAGE_NAME,
    dataType: 'SELECT_STRING',
    isMultiSelect: false,
    specificEntityType: null,
    isSystem: false,
    isMetadata: false,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  definitions(store).upsert(definition);
  const keep = new Set(stages.map((stage) => stage.id));
  for (const option of options(store).list(
    (row) => row.propertyDefinitionId === DEAL_STAGE_DEFINITION_ID
  )) {
    if (!keep.has(option.id)) options(store).remove(option.id);
  }
  stages.forEach((stage, index) => {
    const previous = options(store).get(stage.id);
    const row: OptionRow = {
      id: stage.id,
      propertyDefinitionId: DEAL_STAGE_DEFINITION_ID,
      displayOrder: index,
      value: { string: stage.label },
      color:
        stage.color ??
        previous?.color ??
        DEAL_STAGES.find((seed) => stageOptionId(seed.key) === stage.id)?.color ??
        null,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };
    options(store).upsert(row);
  });
}

/** Removes the team's stages; the system stages apply again. */
export function resetTeamStages(store: DemoStore): void {
  for (const option of options(store).list(
    (row) => row.propertyDefinitionId === DEAL_STAGE_DEFINITION_ID
  )) {
    options(store).remove(option.id);
  }
  definitions(store).remove(DEAL_STAGE_DEFINITION_ID);
}

function ensureCatalog(store: DemoStore): void {
  // A reset through `DELETE /crm/stages` is remembered: no re-seeding then.
  if (store.kv.get<boolean>(CRM_KV.stages) === false) return;
  if (!definitions(store).get(DEAL_STAGE_DEFINITION_ID)) {
    writeTeamStages(
      store,
      DEAL_STAGES.map((stage) => ({
        id: stageOptionId(stage.key),
        label: stageLabel(stage, store.locale),
        color: stage.color,
      }))
    );
  }
  if (!definitions(store).get(POSITION_DEFINITION_ID)) {
    const now = store.world.seededAt;
    definitions(store).upsert({
      id: POSITION_DEFINITION_ID,
      scope: 'TEAM',
      principalId: CRM_TEAM_ID,
      displayName: store.locale === 'de' ? 'Position' : 'Job title',
      dataType: 'STRING',
      isMultiSelect: false,
      specificEntityType: null,
      isSystem: false,
      isMetadata: false,
      createdAt: now,
      updatedAt: now,
    });
  }
}

/** Seeded Stage, Owner and Revenue (and contacts' Position) where none is set. */
function ensureValues(store: DemoStore): void {
  const props = propsTable(store);
  const stageDefinition = stageDefinitionId(store);
  for (const company of companiesTable(store).list()) {
    const values = props.get(company.id)?.values ?? {};
    if (company.stage && !(stageDefinition in values)) {
      const optionId =
        stageDefinition === DEAL_STAGE_DEFINITION_ID
          ? stageOptionId(company.stage)
          : undefined;
      if (optionId) putValue(store, 'COMPANY', company.id, stageDefinition, V.select(optionId));
    }
    if (company.ownerId && !(SYSTEM_PROPERTY_IDS.COMPANY_OWNER in values)) {
      putValue(
        store,
        'COMPANY',
        company.id,
        SYSTEM_PROPERTY_IDS.COMPANY_OWNER,
        V.refs('USER', company.ownerId)
      );
    }
    if (company.revenue !== null && !(SYSTEM_PROPERTY_IDS.REVENUE in values)) {
      putValue(store, 'COMPANY', company.id, SYSTEM_PROPERTY_IDS.REVENUE, {
        __typename: 'GraphqlNumberPropertyValue',
        value: company.revenue,
      });
    }
  }
  if (!definitions(store).get(POSITION_DEFINITION_ID)) return;
  for (const contact of contactsTable(store).list()) {
    if (!contact.position) continue;
    const values = props.get(contact.id)?.values ?? {};
    if (POSITION_DEFINITION_ID in values) continue;
    putValue(store, 'CONTACT', contact.id, POSITION_DEFINITION_ID, {
      __typename: 'GraphqlStringPropertyValue',
      value: contact.position,
    });
  }
}

registerLoadHook((store) => {
  try {
    if (!companiesTable(store).count()) return;
    ensureCatalog(store);
    ensureValues(store);
  } catch (error) {
    console.error('[demo] CRM properties could not be prepared', error);
  }
});

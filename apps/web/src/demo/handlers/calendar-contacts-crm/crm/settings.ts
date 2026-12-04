/**
 * CRM team settings and privacy on `/dss/crm/…`: deal stages, permission
 * roles, blocked domains, each member's email contribution (consent,
 * personal and team exclusions, excluded threads) and the selective
 * contribution policy.
 */
import type { CrmTeamSettingsResponse } from '@service-storage/generated/schemas/crmTeamSettingsResponse';
import type { EmailPolicyView } from '@service-storage/generated/schemas/emailPolicyView';
import type { EmailInclusionRule } from '@service-storage/generated/schemas/emailInclusionRule';
import type { EmailPrivacySettings } from '@service-storage/generated/schemas/emailPrivacySettings';
import type { EmailRuleSet } from '@service-storage/generated/schemas/emailRuleSet';
import type { Link } from '@service-email/generated/schemas/link';
import { z } from 'zod';
import { EMAIL_LINKS_TABLE } from '../../../seed/auth';
import { status } from '../../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../../runtime/router';
import { ids } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import { viewerOf } from '../shared/people';
import {
  blockedDomainsTable,
  CRM_KV,
  type CrmPrivacy,
  type CrmSettings,
  type CrmStageKey,
  excludedThreadsTable,
  liveCompanies,
  PERSONAL_PROVIDERS,
} from './model';
import {
  DEAL_STAGE_DEFINITION_ID,
  resetTeamStages,
  stageKeyOf,
  stageOptionId,
  teamStages,
  writeTeamStages,
} from './properties';

const DEFAULT_SETTINGS: CrmSettings = {
  closedStageKeys: ['won', 'lost'],
  deleteRecordsRole: 'admin',
  editStagesRole: 'admin',
  moveClosedDealsRole: 'admin',
  excludePersonalEmails: true,
  teamViews: [],
  defaultTeamViewId: null,
};

function settingsOf(store: DemoStore): CrmSettings & { closedStageIds?: string[] | null } {
  return { ...DEFAULT_SETTINGS, ...store.kv.get<CrmSettings>(CRM_KV.settings) };
}

function settingsResponse(store: DemoStore): CrmTeamSettingsResponse {
  const settings = settingsOf(store);
  const stages = teamStages(store);
  const closed =
    settings.closedStageIds ??
    settings.closedStageKeys
      .map((key) => stageOptionId(key))
      .filter((id) => stages.some((stage) => stage.id === id));
  return {
    closed_stage_ids: stages.length ? closed : null,
    default_team_view_id: settings.defaultTeamViewId,
    delete_records_role: settings.deleteRecordsRole,
    edit_stages_role: settings.editStagesRole,
    move_closed_deals_role: settings.moveClosedDealsRole,
    exclude_personal_emails: settings.excludePersonalEmails,
    legacy_stage_ids: {},
    team_views: settings.teamViews ?? [],
  };
}

function privacyOf(store: DemoStore): CrmPrivacy {
  return (
    store.kv.get<CrmPrivacy>(CRM_KV.privacy) ?? {
      enabled: false,
      personalDomains: [],
      teamDomains: [],
    }
  );
}

function primaryLink(store: DemoStore): (Link & { id: string }) | undefined {
  const viewer = viewerOf(store);
  if (!viewer) return undefined;
  const links = store
    .table<Link & { id: string }>(EMAIL_LINKS_TABLE)
    .list((link) => link.macro_id === viewer.userId);
  return links.find((link) => link.is_primary) ?? links[0];
}

function privacyResponse(store: DemoStore): EmailPrivacySettings {
  const privacy = privacyOf(store);
  const link = primaryLink(store);
  const archived: Record<string, string> = {};
  for (const company of liveCompanies(store)) {
    if (!company.hidden) continue;
    for (const entry of company.domains) archived[entry.domain] = company.name;
  }
  return {
    enabled: privacy.enabled && Boolean(link),
    mailbox_email: link?.email_address ?? null,
    mailbox_link_id: link?.id ?? null,
    personal_domains: privacy.personalDomains,
    team_domains: privacy.teamDomains,
    personal_domain_warnings: {},
    team_domain_warnings: {},
    archived_team_domains: archived,
    can_remove_team_domains: true,
  };
}

function validDomain(raw: string): string | undefined {
  const domain = raw.trim().toLowerCase().replace(/^@/, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) ? domain : undefined;
}

function crmBadRequest(message: string) {
  return status(400, { code: 'BAD_REQUEST', message });
}

// --- selective contribution policy ---------------------------------------------

type StoredPolicy = {
  mode: 'all' | 'selected';
  revision: number;
  rules: EmailRuleSet | null;
  history: { revision: number; rules: EmailRuleSet; createdAt: string }[];
};

function policyOf(store: DemoStore): StoredPolicy {
  return (
    store.kv.get<StoredPolicy>(CRM_KV.policy) ?? {
      mode: 'all',
      revision: 0,
      rules: null,
      history: [],
    }
  );
}

function policyToken(policy: StoredPolicy) {
  return {
    kind: 'policy' as const,
    authority_fingerprint: ids.uuid(`crm-policy-authority:${policy.revision}`),
    consent_incarnation: ids.uuid('crm-policy-consent'),
    policy_version: policy.revision,
  };
}

function policyView(store: DemoStore): EmailPolicyView {
  const policy = policyOf(store);
  const privacy = privacyOf(store);
  const link = primaryLink(store);
  return {
    authoring_available: true,
    effect: policy.mode === 'selected' ? 'selected' : privacy.enabled ? 'all' : 'none',
    enabled: privacy.enabled,
    link_id: link?.id ?? null,
    mailbox_email: link?.email_address ?? null,
    mode: policy.mode,
    revision: policy.revision || null,
    rules: policy.rules,
    token: policyToken(policy),
  };
}

/** One selector as the server accepts it: a known kind with its one text field. */
const inclusionRuleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('thread'), thread_id: z.string() }),
  z.object({ kind: z.literal('address'), address: z.string() }),
  z.object({ kind: z.literal('contact'), contact_id: z.string() }),
  z.object({ kind: z.literal('domain'), domain: z.string() }),
  z.object({ kind: z.literal('company'), company_id: z.string() }),
]);

/** The rules in a request body, or nothing when one of them is not a rule. */
function parseRules(text: string): EmailRuleSet | undefined {
  try {
    const value = JSON.parse(text) as { include?: unknown; schema_version?: unknown; rules?: unknown };
    const source = (value.rules ?? value) as { include?: unknown; schema_version?: unknown };
    if (!Array.isArray(source.include)) return undefined;
    const include: EmailInclusionRule[] = [];
    for (const entry of source.include.slice(0, 200)) {
      const rule = inclusionRuleSchema.safeParse(entry);
      if (!rule.success) return undefined;
      include.push(rule.data);
    }
    return {
      include,
      schema_version: Number(source.schema_version) || 1,
    };
  } catch {
    return undefined;
  }
}

// --- routes ----------------------------------------------------------------------

async function updatePrivacy(ctx: DemoCtx) {
  const body = await ctx.json<{
    action?: string;
    enabled?: boolean;
    domain?: string;
    scope?: 'team' | 'personal';
    thread_id?: string;
    excluded?: boolean;
  }>();
  const privacy = { ...privacyOf(ctx.store) };
  switch (body?.action) {
    case 'set_consent':
      privacy.enabled = Boolean(body.enabled);
      break;
    case 'add_domain':
    case 'remove_domain': {
      const domain = validDomain(body.domain ?? '');
      if (!domain) return crmBadRequest('Enter a domain such as firma.at.');
      const key = body.scope === 'team' ? 'teamDomains' : 'personalDomains';
      const current = privacy[key];
      privacy[key] =
        body.action === 'add_domain'
          ? current.includes(domain)
            ? current
            : [...current, domain].sort()
          : current.filter((entry) => entry !== domain);
      break;
    }
    case 'set_thread_exclusion': {
      const threadId = body.thread_id ?? '';
      if (!threadId) return crmBadRequest('No thread given.');
      if (body.excluded) {
        excludedThreadsTable(ctx.store).upsert({
          id: threadId,
          linkId: primaryLink(ctx.store)?.id ?? '',
          subject: null,
        });
      } else {
        excludedThreadsTable(ctx.store).remove(threadId);
      }
      break;
    }
    default:
      return crmBadRequest('Unknown change.');
  }
  ctx.store.kv.set(CRM_KV.privacy, privacy);
  return privacyResponse(ctx.store);
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/crm/settings', (ctx) => settingsResponse(ctx.store));

    r.put('/crm/settings', async (ctx) => {
      const body = await ctx.json<Partial<{
        closed_stage_ids: string[] | null;
        default_team_view_id: string | null;
        delete_records_role: 'admin' | 'owner';
        edit_stages_role: 'admin' | 'owner';
        move_closed_deals_role: 'admin' | 'owner';
        exclude_personal_emails: boolean;
        team_views: unknown;
      }>>();
      const current = settingsOf(ctx.store);
      const next: CrmSettings & { closedStageIds?: string[] | null } = {
        ...current,
        ...(body?.closed_stage_ids !== undefined
          ? {
              closedStageIds: body.closed_stage_ids,
              closedStageKeys: (body.closed_stage_ids ?? []).flatMap((id) => {
                const key = stageKeyOf(id);
                return key ? [key] : [];
              }) as CrmStageKey[],
            }
          : {}),
        ...(body?.default_team_view_id !== undefined
          ? { defaultTeamViewId: body.default_team_view_id }
          : {}),
        ...(body?.delete_records_role ? { deleteRecordsRole: body.delete_records_role } : {}),
        ...(body?.edit_stages_role ? { editStagesRole: body.edit_stages_role } : {}),
        ...(body?.move_closed_deals_role
          ? { moveClosedDealsRole: body.move_closed_deals_role }
          : {}),
        ...(body?.exclude_personal_emails !== undefined
          ? { excludePersonalEmails: body.exclude_personal_emails }
          : {}),
        ...(body?.team_views !== undefined ? { teamViews: body.team_views } : {}),
      };
      ctx.store.kv.set(CRM_KV.settings, next);
      return settingsResponse(ctx.store);
    });

    r.put('/crm/stages', async (ctx) => {
      const body = await ctx.json<{ stages?: { id?: string | null; label: string }[] }>();
      const stages = (body?.stages ?? [])
        .map((stage) => ({ id: stage.id ?? ids.fresh(), label: stage.label.trim() }))
        .filter((stage) => stage.label);
      if (!stages.length) return crmBadRequest('Add at least one stage.');
      writeTeamStages(ctx.store, stages);
      ctx.store.kv.set(CRM_KV.stages, true);
      return { definition_id: DEAL_STAGE_DEFINITION_ID, stages: teamStages(ctx.store) };
    });

    r.delete('/crm/stages', (ctx) => {
      resetTeamStages(ctx.store);
      ctx.store.kv.set(CRM_KV.stages, false);
      return undefined;
    });

    r.get('/crm/blocked-domains', (ctx) =>
      blockedDomainsTable(ctx.store)
        .list()
        .sort((a, b) => a.domain.localeCompare(b.domain))
        .map((row) => ({ domain: row.domain, created_at: row.createdAt }))
    );

    r.put('/crm/blocked-domains/:domain', (ctx) => {
      const domain = validDomain(ctx.params.domain ?? '');
      if (!domain) return crmBadRequest('Enter a domain such as firma.at.');
      if (PERSONAL_PROVIDERS.has(domain)) {
        return crmBadRequest('Personal email providers are always kept out of the CRM.');
      }
      const id = ids.uuid(`crm-blocked:${domain}`);
      if (!blockedDomainsTable(ctx.store).get(id)) {
        blockedDomainsTable(ctx.store).insert({
          id,
          domain,
          createdAt: ctx.now().toISOString(),
        });
      }
      return undefined;
    });

    r.delete('/crm/blocked-domains/:domain', (ctx) => {
      const domain = (ctx.params.domain ?? '').toLowerCase();
      for (const row of blockedDomainsTable(ctx.store).list((entry) => entry.domain === domain)) {
        blockedDomainsTable(ctx.store).remove(row.id);
      }
      return undefined;
    });

    r.get('/crm/email-privacy', (ctx) => {
      const response = privacyResponse(ctx.store);
      if (ctx.query.get('consent_only') === 'true') {
        return {
          enabled: response.enabled,
          mailbox_email: response.mailbox_email,
          mailbox_link_id: response.mailbox_link_id,
        };
      }
      return response;
    });

    r.put('/crm/email-privacy', updatePrivacy);

    r.get('/crm/email-privacy/threads', (ctx) => {
      const threadId = ctx.query.get('thread_id');
      const threads = excludedThreadsTable(ctx.store)
        .list((row) => !threadId || row.id === threadId)
        .map((row) => ({ thread_id: row.id, link_id: row.linkId, subject: row.subject }));
      return { threads, next_cursor: null };
    });

    r.get('/crm/email-privacy/policy', (ctx) => policyView(ctx.store));

    r.post('/crm/email-privacy/policy/validate', async (ctx) => {
      const rules = parseRules(await ctx.text());
      if (!rules) return status(422, { message: 'The rules are not valid JSON rules.' });
      return {
        broad_rule_indices: [],
        effect: 'selected',
        inactive_rule_indices: [],
        rules,
      };
    });

    r.put('/crm/email-privacy/policy', async (ctx) => {
      const body = await ctx.json<{
        change?: { action?: string; rules?: EmailRuleSet };
        request_id?: string;
      }>();
      const policy = { ...policyOf(ctx.store) };
      const at = ctx.now().toISOString();
      const action = body?.change?.action;
      if (action === 'replace_rules' && body?.change?.rules) {
        policy.mode = 'selected';
        policy.revision += 1;
        policy.rules = body.change.rules;
        policy.history = [
          { revision: policy.revision, rules: body.change.rules, createdAt: at },
          ...policy.history,
        ].slice(0, 20);
      } else if (action === 'enable_all') {
        policy.mode = 'all';
        policy.rules = null;
        ctx.store.kv.set(CRM_KV.privacy, { ...privacyOf(ctx.store), enabled: true });
      } else if (action === 'withdraw') {
        policy.mode = 'all';
        policy.rules = null;
        ctx.store.kv.set(CRM_KV.privacy, { ...privacyOf(ctx.store), enabled: false });
      } else {
        return status(422, { message: 'Unknown policy change.' });
      }
      ctx.store.kv.set(CRM_KV.policy, policy);
      const view = policyView(ctx.store);
      return {
        audit_event_id: ctx.ids.fresh(),
        effect: view.effect,
        enabled: view.enabled,
        mode: view.mode,
        replayed: false,
        revision: view.revision,
        token: view.token,
      };
    });

    r.get('/crm/email-privacy/policy/history', (ctx) => {
      const policy = policyOf(ctx.store);
      const link = primaryLink(ctx.store);
      return {
        events: policy.history.map((entry) => ({
          created_at: entry.createdAt,
          link_id: link?.id ?? '',
          policy_version: entry.revision,
          entry: { kind: 'rules_replaced', revision: entry.revision },
        })),
        next_cursor: null,
      };
    });

    r.get('/crm/email-privacy/policy/revisions/:revision', (ctx) => {
      const revision = Number(ctx.params.revision);
      const entry = policyOf(ctx.store).history.find((item) => item.revision === revision);
      if (!entry) return null;
      return {
        created_at: entry.createdAt,
        link_id: primaryLink(ctx.store)?.id ?? '',
        revision,
        rules: entry.rules,
      };
    });

    r.get('/crm/email-privacy/policy/preview', () => null);

    r.post('/crm/email-privacy/policy/preview', (ctx) => {
      const at = ctx.now();
      return {
        preview_id: ctx.ids.fresh(),
        context_id: ctx.ids.fresh(),
        status: 'complete',
        scanned_threads: 412,
        counts: { current: 386, proposed: 214, added: 3, removed: 175, retained: 211, denied: 0 },
        created_at: at.toISOString(),
        expires_at: new Date(at.getTime() + 15 * 60_000).toISOString(),
        as_of: at.toISOString(),
      };
    });

    r.delete('/crm/email-privacy/policy/preview/:id', () => undefined);
  },
  'calendar-contacts-crm'
);

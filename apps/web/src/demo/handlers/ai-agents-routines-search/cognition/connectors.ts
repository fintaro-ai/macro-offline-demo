/**
 * Connections (`/cognition/connectors*`): the apps and MCP servers agents can
 * use, the catalog to add more, and a connect flow that stays in the page (a
 * demo consent page instead of the vendor's, then the connection exists).
 * Settings → Integrations and onboarding's tools step read the same rows.
 */
import { status, text } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import type { DemoStore } from '../../../store/store';
import { DEMO_ORIGIN } from '../../../mode';
import { sharedRoutes } from '../shared/routes';
import { TABLES } from '../shared/tables';

export type ConnectorRow = {
  id: string;
  key: string;
  name: string;
  target: { type: 'app'; slug: string } | { type: 'server'; url: string };
  status: 'connected' | 'disabled' | 'needsReauth' | 'notConnected';
  connectable: boolean;
  mcp: boolean;
  api: boolean;
  importAvailable: boolean;
  connectedAt?: string | null;
};

type CatalogApp = { slug: string; name: string; categories: string[]; color: string; description: { de: string; en: string }; importable?: boolean };

export const CATALOG: CatalogApp[] = [
  { slug: 'hubspot', name: 'HubSpot', categories: ['CRM'], color: '#ff7a59', description: { de: 'Kontakte, Deals und Aktivitäten', en: 'Contacts, deals and activities' }, importable: true },
  { slug: 'salesforce', name: 'Salesforce', categories: ['CRM'], color: '#00a1e0', description: { de: 'Accounts, Opportunities und Berichte', en: 'Accounts, opportunities and reports' }, importable: true },
  { slug: 'pipedrive', name: 'Pipedrive', categories: ['CRM'], color: '#1a1a1a', description: { de: 'Vertriebspipeline und Deals', en: 'Sales pipeline and deals' } },
  { slug: 'linear', name: 'Linear', categories: ['Projektmanagement'], color: '#5e6ad2', description: { de: 'Issues, Zyklen und Projekte', en: 'Issues, cycles and projects' }, importable: true },
  { slug: 'jira', name: 'Jira', categories: ['Projektmanagement'], color: '#0052cc', description: { de: 'Tickets und Sprints', en: 'Tickets and sprints' }, importable: true },
  { slug: 'notion', name: 'Notion', categories: ['Wissen'], color: '#111111', description: { de: 'Seiten und Datenbanken', en: 'Pages and databases' }, importable: true },
  { slug: 'confluence', name: 'Confluence', categories: ['Wissen'], color: '#1868db', description: { de: 'Wiki-Seiten und Bereiche', en: 'Wiki pages and spaces' } },
  { slug: 'google_drive', name: 'Google Drive', categories: ['Dateien'], color: '#1fa463', description: { de: 'Dateien und Ordner', en: 'Files and folders' } },
  { slug: 'microsoft_onedrive', name: 'OneDrive', categories: ['Dateien'], color: '#0364b8', description: { de: 'Dateien und Freigaben', en: 'Files and shares' } },
  { slug: 'sharepoint', name: 'SharePoint', categories: ['Dateien'], color: '#038387', description: { de: 'Teamseiten und Dokumente', en: 'Team sites and documents' } },
  { slug: 'slack', name: 'Slack', categories: ['Kommunikation'], color: '#4a154b', description: { de: 'Kanäle und Nachrichten', en: 'Channels and messages' }, importable: true },
  { slug: 'microsoft_teams', name: 'Microsoft Teams', categories: ['Kommunikation'], color: '#5059c9', description: { de: 'Teams-Chats und Besprechungen', en: 'Teams chats and meetings' } },
  { slug: 'github', name: 'GitHub', categories: ['Entwicklung'], color: '#24292f', description: { de: 'Repositories, Issues und Pull Requests', en: 'Repositories, issues and pull requests' } },
  { slug: 'gitlab', name: 'GitLab', categories: ['Entwicklung'], color: '#fc6d26', description: { de: 'Projekte und Merge Requests', en: 'Projects and merge requests' } },
  { slug: 'sentry', name: 'Sentry', categories: ['Entwicklung'], color: '#362d59', description: { de: 'Fehler und Releases', en: 'Errors and releases' } },
  { slug: 'zendesk', name: 'Zendesk', categories: ['Support'], color: '#03363d', description: { de: 'Tickets und Kundenanfragen', en: 'Tickets and customer requests' } },
  { slug: 'intercom', name: 'Intercom', categories: ['Support'], color: '#1f8ded', description: { de: 'Konversationen und Hilfeartikel', en: 'Conversations and help articles' } },
  { slug: 'personio', name: 'Personio', categories: ['HR'], color: '#2d2d2d', description: { de: 'Mitarbeitende, Abwesenheiten und Bewerbungen', en: 'Employees, absences and applicants' } },
  { slug: 'datev', name: 'DATEV', categories: ['Finanzen'], color: '#00a85a', description: { de: 'Buchhaltung und Belege', en: 'Accounting and receipts' } },
  { slug: 'lexoffice', name: 'lexoffice', categories: ['Finanzen'], color: '#0068ff', description: { de: 'Rechnungen und Angebote', en: 'Invoices and quotes' } },
  { slug: 'stripe', name: 'Stripe', categories: ['Finanzen'], color: '#635bff', description: { de: 'Zahlungen und Abonnements', en: 'Payments and subscriptions' } },
  { slug: 'asana', name: 'Asana', categories: ['Projektmanagement'], color: '#f06a6a', description: { de: 'Aufgaben und Projekte', en: 'Tasks and projects' } },
  { slug: 'trello', name: 'Trello', categories: ['Projektmanagement'], color: '#0079bf', description: { de: 'Boards und Karten', en: 'Boards and cards' } },
  { slug: 'airtable', name: 'Airtable', categories: ['Daten'], color: '#fcb400', description: { de: 'Basen und Tabellen', en: 'Bases and tables' } },
  { slug: 'calendly', name: 'Calendly', categories: ['Kalender'], color: '#006bff', description: { de: 'Buchungen und Termine', en: 'Bookings and meetings' } },
  { slug: 'zoom', name: 'Zoom', categories: ['Kommunikation'], color: '#0b5cff', description: { de: 'Meetings und Aufzeichnungen', en: 'Meetings and recordings' } },
];

/** A local, offline app icon: initials on the app's colour. */
export function appIcon(app: Pick<CatalogApp, 'name' | 'color'>): string {
  const initials = app.name
    .split(/\s+/)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${app.color}"/><text x="32" y="41" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function connectorsTable(store: DemoStore) {
  return store.table<ConnectorRow>(TABLES.connectors);
}

export function appConnector(app: CatalogApp, statusValue: ConnectorRow['status']): ConnectorRow {
  return {
    id: `app/${app.slug}`,
    key: `app/${app.slug}`,
    name: app.name,
    target: { type: 'app', slug: app.slug },
    status: statusValue,
    connectable: true,
    mcp: true,
    api: true,
    importAvailable: app.importable === true,
    connectedAt: null,
  };
}

function toWire(row: ConnectorRow) {
  const { id: _id, connectedAt: _at, ...connector } = row;
  return connector;
}

function keyOf(ctx: DemoCtx): string {
  return `${ctx.params.kind}/${ctx.params.id}`;
}

function ensureRow(ctx: DemoCtx, key: string): ConnectorRow | undefined {
  const table = connectorsTable(ctx.store);
  const existing = table.get(key);
  if (existing) return existing;
  const slug = key.startsWith('app/') ? key.slice(4) : undefined;
  const app = CATALOG.find((entry) => entry.slug === slug);
  return app ? table.insert(appConnector(app, 'notConnected')) : undefined;
}

sharedRoutes('cognition', (r) => {
  r.get('/connectors', (ctx) =>
    connectorsTable(ctx.store)
      .list((row) => row.status !== 'notConnected' || row.target.type === 'app')
      .sort((a, b) => Number(b.status === 'connected') - Number(a.status === 'connected') || a.name.localeCompare(b.name))
      .map(toWire)
  );

  r.get('/connectors/catalog', (ctx) => {
    const search = (ctx.query.get('search') ?? '').toLowerCase();
    const limit = Number(ctx.query.get('limit') ?? 50) || 50;
    const offset = Number(ctx.query.get('cursor') ?? 0) || 0;
    const matches = CATALOG.filter(
      (app) =>
        !search ||
        app.name.toLowerCase().includes(search) ||
        app.categories.some((category) => category.toLowerCase().includes(search))
    );
    const page = matches.slice(offset, offset + limit);
    return {
      apps: page.map((app) => ({
        key: `app/${app.slug}`,
        slug: app.slug,
        name: app.name,
        categories: app.categories,
        description: app.description[ctx.locale],
        iconUrl: appIcon(app),
      })),
      nextCursor: offset + limit < matches.length ? String(offset + limit) : null,
    };
  });

  r.post('/connectors', async (ctx) => {
    const body = (await ctx.json<{ url?: string; name?: string }>()) ?? {};
    const id = ctx.ids.fresh();
    const row = connectorsTable(ctx.store).insert({
      id: `server/${id}`,
      key: `server/${id}`,
      name: body.name || new URL(body.url ?? 'https://mcp.example').hostname,
      target: { type: 'server', url: body.url ?? '' },
      status: 'connected',
      connectable: true,
      mcp: true,
      api: false,
      importAvailable: false,
      connectedAt: new Date().toISOString(),
    });
    return toWire(row);
  });

  r.post('/connectors/:kind/:id/connect', (ctx) => {
    const row = ensureRow(ctx, keyOf(ctx));
    if (!row) return status(404, { error: 'not found' });
    connectorsTable(ctx.store).update(row.key, { status: 'needsReauth' === row.status ? 'needsReauth' : row.status });
    return {
      type: 'openUrl',
      url: `${DEMO_ORIGIN}/cognition/pipedream/demo-consent?app=${encodeURIComponent(row.name)}&locale=${ctx.locale}`,
    };
  });

  // The consent page the popup shows (a demo stand-in for the vendor's).
  r.get('/pipedream/demo-consent', (ctx) => {
    const app = ctx.query.get('app') ?? 'App';
    const de = ctx.locale === 'de';
    return text(
      `<!doctype html><meta charset="utf-8"><title>${app}</title><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#f6f5f2;color:#222"><div style="text-align:center;max-width:360px"><h2>${de ? `Mit ${app} verbinden` : `Connect ${app}`}</h2><p>${de ? 'Demo: Die Verbindung wird ohne Anmeldung beim Anbieter hergestellt. Dieses Fenster schließt sich gleich.' : 'Demo: the connection is made without signing in to the vendor. This window closes in a moment.'}</p></div></body>`,
      200,
      'text/html; charset=utf-8'
    );
  });

  r.post('/connectors/:kind/:id/complete', (ctx) => {
    const row = ensureRow(ctx, keyOf(ctx));
    if (!row) return status(404, { error: 'not found' });
    const next = connectorsTable(ctx.store).update(row.key, {
      status: 'connected',
      connectedAt: new Date().toISOString(),
    });
    return toWire(next ?? row);
  });

  r.get('/pipedream/mcp/connect/callback', (ctx) =>
    text(
      `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui,sans-serif;padding:2rem">${ctx.locale === 'de' ? 'Verbunden. Sie können dieses Fenster schließen.' : 'Connected. You can close this window.'}<script>setTimeout(()=>window.close(),400)</script></body>`,
      200,
      'text/html; charset=utf-8'
    )
  );

  r.patch('/connectors/:kind/:id', async (ctx) => {
    const row = ensureRow(ctx, keyOf(ctx));
    if (!row) return status(404, { error: 'not found' });
    const body = (await ctx.json<{ enabled?: boolean; name?: string }>()) ?? {};
    connectorsTable(ctx.store).update(row.key, {
      ...(body.name ? { name: body.name } : {}),
      ...(body.enabled === false ? { status: 'disabled' } : {}),
      ...(body.enabled === true ? { status: 'connected' } : {}),
    });
    return undefined;
  });

  r.delete('/connectors/:kind/:id', (ctx) => {
    const key = keyOf(ctx);
    const row = connectorsTable(ctx.store).get(key);
    if (row?.target.type === 'server') connectorsTable(ctx.store).remove(key);
    else if (row) connectorsTable(ctx.store).update(key, { status: 'notConnected', connectedAt: null });
    return undefined;
  });
});

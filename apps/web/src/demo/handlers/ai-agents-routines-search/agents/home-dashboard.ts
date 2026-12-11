/**
 * An agent account's home dashboard on DSS (`GET /dashboards/home/:userId`),
 * the page its profile at `agent-accounts/:userId` shows. Only Nova, the
 * seeded agent teammate, has one; any other account answers 404, as the
 * server does for "none set". The view is a dynamic-UI view whose widgets the
 * app renders as they are, so it holds plain Markdown blocks.
 */
import { status } from '../../../runtime/reply';
import { defineRoutes } from '../../../runtime/router';
import { NOVA_USER_ID } from '../../../seed/agent-teammates';

defineRoutes(
  'dss',
  (r) => {
    r.get('/dashboards/home/:userId', (ctx) => {
      const userId = ctx.params.userId ?? '';
      if (userId !== NOVA_USER_ID) return status(404, { message: 'not found' });

      const de = ctx.locale === 'de';
      const title = de ? 'Einkauf im Blick' : 'Purchasing at a glance';
      const at = ctx.now().toISOString();

      return {
        id: ctx.ids.uuid('agent-dashboard:nova:home'),
        ownerId: NOVA_USER_ID,
        title,
        version: 1,
        accessLevel: 'view',
        createdAt: at,
        updatedAt: at,
        view: {
          title,
          widgets: [
            {
              type: 'md',
              id: 'orders',
              markdown: de
                ? '## Bestellungen diese Woche\n\n- **2 × Monitor 27 Zoll**, Lieferung Donnerstag\n- **2 × Dockingstation**, in Bestellung\n- Lieferant: Lindental Bürobedarf'
                : '## Orders this week\n\n- **2 × 27-inch monitor**, delivery Thursday\n- **2 × docking station**, on order\n- Supplier: Lindental Office Supply',
            },
            {
              type: 'md',
              id: 'next',
              markdown: de
                ? '## Als Nächstes\n\nNova meldet, sobald die Dockingstations bestätigt sind, und legt die Lieferung für Freitag im Team-Kanal ab.'
                : '## Next\n\nNova reports once the docking stations are confirmed and posts the Friday delivery in the team channel.',
            },
          ],
        },
      };
    });
  },
  'agent-home-dashboard'
);

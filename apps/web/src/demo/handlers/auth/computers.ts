/**
 * Macro computers (`/auth/team/computers*`): rolled out in the demo, so
 * Settings → Machines, its Get a computer flow and Billing's computers show
 * as for a team that has them. A purchase succeeds at once (no card, no
 * billing provider) and registers a harness, so the row's View screen opens
 * the computer's desktop (`agents/screen.ts`).
 */
import type {
  ComputerStatus,
  ComputerUsage,
  PurchaseBody,
  UsagePoint,
} from '@service-auth/generated/schemas';
import { json, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import {
  COMPUTER_OFFERS,
  computerHarness,
  harnessesTable,
  offerFor,
  teamComputers,
  teamComputersTable,
  updateComputer,
} from './computers-model';
import { currentUser, memberId, teamMembers, teamOf } from './model';

const MINUTE_MS = 60_000;
/** The usage chart's 24 hours in 15-minute steps. */
const USAGE_POINTS = 96;
const GIB = 1024 ** 3;

function membership(ctx: DemoCtx) {
  const viewer = currentUser(ctx);
  if (!viewer) return;
  const team = teamOf(ctx.store, viewer.id);
  if (!team) return;
  const member = teamMembers(ctx.store).get(memberId(team.id, viewer.id));
  return {
    team,
    viewer,
    canManage: member?.role === 'admin' || team.owner_id === viewer.id,
  };
}

/** A small deterministic wobble, so each computer's chart has its own shape. */
function wave(seed: string, index: number): number {
  let hash = 0;
  for (const character of seed)
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  const phase = (hash % 97) / 97;
  return (Math.sin(index / 5 + phase * 6) + 1) / 2;
}

/** The last day of a computer that ran all along: busy in office hours. */
export function usageOf(computer: ComputerStatus, now: Date): ComputerUsage {
  const points: (UsagePoint | null)[] = [];
  for (let index = 0; index < USAGE_POINTS; index++) {
    const at = new Date(
      now.getTime() - (USAGE_POINTS - 1 - index) * 15 * MINUTE_MS
    );
    const created = new Date(computer.createdAt).getTime();
    if (at.getTime() < created || !computer.poweredOn) {
      points.push(null);
      continue;
    }
    const hour = at.getHours();
    const busy = hour >= 8 && hour < 18 ? 1 : 0.25;
    const level = wave(computer.id, index);
    points.push({
      cpuPercent: Math.round((6 + 38 * busy * level) * 10) / 10,
      memoryBytes: Math.round(
        (1.4 + 2.6 * busy * level) * GIB * (computer.memoryGib / 8)
      ),
    });
  }
  return {
    computerId: computer.id,
    points,
    latest: points.at(-1) ?? null,
  };
}

function computerOfTeam(ctx: DemoCtx): ComputerStatus | undefined {
  const member = membership(ctx);
  if (!member) return undefined;
  return teamComputers(ctx.store, member.team.id).find(
    (computer) => computer.id === ctx.params.id
  );
}

defineRoutes(
  'auth',
  (r) => {
    // The demo team has computers: the original Settings → Machines shows.
    r.get('/team/computers/rollout', () => ({ enabled: true }));
    r.get('/team/computers/offers', (ctx) =>
      membership(ctx)?.canManage ? COMPUTER_OFFERS : status(403)
    );
    r.get('/team/computers', (ctx) => {
      const member = membership(ctx);
      return member ? teamComputers(ctx.store, member.team.id) : [];
    });
    r.get('/team/computers/usage', (ctx) => {
      const member = membership(ctx);
      if (!member) return [];
      return teamComputers(ctx.store, member.team.id).map((computer) =>
        usageOf(computer, ctx.now())
      );
    });

    r.post('/team/computers', async (ctx) => {
      const member = membership(ctx);
      if (!member?.canManage) return status(403);
      const body = await ctx.json<PurchaseBody>();
      const offer = offerFor(body?.size);
      if (
        !offer ||
        typeof body?.purchaseKey !== 'string' ||
        !body.purchaseKey
      ) {
        return status(400, { message: 'Choose a size.' });
      }
      const { team, viewer } = member;
      const id = ctx.ids.uuid(`team-computer:${team.id}:${body.purchaseKey}`);
      const existing = teamComputersTable(ctx.store).get(id);
      if (existing) return json({ computerId: id, state: 'ready' });

      const createdAt = ctx.now().toISOString();
      const harnessId = ctx.ids.uuid(`team-computer-harness:${id}`);
      const name =
        (typeof body.name === 'string' && body.name.trim()) ||
        `Computer ${teamComputersTable(ctx.store).list().length + 1}`;
      teamComputersTable(ctx.store).insert({
        id,
        teamId: team.id,
        computer: {
          id,
          name,
          size: offer.size,
          status: 'ready',
          vcpus: offer.vcpus,
          memoryGib: offer.memoryGb,
          diskGib: offer.diskGb,
          catalogEntry: offer.quote.priceId,
          createdAt,
          purchasedBy: viewer.id,
          poweredOn: true,
          canRestore: false,
          canUndoCancel: false,
          agentCount: 0,
          harnessId,
          setupCompletedAt: createdAt,
        },
      });
      harnessesTable(ctx.store).upsert(
        computerHarness({
          id: harnessId,
          computerId: id,
          name,
          ownerId: viewer.id,
          teamId: team.id,
          createdAt,
        })
      );
      return json({ computerId: id, state: 'ready' });
    });

    r.post('/team/computers/:id/power', async (ctx) => {
      if (!membership(ctx)?.canManage) return status(403);
      const computer = computerOfTeam(ctx);
      if (!computer) return status(404);
      const body = (await ctx.json<{ on?: boolean }>()) ?? {};
      const on = body.on === true;
      const updated = updateComputer(ctx.store, computer.id, {
        poweredOn: on,
        status: on ? 'ready' : 'stopped',
      });
      if (computer.harnessId) {
        harnessesTable(ctx.store).update(computer.harnessId, {
          connected: on,
          last_connected_at: ctx.now().toISOString(),
        });
      }
      return updated ?? status(404);
    });

    r.post('/team/computers/:id/cancel', (ctx) => {
      if (!membership(ctx)?.canManage) return status(403);
      const computer = computerOfTeam(ctx);
      if (!computer) return status(404);
      const end = new Date(ctx.now());
      end.setMonth(end.getMonth() + 1, 1);
      return (
        updateComputer(ctx.store, computer.id, {
          cancelsAt: end.toISOString(),
          canUndoCancel: true,
        }) ?? status(404)
      );
    });
    r.delete('/team/computers/:id/cancel', (ctx) => {
      if (!membership(ctx)?.canManage) return status(403);
      const computer = computerOfTeam(ctx);
      if (!computer) return status(404);
      return (
        updateComputer(ctx.store, computer.id, {
          cancelsAt: null,
          canUndoCancel: false,
        }) ?? status(404)
      );
    });
    r.post('/team/computers/:id/release', (ctx) => {
      if (!membership(ctx)?.canManage) return status(403);
      const computer = computerOfTeam(ctx);
      if (!computer) return status(404);
      if (computer.harnessId)
        harnessesTable(ctx.store).remove(computer.harnessId);
      return (
        updateComputer(ctx.store, computer.id, {
          status: 'released',
          poweredOn: false,
        }) ?? status(404)
      );
    });
    r.post('/team/computers/:id/retry', (ctx) => {
      const computer = computerOfTeam(ctx);
      return computer
        ? (updateComputer(ctx.store, computer.id, { status: 'ready' }) ??
            status(404))
        : status(404);
    });
    r.post('/team/computers/:id/setup-complete', (ctx) => {
      const computer = computerOfTeam(ctx);
      return computer
        ? (updateComputer(ctx.store, computer.id, {
            setupCompletedAt: ctx.now().toISOString(),
          }) ?? status(404))
        : status(404);
    });
  },
  'auth/computers'
);

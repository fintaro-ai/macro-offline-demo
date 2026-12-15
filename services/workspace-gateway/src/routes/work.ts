/**
 * Group A routes on the own store: the assistant conversation (read and
 * clear; asking needs the brain), the workshop's reads and delivery notes.
 * Ported from the demo backend's `chat.ts` and `work.ts`.
 */
import { z } from 'zod';
import type {
  WorkshopList,
  WorkshopPage,
} from '../../../../apps/web/src/features/workspace-shell/components/work/model/workshop';
import type { AssistantMessage } from '../../../../apps/web/src/features/workspace-shell/queries/chat/types';
import type { Deps, GatewayApp } from '../app';
import { jsonObject } from '../body';
import {
  bookNote,
  clean,
  correctNote,
  createNote,
  notesState,
} from '../domain/delivery-notes';
import { AUSLOESER_TEXT, toolChoice, visibleEntries } from '../domain/workshop';
import { badRequest, HttpError, NotConnectedError } from '../errors';
import { requireRight, requireScreens } from '../identity/caller';
import { darf } from '../identity/rights';

export const chatKey = (personId: string) => `chat-${personId}`;

/** Characters of a photo's data URL (the browser shrinks it first). */
const MAX_PICTURE = 3_500_000;

const NOTE_COMMAND = z.discriminatedUnion('tun', [
  z.object({ tun: z.literal('beispiel'), id: z.string() }),
  z.object({ tun: z.literal('foto'), bild: z.string() }),
  z.object({
    tun: z.literal('hand'),
    daten: z.record(z.string(), z.unknown()),
  }),
  z.object({
    tun: z.literal('speichern'),
    id: z.string(),
    daten: z.record(z.string(), z.unknown()),
  }),
  z.object({ tun: z.literal('buchen'), id: z.string() }),
]);

export function registerWorkRoutes(app: GatewayApp, deps: Deps) {
  app.get('/workspace/chat', (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    return c.json(
      caller.store.read<AssistantMessage[]>(chatKey(caller.persona.id), [])
    );
  });

  app.delete('/workspace/chat', (c) => {
    const caller = c.get('caller');
    requireScreens(caller, ['chat']);
    caller.store.write<AssistantMessage[]>(chatKey(caller.persona.id), []);
    return c.json({ ok: true });
  });

  app.get('/workspace/manufaktur', (c) => {
    const caller = c.get('caller');
    requireRight(
      caller,
      'screen:manufaktur',
      'Die Manufaktur ist für Sie nicht freigeschaltet.'
    );
    return c.json({
      eintraege: visibleEntries(caller),
    } satisfies WorkshopList);
  });

  app.get('/workspace/manufaktur/seite', async (c) => {
    const caller = c.get('caller');
    requireRight(
      caller,
      'screen:manufaktur',
      'Die Manufaktur ist für Sie nicht freigeschaltet.'
    );

    // Without Paperclip there is no digital team yet: the page says so.
    const firma = await deps.paperclip.hasCompany(caller).catch((error) => {
      if (error instanceof NotConnectedError) return false;
      throw error;
    });

    return c.json({
      eintraege: visibleEntries(caller),
      werkzeuge: toolChoice(caller),
      bauen: darf(caller.persona, 'manufaktur:bauen'),
      abnehmen: darf(caller.persona, 'agenten:abnehmen'),
      firma,
      ich: caller.persona.id,
      ausloeser: AUSLOESER_TEXT,
    } satisfies WorkshopPage);
  });

  app.get('/workspace/lieferscheine', (c) => {
    const caller = c.get('caller');
    requireRight(
      caller,
      'modul:lieferscheine',
      'Lieferscheine sind für Sie nicht freigeschaltet.'
    );
    return c.json(notesState(caller.store));
  });

  app.post('/workspace/lieferscheine', async (c) => {
    const caller = c.get('caller');
    requireRight(
      caller,
      'modul:lieferscheine',
      'Lieferscheine sind für Sie nicht freigeschaltet.'
    );
    const parsed = NOTE_COMMAND.safeParse(await jsonObject(c));
    if (!parsed.success) throw badRequest('Unbekannte Aktion');

    const command = parsed.data;
    const store = caller.store;
    const wer = caller.persona.name;
    const now = deps.now();

    if (command.tun === 'beispiel') throw badRequest('Unbekanntes Beispiel');

    if (command.tun === 'foto') {
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(command.bild)) {
        throw badRequest('Bitte ein Foto (JPG, PNG oder WebP) wählen.');
      }
      if (command.bild.length > MAX_PICTURE) {
        throw new HttpError(413, { error: 'Das Foto ist zu groß.' });
      }
      // No vision model yet (spec question 13): the page offers entry by hand.
      throw new HttpError(422, {
        error:
          'Der Assistent konnte den Lieferschein nicht lesen. Sie können ihn von Hand erfassen.',
        vonHand: true,
      });
    }

    if (command.tun === 'hand') {
      const head = clean(command.daten, now);
      if (!head.lieferant && !head.nummer) {
        throw badRequest(
          'Bitte mindestens Lieferant oder Lieferschein-Nr. angeben.'
        );
      }
      const note = createNote(store, wer, head, now);
      return c.json(notesState(store, note.id));
    }

    if (command.tun === 'speichern') {
      correctNote(store, command.id, clean(command.daten, now));
      return c.json(notesState(store));
    }

    bookNote(store, command.id, wer, now);
    return c.json(notesState(store));
  });
}

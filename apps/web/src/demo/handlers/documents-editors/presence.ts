/**
 * Who else has a document open. The real gateway answers `track_entity`
 * with `user_tracking_change`; the demo sends it when a document's room gets
 * a connection, with the viewer and one or two colleagues who worked on the
 * document recently, so the header shows live avatars as in a busy team.
 */
import { emitGateway } from '../../runtime/ws/gateway';
import { DEMO_PEOPLE } from '../../seed/world';
import { getDemoStore } from '../../store/current';
import { hashString, scheduleDemoEvent } from '../../runtime/timing';
import type { SyncRoom } from './sync/rooms';

const RECENT_MS = 3 * 24 * 60 * 60 * 1000;

function colleaguesFor(documentId: string, room: SyncRoom): string[] {
  const viewer = getDemoStore().session.userId;
  const authors = Object.values(room.peers).filter(
    (userId) => userId !== viewer && userId.startsWith('macro|')
  );
  const recent = Object.values(room.blame ?? {})
    .filter(({ at }) => Date.now() - Date.parse(at) < RECENT_MS)
    .map(({ userId }) => userId)
    .filter((userId) => userId !== viewer);
  const picked = [...new Set([...recent, ...authors])];
  if (picked.length) return picked.slice(0, 2);
  // Someone from the team, the same one for the same document.
  const others = DEMO_PEOPLE.filter((person) => person.userId !== viewer);
  const person = others[hashString(documentId) % others.length];
  return person ? [person.userId] : [];
}

export function emitPresence(
  documentId: string,
  userIds: readonly string[]
): void {
  emitGateway({
    type: 'user_tracking_change',
    data: JSON.stringify({
      entity_id: documentId,
      entity_type: 'document',
      user_ids: [...new Set(userIds)],
    }),
  });
}

export function onRoomConnected(documentId: string, room: SyncRoom): void {
  const viewer = getDemoStore().session.userId;
  const colleagues = colleaguesFor(documentId, room);
  scheduleDemoEvent(400, () =>
    emitPresence(documentId, [...(viewer ? [viewer] : []), ...colleagues])
  );
}

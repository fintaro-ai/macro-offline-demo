/**
 * The start's checklist as the tutorial's viewer finds it: what was ticked in
 * the scene is, and now it is the tablets that are done.
 */
import {
  isContainer,
  type LoroList,
  type LoroMap,
  type LoroMovableList,
  type LoroText,
} from 'loro-crdt';
import { openRoom } from '../../handlers/documents-editors/sync/rooms';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import type { DemoText } from '../world';

/** The task's list (`DAY_TASKS` in `team.ts`): so many points are done. */
const LIST = ids.uuid('tpd:task:steinbauer-start');
const DONE = 3;

const NEWS_BEFORE: DemoText = {
  de: 'Die Filialliste ist da.',
  en: 'The branch list is here.',
};
const NEWS: DemoText = {
  de: 'Die drei Tablets sind geprüft.',
  en: 'The three tablets are checked.',
};

const isMap = (value: unknown): value is LoroMap =>
  isContainer(value) && value.kind() === 'Map';

const isList = (value: unknown): value is LoroList | LoroMovableList =>
  isContainer(value) && ['List', 'MovableList'].includes(value.kind());

const isText = (value: unknown): value is LoroText =>
  isContainer(value) && value.kind() === 'Text';

/** The document's blocks, their items and words, from top to bottom. */
function nodesOf(node: LoroMap): LoroMap[] {
  const children = node.get('children');
  const nested = isList(children) ? children.toArray().filter(isMap) : [];
  return [node, ...nested.flatMap(nodesOf)];
}

/** Written like a colleague's edit, so an open page shows it, too. */
export async function tabletsAreChecked(store: DemoStore): Promise<void> {
  const room = await openRoom(LIST, store);
  if (!room.initialized) return;
  const { locale } = store;
  const before = room.doc.oplogVersion();
  const nodes = nodesOf(room.doc.getMap('root'));

  nodes
    .filter((node) => typeof node.get('checked') === 'boolean')
    .forEach((item, at) => {
      if (item.get('checked') !== at < DONE) item.set('checked', at < DONE);
    });
  for (const node of nodes) {
    const words = node.get('text');
    if (!isText(words)) continue;
    const text = words.toString();
    if (text.includes(NEWS_BEFORE[locale]))
      words.update(text.replace(NEWS_BEFORE[locale], NEWS[locale]));
  }
  room.doc.commit();

  const update = room.doc.export({ mode: 'update', from: before });
  if (room.applyUpdates([update], undefined)) {
    room.broadcastUpdates(undefined, [update]);
  }
}

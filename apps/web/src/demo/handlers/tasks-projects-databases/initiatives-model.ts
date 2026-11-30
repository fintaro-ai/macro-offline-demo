import type { DemoStore } from '../../store/store';
import { TPD } from './model';

export type InitiativeShare = {
  linkShare: 'PUBLIC' | 'TEAM' | null;
  linkShareAccessLevel: string | null;
  teamShareAccessLevel: string | null;
  channelSharePermissions: { channelId: string; accessLevel: string }[];
};

export type InitiativeRow = {
  id: string;
  name: string;
  ownerId: string;
  memberIds: string[];
  createdAt: string;
  updatedAt: string;
  viewedAt: string | null;
  deletedAt: string | null;
  appearance?: unknown;
  /** The project overview's description (Markdown). */
  description: string;
  share: InitiativeShare;
  favoritedBy?: string[];
};

export function initiativesTable(store: DemoStore) {
  return store.table<InitiativeRow>(TPD.initiatives);
}

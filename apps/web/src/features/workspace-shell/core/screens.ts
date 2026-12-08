/**
 * The screens of the workplace (level 1), each opening an app view. The ids
 * stay stable so
 * rights granted per screen keep working.
 */
export type WorkspaceScreenId = 'dashboard' | 'chat' | 'brain' | 'workshop';

export type WorkspaceScreen = {
  id: WorkspaceScreenId;
  /** The sidebar destination (`SIDEBAR_NEXT_NAV_ITEMS` id) the screen opens. */
  view: 'home' | 'channels' | 'documents' | 'agents';
};

export const WORKSPACE_SCREENS: readonly WorkspaceScreen[] = [
  { id: 'dashboard', view: 'home' },
  { id: 'chat', view: 'channels' },
  { id: 'brain', view: 'documents' },
  { id: 'workshop', view: 'agents' },
];

/** Destinations listed under the screens, in this order, when available. */
export const WORKSPACE_MORE_VIEWS = [
  'notifications',
  'mail',
  'calendar',
  'tasks',
  'companies',
  'calls',
  'contracts',
  'passwords',
] as const;

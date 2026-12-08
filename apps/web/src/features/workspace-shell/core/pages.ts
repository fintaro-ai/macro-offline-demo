/**
 * The workspace shell's pages, by id (the `:page` of `workspace/:page`).
 * Level 1 is the workplace every employee has; its screens are granted per
 * rights group (`screen:<id>` rights). Level 2 is the IT's own area. Each page
 * is a module `views/pages/<id>.tsx` with a default export.
 */
export const LEVEL_1_PAGES = [
  'dashboard',
  'welcome',
  'communication',
  'brain',
  'brain-approvals',
  'sandbox',
  'cockpit',
  'workshop',
  'delivery-notes',
] as const;

export const LEVEL_2_PAGES = [
  'overview',
  'ceo',
  'team',
  'approvals',
  'rights',
  'order',
  'setup',
] as const;

export type WorkspacePageId =
  | (typeof LEVEL_1_PAGES)[number]
  | (typeof LEVEL_2_PAGES)[number];

export function isWorkspacePageId(id: string): id is WorkspacePageId {
  return (
    (LEVEL_1_PAGES as readonly string[]).includes(id) ||
    (LEVEL_2_PAGES as readonly string[]).includes(id)
  );
}

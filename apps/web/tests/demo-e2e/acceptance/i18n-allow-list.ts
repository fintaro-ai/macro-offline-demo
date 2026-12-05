/**
 * English text that may show on German pages, one entry per case with the
 * reason it stays. `match` is the whole text (after whitespace is collapsed)
 * or a pattern for it. Keep it short: a new entry needs a reason that would
 * convince a German-speaking visitor.
 *
 * Text the release writes in English as a whole literal is not listed here
 * but in `production-english.json`, which is generated and checked against
 * the source. The entries below are the cases that list cannot hold: text
 * the release puts together at run time from an English frame and a name,
 * and English words inside German text of the seeded world.
 */
export type AllowListEntry = { match: string | RegExp; reason: string };

export const I18N_ALLOW_LIST: AllowListEntry[] = [
  // --- English frames the release fills in at run time ------------------------
  {
    match:
      /^Agents can use .+ when you ask them to\. Nothing is copied into .+\.$/,
    reason:
      'Settings → Integrations: `features/settings/connections/import-action.tsx` builds the sentence from the integration name; the frame is not in the catalog.',
  },
  {
    match:
      /^Import .+ into .+, or connect so agents can use .+ without copying anything\.$/,
    reason:
      'Settings → Integrations: the same file builds it from what an integration imports and where to.',
  },
  {
    match:
      /^@\S+ · Pull request reviews and status in .+, and repository access for agents\.$/,
    reason:
      'Settings → Integrations: `connections/integration-items.tsx` puts the connected account in front of an English description.',
  },
  {
    match: /^Invite people to .+ and manage their roles\.$/,
    reason:
      'Settings → Members: `features/settings/TeamMembers.tsx` builds the description from the team name.',
  },
  {
    match: /^People with an @\S+ email can join this team without an invite\.$/,
    reason:
      'Settings → Members: `features/settings/TeamMembers.tsx` builds the hint from the team’s mail domain.',
  },
  {
    match: /^Import from .+$/,
    reason:
      'Settings → Integrations and the import dialog: `features/settings/connections/import-action.tsx` and `features/connector-import/components/provider-row.tsx` name the button after the provider.',
  },
  {
    match: /^Reorder .+\. Press the up or down arrow keys to move it\.$/,
    reason:
      'Settings → CRM: `features/crm/views/crm-settings.tsx` builds the drag handle’s accessible name from the stage name.',
  },
  {
    match: /^.+ · All day$/,
    reason:
      'Calendar agenda and call sidebar: `features/calendar/utils/event-schedule.ts` and `features/calendar-view/calendar-call-sidebar.tsx` append the English “All day” to the formatted date.',
  },
  {
    match: /^New sign-ups with an @\S+ email automatically join this team\.$/,
    reason:
      'Settings → Members: the same file builds it from the team’s mail domain.',
  },
  {
    match:
      /^Up to \d+ keys\. Anyone with a key can act as you, so treat them like passwords\.$/,
    reason:
      'Settings → API keys: `features/settings/ApiKeys.tsx` builds it from the key limit.',
  },
  {
    match: /^Type @ to share with .+$/,
    reason:
      'Composer placeholder: `features/channel/Channel/Channel.tsx` and `views/pending-direct-message.tsx` append the channel or person.',
  },
  {
    match: /^(Reply|Forward) — @mention to share or cc people$/,
    reason:
      'Mail reply placeholder: `features/email-compose/views/reply-input.tsx` builds it from the reply type.',
  },
  {
    match: /^(Options|Link actions) for .+$/,
    reason:
      'Scheduling: `features/scheduling/components/event-types-panel.tsx` and `booking-card.tsx` name each row’s menu after the row.',
  },
  {
    match: /^.+: .+\. Click to (edit|open)$/,
    reason:
      'Database cells: `features/database/components/grid-cell.tsx` builds the accessible name from the column and its value.',
  },
  {
    match:
      /^Monthly on the (first|second|third|fourth|fifth|last|\d+(st|nd|rd|th)) .+$/,
    reason:
      'Recurrence in words: `features/calendar/utils/recurrence.ts` and `features/routines/core/routine-triggers.ts` build it from the rule.',
  },
  {
    match: /^Next run: .+$/,
    reason:
      'Routines: `features/routines/components/routine-editor.tsx` puts “Next run:” in front of the time, itself English (`primitives/routine-detail.ts`).',
  },
  {
    match: /^Previous (day|week|month|period|\d+ days)$/,
    reason:
      'Calendar header: `features/calendar-view/components/Header.tsx` builds the label from the period shown.',
  },
  {
    match: /^Search .+…$/,
    reason:
      'Search fields named after their list: `features/crm/components/record-section.tsx`, `features/scheduling/components/scheduling-filter-section.tsx` and `features/database/components/database-relation-cell.tsx` build the placeholder from the list’s title.',
  },
  {
    match: /^Dismiss .+$/,
    reason:
      'Sidebar promotions: `features/reviews-view/components/RepositoriesPromotion.tsx` names the close button after the English headline.',
  },
  {
    match: /^# .+: branding for a self-hosted build of the fork\./,
    reason:
      'Branding Studio export: the content of a generated `.env` file for developers, shown as code (`demo/studio/engine/export.ts`).',
  },

  // --- English words inside German text of the seeded world -------------------
  {
    match: 'Just-in-time-Provisionierung',
    reason:
      'A German compound in a seeded pull request description; “Just-in-time” is the technical term German uses.',
  },
  {
    match: 'Cloud',
    reason:
      'Part of the seeded product name (“Alpenblick Cloud”) inside a German mail; the catalog has the word as an icon name.',
  },
  {
    match: 'Developer',
    reason:
      'A job title inside a seeded German mail; the catalog has the word as a Settings group.',
  },
];

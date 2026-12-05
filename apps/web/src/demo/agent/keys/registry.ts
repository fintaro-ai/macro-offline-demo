/**
 * What the app's hotkey registry holds right now (`@core/hotkey/state`): the
 * lessons are checked against it, so a shortcut the app dropped, moved or
 * does not offer in this view is never shown or asked for.
 */
import { hotkeyTokenMap } from '@core/hotkey/state';
import type { HotkeyToken } from '@core/hotkey/tokens';
import type { RegistryLookup } from './shortcuts';

/** The keys the registry holds for a token, from any scope. */
export const REGISTRY_LOOKUP: RegistryLookup = (token: HotkeyToken) =>
  (hotkeyTokenMap().get(token) ?? []).flatMap(
    (command) => command.hotkeys ?? []
  );

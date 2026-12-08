/**
 * The backend a UI kit's own views use: Macro's API over the app's service
 * hosts (`http-transport.ts`), which the demo network answers offline. A
 * kit calls `createKitBackend()` once per page or window; tests pass a
 * stand-in transport.
 */
import { httpTransport } from './http-transport';
import {
  createMacroBackend,
  type MacroBackend,
  type MacroTransport,
} from './macro-backend';

export function createKitBackend(
  transport: MacroTransport = httpTransport()
): MacroBackend {
  return createMacroBackend(transport);
}

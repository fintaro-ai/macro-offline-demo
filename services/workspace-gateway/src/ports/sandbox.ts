/**
 * Group E: sandbox control (agent screens). Sessions with status, task,
 * live view or screenshot and log; actions pause, resume, take over, hand
 * back, approve, reject (spec section 5).
 */
import type { SandboxState } from '../../../../apps/web/src/features/workspace-shell/components/work/model/sandbox';
import type { SandboxCommand } from '../domain/commands';
import { NotConnectedError } from '../errors';
import type { Caller } from '../identity/caller';
import { HttpAdapter } from './http-adapter';

export interface SandboxPort {
  wall(caller: Caller): Promise<SandboxState>;
  act(caller: Caller, command: SandboxCommand): Promise<SandboxState>;
}

const SYSTEM = 'Sandbox-Steuerung';

export class NotConnectedSandbox implements SandboxPort {
  private fail(): never {
    throw new NotConnectedError(SYSTEM);
  }
  wall = async () => this.fail();
  act = async () => this.fail();
}

/**
 * Skeleton of the sandbox control's HTTP adapter. Open questions (spec):
 * 8 – live stream, screenshots or both; reuse of Macro's agent screen
 *     viewer; session id = agent id or several sessions per agent;
 * 9 – the wall polls every 5 s today; push instead?
 */
export class HttpSandbox extends HttpAdapter implements SandboxPort {
  constructor(baseUrl: string, token: string | undefined) {
    super(SYSTEM, baseUrl, token);
  }
  // TODO(question 8): sessions visible to the person, with `live`/`bild` views.
  wall = async () => this.todo('Sitzungen');
  // TODO(question 8): control actions, approval only with darfSandboxFreigeben.
  act = async () => this.todo('Aktionen');
}

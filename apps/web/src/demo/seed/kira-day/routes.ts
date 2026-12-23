/** Where the example day's screens are, for scripts and links. */
import { ids } from '../../store/ids';
import { ownApprovalId } from './approval';
import { DAY_CALL } from './call';
import { DAY_CHANNEL } from './team';

const at = (path: string, key: string) => `${path}/${ids.uuid(key)}`;

export const KIRA_DAY_ROUTES = {
  mail: at('/mail', 'email-thread:steinbauer-upgrade'),
  ownMail: at('/mail', 'email-thread:nordlicht-demo'),
  channel: at('/channel', `channel:${DAY_CHANNEL.key}`),
  call: at('/calls/call', `dialpad-call:${DAY_CALL.key}`),
  guide: at('/drive/md', 'doc:anleitung-kaffeemuehle'),
  start: at('/task', 'tpd:task:steinbauer-start'),
  ownRequest: `/demo-synclogin/approve/${ownApprovalId(ids)}`,
} as const;

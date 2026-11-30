import { APP_NAME } from '@core/constant/appName';
export default {
  enableTitle: 'Enable calendar',
  enableContent: `${APP_NAME} can now sync your calendar. Grant calendar access for {{email}} to turn it on.`,
  enableAction: 'Grant access',
  // A calendar that used to sync and lost its access.
  stoppedTitle: 'Calendar stopped syncing',
  stoppedContent: `Reconnect {{email}} to show its events in ${APP_NAME} again.`,
  stoppedAction: 'Reconnect',
};

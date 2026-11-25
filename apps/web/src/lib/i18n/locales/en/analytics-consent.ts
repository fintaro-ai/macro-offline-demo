import { APP_NAME } from '@core/constant/appName';

export default {
  dialogTitle: 'Usage statistics',
  dialogTitleHeatmaps: 'Heatmaps',
  dialogIntro: `${APP_NAME} works fully without them. You decide, and you can change it in Settings at any time.`,
  statistikLabel: 'Usage statistics',
  statistikDescription: `Allow ${APP_NAME} to count which features are used, with a pseudonymous ID instead of your name or email.`,
  heatmapsLabel: 'Heatmaps (click and scroll positions)',
  heatmapsDescription:
    'Shows where people click and scroll. Needs usage statistics. Nothing is recorded as a video.',
  serverNotice: `${APP_NAME} also counts usage events on its servers, with the same pseudonymous ID. Declining objects to that as well.`,
  privacyLink: 'Privacy policy',
  decline: 'Decline',
  accept: 'Accept',
  saveFailed: 'Could not save your choice. Try again.',
  settingsTitle: 'Privacy',
  settingsStatistikDescription: `Counts which features are used, with a pseudonymous ID. Turning this off takes effect at once and also objects to the pseudonymous ID on ${APP_NAME}'s server-side usage events.`,
  settingsHeatmapsDescription:
    'Click and scroll positions. Needs usage statistics.',
  signupCheckbox: 'Allow usage statistics',
  signupCheckboxDescription: 'Optional. You can change it in Settings.',
  signupCheckboxLink: 'Details',
};

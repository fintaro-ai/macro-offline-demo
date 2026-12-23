import { t } from '@app/lib/i18n';
import IconGoogleCalendar from '@icon/import/google-calendar.svg';
import IconGoogleDrive from '@icon/import/google-drive.svg';
import IconJira from '@icon/import/jira.svg';
import IconNotion from '@icon/import/notion.svg';
import IconGithub from '@icon/mcp-github.svg';
import IconLinear from '@icon/mcp-linear.svg';
import IconOutlook from '@icon/outlook-color.svg';
import IconSlack from '@icon/slack-color.svg';
import type { PromotionLogo } from '../components/logo-stack';

type PromotionCopy = {
  /** Dismissal key; changing it shows the card again to everyone. */
  id: string;
  logos: readonly PromotionLogo[];
  headline: string;
  /** Fills one line and most of a second at the default sidebar width. */
  pitch: string;
  action: string;
  secondaryAction?: string;
};

const logo = (name: string, icon: unknown): PromotionLogo => ({
  name,
  icon: icon as PromotionLogo['icon'],
});

export const HOME_SETUP_PROMOTION = {
  id: 'home-setup',
  logos: [
    logo('Slack', IconSlack),
    logo('Notion', IconNotion),
    logo('Linear', IconLinear),
    logo('GitHub', IconGithub),
    logo('Google Drive', IconGoogleDrive),
    logo('Jira', IconJira),
  ],
  get headline() {
    return t('home.setupHeadline');
  },
  get pitch() {
    return t('home.setupPitch');
  },
  get action() {
    return t('home.setupAction');
  },
  get secondaryAction() {
    return t('home.setupSecondaryAction');
  },
} satisfies PromotionCopy;

const CALENDAR_ACCOUNTS_ID = 'calendar-accounts';

/** The calendar card while an account it names needs attention. */
type AccountCaseCopy = {
  /** Dismissal key for this case. */
  id: string;
  headline: string;
  pitch: (emailAddress: string) => string;
  action: string;
  /** Accessible name of the case's close button. */
  dismissLabel: string;
};

export const CALENDAR_ACCOUNTS_PROMOTION = {
  id: CALENDAR_ACCOUNTS_ID,
  logos: [logo('Google Calendar', IconGoogleCalendar)],
  /** Joins the logos while the server offers this user Outlook connections. */
  outlookLogo: logo('Outlook', IconOutlook),
  get headline() {
    return t('calendar.connectMore');
  },
  get pitch() {
    return t('calendar.connectMorePitch');
  },
  get action() {
    return t('calendar.connectMoreAction');
  },
  get dismissLabel() {
    return t('calendar.dismissConnectMore');
  },
  /**
   * Shown instead while one of your accounts needs attention, in the words of
   * the calendar view's prompt and the app-wide toast.
   */
  accountCases: {
    /** Calendar access never granted, declined, or turned off. */
    enable: {
      id: CALENDAR_ACCOUNTS_ID,
      get headline() {
        return t('calendarPrompt.enableTitle');
      },
      pitch: (email: string) => t('calendar.enablePitch', { email }),
      get action() {
        return t('calendar.turnOnCalendar');
      },
      get dismissLabel() {
        return t('calendar.dismissEnable');
      },
    },
    /**
     * A calendar that used to sync and lost its access. A new ask, like the
     * toast's: an older dismissal of this card must not hide it.
     */
    stopped: {
      id: `${CALENDAR_ACCOUNTS_ID}:stopped`,
      get headline() {
        return t('calendarPrompt.stoppedTitle');
      },
      pitch: (email: string) => t('calendarPrompt.stoppedContent', { email }),
      get action() {
        return t('calendar.reconnectCalendar');
      },
      get dismissLabel() {
        return t('calendar.dismissStopped');
      },
    },
    /** A calendar grant that has expired. */
    reconnect: {
      id: CALENDAR_ACCOUNTS_ID,
      get headline() {
        return t('calendar.reconnectCalendar');
      },
      pitch: (email: string) => t('calendar.reconnectPitch', { email }),
      get action() {
        return t('calendar.reconnectCalendar');
      },
      get dismissLabel() {
        return t('calendar.dismissReconnect');
      },
    },
  },
} satisfies PromotionCopy & {
  outlookLogo: PromotionLogo;
  dismissLabel: string;
  accountCases: Record<'enable' | 'stopped' | 'reconnect', AccountCaseCopy>;
};

export const PULL_REQUEST_REPOSITORIES_PROMOTION = {
  id: 'pull-request-repositories',
  logos: [logo('GitHub', IconGithub)],
  headline: 'Bring in more repositories',
  pitch:
    'Add more GitHub orgs and repositories to review their pull requests right here.',
  action: 'Add repositories',
  /** Shown instead while no GitHub account is linked. */
  connectAction: 'Connect GitHub',
  /** Shown instead while the GitHub link has expired. */
  reconnectAction: 'Reconnect GitHub',
} satisfies PromotionCopy & { connectAction: string; reconnectAction: string };

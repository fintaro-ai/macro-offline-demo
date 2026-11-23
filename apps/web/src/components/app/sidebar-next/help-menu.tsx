import { createSupportLink } from '@app/features/video-tutorials/primitives/create-support-link';
import {
  UPSTREAM_DEMO_URL,
  UPSTREAM_SUPPORT_EMAIL,
} from '@app/lib/constants/upstream-vendor-links';
import { t } from '@app/lib/i18n';
import { APP_NAME } from '@core/constant/appName';
import { ENABLE_UPSTREAM_VENDOR_LINKS } from '@core/constant/featureFlags';
import { openExternalUrl } from '@core/util/url';
import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import ChatIcon from '@icon/system/regular/chat-circle.svg';
import EmailIcon from '@icon/system/regular/envelope-simple.svg';
import QuestionIcon from '@icon/system/regular/question.svg';
import { Dropdown } from '@ui';
import { Show } from 'solid-js';

/** The rail's question-mark button: ways to reach the Macro team. */
export function HelpMenu(props: { onAbout?: () => void } = {}) {
  const support = createSupportLink();

  // The shell supplies About; other hosts may show only support actions.
  return (
    <Show
      when={
        ENABLE_UPSTREAM_VENDOR_LINKS || support.channelId() || props.onAbout
      }
    >
      <Dropdown placement="right-end" gutter={6}>
        <Dropdown.Trigger
          aria-label={t('nav.help')}
          variant="ghost"
          size="icon-md"
          class="size-10 shrink-0 cursor-default rounded-xl"
          tooltip={{ content: t('nav.help'), placement: 'right' }}
          draggable={false}
          data-sidebar-next-item="help"
        >
          <QuestionIcon class="size-6" />
        </Dropdown.Trigger>
        <Dropdown.Content class="min-w-56">
          <Dropdown.Group>
            <Show when={props.onAbout}>
              <Dropdown.Item class="gap-2" onSelect={props.onAbout}>
                <QuestionIcon class="size-4 shrink-0 text-ink-muted" />
                {t('about.title', { name: APP_NAME })}
              </Dropdown.Item>
            </Show>
            <Show when={support.channelId()}>
              {(channelId) => (
                <Dropdown.Item
                  class="gap-2"
                  onSelect={() => support.open(channelId())}
                >
                  <ChatIcon class="size-4 shrink-0 text-ink-muted" />
                  {t('nav.helpMessage')}
                </Dropdown.Item>
              )}
            </Show>
            <Show when={ENABLE_UPSTREAM_VENDOR_LINKS}>
              <Dropdown.Item
                class="gap-2"
                onSelect={() => openExternalUrl(UPSTREAM_DEMO_URL)}
              >
                <CalendarIcon class="size-4 shrink-0 text-ink-muted" />
                {t('nav.helpCall')}
              </Dropdown.Item>
              <Dropdown.Item
                class="gap-2"
                onSelect={() =>
                  openExternalUrl(`mailto:${UPSTREAM_SUPPORT_EMAIL}`)
                }
              >
                <EmailIcon class="size-4 shrink-0 text-ink-muted" />
                {t('nav.helpEmail', { email: UPSTREAM_SUPPORT_EMAIL })}
              </Dropdown.Item>
            </Show>
          </Dropdown.Group>
        </Dropdown.Content>
      </Dropdown>
    </Show>
  );
}

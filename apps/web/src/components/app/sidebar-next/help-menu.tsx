import { DEMO_MODE } from '@app/demo/mode';
import {
  demoAgentOffered,
  demoLessonOffered,
  demoShows,
} from '@app/demo/settings/access';
import { DEMO_TOOLS } from '@app/demo/tools';
import { requestDemoShell } from '@app/demo/ui/visibility';
import { requestViewTour } from '@app/features/tours/open-tour';
import { createSupportLink } from '@app/features/video-tutorials/primitives/create-support-link';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { openExternalUrl } from '@core/util/url';
import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import ChatIcon from '@icon/system/regular/chat-circle.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import EmailIcon from '@icon/system/regular/envelope-simple.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import TourIcon from '@icon/system/regular/presentation.svg';
import QuestionIcon from '@icon/system/regular/question.svg';
import { Dropdown } from '@ui';
import { Show } from 'solid-js';
import { dockPopoverPlacement } from '../dock-prefs';

const DEMO_URL =
  'https://macro.com/app/book/6de4003c-15e4-549f-b5a9-0e930bbf56e4/macro-demo';
const SUPPORT_EMAIL = 'support@macro.com';

/** The demo's live agent runs with `?demo-tools` unless the demo hides it. */
const demoAgentShown = () => DEMO_TOOLS && demoAgentOffered();

/** The rail's question-mark button: ways to reach the Macro team. */
export function HelpMenu() {
  const support = createSupportLink();

  return (
    <Dropdown placement={dockPopoverPlacement('end')} gutter={6}>
      <Dropdown.Trigger
        aria-label={t('nav.help')}
        variant="ghost"
        size="icon-md"
        class="size-(--rail-button-size) shrink-0 cursor-default rounded-xl"
        tooltip={{ content: t('nav.help'), placement: dockPopoverPlacement() }}
        draggable={false}
        data-sidebar-next-item="help"
      >
        <QuestionIcon class="size-(--rail-help-icon-size)" />
      </Dropdown.Trigger>
      <Dropdown.Content class="min-w-56">
        {/* With `?demo-tools`, view tours open only from here and the demo guide. */}
        <Show
          when={
            DEMO_MODE &&
            DEMO_TOOLS &&
            (demoShows('view-tours') || demoAgentShown())
          }
        >
          <Dropdown.Group>
            {/* The live agent's tutorial, where it has one. */}
            <Show when={demoLessonOffered()}>
              <Dropdown.Item
                class="gap-2"
                onSelect={() => requestDemoShell('lesson')}
              >
                <PlayIcon class="size-4 shrink-0 text-ink-muted" />
                {t('demo.learnMenuItem')}
              </Dropdown.Item>
            </Show>
            <Show when={demoShows('view-tours')}>
              <Dropdown.Item
                class="gap-2"
                onSelect={() => {
                  if (!requestViewTour()) toast.alert(t('tours.noTourHere'));
                }}
              >
                <TourIcon class="size-4 shrink-0 text-ink-muted" />
                {t('tours.tourThisView')}
              </Dropdown.Item>
            </Show>
            {/* The demo's live agent (src/demo/agent), with `?demo-tools`. */}
            <Show when={demoAgentShown()}>
              <Dropdown.Item
                class="gap-2"
                onSelect={() => requestDemoShell('agent')}
              >
                <CursorIcon class="size-4 shrink-0 text-ink-muted" />
                {t('demo.agentMenuItem')}
              </Dropdown.Item>
            </Show>
          </Dropdown.Group>
          <Dropdown.Separator />
        </Show>
        <Dropdown.Group>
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
          <Dropdown.Item
            class="gap-2"
            onSelect={() => openExternalUrl(DEMO_URL)}
          >
            <CalendarIcon class="size-4 shrink-0 text-ink-muted" />
            {t('nav.helpCall')}
          </Dropdown.Item>
          <Dropdown.Item
            class="gap-2"
            onSelect={() => openExternalUrl(`mailto:${SUPPORT_EMAIL}`)}
          >
            <EmailIcon class="size-4 shrink-0 text-ink-muted" />
            {t('nav.helpEmail', { email: SUPPORT_EMAIL })}
          </Dropdown.Item>
        </Dropdown.Group>
      </Dropdown.Content>
    </Dropdown>
  );
}

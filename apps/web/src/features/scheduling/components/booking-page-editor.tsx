import { ListHeader } from '@app/components/view-shell/ListHeader';
import { DEMO_MODE } from '@app/demo/mode';
import { t } from '@app/lib/i18n';
import { HeaderActionGroup } from '@components/app/HeaderActionGroup';
import { lazyNamed } from '@core/util/lazyNamed';
import { createResizeObserver } from '@solid-primitives/resize-observer';
import { ButtonGroup, Tabs } from '@ui';
import { createSignal, type JSX, Show, Suspense } from 'solid-js';
import type { PublicProfile } from '../core/types';
import { Field, TextArea, TextInput } from './fields';
import {
  PublicBookingBrand,
  PublicBookingLayout,
} from './public-booking-layout';
import { PublicBookingProfile } from './public-booking-profile';

// Demo builds only: the guest's page live in a frame (`demo/booking/live-preview.tsx`).
const LiveBookingPreview = lazyNamed(
  () => import('@app/demo/booking/live-preview'),
  'LiveBookingPreview'
);

type EditorMode = 'edit' | 'preview' | 'live';

export function BookingPageEditor(props: {
  headerTitle?: JSX.Element;
  shareAction?: JSX.Element;
  profile: PublicProfile;
  canEdit: boolean;
  saving: boolean;
  hasChanges: boolean;
  onName: (name: string) => void;
  onDescription: (description: string) => void;
  onSave: () => void;
  onRevert: () => void;
}) {
  const [mode, setMode] = createSignal<EditorMode>('edit');
  const modeTabs = () => (
    <div class="pointer-events-auto rounded-full touch:bg-panel">
      <Tabs
        aria-label={t('scheduling.bookingPageMode')}
        options={[
          { value: 'edit', label: t('scheduling.edit') },
          { value: 'preview', label: t('scheduling.preview') },
          ...(DEMO_MODE
            ? [
                {
                  value: 'live' as const,
                  label: t('bookingDemo.livePreviewTab'),
                },
              ]
            : []),
        ]}
        value={mode()}
        onChange={setMode}
      />
    </div>
  );
  const actions = () => (
    <>
      <Show when={mode() === 'edit'}>
        <div class="pointer-events-auto flex items-center gap-2 touch:rounded-lg touch:bg-panel">
          <HeaderActionGroup
            label={t('scheduling.bookingPageChanges')}
            size="md"
          >
            <Show when={props.canEdit && props.hasChanges}>
              <ButtonGroup.Button
                type="button"
                variant="ghost"
                aria-label={t('scheduling.revertBookingPage')}
                disabled={props.saving}
                onClick={props.onRevert}
              >
                {t('scheduling.revert')}
              </ButtonGroup.Button>
            </Show>
            <ButtonGroup.Button
              type="submit"
              variant="primary"
              aria-label={
                props.saving
                  ? t('scheduling.savingBookingPage')
                  : t('scheduling.saveBookingPage')
              }
              disabled={!props.canEdit || !props.hasChanges || props.saving}
            >
              {props.saving ? t('scheduling.saving') : t('scheduling.save')}
            </ButtonGroup.Button>
          </HeaderActionGroup>
        </div>
      </Show>
      <Show when={props.shareAction}>
        <HeaderActionGroup label={t('scheduling.sharing')}>
          {props.shareAction}
        </HeaderActionGroup>
      </Show>
    </>
  );
  return (
    <form
      aria-label={t('scheduling.bookingPageDetails')}
      aria-busy={props.saving}
      class={
        props.headerTitle
          ? 'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
          : 'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-edge-muted bg-panel'
      }
      onSubmit={(event) => {
        event.preventDefault();
        if (
          mode() !== 'edit' ||
          !props.canEdit ||
          props.saving ||
          !props.hasChanges
        )
          return;
        props.onSave();
      }}
    >
      <Show
        when={props.headerTitle}
        fallback={
          <div class="pointer-events-none absolute inset-x-4 top-3 z-10 flex items-center justify-between gap-2">
            {modeTabs()}
            {actions()}
          </div>
        }
      >
        <ListHeader
          title={
            <div class="flex min-w-0 items-center gap-3">
              {props.headerTitle}
              {modeTabs()}
            </div>
          }
        >
          {actions()}
        </ListHeader>
      </Show>
      <Show when={props.hasChanges}>
        <span role="status" class="sr-only">
          {t('scheduling.unsavedChanges')}
        </span>
      </Show>
      <section
        aria-label={t('scheduling.bookingPagePreview')}
        class={
          props.headerTitle
            ? 'mx-4 mb-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-edge-muted bg-panel'
            : 'flex min-h-0 flex-1 flex-col'
        }
      >
        <div class="min-h-0 flex-1 overflow-y-auto">
          <Show when={mode() === 'live'}>
            <Suspense>
              <LiveBookingPreview profileId={props.profile.id} />
            </Suspense>
          </Show>
          <Show when={mode() !== 'live'}>
            <PublicBookingLayout
              branding={
                <div class="flex translate-y-7 self-start">
                  <PublicBookingBrand target="_blank" />
                </div>
              }
            >
              <Show
                when={mode() === 'edit'}
                fallback={<PublicBookingProfile profile={props.profile} />}
              >
                <PublicBookingProfile
                  profile={props.profile}
                  heading={
                    <Field
                      label={t('scheduling.displayName')}
                      labelClass="sr-only"
                      class="mt-3"
                    >
                      <TextInput
                        class="h-[1lh] min-h-0 border-0 bg-transparent p-0 text-3xl font-semibold tracking-tight ring-1 ring-edge-frame ring-offset-4 ring-offset-panel @min-[640px]/public-booking:text-4xl"
                        placeholder={t('scheduling.displayNamePlaceholder')}
                        disabled={!props.canEdit || props.saving}
                        value={props.profile.name}
                        onInput={(event) =>
                          props.onName(event.currentTarget.value)
                        }
                      />
                    </Field>
                  }
                  introduction={
                    <Field
                      label={t('scheduling.introduction')}
                      labelClass="sr-only"
                      class="mt-4"
                    >
                      <TextArea
                        ref={(element) => {
                          let previousWidth = 0;
                          // Kobalte handles value changes; reflow when width changes too.
                          createResizeObserver(element, ({ width }) => {
                            if (
                              !element.isConnected ||
                              width <= 0 ||
                              width === previousWidth
                            )
                              return;
                            previousWidth = width;
                            element.style.height = 'auto';
                            element.style.height = `${element.scrollHeight}px`;
                          });
                        }}
                        autoResize
                        rows={1}
                        class="min-h-[1lh] overflow-hidden border-0 bg-transparent p-0 text-sm leading-relaxed text-ink-muted ring-1 ring-edge-frame ring-offset-4 ring-offset-panel"
                        placeholder={t('scheduling.introductionPlaceholder')}
                        disabled={!props.canEdit || props.saving}
                        value={props.profile.description}
                        onInput={(event) =>
                          props.onDescription(event.currentTarget.value)
                        }
                      />
                    </Field>
                  }
                />
              </Show>
            </PublicBookingLayout>
          </Show>
        </div>
      </section>
    </form>
  );
}

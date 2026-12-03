/**
 * The booking page simulator (demo builds, reached from the demo controls
 * with `?demo-tools`): the real public booking page live in a phone, a
 * tablet and a desktop frame side by side, with the variant, event type,
 * language, appearance, brand and guest time zone as controls, and the
 * host's bookings next to them. A booking made in a frame reaches this
 * page's demo world through the booking bridge and shows here at once.
 */
import { makePersistedState } from '@app/lib/persistence';
import { setInterfaceLanguage, t } from '@app/lib/i18n';
import { SettingsSelect } from '@app/features/settings/components/settings-select';
import ReloadIcon from '@icon/system/regular/arrow-clockwise.svg';
import { useSetUserLanguageMutation } from '@queries/auth/user-language';
import { Button, Tabs } from '@ui';
import {
  createMemo,
  createResource,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import { z } from 'zod';
import {
  type ProfileRow,
  profilesTable,
  SCHEDULING_TABLES,
} from '../../handlers/calendar-contacts-crm/scheduling/model';
import { viewerOf } from '../../handlers/calendar-contacts-crm/shared/people';
import { getDemoStore } from '../../store/current';
import type { DemoStore } from '../../store/store';
import type { DemoLocale } from '../../store/types';
import { useBrandStudio } from '../../studio/engine';
import { startBookingBridge } from '../bridge';
import { refreshBookingViews } from '../refresh';
import { DeviceFrame, deviceLabel, PortalChrome } from './device-frame';
import {
  type FrameScheme,
  SIMULATOR_DEVICES,
  SIMULATOR_TIME_ZONES,
  type SimulatorDeviceId,
  simulatorFrameUrl,
} from './frames';
import { HostPanel } from './host-panel';
import {
  bookingPath,
  PORTAL_BRAND_KIT_ID,
  presetTarget,
  SIMULATOR_PRESETS,
  type SimulatorPreset,
} from './presets';

const STORAGE_KEY = 'macro-demo-booking-simulator';
const BOOKING_MADE = 'macro:booking-made';
const ALL_EVENT_TYPES = '';

const settingsSchema = z.object({
  preset: z.enum(['individual', 'team', 'portal']),
  slug: z.string().optional(),
  scheme: z.enum(['light', 'dark']),
  timeZone: z.string(),
  /** The kit to bring back when leaving the portal variant. */
  kitBeforePortal: z.string().optional(),
});

type SimulatorSettings = z.infer<typeof settingsSchema>;

const DEFAULT_SETTINGS: SimulatorSettings = {
  preset: 'individual',
  scheme: 'light',
  timeZone: 'Europe/Vienna',
};

function readSettings(): SimulatorSettings | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = settingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

function writeSettings(value: SimulatorSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // A private window keeps the choices for this visit only.
  }
}

function presetLabel(preset: SimulatorPreset): string {
  if (preset === 'individual') return t('bookingDemo.presetIndividual');
  if (preset === 'team') return t('bookingDemo.presetTeam');
  return t('bookingDemo.presetPortal');
}

function presetDescription(preset: SimulatorPreset): string {
  if (preset === 'individual')
    return t('bookingDemo.presetIndividualDescription');
  if (preset === 'team') return t('bookingDemo.presetTeamDescription');
  return t('bookingDemo.presetPortalDescription');
}

/** Bumps when booking links change, so the event type list follows. */
function createProfilesVersion(store: DemoStore) {
  const [version, setVersion] = createSignal(0);
  onMount(() => {
    const stop = store.on((change) => {
      if (change.table === SCHEDULING_TABLES.profiles)
        setVersion((value) => value + 1);
    });
    onCleanup(stop);
  });
  return version;
}

function Simulator(props: { store: DemoStore }) {
  const store = props.store;
  const studio = useBrandStudio();
  const setUserLanguage = useSetUserLanguageMutation();
  const [settings, setSettings] = makePersistedState(
    createStore<SimulatorSettings>({ ...DEFAULT_SETTINGS }),
    { storages: { restore: readSettings, write: writeSettings } }
  );
  const [generation, setGeneration] = createSignal(0);
  const [lastDevice, setLastDevice] = createSignal<SimulatorDeviceId>();
  const openedAt = Date.now();
  const frames = new Map<SimulatorDeviceId, HTMLIFrameElement>();

  startBookingBridge(store, () => refreshBookingViews(store));

  const profilesVersion = createProfilesVersion(store);
  const profiles = (): ProfileRow[] => {
    profilesVersion();
    return profilesTable(store).list();
  };
  const viewerId = () => viewerOf(store)?.userId;
  const target = createMemo(() =>
    presetTarget(settings.preset, profiles(), viewerId())
  );
  const profile = () =>
    profiles().find((row) => row.id === target()?.profileId);
  const slug = () => {
    const chosen = settings.slug;
    if (chosen === ALL_EVENT_TYPES) return undefined;
    if (chosen && profile()?.eventTypes.some((event) => event.slug === chosen))
      return chosen;
    return target()?.slug;
  };
  const path = () => {
    const current = target();
    return current
      ? bookingPath({ profileId: current.profileId, slug: slug() })
      : undefined;
  };
  const eventTypeOptions = () => [
    { id: ALL_EVENT_TYPES, name: t('bookingDemo.simulatorAllEventTypes') },
    ...(profile()?.eventTypes ?? [])
      .filter((event) => event.enabled)
      .map((event) => ({ id: event.slug, name: event.title })),
  ];
  const kitOptions = () =>
    studio.kits().map((kit) => ({ id: kit.id, name: kit.name }));

  const choosePreset = (preset: SimulatorPreset) => {
    if (preset === settings.preset) return;
    const active = studio.activeKit().id;
    if (preset === 'portal') {
      setSettings({ preset, slug: undefined, kitBeforePortal: active });
      if (studio.kit(PORTAL_BRAND_KIT_ID)) studio.activate(PORTAL_BRAND_KIT_ID);
      return;
    }
    const back =
      settings.preset === 'portal' ? settings.kitBeforePortal : undefined;
    setSettings({ preset, slug: undefined, kitBeforePortal: undefined });
    if (back && back !== active && studio.kit(back)) studio.activate(back);
  };

  const changeLanguage = async (locale: DemoLocale) => {
    if (locale === store.locale) return;
    // The app's own language setting: the demo backend reloads into the
    // other language's world, and the simulator opens again with its choices.
    setInterfaceLanguage(locale);
    await setUserLanguage.mutateAsync(locale);
  };

  onMount(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== location.origin) return;
      if ((event.data as { type?: string } | null)?.type !== BOOKING_MADE)
        return;
      for (const [device, frame] of frames) {
        if (frame.contentWindow === event.source) setLastDevice(device);
      }
    };
    window.addEventListener('message', onMessage);
    onCleanup(() => window.removeEventListener('message', onMessage));
  });

  const lastDeviceNote = () => {
    const device = lastDevice();
    return device
      ? t('bookingDemo.hostLastDevice', { device: deviceLabel(device) })
      : undefined;
  };

  const frameKey = () =>
    `${generation()}|${path() ?? ''}|${settings.scheme}|${settings.timeZone}`;

  return (
    <div
      class="flex h-full min-h-0 flex-col gap-4 overflow-y-auto bg-page p-4 text-ink touch:pt-[calc(var(--mobile-content-inset-top,0px)+1rem)]"
      data-demo-booking-simulator
    >
      <header class="flex flex-col gap-1">
        <h1 class="text-lg font-semibold">{t('bookingDemo.simulatorTitle')}</h1>
        <p class="max-w-3xl text-sm text-ink-muted">
          {t('bookingDemo.simulatorSubtitle')}
        </p>
      </header>

      <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-1">
          <span class="text-xs font-medium text-ink-muted">
            {t('bookingDemo.simulatorPresets')}
          </span>
          <Tabs
            aria-label={t('bookingDemo.simulatorPresets')}
            size="md"
            wrap
            options={SIMULATOR_PRESETS.map((preset) => ({
              value: preset,
              label: presetLabel(preset),
              tooltip: presetDescription(preset),
            }))}
            value={settings.preset}
            onChange={choosePreset}
          />
          <span class="text-xs text-ink-muted">
            {presetDescription(settings.preset)}
          </span>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <label class="flex min-w-0 flex-col gap-1 xl:col-span-2">
            <span class="text-xs font-medium text-ink-muted">
              {t('bookingDemo.simulatorEventType')}
            </span>
            <SettingsSelect
              label={t('bookingDemo.simulatorEventType')}
              options={eventTypeOptions()}
              value={slug() ?? ALL_EVENT_TYPES}
              onChange={(value) => setSettings('slug', value)}
            />
          </label>
          <div class="flex min-w-0 flex-col gap-1">
            <span class="text-xs font-medium text-ink-muted">
              {t('bookingDemo.simulatorLanguage')}
            </span>
            <Tabs
              aria-label={t('bookingDemo.simulatorLanguage')}
              size="md"
              options={[
                { value: 'de', label: 'Deutsch' },
                { value: 'en', label: 'English' },
              ]}
              value={store.locale}
              onChange={(locale) => changeLanguage(locale)}
            />
          </div>
          <div class="flex min-w-0 flex-col gap-1">
            <span class="text-xs font-medium text-ink-muted">
              {t('bookingDemo.simulatorAppearance')}
            </span>
            <Tabs
              aria-label={t('bookingDemo.simulatorAppearance')}
              size="md"
              options={[
                { value: 'light', label: t('bookingDemo.simulatorLight') },
                { value: 'dark', label: t('bookingDemo.simulatorDark') },
              ]}
              value={settings.scheme}
              onChange={(scheme: FrameScheme) => setSettings('scheme', scheme)}
            />
          </div>
          <label class="flex min-w-0 flex-col gap-1">
            <span class="text-xs font-medium text-ink-muted">
              {t('bookingDemo.simulatorBrand')}
            </span>
            <SettingsSelect
              label={t('bookingDemo.simulatorBrand')}
              options={kitOptions()}
              value={studio.activeKit().id}
              onChange={(id) => studio.activate(id)}
            />
          </label>
          <label class="flex min-w-0 flex-col gap-1">
            <span class="text-xs font-medium text-ink-muted">
              {t('bookingDemo.simulatorTimeZone')}
            </span>
            <SettingsSelect
              label={t('bookingDemo.simulatorTimeZone')}
              options={SIMULATOR_TIME_ZONES.map((zone) => ({
                id: zone,
                name: zone.replace('_', ' '),
              }))}
              value={settings.timeZone}
              onChange={(zone) => setSettings('timeZone', zone)}
            />
          </label>
        </div>
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setGeneration((value) => value + 1)}
          >
            <ReloadIcon class="size-4" />
            {t('bookingDemo.simulatorReload')}
          </Button>
        </div>
      </div>

      <div class="flex flex-col gap-4 2xl:flex-row 2xl:items-start">
        <Show
          when={path()}
          fallback={
            <p class="text-sm text-ink-muted">
              {t('bookingDemo.simulatorNoProfile')}
            </p>
          }
        >
          {(current) => (
            <Show when={frameKey()} keyed>
              {(_key) => (
                <section
                  aria-label={t('bookingDemo.simulatorDevices')}
                  class="flex min-w-0 flex-1 flex-wrap items-end gap-4"
                >
                  <For each={SIMULATOR_DEVICES}>
                    {(device) => (
                      <DeviceFrame
                        device={device}
                        title={`${deviceLabel(device.id)} · ${t('bookingDemo.simulatorTitle')}`}
                        src={simulatorFrameUrl(device.id, current(), {
                          scheme: settings.scheme,
                          timeZone: settings.timeZone,
                        })}
                        ref={(frame) => frames.set(device.id, frame)}
                        chrome={
                          settings.preset === 'portal' &&
                          device.id === 'desktop' ? (
                            <PortalChrome
                              company={studio.activeKit().name}
                              color={studio.activeKit().colors.primary}
                            />
                          ) : undefined
                        }
                      />
                    )}
                  </For>
                </section>
              )}
            </Show>
          )}
        </Show>
        <aside class="w-full max-w-md shrink-0 2xl:w-96">
          <HostPanel
            store={store}
            profileId={target()?.profileId}
            newSince={openedAt}
            lastDevice={lastDeviceNote()}
          />
        </aside>
      </div>
    </div>
  );
}

/** Waits for the demo world and saves it, so the frames load what is on screen. */
export function BookingSimulatorRouteView() {
  const [store] = createResource(async () => {
    const current = getDemoStore();
    await current.ready;
    await current.flush();
    return current;
  });
  return (
    <Show when={store.state === 'ready' ? store() : undefined}>
      {(current) => <Simulator store={current()} />}
    </Show>
  );
}

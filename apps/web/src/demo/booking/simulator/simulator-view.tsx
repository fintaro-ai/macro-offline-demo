/**
 * The booking page simulator (demo builds, reached from the demo controls
 * with `?demo-tools`): the real public booking page live in a phone, a
 * tablet and a desktop frame side by side, with the variant, event type,
 * language, appearance, brand and guest time zone as controls, and the
 * host's bookings next to them. A booking made in a frame reaches this
 * page's demo world through the booking bridge and shows here at once.
 */

import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { setInterfaceLanguage, t } from '@app/lib/i18n';
import { makePersistedState } from '@app/lib/persistence';
import ReloadIcon from '@icon/system/regular/arrow-clockwise.svg';
import { useSetUserLanguageMutation } from '@queries/auth/user-language';
import { Button, Tabs } from '@ui';
import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  For,
  type JSX,
  on,
  onCleanup,
  onMount,
  Show,
  untrack,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import { z } from 'zod';
import {
  type ProfileRow,
  profilesTable,
  SCHEDULING_TABLES,
} from '../../handlers/calendar-contacts-crm/scheduling/model';
import { viewerOf } from '../../handlers/calendar-contacts-crm/shared/people';
import { detach } from '../../runtime/timing';
import { demoKitOffered } from '../../settings/access';
import { getDemoStore } from '../../store/current';
import type { DemoStore } from '../../store/store';
import type { DemoLocale } from '../../store/types';
import { useBrandStudio } from '../../studio/engine';
import { startBookingBridge } from '../bridge';
import { sendSimulatorFrameTo } from '../frame-path';
import { FRAME_READY, whenSimulatorPageLoaded } from '../frame-ready';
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
/** A frame that never reports ready stops holding the next one back. */
const FRAME_READY_LIMIT_MS = 75_000;
/** How often a frame that came up empty loads again by itself. */
const FRAME_RETRIES = 2;

const settingsSchema = z.object({
  preset: z.enum(['individual', 'team', 'collective', 'portal']),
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
  if (preset === 'collective') return t('bookingDemo.presetCollective');
  return t('bookingDemo.presetPortal');
}

function presetDescription(preset: SimulatorPreset): string {
  if (preset === 'individual')
    return t('bookingDemo.presetIndividualDescription');
  if (preset === 'team') return t('bookingDemo.presetTeamDescription');
  if (preset === 'collective')
    return t('bookingDemo.presetCollectiveDescription');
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

function messageType(event: MessageEvent): string | undefined {
  if (event.origin !== location.origin) return undefined;
  return (event.data as { type?: string } | null)?.type;
}

/** Whether the framed app started (a failed file load leaves no demo backend). */
function frameStarted(frame: HTMLIFrameElement): boolean {
  try {
    return !!frame.contentWindow && '__MACRO_DEMO__' in frame.contentWindow;
  } catch {
    return true;
  }
}

function frameIsEmpty(frame: HTMLIFrameElement): boolean {
  try {
    const body = frame.contentDocument?.body;
    return !body || body.innerText.trim() === '';
  } catch {
    return false;
  }
}

/**
 * The three frames. They load one after the other (see `frame-ready.ts`):
 * the first once this page has its own files, each further one once every
 * frame before it has reported ready. A frame that comes up empty (the
 * browser refused some of its files) loads again by itself.
 * A loaded frame keeps its address: a new path reaches it as a message,
 * which the framed app follows without loading again.
 */
function Devices(props: {
  path: string;
  scheme: FrameScheme;
  timeZone: string;
  chrome: (device: SimulatorDeviceId) => JSX.Element | undefined;
  onBooking: (device: SimulatorDeviceId) => void;
}) {
  const frames = new Map<SimulatorDeviceId, HTMLIFrameElement>();
  const [ready, setReady] = createSignal<readonly SimulatorDeviceId[]>([]);
  const [availableWidth, setAvailableWidth] = createSignal(
    Number.POSITIVE_INFINITY
  );
  let section: HTMLElement | undefined;

  const retries = new Map<SimulatorDeviceId, number>();
  /** Bumps on a retry, so the frame's time limit starts again. */
  const [attempt, setAttempt] = createSignal(0);

  const sendPath = (device: SimulatorDeviceId) => {
    const frameWindow = frames.get(device)?.contentWindow;
    if (frameWindow)
      sendSimulatorFrameTo(frameWindow, {
        path: props.path,
        scheme: props.scheme,
        timeZone: props.timeZone,
      });
  };
  /** A frame that loaded an earlier choice moves on to the current one. */
  const markReady = (device: SimulatorDeviceId) => {
    setReady((list) => (list.includes(device) ? list : [...list, device]));
    sendPath(device);
  };
  const retry = (device: SimulatorDeviceId): boolean => {
    const used = retries.get(device) ?? 0;
    const frameWindow = frames.get(device)?.contentWindow;
    if (!frameWindow || used >= FRAME_RETRIES) return false;
    retries.set(device, used + 1);
    setAttempt((value) => value + 1);
    frameWindow.location.reload();
    return true;
  };
  /** The frame is done, or its time is up: empty frames get another try. */
  const settle = (device: SimulatorDeviceId) => {
    const frame = frames.get(device);
    if (frame && frameIsEmpty(frame) && retry(device)) return;
    markReady(device);
  };
  const onFrameLoad = (device: SimulatorDeviceId) => {
    const frame = frames.get(device);
    if (!frame || frameStarted(frame)) return;
    if (!retry(device)) markReady(device);
  };
  const deviceOf = (source: MessageEventSource | null) => {
    for (const [device, frame] of frames) {
      if (frame.contentWindow === source) return device;
    }
    return undefined;
  };
  const [pageLoaded, setPageLoaded] = createSignal(false);
  const started = (index: number) =>
    pageLoaded() &&
    SIMULATOR_DEVICES.slice(0, index).every((device) =>
      ready().includes(device.id)
    );

  const startFrames = async () => {
    await whenSimulatorPageLoaded();
    setPageLoaded(true);
  };

  onMount(() => {
    const onMessage = (event: MessageEvent) => {
      const type = messageType(event);
      if (type !== FRAME_READY && type !== BOOKING_MADE) return;
      const device = deviceOf(event.source);
      if (!device) return;
      if (type === FRAME_READY) settle(device);
      else props.onBooking(device);
    };
    window.addEventListener('message', onMessage);
    onCleanup(() => window.removeEventListener('message', onMessage));
    detach(startFrames(), 'booking simulator frames');

    if (!section || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setAvailableWidth(entry.contentRect.width);
    });
    observer.observe(section);
    onCleanup(() => observer.disconnect());
  });

  createEffect(
    on(
      [() => props.path, () => props.scheme, () => props.timeZone],
      () => {
        for (const device of ready()) sendPath(device);
      },
      { defer: true }
    )
  );

  return (
    <section
      ref={section}
      aria-label={t('bookingDemo.simulatorDevices')}
      class="flex min-w-0 flex-1 flex-wrap items-end gap-4"
    >
      <For each={SIMULATOR_DEVICES}>
        {(device, index) => {
          const isReady = () => ready().includes(device.id);
          // The address a frame loads with stays, whatever is chosen later.
          const src = createMemo<string | undefined>((loaded) => {
            if (loaded || !started(index())) return loaded;
            return simulatorFrameUrl(
              device.id,
              untrack(() => props.path),
              { scheme: props.scheme, timeZone: props.timeZone }
            );
          });
          createEffect(() => {
            attempt();
            if (!started(index()) || isReady()) return;
            const timer = setTimeout(
              () => settle(device.id),
              FRAME_READY_LIMIT_MS
            );
            onCleanup(() => clearTimeout(timer));
          });
          return (
            <DeviceFrame
              device={device}
              title={`${deviceLabel(device.id)} · ${t('bookingDemo.simulatorTitle')}`}
              src={src()}
              ready={isReady()}
              availableWidth={availableWidth()}
              ref={(frame) => frames.set(device.id, frame)}
              onLoad={() => onFrameLoad(device.id)}
              chrome={props.chrome(device.id)}
            />
          );
        }}
      </For>
    </section>
  );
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
    studio
      .kits()
      .filter((kit) => demoKitOffered(kit.id))
      .map((kit) => ({ id: kit.id, name: kit.name }));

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

  const lastDeviceNote = () => {
    const device = lastDevice();
    return device
      ? t('bookingDemo.hostLastDevice', { device: deviceLabel(device) })
      : undefined;
  };

  // Only Reload loads the frames again; the path, scheme and zone reach a
  // loaded frame as a message.
  const frameKey = () => `${generation()}`;
  const portalChrome = (device: SimulatorDeviceId) =>
    settings.preset === 'portal' && device === 'desktop' ? (
      <PortalChrome
        company={studio.activeKit().name}
        color={studio.activeKit().colors.primary}
        scheme={settings.scheme}
      />
    ) : undefined;

  return (
    <div
      class="@container/simulator flex h-full min-h-0 flex-col gap-4 overflow-y-auto bg-page p-4 text-ink touch:pt-[calc(var(--mobile-content-inset-top,0px)+1rem)]"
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

      {/* Beside the frames once the view itself is wide enough, whatever the window is. */}
      <div class="flex flex-col gap-4 @5xl/simulator:flex-row @5xl/simulator:items-start">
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
                <Devices
                  path={current()}
                  scheme={settings.scheme}
                  timeZone={settings.timeZone}
                  chrome={portalChrome}
                  onBooking={setLastDevice}
                />
              )}
            </Show>
          )}
        </Show>
        <aside class="w-full max-w-md shrink-0 @5xl/simulator:w-96">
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

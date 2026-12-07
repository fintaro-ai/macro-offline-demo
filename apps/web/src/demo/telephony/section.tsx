/**
 * The telephony part of the demo controls (`?demo-tools` only): the Dialpad
 * line's state with a phone call imported on demand, and, while a Macro call
 * is open, a caller dialing in by phone or a number dialed out of the call.
 * Macro has no telephony of its own; the section says so, and everything it
 * does stays in this browser.
 */
import { t } from '@app/lib/i18n';
import PhoneIcon from '@icon/system/regular/phone.svg';
import PhoneCallIcon from '@icon/system/regular/phone-call.svg';
import PhoneDisconnectIcon from '@icon/system/regular/phone-disconnect.svg';
import PlugsConnectedIcon from '@icon/system/regular/plugs-connected.svg';
import { invalidateAllSoup } from '@queries/soup/normalized-cache';
import { useNavigate } from '@solidjs/router';
import { Button, Input } from '@ui';
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import {
  dialpadSync,
  importLiveDialpadCall,
} from '../handlers/channels-calls-notifications/dialpad';
import {
  currentDemoRoom,
  onDemoRoomChange,
} from '../handlers/channels-calls-notifications/livekit/fake-livekit';
import { COMMS_KV } from '../handlers/channels-calls-notifications/model';
import { scheduleDemoEvent } from '../runtime/timing';
import { getDemoStore } from '../store/current';
import type { DemoStore } from '../store/store';
import {
  DEMO_DIAL_IN,
  DEMO_DIAL_OUT_NUMBER,
  hangUpPhone,
  joinByPhone,
  maskPhone,
  nextDialInCaller,
  validPhone,
} from './phone';

const SETTINGS_INTEGRATIONS_ROUTE = '/settings/connections';
/** How long a dialed number rings before the callee picks up. */
const RING_MS = 2500;

function storeOrUndefined(): DemoStore | undefined {
  try {
    return getDemoStore();
  } catch {
    return undefined;
  }
}

/** Bumps when the Dialpad line or the open call changes. */
function createVersion(store: DemoStore | undefined) {
  const [version, setVersion] = createSignal(0);
  const bump = () => setVersion((value) => value + 1);
  onMount(() => {
    onCleanup(onDemoRoomChange(bump));
    if (!store) return;
    onCleanup(
      store.on((change) => {
        if (change.table === 'kv' && change.id === COMMS_KV.dialpad) bump();
      })
    );
  });
  return version;
}

function Heading(props: { children: string }) {
  return (
    <div class="px-2 pt-1 text-[11px] font-medium uppercase tracking-wide text-ink-extra-muted">
      {props.children}
    </div>
  );
}

export function TelephonySection() {
  const store = storeOrUndefined();
  const navigate = useNavigate();
  const version = createVersion(store);
  const [dialOut, setDialOut] = createSignal(DEMO_DIAL_OUT_NUMBER);
  const [invalid, setInvalid] = createSignal(false);
  const [ringing, setRinging] = createSignal<string | undefined>();
  let stopRinging: (() => void) | undefined;
  onCleanup(() => stopRinging?.());

  const sync = () => {
    version();
    return store ? dialpadSync(store) : undefined;
  };
  const room = () => {
    version();
    return currentDemoRoom();
  };
  const phones = () => room()?.phoneParticipants() ?? [];

  const importCall = () => {
    if (!store) return;
    const call = importLiveDialpadCall(store);
    if (!call) return;
    invalidateAllSoup();
    navigate(`/calls/call/${encodeURIComponent(call.id)}`);
  };

  const dialIn = () => {
    joinByPhone(store, nextDialInCaller(room()));
  };

  const call = () => {
    const number = dialOut().trim();
    if (!validPhone(number)) {
      setInvalid(true);
      return;
    }
    setRinging(number);
    stopRinging = scheduleDemoEvent(RING_MS, () => {
      stopRinging = undefined;
      setRinging(undefined);
      joinByPhone(store, number);
    });
  };

  return (
    <section
      class="flex flex-col gap-1"
      aria-label={t('demoTelephony.title')}
      data-demo-telephony
    >
      <Heading>{t('demoTelephony.title')}</Heading>
      <div class="flex flex-col gap-2 px-2">
        <p class="text-xs text-ink-muted">{t('demoTelephony.note')}</p>

        <Show
          when={sync()?.state === 'connected'}
          fallback={
            <div class="flex flex-col gap-1.5">
              <p class="text-xs text-ink-muted">
                {t('demoTelephony.dialpadNotConnected')}
              </p>
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(SETTINGS_INTEGRATIONS_ROUTE)}
                >
                  <PlugsConnectedIcon class="size-4" />
                  {t('demoTelephony.connectDialpad')}
                </Button>
              </div>
            </div>
          }
        >
          <div class="flex flex-col gap-1.5">
            <p class="flex items-center gap-2 text-xs text-ink">
              <PhoneIcon class="size-4 shrink-0 text-ink-muted" />
              {t('demoTelephony.dialpadConnected', {
                line: sync()?.line ?? '',
              })}
            </p>
            <div>
              <Button variant="secondary" size="sm" onClick={importCall}>
                <PhoneCallIcon class="size-4" />
                {t('demoTelephony.importCall')}
              </Button>
            </div>
          </div>
        </Show>

        <span class="text-xs font-medium text-ink-muted">
          {t('demoTelephony.callHeading')}
        </span>
        <Show
          when={room()}
          fallback={
            <p class="text-xs text-ink-muted">{t('demoTelephony.noCall')}</p>
          }
        >
          <div class="flex flex-col gap-2" data-demo-telephony-call>
            <p class="text-xs text-ink-muted">
              {t('demoTelephony.dialInInfo', {
                number: DEMO_DIAL_IN.number,
                pin: DEMO_DIAL_IN.pin,
              })}
            </p>
            <div>
              <Button variant="secondary" size="sm" onClick={dialIn}>
                <PhoneCallIcon class="size-4" />
                {t('demoTelephony.dialIn')}
              </Button>
            </div>
            <label class="flex flex-col gap-1">
              <span class="text-xs font-medium text-ink-muted">
                {t('demoTelephony.dialOutLabel')}
              </span>
              <div class="flex gap-1.5">
                <Input
                  type="tel"
                  autocomplete="off"
                  class="min-w-0 flex-1"
                  value={dialOut()}
                  aria-invalid={invalid()}
                  onInput={(event) => {
                    setDialOut(event.currentTarget.value);
                    setInvalid(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') call();
                  }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={ringing() !== undefined}
                  onClick={call}
                >
                  {t('demoTelephony.dialOut')}
                </Button>
              </div>
            </label>
            <Show when={invalid()}>
              <p class="text-xs text-failure" role="alert">
                {t('demoTelephony.invalidNumber')}
              </p>
            </Show>
            <Show when={ringing()} keyed>
              {(number) => (
                <p class="text-xs text-ink-muted" role="status">
                  {t('demoTelephony.ringing', { number: maskPhone(number) })}
                </p>
              )}
            </Show>
            <ul class="flex flex-col gap-1.5">
              <For each={phones()}>
                {(participant) => (
                  <li class="flex items-center gap-2 rounded-lg bg-surface-2 px-2 py-1.5">
                    <PhoneIcon class="size-4 shrink-0 text-ink-muted" />
                    <span class="min-w-0 flex-1 truncate text-sm text-ink">
                      {participant.name}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('demoTelephony.hangUpLabel', {
                        name: participant.name ?? '',
                      })}
                      tooltip={t('demoTelephony.hangUp')}
                      onClick={() => hangUpPhone(store, participant.identity)}
                    >
                      <PhoneDisconnectIcon class="size-4" />
                    </Button>
                  </li>
                )}
              </For>
            </ul>
          </div>
        </Show>
      </div>
    </section>
  );
}

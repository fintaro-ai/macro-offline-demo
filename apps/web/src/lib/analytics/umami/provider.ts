import { fireAndForget } from '@core/util/fireAndForget';
import { isTauri } from '@core/util/platform';
import { getWebOrigin } from '@core/util/webOrigin';
import { umamiChannel } from './channel';
import { createUmamiClient, type UmamiClient } from './client';
import { allowedProperties, umamiEventName } from './properties';
import { startUmamiRecorder } from './recorder';
import { currentRoutePattern } from './route-pattern';

/** Empty means off: no tracker, no request. */
const HOST_URL = import.meta.env.VITE_UMAMI_HOST_URL ?? '';
const WEBSITE_ID = import.meta.env.VITE_UMAMI_WEBSITE_ID ?? '';
/** Heatmaps need this switch and the person's own yes. */
const HEATMAPS_BUILT = import.meta.env.VITE_UMAMI_HEATMAPS === 'on';

/** Events reported before the pseudonymous id arrives wait for it, up to this many. */
const MAX_WAITING = 20;

export const UMAMI_CONFIGURED = HOST_URL !== '' && WEBSITE_ID !== '';

type Waiting = {
  pattern: string;
  name?: string;
  data?: Record<string, unknown>;
};

/** The host name Umami records: the web origin's, also in the desktop app. */
function reportedHostname(): string {
  if (!isTauri()) return window.location.hostname;
  try {
    return new URL(getWebOrigin()).hostname;
  } catch {
    return window.location.hostname;
  }
}

/**
 * Umami as an analytics provider. Runs only with the person's consent and
 * their pseudonymous id; `disarm` stops everything and forgets the id.
 */
export function createUmamiProvider() {
  let armed = false;
  let client: UmamiClient | undefined;
  let stopRecorder: (() => void) | undefined;
  let heatmaps = false;
  let waiting: Waiting[] = [];

  const syncRecorder = () => {
    const wanted = armed && heatmaps && HEATMAPS_BUILT && client !== undefined;
    if (wanted && !stopRecorder && client) {
      const live = client;
      stopRecorder = startUmamiRecorder({
        hostUrl: HOST_URL,
        websiteId: WEBSITE_ID,
        sessionCache: () => live.sessionCache(),
        currentPattern: currentRoutePattern,
      });
    } else if (!wanted && stopRecorder) {
      stopRecorder();
      stopRecorder = undefined;
    }
  };

  const deliver = (item: Waiting) => {
    if (!client) return;
    if (item.name === undefined) {
      fireAndForget(client.pageView(item.pattern), 'umami.page_view');
      return;
    }
    const data = allowedProperties(item.data, item.name);
    fireAndForget(client.event(item.pattern, item.name, data), 'umami.event');
  };

  const report = (item: Waiting) => {
    if (client) {
      deliver(item);
    } else if (waiting.length < MAX_WAITING) {
      waiting.push(item);
    }
  };

  return {
    /** Consent for statistics was given; events wait for the id. */
    arm() {
      armed = UMAMI_CONFIGURED;
    },
    /** The pseudonymous id is known: start reporting what waited. */
    start(distinctId: string) {
      if (!armed || client) return;
      client = createUmamiClient(
        {
          hostUrl: HOST_URL,
          websiteId: WEBSITE_ID,
          tag: umamiChannel(),
          hostname: reportedHostname(),
          distinctId,
          appVersion: import.meta.env.__APP_VERSION__ ?? 'unknown',
          performance: true,
        },
        currentRoutePattern
      );
      const queued = waiting;
      waiting = [];
      for (const item of queued) deliver(item);
      syncRecorder();
    },
    /** Whether reporting is on: consent given and the id known. */
    active() {
      return armed && client !== undefined;
    },
    /** Consent withdrawn or signed out: nothing more goes out. */
    disarm() {
      armed = false;
      waiting = [];
      stopRecorder?.();
      stopRecorder = undefined;
      client?.stop();
      client = undefined;
    },
    setHeatmaps(next: boolean) {
      heatmaps = next;
      syncRecorder();
    },
    pageView() {
      if (!armed) return;
      report({ pattern: currentRoutePattern() });
    },
    track(event: string, data?: Record<string, unknown>) {
      if (!armed) return;
      const name = umamiEventName(event);
      if (name === undefined) return;
      report({ pattern: currentRoutePattern(), name, data });
    },
  };
}

export type UmamiProvider = ReturnType<typeof createUmamiProvider>;
